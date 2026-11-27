import { OBJECTIVE_BY_ID, scoreOf, territoryCount } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import { WIN_REASON } from '../lib/info.ts';
import { Button, Modal } from '../ui/bits.tsx';
import { Sigil } from '../ui/icons.tsx';

export function EndScreen({ snap, state, onClose, onNewGame }:
  { snap: Snapshot; state: GameState; onClose: () => void; onNewGame: () => void }) {
  const winner = snap.players.find((p) => p.id === snap.game.winner_player);
  const rank = [...snap.players].sort(
    (a, b) =>
      Number(b.id === winner?.id) - Number(a.id === winner?.id) ||
      Number(a.eliminated) - Number(b.eliminated) ||
      b.prestige - a.prestige ||
      scoreOf(state, b.id) - scoreOf(state, a.id),
  );
  return (
    <Modal title={winner?.id === snap.myPlayerId ? 'Hai vinto!' : `Vince ${winner?.name}`} onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Guarda la mappa</Button>
          <Button tone="primary" onClick={onNewGame}>Nuova partita</Button>
        </>
      }>
      {winner && (
        <div className="anim-rise mb-3 flex flex-col items-center gap-2 text-center">
          <Sigil avatar={winner.avatar} color={winner.color} size={96} />
          <p className="m-0 text-brass">{snap.game.win_reason && WIN_REASON[snap.game.win_reason]}</p>
          <p className="m-0 text-sm text-mist">Conclusa al round {snap.game.round} di {snap.game.max_rounds}.</p>
        </div>
      )}
      <h3 className="m-0 mb-2 text-xl font-extrabold">Classifica del Prestigio</h3>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {rank.map((p, i) => (
          <li key={p.id} className="anim-rise flex items-center gap-3 bg-plate px-3 py-2" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="font-display w-5 text-2xl font-black text-mist">{i + 1}</span>
            <Sigil avatar={p.avatar} color={p.color} size={32} />
            <span className="min-w-0 flex-1 leading-tight">
              <strong className="block truncate">{p.name}{p.id === snap.myPlayerId ? ' (tu)' : ''}</strong>
              <span className="block text-xs text-mist">
                {p.eliminated ? 'Casata caduta' : `${territoryCount(state, p.id)} territori, punteggio finale ${scoreOf(state, p.id)}`}
                {p.revealed_objective && `. Obiettivo: ${OBJECTIVE_BY_ID[p.revealed_objective].name}`}
              </span>
            </span>
            <strong className="font-display text-2xl text-brass">{p.prestige}</strong>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
