import { CONTINENTS, TERRITORIES_BY_CONTINENT, TERRITORY_IDS, areAdjacent } from './map.ts';
import type { ContinentId, GameState, PlayerId, PlayerState, TerritoryId } from './types.ts';

// Calcoli di sola lettura usati dal reducer e dall'interfaccia.

export const ownedBy = (s: GameState, p: PlayerId): TerritoryId[] => TERRITORY_IDS.filter((t) => s.territories[t].owner === p);

export function territoryCount(s: GameState, p: PlayerId): number {
  let n = 0;
  for (const t of Object.values(s.territories)) if (t.owner === p) n++;
  return n;
}

export function totalTroops(s: GameState, p: PlayerId): number {
  let n = 0;
  for (const t of Object.values(s.territories)) if (t.owner === p) n += t.troops;
  return n;
}

export const controlledContinents = (s: GameState, p: PlayerId): ContinentId[] =>
  CONTINENTS.filter((c) => TERRITORIES_BY_CONTINENT[c.id].every((t) => s.territories[t].owner === p)).map((c) => c.id);

export const alivePlayers = (s: GameState): PlayerState[] => s.players.filter((p) => !p.eliminated);

export function currentPlayer(s: GameState): PlayerState {
  const p = s.players.find((x) => x.seat === s.currentSeat);
  if (!p) throw new Error('no current player');
  return p;
}

export const playerById = (s: GameState, id: PlayerId) => s.players.find((p) => p.id === id);

export interface ReinforcementBreakdown {
  territories: number;
  continents: number;
  total: number;
}

/** Territori posseduti diviso 3 (per difetto) + bonus dei continenti interi */
export function computeReinforcements(s: GameState, p: PlayerId): ReinforcementBreakdown {
  const territories = Math.floor(territoryCount(s, p) / 3);
  const continents = controlledContinents(s, p).reduce((sum, c) => sum + CONTINENTS.find((x) => x.id === c)!.bonus, 0);
  return { territories, continents, total: territories + continents };
}

export const maxAttackDice = (fromTroops: number) => Math.max(0, Math.min(3, fromTroops - 1));
/** Regola italiana: il difensore tira fino a 3 dadi */
export const defenderDice = (troops: number) => Math.max(0, Math.min(3, troops));

export function attackTargets(s: GameState, p: PlayerId, from: TerritoryId): TerritoryId[] {
  if (s.territories[from]?.owner !== p || s.territories[from].troops < 2) return [];
  return TERRITORY_IDS.filter((to) => s.territories[to].owner !== p && s.territories[to].owner !== null && areAdjacent(from, to));
}

/** Lo spostamento di fine turno è tra due territori propri confinanti */
export function fortifyTargets(s: GameState, p: PlayerId, from: TerritoryId): TerritoryId[] {
  if (s.territories[from]?.owner !== p || s.territories[from].troops < 2) return [];
  return TERRITORY_IDS.filter((to) => to !== from && s.territories[to].owner === p && areAdjacent(from, to));
}

/** Classifica per il limite di round: territori, poi armate, poi posto più alto */
export function ranking(s: GameState): PlayerId[] {
  return alivePlayers(s)
    .map((p) => ({ id: p.id, seat: p.seat, t: territoryCount(s, p.id), a: totalTroops(s, p.id) }))
    .sort((x, y) => y.t - x.t || y.a - x.a || y.seat - x.seat)
    .map((x) => x.id);
}
