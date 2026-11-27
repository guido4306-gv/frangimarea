import { describe, expect, it } from 'vitest';
import { CARDS, bestTrade, trisValue, tradeValue } from '../src/engine/index.ts';
import { act, board, expectRule, seatId } from './helpers.ts';

describe('carte e tris', () => {
  it('mazzo: 42 territori (14 per simbolo) + 2 jolly', () => {
    expect(CARDS).toHaveLength(44);
    for (const s of ['fante', 'cavaliere', 'cannone']) expect(CARDS.filter((c) => c.symbol === s)).toHaveLength(14);
    expect(CARDS.filter((c) => c.symbol === 'jolly')).toHaveLength(2);
    expect(new Set(CARDS.filter((c) => c.territory).map((c) => c.territory)).size).toBe(42);
  });

  it('valori fissi dei tris', () => {
    expect(trisValue(['cannone', 'cannone', 'cannone'])).toBe(4);
    expect(trisValue(['fante', 'fante', 'fante'])).toBe(6);
    expect(trisValue(['cavaliere', 'cavaliere', 'cavaliere'])).toBe(8);
    expect(trisValue(['fante', 'cavaliere', 'cannone'])).toBe(10);
    expect(trisValue(['jolly', 'fante', 'fante'])).toBe(12);
    expect(trisValue(['cannone', 'jolly', 'cannone'])).toBe(12);
  });

  it('combinazioni non valide', () => {
    expect(trisValue(['fante', 'fante', 'cannone'])).toBeNull();
    expect(trisValue(['jolly', 'fante', 'cannone'])).toBeNull();
    expect(trisValue(['jolly', 'jolly', 'fante'])).toBeNull();
    expect(trisValue(['fante', 'fante'])).toBeNull();
  });

  it('+2 per ogni territorio raffigurato posseduto', () => {
    const cannoni = CARDS.filter((c) => c.symbol === 'cannone').slice(0, 3);
    const s = board(2, { [cannoni[0].territory!]: [0, 1], [cannoni[1].territory!]: [0, 1] }, { rest: 1 });
    expect(tradeValue(s, seatId(s, 0), cannoni.map((c) => c.id))).toBe(4 + 2 * 2);
    expect(tradeValue(s, seatId(s, 1), cannoni.map((c) => c.id))).toBe(4 + 2);
  });

  it('lo scambio aggiunge armate, scarta le carte e si fa solo in fase di rinforzo', () => {
    const fanti = CARDS.filter((c) => c.symbol === 'fante').slice(0, 3).map((c) => c.id);
    const s = board(2, {}, { rest: 1, phase: 'reinforce' });
    const me = seatId(s, 0);
    const cav = CARDS.find((c) => c.symbol === 'cavaliere')!.id;
    s.players[0].cards = [...fanti, 42, cav];
    const out = act(s, { type: 'trade', player: me, cards: fanti }).state;
    expect(out.turn.reinforcementsLeft).toBe(6);
    expect(out.players[0].cards).toEqual([42, cav]);
    expect(out.discard).toEqual(fanti);
    expectRule(() => act(s, { type: 'trade', player: me, cards: [fanti[0], fanti[1], cav] }), 'BAD_TRIS');
    expect(act(s, { type: 'trade', player: me, cards: [fanti[0], fanti[1], 42] }).state.turn.reinforcementsLeft).toBe(12);
    expectRule(() => act(s, { type: 'trade', player: me, cards: [fanti[0], fanti[1], 43] }), 'NOT_YOUR_CARDS');
    expectRule(() => act(s, { type: 'trade', player: me, cards: [fanti[0], fanti[0], fanti[1]] }), 'NOT_YOUR_CARDS');
    s.phase = 'attack';
    expectRule(() => act(s, { type: 'trade', player: me, cards: fanti }), 'WRONG_PHASE');
  });

  it('bestTrade sceglie il tris più ricco', () => {
    const s = board(2, {}, { rest: 1 });
    const hand = [CARDS.find((c) => c.symbol === 'fante')!.id, CARDS.find((c) => c.symbol === 'cavaliere')!.id,
      CARDS.find((c) => c.symbol === 'cannone')!.id, 42, CARDS.filter((c) => c.symbol === 'cannone')[1].id];
    expect(bestTrade(s, seatId(s, 0), hand)!.value).toBe(12);
    expect(bestTrade(s, seatId(s, 0), hand.slice(0, 2))).toBeNull();
  });
});
