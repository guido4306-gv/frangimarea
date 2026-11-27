import { useLayoutEffect, useRef } from 'react';
import { TERRITORY_BY_ID } from '../engine/index.ts';
import type { PlayerRow } from '../lib/snapshot.ts';
import { PIPS, type DieKind } from './Overlays.tsx';
import type { BattleView } from './battle.tsx';
import { TIMING } from './timing.ts';

/** Faccia del cubo che porta ogni valore, e rotazione che la gira verso chi guarda */
const FACES: { value: number; place: string }[] = [
  { value: 1, place: 'rotateY(0deg)' },
  { value: 6, place: 'rotateY(180deg)' },
  { value: 2, place: 'rotateY(90deg)' },
  { value: 5, place: 'rotateY(-90deg)' },
  { value: 3, place: 'rotateX(90deg)' },
  { value: 4, place: 'rotateX(-90deg)' },
];
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
const turn = (x: number, y: number, z: number) => `rotateZ(${z}deg) rotateX(${x}deg) rotateY(${y}deg)`;

/** Un vero cubo 3D: lancio su tre assi che decelera e atterra sul numero uscito, con un rimbalzo */
export function DiceCube({ value, kind, rolling, index, result }:
  { value: number; kind: DieKind; rolling: boolean; index: number; result?: 'win' | 'lose' }) {
  const cube = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLDivElement>(null);
  const [x, y] = SHOW[value];

  useLayoutEffect(() => {
    if (!rolling || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dir = index % 2 ? 1 : -1;
    const spin = cube.current!.animate(
      [{ transform: turn(x - 1080 - index * 90, y - 720 * dir, 360 * dir) }, { transform: turn(x, y, 0) }],
      { duration: TIMING.roll - index * 60, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
    );
    const bounce = drop.current!.animate(
      [
        { transform: 'translateY(-22px) scale(0.92)', offset: 0 },
        { transform: 'translateY(4px) scale(1)', offset: 0.42 },
        { transform: 'translateY(-18px)', offset: 0.58 },
        { transform: 'translateY(2px)', offset: 0.74 },
        { transform: 'translateY(-5px)', offset: 0.86 },
        { transform: 'translateY(0)', offset: 1 },
      ],
      { duration: TIMING.roll - index * 60, easing: 'ease-out' },
    );
    return () => {
      spin.cancel();
      bounce.cancel();
    };
  }, [rolling]);

  return (
    <div className={`dice-slot ${result ? `dice-${result}` : ''}`} role="img" data-rolling={rolling || undefined}
      aria-label={rolling ? 'Dado in lancio' : `Dado ${value}${result === 'win' ? ', vincente' : result === 'lose' ? ', perso' : ''}`}>
      <div ref={drop} className="dice-scene">
        <div ref={cube} className={`cube cube-${kind}`} style={{ transform: turn(x, y, 0) }}>
          <span className="cube-core" /><span className="cube-core cube-core-x" /><span className="cube-core cube-core-y" />
          {FACES.map((f) => (
            <span key={f.value} className="cube-face" style={{ transform: `${f.place} translateZ(calc(var(--cube) / 2))` }}>
              {PIPS[f.value].map(([c, r]) => <i key={`${c}${r}`} style={{ gridColumn: c, gridRow: r }} />)}
            </span>
          ))}
        </div>
      </div>
      <span className="dice-shadow" />
    </div>
  );
}

function Side({ title, who, place, children }: { title: string; who: PlayerRow | undefined; place: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <div className="w-full text-center leading-tight">
        <strong className="font-display block text-xl font-bold">{title}</strong>
        <span className="block truncate text-xs text-muted">{who?.name}, {TERRITORY_BY_ID[place].name}</span>
      </div>
      <div className="flex min-h-[calc(var(--cube)+2.5rem)] flex-wrap items-end justify-center gap-x-3 gap-y-1 pt-6 sm:gap-x-5">{children}</div>
    </div>
  );
}

/** Arena dei dadi al centro: si apre solo mentre i dadi rotolano e durante il confronto */
export function DiceArena({ view, players }: { view: BattleView; players: PlayerRow[] }) {
  const { scene, stage } = view;
  const open = !!scene && (stage === 'attackRoll' || stage === 'attackShow' || stage === 'defenseRoll' || stage === 'verdict');
  if (!open) return null;
  const r = scene.result;
  const defense = stage === 'defenseRoll' || stage === 'verdict' ? (r?.defenderDice ?? []) : [];
  const pairs = Math.min(scene.attackerDice.length, defense.length);
  const judge = (i: number, side: DieKind) => {
    if (stage !== 'verdict' || i >= pairs) return undefined;
    const atkWins = scene.attackerDice[i] > defense[i];
    return (side === 'atk') === atkWins ? ('win' as const) : ('lose' as const);
  };
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-2">
      <div className="anim-rise dice-arena satin flex w-full max-w-xl items-stretch gap-2 rounded-3xl border border-line p-3 sm:p-4" data-testid="dice-arena">
        <Side title="Attacco" who={players.find((p) => p.id === scene.attacker)} place={scene.from}>
          {scene.attackerDice.map((v, i) => (
            <DiceCube key={`${scene.no}-a${i}`} index={i} value={v} kind="atk" rolling={stage === 'attackRoll'} result={judge(i, 'atk')} />
          ))}
        </Side>
        <div className="flex flex-col items-center justify-center gap-1">
          <span className="w-0.5 flex-1 rounded bg-line" />
          <strong className="font-display grid h-9 w-9 place-items-center rounded-full bg-brass text-lg font-bold text-[#231600]">VS</strong>
          <span className="w-0.5 flex-1 rounded bg-line" />
        </div>
        <Side title="Difesa" who={players.find((p) => p.id === scene.defender)} place={scene.to}>
          {defense.length ? (
            defense.map((v, i) => (
              <DiceCube key={`${scene.no}-d${i}`} index={i} value={v} kind="def" rolling={stage === 'defenseRoll'} result={judge(i, 'def')} />
            ))
          ) : (
            <span className="grid h-[var(--cube)] w-[var(--cube)] place-items-center rounded-xl border-2 border-dashed border-[#6aa8ff]/70 text-2xl font-bold text-[#6aa8ff]">?</span>
          )}
        </Side>
      </div>
    </div>
  );
}
