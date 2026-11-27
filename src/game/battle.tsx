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
import { Die, RollingDie } from './Overlays.tsx';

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

interface StageProps {
  view: BattleView;
  snap: Snapshot;
  state: GameState;
  store: GameStore;
}

function Row({ who, place, children }: { who: PlayerRow | undefined; place: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 leading-tight">
        <strong className="flex items-center gap-1.5">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: who?.color }} />
          <span className="truncate">{who?.name}</span>
        </strong>
        <span className="block truncate text-xs text-muted">{TERRITORY_BY_ID[place].name}</span>
      </div>
      <div className="flex min-h-9 items-center gap-1.5">{children}</div>
    </div>
  );
}

/**
 * La battaglia in corso. Per il difensore è un pannello in primo piano con il suo tiro;
 * per gli altri un riquadro sulla mappa che non blocca i comandi.
 */
export function BattleStage({ view, snap, state, store }: StageProps) {
  const { pending, resolved, attackRolling, revealing } = view;
  const secondsLeft = useCountdown(pending?.deadline, store.clockOffset);
  const [choice, setChoice] = useState<{ battle: number; dice: number } | null>(null);
  const me = snap.myPlayerId;
  const battle = pending ?? resolved;
  if (!battle) return null;

  const attacker = snap.players.find((p) => p.id === (pending ? snap.players.find((x) => x.seat === snap.game.current_seat)?.id : resolved!.attacker));
  const defender = snap.players.find((p) => p.id === battle.defender);
  const iDefend = battle.defender === me;
  const max = pending ? defenderDice(state.territories[pending.to].troops) : 0;
  const dice = choice && choice.battle === pending?.battle ? Math.min(choice.dice, max) : max;

  const attackDice = battle.attackerDice;
  const pairs = resolved ? Math.min(attackDice.length, resolved.defenderDice.length) : 0;
  const attackerWins = (i: number) => resolved!.attackerDice[i] > resolved!.defenderDice[i];
  const shownResult = resolved && !revealing;

  const body = (
    <div className="flex flex-col gap-2">
      <Row who={attacker} place={battle.from}>
        {attackDice.map((v, i) => (
          <RollingDie key={`${battle.from}-${i}`} value={v} color={attacker?.color ?? '#999'} rolling={attackRolling}
            lost={!!shownResult && i < pairs && !attackerWins(i)} />
        ))}
      </Row>
      <Row who={defender} place={battle.to}>
        {resolved ? (
          resolved.defenderDice.map((v, i) => (
            <RollingDie key={`d${i}`} value={v} color={defender?.color ?? '#999'} rolling={revealing}
              lost={!!shownResult && i < pairs && attackerWins(i)} />
          ))
        ) : (
          Array.from({ length: iDefend ? dice : max }, (_, i) => (
            <span key={i} className="grid h-8 w-8 place-items-center rounded-md border-2 border-dashed border-muted/50 font-bold text-muted sm:h-9 sm:w-9">?</span>
          ))
        )}
      </Row>
      <p className="font-display m-0 min-h-7 text-xl font-bold" role="status">
        {shownResult ? (
          resolved.conquered ? `${TERRITORY_BY_ID[resolved.to].name} conquistato` : `Perdite: attacco ${resolved.attackerLosses}, difesa ${resolved.defenderLosses}`
        ) : revealing ? 'La difesa tira…'
          : attackRolling ? 'L’attacco tira…'
          : <span className="flex items-center gap-2"><Icon name="clock" size={18} />In attesa della difesa{defender?.is_bot ? '' : `: ${secondsLeft}s`}</span>}
      </p>
      {shownResult && (
        <p className="m-0 text-xs text-muted">
          Dadi appaiati dal più alto: {Array.from({ length: pairs }, (_, i) => `${resolved.attackerDice[i]} contro ${resolved.defenderDice[i]}`).join(', ')}. Il pareggio va alla difesa.
        </p>
      )}
    </div>
  );

  if (!iDefend) {
    return (
      <div className="anim-rise pointer-events-none absolute left-2 top-2 z-10 w-[min(21rem,calc(100%-4.5rem))] rounded-xl bg-card/95 p-3 shadow-xl" data-testid="battle-card">
        {body}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[45] flex items-end justify-center bg-ink/45 sm:items-center sm:p-4">
      <div role="alertdialog" aria-modal="true" aria-label="Difesa" data-testid="defense-panel"
        className="anim-rise safe-bottom flex w-full flex-col gap-3 rounded-t-2xl bg-card p-4 shadow-2xl sm:max-w-md sm:rounded-2xl">
        <h2 className="m-0 flex items-center gap-2 text-3xl font-bold">
          <Icon name="shield" size={26} />
          {pending ? `${TERRITORY_BY_ID[pending.to].name} è sotto attacco` : 'Esito della difesa'}
        </h2>
        {body}
        {pending ? (
          <>
            <div className="h-2 overflow-hidden rounded bg-line" aria-hidden="true">
              <div className={`h-full transition-[width] duration-300 ${secondsLeft <= 5 ? 'bg-alarm' : 'bg-ink'}`} style={{ width: `${Math.min(100, (secondsLeft / 20) * 100)}%` }} />
            </div>
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Dadi di difesa">
              <span className="text-sm font-semibold">Quanti dadi?</span>
              {[1, 2, 3].map((k) => (
                <button key={k} type="button" role="radio" aria-checked={dice === k} aria-label={`${k} dadi di difesa`} disabled={k > max}
                  onClick={() => setChoice({ battle: pending.battle, dice: k })}
                  className={`flex min-h-12 flex-1 items-center justify-center gap-0.5 rounded-lg disabled:opacity-30 ${dice === k ? 'bg-ink' : 'bg-paper'}`}>
                  {Array.from({ length: k }, (_, i) => <Die key={i} value={6 - i} color={dice === k ? '#ffffff' : defender?.color ?? '#999'} size="h-5 w-5" />)}
                </button>
              ))}
            </div>
            <Button tone="danger" icon="shield" className="min-h-13 text-lg" disabled={attackRolling || store.busy || secondsLeft === 0}
              onClick={() => void store.act(() => api.defendRoll(snap.game.id, dice))}>
              Lancia dadi di difesa
            </Button>
            <p className="m-0 text-center text-xs text-muted">Se il tempo scade si difende in automatico con {max} {max === 1 ? 'dado' : 'dadi'}.</p>
          </>
        ) : (
          <Button disabled={revealing} onClick={view.dismiss}>Chiudi</Button>
        )}
      </div>
    </div>
  );
}
