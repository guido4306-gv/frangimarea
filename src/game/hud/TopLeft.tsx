import { useState } from 'react';
import type { GameState } from '../../engine/index.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import { IconButton } from '../../ui/bits.tsx';
import { Popover } from './Popover.tsx';
import { PlayersMenu } from './PlayersMenu.tsx';
import { Objective } from './Objective.tsx';

interface Props {
  snap: Snapshot;
  state: GameState;
  muted: boolean;
  onMute: () => void;
  onRules: () => void;
  onHome: () => void;
}

const PANEL = 'left-0 top-[calc(100%+0.5rem)] max-h-[70dvh] w-[min(22rem,calc(100vw-1rem))]';

export function TopLeft({ snap, state, muted, onMute, onRules, onHome }: Props) {
  const [open, setOpen] = useState<'players' | 'objective' | null>(null);
  return (
    <div className="flex items-start gap-1.5">
      <Popover open={open === 'players'} onOpenChange={(v) => setOpen(v ? 'players' : null)} panelClass={PANEL}
        button={
          <button type="button" aria-expanded={open === 'players'} onClick={() => setOpen(open === 'players' ? null : 'players')}
            className="glass flex h-12 items-center gap-2 px-3.5 text-sm font-bold tracking-wide transition hover:border-white/35 active:scale-95">
            GIOCATORI <span aria-hidden="true">{open === 'players' ? '▴' : '▾'}</span>
          </button>
        }>
        <PlayersMenu snap={snap} state={state} />
      </Popover>
      <div className="pointer-events-auto flex gap-0.5">
        <Popover open={open === 'objective'} onOpenChange={(v) => setOpen(v ? 'objective' : null)}
          panelClass="left-0 top-[calc(100%+0.5rem)] w-72 max-sm:-left-32"
          button={
            <div className="glass grid h-12 w-12 place-items-center">
              <IconButton name="target" label="Obiettivo segreto" onClick={() => setOpen(open === 'objective' ? null : 'objective')} />
            </div>
          }>
          <Objective snap={snap} state={state} />
        </Popover>
        <div className="glass flex h-12 items-center px-0.5">
          <IconButton name="book" label="Regolamento" onClick={onRules} />
          <IconButton name={muted ? 'mute' : 'sound'} label={muted ? 'Attiva i suoni' : 'Silenzia'} onClick={onMute} />
          <IconButton name="home" label="Torna alla home (la partita resta salvata)" onClick={onHome} />
        </div>
      </div>
    </div>
  );
}
