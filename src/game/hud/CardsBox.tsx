import { useEffect, useState } from 'react';
import { CARD_BY_ID, TERRITORY_BY_ID, bestTrade, tradeValue } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import { api } from '../../lib/api.ts';
import type { GameStore } from '../../lib/useGame.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import { SYMBOL_NAME } from '../../lib/info.ts';
import { Button, IconButton } from '../../ui/bits.tsx';
import { Icon } from '../../ui/icons.tsx';
import type { MapControls } from '../../ui/map/WorldMap.tsx';
import { Popover } from './Popover.tsx';

/** Riferimento mostrato accanto al numero di carte in mano */
const HAND_SIZE = 10;

export type CardsView = 'table' | 'trade' | null;

function CardFace({ id, selected, onClick, owned }: { id: number; selected: boolean; onClick?: () => void; owned: boolean }) {
  const c = CARD_BY_ID[id];
  return (
    <button type="button" onClick={onClick} disabled={!onClick} aria-pressed={selected}
      className={`flex h-28 w-[5.2rem] shrink-0 flex-col items-center justify-between rounded-xl border-2 bg-[#f6ecd2] p-1.5 text-center text-[#2a1d05] transition ${selected ? '-translate-y-1.5 border-brass shadow-[0_0_16px_rgb(255_194_71/0.85)]' : 'border-[#c9ab6b]'}`}>
      <span className="text-[11px] font-bold leading-tight text-[#6e520f]">{SYMBOL_NAME[c.symbol]}</span>
      <Icon name={c.symbol} size={32} />
      <span className="text-[11px] font-semibold leading-tight">
        {c.territory ? TERRITORY_BY_ID[c.territory].name : 'Jolly'}
        {owned && <span className="block font-bold text-[#0f6b3a]">+2</span>}
      </span>
    </button>
  );
}

function TrisTable() {
  const rows = [['3 Cannoni', '4'], ['3 Fanti', '6'], ['3 Cavalieri', '8'], ['Fante, Cavaliere e Cannone', '10'], ['Jolly e 2 carte uguali', '12'], ['Per ogni carta di un tuo territorio', '+2']];
  return (
    <table className="w-full text-sm">
      <caption className="mb-1 text-left font-semibold">Tabella dei tris</caption>
      <tbody>{rows.map(([a, b]) => <tr key={a}><td className="py-0.5">{a}</td><td className="py-0.5 pl-3 text-right font-bold">{b}</td></tr>)}</tbody>
    </table>
  );
}

function Trade({ snap, state, store, canPlay, done }: { snap: Snapshot; state: GameState; store: GameStore; canPlay: boolean; done: () => void }) {
  const me = snap.myPlayerId;
  const [picked, setPicked] = useState<number[]>(() => bestTrade(state, me, snap.myCards)?.cards ?? []);
  useEffect(() => setPicked((p) => p.filter((id) => snap.myCards.includes(id))), [snap.myCards.join()]);
  const value = picked.length === 3 ? tradeValue(state, me, picked) : null;
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 3 ? [...p, id] : p));
  return (
    <section aria-label="Carte" className="flex flex-col gap-2">
      {snap.myCards.length === 0 ? (
        <p className="m-0 text-sm text-muted">Nessuna carta. Conquista almeno un territorio nel tuo turno per pescarne una.</p>
      ) : (
        <div className="scroll-thin flex gap-2 overflow-x-auto pb-1 pt-2">
          {snap.myCards.map((id) => (
            <CardFace key={id} id={id} selected={picked.includes(id)} onClick={canPlay ? () => toggle(id) : undefined}
              owned={!!CARD_BY_ID[id].territory && state.territories[CARD_BY_ID[id].territory!].owner === me} />
          ))}
        </div>
      )}
      {canPlay ? (
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm">
            {picked.length < 3 ? `Scegli 3 carte (${picked.length}/3).` : value === null ? 'Queste tre carte non formano un tris.' : <>Vale <strong>{value}</strong> armate.</>}
          </span>
          <Button tone="primary" disabled={value === null || store.busy}
            onClick={() => void store.act(() => api.trade(snap.game.id, picked)).then((ok) => ok && done())}>
            Gioca il tris
          </Button>
        </div>
      ) : (
        snap.myCards.length > 0 && <p className="m-0 text-xs text-muted">I tris si giocano nella fase Rinforzi del tuo turno.</p>
      )}
    </section>
  );
}

interface Props {
  snap: Snapshot;
  state: GameState;
  store: GameStore;
  canPlay: boolean;
  view: CardsView;
  onView: (v: CardsView) => void;
}

const PANEL = 'bottom-[calc(100%+0.5rem)] right-0 max-h-[60dvh] w-[min(20rem,calc(100vw-1rem))]';

export function CardsBox({ snap, state, store, canPlay, view, onView }: Props) {
  const hand = snap.myCards;
  const trade = canPlay ? bestTrade(state, snap.myPlayerId, hand) : null;
  return (
    <Popover open={view !== null} onOpenChange={(v) => !v && onView(null)} panelClass={PANEL}
      button={
        <div className="glass flex flex-col gap-1.5 p-2 lg:w-52" data-testid="cards-box">
          <button type="button" onClick={() => onView(view ? null : 'trade')} className="flex items-center gap-2 text-left text-xs font-bold tracking-wider">
            <Icon name="cards" size={15} /> CARTE <span className="ml-auto text-brass">{hand.length}/{HAND_SIZE}</span>
          </button>
          <div className={`flex flex-wrap gap-1 max-lg:hidden ${hand.length ? '' : 'hidden'}`}>
            {hand.map((id) => (
              <span key={id} className="grid h-9 w-7 place-items-center rounded-md border border-[#c9ab6b] bg-[#f6ecd2] text-[#2a1d05]"
                title={`${SYMBOL_NAME[CARD_BY_ID[id].symbol]}${CARD_BY_ID[id].territory ? `: ${TERRITORY_BY_ID[CARD_BY_ID[id].territory!].name}` : ''}`}>
                <Icon name={CARD_BY_ID[id].symbol} size={16} />
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => onView(view === 'table' ? null : 'table')} className="min-h-9 text-xs font-semibold text-muted underline underline-offset-2 hover:text-ink max-lg:hidden">
              Tabella tris
            </button>
            <Button tone={trade ? 'primary' : 'secondary'} className="!min-h-9 !px-3 !py-1 text-sm max-lg:w-full" disabled={!trade}
              onClick={() => onView('trade')}>
              Gioca tris{trade ? ` +${trade.value}` : ''}
            </Button>
          </div>
        </div>
      }>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-end lg:hidden">
          <button type="button" className="min-h-9 text-sm font-semibold underline" onClick={() => onView(view === 'table' ? 'trade' : 'table')}>
            {view === 'table' ? 'Le tue carte' : 'Tabella tris'}
          </button>
          <IconButton name="close" label="Chiudi carte" onClick={() => onView(null)} />
        </div>
        {view === 'table' ? <TrisTable /> : <Trade snap={snap} state={state} store={store} canPlay={canPlay} done={() => onView(null)} />}
      </div>
    </Popover>
  );
}

export function ZoomButtons({ controls }: { controls: React.MutableRefObject<MapControls | null> }) {
  return (
    <div className="glass pointer-events-auto flex gap-0.5 p-0.5">
      <IconButton name="plus" label="Ingrandisci" onClick={() => controls.current?.zoomIn()} />
      <IconButton name="minus" label="Rimpicciolisci" onClick={() => controls.current?.zoomOut()} />
      <IconButton name="fit" label="Vista iniziale" onClick={() => controls.current?.reset()} />
    </div>
  );
}
