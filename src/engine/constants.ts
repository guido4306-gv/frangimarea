// Numeri delle regole in un solo posto. supabase/schema.sql li replica (verificato da tests/sql.test.ts).

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Armate iniziali per giocatore */
export const STARTING_TROOPS: Record<number, number> = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 };

/** In preparazione si piazzano al massimo 3 armate per giro */
export const SETUP_BATCH = 3;

/** Valori fissi dei tris */
export const TRADE_VALUES = {
  cannone: 4,
  fante: 6,
  cavaliere: 8,
  misto: 10,
  jolly: 12,
} as const;

/** Armate extra per ogni carta giocata che raffigura un proprio territorio */
export const OWNED_CARD_BONUS = 2;

export const DEFAULT_MAX_ROUNDS = 0; // 0 = nessun limite
export const DEFAULT_TURN_SECONDS = 90;
/** Timer dedicato dello spostamento strategico */
export const FORTIFY_SECONDS = 30;

/** Soglie degli obiettivi "a territori" (con 2 giocatori la partenza è già a 21 territori) */
export const TERRITORY_GOAL: Record<number, number> = { 2: 30, 3: 26, 4: 26, 5: 26, 6: 26 };
export const GARRISON_GOAL: Record<number, number> = { 2: 24, 3: 17, 4: 17, 5: 17, 6: 17 };
