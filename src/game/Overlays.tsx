import { useEffect, useState } from 'react';

const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
};

export function Die({ value, color, lost = false, size = 'h-8 w-8', animate = true, label }:
  { value: number; color: string; lost?: boolean; size?: string; animate?: boolean; label?: string }) {
  const dark = color === '#f2b705' || color === '#ffffff';
  return (
    <svg viewBox="0 0 24 24" className={`${animate ? 'anim-die' : ''} ${size}`} role="img" aria-label={label ?? `Dado ${value}${lost ? ', perso' : ''}`}>
      <rect x="1" y="1" width="22" height="22" rx="5" fill={color} opacity={lost ? 0.35 : 1} stroke="#16202a" strokeOpacity={0.3} />
      {PIPS[value].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={dark ? '#16202a' : '#ffffff'} />)}
      {lost && <path d="M4 20 20 4" stroke="#16202a" strokeWidth="2.5" />}
    </svg>
  );
}

/** Dado che rotola cambiando faccia, poi si ferma sul valore uscito dal server */
export function RollingDie({ value, color, rolling, lost = false }: { value: number; color: string; rolling: boolean; lost?: boolean }) {
  const [face, setFace] = useState(() => 1 + Math.floor(Math.random() * 6));
  useEffect(() => {
    if (!rolling || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    return () => window.clearInterval(id);
  }, [rolling]);
  return rolling ? (
    <span className="anim-tumble inline-block" data-rolling="true">
      <Die value={face} color={color} size="h-8 w-8 sm:h-9 sm:w-9" animate={false} label="Dado in lancio" />
    </span>
  ) : (
    <Die value={value} color={color} lost={lost} size="h-8 w-8 sm:h-9 sm:w-9" />
  );
}
