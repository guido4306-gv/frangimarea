import { describe, expect, it } from 'vitest';
import { isObjectiveMet, OBJECTIVES, ranking, scoreOf, TERRITORIES_BY_REGION, TERRITORY_IDS } from '../src/engine/index.ts';
import type { GameState, ObjectiveId } from '../src/engine/index.ts';
import { act, board, expectRule, seatId } from './helpers.ts';

function passTurn(st: GameState): GameState {
  const me = st.players[st.currentSeat].id;
  const t = TERRITORY_IDS.find((x) => st.territories[x].owner === me);
  if (st.turn.reinforcementsLeft && t)
    st = act(st, { type: 'place', player: me, territory: t, count: st.turn.reinforcementsLeft }).state;
  return act(st, { type: 'endTurn', player: me }).state;
}

function regionBoard(regions: (keyof typeof TERRITORIES_BY_REGION)[], objective: ObjectiveId, n = 3) {
  const assign: Record<string, [number, number]> = {};
  for (const r of regions) for (const t of TERRITORIES_BY_REGION[r]) assign[t] = [0, 2];
  assign.cs3 = [1, 2];
  const s = board(n, assign, { rest: n - 1 });
  s.players[0].objective = objective;
  return s;
}

describe('obiettivi segreti', () => {
  it('obiettivi di regione', () => {
    const s = regionBoard(['CG', 'MR'], 'signore_del_nord');
    expect(isObjectiveMet(s, seatId(s, 0), 'signore_del_nord')).toBe(true);
    expect(isObjectiveMet(s, seatId(s, 0), 'fuoco_e_linfa')).toBe(false);
    s.territories.mr4.owner = seatId(s, 1);
    expect(isObjectiveMet(s, seatId(s, 0), 'signore_del_nord')).toBe(false);
  });

  it('obiettivi strategici', () => {
    const s = board(3, { cf1: [0, 1], gp3: [0, 1], cs1: [0, 1], mr1: [0, 1] });
    expect(isObjectiveMet(s, seatId(s, 0), 'custode_sorgenti')).toBe(true);
    s.territories.mr1.owner = seatId(s, 1);
    expect(isObjectiveMet(s, seatId(s, 0), 'custode_sorgenti')).toBe(false);
    const f = board(3, { cg3: [0, 1], av2: [0, 1], mr3: [0, 1], cf2: [0, 1] });
    expect(isObjectiveMet(f, seatId(f, 0), 'fari_e_bastioni')).toBe(true);
  });

  it('Grande Espansione: soglia per numero di giocatori e almeno 2 truppe', () => {
    const assign: Record<string, [number, number]> = {};
    TERRITORY_IDS.slice(0, 15).forEach((t) => (assign[t] = [0, 2]));
    const s = board(4, assign);
    expect(isObjectiveMet(s, seatId(s, 0), 'espansione')).toBe(true); // 4 giocatori: 15
    s.territories[TERRITORY_IDS[0]].troops = 1;
    expect(isObjectiveMet(s, seatId(s, 0), 'espansione')).toBe(false);
  });

  it('ogni obiettivo è raggiungibile (esiste una configurazione che lo soddisfa)', () => {
    for (const o of OBJECTIVES) {
      const assign: Record<string, [number, number]> = {};
      for (const t of TERRITORY_IDS) assign[t] = [0, 2];
      const s = board(2, assign);
      expect(isObjectiveMet(s, seatId(s, 0), o.id), o.id).toBe(true);
    }
  });
});

describe('Ultimatum (vittoria per obiettivo)', () => {
  it("completato a fine turno => Ultimatum; vince se lo mantiene fino al proprio turno successivo", () => {
    let s = regionBoard(['CG', 'MR'], 'signore_del_nord');
    s = passTurn(s);
    expect(s.players[0].ultimatum).toBe(true);
    expect(s.status).toBe('active');
    s = passTurn(s);
    s = passTurn(s);
    expect(s.status).toBe('finished');
    expect(s.winner).toEqual({ playerId: seatId(s, 0), reason: 'objective' });
  });

  it("se un avversario rompe l'obiettivo, l'Ultimatum decade", () => {
    let s = regionBoard(['CG', 'MR'], 'signore_del_nord');
    s = passTurn(s);
    s.territories.mr4.owner = seatId(s, 1); // simulazione di una conquista avversaria
    s = passTurn(s);
    s = passTurn(s);
    expect(s.status).toBe('active');
    expect(s.players[0].ultimatum).toBe(false);
  });

  it('non si dichiara nel round 1', () => {
    let s = regionBoard(['CG', 'MR'], 'signore_del_nord');
    s.round = 1;
    s = passTurn(s);
    expect(s.players[0].ultimatum).toBe(false);
  });
});

describe('limite di round e Prestigio', () => {
  it('il Prestigio si accumula a inizio turno pari al punteggio', () => {
    let s = board(2, { cg1: [0, 2] }, { rest: 1 });
    const p1 = seatId(s, 1);
    const expected = scoreOf(s, p1);
    const before = s.players[1].prestige;
    s = passTurn(s);
    expect(s.players[1].prestige).toBe(before + expected);
  });

  it('al termine dell’ultimo round vince chi ha più Prestigio', () => {
    let s = board(3, { cg1: [0, 1], cg2: [1, 1] }, { rest: 2 });
    s.settings.maxRounds = 3;
    s.round = 3;
    s.players[0].prestige = 500;
    s = passTurn(s);
    s = passTurn(s);
    s = passTurn(s);
    expect(s.status).toBe('finished');
    expect(s.winner?.reason).toBe('score');
    expect(s.winner?.playerId).toBe(seatId(s, 0));
    expect(ranking(s)[0].playerId).toBe(seatId(s, 0));
  });

  it('a pari Prestigio decide il punteggio, poi le truppe, poi il seat più alto', () => {
    const s = board(2, { cg1: [0, 1] }, { rest: 1 });
    s.players.forEach((p) => (p.prestige = 0));
    expect(ranking(s)[0].playerId).toBe(seatId(s, 1));
  });

  it('nessuna azione dopo la fine', () => {
    const s = board(2, {}, { rest: 1 });
    s.status = 'finished';
    expectRule(() => act(s, { type: 'endTurn', player: seatId(s, 0) }), 'GAME_NOT_ACTIVE');
  });
});
