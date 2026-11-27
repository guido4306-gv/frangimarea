import { rollDie } from './rng.ts';
import type { BattleResult, Rng } from './types.ts';

/**
 * Confronta i dadi ordinati in modo decrescente, coppia per coppia.
 * Il pareggio va al difensore. Ogni confronto perso costa 1 truppa.
 */
export function compareDice(attacker: number[], defender: number[]): BattleResult {
  const a = attacker.slice().sort((x, y) => y - x);
  const d = defender.slice().sort((x, y) => y - x);
  const pairs = Math.min(a.length, d.length);
  let attackerLosses = 0;
  let defenderLosses = 0;
  for (let i = 0; i < pairs; i++) {
    if (a[i] > d[i]) defenderLosses++;
    else attackerLosses++;
  }
  return { attackerDice: a, defenderDice: d, attackerLosses, defenderLosses };
}

export function rollBattle(rng: Rng, attackerDice: number, defenderDice: number): BattleResult {
  if (attackerDice < 1 || attackerDice > 3) throw new Error('attackerDice must be 1..3');
  if (defenderDice < 1 || defenderDice > 3) throw new Error('defenderDice must be 1..3');
  const a = Array.from({ length: attackerDice }, () => rollDie(rng));
  const d = Array.from({ length: defenderDice }, () => rollDie(rng));
  return compareDice(a, d);
}

/**
 * Probabilità esatte (enumerazione completa) di un singolo lancio.
 * Usata dai test di bilanciamento e, in futuro, dalla UI per mostrare le odds.
 */
export function exactBattleOdds(attackerDice: number, defenderDice: number) {
  const outcomes = new Map<string, number>();
  const total = 6 ** (attackerDice + defenderDice);
  const n = attackerDice + defenderDice;
  for (let code = 0; code < total; code++) {
    const faces: number[] = [];
    let c = code;
    for (let i = 0; i < n; i++) {
      faces.push((c % 6) + 1);
      c = Math.floor(c / 6);
    }
    const r = compareDice(faces.slice(0, attackerDice), faces.slice(attackerDice));
    const key = `${r.attackerLosses}-${r.defenderLosses}`;
    outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
  }
  const result: Record<string, number> = {};
  for (const [k, v] of outcomes) result[k] = v / total;
  return result;
}
