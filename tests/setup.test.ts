import { describe, expect, it } from 'vitest';
import {
  createLobby,
  createRng,
  startGame,
  ownedBy,
  REGIONS,
  TERRITORIES_BY_REGION,
  STARTING_TROOPS,
  SEAT_TROOP_BONUS,
  STARTING_ENERGY_BASE,
  computeReinforcements,
} from '../src/engine/index.ts';
import { expectRule, newGame } from './helpers.ts';

describe('preparazione partita', () => {
  it('rifiuta meno di 2 o più di 6 giocatori', () => {
    const mk = (n: number) =>
      createLobby(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: '', color: '', avatar: '' })));
    expectRule(() => startGame(mk(1), createRng(1)), 'PLAYER_COUNT');
    expectRule(() => startGame(mk(7), createRng(1)), 'PLAYER_COUNT');
  });

  it('non si può avviare due volte', () => {
    expectRule(() => startGame(newGame(3), createRng(1)), 'NOT_IN_LOBBY');
  });

  for (const n of [2, 3, 4, 5, 6]) {
    it(`${n} giocatori: tutti i territori assegnati, truppe corrette, nessuna regione completa`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const s = newGame(n, seed);
        expect(Object.values(s.territories).every((t) => t.owner && t.troops >= 1)).toBe(true);
        const counts = s.players.map((p) => ownedBy(s, p.id).length);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
        // chi gioca dopo non riceve mai meno territori di chi gioca prima
        for (let i = 1; i < n; i++) expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]);
        for (const p of s.players) {
          const troops = ownedBy(s, p.id).reduce((a, t) => a + s.territories[t].troops, 0);
          // il seat 0 ha già ricevuto i rinforzi del primo turno (non ancora piazzati)
          expect(troops).toBe(STARTING_TROOPS[n] + (SEAT_TROOP_BONUS[n]?.[p.seat] ?? 0));
          expect(p.energy).toBeGreaterThanOrEqual(STARTING_ENERGY_BASE + Math.floor(p.seat / 2));
        }
        for (const r of REGIONS) {
          const owners = new Set(TERRITORIES_BY_REGION[r.id].map((t) => s.territories[t].owner));
          expect(owners.size).toBeGreaterThan(1);
        }
      }
    });
  }

  it('obiettivi segreti assegnati e tutti diversi', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(6, seed);
      const objs = s.players.map((p) => p.objective);
      expect(objs.every(Boolean)).toBe(true);
      expect(new Set(objs).size).toBe(6);
    }
  });

  it("l'ordine di turno è casuale", () => {
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) firsts.add(newGame(4, seed).players[0].id);
    expect(firsts.size).toBe(4);
  });

  it('round 1 inizia con Calma Piatta e il seat 0 in fase rinforzi', () => {
    const s = newGame(4);
    expect(s.round).toBe(1);
    expect(s.event).toBe('calma');
    expect(s.currentSeat).toBe(0);
    expect(s.phase).toBe('reinforce');
    expect(s.turn.reinforcementsLeft).toBe(computeReinforcements(s, s.players[0].id).total);
    expect(s.eventDeck).toHaveLength(11);
  });

  it('stessa seed => stessa partita (determinismo)', () => {
    expect(newGame(5, 123)).toEqual(newGame(5, 123));
  });
});
