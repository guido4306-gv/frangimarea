import { useEffect, useRef, useState } from 'react';
import { TERRITORY_BY_ID, defenderDice } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { BattleData, PlayerRow, Snapshot } from '../lib/snapshot.ts';
import type { GameStore } from '../lib/useGame.ts';
import { sfx } from '../lib/sound.ts';
import { Button } from '../ui/bits.tsx';
import { Icon } from '../ui/icons.tsx';
import { Die } from './Overlays.tsx';
import { TIMING } from './timing.ts';

// Regia della battaglia: ogni scontro è una scena con stadi in fila, mai sovrapposti.
export type Stage = 'focus' | 'attackRoll' | 'attackShow' | 'await' | 'defenseRoll' | 'verdict' | 'apply' | 'done';

export interface Scene {
  no: number;
  from: string;
  to: string;
  attacker: string;
  defender: string;
  attackerDice: number[];
  result: BattleData | null;
}

interface Timeline {
  seen: number;
  scene: Scene | null;
  stage: Stage;
  queue: Scene[];
}

export interface BattleView {
  scene: Scene | null;
  stage: Stage;
  /** la scena è in corso: comandi e bot aspettano */
  busy: boolean;
  /** l'esito non va ancora mostrato su mappa, schede e registro */
  frozen: boolean;
  dismiss: () => void;
}

const sceneOf = (d: BattleData & { battle: number }, result: BattleData | null): Scene => ({
  no: d.battle, from: d.from, to: d.to, attacker: d.attacker, defender: d.defender, attackerDice: d.attackerDice, result,
});

/** Aggiorna la coda delle scene con quanto arriva dal server (funzione pura) */
function ingest(t: Timeline, snap: Snapshot): Timeline {
  const lastId = snap.log.at(-1)?.id ?? 0;
  let { scene, stage, queue } = t;
  for (const l of snap.log) {
    if (l.id <= t.seen || l.kind !== 'attack') continue;
    const d = l.data as unknown as BattleData & { battle: number };
    if (scene?.no === d.battle) scene = { ...scene, result: d };
    else if (queue.some((q) => q.no === d.battle)) queue = queue.map((q) => (q.no === d.battle ? { ...q, result: d } : q));
    else queue = [...queue, sceneOf(d, d)];
  }
  const p = snap.pending;
  if (p && scene?.no !== p.battle && !queue.some((q) => q.no === p.battle)) {
    const attacker = snap.players.find((x) => x.seat === snap.game.current_seat)!.id;
    queue = [...queue, sceneOf({ ...p, attacker } as unknown as BattleData & { battle: number }, null)];
  }
  // dopo una lunga assenza non si rivede tutta la guerra: solo l'ultima battaglia
  if (queue.length > 2) queue = queue.slice(-1);
  if (!scene && queue.length) {
    [scene, ...queue] = queue;
    stage = 'focus';
  }
  const seen = Math.max(t.seen, lastId);
  return seen === t.seen && scene === t.scene && queue === t.queue ? t : { seen, scene, stage, queue };
}

export function useBattle(snap: Snapshot): BattleView {
  // al primo caricamento le battaglie già concluse non si rivedono
  const [stored, setStored] = useState<Timeline>(() => ({ seen: snap.log.at(-1)?.id ?? 0, scene: null, stage: 'done', queue: [] }));
  // calcolato durante il render: nessun fotogramma con l'esito già visibile
  const t = ingest(stored, snap);
  if (t !== stored) setStored(t);
  const { scene, stage, queue } = t;

  useEffect(() => {
    if (!scene) return;
    const advance = (next: Stage) => setStored((s) => (s.scene?.no === scene.no ? { ...s, stage: next } : s));
    const finish = () =>
      setStored((s) => {
        const [next, ...rest] = s.queue;
        return s.scene?.no !== scene.no ? s : { ...s, scene: next ?? null, stage: next ? 'focus' : 'done', queue: rest };
      });
    const plan: Record<Stage, [() => void, number] | null> = {
      focus: [() => advance('attackRoll'), TIMING.focus],
      attackRoll: [() => advance('attackShow'), TIMING.roll],
      attackShow: [() => advance(scene.result ? 'defenseRoll' : 'await'), TIMING.attackShow],
      await: scene.result ? [() => advance('defenseRoll'), 0] : null,
      defenseRoll: [() => advance('verdict'), TIMING.roll],
      verdict: [() => advance('apply'), TIMING.verdict],
      apply: [() => advance('done'), TIMING.apply],
      done: [finish, queue.length ? 600 : TIMING.summary],
    };
    const step = plan[stage];
    if (!step) return;
    const id = window.setTimeout(step[0], step[1]);
    return () => window.clearTimeout(id);
  }, [scene?.no, stage, !!scene?.result, queue.length > 0]);

  useEffect(() => {
    if (!scene) return;
    if (stage === 'attackRoll' || stage === 'defenseRoll') sfx.dice();
    if (stage === 'apply') {
      sfx.hit();
      if (scene.result?.conquered) sfx.conquest();
    }
  }, [scene?.no, stage]);

  return {
    scene,
    stage,
    busy: !!scene && stage !== 'done',
    frozen: !!scene && (stage !== 'apply' && stage !== 'done'),
    dismiss: () => setStored((s) => (s.stage === 'done' ? { ...s, scene: null } : s)),
  };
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
 * Difesa automatica. Per un bot parte quando il tiro d'attacco è stato mostrato; per un umano a tempo
 * scaduto. La chiede prima chi è coinvolto, poi l'host, poi gli altri: il server controlla l'orario.
 */
export function useDefenseDriver(snap: Snapshot, store: GameStore, view: BattleView) {
  const { pending, game, players, myPlayerId, hostPlayerId } = snap;
  const me = players.find((p) => p.id === myPlayerId)!;
  const attacker = players.find((p) => p.seat === game.current_seat);
  const botDefends = !!players.find((p) => p.id === pending?.defender)?.is_bot;
  const shown = view.scene?.no === pending?.battle && view.stage === 'await';
  const involved = myPlayerId === pending?.defender || myPlayerId === attacker?.id;
  const stagger = involved ? 0 : myPlayerId === hostPlayerId ? 600 : 2500 + me.seat * 900;
  const ready = !!pending && (!botDefends || shown);
  useEffect(() => {
    if (!pending || !ready) return;
    const toDeadline = Date.parse(pending.deadline) - (Date.now() + store.clockOffset);
    const wait = Math.max(toDeadline + 250, botDefends ? 300 : 0) + stagger;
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
  }, [pending?.battle, ready]);
}

function Fighter({ who, place, right }: { who: PlayerRow | undefined; place: string; right?: boolean }) {
  return (
    <div className={`min-w-0 flex-1 leading-tight ${right ? 'text-right' : ''}`}>
      <strong className="font-display block truncate text-lg font-bold">{TERRITORY_BY_ID[place].name}</strong>
      <span className={`flex items-center gap-1.5 text-xs text-muted ${right ? 'justify-end' : ''}`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/50" style={{ background: who?.color }} />
        <span className="truncate">{who?.name}</span>
      </span>
    </div>
  );
}

/**
 * Dock di combattimento, in sovrimpressione sul bordo basso della mappa. Il difensore ha qui i
 * comandi; a scontro concluso resta un riepilogo compatto.
 */
export function BattleDock({ view, snap, state, store }: { view: BattleView; snap: Snapshot; state: GameState; store: GameStore }) {
  const { scene, stage } = view;
  const pending = snap.pending && snap.pending.battle === scene?.no ? snap.pending : null;
  const secondsLeft = useCountdown(pending?.deadline, store.clockOffset);
  const [choice, setChoice] = useState<{ battle: number; dice: number } | null>(null);
  const me = snap.myPlayerId;
  const iDefend = !!pending && pending.defender === me && (stage === 'attackShow' || stage === 'await');
  const buzzed = useRef(0);
  useEffect(() => {
    if (iDefend && buzzed.current !== pending!.battle) {
      buzzed.current = pending!.battle;
      navigator.vibrate?.([80, 60, 80]);
    }
  }, [iDefend, pending?.battle]);
  if (!scene) return null;

  const attacker = snap.players.find((p) => p.id === scene.attacker);
  const defender = snap.players.find((p) => p.id === scene.defender);
  const max = pending ? defenderDice(state.territories[pending.to].troops) : 0;
  const dice = choice && choice.battle === scene.no ? Math.min(choice.dice, max) : max;
  const attackShown = stage !== 'focus' && stage !== 'attackRoll';
  const resultShown = stage === 'verdict' || stage === 'apply' || stage === 'done';
  const applied = stage === 'apply' || stage === 'done';
  const r = scene.result;

  return (
    <section aria-label="Combattimento" data-testid="battle-bar" data-role={iDefend ? 'defender' : 'watcher'} data-stage={stage}
      className={`satin flex flex-col gap-1.5 border-t-2 px-3 py-2 ${iDefend ? 'anim-turn border-alarm' : 'border-brass'}`}
      style={{ '--glow': 'rgb(255 77 97 / 0.7)' } as React.CSSProperties}>
      {iDefend && <h2 className="m-0 text-lg font-bold leading-tight text-alarm">Sei sotto attacco! Tira i dadi di difesa</h2>}
      <div className="flex items-center gap-2">
        <Fighter who={attacker} place={scene.from} />
        <span className="shrink-0 text-brass" aria-label="attacca"><Icon name="move" size={22} /></span>
        <Fighter who={defender} place={scene.to} right />
      </div>

      <div className="flex min-h-8 items-center justify-between gap-2">
        <div className="flex gap-1" data-testid="dock-attack-dice">
          {attackShown && scene.attackerDice.map((v, i) => <Die key={i} value={v} kind="atk" size="1.7rem" animate={false} />)}
        </div>
        <p className="font-display m-0 min-w-0 flex-1 text-center text-base font-bold leading-tight" role="status">
          {applied && r ? (
            <>
              {r.conquered && <span className="text-brass">Conquistato! </span>}
              Perdite: attacco <span className="text-alarm">{r.attackerLosses}</span>, difesa <span className="text-alarm">{r.defenderLosses}</span>
            </>
          ) : stage === 'focus' ? 'Attacco in corso'
            : stage === 'attackRoll' ? 'L’attacco tira…'
            : stage === 'defenseRoll' ? 'La difesa tira…'
            : stage === 'verdict' ? 'Confronto dei dadi'
            : <>In attesa della difesa{defender?.is_bot ? '' : <span className={`ml-2 text-xl ${secondsLeft <= 5 ? 'anim-blink text-alarm' : 'text-brass'}`}>{secondsLeft}s</span>}</>}
        </p>
        <div className="flex justify-end gap-1" data-testid="dock-defense-dice">
          {resultShown && r && r.defenderDice.map((v, i) => <Die key={i} value={v} kind="def" size="1.7rem" animate={false} />)}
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
                  onClick={() => setChoice({ battle: scene.no, dice: k })}
                  className={`font-display h-11 w-11 rounded-xl text-2xl font-bold transition active:scale-90 disabled:opacity-25 ${dice === k ? 'bg-brass text-[#231600]' : 'bg-raise'}`}>
                  {k}
                </button>
              ))}
            </div>
            <Button tone="danger" icon="shield" className="min-w-44 flex-1" disabled={store.busy || secondsLeft === 0}
              onClick={() => void store.act(() => api.defendRoll(snap.game.id, dice))}>
              Lancia dadi di difesa
            </Button>
          </div>
          <p className="m-0 hidden text-center text-xs text-muted sm:block">Allo scadere si difende in automatico con {max} {max === 1 ? 'dado' : 'dadi'}.</p>
        </div>
      )}
      {stage === 'done' && r && (
        <div className="flex items-center gap-2">
          <p className="m-0 flex-1 text-xs text-muted">
            {Array.from({ length: Math.min(r.attackerDice.length, r.defenderDice.length) }, (_, i) => `${r.attackerDice[i]} contro ${r.defenderDice[i]}`).join(', ')}. Il pareggio va alla difesa.
          </p>
          <Button tone="ghost" className="!min-h-8 !px-2 !py-0 text-sm" onClick={view.dismiss}>Chiudi</Button>
        </div>
      )}
    </section>
  );
}
