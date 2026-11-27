import { CONTINENT_BY_ID, computeReinforcements, controlledContinents, territoryCount } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';

/** Rinforzi che un giocatore riceverebbe a inizio turno con la mappa di adesso (tris esclusi) */
export function income(state: GameState, id: string) {
  const r = computeReinforcements(state, id);
  const held = controlledContinents(state, id).map((c) => `${CONTINENT_BY_ID[c].name} +${CONTINENT_BY_ID[c].bonus}`);
  const detail = `${territoryCount(state, id)} territori ÷ 3 = ${r.territories}; continenti = ${r.continents}${held.length ? ` (${held.join(', ')})` : ''}. Tris esclusi.`;
  return { ...r, held, detail };
}
