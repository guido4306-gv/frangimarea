import { useEffect, useRef, useState } from 'react';
import { OBJECTIVE_BY_ID, TERRITORY_BY_ID } from '../engine/index.ts';
import type { EventId, ObjectiveId } from '../engine/index.ts';
import type { BattleData, LogRow, Snapshot } from '../lib/snapshot.ts';
import { sfx } from '../lib/sound.ts';
import { toast } from '../ui/toast.tsx';
import type { Strike } from '../ui/map/SeaMap.tsx';

export interface Battle extends BattleData {
  key: number;
}
export interface Announcement {
  key: number;
  event: EventId;
  round: number;
}

/** Traduce le nuove voci del registro in suoni, notifiche e animazioni (mai al primo caricamento) */
export function useGameEffects(snap: Snapshot) {
  const seen = useRef<number | null>(null);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    const lastId = snap.log.at(-1)?.id ?? 0;
    if (seen.current === null) {
      seen.current = lastId;
      return;
    }
    const fresh = snap.log.filter((l) => l.id > seen.current!);
    seen.current = Math.max(seen.current, lastId);
    if (!fresh.length) return;
    const me = snap.myPlayerId;
    const name = (id: unknown) => snap.players.find((p) => p.id === id)?.name ?? 'Una Casata';
    const terr = (id: unknown) => TERRITORY_BY_ID[String(id)]?.name ?? '';
    const many = fresh.length > 25; // rientro dopo una lunga assenza: niente raffica di suoni

    const handle = (l: LogRow) => {
      const d = l.data;
      switch (l.kind) {
        case 'attack': {
          const b = d as unknown as BattleData;
          setBattle({ ...b, key: l.id });
          sfx.dice();
          sfx.hit();
          // il riquadro dei dadi racconta già l'attacco: sul dispositivo del difensore basta vibrare
          if (b.defender === me) navigator.vibrate?.(60);
          break;
        }
        case 'conquered':
          sfx.conquest();
          if (d.from === me) toast(`Hai perso ${terr(d.territory)}.`, 'danger');
          else if (l.actor === me) toast(`${terr(d.territory)} è tuo.`, 'good');
          else toast(`${name(l.actor)} conquista ${terr(d.territory)}.`);
          break;
        case 'round_started': {
          const ev = d.event as EventId;
          setAnnouncement({ key: l.id, event: ev, round: l.round });
          if (ev === 'alta_marea' || ev === 'bassa_marea') sfx.tide();
          else sfx.event();
          break;
        }
        case 'turn_started':
          if (l.actor === me) {
            window.setTimeout(sfx.turn, 300);
            toast('Tocca a te.', 'good');
            navigator.vibrate?.(120);
          }
          break;
        case 'placed':
          sfx.place();
          break;
        case 'fortified':
          sfx.place();
          break;
        case 'protocol':
          sfx.event();
          if (l.actor !== me && d.target) toast(`${name(l.actor)} usa un Protocollo su ${terr(d.target)}.`, 'tide');
          break;
        case 'pact_proposed':
          if (d.target === me) {
            sfx.pact();
            toast(`${name(l.actor)} ti propone un patto.`, 'tide');
          }
          break;
        case 'pact_accepted':
          sfx.pact();
          toast(`Patto di Non Aggressione siglato.`, 'tide');
          break;
        case 'pact_declined':
          if (l.actor !== me) toast(`${name(l.actor)} rifiuta il patto.`);
          break;
        case 'pact_broken':
          sfx.alarm();
          toast(`Tradimento! ${name(l.actor)} rompe il patto con ${name(d.partner)}.`, 'danger');
          break;
        case 'ultimatum':
          sfx.alarm();
          toast(`Ultimatum di ${name(l.actor)}: ${OBJECTIVE_BY_ID[d.objective as ObjectiveId].name}.`, 'danger');
          break;
        case 'ultimatum_failed':
          toast(`L'Ultimatum di ${name(l.actor)} è spezzato.`, 'good');
          break;
        case 'player_eliminated':
          toast(`La Casata di ${name(d.player)} è caduta.`, 'danger');
          break;
        case 'turn_timeout':
          toast(`Tempo scaduto per ${name(l.actor)}.`);
          break;
        case 'game_won':
          window.setTimeout(l.actor === me ? sfx.victory : sfx.defeat, 700);
          break;
      }
    };
    fresh.slice(many ? -4 : 0).forEach(handle);
  }, [snap]);

  useEffect(() => {
    if (!battle) return;
    const id = window.setTimeout(() => setBattle(null), 3600);
    return () => window.clearTimeout(id);
  }, [battle]);

  useEffect(() => {
    if (!announcement) return;
    const id = window.setTimeout(() => setAnnouncement(null), 3400);
    return () => window.clearTimeout(id);
  }, [announcement]);

  const strike: Strike | null = battle
    ? { key: battle.key, from: battle.from, to: battle.to, conquered: battle.conquered }
    : null;

  return { battle, strike, announcement };
}
