import { useState } from 'react';
import { EVENT_INFO } from '../engine/index.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import type { Connection } from '../lib/useGame.ts';
import { IconButton, Modal } from '../ui/bits.tsx';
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
  live: { color: 'bg-kelp', label: 'Collegato in tempo reale' },
  polling: { color: 'bg-brass', label: 'Aggiornamento periodico' },
  offline: { color: 'bg-coral', label: 'Connessione persa' },
};

export function TopBar({ snap, secondsLeft, connection, muted, onMute, onRules, onHome }: Props) {
  const [showEvent, setShowEvent] = useState(false);
  const { game, players, myPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat)!;
  const mine = current.id === myPlayerId;
  const event = EVENT_INFO[game.event];
  const tide = game.event === 'alta_marea' ? 'Marea alta' : game.event === 'bassa_marea' ? 'Marea bassa' : 'Marea normale';
  const time = secondsLeft === null ? null : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <header className="safe-top z-10 flex shrink-0 flex-col border-b border-line bg-deep">
      <div className="flex items-center gap-1 px-1 sm:px-2">
        <IconButton name="home" label="Torna alla home (la partita resta salvata)" onClick={onHome} />
        <button type="button" onClick={() => setShowEvent(true)} className="flex min-h-11 min-w-0 items-center gap-2 px-2 text-left hover:bg-plate">
          <Icon name="wave" size={24} className={game.event === 'alta_marea' ? 'text-coral' : game.event === 'bassa_marea' ? 'text-brass' : 'text-tide'} />
          <span className="min-w-0 leading-tight">
            <strong className="block truncate text-sm">{event.name}</strong>
            <span className="block truncate text-xs text-mist">{tide}</span>
          </span>
        </button>
        <span className="font-display ml-auto whitespace-nowrap px-1 text-lg font-extrabold" aria-label={`Round ${game.round} di ${game.max_rounds}`}>
          <span className="text-mist"><span className="sm:hidden">R. </span><span className="hidden sm:inline">Round </span></span>{game.round}<span className="text-mist">/{game.max_rounds}</span>
        </span>
        <span className={`mx-1 h-2.5 w-2.5 shrink-0 rounded-full ${CONNECTION[connection].color}`} role="img"
          aria-label={CONNECTION[connection].label} title={CONNECTION[connection].label} />
        <IconButton name={muted ? 'mute' : 'sound'} label={muted ? 'Attiva i suoni' : 'Silenzia'} onClick={onMute} />
        <IconButton name="book" label="Regolamento" onClick={onRules} />
      </div>
      {game.status === 'active' && (
        <div className="flex items-center gap-2 px-3 pb-1.5" data-testid="turn-indicator">
          <Sigil avatar={current.avatar} color={current.color} size={26} />
          <strong className={`min-w-0 flex-1 truncate ${mine ? 'text-brass' : ''}`}>
            {mine ? 'Tocca a te' : `Turno di ${current.name}`}
          </strong>
          {time && (
            <span className={`font-display flex items-center gap-1 text-xl font-extrabold tabular-nums ${secondsLeft! <= 15 ? 'anim-pulse-ring text-coral' : ''}`}>
              <Icon name="clock" size={18} />{time}
            </span>
          )}
        </div>
      )}
      {showEvent && (
        <Modal title={event.name} onClose={() => setShowEvent(false)}>
          <p className="m-0 text-lg">{event.text}</p>
          <p className="mb-0 text-mist">Vale per tutto il round {game.round}. L’evento successivo resta segreto fino all’inizio del round.</p>
        </Modal>
      )}
    </header>
  );
}
