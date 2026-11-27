import { useEffect, useState } from 'react';
import {
  CONTINENT_BY_ID, TERRITORY_BY_ID, attackTargets, bestTrade, defenderDice, fortifyTargets, maxAttackDice,
} from '../engine/index.ts';
import type { Phase } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import { conquestProbability } from '../lib/odds.ts';
import { Button, Stepper } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import { Die } from './Overlays.tsx';
import type { PanelProps } from './Panels.tsx';
import { EMPTY, type Selection } from './highlights.ts';

interface Props extends PanelProps {
  sel: Selection;
  setSel: (s: Selection) => void;
  onOpenCards: () => void;
}

const PHASES: { id: Phase; label: string }[] = [
  { id: 'reinforce', label: 'Rinforzi' },
  { id: 'attack', label: 'Combattimento' },
  { id: 'fortify', label: 'Spostamento' },
];

const name = (id: string) => TERRITORY_BY_ID[id].name;

function TerritoryInfo({ id, state }: { id: string; state: PanelProps['state'] }) {
  const t = TERRITORY_BY_ID[id];
  const ts = state.territories[id];
  const owner = state.players.find((p) => p.id === ts.owner);
  return (
    <p className="m-0 text-sm leading-snug">
      <strong className="text-base">{t.name}</strong> ({CONTINENT_BY_ID[t.continent].name}):{' '}
      <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white/50" style={{ background: owner?.color }} />
      <span className="font-semibold">{owner?.name}</span>, {ts.troops} armate.
    </p>
  );
}

export function Dock(props: Props) {
  const { snap, state, store, sel, setSel, onOpenCards } = props;
  const me = snap.myPlayerId;
  const player = state.players.find((p) => p.id === me)!;
  const current = state.players.find((p) => p.seat === state.currentSeat)!;
  const myTurn = state.status === 'active' && current.id === me;
  const g = snap.game.id;
  const busy = store.busy;
  const pc = state.turn.pendingConquest;
  const left = state.phase === 'setup' ? state.turn.setupQuota - state.turn.setupPlaced : state.turn.reinforcementsLeft;

  const [count, setCount] = useState(1);
  const [dice, setDice] = useState(3);
  useEffect(() => {
    if (pc) setCount(state.territories[pc.from].troops - 1);
    else if (state.phase === 'fortify' && sel.selected && state.territories[sel.selected].owner === me) setCount(state.territories[sel.selected].troops - 1);
    else setCount(left > 0 ? left : 1);
  }, [pc?.from, pc?.to, state.phase, sel.selected, sel.target, left]);

  const run = (fn: () => Promise<unknown>, then?: Selection) => void store.act(fn).then((ok) => ok && then && setSel(then));

  let body: React.ReactNode;
  let footer: React.ReactNode = null;

  if (!myTurn) {
    body = sel.selected ? <TerritoryInfo id={sel.selected} state={state} /> : (
      <p className="m-0 text-muted">
        {state.status !== 'active' ? 'Partita conclusa.'
          : player.eliminated ? 'Sei stato eliminato: puoi seguire la partita fino alla fine.'
          : current.isBot ? `${current.name} (bot) sta giocando…`
          : `${current.name} sta giocando. Tocca un territorio per i dettagli.`}
      </p>
    );
  } else if (pc) {
    const max = state.territories[pc.from].troops - 1;
    const n = Math.min(max, Math.max(pc.min, count));
    body = (
      <>
        <p className="m-0"><strong className="text-ok">{name(pc.to)} conquistato!</strong> Quante armate sposti da {name(pc.from)}? (almeno {pc.min})</p>
        <Stepper label="Armate da spostare" value={n} min={pc.min} max={max} onChange={setCount} />
      </>
    );
    footer = <Button tone="primary" disabled={busy} className="flex-1" onClick={() => run(() => api.occupy(g, n), { selected: pc.to, target: null })}>Sposta {n} armate</Button>;
  } else if (state.phase === 'setup' || state.phase === 'reinforce') {
    const t = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const n = Math.max(1, Math.min(count, left));
    const trade = state.phase === 'reinforce' ? bestTrade(state, me, snap.myCards) : null;
    body = (
      <>
        <p className="m-0">
          {state.phase === 'setup' ? 'Schieramento: piazza ' : 'Rinforzi: hai '}
          <strong className="font-display text-2xl">{left}</strong> {left === 1 ? 'armata' : 'armate'}
          {state.phase === 'setup' ? ` in questo giro (${player.setupLeft} in totale).` : ' da piazzare.'}{' '}
          {left > 0 && (t ? <>Su <strong>{name(t)}</strong>:</> : 'Tocca un tuo territorio.')}
        </p>
        {t && left > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Stepper label="Armate" value={n} min={1} max={left} onChange={setCount} />
            <Button tone="good" disabled={busy} className="flex-1" onClick={() => run(() => api.place(g, t, n))}>Piazza {n}</Button>
          </div>
        )}
        {state.phase === 'reinforce' && snap.myCards.length > 0 && (
          <button type="button" onClick={onOpenCards} className="flex min-h-10 items-center gap-2 rounded-xl border border-brass/50 bg-brass/10 px-3 text-left text-sm font-semibold text-brass transition hover:bg-brass/20 active:scale-[0.98]">
            <Icon name="cards" size={18} />
            {trade ? `Puoi giocare un tris da ${trade.value} armate` : `Hai ${snap.myCards.length} ${snap.myCards.length === 1 ? 'carta' : 'carte'}: nessun tris per ora`}
          </button>
        )}
      </>
    );
    if (state.phase === 'reinforce')
      footer = <Button tone="primary" icon="sword" className="flex-1" disabled={left > 0 || busy} onClick={() => run(() => api.beginAttack(g), EMPTY)}>Vai al combattimento</Button>;
  } else if (state.phase === 'attack') {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = from && sel.target && attackTargets(state, me, from).includes(sel.target) ? sel.target : null;
    if (from && to) {
      const max = maxAttackDice(state.territories[from].troops);
      const d = Math.min(dice, max);
      const p = conquestProbability(state.territories[from].troops, state.territories[to].troops, 3, 3);
      body = (
        <>
          <p className="m-0 leading-snug">
            <strong>{name(from)}</strong> ({state.territories[from].troops}) attacca <strong className="text-alarm">{name(to)}</strong> ({state.territories[to].troops}).
            <span className="block text-sm text-muted">
              Il difensore tira {defenderDice(state.territories[to].troops)} {defenderDice(state.territories[to].troops) === 1 ? 'dado' : 'dadi'}. Insistendo fino in fondo conquisti nel {Math.round(p * 100)}% dei casi.
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Dadi d'attacco">
            <span className="text-sm font-semibold">Dadi</span>
            {[1, 2, 3].map((k) => (
              <button key={k} type="button" role="radio" aria-checked={d === k} aria-label={`${k} dadi`} disabled={k > max} onClick={() => setDice(k)}
                className={`flex min-h-12 items-center gap-1 rounded-xl px-2 pb-1 transition active:scale-90 disabled:opacity-25 ${d === k ? 'bg-brass shadow-[0_0_14px_rgb(255_194_71/0.7)]' : 'bg-raise'}`}>
                {Array.from({ length: k }, (_, i) => <Die key={i} value={6 - i} kind="atk" size="1.35rem" animate={false} />)}
              </button>
            ))}
            <Button tone="danger" icon="sword" className="min-w-52 flex-1" disabled={busy || max < 1} onClick={() => run(() => api.attackRoll(g, from, to, d))}>Lancia dadi d’attacco</Button>
          </div>
        </>
      );
    } else {
      body = from ? (
        <>
          <TerritoryInfo id={from} state={state} />
          <p className="m-0 text-sm text-muted">
            {attackTargets(state, me, from).length ? 'Ora tocca un nemico cerchiato di rosso.' : 'Da qui non si può attaccare: servono almeno 2 armate e un nemico confinante.'}
          </p>
        </>
      ) : sel.selected ? <TerritoryInfo id={sel.selected} state={state} /> : (
        <p className="m-0 text-muted">Scegli da dove attaccare: i territori evidenziati in oro hanno almeno 2 armate e un nemico confinante.</p>
      );
    }
    footer = <Button icon="move" className="flex-1" disabled={busy} onClick={() => run(() => api.beginFortify(g), EMPTY)}>Spostamento</Button>;
  } else {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = from && sel.target && fortifyTargets(state, me, from).includes(sel.target) ? sel.target : null;
    const max = from ? state.territories[from].troops - 1 : 0;
    const n = Math.max(1, Math.min(count, max));
    body = from && to ? (
      <>
        <p className="m-0">Da <strong>{name(from)}</strong> a <strong className="text-ok">{name(to)}</strong>:</p>
        <div className="flex flex-wrap items-center gap-2">
          <Stepper label="Armate da spostare" value={n} min={1} max={max} onChange={setCount} />
          <Button tone="good" className="flex-1" disabled={busy} onClick={() => run(() => api.fortify(g, from, to, n), EMPTY)}>Sposta e chiudi il turno</Button>
        </div>
      </>
    ) : (
      <p className="m-0 text-muted">
        {from ? 'Tocca un tuo territorio confinante cerchiato di verde.' : 'Un solo spostamento libero tra due tuoi territori confinanti. Oppure chiudi il turno.'}
      </p>
    );
  }

  if (myTurn && !pc && (state.phase === 'attack' || state.phase === 'fortify')) {
    footer = (
      <>
        {footer}
        <Button tone={state.phase === 'fortify' ? 'primary' : 'secondary'} disabled={busy} onClick={() => run(() => api.endTurn(g), EMPTY)}>
          Fine turno{state.turn.conquered ? ' e pesca' : ''}
        </Button>
      </>
    );
  }

  // il tempo d'attacco è scaduto: l'avviso resta finché dura lo spostamento
  const attackExpired = myTurn && state.phase === 'fortify' &&
    snap.log.some((l) => l.kind === 'attack_timeout' && l.actor === me && l.round === state.round);

  return (
    <section aria-label="Azioni" className="satin flex flex-col gap-1.5 border-t border-line px-3 py-2">
      {myTurn && state.phase !== 'setup' && (
        <ol className="m-0 flex list-none gap-1 p-0" aria-label="Fasi del turno">
          {PHASES.map((p) => (
            <li key={p.id} aria-current={state.phase === p.id ? 'step' : undefined}
              className={`flex-1 rounded-lg py-1 text-center text-xs font-bold transition sm:text-sm ${state.phase === p.id ? 'bg-gradient-to-b from-[#ffd36b] to-[#f0a21c] text-[#231600] shadow-[0_0_14px_rgb(255_194_71/0.55)]' : 'bg-black/25 text-muted'}`}>
              {p.label}
            </li>
          ))}
        </ol>
      )}
      {attackExpired && (
        <p className="m-0 rounded-lg border border-alarm bg-alarm/15 px-3 py-1 text-sm font-bold" role="alert" data-testid="attack-expired">
          Tempo d’attacco scaduto: hai 30s per effettuare lo spostamento strategico.
        </p>
      )}
      <div className="flex min-h-12 flex-col justify-center gap-2" data-testid="dock-body">{body}</div>
      {footer && <div className="flex gap-2">{footer}</div>}
    </section>
  );
}
