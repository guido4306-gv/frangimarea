const MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: 'Sessione scaduta: ricarica la pagina.',
  NOT_A_PLAYER: 'Non fai parte di questa partita.',
  GAME_NOT_FOUND: 'Nessuna stanza con questo codice.',
  GAME_NOT_ACTIVE: 'La partita non è in corso.',
  GAME_ALREADY_STARTED: 'La partita è già iniziata.',
  GAME_FULL: 'Il tavolo è pieno (massimo 6 giocatori).',
  KICKED: "L'host ti ha rimosso da questa stanza.",
  COLOR_TAKEN: 'Questo colore è già preso: scegline un altro.',
  BAD_NAME: 'Il nome deve avere da 1 a 20 caratteri.',
  BAD_COLOR: 'Colore non valido.',
  BAD_AVATAR: 'Emblema non valido.',
  BAD_SETTINGS: 'Impostazioni non valide.',
  TOO_MANY_LOBBIES: 'Hai già troppe stanze in attesa: avviane una prima di crearne altre.',
  NOT_HOST: "Solo l'host può farlo.",
  NOT_READY: 'Non tutti i giocatori sono pronti.',
  NOT_IN_LOBBY: 'La partita è già iniziata.',
  PLAYER_COUNT: 'Servono da 2 a 6 giocatori (puoi aggiungere bot).',
  NOT_YOUR_TURN: 'Non è il tuo turno.',
  WRONG_PHASE: 'Non puoi farlo in questa fase.',
  UNKNOWN_TERRITORY: 'Scegli un territorio.',
  NOT_OWNER: 'Quel territorio non è tuo.',
  BAD_COUNT: 'Numero di armate non valido.',
  NOT_ENOUGH_REINFORCEMENTS: 'Non hai abbastanza armate da piazzare.',
  REINFORCEMENTS_LEFT: 'Prima piazza tutte le armate.',
  PENDING_CONQUEST: 'Prima sposta le armate nel territorio conquistato.',
  NO_PENDING_CONQUEST: 'Non c’è nessuna conquista da completare.',
  CANNOT_ATTACK_SELF: 'Non puoi attaccare un tuo territorio.',
  NOT_ADJACENT: 'I due territori non confinano.',
  NOT_ENOUGH_TROOPS: 'Servono più armate nel territorio di partenza.',
  BAD_DICE: 'Numero di dadi non valido.',
  SAME_TERRITORY: 'Scegli due territori diversi.',
  NOT_YOUR_CARDS: 'Quelle carte non sono nella tua mano.',
  BAD_TRIS: 'Queste tre carte non formano un tris valido.',
  BAD_TARGET: 'Giocatore non valido.',
  NOT_A_BOT_TURN: 'Non è il turno di un bot.',
  BATTLE_PENDING: 'Aspetta che il difensore tiri i dadi.',
  NO_BATTLE: 'La battaglia è già stata risolta.',
  NOT_DEFENDER: 'Non sei tu a difendere.',
  DEFENSE_EXPIRED: 'Tempo scaduto: la difesa è automatica.',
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
