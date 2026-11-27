import { EVENT_INFO, TERRITORY_BY_ID } from '../engine/index.ts';
import type { PlayerRow } from '../lib/snapshot.ts';
import { Icon } from '../ui/icons.tsx';
import type { Announcement, Battle } from './effects.tsx';

const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
};

function Die({ value, color, pip, delay, lost }: { value: number; color: string; pip: string; delay: number; lost: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="anim-die h-6 w-6 sm:h-[34px] sm:w-[34px]" style={{ animationDelay: `${delay}ms` }} role="img" aria-label={`Dado ${value}`}>
      <rect x="1" y="1" width="22" height="22" rx="4" fill={color} opacity={lost ? 0.45 : 1} />
      {PIPS[value].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" fill={pip} />)}
      {lost && <path d="M4 20 20 4" stroke="#0b2733" strokeWidth="2.5" />}
    </svg>
  );
}

export function BattleOverlay({ battle, players }: { battle: Battle; players: PlayerRow[] }) {
  const attacker = players.find((p) => p.id === battle.attacker);
  const defender = players.find((p) => p.id === battle.defender);
  const pairs = Math.min(battle.attackerDice.length, battle.defenderDice.length);
  const wins = (i: number) => battle.attackerDice[i] > battle.defenderDice[i];
  const row = (who: PlayerRow | undefined, place: string, dice: number[], atk: boolean) => (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 leading-tight">
        <strong className="block truncate" style={{ color: who?.color }}>{who?.name}</strong>
        <span className="hidden truncate text-xs text-mist sm:block">{TERRITORY_BY_ID[place].name}</span>
      </div>
      <div className="flex gap-1">
        {dice.map((v, i) => (
          <Die key={i} value={v} color={atk ? '#ff5d68' : '#e7f3ec'} pip="#0b2733" delay={i * 90 + (atk ? 0 : 130)}
            lost={i < pairs && (atk ? !wins(i) : wins(i))} />
        ))}
      </div>
    </div>
  );
  return (
    <div key={battle.key} role="status"
      className="anim-rise plate pointer-events-none absolute left-2 top-2 z-10 w-[min(19rem,calc(100%-4.5rem))] p-2 text-sm shadow-xl sm:p-3 sm:text-base">
      <div className="flex flex-col gap-1 sm:gap-2">
        {row(attacker, battle.from, battle.attackerDice, true)}
        {row(defender, battle.to, battle.defenderDice, false)}
      </div>
      <p className="font-display mb-0 mt-1 text-base font-extrabold sm:mt-2 sm:text-lg">
        {battle.conquered ? (
          <span className="text-brass">{TERRITORY_BY_ID[battle.to].name} conquistato</span>
        ) : (
          <>Perdite: attacco {battle.attackerLosses}, difesa {battle.defenderLosses}</>
        )}
      </p>
    </div>
  );
}

export function EventAnnouncement({ a }: { a: Announcement }) {
  const info = EVENT_INFO[a.event];
  const water = a.event === 'alta_marea' || a.event === 'bassa_marea';
  return (
    <div key={a.key} className="pointer-events-none absolute inset-0 z-20 grid place-items-center overflow-hidden" role="status">
      <div className={`anim-sweep absolute inset-0 ${water ? 'bg-tide/30' : 'bg-brass/10'}`} />
      <div className="anim-rise plate mx-4 max-w-sm p-5 text-center shadow-2xl">
        <Icon name={water ? 'wave' : 'scroll'} size={40} className="mx-auto text-brass" />
        <p className="m-0 mt-1 text-sm text-mist">Round {a.round}</p>
        <h2 className="m-0 text-4xl font-black">{info.name}</h2>
        <p className="m-0 mt-2">{info.text}</p>
      </div>
    </div>
  );
}
