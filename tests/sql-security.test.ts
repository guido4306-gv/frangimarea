import { beforeAll, describe, expect, it } from 'vitest';
import { asAdmin, asUser, expectSqlError, freshDb, schemaSql, type Db } from './sql/db.ts';

// Audit automatico dei permessi, con i grant di default di Supabase simulati (vedi sql/db.ts)

const U = '00000000-0000-4000-8000-000000000001';
const V = '00000000-0000-4000-8000-000000000002';

const CLIENT_RPCS = [
  'add_bot', 'attack_roll', 'begin_attack', 'begin_fortify', 'bot_play', 'claim_defense', 'claim_timeout', 'create_game',
  'defend_roll', 'end_turn', 'fortify', 'get_snapshot', 'is_game_member', 'join_game', 'kick_player', 'leave_lobby',
  'occupy', 'peek_game', 'place_troops', 'set_ready', 'start_game', 'trade_cards', 'update_settings',
];

let db: Db;
let tables: string[];
beforeAll(async () => {
  db = await freshDb();
  tables = (await asAdmin<{ t: string }>(db, "select tablename t from pg_tables where schemaname = 'public'")).map((r) => r.t);
});

describe('audit di sicurezza del database', () => {
  it('RLS attiva su tutte le tabelle e nessuna policy di scrittura', async () => {
    expect(tables.length).toBe(10);
    const off = await asAdmin(db, "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(off).toEqual([]);
    expect(await asAdmin(db, "select policyname from pg_policies where cmd <> 'SELECT'")).toEqual([]);
  });

  it('anon e authenticated non hanno INSERT/UPDATE/DELETE/TRUNCATE su nessuna tabella', async () => {
    for (const t of tables)
      for (const role of ['anon', 'authenticated'])
        for (const priv of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
          const [r] = await asAdmin<{ ok: boolean }>(db, 'select has_table_privilege($1, $2, $3) ok', [role, `public.${t}`, priv]);
          expect(r.ok, `${role} ${priv} ${t}`).toBe(false);
        }
  });

  it('le scritture dirette falliscono davvero, tabella per tabella', async () => {
    for (const t of tables) {
      await expectSqlError(asUser(db, U, `delete from public.${t}`), 'permission denied');
      await expectSqlError(asUser(db, U, `insert into public.${t} default values`), 'permission denied');
    }
  });

  it('i client eseguono solo le RPC previste; anon nessuna; private irraggiungibile', async () => {
    const exec = async (role: string) =>
      (await asAdmin<{ n: string }>(db, `select proname n from pg_proc where pronamespace = 'public'::regnamespace
         and has_function_privilege($1, oid, 'EXECUTE') order by 1`, [role])).map((r) => r.n);
    expect(await exec('authenticated')).toEqual(CLIENT_RPCS);
    expect(await exec('anon')).toEqual([]);
    const [p] = await asAdmin<{ a: boolean; b: boolean }>(db,
      "select has_schema_privilege('authenticated', 'private', 'USAGE') a, has_schema_privilege('anon', 'private', 'USAGE') b");
    expect(p).toEqual({ a: false, b: false });
  });

  it('ogni funzione SECURITY DEFINER fissa il search_path con pg_temp per ultimo', async () => {
    const bad = await asAdmin(db, `select proname from pg_proc where prosecdef and pronamespace = 'public'::regnamespace
      and not coalesce(array_to_string(proconfig, ';') like '%search_path=public, pg_temp%', false)`);
    expect(bad).toEqual([]);
  });

  it('lo snapshot non rivela identità, carte o obiettivi altrui', async () => {
    const [{ r: g }] = await asUser<{ r: any }>(db, U, "select public.create_game('Ada', '#d7263d', 'ancora') r");
    await asUser(db, V, "select public.join_game($1, 'Bea', '#1b6ca8', 'stella')", [g.code]);
    await asUser(db, V, 'select public.set_ready($1, true)', [g.game_id]);
    await asUser(db, U, 'select public.start_game($1)', [g.game_id]);
    await asAdmin(db, 'update player_secrets set cards = $2 where user_id = $1', [V, [7, 8]]);
    const [{ r: snap }] = await asUser<{ r: any }>(db, U, 'select public.get_snapshot($1) r', [g.game_id]);
    const json = JSON.stringify(snap);
    expect(json).not.toContain(U);
    expect(json).not.toContain(V);
    expect(snap.myCards).toEqual([]);
    expect(json).not.toContain('"deck"');
    const theirs = await asAdmin<{ objective: string }>(db, 'select objective from player_secrets where user_id = $1', [V]);
    expect(snap.players.every((p: any) => !('objective' in p) && p.revealed_objective === null)).toBe(true);
    expect(theirs).toHaveLength(1);
    expect(await asUser(db, U, 'select * from player_secrets where user_id = $1', [V])).toEqual([]);
  });

  it('Realtime pubblica soltanto games', async () => {
    const [pub] = await asAdmin<{ n: number }>(db, "select count(*)::int n from pg_publication where pubname = 'supabase_realtime'");
    if (!pub.n) return;
    const rows = await asAdmin<{ tablename: string }>(db, "select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    expect(rows.map((r) => r.tablename)).toEqual(['games']);
    expect(schemaSql).toContain('alter publication supabase_realtime add table public.games');
  });

  it('emblemi arbitrari rifiutati', async () => {
    await expectSqlError(asUser(db, U, "select public.create_game('X', '#d7263d', '<svg>')"), 'BAD_AVATAR');
  });
});
