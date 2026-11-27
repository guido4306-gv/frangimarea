import { CONTINENTS, TERRITORIES_BY_CONTINENT, territoryCount, totalTroops } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import { softOf } from '../../lib/info.ts';
import { Icon, Sigil, type IconName } from '../../ui/icons.tsx';
import { income } from '../income.ts';

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <span className="flex items-center gap-1" title={label}>
      <Icon name={icon} size={13} className="text-muted" />
      <strong className="text-ink">{value}</strong>
      <span className="text-muted">{label}</span>
    </span>
  );
}

export function PlayersMenu({ snap, state }: { snap: Snapshot; state: GameState }) {
  return (
    <section aria-label="Giocatori" data-testid="players-menu" className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {snap.players.map((p) => {
          const turn = p.seat === state.currentSeat && state.status === 'active';
          const r = income(state, p.id);
          return (
            <li key={p.id} data-testid="player-card"
              className={`rounded-xl border bg-white/5 px-2.5 py-2 ${turn ? '' : 'border-white/10'} ${p.eliminated ? 'opacity-45' : ''}`}
              style={turn ? { borderColor: softOf(p.color) } : undefined}>
              <div className="flex items-center gap-2">
                <Sigil avatar={p.avatar} color={p.color} size={28} />
                <strong className="min-w-0 flex-1 truncate">
                  {p.name}
                  {p.id === snap.myPlayerId && <span className="font-normal text-muted"> (tu)</span>}
                  {p.is_bot && <span className="ml-1.5 text-xs font-normal text-muted">bot</span>}
                </strong>
                {!p.eliminated && (
                  <span className="rounded-full bg-brass/15 px-2 py-0.5 text-sm font-bold text-brass" title={r.detail} data-testid="income">
                    +{r.total} carri/turno
                  </span>
                )}
              </div>
              {p.eliminated ? (
                <p className="m-0 mt-1 text-sm text-muted">Eliminato</p>
              ) : (
                <>
                  <p className="m-0 mt-1 flex flex-wrap gap-x-3 text-sm">
                    <Stat icon="map" value={territoryCount(state, p.id)} label="territori" />
                    <Stat icon="tank" value={totalTroops(state, p.id)} label="armate" />
                    <Stat icon="cards" value={p.card_count} label="carte" />
                  </p>
                  <p className="m-0 text-xs text-muted">
                    Territori +{r.territories}, continenti +{r.continents}
                    {r.held.length > 0 && <span className="text-brass">: {r.held.join(', ')}</span>}
                    {state.phase === 'setup' && `. ${p.setup_left} armate da schierare`}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-2 gap-x-3 border-t border-white/10 pt-2 text-xs text-muted">
        {CONTINENTS.map((c) => (
          <span key={c.id} className="flex justify-between">
            {c.name} ({TERRITORIES_BY_CONTINENT[c.id].length}) <strong className="text-ink">+{c.bonus}</strong>
          </span>
        ))}
      </div>
    </section>
  );
}
