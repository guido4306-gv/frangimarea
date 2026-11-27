import { useEffect, useRef } from 'react';
import type { Snapshot } from '../lib/snapshot.ts';
import { sfx } from '../lib/sound.ts';
import { toast } from '../ui/toast.tsx';
import { ROLL_MS } from './battle.tsx';

/** Trasforma le nuove voci del registro in suoni, notifiche e animazioni (mai al primo caricamento) */
export function useGameEffects(snap: Snapshot): void {
  const seen = useRef<number | null>(null);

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
    const name = (id: unknown) => snap.players.find((p) => p.id === id)?.name ?? 'Qualcuno';
    // dopo una lunga assenza (o un turno intero di un bot) si mostrano solo gli ultimi eventi
    const batch = fresh.length > 12 ? fresh.slice(-6) : fresh;
    for (const l of batch) {
      const d = l.data;
      switch (l.kind) {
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
        case 'cards_traded':
          sfx.trade();
          if (l.actor !== me) toast(`${name(l.actor)} gioca un tris: +${d.value} armate.`);
          break;
        case 'card_drawn':
          if (l.actor === me) {
            sfx.card();
            toast('Hai pescato una carta territorio.', 'good');
          }
          break;
        case 'player_eliminated':
          window.setTimeout(() => {
            sfx.alarm();
            toast(d.player === me ? 'Sei stato eliminato.' : `${name(d.player)} è eliminato.`, 'danger');
          }, ROLL_MS);
          break;
        case 'turn_timeout':
          toast(`Tempo scaduto per ${name(l.actor)}.`);
          break;
        case 'game_won':
          window.setTimeout(l.actor === me ? sfx.victory : sfx.defeat, ROLL_MS + 600);
          break;
      }
    }
  }, [snap]);
}
