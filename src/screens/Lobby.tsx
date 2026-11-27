import { useState } from 'react';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import type { PlayerRow, Snapshot } from '../lib/snapshot.ts';
import { inviteLink } from '../lib/session.ts';
import { Button, IconButton, Modal } from '../ui/bits.tsx';
import { Sigil } from '../ui/icons.tsx';
import { toast } from '../ui/toast.tsx';
import { SettingsFields } from './Settings.tsx';

export function Lobby({ store, snap, onExit, onHome, onRules }:
  { store: GameStore; snap: Snapshot; onExit: () => void; onHome: () => void; onRules: () => void }) {
  const { game, players, myPlayerId, hostPlayerId } = snap;
  const me = players.find((p) => p.id === myPlayerId)!;
  const isHost = myPlayerId === hostPlayerId;
  const waiting = players.filter((p) => p.id !== hostPlayerId && !p.ready);
  const link = inviteLink(game.code);
  const [kicking, setKicking] = useState<PlayerRow | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copiato: incollalo su WhatsApp.', 'good');
    } catch {
      window.prompt('Copia questo link', link);
    }
  }

  const blocker = players.length < 2 ? 'Serve almeno un altro giocatore: invita qualcuno o aggiungi un bot.'
    : waiting.length ? `In attesa di ${waiting.map((p) => p.name).join(', ')}.` : null;

  return (
    <div className="grid-bg scroll-thin h-full overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5">
        <div className="flex items-center gap-2">
          <IconButton name="home" label="Torna alla home (resti nella stanza)" onClick={onHome} />
          <h1 className="m-0 flex-1 text-4xl font-bold">Il tavolo</h1>
          <IconButton name="book" label="Regolamento" onClick={onRules} />
        </div>

        <section className="flex flex-col items-center gap-3 satin rounded-2xl border border-brass/60 p-5 text-center">
          <p className="m-0 text-muted">Codice della stanza</p>
          <strong className="font-display text-6xl font-bold tracking-[0.2em]" data-testid="room-code">{game.code}</strong>
          <div className="flex flex-wrap justify-center gap-2">
            <Button tone="primary" icon="link" onClick={copy}>Copia link invito</Button>
            {'share' in navigator && (
              <Button onClick={() => void navigator.share({ title: 'Egemonia', text: `Giochiamo a Egemonia! Codice ${game.code}`, url: link }).catch(() => {})}>Condividi</Button>
            )}
          </div>
        </section>

        <section className="satin rounded-2xl border border-line p-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="m-0 flex-1 text-2xl font-bold">Giocatori ({players.length}/6)</h2>
            {isHost && (
              <Button icon="bot" disabled={players.length >= 6 || store.busy} onClick={() => void store.act(() => api.addBot(game.id))}>Aggiungi bot</Button>
            )}
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {players.map((p) => (
              <li key={p.id} className="anim-rise flex min-h-14 items-center gap-3 rounded-xl bg-paper px-3 py-2">
                <Sigil avatar={p.avatar} color={p.color} size={36} />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {p.name}{p.id === myPlayerId && <span className="font-normal text-muted"> (tu)</span>}
                </span>
                <span className={`text-sm font-semibold ${p.id === hostPlayerId ? 'text-brass' : p.ready ? 'text-ok' : 'text-muted'}`}>
                  {p.id === hostPlayerId ? 'Host' : p.is_bot ? 'Bot' : p.ready ? 'Pronto' : 'Non ancora pronto'}
                </span>
                {isHost && p.id !== myPlayerId && <IconButton name="close" label={`Rimuovi ${p.name}`} onClick={() => setKicking(p)} />}
              </li>
            ))}
          </ul>
        </section>

        <section className="satin flex flex-col gap-3 rounded-2xl border border-line p-4">
          <h2 className="m-0 text-2xl font-bold">Impostazioni</h2>
          <SettingsFields rounds={game.max_rounds} seconds={game.turn_seconds} disabled={!isHost || store.busy}
            onChange={(r, s) => void store.act(() => api.updateSettings(game.id, r, s))} />
          {!isHost && <p className="m-0 text-sm text-muted">Le impostazioni le sceglie l'host.</p>}
        </section>

        <div className="safe-bottom sticky bottom-0 flex flex-col gap-2 bg-paper/95 py-3">
          {isHost ? (
            <>
              <Button tone="primary" className="min-h-14 text-xl" disabled={!!blocker || store.busy} onClick={() => void store.act(() => api.start(game.id))}>Avvia la partita</Button>
              {blocker && <p className="m-0 text-center text-sm">{blocker}</p>}
            </>
          ) : (
            <Button tone={me.ready ? 'secondary' : 'good'} className="min-h-14 text-xl" disabled={store.busy}
              onClick={() => void store.act(() => api.setReady(game.id, !me.ready))}>
              {me.ready ? 'Non sono più pronto' : 'Sono pronto'}
            </Button>
          )}
          <Button tone="ghost" disabled={store.busy} onClick={() => void store.act(() => api.leaveLobby(game.id).then(onExit))}>Lascia la stanza</Button>
        </div>
      </div>

      {kicking && (
        <Modal title="Rimuovere dal tavolo?" onClose={() => setKicking(null)}
          footer={
            <>
              <Button onClick={() => setKicking(null)}>Annulla</Button>
              <Button tone="danger" disabled={store.busy} onClick={() => void store.act(() => api.kick(game.id, kicking.id)).then(() => setKicking(null))}>Rimuovi {kicking.name}</Button>
            </>
          }>
          <p className="m-0">{kicking.is_bot ? 'Il bot lascia il tavolo.' : `${kicking.name} non potrà rientrare in questa stanza.`}</p>
        </Modal>
      )}
    </div>
  );
}
