import { exactBattleOdds } from '../engine/index.ts';

const cache = new Map<string, Record<string, number>>();
const odds = (a: number, d: number) => {
  const k = `${a}-${d}`;
  let v = cache.get(k);
  if (!v) cache.set(k, (v = exactBattleOdds(a, d)));
  return v;
};

/**
 * Probabilità di conquistare attaccando a oltranza con il massimo dei dadi.
 * `attackers` = truppe nel territorio di partenza (una resta sempre indietro).
 */
export function conquestProbability(attackers: number, defenders: number, defMaxDice: number, atkMaxDice: number): number {
  if (defenders <= 0) return 1;
  if (attackers < 2) return 0;
  const maxA = Math.min(attackers, 60);
  const maxD = Math.min(defenders, 60);
  const p: number[][] = Array.from({ length: maxA + 1 }, () => Array(maxD + 1).fill(0));
  for (let a = 0; a <= maxA; a++) p[a][0] = 1;
  for (let a = 2; a <= maxA; a++) {
    for (let d = 1; d <= maxD; d++) {
      let sum = 0;
      for (const [key, prob] of Object.entries(odds(Math.min(atkMaxDice, a - 1), Math.min(defMaxDice, d)))) {
        const [al, dl] = key.split('-').map(Number);
        sum += prob * p[Math.max(0, a - al)][Math.max(0, d - dl)];
      }
      p[a][d] = sum;
    }
  }
  return p[maxA][maxD];
}
