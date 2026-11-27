import { describe, expect, it } from 'vitest';
import { compareDice, exactBattleOdds, rollBattle, createRng } from '../src/engine/index.ts';

describe('combattimento', () => {
  it('confronta i dadi più alti, pareggio al difensore', () => {
    expect(compareDice([6, 1, 3], [5, 3])).toMatchObject({ attackerLosses: 1, defenderLosses: 1 });
    expect(compareDice([4], [4])).toMatchObject({ attackerLosses: 1, defenderLosses: 0 });
    expect(compareDice([6, 6], [5, 5])).toMatchObject({ attackerLosses: 0, defenderLosses: 2 });
    expect(compareDice([2, 2, 2], [3])).toMatchObject({ attackerLosses: 1, defenderLosses: 0 });
  });

  it('ordina i dadi in modo decrescente nel risultato', () => {
    const r = compareDice([1, 6, 3], [2, 5]);
    expect(r.attackerDice).toEqual([6, 3, 1]);
    expect(r.defenderDice).toEqual([5, 2]);
  });

  it('il numero di perdite totali è sempre min(dadiA, dadiD)', () => {
    const rng = createRng(5);
    for (let i = 0; i < 2000; i++) {
      const a = 1 + (i % 3);
      const d = 1 + (i % 2) + (i % 5 === 0 ? 1 : 0);
      const r = rollBattle(rng, a, d);
      expect(r.attackerLosses + r.defenderLosses).toBe(Math.min(a, d));
      for (const f of [...r.attackerDice, ...r.defenderDice]) expect(f >= 1 && f <= 6).toBe(true);
    }
  });

  it('rifiuta numeri di dadi non validi', () => {
    const rng = createRng(1);
    expect(() => rollBattle(rng, 0, 1)).toThrow();
    expect(() => rollBattle(rng, 4, 1)).toThrow();
    expect(() => rollBattle(rng, 1, 4)).toThrow();
  });

  it('probabilità esatte coerenti con la teoria (3 vs 2)', () => {
    const o = exactBattleOdds(3, 2);
    expect(o['0-2']).toBeCloseTo(2890 / 7776, 6);
    expect(o['2-0']).toBeCloseTo(2275 / 7776, 6);
    expect(o['1-1']).toBeCloseTo(2611 / 7776, 6);
  });

  it('il Bastione (3 dadi in difesa) rende la difesa favorita contro 3 dadi', () => {
    const vs2 = exactBattleOdds(3, 2);
    const vs3 = exactBattleOdds(3, 3);
    const expAttLoss = (o: Record<string, number>) =>
      Object.entries(o).reduce((s, [k, p]) => s + Number(k.split('-')[0]) * p, 0);
    const expDefLoss = (o: Record<string, number>) =>
      Object.entries(o).reduce((s, [k, p]) => s + Number(k.split('-')[1]) * p, 0);
    expect(expDefLoss(vs2) / expAttLoss(vs2)).toBeGreaterThan(1); // attacco normale favorito
    expect(expDefLoss(vs3) / expAttLoss(vs3)).toBeLessThan(1); // Bastione: difesa favorita
  });

  it('dadi casuali distribuiti uniformemente', () => {
    const rng = createRng(99);
    const counts = Array(7).fill(0);
    for (let i = 0; i < 60000; i++) counts[rollBattle(rng, 1, 1).attackerDice[0]]++;
    for (let f = 1; f <= 6; f++) expect(Math.abs(counts[f] - 10000)).toBeLessThan(400);
  });
});
