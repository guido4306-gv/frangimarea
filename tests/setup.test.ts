import { describe, expect, it } from 'vitest';
import { CONTINENTS, STARTING_TROOPS, TERRITORY_IDS, createRng, ownedBy, startGame, computeReinforcements } from '../src/engine/index.ts';
import { act, expectRule, finishSetup, lobby, newGame, troopsOnBoard } from './helpers.ts';

describe('preparazione', () => {
  it('da 2 a 6 giocatori', () => {
    expectRule(() => startGame(lobby(1), createRng(1)), 'PLAYER_COUNT');
    expectRule(() => startGame(lobby(7), createRng(1)), 'PLAYER_COUNT');
    expectRule(() => startGame(newGame(3), createRng(1)), 'NOT_IN_LOBBY');
  });

  for (const n of [2, 3, 4, 5, 6]) {
    it(`${n} giocatori: territori distribuiti a caso, 1 armata ciascuno, armate iniziali corrette`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const s = newGame(n, seed);
        expect(Object.values(s.territories).every((t) => t.owner && t.troops === 1)).toBe(true);
        const counts = s.players.map((p) => ownedBy(s, p.id).length);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        for (const p of s.players) expect(p.setupLeft + ownedBy(s, p.id).length).toBe(STARTING_TROOPS[n]);
        expect(s.phase).toBe('setup');
        expect(s.deck).toHaveLength(44);
      }
    });
  }

  it('armate iniziali: 35 in 3, 30 in 4, 25 in 5, 20 in 6', () => {
    expect([3, 4, 5, 6].map((n) => STARTING_TROOPS[n])).toEqual([35, 30, 25, 20]);
  });

  it('obiettivi segreti diversi e mai "distruggi te stesso"', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = newGame(6, seed);
      for (const p of s.players) {
        expect(p.objective).toBeTruthy();
        expect(p.target).not.toBe(p.id);
        if (p.objective === 'distruggi') expect(s.players.some((x) => x.id === p.target)).toBe(true);
      }
      const keys = s.players.map((p) => `${p.objective}:${p.target}`);
      expect(new Set(keys).size).toBe(6);
    }
  });

  it('piazzamento a giri di 3, poi si parte dal primo giocatore con i rinforzi', () => {
    let s = newGame(3);
    const order: number[] = [];
    const before = troopsOnBoard(s);
    const first = s.players[0].id;
    const t = TERRITORY_IDS.find((x) => s.territories[x].owner === first)!;
    expect(s.turn.setupQuota).toBe(3);
    expectRule(() => act(s, { type: 'place', player: first, territory: t, count: 4 }), 'NOT_ENOUGH_REINFORCEMENTS');
    expectRule(() => act(s, { type: 'place', player: s.players[1].id, territory: t, count: 1 }), 'NOT_YOUR_TURN');
    s = act(s, { type: 'place', player: first, territory: t, count: 2 }).state;
    expect(s.currentSeat).toBe(0);
    s = act(s, { type: 'place', player: first, territory: t, count: 1 }).state;
    expect(s.currentSeat).toBe(1);
    for (let i = 0; i < 6; i++) {
      order.push(s.currentSeat);
      const me = s.players[s.currentSeat].id;
      const mine = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
      s = act(s, { type: 'place', player: me, territory: mine, count: s.turn.setupQuota }).state;
    }
    expect(order).toEqual([1, 2, 0, 1, 2, 0]);
    s = finishSetup(s);
    expect(troopsOnBoard(s)).toBe(before + s.players.reduce((a) => a, 0) + 3 * 35 - 42);
    expect(s.phase).toBe('reinforce');
    expect(s.round).toBe(1);
    expect(s.currentSeat).toBe(0);
    expect(s.players.every((p) => p.setupLeft === 0)).toBe(true);
    expect(s.turn.reinforcementsLeft).toBe(computeReinforcements(s, s.players[0].id).total);
  });

  it('determinismo con lo stesso seed', () => {
    expect(newGame(5, 123)).toEqual(newGame(5, 123));
    expect(CONTINENTS).toHaveLength(6);
  });
});
