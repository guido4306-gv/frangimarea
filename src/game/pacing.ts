import { useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../lib/snapshot.ts';
import { TIMING } from './timing.ts';

const PHASE_NAME = { setup: 'Schieramento', reinforce: 'Rinforzi', attack: 'Combattimento', fortify: 'Spostamento' } as const;

/** Lo stato da mostrare: fermo a prima dell'esito finché la scena non arriva ad aggiornare i contatori */
export function useShownSnapshot(live: Snapshot, frozen: boolean): Snapshot {
  const held = useRef(live);
  if (!frozen) held.current = live;
  return frozen ? held.current : live;
}

export interface Announcement {
  key: string;
  title: string;
  mine: boolean;
}

/**
 * Banner di cambio turno o fase. Aspetta la fine di un'eventuale battaglia; mentre è visibile i
 * comandi e i bot restano fermi. Nello schieramento iniziale si annuncia solo il proprio turno.
 */
export function useAnnouncement(snap: Snapshot, waiting: boolean): Announcement | null {
  const { game, players, myPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat);
  const mine = current?.id === myPlayerId;
  const key = game.status === 'active' ? `${game.round}:${game.current_seat}:${game.phase}` : '';
  // allo scadere del tempo d'attacco c'è già il suo avviso: non se ne sovrappone un secondo
  const expired = mine && game.phase === 'fortify' &&
    snap.log.some((l) => l.kind === 'attack_timeout' && l.actor === current?.id && l.round === game.round);
  const make = (): Announcement | null =>
    !key || expired || (game.phase === 'setup' && !mine)
      ? null
      : { key, mine, title: `${mine ? 'Tocca a te' : `Turno di ${current?.name}`} — ${game.phase === 'setup' ? '' : 'Fase '}${PHASE_NAME[game.phase]}` };
  const [state, setState] = useState(() => ({ key, shown: null as Announcement | null }));
  // deciso durante il render, così i comandi non compaiono nemmeno per un fotogramma
  const next = !waiting && state.key !== key ? { key, shown: make() } : state;
  if (next !== state) setState(next);
  useEffect(() => {
    if (!next.shown) return;
    const id = window.setTimeout(() => setState((s) => (s.key === next.key ? { ...s, shown: null } : s)), TIMING.announce);
    return () => window.clearTimeout(id);
  }, [next.key]);
  return next.shown;
}

export interface Pair {
  from: string;
  to: string;
}

/**
 * Coppia inquadrata dalla telecamera. Resta la stessa tra un tiro e l'altro dello stesso scontro e si
 * lascia quando finisce il combattimento, cambia il turno o l'attaccante sceglie altro.
 */
export function useCameraPair(scene: (Pair & { no: number }) | null, busy: boolean, turnKey: string, attacking: boolean, abandoned: (p: Pair) => boolean) {
  const [held, setHeld] = useState<(Pair & { turn: string }) | null>(null);
  if (scene && busy && (held?.from !== scene.from || held.to !== scene.to)) setHeld({ from: scene.from, to: scene.to, turn: turnKey });
  const drop = !!held && !busy && (!attacking || held.turn !== turnKey || abandoned(held));
  // se la scena è ancora a riepilogo la coppia si lascia comunque appena non serve più
  useEffect(() => {
    if (drop) setHeld(null);
  }, [drop]);
  // chi guarda soltanto non resta bloccato sullo zoom se l'attaccante si ferma a pensare
  useEffect(() => {
    if (!held || busy || scene) return;
    const id = window.setTimeout(() => setHeld(null), 12_000);
    return () => window.clearTimeout(id);
  }, [held, busy, scene]);
  return drop ? null : held;
}
