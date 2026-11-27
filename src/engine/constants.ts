import type { EventId, ProtocolId } from './types.ts';

// Tutti i numeri di bilanciamento in un solo posto. schema.sql replica questi valori
// (il test di parità tests/sqlParity.test.ts verifica i più importanti).

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Truppe iniziali per giocatore, in base al numero di giocatori */
export const STARTING_TROOPS: Record<number, number> = { 2: 26, 3: 21, 4: 18, 5: 15, 6: 13 };

/** Truppe extra per seat (solo dove le simulazioni mostrano vantaggio del primo) */
export const SEAT_TROOP_BONUS: Record<number, number[]> = { 2: [0, 3], 3: [0, 1, 2] };

/** Energia iniziale = base + floor(seat/2) (compensa chi gioca dopo) */
export const STARTING_ENERGY_BASE = 2;

export const ENERGY_CAP = 10;
export const ENERGY_BASE_INCOME = 1;
export const PACT_ENERGY_BONUS = 1;
export const RESISTANCE_TROOPS = 2;
export const RESISTANCE_ENERGY = 1;
export const CONQUEST_ENERGY_BONUS = 1;
export const CANTIERE_TROOPS = 1;
export const MIN_REINFORCEMENTS = 3;

export const PACT_DURATION_ROUNDS = 2;
export const PACT_COOLDOWN_ROUNDS = 2;
export const BETRAYAL_ENERGY_PENALTY = 3;
export const BETRAYAL_COMPENSATION = 2;
export const TRAITOR_ROUNDS = 2;

/** Primo Approdo: con <= N giocatori il seat 0 non attacca nel round 1 */
export const FIRST_LANDING_MAX_PLAYERS = 2;

export const DEFAULT_MAX_ROUNDS = 12;
export const DEFAULT_TURN_SECONDS = 90;
/** Obiettivi segreti e vittoria verificati solo da questo round in poi */
export const OBJECTIVE_MIN_ROUND = 2;
/** Il Prestigio si accumula a inizio turno a partire da questo round */
export const PRESTIGE_START_ROUND = 2;

export const PROTOCOL_COST: Record<ProtocolId, number> = {
  mobilitazione: 3,
  artiglieria: 2,
  fortificazione: 2,
  rotta_segreta: 2,
};
export const MOBILITAZIONE_TROOPS = 2;

/** Territori richiesti per l'obiettivo "Espansione" (ognuno con >= 2 truppe) */
export const EXPANSION_TARGET: Record<number, number> = { 2: 18, 3: 16, 4: 15, 5: 14, 6: 13 };

export const EVENT_DECK: EventId[] = [
  'alta_marea',
  'alta_marea',
  'bassa_marea',
  'bassa_marea',
  'corrente_abbondante',
  'blackout',
  'nebbia',
  'leva_di_massa',
  'rivolta',
  'mercato_nero',
  'calma',
];

export const EVENT_INFO: Record<EventId, { name: string; text: string }> = {
  calma: { name: 'Calma Piatta', text: 'Nessun effetto.' },
  alta_marea: {
    name: 'Alta Marea',
    text: 'Le rotte marittime sono chiuse, tranne per chi controlla un Faro.',
  },
  bassa_marea: { name: 'Bassa Marea', text: 'I guadi emergono: i collegamenti di guado sono aperti.' },
  corrente_abbondante: { name: 'Corrente Abbondante', text: '+2 Energia a inizio turno per tutti.' },
  blackout: { name: 'Blackout', text: 'Nessuna rendita di Energia in questo round.' },
  nebbia: { name: 'Nebbia di Sale', text: "L'attaccante può lanciare al massimo 2 dadi." },
  leva_di_massa: { name: 'Leva di Massa', text: '+2 rinforzi per tutti.' },
  rivolta: {
    name: 'Rivolta',
    text: 'Chi controlla più territori riceve 2 rinforzi in meno (minimo 3).',
  },
  mercato_nero: { name: 'Mercato Nero', text: 'I Protocolli costano 1 Energia in meno (minimo 1).' },
};
