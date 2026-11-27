import { TERRITORY_BY_ID } from '../engine/index.ts';
import type { LogRow, PlayerRow } from './snapshot.ts';

const territory = (id: unknown) => TERRITORY_BY_ID[String(id)]?.name ?? 'un territorio';

/** Frase per il registro; null = voce da non mostrare */
export function narrate(entry: LogRow, players: PlayerRow[]): string | null {
  const name = (id: unknown) => players.find((p) => p.id === id)?.name ?? 'Qualcuno';
  const who = name(entry.actor);
  const d = entry.data;
  switch (entry.kind) {
    case 'game_created': return `${who} ha aperto la stanza.`;
    case 'player_joined': return `${String(d.name)} si siede al tavolo.`;
    case 'bot_added': return `${String(d.name)} si siede al tavolo.`;
    case 'player_kicked': return `L'host ha rimosso ${String(d.name)}.`;
    case 'game_started': return 'Territori distribuiti: si schierano le armate iniziali.';
    case 'setup_done': return 'Schieramento completato: inizia il round 1.';
    case 'turn_started': return `Turno di ${who}: ${d.reinforcements} armate di rinforzo.`;
    case 'placed': return null;
    case 'cards_traded': return `${who} gioca un tris: +${d.value} armate.`;
    case 'attack': {
      const res = d.conquered ? 'conquistato' : `perdite ${d.attackerLosses} a ${d.defenderLosses}`;
      return `${territory(d.from)} → ${territory(d.to)}: ${res}.`;
    }
    case 'conquered': return null;
    case 'card_drawn': return `${who} pesca una carta.`;
    case 'fortified': return `${who} sposta ${d.count} armate in ${territory(d.to)}.`;
    case 'player_eliminated': return `${name(d.player)} è eliminato da ${who}.`;
    case 'attack_timeout': return `Tempo d’attacco scaduto per ${who}: spostamento strategico.`;
    case 'turn_timeout': return `Tempo scaduto per ${who}.`;
    case 'game_won': return `${who} vince la partita!`;
    default: return null;
  }
}
