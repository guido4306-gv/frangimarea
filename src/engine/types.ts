// Tipi del motore di Egemonia. Il motore è puro: nessun I/O, nessun orologio, casualità iniettata.
// Le stesse regole sono applicate lato server in supabase/schema.sql (autorità in produzione).

export type ContinentId = 'NA' | 'SA' | 'EU' | 'AF' | 'AS' | 'OC';
export type TerritoryId = string;
export type PlayerId = string;

export interface Continent {
  id: ContinentId;
  name: string;
  bonus: number;
}

export interface Territory {
  id: TerritoryId;
  name: string;
  continent: ContinentId;
  lon: number;
  lat: number;
}

export type LinkKind = 'land' | 'sea';

export interface Link {
  a: TerritoryId;
  b: TerritoryId;
  kind: LinkKind;
}

export type CardSymbol = 'fante' | 'cavaliere' | 'cannone' | 'jolly';

export interface Card {
  id: number;
  territory: TerritoryId | null;
  symbol: CardSymbol;
}

export type ObjectiveId =
  | 'americhe'
  | 'eurafrica'
  | 'pacifico'
  | 'nordatlantico'
  | 'emisferosud'
  | 'territori26'
  | 'presidio17'
  | 'distruggi';

export type Phase = 'setup' | 'reinforce' | 'attack' | 'fortify';
export type GameStatus = 'lobby' | 'active' | 'finished';
export type WinReason = 'objective' | 'elimination' | 'rounds';

export interface PlayerState {
  id: PlayerId;
  name: string;
  color: string;
  avatar: string;
  seat: number;
  isBot: boolean;
  eliminated: boolean;
  /** Chi lo ha eliminato (serve agli obiettivi "distruggi") */
  eliminatedBy: PlayerId | null;
  objective: ObjectiveId | null;
  /** Bersaglio dell'obiettivo "distruggi" */
  target: PlayerId | null;
  cards: number[];
  /** Armate iniziali ancora da piazzare (fase di preparazione) */
  setupLeft: number;
}

export interface TerritoryState {
  owner: PlayerId | null;
  troops: number;
}

export interface PendingConquest {
  from: TerritoryId;
  to: TerritoryId;
  min: number;
}

/** Dadi d'attacco usciti, in attesa che il difensore tiri i suoi */
export interface PendingBattle {
  from: TerritoryId;
  to: TerritoryId;
  defender: PlayerId;
  attackerDice: number[];
}

export interface TurnState {
  reinforcementsLeft: number;
  /** Almeno una conquista in questo turno: a fine turno si pesca una carta */
  conquered: boolean;
  pendingConquest: PendingConquest | null;
  battle: PendingBattle | null;
  /** Preparazione: armate da piazzare in questo giro e quante già piazzate */
  setupQuota: number;
  setupPlaced: number;
}

export interface GameSettings {
  /** 0 = nessun limite */
  maxRounds: number;
  turnSeconds: number;
}

export interface Winner {
  playerId: PlayerId;
  reason: WinReason;
}

export interface LogEntry {
  actor: PlayerId | null;
  kind: string;
  data: Record<string, unknown>;
}

export interface GameState {
  status: GameStatus;
  settings: GameSettings;
  players: PlayerState[];
  territories: Record<TerritoryId, TerritoryState>;
  round: number;
  currentSeat: number;
  phase: Phase;
  turn: TurnState;
  /** Mazzo da cui pescare (in cima l'ultimo elemento) e scarti */
  deck: number[];
  discard: number[];
  winner: Winner | null;
  /** Eventi prodotti dall'ultima azione applicata */
  log: LogEntry[];
}

export type Action =
  | { type: 'place'; player: PlayerId; territory: TerritoryId; count: number }
  | { type: 'trade'; player: PlayerId; cards: number[] }
  | { type: 'beginAttack'; player: PlayerId }
  /** Fase 1: l'attaccante tira i dadi */
  | { type: 'attack'; player: PlayerId; from: TerritoryId; to: TerritoryId; dice: number }
  /** Fase 2: il difensore tira i suoi */
  | { type: 'defend'; player: PlayerId; dice: number }
  /** Difesa automatica col massimo dei dadi (bot, o tempo scaduto: la verifica è del server) */
  | { type: 'autoDefend'; player: PlayerId }
  | { type: 'occupy'; player: PlayerId; count: number }
  | { type: 'beginFortify'; player: PlayerId }
  | { type: 'fortify'; player: PlayerId; from: TerritoryId; to: TerritoryId; count: number }
  | { type: 'endTurn'; player: PlayerId }
  /** Turno scaduto: la verifica del tempo è del server */
  | { type: 'timeout'; player: PlayerId };

export interface BattleResult {
  attackerDice: number[];
  defenderDice: number[];
  attackerLosses: number;
  defenderLosses: number;
}

export type Rng = () => number;
