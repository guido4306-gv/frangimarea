import { OBJECTIVE_BY_ID, isObjectiveMet, objectiveText, territoryCount } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import { WIN_REASON } from '../lib/info.ts';
import { Button, Modal } from '../ui/bits.tsx';
import { Icon, Sigil } from '../ui/icons.tsx';

export function EndScreen({ snap, state, onClose, onNewGame }: { snap: Snapshot; state: GameState; onClose: () => void; onNewGame: () => void }) {
  const winner = snap.players.find((p) => p.id === snap.game.winner_player);
  const n = snap.players.length;
  const rank = [...snap.players].sort(
    (a, b) => Number(b.id === winner?.id) - Number(a.id === winner?.id) || Number(a.eliminated) - Number(b.eliminated) || territoryCount(state, b.id) - territoryCount(state, a.id),
  );
  return (
    <Modal title={winner?.id === snap.myPlayerId ? 'Hai vinto!' : `Vince ${winner?.name}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Guarda la mappa</Button><Button tone="primary" onClick={onNewGame}>Nuova partita</Button></>}>
      {winner && (
        <div className="anim-rise mb-4 flex flex-col items-center gap-2 text-center">
          <Sigil avatar={winner.avatar} color={winner.color} size={84} />
          <p className="m-0 font-semibold">{snap.game.win_reason && WIN_REASON[snap.game.win_reason]}</p>
          <p className="m-0 text-sm text-muted">Conclusa al round {snap.game.round}.</p>
        </div>
      )}
      <h3 className="m-0 mb-2 text-xl font-bold">Obiettivi svelati</h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {rank.map((p, i) => {
          const obj = p.revealed_objective;
          const met = isObjectiveMet(state, p.id);
          const target = snap.players.find((x) => x.id === p.revealed_target)?.name;
          return (
            <li key={p.id} className="anim-rise flex items-start gap-3 rounded-xl bg-paper px-3 py-2" style={{ animationDelay: `${i * 80}ms` }}>
              <Sigil avatar={p.avatar} color={p.color} size={32} />
              <div className="min-w-0 flex-1 leading-snug">
                <strong className="block truncate">{p.name}{p.id === snap.myPlayerId ? ' (tu)' : ''}</strong>
                {obj && <span className="block text-sm"><strong>{OBJECTIVE_BY_ID[obj].name}</strong>: {objectiveText(obj, n, target)}</span>}
                <span className="block text-xs text-muted">{p.eliminated ? 'Eliminato' : `${territoryCount(state, p.id)} territori`}</span>
              </div>
              {met ? <span className="flex items-center gap-1 text-sm font-semibold text-ok"><Icon name="check" size={16} />Raggiunto</span>
                : <span className="text-sm text-muted">Non raggiunto</span>}
            </li>
          );
        })}
      </ol>
    </Modal>
  );
}
