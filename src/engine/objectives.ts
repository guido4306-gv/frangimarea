import { GARRISON_GOAL, TERRITORY_GOAL } from './constants.ts';
import { TERRITORIES_BY_CONTINENT } from './map.ts';
import type { ContinentId, GameState, ObjectiveId, PlayerId } from './types.ts';

export interface ObjectiveDef {
  id: ObjectiveId;
  name: string;
  continents?: ContinentId[];
}

export const OBJECTIVES: ObjectiveDef[] = [
  { id: 'americhe', name: 'Le Americhe', continents: ['NA', 'SA'] },
  { id: 'eurafrica', name: 'Eurafrica', continents: ['EU', 'AF'] },
  { id: 'pacifico', name: 'Signore del Pacifico', continents: ['AS', 'OC'] },
  { id: 'nordatlantico', name: 'Nord Atlantico', continents: ['NA', 'EU'] },
  { id: 'emisferosud', name: 'Emisfero Sud', continents: ['SA', 'AF', 'OC'] },
  { id: 'territori26', name: 'Grande Impero' },
  { id: 'presidio17', name: 'Presidio' },
  { id: 'distruggi', name: 'Annientamento' },
];

export const OBJECTIVE_BY_ID: Record<ObjectiveId, ObjectiveDef> = Object.fromEntries(
  OBJECTIVES.map((o) => [o.id, o]),
) as Record<ObjectiveId, ObjectiveDef>;

const CONTINENT_NAMES: Record<ContinentId, string> = {
  NA: 'Nord America', SA: 'Sud America', EU: 'Europa', AF: 'Africa', AS: 'Asia', OC: 'Oceania',
};

/** Testo dell'obiettivo; il numero di giocatori cambia le soglie, il bersaglio serve per "distruggi" */
export function objectiveText(id: ObjectiveId, players: number, targetName?: string): string {
  const def = OBJECTIVE_BY_ID[id];
  if (def.continents) {
    const names = def.continents.map((c) => CONTINENT_NAMES[c]);
    return `Conquista ${names.slice(0, -1).join(', ')} e ${names.at(-1)}.`;
  }
  if (id === 'territori26') return `Conquista ${TERRITORY_GOAL[players]} territori.`;
  if (id === 'presidio17') return `Conquista ${GARRISON_GOAL[players]} territori con almeno 2 armate ciascuno.`;
  return `Elimina tutte le armate di ${targetName ?? 'un avversario'}. Se un altro lo elimina prima di te, conquista ${TERRITORY_GOAL[players]} territori.`;
}

const countOwned = (s: GameState, p: PlayerId, minTroops = 1) =>
  Object.values(s.territories).filter((t) => t.owner === p && t.troops >= minTroops).length;

export function isObjectiveMet(state: GameState, playerId: PlayerId): boolean {
  const p = state.players.find((x) => x.id === playerId);
  if (!p || p.eliminated || !p.objective) return false;
  const n = state.players.length;
  const def = OBJECTIVE_BY_ID[p.objective];
  if (def.continents)
    return def.continents.every((c) => TERRITORIES_BY_CONTINENT[c].every((t) => state.territories[t].owner === playerId));
  if (p.objective === 'presidio17') return countOwned(state, playerId, 2) >= GARRISON_GOAL[n];
  if (p.objective === 'distruggi') {
    const target = state.players.find((x) => x.id === p.target);
    if (target && !target.eliminated) return false;
    if (target && target.eliminatedBy === playerId) return true;
    // bersaglio eliminato da altri (o assente): l'obiettivo diventa conquistare N territori
  }
  return countOwned(state, playerId) >= TERRITORY_GOAL[n];
}
