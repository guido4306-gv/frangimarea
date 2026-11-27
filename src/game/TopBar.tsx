import type { Snapshot } from '../lib/snapshot.ts';
import type { Connection } from '../lib/useGame.ts';
import { IconButton } from '../ui/bits.tsx';
import { Icon, Sigil } from '../ui/icons.tsx';

interface Props {
  snap: Snapshot;
  secondsLeft: number | null;
  connection: Connection;
  muted: boolean;
  onMute: () => void;
  onRules: () => void;
  onHome: () => void;
}

const CONNECTION = {
  live: { color: 'bg-ok', label: 'Collegato in tempo reale' },
  polling: { color: 'bg-brass', label: 'Aggiornamento periodico' },
  offline: { color: 'bg-alarm', label: 'Connessione persa' },
};

export const PHASE_NAME = { setup: 'Schieramento', reinforce: 'Rinforzi', attack: 'Combattimento', fortify: 'Spostamento' } as const;

export function TopBar({ snap, secondsLeft, connection, muted, onMute, onRules, onHome }: Props) {
  const { game, players, myPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat)!;
  const mine = current.id === myPlayerId;
  const time = secondsLeft === null ? null : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  const round = game.phase === 'setup' ? 'Schieramento iniziale' : `Round ${game.round}${game.max_rounds ? ` di ${game.max_rounds}` : ''}`;

  return (
    <header className="safe-top z-10 flex shrink-0 items-center gap-1 border-b border-line bg-card px-1 sm:px-2">
      <IconButton name="home" label="Torna alla home (la partita resta salvata)" onClick={onHome} />
      <h1 className="font-display m-0 hidden text-2xl font-bold tracking-wide sm:block">EGEMONIA</h1>
      {game.status === 'active' ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 sm:ml-3" data-testid="turn-indicator">
          <Sigil avatar={current.avatar} color={current.color} size={30} />
          <div className="min-w-0 leading-tight">
            <strong className={`block truncate ${mine ? 'text-ok' : ''}`}>{mine ? 'Tocca a te' : `Turno di ${current.name}`}</strong>
            <span className="block truncate text-xs text-muted">
              <span className="hidden sm:inline">{round}, fase: </span>{PHASE_NAME[game.phase]}
            </span>
          </div>
        </div>
      ) : (
        <span className="flex-1 px-2 font-semibold">Partita conclusa</span>
      )}
      {time && (
        <span className={`font-display flex items-center gap-1 px-1 text-xl font-bold tabular-nums ${secondsLeft! <= 15 ? 'anim-blink text-alarm' : ''}`}
          aria-label={`Tempo rimasto ${time}`}>
          <Icon name="clock" size={18} />{time}
        </span>
      )}
      <span className={`mx-1 h-2.5 w-2.5 shrink-0 rounded-full ${CONNECTION[connection].color}`} role="img"
        aria-label={CONNECTION[connection].label} title={CONNECTION[connection].label} />
      <IconButton name={muted ? 'mute' : 'sound'} label={muted ? 'Attiva i suoni' : 'Silenzia'} onClick={onMute} />
      <IconButton name="book" label="Regolamento" onClick={onRules} />
    </header>
  );
}
