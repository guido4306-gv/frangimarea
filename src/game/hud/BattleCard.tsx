import { useEffect, useRef, useState } from 'react';
import { TERRITORY_BY_ID, attackTargets, defenderDice, maxAttackDice } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import { api } from '../../lib/api.ts';
import type { PlayerRow, Snapshot } from '../../lib/snapshot.ts';
import type { GameStore } from '../../lib/useGame.ts';
import { softOf } from '../../lib/info.ts';
import { conquestProbability } from '../../lib/odds.ts';
import { Button, IconButton } from '../../ui/bits.tsx';
import { useCountdown, type BattleView } from '../battle.tsx';
import { DiceCube } from '../Dice3D.tsx';
import type { Selection } from '../highlights.ts';

interface Props {
  view: BattleView;
  snap: Snapshot;
  /** stato mostrato (fermo durante la battaglia) */
  state: GameState;
  store: GameStore;
  sel: Selection;
  setSel: (s: Selection) => void;
  /** posso preparare un attacco adesso */
  canAttack: boolean;
}

/** L'attacco che sto preparando, se la selezione sulla mappa è un bersaglio valido */
export function plannedAttack({ canAttack, state, snap, sel }: Pick<Props, 'canAttack' | 'state' | 'snap' | 'sel'>) {
  const me = snap.myPlayerId;
  const { selected: from, target: to } = sel;
  if (!canAttack || !from || !to || state.territories[from].owner !== me || !attackTargets(state, me, from).includes(to)) return null;
  return { from, to };
}

function Fighter({ who, place, troops, right }: { who: PlayerRow | undefined; place: string; troops: number; right?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col ${right ? 'items-end text-right' : 'items-start'}`}>
      <strong className="font-display line-clamp-2 text-lg font-bold leading-tight">{TERRITORY_BY_ID[place].name}</strong>
      <span className="flex max-w-full items-center gap-1.5 text-xs text-muted">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/60" style={{ background: who ? softOf(who.color) : '#cbd5e1' }} />
        <span className="truncate">{who?.name}</span>
      </span>
      <span className="mt-1 grid h-9 min-w-9 place-items-center rounded-full border-[3px] bg-white px-1 text-base font-bold text-slate-950"
        style={{ borderColor: who ? softOf(who.color) : '#cbd5e1' }} aria-label={`${troops} armate`}>
        {troops}
      </span>
    </div>
  );
}

export function BattleCard({ view, snap, state, store, sel, setSel, canAttack }: Props) {
  const plan = view.busy ? null : plannedAttack({ canAttack, state, snap, sel });
  const { scene, stage } = view;
  const pending = !plan && snap.pending && snap.pending.battle === scene?.no ? snap.pending : null;
  const secondsLeft = useCountdown(pending?.deadline, store.clockOffset);
  const [attackChoice, setAttackChoice] = useState(3);
  const [defenseChoice, setDefenseChoice] = useState<{ battle: number; dice: number } | null>(null);
  const me = snap.myPlayerId;
  // la difesa si può lanciare fin dalla dichiarazione: i dadi partono appena finiscono quelli d'attacco
  const iDefend = !!pending && pending.defender === me && !scene?.result;
  const buzzed = useRef(0);
  useEffect(() => {
    if (iDefend && buzzed.current !== pending!.battle) {
      buzzed.current = pending!.battle;
      navigator.vibrate?.([80, 60, 80]);
    }
  }, [iDefend, pending?.battle]);

  const from = plan?.from ?? scene?.from;
  const to = plan?.to ?? scene?.to;
  if (!from || !to) return null;

  const player = (id: string | null | undefined) => snap.players.find((p) => p.id === id);
  const attacker = player(plan ? me : scene!.attacker);
  const defender = player(plan ? state.territories[to].owner : scene!.defender);
  // il riepilogo dell'ultimo tiro resta visibile mentre si decide se insistere
  const r = scene && scene.from === from && scene.to === to ? scene.result : null;
  // mentre si decide se insistere (plan), i dadi dell'ultimo tiro restano in vista
  const applied = !!r && (!!plan || stage === 'done');
  const attackRolled = plan ? !!r : stage !== 'focus';
  const defenseRolled = !!r && (applied || stage === 'defenseRoll');
  const pairs = r ? Math.min(r.attackerDice.length, r.defenderDice.length) : 0;
  const outcome = (i: number, side: 'atk' | 'def') =>
    !applied || !r || i >= pairs ? undefined : (r.attackerDice[i] > r.defenderDice[i]) === (side === 'atk') ? 'win' as const : 'lose' as const;

  const maxAttack = plan ? maxAttackDice(state.territories[from].troops) : 0;
  const attackDice = Math.min(attackChoice, maxAttack);
  const maxDefense = pending ? defenderDice(state.territories[pending.to].troops) : 0;
  const dice = defenseChoice && defenseChoice.battle === scene?.no ? Math.min(defenseChoice.dice, maxDefense) : maxDefense;

  const choices = (max: number, value: number, label: string, choose: (k: number) => void) => (
    <div className="flex items-center justify-center gap-1.5" role="radiogroup" aria-label={label}>
      <span className="mr-1 text-xs font-semibold text-muted">Dadi</span>
      {[1, 2, 3].map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} aria-label={`${k} ${label.toLowerCase()}`} disabled={k > max}
          onClick={() => choose(k)}
          className={`h-10 w-10 rounded-xl text-lg font-bold transition active:scale-90 disabled:opacity-25 ${value === k ? 'bg-white text-slate-950' : 'bg-white/10'}`}>
          {k}
        </button>
      ))}
    </div>
  );

  const status = plan ? null
    : stage === 'focus' ? 'Attacco in corso'
    : stage === 'attackRoll' ? 'L’attacco tira…'
    : stage === 'defenseRoll' ? 'La difesa tira…'
    : stage === 'done' ? null
    : <>In attesa della difesa{!defender?.is_bot && <strong className={`ml-2 text-lg ${secondsLeft <= 5 ? 'anim-blink text-alarm' : 'text-brass'}`}>{secondsLeft}s</strong>}</>;

  return (
    <section aria-label="Combattimento" data-testid="battle-bar" data-role={iDefend ? 'defender' : plan ? 'planner' : 'watcher'}
      data-stage={plan ? 'plan' : stage}
      className={`dice-arena glass anim-rise pointer-events-auto flex w-full flex-col gap-2 p-3 sm:w-[22rem] lg:w-80 ${iDefend ? '!border-alarm' : ''}`}>
      <div className="flex items-center gap-2">
        <h2 className={`m-0 flex-1 text-base font-bold ${iDefend ? 'text-alarm' : ''}`}>{iDefend ? 'Sei sotto attacco!' : 'Battaglia'}</h2>
        {(plan || stage === 'done') && (
          <IconButton name="close" label="Chiudi" className="-my-2 -mr-2" onClick={() => (plan ? setSel({ selected: sel.selected, target: null }) : view.dismiss())} />
        )}
      </div>
      <div className="flex items-start gap-2">
        <Fighter who={attacker} place={from} troops={state.territories[from].troops} />
        <span className="pt-1 text-xs font-bold text-muted">VS</span>
        <Fighter who={defender} place={to} troops={state.territories[to].troops} right />
      </div>

      {/* lo spazio dei dadi c'è da subito, così i pulsanti sotto non si spostano */}
      {(!plan || r) && (
        <div className="flex justify-between border-y border-white/10">
          {(['atk', 'def'] as const).map((side) => {
            const values = side === 'atk' ? (attackRolled ? scene!.attackerDice : []) : defenseRolled && r ? r.defenderDice : [];
            return (
              <div key={side} data-testid={side === 'atk' ? 'dock-attack-dice' : 'dock-defense-dice'}
                className={`flex min-h-[calc(var(--cube)+2.25rem)] items-end gap-1.5 pb-1 pt-5 ${side === 'def' ? 'justify-end' : ''}`}>
                {values.map((v, i) => (
                  <DiceCube key={`${scene!.no}-${i}`} value={v} kind={side} index={i} result={outcome(i, side)}
                    rolling={!plan && stage === (side === 'atk' ? 'attackRoll' : 'defenseRoll')} />
                ))}
              </div>
            );
          })}
        </div>
      )}

      {status && <p className="m-0 text-center text-sm font-semibold" role="status">{status}</p>}
      {r && applied && (
        <p className="m-0 text-center text-sm font-bold" role="status" data-testid="losses">
          {r.conquered && <span className="text-brass">Conquistato! </span>}
          {plan && <span className="font-normal text-muted">Ultimo tiro: </span>}
          attacco <span className="text-alarm">-{r.attackerLosses}</span> · difesa <span className="text-alarm">-{r.defenderLosses}</span>
        </p>
      )}

      {plan && (
        <>
          {choices(maxAttack, attackDice, 'Dadi d’attacco', setAttackChoice)}
          <Button tone="danger" icon="sword" disabled={store.busy || maxAttack < 1}
            onClick={() => void store.act(() => api.attackRoll(snap.game.id, from, to, attackDice))}>
            Lancia dadi d’attacco
          </Button>
          <p className="m-0 text-center text-xs text-muted">
            La difesa tira {defenderDice(state.territories[to].troops)}. Insistendo conquisti nel{' '}
            {Math.round(conquestProbability(state.territories[from].troops, state.territories[to].troops, 3, 3) * 100)}% dei casi.
          </p>
        </>
      )}
      {iDefend && (
        <div className="flex flex-col gap-2" data-testid="defense-controls">
          <div className="h-1.5 overflow-hidden rounded bg-white/10" aria-hidden="true">
            <div className={`h-full transition-[width] duration-300 ${secondsLeft <= 5 ? 'bg-alarm' : 'bg-brass'}`} style={{ width: `${Math.min(100, (secondsLeft / 20) * 100)}%` }} />
          </div>
          {choices(maxDefense, dice, 'Dadi di difesa', (k) => setDefenseChoice({ battle: scene!.no, dice: k }))}
          <Button tone="danger" icon="shield" disabled={store.busy || secondsLeft === 0}
            onClick={() => void store.act(() => api.defendRoll(snap.game.id, dice))}>
            Lancia dadi di difesa
          </Button>
        </div>
      )}
    </section>
  );
}
