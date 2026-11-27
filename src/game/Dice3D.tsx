import { useLayoutEffect, useRef } from 'react';
import { PIPS, type DieKind } from './Overlays.tsx';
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
