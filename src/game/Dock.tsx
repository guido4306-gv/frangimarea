import { useEffect, useState } from 'react';
import {
  defenderDiceFor, isFirstLanding, maxAttackDice, protocolCost, REGION_BY_ID, TERRITORY_BY_ID,
} from '../engine/index.ts';
import type { Phase } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import { SPECIAL_INFO, PROTOCOL_INFO } from '../lib/info.ts';
import { conquestProbability } from '../lib/odds.ts';
import { Button, Stepper } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import type { PanelProps } from './Panels.tsx';
import { artilleryTargets, attackTargets, EMPTY, type Selection } from './highlights.ts';

interface Props extends PanelProps {
  sel: Selection;
  setSel: (s: Selection) => void;
  onOpenProtocols: () => void;
}

const PHASES: { id: Phase; label: string }[] = [
  { id: 'reinforce', label: 'Rinforzo' },
  { id: 'attack', label: 'Attacco' },
  { id: 'fortify', label: 'Spostamento' },
];

const name = (id: string) => TERRITORY_BY_ID[id].name;

function TerritoryInfo({ id, state }: { id: string; state: PanelProps['state'] }) {
  const t = TERRITORY_BY_ID[id];
  const ts = state.territories[id];
  const owner = state.players.find((p) => p.id === ts.owner);
  return (
    <p className="m-0 text-sm leading-snug">
      <strong className="text-base">{t.name}</strong>, {REGION_BY_ID[t.region].name} (+{REGION_BY_ID[t.region].bonus}).{' '}
      <span style={{ color: owner?.color }}>{owner?.name}</span>: {ts.troops} truppe{ts.fortified ? ', fortificato' : ''}.
      {t.special && <span className="block text-brass">{SPECIAL_INFO[t.special].name}: {SPECIAL_INFO[t.special].text}</span>}
    </p>
  );
}

export function Dock(props: Props) {
  const { snap, state, store, sel, setSel, onOpenProtocols } = props;
  const me = snap.myPlayerId;
  const player = state.players.find((p) => p.id === me)!;
  const current = state.players.find((p) => p.seat === state.currentSeat)!;
  const myTurn = state.status === 'active' && current.id === me;
  const g = snap.game.id;
  const busy = store.busy;
  const pc = state.turn.pendingConquest;
  const left = state.turn.reinforcementsLeft;

  const [count, setCount] = useState(1);
  const [dice, setDice] = useState(3);
  // il numero proposto riparte quando cambia la situazione
  useEffect(() => {
    if (pc) setCount(Math.max(pc.min, state.territories[pc.from].troops - 1));
    else if (state.phase === 'fortify' && sel.selected) setCount(Math.max(1, state.territories[sel.selected].troops - 1));
    else setCount(1);
  }, [pc?.from, pc?.to, state.phase, sel.selected, sel.target]);

  const run = (fn: () => Promise<unknown>, then?: Selection) =>
    void store.act(fn).then((ok) => ok && then && setSel(then));

  let body: React.ReactNode;
  let footer: React.ReactNode = null;

  if (!myTurn) {
    body = (
      <>
        {sel.selected ? (
          <TerritoryInfo id={sel.selected} state={state} />
        ) : (
          <p className="m-0 text-mist">
            {state.status !== 'active' ? 'Partita conclusa.'
              : player.eliminated ? 'La tua Casata è caduta: segui la guerra fino alla fine.'
              : `${current.name} sta giocando. I tuoi confini esposti sono segnati in ottone.`}
          </p>
        )}
      </>
    );
  } else if (pc) {
    const max = state.territories[pc.from].troops - 1;
    body = (
      <>
        <p className="m-0"><strong className="text-brass">{name(pc.to)} conquistato.</strong> Quante truppe sposti da {name(pc.from)}?</p>
        <Stepper label="Truppe da spostare" value={Math.min(max, Math.max(pc.min, count))} min={pc.min} max={max} onChange={setCount} />
      </>
    );
    footer = (
      <Button tone="primary" disabled={busy} className="flex-1"
        onClick={() => run(() => api.occupy(g, Math.min(max, Math.max(pc.min, count))), { ...EMPTY, selected: pc.to })}>
        Occupa
      </Button>
    );
  } else if (sel.mode !== 'normal') {
    const target = sel.selected;
    const valid =
      target &&
      (sel.mode === 'artiglieria'
        ? artilleryTargets(state, me).includes(target)
        : state.territories[target].owner === me && !state.territories[target].fortified);
    body = (
      <p className="m-0">
        <strong className="text-brass">{PROTOCOL_INFO[sel.mode].name}</strong> ({protocolCost(state, sel.mode)} Energia):{' '}
        {valid ? <>bersaglio {name(target)}.</> : sel.mode === 'artiglieria' ? 'tocca un nemico cerchiato di rosso.' : 'tocca un tuo territorio.'}
      </p>
    );
    footer = (
      <>
        <Button onClick={() => setSel(EMPTY)}>Annulla</Button>
        <Button tone="primary" className="flex-1" disabled={!valid || busy} onClick={() => run(() => api.protocol(g, sel.mode as 'artiglieria', target), EMPTY)}>
          Conferma
        </Button>
      </>
    );
  } else if (state.phase === 'reinforce') {
    const t = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const n = Math.max(1, Math.min(count, left));
    body = left > 0 ? (
      <>
        <p className="m-0">
          <strong className="font-display text-2xl text-brass">{left}</strong> rinforzi da schierare.{' '}
          {t ? <>Su <strong>{name(t)}</strong>:</> : 'Tocca un tuo territorio.'}
        </p>
        {t && (
          <div className="flex flex-wrap items-center gap-2">
            <Stepper label="Rinforzi" value={n} min={1} max={left} onChange={setCount} />
            <Button tone="good" disabled={busy} className="flex-1" onClick={() => run(() => api.place(g, t, n))}>
              Schiera {n}
            </Button>
          </div>
        )}
      </>
    ) : (
      <p className="m-0 text-mist">Tutti i rinforzi sono schierati.</p>
    );
    if (isFirstLanding(state))
      body = (
        <>
          {body}
          <p className="m-0 text-sm text-mist">Primo Approdo: in due, chi apre non attacca nel primo round.</p>
        </>
      );
    footer = isFirstLanding(state) ? (
      <Button tone="primary" className="flex-1" disabled={left > 0 || busy} onClick={() => run(() => api.beginFortify(g), EMPTY)}>
        Passa allo spostamento
      </Button>
    ) : (
      <Button tone="primary" className="flex-1" icon="sword" disabled={left > 0 || busy} onClick={() => run(() => api.beginAttack(g), EMPTY)}>
        Vai all’attacco
      </Button>
    );
  } else if (state.phase === 'attack') {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = from && sel.target && attackTargets(state, me, from).includes(sel.target) ? sel.target : null;
    if (from && to) {
      const max = maxAttackDice(state, state.territories[from].troops);
      const d = Math.min(dice, max);
      const def = defenderDiceFor(state, to);
      const bonusDefense = TERRITORY_BY_ID[to].special === 'bastione' || state.territories[to].fortified;
      const p = conquestProbability(state.territories[from].troops, state.territories[to].troops, bonusDefense ? 3 : 2, state.event === 'nebbia' ? 2 : 3);
      body = (
        <>
          <p className="m-0 leading-snug">
            <strong>{name(from)}</strong> ({state.territories[from].troops}) contro <strong className="text-coral">{name(to)}</strong> ({state.territories[to].troops}).
            <span className="block text-sm text-mist">
              Difesa con {def} dadi. Insistendo fino in fondo, conquisti nel {Math.round(p * 100)}% dei casi.
            </span>
          </p>
          <div className="flex items-center gap-2" role="radiogroup" aria-label="Dadi d'attacco">
            <span className="text-sm text-mist">Dadi</span>
            {[1, 2, 3].map((k) => (
              <button key={k} type="button" role="radio" aria-checked={d === k} disabled={k > max} onClick={() => setDice(k)}
                className={`notch min-h-11 w-14 font-bold disabled:opacity-30 ${d === k ? 'bg-brass text-abyss' : 'bg-plate'}`}>
                {k}
              </button>
            ))}
            <Button tone="danger" icon="sword" className="flex-1" disabled={busy || max < 1} onClick={() => run(() => api.attack(g, from, to, d))}>
              Attacca
            </Button>
          </div>
        </>
      );
    } else {
      body = from ? (
        <>
          <TerritoryInfo id={from} state={state} />
          <p className="m-0 text-sm text-mist">
            {attackTargets(state, me, from).length ? 'Ora tocca un nemico cerchiato di rosso.' : 'Da qui non puoi attaccare: servono 2 truppe e un nemico raggiungibile.'}
          </p>
        </>
      ) : sel.selected ? (
        <TerritoryInfo id={sel.selected} state={state} />
      ) : (
        <p className="m-0 text-mist">Tocca un tuo territorio cerchiato in ottone per attaccare.</p>
      );
    }
    footer = (
      <Button tone="primary" className="flex-1" icon="move" disabled={busy} onClick={() => run(() => api.beginFortify(g), EMPTY)}>
        Passa allo spostamento
      </Button>
    );
  } else {
    const from = sel.selected && state.territories[sel.selected].owner === me ? sel.selected : null;
    const to = sel.target;
    const max = from ? state.territories[from].troops - 1 : 0;
    const n = Math.max(1, Math.min(count, max));
    body = from && to && max > 0 ? (
      <>
        <p className="m-0">Da <strong>{name(from)}</strong> a <strong className="text-kelp">{name(to)}</strong>:</p>
        <div className="flex flex-wrap items-center gap-2">
          <Stepper label="Truppe da spostare" value={n} min={1} max={max} onChange={setCount} />
          <Button tone="good" className="flex-1" disabled={busy} onClick={() => run(() => api.fortify(g, from, to, n), EMPTY)}>
            Sposta e chiudi turno
          </Button>
        </div>
      </>
    ) : (
      <p className="m-0 text-mist">{from ? 'Tocca la destinazione cerchiata in verde.' : 'Scegli da dove spostare truppe, oppure chiudi il turno.'}</p>
    );
  }

  if (myTurn && !pc && sel.mode === 'normal' && !(state.phase === 'reinforce' && left > 0)) {
    footer = (
      <>
        {footer}
        <Button disabled={busy} onClick={() => run(() => api.endTurn(g), EMPTY)}>Fine turno</Button>
      </>
    );
  }

  return (
    <section aria-label="Azioni" className="flex flex-col gap-1.5 border-t border-line bg-deep px-3 py-1.5">
      {myTurn && (
        <div className="flex items-center gap-1">
          <ol className="m-0 flex flex-1 list-none gap-1 p-0" aria-label="Fasi del turno">
            {PHASES.map((p) => (
              <li key={p.id} aria-current={state.phase === p.id ? 'step' : undefined}
                className={`flex-1 border-b-4 pb-0.5 text-center text-xs font-bold sm:text-sm ${state.phase === p.id ? 'border-brass text-foam' : 'border-line text-mist'}`}>
                {p.label}
              </li>
            ))}
          </ol>
          <button type="button" onClick={onOpenProtocols}
            className="notch ml-2 inline-flex min-h-11 items-center gap-1 bg-plate px-3 text-sm font-bold text-brass">
            <Icon name="energy" size={16} />{player.energy}<span className="text-foam">Protocolli</span>
          </button>
        </div>
      )}
      <div className="flex min-h-12 flex-col justify-center gap-2" data-testid="dock-body">{body}</div>
      {footer && <div className="flex gap-2">{footer}</div>}
    </section>
  );
}
