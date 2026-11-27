import { useEffect, useState } from 'react';
import { api } from '../lib/api.ts';
import type { BattleData, Snapshot } from '../lib/snapshot.ts';
import type { GameStore } from '../lib/useGame.ts';
import { sfx } from '../lib/sound.ts';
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
