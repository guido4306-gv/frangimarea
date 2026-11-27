import { TERRITORY_IDS } from '../engine/index.ts';
import type { GameState, GameStatus, ObjectiveId, Phase, WinReason } from '../engine/index.ts';

// Forma del JSON restituito da public.get_snapshot (supabase/schema.sql)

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

export interface PendingBattleRow {
  battle: number;
  from: string;
  to: string;
  defender: string;
  attackerDice: number[];
  deadline: string;
}

export interface GameRow {
  battle_no: number;
  battle_from: string | null;
  battle_to: string | null;
  battle_defender: string | null;
  battle_dice: number[] | null;
  battle_deadline: string | null;
  id: string;
  code: string;
  status: GameStatus;
  player_count: number;
  max_rounds: number;
  turn_seconds: number;
  round: number;
  current_seat: number;
  phase: Phase;
  reinforcements_left: number;
  setup_quota: number;
  setup_placed: number;
  conquered: boolean;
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
  is_bot: boolean;
  name: string;
  color: string;
  avatar: string;
  ready: boolean;
  eliminated: boolean;
  eliminated_by: string | null;
  setup_left: number;
  card_count: number;
  revealed_objective: ObjectiveId | null;
  revealed_target: string | null;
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
  myTarget: string | null;
  myCards: number[];
  deckSize: number | null;
  players: PlayerRow[];
  territories: { id: string; owner: string | null; troops: number }[];
  log: LogRow[];
  /** Ricavato dalla riga della partita: dadi d'attacco usciti, difesa non ancora tirata */
  pending: PendingBattleRow | null;
}

export function pendingBattle(g: GameRow): PendingBattleRow | null {
  return g.battle_from && g.battle_to && g.battle_defender && g.battle_dice && g.battle_deadline
    ? { battle: g.battle_no, from: g.battle_from, to: g.battle_to, defender: g.battle_defender, attackerDice: g.battle_dice, deadline: g.battle_deadline }
    : null;
}

/**
 * Converte lo snapshot nello stato del motore, così la UI usa le stesse funzioni di regole
 * (evidenziazioni, anteprime, valore dei tris). Le decisioni restano del server.
 */
export function toEngineState(s: Snapshot): GameState {
  const g = s.game;
  const territories: GameState['territories'] = Object.fromEntries(TERRITORY_IDS.map((id) => [id, { owner: null, troops: 0 }]));
  for (const t of s.territories) territories[t.id] = { owner: t.owner, troops: t.troops };
  return {
    status: g.status,
    settings: { maxRounds: g.max_rounds, turnSeconds: g.turn_seconds },
    players: s.players.map((p) => {
      const mine = p.id === s.myPlayerId;
      return {
        id: p.id, name: p.name, color: p.color, avatar: p.avatar, seat: p.seat, isBot: p.is_bot,
        eliminated: p.eliminated, eliminatedBy: p.eliminated_by,
        objective: mine ? s.myObjective : p.revealed_objective,
        target: mine ? s.myTarget : p.revealed_target,
        cards: mine ? s.myCards : [],
        setupLeft: p.setup_left,
      };
    }),
    territories,
    round: g.round,
    currentSeat: g.current_seat,
    phase: g.phase,
    turn: {
      reinforcementsLeft: g.reinforcements_left,
      conquered: g.conquered,
      pendingConquest: g.pending_from && g.pending_to ? { from: g.pending_from, to: g.pending_to, min: g.pending_min ?? 1 } : null,
      battle: s.pending && { from: s.pending.from, to: s.pending.to, defender: s.pending.defender, attackerDice: s.pending.attackerDice },
      setupQuota: g.setup_quota,
      setupPlaced: g.setup_placed,
    },
    deck: [],
    discard: [],
    winner: g.winner_player && g.win_reason ? { playerId: g.winner_player, reason: g.win_reason } : null,
    log: [],
  };
}
