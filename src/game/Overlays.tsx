import { TERRITORY_BY_ID } from '../engine/index.ts';
import type { PlayerRow } from '../lib/snapshot.ts';
import type { Battle } from './effects.tsx';

const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
};

export function Die({ value, color, delay = 0, lost = false, size = 'h-8 w-8' }:
  { value: number; color: string; delay?: number; lost?: boolean; size?: string }) {
  const dark = color === '#f2b705' || color === '#ffffff';
  return (
    <svg viewBox="0 0 24 24" className={`anim-die ${size}`} style={{ animationDelay: `${delay}ms` }} role="img" aria-label={`Dado ${value}${lost ? ', perso' : ''}`}>
      <rect x="1" y="1" width="22" height="22" rx="5" fill={color} opacity={lost ? 0.35 : 1} stroke="#16202a" strokeOpacity={0.3} />
      {PIPS[value].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={dark ? '#16202a' : '#ffffff'} />)}
      {lost && <path d="M4 20 20 4" stroke="#16202a" strokeWidth="2.5" />}
    </svg>
  );
}

/** Risultato del lancio: dadi ordinati e appaiati dal più alto */
export function BattleOverlay({ battle, players }: { battle: Battle; players: PlayerRow[] }) {
  const attacker = players.find((p) => p.id === battle.attacker);
  const defender = players.find((p) => p.id === battle.defender);
  const pairs = Math.min(battle.attackerDice.length, battle.defenderDice.length);
  const wins = (i: number) => battle.attackerDice[i] > battle.defenderDice[i];
  const row = (who: PlayerRow | undefined, place: string, dice: number[], atk: boolean) => (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 leading-tight">
        <strong className="block truncate">{who?.name}</strong>
        <span className="block truncate text-xs text-muted">{TERRITORY_BY_ID[place].name}</span>
      </div>
      <div className="flex gap-1">
        {dice.map((v, i) => (
          <Die key={i} value={v} color={who?.color ?? '#999'} delay={i * 80 + (atk ? 0 : 120)} lost={i < pairs && (atk ? !wins(i) : wins(i))} />
        ))}
      </div>
    </div>
  );
  return (
    <div key={battle.key} role="status" className="anim-rise pointer-events-none absolute left-2 top-2 z-10 w-[min(20rem,calc(100%-4.5rem))] rounded-xl bg-card/95 p-3 shadow-xl">
      <div className="flex flex-col gap-2">
        {row(attacker, battle.from, battle.attackerDice, true)}
        {row(defender, battle.to, battle.defenderDice, false)}
      </div>
      <p className="font-display mb-0 mt-2 text-xl font-bold">
        {battle.conquered ? `${TERRITORY_BY_ID[battle.to].name} conquistato` : `Perdite: attacco ${battle.attackerLosses}, difesa ${battle.defenderLosses}`}
      </p>
    </div>
  );
}
