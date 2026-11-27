import { FORTIFY_SECONDS, STARTING_TROOPS, territoryCount } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import type { Connection } from '../../lib/useGame.ts';
import { softOf } from '../../lib/info.ts';

const CONNECTION = {
  live: { color: 'bg-ok', label: 'Collegato in tempo reale' },
  polling: { color: 'bg-brass', label: 'Aggiornamento periodico' },
  offline: { color: 'bg-alarm', label: 'Connessione persa' },
};

function TimerRing({ seconds, total, paused }: { seconds: number | null; total: number; paused: boolean }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const part = seconds === null ? 1 : Math.min(1, seconds / total);
  const low = seconds !== null && seconds <= 15;
  const text = paused ? 'II' : seconds === null ? '·' : seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : String(seconds);
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" role="timer"
      aria-label={paused ? 'Tempo in pausa durante la battaglia' : seconds === null ? 'Nessun tempo' : `Tempo rimasto ${seconds} secondi`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeWidth="3.5" />
        <circle cx="20" cy="20" r={r} fill="none" stroke={low ? '#ff4d61' : '#ffc247'} strokeWidth="3.5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - part)} style={{ transition: 'stroke-dashoffset .5s linear' }} />
      </svg>
      <span className={`text-[13px] font-bold ${low ? 'anim-blink text-alarm' : ''}`}>{text}</span>
    </span>
  );
}

export function TurnPill({ snap, state, secondsLeft, connection, battling }:
  { snap: Snapshot; state: GameState; secondsLeft: number | null; connection: Connection; battling: boolean }) {
  const { game, players, myPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat)!;
  const mine = current.id === myPlayerId;
  const left = game.phase === 'setup' ? game.setup_quota - game.setup_placed : game.reinforcements_left;
  // giro di schieramento: quante armate aveva già piazzato prima di questo turno, a gruppi di 3
  const lap = game.phase === 'setup'
    ? Math.floor((STARTING_TROOPS[players.length] - territoryCount(state, current.id) - current.setup_left - game.setup_placed) / 3) + 1
    : 0;
  const phase = {
    setup: `SCHIERAMENTO · GIRO ${lap}`,
    reinforce: `RINFORZI · ROUND ${game.round}`,
    attack: 'ATTACCO',
    fortify: 'SPOSTAMENTO',
  }[game.phase];

  return (
    <div className="glass pointer-events-auto flex h-14 max-w-full items-center gap-3 !rounded-full py-1 pl-4 pr-1.5">
      <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/60" style={{ background: softOf(current.color) }} />
      {game.status === 'active' ? (
        <div className="min-w-0 leading-tight" data-testid="turn-indicator">
          <strong className={`font-display block truncate text-xl font-bold ${mine ? 'text-brass' : ''}`}>{mine ? 'Tocca a te' : `Turno di ${current.name}`}</strong>
          <span className="block truncate text-[11px] font-bold tracking-wider text-muted">{phase}</span>
        </div>
      ) : (
        <strong className="pr-3">Partita conclusa</strong>
      )}
      {game.status === 'active' && (game.phase === 'setup' || game.phase === 'reinforce') && (
        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-center leading-none" title="Armate da piazzare">
          <strong className="block text-lg">{left}</strong>
          <span className="text-[9px] font-semibold text-muted">da piazzare</span>
        </span>
      )}
      <span className={`h-2 w-2 shrink-0 rounded-full ${CONNECTION[connection].color}`} role="img" aria-label={CONNECTION[connection].label} title={CONNECTION[connection].label} />
      {game.status === 'active' && (
        <TimerRing seconds={secondsLeft} total={game.phase === 'fortify' ? FORTIFY_SECONDS : game.turn_seconds} paused={battling} />
      )}
    </div>
  );
}
