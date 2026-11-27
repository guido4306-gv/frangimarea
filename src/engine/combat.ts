import { rollDie } from './rng.ts';
import type { BattleResult, Rng } from './types.ts';

/** Dadi ordinati dal più alto, confronto a coppie; il pareggio va al difensore */
export function compareDice(attacker: number[], defender: number[]): BattleResult {
  const a = attacker.slice().sort((x, y) => y - x);
  const d = defender.slice().sort((x, y) => y - x);
  let attackerLosses = 0;
  let defenderLosses = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if (a[i] > d[i]) defenderLosses++;
    else attackerLosses++;
  }
  return { attackerDice: a, defenderDice: d, attackerLosses, defenderLosses };
}

export function rollBattle(rng: Rng, attackerDice: number, defenderDice: number): BattleResult {
  if (attackerDice < 1 || attackerDice > 3) throw new Error('attackerDice must be 1..3');
  if (defenderDice < 1 || defenderDice > 3) throw new Error('defenderDice must be 1..3');
  return compareDice(
    Array.from({ length: attackerDice }, () => rollDie(rng)),
    Array.from({ length: defenderDice }, () => rollDie(rng)),
  );
}

/** Probabilità esatte di un singolo lancio (enumerazione), chiave "perditeAttacco-perditeDifesa" */
export function exactBattleOdds(attackerDice: number, defenderDice: number): Record<string, number> {
  const n = attackerDice + defenderDice;
  const total = 6 ** n;
  const out: Record<string, number> = {};
  for (let code = 0; code < total; code++) {
    const faces: number[] = [];
    let c = code;
    for (let i = 0; i < n; i++) {
      faces.push((c % 6) + 1);
      c = Math.floor(c / 6);
    }
    const r = compareDice(faces.slice(0, attackerDice), faces.slice(attackerDice));
    const key = `${r.attackerLosses}-${r.defenderLosses}`;
    out[key] = (out[key] ?? 0) + 1 / total;
  }
  return out;
}
