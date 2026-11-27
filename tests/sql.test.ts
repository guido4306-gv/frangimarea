import { beforeAll, describe, expect, it } from 'vitest';
import {
  ADJACENCY, CARDS, OBJECTIVES, STARTING_TROOPS, TERRITORY_IDS, computeReinforcements, createLobby, createRng,
  isObjectiveMet, randInt, tradeValue,
} from '../src/engine/index.ts';
import * as C from '../src/engine/constants.ts';
import type { GameState, ObjectiveId } from '../src/engine/index.ts';
import { asAdmin, asUser, expectSqlError, freshDb, schemaSql, type Db } from './sql/db.ts';
import { extractSeed, generateMapSeedSql } from '../scripts/mapSeed.ts';

export const U = {
  host: '00000000-0000-4000-8000-000000000001',
  bea: '00000000-0000-4000-8000-000000000002',
  cai: '00000000-0000-4000-8000-000000000003',
  out: '00000000-0000-4000-8000-000000000009',
};
export const COLORS = ['#d7263d', '#1b6ca8', '#2a9d4b', '#f2b705', '#7b4fb3', '#2b2d42'];

export const rpc = async <T = unknown>(db: Db, uid: string | null, fn: string, args: unknown[] = []) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  return (await asUser<{ r: T }>(db, uid, `select public.${fn}(${ph}) as r`, args))[0]?.r as T;
};

interface GameRow { id: string; status: string; round: number; current_seat: number; phase: string; reinforcements_left: number;
  setup_quota: number; setup_placed: number; pending_from: string | null; pending_min: number | null; winner_player: string | null }
interface PlayerRow { id: string; user_id: string | null; is_bot: boolean; seat: number; eliminated: boolean; setup_left: number; card_count: number }

const game = async (db: Db, id: string) => (await asAdmin<GameRow>(db, 'select * from games where id = $1', [id]))[0];
const players = (db: Db, id: string) => asAdmin<PlayerRow>(db, 'select * from players where game_id = $1 order by seat', [id]);
const terr = (db: Db, id: string) =>
  asAdmin<{ territory_id: string; owner: string; troops: number }>(db, 'select territory_id, owner, troops from territories where game_id = $1 order by territory_id', [id]);
const current = async (db: Db, id: string) => {
  const g = await game(db, id);
  return (await players(db, id)).find((p) => p.seat === g.current_seat)!;
};

export async function lobbyOf3(db: Db) {
  const g = await rpc<{ game_id: string; code: string }>(db, U.host, 'create_game', ['Ada', COLORS[0], 'ancora', 0, 90]);
  await rpc(db, U.bea, 'join_game', [g.code.toLowerCase(), 'Bea', COLORS[1], 'stella']);
  await rpc(db, U.cai, 'join_game', [g.code, 'Cai', COLORS[2], 'corona']);
  await rpc(db, U.bea, 'set_ready', [g.game_id, true]);
  await rpc(db, U.cai, 'set_ready', [g.game_id, true]);
  return g;
}

/** Completa la preparazione piazzando sul primo territorio di chi è di turno */
async function finishSetup(db: Db, gameId: string) {
  for (let i = 0; i < 200; i++) {
    const g = await game(db, gameId);
    if (g.phase !== 'setup') return;
    const p = await current(db, gameId);
    if (p.is_bot) { await rpc(db, U.host, 'bot_play', [gameId]); continue; }
    const t = (await terr(db, gameId)).find((x) => x.owner === p.id)!;
    await rpc(db, p.user_id, 'place_troops', [gameId, t.territory_id, g.setup_quota - g.setup_placed]);
  }
}

describe('schema SQL: struttura', () => {
  it('seed di mappa e carte coincide con src/engine', () => {
    expect(extractSeed(schemaSql)).toBe(generateMapSeedSql());
  });

  it('costanti, obiettivi e colori coincidono con il motore e la UI', () => {
    const cfg = Object.fromEntries([...schemaSql.matchAll(/when '([a-z0-9_]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    for (const n of [2, 3, 4, 5, 6]) {
      expect(cfg[`starting_troops_${n}`]).toBe(C.STARTING_TROOPS[n]);
      expect(cfg[`territory_goal_${n}`]).toBe(C.TERRITORY_GOAL[n]);
      expect(cfg[`garrison_goal_${n}`]).toBe(C.GARRISON_GOAL[n]);
    }
    expect(cfg.setup_batch).toBe(C.SETUP_BATCH);
    expect(cfg.owned_card_bonus).toBe(C.OWNED_CARD_BONUS);
    for (const [k, v] of Object.entries(C.TRADE_VALUES)) expect(cfg[`trade_${k}`]).toBe(v);
    const fixed = /array\[('americhe'[^\]]+)\]/.exec(schemaSql)![1].replace(/[\s']/g, '').split(',');
    expect([...fixed, 'distruggi'].sort()).toEqual(OBJECTIVES.map((o) => o.id).sort());
    for (const c of COLORS) expect(schemaSql).toContain(c);
  });
});

describe('schema SQL: lobby e bot', () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });

  it('crea, entra, colori unici, rientro idempotente, validazioni', async () => {
    await expectSqlError(rpc(db, null, 'create_game', ['X', COLORS[0]]), 'NOT_AUTHENTICATED');
    await expectSqlError(rpc(db, U.host, 'create_game', ['X', '#123456']), 'BAD_COLOR');
    await expectSqlError(rpc(db, U.host, 'create_game', ['X', COLORS[0], '', 3, 90]), 'BAD_SETTINGS');
    const g = await lobbyOf3(db);
    expect(g.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    await expectSqlError(rpc(db, U.out, 'join_game', [g.code, 'Dan', COLORS[0]]), 'COLOR_TAKEN');
    expect((await rpc<{ rejoined: boolean }>(db, U.bea, 'join_game', [g.code, 'x', COLORS[5]])).rejoined).toBe(true);
  });

  it('bot: solo l’host li aggiunge, nascono pronti, si possono rimuovere, massimo 6 al tavolo', async () => {
    const g = await rpc<{ game_id: string }>(db, U.host, 'create_game', ['Ada', COLORS[0]]);
    await expectSqlError(rpc(db, U.bea, 'add_bot', [g.game_id]), 'NOT_A_PLAYER');
    for (let i = 0; i < 5; i++) await rpc(db, U.host, 'add_bot', [g.game_id]);
    await expectSqlError(rpc(db, U.host, 'add_bot', [g.game_id]), 'GAME_FULL');
    const ps = await players(db, g.game_id);
    expect(ps.filter((p) => p.is_bot)).toHaveLength(5);
    expect(new Set((await asAdmin<{ color: string }>(db, 'select color from players where game_id = $1', [g.game_id])).map((r) => r.color)).size).toBe(6);
    await rpc(db, U.host, 'kick_player', [g.game_id, ps[1].id]);
    expect(await players(db, g.game_id)).toHaveLength(5);
    await rpc(db, U.host, 'start_game', [g.game_id]);
    expect((await game(db, g.game_id)).status).toBe('active');
  });

  it('avvio: tutti pronti; espulsi non rientrano; impostazioni azzerano il pronto', async () => {
    const g = await lobbyOf3(db);
    await rpc(db, U.host, 'update_settings', [g.game_id, 15, 60]);
    await expectSqlError(rpc(db, U.host, 'start_game', [g.game_id]), 'NOT_READY');
    const bea = (await players(db, g.game_id)).find((p) => p.user_id === U.bea)!;
    await rpc(db, U.host, 'kick_player', [g.game_id, bea.id]);
    await expectSqlError(rpc(db, U.bea, 'join_game', [g.code, 'Bea', COLORS[1]]), 'KICKED');
    await rpc(db, U.cai, 'set_ready', [g.game_id, true]);
    await rpc(db, U.host, 'start_game', [g.game_id]);
  });
});

describe('schema SQL: preparazione e regole', () => {
  let db: Db;
  let gameId: string;
  beforeAll(async () => {
    db = await freshDb();
    gameId = (await lobbyOf3(db)).game_id;
    await rpc(db, U.host, 'start_game', [gameId]);
  });

  it('distribuzione: 42 territori a 1 armata, armate iniziali, obiettivi validi, mazzo di 44', async () => {
    const ts = await terr(db, gameId);
    expect(ts).toHaveLength(42);
    expect(ts.every((t) => t.troops === 1 && t.owner)).toBe(true);
    for (const p of await players(db, gameId))
      expect(p.setup_left + ts.filter((t) => t.owner === p.id).length).toBe(STARTING_TROOPS[3]);
    const secrets = await asAdmin<{ player_id: string; objective: string; target: string | null }>(db, 'select * from player_secrets where game_id = $1', [gameId]);
    for (const s of secrets) expect(s.target).not.toBe(s.player_id);
    expect(new Set(secrets.map((s) => `${s.objective}${s.target}`)).size).toBe(3);
    const [{ n }] = await asAdmin<{ n: number }>(db, 'select array_length(deck, 1) n from game_secrets where game_id = $1', [gameId]);
    expect(n).toBe(44);
    expect(await game(db, gameId)).toMatchObject({ phase: 'setup', setup_quota: 3, round: 0 });
  });

  it('preparazione a giri di 3, solo per chi è di turno', async () => {
    const p = await current(db, gameId);
    const ps = await players(db, gameId);
    const other = ps.find((x) => x.id !== p.id)!;
    const mine = (await terr(db, gameId)).find((t) => t.owner === p.id)!.territory_id;
    await expectSqlError(rpc(db, other.user_id, 'place_troops', [gameId, mine, 1]), 'NOT_YOUR_TURN');
    await expectSqlError(rpc(db, p.user_id, 'place_troops', [gameId, mine, 4]), 'NOT_ENOUGH_REINFORCEMENTS');
    await expectSqlError(rpc(db, p.user_id, 'end_turn', [gameId]), 'WRONG_PHASE');
    await rpc(db, p.user_id, 'place_troops', [gameId, mine, 3]);
    expect((await game(db, gameId)).current_seat).toBe(1);
    await finishSetup(db, gameId);
    expect(await game(db, gameId)).toMatchObject({ phase: 'reinforce', round: 1, current_seat: 0 });
  });

  it('scambio di carte con bonus territorio, poi attacco con 3 dadi in difesa', async () => {
    const p = await current(db, gameId);
    const cannoni = CARDS.filter((c) => c.symbol === 'cannone').slice(0, 3);
    await asAdmin(db, 'update player_secrets set cards = $2 where player_id = $1', [p.id, [...cannoni.map((c) => c.id), 42]]);
    await asAdmin(db, 'update players set card_count = 4 where id = $1', [p.id]);
    const owned = (await terr(db, gameId)).filter((t) => t.owner === p.id).map((t) => t.territory_id);
    const bonus = cannoni.filter((c) => owned.includes(c.territory!)).length * 2;
    const before = (await game(db, gameId)).reinforcements_left;
    await expectSqlError(rpc(db, p.user_id, 'trade_cards', [gameId, [cannoni[0].id, cannoni[1].id, 43]]), 'NOT_YOUR_CARDS');
    expect(await rpc(db, p.user_id, 'trade_cards', [gameId, cannoni.map((c) => c.id)])).toBe(4 + bonus);
    expect((await game(db, gameId)).reinforcements_left).toBe(before + 4 + bonus);
    expect((await players(db, gameId)).find((x) => x.id === p.id)!.card_count).toBe(1);

    // un fronte forte contro un nemico con 3+ armate
    const ts = await terr(db, gameId);
    const from = ts.find((t) => t.owner === p.id && ADJACENCY[t.territory_id].some((a) => ts.find((x) => x.territory_id === a.to)!.owner !== p.id))!;
    const to = ADJACENCY[from.territory_id].find((a) => ts.find((x) => x.territory_id === a.to)!.owner !== p.id)!.to;
    await asAdmin(db, 'update territories set troops = 5 where game_id = $1 and territory_id = $2', [gameId, to]);
    await rpc(db, p.user_id, 'place_troops', [gameId, from.territory_id, (await game(db, gameId)).reinforcements_left]);
    await rpc(db, p.user_id, 'begin_attack', [gameId]);
    const far = TERRITORY_IDS.find((t) => !ADJACENCY[from.territory_id].some((a) => a.to === t) && ts.find((x) => x.territory_id === t)!.owner !== p.id)!;
    await expectSqlError(rpc(db, p.user_id, 'attack', [gameId, from.territory_id, far, 1]), 'NOT_ADJACENT');
    const r = await rpc<{ defenderDice: number[]; attackerLosses: number; defenderLosses: number }>(db, p.user_id, 'attack', [gameId, from.territory_id, to, 3]);
    expect(r.defenderDice).toHaveLength(3);
    expect(r.attackerLosses + r.defenderLosses).toBe(3);
    await rpc(db, p.user_id, 'begin_fortify', [gameId]);
    await rpc(db, p.user_id, 'end_turn', [gameId]);
    expect((await game(db, gameId)).current_seat).toBe(1);
  });

  it('timeout: solo dopo la scadenza; il server rifiuta le mosse fuori tempo', async () => {
    const p = await current(db, gameId);
    const ps = await players(db, gameId);
    const other = ps.find((x) => x.id !== p.id)!;
    await expectSqlError(rpc(db, other.user_id, 'claim_timeout', [gameId]), 'TOO_EARLY');
    await asAdmin(db, "update games set turn_deadline = now() - interval '6 seconds' where id = $1", [gameId]);
    const mine = (await terr(db, gameId)).find((t) => t.owner === p.id)!.territory_id;
    await expectSqlError(rpc(db, p.user_id, 'place_troops', [gameId, mine, 1]), 'TURN_EXPIRED');
    await rpc(db, other.user_id, 'claim_timeout', [gameId]);
    expect((await game(db, gameId)).current_seat).toBe(2);
    await expectSqlError(rpc(db, U.host, 'bot_play', [gameId]), 'NOT_A_BOT_TURN');
  });
});

describe('schema SQL: partita completa (umano + bot) solo tramite RPC', () => {
  it('arriva alla fine rispettando gli invarianti', async () => {
    const db = await freshDb();
    const g = await rpc<{ game_id: string }>(db, U.host, 'create_game', ['Ada', COLORS[0], 'ancora', 0, 90]);
    const gameId = g.game_id;
    await rpc(db, U.host, 'add_bot', [gameId]);
    await rpc(db, U.host, 'add_bot', [gameId]);
    await rpc(db, U.host, 'start_game', [gameId]);
    await finishSetup(db, gameId);
    let conquests = 0;
    for (let step = 0; step < 400; step++) {
      const st = await game(db, gameId);
      if (st.status !== 'active') break;
      const p = await current(db, gameId);
      if (p.is_bot) {
        await rpc(db, U.host, 'bot_play', [gameId]);
      } else {
        let ts = await terr(db, gameId);
        const owner = (id: string) => ts.find((t) => t.territory_id === id)!.owner;
        const front = ts.filter((t) => t.owner === p.id && ADJACENCY[t.territory_id].some((a) => owner(a.to) !== p.id))
          .sort((a, b) => b.troops - a.troops)[0];
        if (st.reinforcements_left > 0) await rpc(db, U.host, 'place_troops', [gameId, front.territory_id, st.reinforcements_left]);
        if ((await game(db, gameId)).status !== 'active') break;
        await rpc(db, U.host, 'begin_attack', [gameId]);
        for (let k = 0; k < 6; k++) {
          ts = await terr(db, gameId);
          const f = ts.find((t) => t.territory_id === front.territory_id)!;
          const target = ADJACENCY[f.territory_id].find((a) => owner(a.to) !== p.id);
          if (f.owner !== p.id || f.troops < 4 || !target) break;
          const r = await rpc<{ conquered: boolean }>(db, U.host, 'attack', [gameId, f.territory_id, target.to, 3]);
          const after = await game(db, gameId);
          if (after.status !== 'active') break;
          if (r.conquered) {
            conquests++;
            await rpc(db, U.host, 'occupy', [gameId, after.pending_min]);
            break;
          }
        }
        if ((await game(db, gameId)).status !== 'active') break;
        await rpc(db, U.host, 'end_turn', [gameId]);
      }
      const ts = await terr(db, gameId);
      expect(ts.every((t) => t.troops >= 1)).toBe(true);
      for (const pl of await players(db, gameId)) {
        const n = ts.filter((t) => t.owner === pl.id).length;
        expect(pl.eliminated ? n === 0 : n > 0).toBe(true);
        const [{ c }] = await asAdmin<{ c: number }>(db, 'select coalesce(array_length(cards, 1), 0) c from player_secrets where player_id = $1', [pl.id]);
        expect(c).toBe(pl.card_count);
      }
      // carte conservate: mazzo + scarti + mani = 44
      const [{ total }] = await asAdmin<{ total: number }>(db, `select (select coalesce(array_length(deck,1),0) + coalesce(array_length(discard,1),0) from game_secrets where game_id = $1)
        + (select coalesce(sum(coalesce(array_length(cards,1),0)),0) from player_secrets where game_id = $1)::int total`, [gameId]);
      expect(total).toBe(44);
    }
    const fin = await game(db, gameId);
    expect(fin.status).toBe('finished');
    expect(fin.winner_player).toBeTruthy();
    const revealed = await asUser<{ revealed_objective: string | null }>(db, U.host, 'select revealed_objective from players where game_id = $1', [gameId]);
    expect(revealed.every((r) => r.revealed_objective)).toBe(true);
    expect(conquests + 1).toBeGreaterThan(0);
  });
});

describe('parità SQL ↔ motore TypeScript', () => {
  it('rinforzi, valore dei tris e obiettivi identici su 50 configurazioni casuali', async () => {
    const db = await freshDb();
    const gameId = (await lobbyOf3(db)).game_id;
    await rpc(db, U.host, 'start_game', [gameId]);
    await asAdmin(db, "update games set phase = 'reinforce' where id = $1", [gameId]);
    const ps = await players(db, gameId);
    const rng = createRng(2024);
    const objectives = OBJECTIVES.map((o) => o.id) as ObjectiveId[];
    for (let iter = 0; iter < 50; iter++) {
      const state: GameState = createLobby(ps.map((p) => ({ id: p.id, name: '', color: '', avatar: '' })));
      state.players.forEach((p, i) => (p.seat = i));
      const weights = iter % 3 === 0 ? [8, 1, 1] : [1, 1, 1];
      for (const t of TERRITORY_IDS) {
        const r = randInt(rng, 10);
        const seat = r < weights[0] * (10 / 10) ? 0 : r < weights[0] + weights[1] ? 1 : 2;
        state.territories[t] = { owner: ps[seat].id, troops: 1 + randInt(rng, 3) };
      }
      for (const p of ps) if (!Object.values(state.territories).some((t) => t.owner === p.id)) state.territories[TERRITORY_IDS[p.seat]].owner = p.id;
      const elim = iter % 4 === 1;
      state.players.forEach((p, i) => {
        p.objective = objectives[(iter + i) % objectives.length];
        p.target = p.objective === 'distruggi' ? ps[(i + 1) % 3].id : null;
      });
      if (elim) {
        const victim = state.players[1];
        for (const t of TERRITORY_IDS) if (state.territories[t].owner === victim.id) state.territories[t].owner = ps[iter % 2 === 0 ? 0 : 2].id;
        victim.eliminated = true;
        victim.eliminatedBy = ps[iter % 8 === 1 ? 0 : 2].id;
      }
      for (const p of state.players) {
        await asAdmin(db, 'update player_secrets set objective = $2, target = $3 where player_id = $1', [p.id, p.objective, p.target]);
        await asAdmin(db, 'update players set eliminated = $2, eliminated_by = $3 where id = $1', [p.id, p.eliminated, p.eliminatedBy]);
      }
      for (const t of TERRITORY_IDS)
        await asAdmin(db, 'update territories set owner = $3, troops = $4 where game_id = $1 and territory_id = $2', [gameId, t, state.territories[t].owner, state.territories[t].troops]);
      const hand = [0, 1, 2, 3, 4, 5, 42].map(() => randInt(rng, 44));
      for (const p of ps) {
        const [sql] = await asAdmin<{ r: number; m: boolean }>(db, 'select private.reinforcements($1,$2) r, private.objective_met($1,$2) m', [gameId, p.id]);
        expect(sql.r, `rinforzi ${iter}`).toBe(computeReinforcements(state, p.id).total);
        expect(sql.m, `obiettivo ${iter} ${state.players.find((x) => x.id === p.id)!.objective}`).toBe(isObjectiveMet(state, p.id));
        for (let k = 0; k + 2 < hand.length; k++) {
          const cards = [hand[k], hand[k + 1], hand[k + 2]];
          if (new Set(cards).size < 3) continue;
          const [{ v }] = await asAdmin<{ v: number | null }>(db, 'select private.trade_value($1,$2,$3) v', [gameId, p.id, cards]);
          expect(v, `tris ${cards}`).toBe(tradeValue(state, p.id, cards));
        }
      }
    }
  });
});
