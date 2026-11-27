import { describe, expect, it } from 'vitest';
import { LINKS } from '../src/engine/index.ts';
import { asAdmin, asUser, freshDb, schemaSql } from './sql/db.ts';

describe('schema SQL', () => {
  it('si può rieseguire su un database già inizializzato (aggiornamenti)', async () => {
    const db = await freshDb();
    await db.exec(schemaSql);
    const r = await db.query<{ n: number }>('select count(*)::int n from public.map_links');
    expect(r.rows[0].n).toBe(LINKS.length * 2);
  });

  it('la pulizia delle partite vecchie (DEPLOY.md) cancella tutto a cascata', async () => {
    const db = await freshDb();
    const u = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
    const [{ r: g }] = await asUser<{ r: { game_id: string; code: string } }>(db, u[0], "select public.create_game('A', '#d7263d') r");
    await asUser(db, u[1], "select public.join_game($1, 'B', '#1b6ca8')", [g.code]);
    await asUser(db, u[1], 'select public.set_ready($1, true)', [g.game_id]);
    await asUser(db, u[0], 'select public.start_game($1)', [g.game_id]);
    await db.exec("update public.games set updated_at = now() - interval '40 days'");
    await db.exec("delete from public.games where updated_at < now() - interval '30 days'");
    for (const t of ['games', 'players', 'territories', 'player_secrets', 'game_secrets', 'game_log'])
      expect((await asAdmin(db, `select 1 from public.${t}`)).length, t).toBe(0);
  });
});
