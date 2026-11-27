import { useEffect, useState } from 'react';

/** Posizioni dei puntini sulla griglia 3x3 (colonna, riga) */
const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

export type DieKind = 'atk' | 'def';

/** Dado rosso per l'attacco, blu con puntini oro per la difesa */
export function Die({ value, kind, size = '2.5rem', result, animate = true, label }:
  { value: number; kind: DieKind; size?: string; result?: 'win' | 'lose'; animate?: boolean; label?: string }) {
  return (
    <span className={`inline-block ${result ? `die-${result}` : ''}`}>
      <span className={`die die-${kind} ${animate ? 'anim-die' : ''}`} style={{ '--die': size } as React.CSSProperties} role="img"
        aria-label={label ?? `Dado ${value}${result === 'lose' ? ', perso' : result === 'win' ? ', vincente' : ''}`}>
        {PIPS[value].map(([c, r]) => <i key={`${c}${r}`} style={{ gridColumn: c, gridRow: r }} />)}
      </span>
    </span>
  );
}

/** Dado che rotola cambiando faccia, poi rimbalza sul valore uscito dal server */
export function RollingDie({ value, kind, rolling, result, size }:
  { value: number; kind: DieKind; rolling: boolean; result?: 'win' | 'lose'; size?: string }) {
  const [face, setFace] = useState(() => 1 + Math.floor(Math.random() * 6));
  useEffect(() => {
    if (!rolling || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    return () => window.clearInterval(id);
  }, [rolling]);
  return rolling ? (
    <span className="anim-tumble inline-block" data-rolling="true">
      <Die value={face} kind={kind} size={size} animate={false} label="Dado in lancio" />
    </span>
  ) : (
    <Die value={value} kind={kind} size={size} result={result} />
  );
}

/** Numero che "salta" quando cambia (mai al primo disegno) */
export function PopNumber({ value, className = '' }: { value: number; className?: string }) {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) setChanged(true);
  return <span key={value} className={`${changed ? 'anim-pop' : ''} ${className}`}>{value}</span>;
}
