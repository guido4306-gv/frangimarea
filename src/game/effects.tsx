import { useEffect, useRef, useState } from 'react';
import { TERRITORY_BY_ID } from '../engine/index.ts';
import type { BattleData, LogRow, Snapshot } from '../lib/snapshot.ts';
import { sfx } from '../lib/sound.ts';
import { toast } from '../ui/toast.tsx';
import type { Strike } from '../ui/map/WorldMap.tsx';

export interface Battle extends BattleData {
  key: number;
}

/** Trasforma le nuove voci del registro in suoni, notifiche e animazioni (mai al primo caricamento) */
export function useGameEffects(snap: Snapshot) {
  const seen = useRef<number | null>(null);
  const [battle, setBattle] = useState<Battle | null>(null);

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
    const terr = (id: unknown) => TERRITORY_BY_ID[String(id)]?.name ?? '';
    // dopo una lunga assenza (o un turno intero di un bot) si mostrano solo gli ultimi eventi
    const batch = fresh.length > 12 ? fresh.slice(-6) : fresh;
    let lastAttack: LogRow | null = null;
    for (const l of batch) {
      const d = l.data;
      switch (l.kind) {
        case 'attack':
          lastAttack = l;
          break;
        case 'conquered':
          if (d.from === me) toast(`Hai perso ${terr(d.territory)}.`, 'danger');
          break;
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
          sfx.alarm();
          toast(d.player === me ? 'Sei stato eliminato.' : `${name(d.player)} è eliminato.`, 'danger');
          break;
        case 'turn_timeout':
          toast(`Tempo scaduto per ${name(l.actor)}.`);
          break;
        case 'game_won':
          window.setTimeout(l.actor === me ? sfx.victory : sfx.defeat, 700);
          break;
      }
    }
    if (lastAttack) {
      const b = lastAttack.data as unknown as BattleData;
      setBattle({ ...b, key: lastAttack.id });
      sfx.dice();
      sfx.hit();
      if (b.conquered) sfx.conquest();
      if (b.defender === me) navigator.vibrate?.(60);
    }
  }, [snap]);

  useEffect(() => {
    if (!battle) return;
    const id = window.setTimeout(() => setBattle(null), 3400);
    return () => window.clearTimeout(id);
  }, [battle]);

  const strike: Strike | null = battle ? { key: battle.key, from: battle.from, to: battle.to, conquered: battle.conquered } : null;
  return { battle, strike };
}
