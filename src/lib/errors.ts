const MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: 'Sessione scaduta: ricarica la pagina.',
  NOT_A_PLAYER: 'Non fai parte di questa partita.',
  GAME_NOT_FOUND: 'Nessuna stanza con questo codice.',
  GAME_NOT_ACTIVE: 'La partita non è in corso.',
  GAME_ALREADY_STARTED: 'La partita è già iniziata.',
  GAME_FULL: 'La stanza è piena (massimo 6 Casate).',
  KICKED: "L'host ti ha rimosso da questa stanza.",
  COLOR_TAKEN: 'Questo colore è già preso: scegline un altro.',
  BAD_NAME: 'Il nome deve avere da 1 a 20 caratteri.',
  BAD_COLOR: 'Colore non valido.',
  BAD_SETTINGS: 'Impostazioni non valide.',
  TOO_MANY_LOBBIES: 'Hai già troppe stanze in attesa: avviane una prima di crearne altre.',
  NOT_HOST: "Solo l'host può farlo.",
  NOT_READY: 'Non tutte le Casate sono pronte.',
  NOT_IN_LOBBY: 'La partita è già iniziata.',
  PLAYER_COUNT: 'Servono da 2 a 6 giocatori.',
  NOT_YOUR_TURN: 'Non è il tuo turno.',
  WRONG_PHASE: 'Non puoi farlo in questa fase.',
  UNKNOWN_TERRITORY: 'Scegli un territorio.',
  NOT_OWNER: 'Quel territorio non è tuo.',
  BAD_COUNT: 'Numero di truppe non valido.',
  NOT_ENOUGH_REINFORCEMENTS: 'Non hai abbastanza rinforzi.',
  REINFORCEMENTS_LEFT: 'Prima piazza tutti i rinforzi.',
  FIRST_LANDING: 'Primo Approdo: nel primo round chi apre non attacca.',
  PENDING_CONQUEST: 'Prima sposta le truppe nel territorio conquistato.',
  NO_PENDING_CONQUEST: 'Non c’è nessuna conquista da completare.',
  CANNOT_ATTACK_SELF: 'Non puoi attaccare te stesso.',
  NOT_ADJACENT: 'I due territori non sono collegati.',
  LINK_CLOSED: 'La marea chiude quel collegamento.',
  PROTECTED_BY_PACT: 'Un patto protegge quel territorio.',
  NOT_ENOUGH_TROOPS: 'Servono più truppe nel territorio di partenza.',
  BAD_DICE: 'Numero di dadi non valido.',
  SAME_TERRITORY: 'Scegli due territori diversi.',
  NOT_CONNECTED: 'Non c’è un percorso attraverso i tuoi territori.',
  PROTOCOL_ALREADY_USED: 'Protocollo già usato in questo turno.',
  NOT_ENOUGH_ENERGY: 'Energia insufficiente.',
  TARGET_TOO_WEAK: 'L’Artiglieria richiede un bersaglio con almeno 2 truppe.',
  NOT_IN_RANGE: 'Bersaglio fuori portata.',
  BAD_TARGET: 'Bersaglio non valido.',
  ALREADY_FORTIFIED: 'Territorio già fortificato.',
  TRAITOR: 'Hai il marchio del tradimento: per ora niente patti.',
  ALREADY_IN_PACT: 'Uno dei due ha già un patto attivo.',
  PROPOSAL_PENDING: 'Hai già una proposta in attesa di risposta.',
  PACT_COOLDOWN: 'Patto appena scaduto: attendete qualche round.',
  NO_SUCH_PROPOSAL: 'La proposta non è più valida.',
  NOT_RECIPIENT: 'La proposta non è rivolta a te.',
  NO_ACTIVE_PACT: 'Non hai patti attivi.',
  TURN_EXPIRED: 'Tempo scaduto: il turno passa.',
  TOO_EARLY: 'Il tempo non è ancora scaduto.',
};

export function errorCode(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  return Object.keys(MESSAGES).find((k) => msg === k || msg.includes(k)) ?? msg;
}

export function errorText(e: unknown): string {
  const code = errorCode(e);
  if (MESSAGES[code]) return MESSAGES[code];
  if (/anonymous.*disabled|anonymous_provider_disabled/i.test(code))
    return 'Accesso anonimo disabilitato: attivalo in Supabase → Authentication.';
  if (/fetch|network|load failed|timeout/i.test(code)) return 'Connessione assente. Riprova tra un istante.';
  return `Qualcosa è andato storto (${code}).`;
}
