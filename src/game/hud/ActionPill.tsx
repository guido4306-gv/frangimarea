import { useEffect, useState } from 'react';
import { TERRITORY_BY_ID, attackTargets, fortifyTargets } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import { api } from '../../lib/api.ts';
import type { GameStore } from '../../lib/useGame.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import { Button, Stepper } from '../../ui/bits.tsx';
import { EMPTY, type Selection } from '../highlights.ts';

interface Props {
  snap: Snapshot;
  state: GameState;
  store: GameStore;
  sel: Selection;
  setSel: (s: Selection) => void;
}

const name = (id: string) => TERRITORY_BY_ID[id].name;

/** Pillola in basso al centro: cosa fare adesso, con i soli pulsanti che servono */
export function ActionPill({ snap, state, store, sel, setSel }: Props) {
  const me = snap.myPlayerId;
  const player = state.players.find((p) => p.id === me)!;
  const current = state.players.find((p) => p.seat === state.currentSeat)!;
  const myTurn = state.status === 'active' && current.id === me;
  const g = snap.game.id;
  const busy = store.busy;
  const pc = state.turn.pendingConquest;
  const left = state.phase === 'setup' ? state.turn.setupQuota - state.turn.setupPlaced : state.turn.reinforcementsLeft;

  const [count, setCount] = useState(1);
  useEffect(() => {
    if (pc) setCount(state.territories[pc.from].troops - 1);
    else if (state.phase === 'fortify' && sel.selected && state.territories[sel.selected].owner === me) setCount(state.territories[sel.selected].troops - 1);
    else setCount(left > 0 ? left : 1);
  }, [pc?.from, pc?.to, state.phase, sel.selected, sel.target, left]);

  const run = (fn: () => Promise<unknown>, then?: Selection) => void store.act(fn).then((ok) => ok && then && setSel(then));
  const inspect = (id: string) => {
    const owner = state.players.find((p) => p.id === state.territories[id].owner);
    return <><strong>{name(id)}</strong>: {owner?.name}, {state.territories[id].troops} armate.</>;
  };

  let text: React.ReactNode;
  let controls: React.ReactNode = null;

  if (state.status !== 'active') text = 'Partita conclusa.';
  else if (!myTurn) {
    text = sel.selected ? inspect(sel.selected)
      : player.eliminated ? 'Sei stato eliminato: segui la partita fino alla fine.'
      : `${current.name}${current.isBot ? ' (bot)' : ''} sta giocando…`;
  } else if (pc) {
    const max = state.territories[pc.from].troops - 1;
    const n = Math.min(max, Math.max(pc.min, count));
    text = <><strong className="text-ok">{name(pc.to)} conquistato!</strong> Sposta almeno {pc.min} armate da {name(pc.from)}.</>;
    controls = (
      <>
        <Stepper label="Armate da spostare" value={n} min={pc.min} max={max} onChange={setCount} />
        <Button tone="primary" disabled={busy} onClick={() => run(() => api.occupy(g, n), { selected: pc.to, target: null })}>Sposta {n} armate</Button>
      </>
    );
  } else if (state.phase === 'setup' || state.phase === 'reinforce') {
    const t = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const n = Math.max(1, Math.min(count, left));
    text = left === 0 ? 'Tutti i rinforzi sono schierati.'
      : t ? <>Quante armate su <strong>{name(t)}</strong>?</>
      : 'Tocca un tuo territorio per piazzare i rinforzi';
    if (t && left > 0)
      controls = (
        <>
          <Stepper label="Armate" value={n} min={1} max={left} onChange={setCount} />
          <Button tone="good" disabled={busy} onClick={() => run(() => api.place(g, t, n))}>Piazza {n}</Button>
        </>
      );
    else if (state.phase === 'reinforce' && left === 0)
      controls = <Button tone="primary" icon="sword" disabled={busy} onClick={() => run(() => api.beginAttack(g), EMPTY)}>Inizia l’attacco</Button>;
  } else if (state.phase === 'attack') {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = from && sel.target && attackTargets(state, me, from).includes(sel.target) ? sel.target : null;
    text = to ? 'Lancia i dadi dalla scheda della battaglia'
      : from ? (attackTargets(state, me, from).length ? <>Da <strong>{name(from)}</strong>: tocca un nemico evidenziato</> : 'Da qui non si può attaccare')
      : sel.selected ? inspect(sel.selected)
      : 'Tocca un tuo territorio per attaccare';
    controls = (
      <>
        <Button disabled={busy} icon="move" onClick={() => run(() => api.beginFortify(g), EMPTY)}>Termina attacco</Button>
        <Button tone="ghost" disabled={busy} onClick={() => run(() => api.endTurn(g), EMPTY)}>Fine turno{state.turn.conquered ? ' e pesca' : ''}</Button>
      </>
    );
  } else {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = from && sel.target && fortifyTargets(state, me, from).includes(sel.target) ? sel.target : null;
    const max = from ? state.territories[from].troops - 1 : 0;
    const n = Math.max(1, Math.min(count, max));
    text = from && to ? <>Da <strong>{name(from)}</strong> a <strong className="text-ok">{name(to)}</strong></>
      : from ? 'Tocca un tuo territorio confinante'
      : 'Un solo spostamento: scegli da dove partire';
    controls = (
      <>
        {from && to && (
          <>
            <Stepper label="Armate da spostare" value={n} min={1} max={max} onChange={setCount} />
            <Button tone="good" disabled={busy} onClick={() => run(() => api.fortify(g, from, to, n), EMPTY)}>Conferma spostamento</Button>
          </>
        )}
        <Button tone="primary" disabled={busy} onClick={() => run(() => api.endTurn(g), EMPTY)}>Fine turno{state.turn.conquered ? ' e pesca' : ''}</Button>
      </>
    );
  }

  // il tempo d'attacco è scaduto: l'avviso resta finché dura lo spostamento
  const attackExpired = myTurn && state.phase === 'fortify' &&
    snap.log.some((l) => l.kind === 'attack_timeout' && l.actor === me && l.round === state.round);

  return (
    <section aria-label="Azioni" className="glass pointer-events-auto flex w-fit max-w-full flex-col items-center gap-1.5 px-4 py-2 text-center">
      {attackExpired && (
        <p className="m-0 rounded-lg border border-alarm bg-alarm/20 px-3 py-1 text-sm font-bold" role="alert" data-testid="attack-expired">
          Tempo d’attacco scaduto: hai 30s per effettuare lo spostamento strategico.
        </p>
      )}
      <p className="m-0 text-sm" data-testid="dock-body">{text}</p>
      {controls && <div className="flex flex-wrap items-center justify-center gap-2">{controls}</div>}
    </section>
  );
}
