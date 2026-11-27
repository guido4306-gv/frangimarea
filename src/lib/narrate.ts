import { EVENT_INFO, OBJECTIVE_BY_ID, TERRITORY_BY_ID } from '../engine/index.ts';
import type { EventId, ObjectiveId, ProtocolId } from '../engine/index.ts';
import type { LogRow, PlayerRow } from './snapshot.ts';
import { PROTOCOL_INFO } from './info.ts';

const territory = (id: unknown) => TERRITORY_BY_ID[String(id)]?.name ?? 'un territorio';

/** Frase leggibile per una voce del registro; null = voce da non mostrare */
export function narrate(entry: LogRow, players: PlayerRow[]): string | null {
  const name = (id: unknown) => players.find((p) => p.id === id)?.name ?? 'una Casata';
  const who = name(entry.actor);
  const d = entry.data;
  switch (entry.kind) {
    case 'game_created':
      return `${who} ha aperto la stanza.`;
    case 'player_joined':
      return `${String(d.name)} sale a bordo.`;
    case 'player_kicked':
      return `L'host ha rimosso ${String(d.name)}.`;
    case 'game_started':
      return 'La guerra per Pangea Sommersa ha inizio.';
    case 'round_started':
      return `Round ${entry.round}: ${EVENT_INFO[d.event as EventId].name}.`;
    case 'turn_started':
      return `Turno di ${who}: ${d.reinforcements} rinforzi, +${d.energy} Energia.`;
    case 'prestige':
      return `${who} guadagna ${d.gained} Prestigio.`;
    case 'placed':
      return `${who} schiera ${d.count} in ${territory(d.territory)}.`;
    case 'attack':
      return `${who} attacca ${territory(d.to)} da ${territory(d.from)}: perdite ${d.attackerLosses} contro ${d.defenderLosses}.`;
    case 'conquered':
      return `${who} conquista ${territory(d.territory)}.`;
    case 'fortified':
      return `${who} sposta ${d.count} da ${territory(d.from)} a ${territory(d.to)}.`;
    case 'protocol': {
      const p = PROTOCOL_INFO[d.protocol as ProtocolId].name;
      return d.target ? `${who} usa ${p} su ${territory(d.target)}.` : `${who} attiva ${p}.`;
    }
    case 'pact_proposed':
      return `${who} propone un patto a ${name(d.target)}.`;
    case 'pact_accepted':
      return `${who} accetta il patto.`;
    case 'pact_declined':
      return `${who} rifiuta il patto.`;
    case 'pact_broken':
      return `${who} tradisce ${name(d.partner)}!`;
    case 'ultimatum':
      return `Ultimatum di ${who}: ${OBJECTIVE_BY_ID[d.objective as ObjectiveId].name}.`;
    case 'ultimatum_failed':
      return `L'Ultimatum di ${who} è stato spezzato.`;
    case 'player_eliminated':
      return `La Casata di ${name(d.player)} cade per mano di ${who}.`;
    case 'turn_timeout':
      return `Tempo scaduto per ${who}.`;
    case 'turn_ended':
      return null;
    case 'game_won':
      return `${who} vince la partita!`;
    default:
      return null;
  }
}
