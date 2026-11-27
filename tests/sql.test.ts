import { beforeAll, describe, expect, it } from 'vitest';
import {
  ADJACENCY,
  REGIONS,
  TERRITORIES_BY_REGION,
  TERRITORY_IDS,
  OBJECTIVES,
  STARTING_TROOPS,
  SEAT_TROOP_BONUS,
  createLobby,
  createRng,
  computeReinforcements,
  computeEnergyIncome,
  scoreOf,
  isObjectiveMet,
  isConnectedThroughOwn,
  randInt,
} from '../src/engine/index.ts';
import type { EventId, GameState } from '../src/engine/index.ts';
import { asAdmin, asUser, expectSqlError, freshDb, schemaSql, type Db } from './sql/db.ts';
import { extractSeed, generateMapSeedSql } from '../scripts/mapSeed.ts';
import * as C from '../src/engine/constants.ts';

const U = {
  host: '00000000-0000-4000-8000-000000000001',
  bea: '00000000-0000-4000-8000-000000000002',
  cai: '00000000-0000-4000-8000-000000000003',
  out: '00000000-0000-4000-8000-000000000009',
};

const rpc = async <T = unknown>(db: Db, uid: string | null, fn: string, args: unknown[] = []) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await asUser<{ r: T }>(db, uid, `select public.${fn}(${ph}) as r`, args);
  return rows[0]?.r as T;
};

interface PlayerRow { id: string; user_id: string; seat: number; energy: number; eliminated: boolean }
interface GameRow { id: string; status: string; round: number; current_seat: number; phase: string; reinforcements_left: number; pending_from: string | null; pending_min: number | null; winner_player: string | null; event: string }

async function lobbyOf3(db: Db) {
  const created = await rpc<{ game_id: string; code: string }>(db, U.host, 'create_game', ['Ada', '#ff0000', 'gufo', 12, 90]);
  await rpc(db, U.bea, 'join_game', [created.code.toLowerCase(), 'Bea', '#00ff00', 'volpe']);
  await rpc(db, U.cai, 'join_game', [created.code, 'Cai', '#0000ff', 'orso']);
  await rpc(db, U.bea, 'set_ready', [created.game_id, true]);
  await rpc(db, U.cai, 'set_ready', [created.game_id, true]);
  return created;
}

const game = async (db: Db, id: string) => (await asAdmin<GameRow>(db, 'select * from games where id = $1', [id]))[0];
const players = (db: Db, id: string) => asAdmin<PlayerRow>(db, 'select * from players where game_id = $1 order by seat', [id]);
const terr = (db: Db, id: string) =>
  asAdmin<{ territory_id: string; owner: string; troops: number; fortified: boolean }>(
    db, 'select territory_id, owner, troops, fortified from territories where game_id = $1', [id]);

async function currentUser(db: Db, gameId: string) {
  const g = await game(db, gameId);
  const ps = await players(db, gameId);
  return ps.find((p) => p.seat === g.current_seat)!;
}

describe('schema SQL: struttura e seed', () => {
  it('il seed della mappa in schema.sql coincide con src/engine/map.ts', () => {
    expect(extractSeed(schemaSql)).toBe(generateMapSeedSql());
  });

  it('le costanti SQL coincidono con constants.ts', () => {
    const cfg = Object.fromEntries([...schemaSql.matchAll(/when '([a-z0-9_]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    expect(cfg.energy_cap).toBe(C.ENERGY_CAP);
    expect(cfg.min_reinforcements).toBe(C.MIN_REINFORCEMENTS);
    expect(cfg.resistance_troops).toBe(C.RESISTANCE_TROOPS);
    expect(cfg.resistance_energy).toBe(C.RESISTANCE_ENERGY);
    expect(cfg.pact_duration_rounds).toBe(C.PACT_DURATION_ROUNDS);
    expect(cfg.pact_cooldown_rounds).toBe(C.PACT_COOLDOWN_ROUNDS);
    expect(cfg.betrayal_energy_penalty).toBe(C.BETRAYAL_ENERGY_PENALTY);
    expect(cfg.betrayal_compensation).toBe(C.BETRAYAL_COMPENSATION);
    expect(cfg.traitor_rounds).toBe(C.TRAITOR_ROUNDS);
    expect(cfg.first_landing_max_players).toBe(C.FIRST_LANDING_MAX_PLAYERS);
    expect(cfg.objective_min_round).toBe(C.OBJECTIVE_MIN_ROUND);
    expect(cfg.prestige_start_round).toBe(C.PRESTIGE_START_ROUND);
    expect(cfg.mobilitazione_troops).toBe(C.MOBILITAZIONE_TROOPS);
    expect(cfg.starting_energy_base).toBe(C.STARTING_ENERGY_BASE);
    expect(cfg.conquest_energy_bonus).toBe(C.CONQUEST_ENERGY_BONUS);
    for (const [k, v] of Object.entries(C.PROTOCOL_COST)) expect(cfg[`cost_${k}`]).toBe(v);
    for (const n of [2, 3, 4, 5, 6]) {
      expect(cfg[`starting_troops_${n}`]).toBe(C.STARTING_TROOPS[n]);
      expect(cfg[`expansion_target_${n}`]).toBe(C.EXPANSION_TARGET[n]);
      (C.SEAT_TROOP_BONUS[n] ?? []).forEach((b, seat) => expect(cfg[`seat_bonus_${n}_${seat}`] ?? 0).toBe(b));
    }
    const deck = /array\[('alta_marea'[^\]]+)\]/.exec(schemaSql)![1].replace(/[\s']/g, '').split(',');
    expect(deck.sort()).toEqual([...C.EVENT_DECK].sort());
    const objs = /array\[('signore_del_nord'[^\]]+)\]/.exec(schemaSql)![1].replace(/[\s']/g, '').split(',');
    expect(objs.sort()).toEqual(OBJECTIVES.map((o) => o.id).sort());
  });
});

describe('schema SQL: lobby, accesso e sicurezza', () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });

  it('senza autenticazione non si crea una partita', async () => {
    await expectSqlError(rpc(db, null, 'create_game', ['X', '#123456']), 'NOT_AUTHENTICATED');
  });

  it('validazione profilo e impostazioni', async () => {
    await expectSqlError(rpc(db, U.host, 'create_game', ['', '#123456']), 'BAD_NAME');
    await expectSqlError(rpc(db, U.host, 'create_game', ['Ada', 'rosso']), 'BAD_COLOR');
    await expectSqlError(rpc(db, U.host, 'create_game', ['Ada', '#123456', '', 99, 90]), 'BAD_SETTINGS');
  });

  it('crea, entra con il codice (case-insensitive), colori unici, rientro idempotente', async () => {
    const g = await lobbyOf3(db);
    expect(g.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    await expectSqlError(rpc(db, U.out, 'join_game', [g.code, 'Dan', '#ff0000']), 'COLOR_TAKEN');
    await expectSqlError(rpc(db, U.out, 'join_game', ['ZZZZZZ', 'Dan', '#ff00aa']), 'GAME_NOT_FOUND');
    const again = await rpc<{ rejoined: boolean; game_id: string }>(db, U.bea, 'join_game', [g.code, 'Bea', '#00ff00']);
    expect(again.rejoined).toBe(true);
    expect((await players(db, g.game_id)).length).toBe(3);
  });

  it("solo l'host avvia; dopo l'avvio non si entra più (ma si rientra)", async () => {
    const g = await lobbyOf3(db);
    await expectSqlError(rpc(db, U.bea, 'start_game', [g.game_id]), 'NOT_HOST');
    await rpc(db, U.host, 'start_game', [g.game_id]);
    await expectSqlError(rpc(db, U.host, 'start_game', [g.game_id]), 'NOT_IN_LOBBY');
    await expectSqlError(rpc(db, U.out, 'join_game', [g.code, 'Dan', '#abcdef']), 'GAME_ALREADY_STARTED');
    expect((await rpc<{ rejoined: boolean }>(db, U.cai, 'join_game', [g.code, 'x', '#000000'])).rejoined).toBe(true);
  });

  it('RLS: gli estranei non vedono nulla; ognuno vede solo il proprio obiettivo', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    expect(await asUser(db, U.out, 'select * from games where id = $1', [g.game_id])).toHaveLength(0);
    expect(await asUser(db, U.out, 'select * from territories where game_id = $1', [g.game_id])).toHaveLength(0);
    expect(await asUser(db, U.bea, 'select * from territories where game_id = $1', [g.game_id])).toHaveLength(26);
    const secrets = await asUser<{ user_id: string }>(db, U.bea, 'select * from player_secrets where game_id = $1', [g.game_id]);
    expect(secrets).toHaveLength(1);
    expect(secrets[0].user_id).toBe(U.bea);
    expect(await asUser(db, U.out, 'select * from map_territories')).toHaveLength(26);
  });

  it('anti-cheat: nessuna scrittura diretta, nessun accesso a segreti e funzioni private', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    await expectSqlError(asUser(db, U.host, 'update territories set troops = 99 where game_id = $1', [g.game_id]), 'permission denied');
    await expectSqlError(asUser(db, U.host, 'update players set energy = 10 where user_id = $1', [U.host]), 'permission denied');
    await expectSqlError(asUser(db, U.host, "insert into game_log (game_id, round, kind) values ($1, 1, 'x')", [g.game_id]), 'permission denied');
    await expectSqlError(asUser(db, U.host, 'delete from pacts'), 'permission denied');
    await expectSqlError(asUser(db, U.host, 'select * from game_secrets'), 'permission denied');
    await expectSqlError(asUser(db, U.host, 'select private.die()'), 'permission denied');
    await expectSqlError(asUser(db, U.host, 'select private.finish($1, $2, $3)', [g.game_id, U.host, 'score']), 'permission denied');
  });

  it("le RPC di gioco rifiutano chi non è nella partita", async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    await expectSqlError(rpc(db, U.out, 'end_turn', [g.game_id]), 'NOT_A_PLAYER');
  });

  it('leave_lobby: esce, i seat si ricompattano e l’host passa di mano', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'leave_lobby', [g.game_id]);
    const ps = await players(db, g.game_id);
    expect(ps.map((p) => p.seat)).toEqual([0, 1]);
    const row = (await asAdmin<{ host_user: string }>(db, 'select host_user from games where id = $1', [g.game_id]))[0];
    expect(row.host_user).toBe(ps[0].user_id);
  });
});

describe('schema SQL: lobby avanzata e snapshot', () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });

  it('non si avvia finché tutti gli ospiti non sono pronti', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.bea, 'set_ready', [g.game_id, false]);
    await expectSqlError(rpc(db, U.host, 'start_game', [g.game_id]), 'NOT_READY');
    await rpc(db, U.bea, 'set_ready', [g.game_id, true]);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    expect((await game(db, g.game_id)).status).toBe('active');
  });

  it('espulsione: solo host, solo in lobby, l’espulso non rientra', async () => {
    const g = await lobbyOf3(db);
    const ps = await players(db, g.game_id);
    const bea = ps.find((p) => p.user_id === U.bea)!;
    const host = ps.find((p) => p.user_id === U.host)!;
    await expectSqlError(rpc(db, U.cai, 'kick_player', [g.game_id, bea.id]), 'NOT_HOST');
    await expectSqlError(rpc(db, U.host, 'kick_player', [g.game_id, host.id]), 'BAD_TARGET');
    await rpc(db, U.host, 'kick_player', [g.game_id, bea.id]);
    expect((await players(db, g.game_id)).map((p) => p.seat)).toEqual([0, 1]);
    await expectSqlError(rpc(db, U.bea, 'join_game', [g.code, 'Bea', '#00ff00']), 'KICKED');
    expect(await rpc(db, U.bea, 'get_snapshot', [g.game_id])).toBeNull();
    await rpc(db, U.host, 'start_game', [g.game_id]);
    const cai = (await players(db, g.game_id)).find((p) => p.user_id === U.cai)!;
    await expectSqlError(rpc(db, U.host, 'kick_player', [g.game_id, cai.id]), 'GAME_ALREADY_STARTED');
  });

  it('impostazioni: solo host, validate, azzerano il Pronto', async () => {
    const g = await lobbyOf3(db);
    await expectSqlError(rpc(db, U.bea, 'update_settings', [g.game_id, 10, 75]), 'NOT_HOST');
    await expectSqlError(rpc(db, U.host, 'update_settings', [g.game_id, 3, 75]), 'BAD_SETTINGS');
    await rpc(db, U.host, 'update_settings', [g.game_id, 10, 75]);
    await expectSqlError(rpc(db, U.host, 'start_game', [g.game_id]), 'NOT_READY');
  });

  it('peek_game e get_snapshot non rivelano segreti né identità altrui', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    const peek = await rpc<{ exists: boolean; member: boolean; gameId: string | null }>(db, U.out, 'peek_game', [g.code]);
    expect(peek).toMatchObject({ exists: true, member: false, gameId: null });
    expect(await rpc(db, U.out, 'get_snapshot', [g.game_id])).toBeNull();
    const snap = await rpc<Record<string, unknown> & { players: object[]; territories: object[]; myObjective: string }>(db, U.bea, 'get_snapshot', [g.game_id]);
    expect(snap.territories).toHaveLength(26);
    expect(snap.players).toHaveLength(3);
    expect(snap.myObjective).toBeTruthy();
    const json = JSON.stringify(snap);
    for (const uid of [U.host, U.bea, U.cai]) expect(json).not.toContain(uid);
    expect(json).not.toContain('event_deck');
  });
});

describe('schema SQL: preparazione e turni', () => {
  let db: Db;
  let gameId: string;
  beforeAll(async () => {
    db = await freshDb();
    gameId = (await lobbyOf3(db)).game_id;
    await rpc(db, U.host, 'start_game', [gameId]);
  });

  it('distribuzione iniziale corretta lato server', async () => {
    const ts = await terr(db, gameId);
    const ps = await players(db, gameId);
    expect(ts).toHaveLength(26);
    expect(ts.every((t) => t.troops >= 1 && t.owner)).toBe(true);
    for (const p of ps) {
      const mine = ts.filter((t) => t.owner === p.id);
      expect(mine.reduce((a, t) => a + t.troops, 0)).toBe(STARTING_TROOPS[3] + (SEAT_TROOP_BONUS[3]?.[p.seat] ?? 0));
      expect(p.energy).toBeGreaterThanOrEqual(2 + Math.floor(p.seat / 2));
    }
    for (const r of REGIONS) {
      const owners = new Set(ts.filter((t) => TERRITORIES_BY_REGION[r.id].includes(t.territory_id)).map((t) => t.owner));
      expect(owners.size).toBeGreaterThan(1);
    }
    const objs = await asAdmin<{ objective: string }>(db, 'select objective from player_secrets where game_id = $1', [gameId]);
    expect(new Set(objs.map((o) => o.objective)).size).toBe(3);
    const g = await game(db, gameId);
    expect(g).toMatchObject({ status: 'active', round: 1, current_seat: 0, phase: 'reinforce', event: 'calma' });
    expect(g.reinforcements_left).toBeGreaterThanOrEqual(3);
  });

  it('validazioni del turno', async () => {
    const cur = await currentUser(db, gameId);
    const ps = await players(db, gameId);
    const other = ps.find((p) => p.seat === 1)!;
    const ts = await terr(db, gameId);
    const mine = ts.find((t) => t.owner === cur.id)!;
    const theirs = ts.find((t) => t.owner !== cur.id)!;
    await expectSqlError(rpc(db, other.user_id, 'end_turn', [gameId]), 'NOT_YOUR_TURN');
    await expectSqlError(rpc(db, cur.user_id, 'place_troops', [gameId, theirs.territory_id, 1]), 'NOT_OWNER');
    await expectSqlError(rpc(db, cur.user_id, 'place_troops', [gameId, mine.territory_id, 999]), 'NOT_ENOUGH_REINFORCEMENTS');
    await expectSqlError(rpc(db, cur.user_id, 'place_troops', [gameId, mine.territory_id, 0]), 'BAD_COUNT');
    await expectSqlError(rpc(db, cur.user_id, 'place_troops', [gameId, 'atlantide', 1]), 'UNKNOWN_TERRITORY');
    await expectSqlError(rpc(db, cur.user_id, 'begin_attack', [gameId]), 'REINFORCEMENTS_LEFT');
    await expectSqlError(rpc(db, cur.user_id, 'attack', [gameId, mine.territory_id, theirs.territory_id, 1]), 'WRONG_PHASE');
    await expectSqlError(rpc(db, cur.user_id, 'use_protocol', [gameId, 'hack', null]), 'UNKNOWN_PROTOCOL');
  });

  it('attacco: adiacenza, dadi e risultato calcolati dal server', async () => {
    const cur = await currentUser(db, gameId);
    let ts = await terr(db, gameId);
    // prepara: un territorio proprio forte adiacente via terra a un nemico
    const pick = ts.find((t) => t.owner === cur.id && ADJACENCY[t.territory_id].some((a) => a.kind === 'land' && ts.find((x) => x.territory_id === a.to)!.owner !== cur.id))!;
    const target = ADJACENCY[pick.territory_id].find((a) => a.kind === 'land' && ts.find((x) => x.territory_id === a.to)!.owner !== cur.id)!.to;
    const g = await game(db, gameId);
    await rpc(db, cur.user_id, 'place_troops', [gameId, pick.territory_id, g.reinforcements_left]);
    await rpc(db, cur.user_id, 'begin_attack', [gameId]);
    const far = TERRITORY_IDS.find((t) => !ADJACENCY[pick.territory_id].some((a) => a.to === t) && ts.find((x) => x.territory_id === t)!.owner !== cur.id)!;
    await expectSqlError(rpc(db, cur.user_id, 'attack', [gameId, pick.territory_id, far, 1]), 'NOT_ADJACENT');
    await expectSqlError(rpc(db, cur.user_id, 'attack', [gameId, pick.territory_id, target, 4]), 'BAD_DICE');
    ts = await terr(db, gameId);
    const before = ts.reduce((a, t) => a + t.troops, 0);
    const res = await rpc<{ attackerDice: number[]; defenderDice: number[]; attackerLosses: number; defenderLosses: number; conquered: boolean }>(
      db, cur.user_id, 'attack', [gameId, pick.territory_id, target, 1]);
    expect(res.attackerDice).toHaveLength(1);
    expect(res.attackerLosses + res.defenderLosses).toBe(1);
    const after = (await terr(db, gameId)).reduce((a, t) => a + t.troops, 0);
    expect(after).toBe(before - 1);
    if (res.conquered) {
      const gg = await game(db, gameId);
      expect(gg.pending_from).toBe(pick.territory_id);
      await expectSqlError(rpc(db, cur.user_id, 'end_turn', [gameId]), 'PENDING_CONQUEST');
      await rpc(db, cur.user_id, 'occupy', [gameId, gg.pending_min]);
    }
    await rpc(db, cur.user_id, 'end_turn', [gameId]);
    expect((await game(db, gameId)).current_seat).toBe(1);
  });

  it('timeout: rifiutato prima della scadenza, poi chiunque può reclamarlo', async () => {
    const ps = await players(db, gameId);
    const claimer = ps.find((p) => p.seat === 0)!;
    await expectSqlError(rpc(db, claimer.user_id, 'claim_timeout', [gameId]), 'TOO_EARLY');
    await asAdmin(db, "update games set turn_deadline = now() - interval '1 second' where id = $1", [gameId]);
    await rpc(db, claimer.user_id, 'claim_timeout', [gameId]);
    const g = await game(db, gameId);
    expect(g.current_seat).toBe(2);
  });

  it('diplomazia via RPC: proposta, risposta fuori turno, protezione e tradimento', async () => {
    const ps = await players(db, gameId);
    const cur = await currentUser(db, gameId); // seat 2
    const partner = ps.find((p) => p.seat === 0)!;
    const pactId = await rpc<string>(db, cur.user_id, 'propose_pact', [gameId, partner.id]);
    await expectSqlError(rpc(db, cur.user_id, 'respond_pact', [gameId, pactId, true]), 'NOT_RECIPIENT');
    await rpc(db, partner.user_id, 'respond_pact', [gameId, pactId, true]);
    const pact = (await asAdmin<{ status: string; expires_after_round: number }>(db, 'select * from pacts where id = $1', [pactId]))[0];
    expect(pact.status).toBe('active');
    // trova un confine tra i due e verifica la protezione
    const ts = await terr(db, gameId);
    const g = await game(db, gameId);
    await rpc(db, cur.user_id, 'place_troops', [gameId, ts.find((t) => t.owner === cur.id)!.territory_id, g.reinforcements_left]);
    await rpc(db, cur.user_id, 'begin_attack', [gameId]);
    const border = ts.find((t) => t.owner === cur.id && ADJACENCY[t.territory_id].some((a) => a.kind === 'land' && ts.find((x) => x.territory_id === a.to)!.owner === partner.id));
    if (border) {
      await asAdmin(db, 'update territories set troops = 5 where game_id = $1 and territory_id = $2', [gameId, border.territory_id]);
      const to = ADJACENCY[border.territory_id].find((a) => a.kind === 'land' && ts.find((x) => x.territory_id === a.to)!.owner === partner.id)!.to;
      await expectSqlError(rpc(db, cur.user_id, 'attack', [gameId, border.territory_id, to, 1]), 'PROTECTED_BY_PACT');
      await rpc(db, cur.user_id, 'break_pact', [gameId]);
      await expectSqlError(rpc(db, cur.user_id, 'attack', [gameId, border.territory_id, to, 1]), 'PROTECTED_BY_PACT');
    } else {
      await rpc(db, cur.user_id, 'break_pact', [gameId]);
    }
    const ended = (await asAdmin<{ status: string }>(db, 'select status from pacts where id = $1', [pactId]))[0];
    expect(ended.status).toBe('ended');
    await expectSqlError(rpc(db, cur.user_id, 'propose_pact', [gameId, ps.find((p) => p.seat === 1)!.id]), 'TRAITOR');
  });
});

describe('schema SQL: partita completa giocata solo tramite RPC', () => {
  it('arriva a una conclusione mantenendo gli invarianti', async () => {
    const db = await freshDb();
    const created = await rpc<{ game_id: string }>(db, U.host, 'create_game', ['Ada', '#ff0000', '', 6, 60]);
    await rpc(db, U.bea, 'join_game', [(await asAdmin<{ code: string }>(db, 'select code from games where id=$1', [created.game_id]))[0].code, 'Bea', '#00ff00']);
    const gameId = created.game_id;
    await rpc(db, U.bea, 'set_ready', [gameId, true]);
    await rpc(db, U.host, 'start_game', [gameId]);
    let turns = 0;
    let conquests = 0;
    for (; turns < 40; turns++) {
      const g = await game(db, gameId);
      if (g.status !== 'active') break;
      const me = await currentUser(db, gameId);
      let ts = await terr(db, gameId);
      const owner = (id: string) => ts.find((t) => t.territory_id === id)!.owner;
      const frontier = ts
        .filter((t) => t.owner === me.id && ADJACENCY[t.territory_id].some((a) => a.kind !== 'ford' && owner(a.to) !== me.id))
        .sort((a, b) => b.troops - a.troops);
      const stack = (frontier[0] ?? ts.find((t) => t.owner === me.id)!).territory_id;
      if (g.reinforcements_left > 0) await rpc(db, me.user_id, 'place_troops', [gameId, stack, g.reinforcements_left]);
      try {
        await rpc(db, me.user_id, 'begin_attack', [gameId]);
      } catch {
        await rpc(db, me.user_id, 'end_turn', [gameId]);
        continue;
      }
      for (let k = 0; k < 8; k++) {
        ts = await terr(db, gameId);
        const from = ts.find((t) => t.territory_id === stack)!;
        if (from.owner !== me.id || from.troops < 3) break;
        const ev = (await game(db, gameId)).event;
        const target = ADJACENCY[stack].find((a) => owner(a.to) !== me.id && (a.kind === 'land' || (a.kind === 'sea' && ev !== 'alta_marea')));
        if (!target) break;
        const r = await rpc<{ conquered: boolean }>(db, me.user_id, 'attack', [gameId, stack, target.to, Math.min(ev === 'nebbia' ? 2 : 3, from.troops - 1)]);
        const after = await game(db, gameId);
        if (after.status !== 'active') break;
        if (r.conquered) {
          conquests++;
          await rpc(db, me.user_id, 'occupy', [gameId, after.pending_min]);
          break;
        }
      }
      if ((await game(db, gameId)).status !== 'active') break;
      await rpc(db, me.user_id, 'end_turn', [gameId]);
      // invarianti
      ts = await terr(db, gameId);
      expect(ts.every((t) => t.troops >= 1)).toBe(true);
      const ps = await players(db, gameId);
      for (const p of ps) {
        const n = ts.filter((t) => t.owner === p.id).length;
        expect(p.eliminated ? n === 0 : n > 0).toBe(true);
        expect(p.energy).toBeLessThanOrEqual(10);
      }
    }
    const final = await game(db, gameId);
    expect(final.status).toBe('finished');
    expect(final.winner_player).toBeTruthy();
    expect(conquests).toBeGreaterThan(0);
    // a fine partita gli obiettivi diventano pubblici
    const revealed = await asUser<{ revealed_objective: string | null }>(db, U.bea, 'select revealed_objective from players where game_id = $1', [gameId]);
    expect(revealed.every((r) => r.revealed_objective)).toBe(true);
  });
});

describe('parità SQL ↔ motore TypeScript', () => {
  it('rinforzi, Energia, punteggio, obiettivi e connessioni identici su 60 configurazioni casuali', async () => {
    const db = await freshDb();
    const gameId = (await lobbyOf3(db)).game_id;
    await rpc(db, U.host, 'start_game', [gameId]);
    const ps = await players(db, gameId);
    const rng = createRng(2024);
    const events: EventId[] = ['calma', 'alta_marea', 'bassa_marea', 'blackout', 'corrente_abbondante', 'leva_di_massa', 'rivolta'];

    for (let iter = 0; iter < 60; iter++) {
      const state: GameState = createLobby(ps.map((p) => ({ id: p.id, name: '', color: '', avatar: '' })));
      state.status = 'active';
      state.event = events[iter % events.length];
      state.currentSeat = iter % 3;
      state.turn.secretRoute = iter % 5 === 0;
      // a volte uno dei giocatori ha pochissimi territori (attiva la Resistenza)
      const weights = iter % 3 === 0 ? [1, 6, 6] : [1, 1, 1];
      for (const t of TERRITORY_IDS) {
        const r = randInt(rng, weights[0] + weights[1] + weights[2]);
        const seat = r < weights[0] ? 0 : r < weights[0] + weights[1] ? 1 : 2;
        state.territories[t] = { owner: ps[seat].id, troops: 1 + randInt(rng, 4), fortified: false };
      }
      for (const p of ps) if (!Object.values(state.territories).some((t) => t.owner === p.id)) state.territories[TERRITORY_IDS[p.seat]].owner = p.id;
      // patto attivo in metà dei casi
      const withPact = iter % 2 === 0;
      if (withPact) state.pacts = [{ id: 'x', a: ps[0].id, b: ps[1].id, status: 'active', proposedBy: ps[0].id, createdRound: 1, expiresAfterRound: 99, endedRound: null }];

      await asAdmin(db, 'delete from pacts where game_id = $1', [gameId]);
      if (withPact)
        await asAdmin(db, "insert into pacts (game_id, a, b, proposed_by, status, created_round, expires_after_round) values ($1,$2,$3,$2,'active',1,99)", [gameId, ps[0].id, ps[1].id]);
      await asAdmin(db, 'update games set event = $2, current_seat = $3, secret_route = $4 where id = $1', [gameId, state.event, state.currentSeat, state.turn.secretRoute]);
      for (const t of TERRITORY_IDS)
        await asAdmin(db, 'update territories set owner = $3, troops = $4 where game_id = $1 and territory_id = $2', [gameId, t, state.territories[t].owner, state.territories[t].troops]);

      for (const p of ps) {
        const sql = (
          await asAdmin<{ r: number; e: number; s: number }>(
            db,
            'select private.reinforcements($1,$2) r, private.energy_income($1,$2) e, private.score($1,$2) s',
            [gameId, p.id],
          )
        )[0];
        expect(sql.r, `reinforcements iter ${iter}`).toBe(computeReinforcements(state, p.id).total);
        expect(sql.e, `energy iter ${iter}`).toBe(computeEnergyIncome(state, p.id));
        expect(sql.s, `score iter ${iter}`).toBe(scoreOf(state, p.id));
        for (const o of OBJECTIVES) {
          const met = (await asAdmin<{ m: boolean }>(db, 'select private.objective_met($1,$2,$3) m', [gameId, p.id, o.id]))[0].m;
          expect(met, `${o.id} iter ${iter}`).toBe(isObjectiveMet(state, p.id, o.id));
        }
        const mine = TERRITORY_IDS.filter((t) => state.territories[t].owner === p.id);
        for (let k = 0; k < 4 && mine.length > 1; k++) {
          const a = mine[randInt(rng, mine.length)];
          const b = mine[randInt(rng, mine.length)];
          const c = (await asAdmin<{ c: boolean }>(db, 'select private.connected_own($1,$2,$3,$4) c', [gameId, p.id, a, b]))[0].c;
          expect(c, `connected ${a}->${b} iter ${iter}`).toBe(isConnectedThroughOwn(state, p.id, a, b));
        }
      }
    }
  });
});
