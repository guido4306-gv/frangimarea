// Tipi del motore di Frangimarea. Il motore è puro: nessun I/O, nessun Date.now(),
// tutta la casualità passa da un Rng iniettato. Lo stesso regolamento è replicato
// lato server in supabase/schema.sql (fonte autorevole in produzione).

export type RegionId = 'CG' | 'MR' | 'CF' | 'GP' | 'AV' | 'CS';
export type TerritoryId = string;
export type PlayerId = string;

/** land = sempre aperto; sea = chiuso con Alta Marea (salvo Faro); ford = aperto solo con Bassa Marea */
export type LinkKind = 'land' | 'sea' | 'ford';

export type Special = 'faro' | 'sorgente' | 'bastione' | 'cantiere' | null;

export interface Region {
  id: RegionId;
  name: string;
  bonus: number;
}

export interface Territory {
  id: TerritoryId;
  name: string;
  region: RegionId;
  special: Special;
}

export interface Link {
  a: TerritoryId;
  b: TerritoryId;
  kind: LinkKind;
}

export type EventId =
  | 'calma'
  | 'alta_marea'
  | 'bassa_marea'
  | 'corrente_abbondante'
  | 'blackout'
  | 'nebbia'
  | 'leva_di_massa'
  | 'rivolta'
  | 'mercato_nero';

export type Tide = 'normale' | 'alta' | 'bassa';

export type ProtocolId = 'mobilitazione' | 'artiglieria' | 'fortificazione' | 'rotta_segreta';

export type ObjectiveId =
  | 'signore_del_nord'
  | 'fuoco_e_linfa'
  | 'talassocrazia'
  | 'via_del_ferro'
  | 'muraglia_verde'
  | 'corona_di_corallo'
  | 'custode_sorgenti'
  | 'fari_e_bastioni'
  | 'espansione';

export type Phase = 'reinforce' | 'attack' | 'fortify';
export type GameStatus = 'lobby' | 'active' | 'finished';
export type WinReason = 'objective' | 'elimination' | 'score';

export interface PlayerState {
  id: PlayerId;
  name: string;
  color: string;
  avatar: string;
  seat: number;
  energy: number;
  eliminated: boolean;
  objective: ObjectiveId | null;
  /** Ha dichiarato l'obiettivo completato: vince se lo mantiene fino al proprio turno successivo */
  ultimatum: boolean;
  /** Prestigio accumulato: decide la vittoria al limite dei round */
  prestige: number;
  /** Non può proporre patti finché round <= traitorUntilRound */
  traitorUntilRound: number;
}

export interface TerritoryState {
  owner: PlayerId | null;
  troops: number;
  fortified: boolean;
}

export interface Pact {
  id: string;
  a: PlayerId;
  b: PlayerId;
  status: 'proposed' | 'active' | 'ended' | 'declined';
  proposedBy: PlayerId;
  createdRound: number;
  /** Attivo fino alla fine del round indicato (incluso) */
  expiresAfterRound: number;
  endedRound: number | null;
}

export interface PendingConquest {
  from: TerritoryId;
  to: TerritoryId;
  min: number;
}

export interface TurnState {
  reinforcementsLeft: number;
  protocolsUsed: ProtocolId[];
  conquestBonusTaken: boolean;
  secretRoute: boolean;
  /** Ex alleato tradito in questo turno: non attaccabile fino a fine turno */
  betrayedPlayer: PlayerId | null;
  pendingConquest: PendingConquest | null;
}

export interface GameSettings {
  maxRounds: number;
  turnSeconds: number;
}

export interface Winner {
  playerId: PlayerId;
  reason: WinReason;
}

export interface LogEntry {
  round: number;
  actor: PlayerId | null;
  kind: string;
  data: Record<string, unknown>;
}

export interface GameState {
  status: GameStatus;
  settings: GameSettings;
  /** Ordinati per seat dopo l'avvio */
  players: PlayerState[];
  territories: Record<TerritoryId, TerritoryState>;
  round: number;
  currentSeat: number;
  phase: Phase;
  event: EventId;
  eventDeck: EventId[];
  eventIndex: number;
  turn: TurnState;
  pacts: Pact[];
  winner: Winner | null;
  /** Eventi generati dall'ultima azione applicata (non cumulativo) */
  log: LogEntry[];
  nextPactId: number;
}

export type Action =
  | { type: 'place'; player: PlayerId; territory: TerritoryId; count: number }
  | { type: 'beginAttack'; player: PlayerId }
  | { type: 'attack'; player: PlayerId; from: TerritoryId; to: TerritoryId; dice: number }
  | { type: 'occupy'; player: PlayerId; count: number }
  | { type: 'beginFortify'; player: PlayerId }
  | { type: 'fortify'; player: PlayerId; from: TerritoryId; to: TerritoryId; count: number }
  | { type: 'endTurn'; player: PlayerId }
  | { type: 'useProtocol'; player: PlayerId; protocol: ProtocolId; target?: TerritoryId }
  | { type: 'proposePact'; player: PlayerId; target: PlayerId }
  | { type: 'respondPact'; player: PlayerId; pactId: string; accept: boolean }
  | { type: 'breakPact'; player: PlayerId }
  /** Turno scaduto: chiunque può invocarlo, la verifica del tempo è esterna (server). */
  | { type: 'timeout'; player: PlayerId };

export interface BattleResult {
  attackerDice: number[];
  defenderDice: number[];
  attackerLosses: number;
  defenderLosses: number;
}

export type Rng = () => number;
