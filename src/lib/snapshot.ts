import type { EventId, GameState, GameStatus, ObjectiveId, Phase, ProtocolId, WinReason } from '../engine/index.ts';
import { TERRITORY_IDS } from '../engine/index.ts';

// Forma del JSON restituito da public.get_snapshot (vedi supabase/schema.sql)

export interface BattleData {
  from: string;
  to: string;
  attacker: string;
  defender: string;
  attackerDice: number[];
  defenderDice: number[];
  attackerLosses: number;
  defenderLosses: number;
  conquered: boolean;
}

export interface GameRow {
  id: string;
  code: string;
  status: GameStatus;
  player_count: number;
  max_rounds: number;
  turn_seconds: number;
  round: number;
  current_seat: number;
  phase: Phase;
  event: EventId;
  reinforcements_left: number;
  protocols_used: ProtocolId[];
  conquest_bonus_taken: boolean;
  secret_route: boolean;
  betrayed_player: string | null;
  pending_from: string | null;
  pending_to: string | null;
  pending_min: number | null;
  turn_deadline: string | null;
  last_battle: BattleData | null;
  winner_player: string | null;
  win_reason: WinReason | null;
  version: number;
}

export interface PlayerRow {
  id: string;
  seat: number;
  name: string;
  color: string;
  avatar: string;
  energy: number;
  eliminated: boolean;
  ultimatum: boolean;
  revealed_objective: ObjectiveId | null;
  prestige: number;
  traitor_until_round: number;
  ready: boolean;
}

export interface TerritoryRow {
  id: string;
  owner: string | null;
  troops: number;
  fortified: boolean;
}

export interface PactRow {
  id: string;
  a: string;
  b: string;
  proposed_by: string;
  status: 'proposed' | 'active' | 'ended' | 'declined';
  created_round: number;
  expires_after_round: number;
  ended_round: number | null;
}

export interface LogRow {
  id: number;
  round: number;
  actor: string | null;
  kind: string;
  data: Record<string, unknown>;
  created_at: string;
}

export interface Snapshot {
  now: string;
  game: GameRow;
  myPlayerId: string;
  hostPlayerId: string | null;
  myObjective: ObjectiveId | null;
  players: PlayerRow[];
  territories: TerritoryRow[];
  pacts: PactRow[];
  log: LogRow[];
}

/**
 * Converte lo snapshot nello stato del motore, così la UI usa le STESSE funzioni di regole
 * (evidenziazioni, anteprime, costi). Le decisioni restano comunque del server.
 */
export function toEngineState(s: Snapshot): GameState {
  const g = s.game;
  const territories: GameState['territories'] = Object.fromEntries(
    TERRITORY_IDS.map((id) => [id, { owner: null, troops: 0, fortified: false }]),
  );
  for (const t of s.territories) territories[t.id] = { owner: t.owner, troops: t.troops, fortified: t.fortified };
  return {
    status: g.status,
    settings: { maxRounds: g.max_rounds, turnSeconds: g.turn_seconds },
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      avatar: p.avatar,
      seat: p.seat,
      energy: p.energy,
      eliminated: p.eliminated,
      objective: p.id === s.myPlayerId ? s.myObjective : p.revealed_objective,
      ultimatum: p.ultimatum,
      prestige: p.prestige,
      traitorUntilRound: p.traitor_until_round,
    })),
    territories,
    round: g.round,
    currentSeat: g.current_seat,
    phase: g.phase,
    event: g.event,
    eventDeck: [],
    eventIndex: 0,
    turn: {
      reinforcementsLeft: g.reinforcements_left,
      protocolsUsed: g.protocols_used,
      conquestBonusTaken: g.conquest_bonus_taken,
      secretRoute: g.secret_route,
      betrayedPlayer: g.betrayed_player,
      pendingConquest:
        g.pending_from && g.pending_to ? { from: g.pending_from, to: g.pending_to, min: g.pending_min ?? 1 } : null,
    },
    pacts: s.pacts.map((p) => ({
      id: p.id,
      a: p.a,
      b: p.b,
      status: p.status,
      proposedBy: p.proposed_by,
      createdRound: p.created_round,
      expiresAfterRound: p.expires_after_round,
      endedRound: p.ended_round,
    })),
    winner: g.winner_player && g.win_reason ? { playerId: g.winner_player, reason: g.win_reason } : null,
    log: [],
    nextPactId: 0,
  };
}
