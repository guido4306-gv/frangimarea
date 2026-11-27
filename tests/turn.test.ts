import { describe, expect, it } from 'vitest';
import { TERRITORIES_BY_CONTINENT, TERRITORY_IDS, computeReinforcements } from '../src/engine/index.ts';
import { act, board, expectRule, newGame, seatId, troopsOnBoard } from './helpers.ts';

describe('rinforzi', () => {
  it('territori / 3 per difetto, senza minimo', () => {
    const assign: Record<string, [number, number]> = {};
    TERRITORY_IDS.slice(0, 11).forEach((t, i) => (assign[t] = [0, 1 + i]));
    const s = board(2, assign, { rest: 1 });
    expect(computeReinforcements(s, seatId(s, 0)).territories).toBe(3);
    const tiny = board(2, { madagascar: [0, 3], islanda: [0, 2] }, { rest: 1 });
    expect(computeReinforcements(tiny, seatId(tiny, 0)).total).toBe(0);
  });

  it('bonus continente solo con il controllo completo', () => {
    const assign: Record<string, [number, number]> = {};
    for (const t of TERRITORIES_BY_CONTINENT.OC) assign[t] = [0, 1];
    for (const t of TERRITORIES_BY_CONTINENT.SA) assign[t] = [0, 1];
    const s = board(2, assign, { rest: 1 });
    expect(computeReinforcements(s, seatId(s, 0))).toEqual({ territories: 3, continents: 2 + 3, total: 8 });
    s.territories.australia.owner = seatId(s, 1);
    expect(computeReinforcements(s, seatId(s, 0)).continents).toBe(3);
  });

  it('piazzamento: solo propri territori, non oltre i rinforzi; poi attacco', () => {
    const s = board(2, { cina: [0, 2] }, { rest: 1, phase: 'reinforce' });
    s.turn.reinforcementsLeft = 4;
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'place', player: me, territory: 'india', count: 1 }), 'NOT_OWNER');
    expectRule(() => act(s, { type: 'place', player: me, territory: 'cina', count: 5 }), 'NOT_ENOUGH_REINFORCEMENTS');
    expectRule(() => act(s, { type: 'place', player: me, territory: 'cina', count: 0 }), 'BAD_COUNT');
    expectRule(() => act(s, { type: 'beginAttack', player: me }), 'REINFORCEMENTS_LEFT');
    expectRule(() => act(s, { type: 'endTurn', player: me }), 'REINFORCEMENTS_LEFT');
    let out = act(s, { type: 'place', player: me, territory: 'cina', count: 4 }).state;
    expect(out.territories.cina.troops).toBe(6);
    out = act(out, { type: 'beginAttack', player: me }).state;
    expect(out.phase).toBe('attack');
  });

  it('solo chi è di turno può agire', () => {
    const s = newGame(3);
    expectRule(() => act(s, { type: 'endTurn', player: s.players[1].id }), 'NOT_YOUR_TURN');
  });
});

describe('spostamento e fine turno', () => {
  it('un solo spostamento tra territori confinanti, lasciando almeno 1 armata; poi il turno passa', () => {
    const s = board(2, { cina: [0, 6], india: [0, 1], giappone: [0, 1] }, { rest: 1 });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'fortify', player: me, from: 'india', to: 'cina', count: 1 }), 'NOT_ENOUGH_TROOPS');
    const far = board(2, { cina: [0, 6], brasile: [0, 1] }, { rest: 1 });
    expectRule(() => act(far, { type: 'fortify', player: me, from: 'cina', to: 'brasile', count: 1 }), 'NOT_ADJACENT');
    expectRule(() => act(s, { type: 'fortify', player: me, from: 'cina', to: 'india', count: 6 }), 'NOT_ENOUGH_TROOPS');
    const out = act(s, { type: 'fortify', player: me, from: 'cina', to: 'giappone', count: 5 }).state;
    expect(out.territories.giappone.troops).toBe(6);
    expect(out.currentSeat).toBe(1);
  });

  it('pesca una carta a fine turno solo se ha conquistato', () => {
    const s = board(2, {}, { rest: 1 });
    const me = seatId(s, 0);
    let out = act(s, { type: 'endTurn', player: me }).state;
    expect(out.players[0].cards).toHaveLength(0);
    s.turn.conquered = true;
    const top = s.deck.at(-1);
    out = act(s, { type: 'endTurn', player: me }).state;
    expect(out.players[0].cards).toEqual([top]);
    expect(out.deck).toHaveLength(43);
  });

  it('mazzo esaurito: si rimescolano gli scarti', () => {
    const s = board(2, {}, { rest: 1 });
    s.deck = [];
    s.discard = [5, 6, 7];
    s.turn.conquered = true;
    const out = act(s, { type: 'endTurn', player: seatId(s, 0) }).state;
    expect(out.players[0].cards).toHaveLength(1);
    expect(out.deck.length + out.discard.length).toBe(2);
  });

  it('il round avanza dopo l’ultimo giocatore e salta gli eliminati', () => {
    const s = board(3, { cina: [0, 3], india: [1, 2] }, { rest: 2 });
    s.players[1].eliminated = true;
    s.territories.india.owner = seatId(s, 2);
    let out = act(s, { type: 'endTurn', player: seatId(s, 0) }).state;
    expect(out.currentSeat).toBe(2);
    out.turn.reinforcementsLeft = 0;
    out = act(out, { type: 'endTurn', player: seatId(out, 2) }).state;
    expect(out.round).toBe(2);
    expect(out.currentSeat).toBe(0);
  });

  it('limite di round facoltativo: vince chi ha più territori', () => {
    const s = board(2, { cina: [0, 3] }, { rest: 1, round: 5 });
    s.settings.maxRounds = 5;
    s.currentSeat = 1;
    const out = act(s, { type: 'endTurn', player: seatId(s, 1) }).state;
    expect(out.status).toBe('finished');
    expect(out.winner).toEqual({ playerId: seatId(s, 1), reason: 'rounds' });
  });

  it('timeout: completa i rinforzi e passa il turno; in preparazione completa il giro', () => {
    const s = board(2, { cina: [0, 3] }, { rest: 1, phase: 'reinforce' });
    s.turn.reinforcementsLeft = 4;
    const before = troopsOnBoard(s);
    const out = act(s, { type: 'timeout', player: seatId(s, 1) }).state;
    expect(troopsOnBoard(out)).toBe(before + 4);
    expect(out.currentSeat).toBe(1);
    const g = newGame(3);
    const t = act(g, { type: 'timeout', player: g.players[2].id }).state;
    expect(t.currentSeat).toBe(1);
    expect(troopsOnBoard(t)).toBe(troopsOnBoard(g) + 3);
  });

  it('timeout in combattimento: non chiude il turno, passa allo spostamento', () => {
    const s = board(2, { cina: [0, 6], india: [1, 1] }, { rest: 1 });
    const out = act(s, { type: 'timeout', player: seatId(s, 1) }).state;
    expect(out.phase).toBe('fortify');
    expect(out.currentSeat).toBe(0);
    expect(out.log.some((l) => l.kind === 'attack_timeout')).toBe(true);
    // un secondo timeout, nello spostamento, chiude il turno
    expect(act(out, { type: 'timeout', player: seatId(s, 1) }).state.currentSeat).toBe(1);
  });

  it('timeout con conquista in sospeso: occupa col minimo, poi spostamento', () => {
    const s = board(3, { cina: [0, 6], india: [0, 0] }, { rest: 2 });
    s.turn.pendingConquest = { from: 'cina', to: 'india', min: 3 };
    const out = act(s, { type: 'timeout', player: seatId(s, 1) }).state;
    expect(out.territories.india.troops).toBe(3);
    expect(out.turn.pendingConquest).toBeNull();
    expect(out.phase).toBe('fortify');
  });
});
