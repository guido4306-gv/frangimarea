import {
  CANTIERE_TROOPS,
  ENERGY_BASE_INCOME,
  ENERGY_CAP,
  MIN_REINFORCEMENTS,
  PACT_ENERGY_BONUS,
  PROTOCOL_COST,
  RESISTANCE_ENERGY,
  RESISTANCE_TROOPS,
} from './constants.ts';
import { ADJACENCY, REGIONS, TERRITORIES, TERRITORIES_BY_REGION, TERRITORY_BY_ID, getLink } from './map.ts';
import type { GameState, LinkKind, Pact, PlayerId, PlayerState, ProtocolId, RegionId, Tide, TerritoryId } from './types.ts';

// Funzioni di sola lettura sullo stato: calcoli derivati usati dal reducer e dalla UI.

export function tideOf(state: GameState): Tide {
  if (state.event === 'alta_marea') return 'alta';
  if (state.event === 'bassa_marea') return 'bassa';
  return 'normale';
}

export function ownedBy(state: GameState, player: PlayerId): TerritoryId[] {
  return Object.keys(state.territories).filter((t) => state.territories[t].owner === player);
}

export function territoryCount(state: GameState, player: PlayerId): number {
  let n = 0;
  for (const t of Object.values(state.territories)) if (t.owner === player) n++;
  return n;
}

export function ownsSpecial(state: GameState, player: PlayerId, special: string): number {
  return TERRITORIES.filter((t) => t.special === special && state.territories[t.id].owner === player).length;
}

export function controlledRegions(state: GameState, player: PlayerId): RegionId[] {
  return REGIONS.filter((r) => TERRITORIES_BY_REGION[r.id].every((t) => state.territories[t].owner === player)).map(
    (r) => r.id,
  );
}

export function alivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.eliminated);
}

export function currentPlayer(state: GameState): PlayerState {
  const p = state.players.find((x) => x.seat === state.currentSeat);
  if (!p) throw new Error('no current player');
  return p;
}

export function playerById(state: GameState, id: PlayerId): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

/** Un collegamento è percorribile da `player` in questo momento? */
export function isLinkOpenFor(state: GameState, player: PlayerId, kind: LinkKind, secretRoute: boolean): boolean {
  if (kind === 'land') return true;
  if (secretRoute) return true;
  const tide = tideOf(state);
  if (kind === 'sea') return tide !== 'alta' || ownsSpecial(state, player, 'faro') > 0;
  return tide === 'bassa'; // ford
}

export function canTraverse(state: GameState, player: PlayerId, a: TerritoryId, b: TerritoryId): boolean {
  const link = getLink(a, b);
  if (!link) return false;
  const secret = state.turn.secretRoute && currentPlayer(state).id === player;
  return isLinkOpenFor(state, player, link.kind, secret);
}

/** BFS attraverso soli territori propri e collegamenti aperti */
export function isConnectedThroughOwn(state: GameState, player: PlayerId, from: TerritoryId, to: TerritoryId): boolean {
  if (state.territories[from]?.owner !== player || state.territories[to]?.owner !== player) return false;
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) return true;
    for (const { to: nxt } of ADJACENCY[cur]) {
      if (seen.has(nxt)) continue;
      if (state.territories[nxt].owner !== player) continue;
      if (!canTraverse(state, player, cur, nxt)) continue;
      seen.add(nxt);
      queue.push(nxt);
    }
  }
  return false;
}

export function activePactOf(state: GameState, player: PlayerId): Pact | undefined {
  return state.pacts.find((p) => p.status === 'active' && (p.a === player || p.b === player));
}

export function pactPartner(pact: Pact, player: PlayerId): PlayerId {
  return pact.a === player ? pact.b : pact.a;
}

export function arePactPartners(state: GameState, x: PlayerId, y: PlayerId): boolean {
  return state.pacts.some(
    (p) => p.status === 'active' && ((p.a === x && p.b === y) || (p.a === y && p.b === x)),
  );
}

/** Spirito di Resistenza: chi ha al massimo metà dei territori del leader */
export function hasResistance(state: GameState, player: PlayerId): boolean {
  const counts = alivePlayers(state).map((p) => territoryCount(state, p.id));
  const max = Math.max(...counts);
  return territoryCount(state, player) * 2 <= max;
}

export function isTerritoryLeader(state: GameState, player: PlayerId): boolean {
  const counts = alivePlayers(state).map((p) => territoryCount(state, p.id));
  return territoryCount(state, player) === Math.max(...counts);
}

export interface ReinforcementBreakdown {
  base: number;
  regions: number;
  cantieri: number;
  resistance: number;
  event: number;
  total: number;
}

export function computeReinforcements(state: GameState, player: PlayerId): ReinforcementBreakdown {
  const t = territoryCount(state, player);
  const base = Math.max(MIN_REINFORCEMENTS, Math.floor(t / 3));
  const regions = controlledRegions(state, player).reduce((s, r) => s + REGIONS.find((x) => x.id === r)!.bonus, 0);
  const cantieri = ownsSpecial(state, player, 'cantiere') * CANTIERE_TROOPS;
  const resistance = hasResistance(state, player) ? RESISTANCE_TROOPS : 0;
  let event = 0;
  if (state.event === 'leva_di_massa') event += 2;
  if (state.event === 'rivolta' && isTerritoryLeader(state, player)) event -= 2;
  const total = Math.max(MIN_REINFORCEMENTS, base + regions + cantieri + resistance + event);
  return { base, regions, cantieri, resistance, event, total };
}

export function computeEnergyIncome(state: GameState, player: PlayerId): number {
  if (state.event === 'blackout') return 0;
  let income = ENERGY_BASE_INCOME + ownsSpecial(state, player, 'sorgente');
  if (activePactOf(state, player)) income += PACT_ENERGY_BONUS;
  if (hasResistance(state, player)) income += RESISTANCE_ENERGY;
  if (state.event === 'corrente_abbondante') income += 2;
  return income;
}

export function capEnergy(e: number): number {
  return Math.max(0, Math.min(ENERGY_CAP, e));
}

export function protocolCost(state: GameState, protocol: ProtocolId): number {
  const base = PROTOCOL_COST[protocol];
  return state.event === 'mercato_nero' ? Math.max(1, base - 1) : base;
}

export function maxAttackDice(state: GameState, fromTroops: number): number {
  const cap = state.event === 'nebbia' ? 2 : 3;
  return Math.max(0, Math.min(cap, fromTroops - 1));
}

export function defenderDiceFor(state: GameState, territory: TerritoryId): number {
  const t = state.territories[territory];
  const bonus = TERRITORY_BY_ID[territory].special === 'bastione' || t.fortified ? 1 : 0;
  return Math.min(t.troops, 2 + bonus);
}

export function scoreOf(state: GameState, player: PlayerId): number {
  const t = territoryCount(state, player);
  const regions = controlledRegions(state, player).length;
  const strategic = TERRITORIES.filter((x) => x.special && state.territories[x.id].owner === player).length;
  return t + 2 * regions + strategic;
}

export function totalTroops(state: GameState, player: PlayerId): number {
  let n = 0;
  for (const t of Object.values(state.territories)) if (t.owner === player) n += t.troops;
  return n;
}

/** Classifica finale: Prestigio, poi punteggio attuale, poi truppe totali, poi seat più alto */
export function ranking(state: GameState): { playerId: PlayerId; prestige: number; score: number; troops: number }[] {
  return alivePlayers(state)
    .map((p) => ({
      playerId: p.id,
      seat: p.seat,
      prestige: p.prestige,
      score: scoreOf(state, p.id),
      troops: totalTroops(state, p.id),
    }))
    .sort((a, b) => b.prestige - a.prestige || b.score - a.score || b.troops - a.troops || b.seat - a.seat)
    .map(({ playerId, prestige, score, troops }) => ({ playerId, prestige, score, troops }));
}
