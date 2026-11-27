import { describe, expect, it } from 'vitest';
import { compareDice, createRng, exactBattleOdds, rollBattle } from '../src/engine/index.ts';

describe('dadi', () => {
  it('confronto dal più alto, pareggio al difensore', () => {
    expect(compareDice([6, 1, 3], [5, 3, 3])).toMatchObject({ attackerLosses: 2, defenderLosses: 1 });
    expect(compareDice([4], [4])).toMatchObject({ attackerLosses: 1, defenderLosses: 0 });
    expect(compareDice([6, 6, 6], [5, 5, 5])).toMatchObject({ attackerLosses: 0, defenderLosses: 3 });
    expect(compareDice([2, 2], [3, 1, 1])).toMatchObject({ attackerLosses: 1, defenderLosses: 1 });
  });

  it('perdite totali = min(dadi attacco, dadi difesa); facce valide', () => {
    const rng = createRng(5);
    for (let i = 0; i < 3000; i++) {
      const a = 1 + (i % 3);
      const d = 1 + ((i >> 2) % 3);
      const r = rollBattle(rng, a, d);
      expect(r.attackerLosses + r.defenderLosses).toBe(Math.min(a, d));
      for (const f of [...r.attackerDice, ...r.defenderDice]) expect(f >= 1 && f <= 6).toBe(true);
    }
  });

  it('il difensore può tirare 3 dadi; mai più di 3', () => {
    const rng = createRng(1);
    expect(rollBattle(rng, 3, 3).defenderDice).toHaveLength(3);
    expect(() => rollBattle(rng, 3, 4)).toThrow();
    expect(() => rollBattle(rng, 0, 1)).toThrow();
  });

  it('probabilità esatte: 3 contro 3 favorisce il difensore, 3 contro 2 l’attaccante', () => {
    const exp = (o: Record<string, number>, side: 0 | 1) => Object.entries(o).reduce((s, [k, p]) => s + Number(k.split('-')[side]) * p, 0);
    const o32 = exactBattleOdds(3, 2);
    const o33 = exactBattleOdds(3, 3);
    expect(o32['0-2']).toBeCloseTo(2890 / 7776, 6);
    expect(exp(o32, 1)).toBeGreaterThan(exp(o32, 0));
    expect(exp(o33, 1)).toBeLessThan(exp(o33, 0));
  });

  it('dadi uniformi', () => {
    const rng = createRng(99);
    const c = Array(7).fill(0);
    for (let i = 0; i < 60000; i++) c[rollBattle(rng, 1, 1).attackerDice[0]]++;
    for (let f = 1; f <= 6; f++) expect(Math.abs(c[f] - 10000)).toBeLessThan(400);
  });
});
