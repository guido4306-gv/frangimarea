import { useEffect, useRef } from 'react';
import { CONTINENTS, TERRITORY_BY_ID, controlledContinents } from '../engine/index.ts';
import type { ContinentId } from '../engine/index.ts';
import { toEngineState, type Snapshot } from '../lib/snapshot.ts';
import { sfx } from '../lib/sound.ts';
import { banner, toast } from '../ui/toast.tsx';
import { ROLL_MS } from './battle.tsx';

/** Trasforma le nuove voci del registro in suoni, notifiche e animazioni (mai al primo caricamento) */
export function useGameEffects(snap: Snapshot): void {
  const seen = useRef<number | null>(null);
  const held = useRef<Record<string, ContinentId[]> | null>(null);

  // continenti completati: confronto tra chi li controllava prima e adesso
  useEffect(() => {
    const state = toEngineState(snap);
    const now = Object.fromEntries(snap.players.map((p) => [p.id, controlledContinents(state, p.id)]));
    const before = held.current;
    held.current = now;
    if (!before || snap.game.phase === 'setup') return;
    for (const p of snap.players)
      for (const id of now[p.id].filter((c) => !before[p.id]?.includes(c))) {
        const c = CONTINENTS.find((x) => x.id === id)!;
        const mine = p.id === snap.myPlayerId;
        window.setTimeout(
          () => banner('Continente completato!', `${mine ? 'Controlli' : `${p.name} controlla`} ${c.name}: +${c.bonus} a turno`, mine ? 'green' : 'gold'),
          ROLL_MS,
        );
      }
  }, [snap]);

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
            banner('Tocca a te!', `${d.reinforcements} armate di rinforzo`, 'gold');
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
          banner(`Tris giocato: +${d.value} armate!`, l.actor === me ? 'Ottima mossa' : `Lo gioca ${name(l.actor)}`, 'gold');
          break;
        case 'card_drawn':
          if (l.actor === me) {
            sfx.card();
            toast('Hai pescato una carta territorio.', 'good');
          }
          break;
        case 'conquered':
          window.setTimeout(() => {
            const terr = TERRITORY_BY_ID[String(d.territory)].name;
            if (l.actor === me) banner('Territorio conquistato!', terr, 'green');
          }, ROLL_MS);
          break;
        case 'player_eliminated':
          window.setTimeout(() => {
            sfx.alarm();
            banner(d.player === me ? 'Sei stato eliminato' : 'Giocatore eliminato!', d.player === me ? `Per mano di ${name(l.actor)}` : `${name(d.player)} lascia la guerra`, 'red');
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
