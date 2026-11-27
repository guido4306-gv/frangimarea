import { useEffect, useRef, useState } from 'react';
import { TERRITORY_BY_ID, defenderDice } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { BattleData, PlayerRow, Snapshot } from '../lib/snapshot.ts';
import type { GameStore } from '../lib/useGame.ts';
import { sfx } from '../lib/sound.ts';
import { toast } from '../ui/toast.tsx';
import { Button } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import { RollingDie } from './Overlays.tsx';

/** Durata del rotolamento dei dadi */
export const ROLL_MS = 1300;
const RESULT_MS = 4000;

export interface Resolved extends BattleData {
  key: number;
}

export interface BattleView {
  /** Dadi d'attacco usciti, si aspetta la difesa */
  pending: Snapshot['pending'];
  attackRolling: boolean;
  /** Esito appena arrivato (mostrato per qualche secondo) */
  resolved: Resolved | null;
  /** true mentre rotolano i dadi di difesa: l'esito non va ancora svelato altrove */
  revealing: boolean;
  dismiss: () => void;
}

export function useBattle(snap: Snapshot): BattleView {
  const pending = snap.pending;
  const seen = useRef<number | null>(null);
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [revealedKey, setRevealedKey] = useState<number | null>(null);
  const [rolledNo, setRolledNo] = useState<number | null>(null);

  // nuovo esito nel registro (mai quelli già presenti al primo caricamento)
  const lastId = snap.log.at(-1)?.id ?? 0;
  const fresh = seen.current === null ? null : [...snap.log].reverse().find((l) => l.kind === 'attack' && l.id > seen.current!);
  if (seen.current === null) seen.current = lastId;
  else if (fresh) {
    // aggiornamento durante il render: nessun fotogramma con l'esito già visibile
    seen.current = lastId;
    setResolved({ ...(fresh.data as unknown as BattleData), key: fresh.id });
  } else seen.current = Math.max(seen.current, lastId);

  useEffect(() => {
    if (!pending) return;
    sfx.dice();
    const id = window.setTimeout(() => setRolledNo(pending.battle), ROLL_MS);
    return () => window.clearTimeout(id);
  }, [pending?.battle]);

  useEffect(() => {
    if (!resolved) return;
    sfx.dice();
    const reveal = window.setTimeout(() => {
      setRevealedKey(resolved.key);
      sfx.hit();
      if (resolved.conquered) {
        sfx.conquest();
        if (resolved.defender === snap.myPlayerId) toast(`Hai perso ${TERRITORY_BY_ID[resolved.to].name}.`, 'danger');
      }
    }, ROLL_MS);
    const clear = window.setTimeout(() => setResolved(null), ROLL_MS + RESULT_MS);
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(clear);
    };
  }, [resolved?.key]);

  return {
    pending,
    attackRolling: !!pending && rolledNo !== pending.battle,
    resolved: pending ? null : resolved,
    revealing: !pending && !!resolved && revealedKey !== resolved.key,
    dismiss: () => setResolved(null),
  };
}

/** Lo stato com'era prima dell'esito, da mostrare finché i dadi rotolano */
export function beforeResult(state: GameState, r: Resolved): GameState {
  const territories = { ...state.territories };
  territories[r.from] = { ...territories[r.from], troops: territories[r.from].troops + r.attackerLosses };
  territories[r.to] = r.conquered
    ? { owner: r.defender, troops: r.defenderLosses }
    : { ...territories[r.to], troops: territories[r.to].troops + r.defenderLosses };
  return { ...state, territories };
}

export function useCountdown(deadline: string | null | undefined, clockOffset: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - (now + clockOffset)) / 1000)) : 0;
}

/**
 * Difesa automatica: dopo 1 s per un bot, a tempo scaduto per un umano. La chiede un dispositivo
 * (prima chi è coinvolto, poi l'host, poi gli altri); il server controlla comunque l'orario.
 */
export function useDefenseDriver(snap: Snapshot, store: GameStore) {
  const { pending, game, players, myPlayerId, hostPlayerId } = snap;
  const me = players.find((p) => p.id === myPlayerId)!;
  const attacker = players.find((p) => p.seat === game.current_seat);
  const defender = players.find((p) => p.id === pending?.defender);
  const involved = myPlayerId === pending?.defender || myPlayerId === attacker?.id;
  const stagger = involved ? 0 : myPlayerId === hostPlayerId ? 800 : 1800 + me.seat * 900;
  useEffect(() => {
    if (!pending) return;
    const toDeadline = Date.parse(pending.deadline) - (Date.now() + store.clockOffset);
    // contro un bot si aspetta anche che finisca l'animazione dei dadi d'attacco
    const wait = Math.max(toDeadline + 250, defender?.is_bot ? ROLL_MS + 150 : 0) + stagger;
    let retry = 0;
    const claim = () => void api.claimDefense(game.id).catch(() => {}).finally(() => void store.refresh());
    const id = window.setTimeout(() => {
      claim();
      retry = window.setInterval(claim, 2000);
    }, wait);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(retry);
    };
  }, [pending?.battle]);
}

interface BarProps {
  view: BattleView;
  snap: Snapshot;
  state: GameState;
  store: GameStore;
}

function Fighter({ who, place, right }: { who: PlayerRow | undefined; place: string; right?: boolean }) {
  return (
    <div className={`min-w-0 flex-1 leading-tight ${right ? 'text-right' : ''}`}>
      <strong className="font-display block truncate text-lg font-bold sm:text-xl">{TERRITORY_BY_ID[place].name}</strong>
      <span className={`flex items-center gap-1.5 text-xs text-muted ${right ? 'justify-end' : ''}`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/50" style={{ background: who?.color }} />
        <span className="truncate">{who?.name}</span>
      </span>
    </div>
  );
}

/**
 * La battaglia in una barra compatta in basso, uguale per tutti: la mappa resta visibile.
 * Il difensore ha qui i suoi comandi. A esito mostrato diventa un riepilogo sopra i comandi di turno.
 */
export function BattleBar({ view, snap, state, store }: BarProps) {
  const { pending, resolved, attackRolling, revealing } = view;
  const secondsLeft = useCountdown(pending?.deadline, store.clockOffset);
  const [choice, setChoice] = useState<{ battle: number; dice: number } | null>(null);
  const me = snap.myPlayerId;
  const battle = pending ?? resolved;
  const iDefend = !!pending && pending.defender === me;
  useEffect(() => {
    if (iDefend) navigator.vibrate?.([80, 60, 80]);
  }, [iDefend, pending?.battle]);
  if (!battle) return null;

  const attackerId = resolved && !pending ? resolved.attacker : snap.players.find((x) => x.seat === snap.game.current_seat)?.id;
  const attacker = snap.players.find((p) => p.id === attackerId);
  const defender = snap.players.find((p) => p.id === battle.defender);
  const max = pending ? defenderDice(state.territories[pending.to].troops) : 0;
  const dice = choice && choice.battle === pending?.battle ? Math.min(choice.dice, max) : max;

  const shown = !pending && !!resolved && !revealing;
  const pairs = resolved ? Math.min(battle.attackerDice.length, resolved.defenderDice.length) : 0;
  const result = (i: number, side: 'atk' | 'def') => {
    if (!shown || i >= pairs) return undefined;
    const atkWins = resolved!.attackerDice[i] > resolved!.defenderDice[i];
    return (side === 'atk') === atkWins ? ('win' as const) : ('lose' as const);
  };
  const size = shown ? '2rem' : '2.5rem';

  return (
    <section aria-label="Combattimento" data-testid="battle-bar" data-role={iDefend ? 'defender' : 'watcher'}
      className={`satin flex flex-col gap-2 border-t-2 px-3 py-2 ${iDefend ? 'anim-turn border-alarm' : 'border-brass'}`}
      style={{ '--glow': 'rgb(255 77 97 / 0.7)' } as React.CSSProperties}>
      {iDefend && <h2 className="m-0 text-lg font-bold leading-tight text-alarm sm:text-2xl">Sei sotto attacco! Tira i dadi di difesa</h2>}
      <div className="flex items-center gap-2">
        <Fighter who={attacker} place={battle.from} />
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-alarm text-white shadow-[0_0_14px_rgb(255_77_97/0.8)]" aria-label="attacca">
          <Icon name="move" size={20} />
        </span>
        <Fighter who={defender} place={battle.to} right />
      </div>

      <div className="flex min-h-12 items-center justify-between gap-2">
        <div className="flex gap-1.5" data-testid="attack-dice">
          {battle.attackerDice.map((v, i) => (
            <RollingDie key={`${battle.from}-${i}`} value={v} kind="atk" size={size} rolling={attackRolling} result={result(i, 'atk')} />
          ))}
        </div>
        <p className="font-display m-0 min-w-0 flex-1 text-center text-base font-bold leading-tight sm:text-xl" role="status">
          {shown ? (
            <>
              {resolved.conquered && <span className="block text-brass">Conquistato!</span>}
              <span className="block text-sm text-muted sm:text-base">Perdite</span>
              attacco <span className="text-alarm">{resolved.attackerLosses}</span>, difesa <span className="text-alarm">{resolved.defenderLosses}</span>
            </>
          ) : revealing ? 'La difesa tira…'
            : attackRolling ? 'L’attacco tira…'
            : <>In attesa della difesa{defender?.is_bot ? '' : <span className={`block text-2xl ${secondsLeft <= 5 ? 'anim-blink text-alarm' : 'text-brass'}`}>{secondsLeft}s</span>}</>}
        </p>
        <div className="flex justify-end gap-1.5" data-testid="defense-dice">
          {!pending && resolved
            ? resolved.defenderDice.map((v, i) => <RollingDie key={`d${i}`} value={v} kind="def" size={size} rolling={revealing} result={result(i, 'def')} />)
            : Array.from({ length: iDefend ? dice : max }, (_, i) => (
              <span key={i} className="grid h-10 w-10 place-items-center rounded-[22%] border-2 border-dashed border-[#6aa8ff]/70 font-bold text-[#6aa8ff]">?</span>
            ))}
        </div>
      </div>

      {iDefend && (
        <div className="flex flex-col gap-1.5" data-testid="defense-controls">
          <div className="h-1.5 overflow-hidden rounded bg-black/40" aria-hidden="true">
            <div className={`h-full transition-[width] duration-300 ${secondsLeft <= 5 ? 'bg-alarm' : 'bg-brass'}`} style={{ width: `${Math.min(100, (secondsLeft / 20) * 100)}%` }} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5" role="radiogroup" aria-label="Dadi di difesa">
              {[1, 2, 3].map((k) => (
                <button key={k} type="button" role="radio" aria-checked={dice === k} aria-label={`${k} dadi di difesa`} disabled={k > max}
                  onClick={() => setChoice({ battle: pending.battle, dice: k })}
                  className={`font-display h-11 w-11 rounded-xl text-2xl font-bold transition active:scale-90 disabled:opacity-25 ${dice === k ? 'bg-brass text-[#231600] shadow-[0_0_12px_rgb(255_194_71/0.7)]' : 'bg-raise'}`}>
                  {k}
                </button>
              ))}
            </div>
            <Button tone="danger" icon="shield" className="min-w-44 flex-1 text-base" disabled={attackRolling || store.busy || secondsLeft === 0}
              onClick={() => void store.act(() => api.defendRoll(snap.game.id, dice))}>
              Lancia dadi di difesa
            </Button>
          </div>
          <p className="m-0 hidden text-center text-xs text-muted sm:block">Allo scadere si difende in automatico con {max} {max === 1 ? 'dado' : 'dadi'}.</p>
        </div>
      )}
      {shown && (
        <div className="flex items-center gap-2">
          <p className="m-0 flex-1 text-xs text-muted">
            {Array.from({ length: pairs }, (_, i) => `${resolved.attackerDice[i]} contro ${resolved.defenderDice[i]}`).join(', ')}. Il pareggio va alla difesa.
          </p>
          <Button tone="ghost" className="!min-h-8 !px-2 !py-0 text-sm" onClick={view.dismiss}>Chiudi</Button>
        </div>
      )}
    </section>
  );
}
