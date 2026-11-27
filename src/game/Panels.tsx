import { useState } from 'react';
import {
  CARD_BY_ID, OBJECTIVE_BY_ID, TERRITORIES, TERRITORIES_BY_CONTINENT, CONTINENT_BY_ID, GARRISON_GOAL, TERRITORY_GOAL,
  isObjectiveMet, objectiveText, territoryCount, totalTroops, tradeValue,
} from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import { SYMBOL_NAME } from '../lib/info.ts';
import { narrate } from '../lib/narrate.ts';
import { Button } from '../ui/bits.tsx';
import { Icon, Sigil } from '../ui/icons.tsx';

export interface PanelProps {
  snap: Snapshot;
  state: GameState;
  store: GameStore;
}

export const isMyTurn = ({ snap }: { snap: Snapshot }) =>
  snap.game.status === 'active' && snap.players.find((p) => p.seat === snap.game.current_seat)?.id === snap.myPlayerId;

export function PlayersPanel({ snap, state }: PanelProps) {
  return (
    <section aria-label="Giocatori">
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {snap.players.map((p) => {
          const turn = p.seat === state.currentSeat && state.status === 'active';
          return (
            <li key={p.id} className={`rounded-xl border-l-4 bg-card px-3 py-2 shadow-sm ${p.eliminated ? 'opacity-45' : ''}`}
              style={{ borderColor: turn ? p.color : 'transparent' }}>
              <div className="flex items-center gap-2">
                <Sigil avatar={p.avatar} color={p.color} size={30} />
                <strong className="min-w-0 flex-1 truncate">
                  {p.name}
                  {p.id === snap.myPlayerId && <span className="font-normal text-muted"> (tu)</span>}
                </strong>
                {p.is_bot && <span className="rounded bg-paper px-1.5 text-xs font-semibold text-muted">bot</span>}
                {turn && <span className="text-xs font-semibold text-ok">di turno</span>}
              </div>
              {p.eliminated ? (
                <p className="m-0 text-sm text-muted">Eliminato</p>
              ) : (
                <p className="m-0 flex flex-wrap gap-x-3 text-sm text-muted">
                  <span><strong className="text-ink">{territoryCount(state, p.id)}</strong> territori</span>
                  <span><strong className="text-ink">{totalTroops(state, p.id)}</strong> armate</span>
                  <span className="inline-flex items-center gap-1"><Icon name="cards" size={14} /><strong className="text-ink">{p.card_count}</strong></span>
                  {state.phase === 'setup' && <span>{p.setup_left} da schierare</span>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CardFace({ id, selected, onClick, owned }: { id: number; selected?: boolean; onClick?: () => void; owned?: boolean }) {
  const c = CARD_BY_ID[id];
  return (
    <button type="button" onClick={onClick} disabled={!onClick} aria-pressed={selected}
      className={`flex h-32 w-24 shrink-0 flex-col items-center justify-between rounded-xl border-2 bg-card p-2 text-center shadow-sm transition ${selected ? '-translate-y-1.5 border-ink shadow-lg' : 'border-line'} ${onClick ? 'cursor-pointer' : ''}`}>
      <span className="text-[11px] font-semibold uppercase leading-tight text-muted">{SYMBOL_NAME[c.symbol]}</span>
      <Icon name={c.symbol} size={40} className={c.symbol === 'jolly' ? 'text-brass' : 'text-ink'} />
      <span className="text-xs font-semibold leading-tight">
        {c.territory ? TERRITORIES.find((t) => t.id === c.territory)!.name : 'Vale come qualsiasi simbolo'}
        {owned && <span className="block text-ok">+2: è tuo</span>}
      </span>
    </button>
  );
}

export function CardsPanel(props: PanelProps) {
  const { snap, state, store } = props;
  const me = snap.myPlayerId;
  const [picked, setPicked] = useState<number[]>([]);
  const hand = snap.myCards;
  const canTrade = isMyTurn(props) && state.phase === 'reinforce' && !state.turn.pendingConquest;
  const value = picked.length === 3 ? tradeValue(state, me, picked) : null;
  const toggle = (id: number) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 3 ? [...p, id] : p));

  return (
    <section aria-label="Carte" className="flex flex-col gap-3">
      {hand.length === 0 ? (
        <p className="m-0 text-muted">Nessuna carta. Conquista almeno un territorio nel tuo turno per pescarne una.</p>
      ) : (
        <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 pt-2">
          {hand.map((id) => (
            <CardFace key={id} id={id} selected={picked.includes(id)} onClick={canTrade ? () => toggle(id) : undefined}
              owned={!!CARD_BY_ID[id].territory && state.territories[CARD_BY_ID[id].territory!].owner === me} />
          ))}
        </div>
      )}
      {canTrade && hand.length >= 3 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm">
            {picked.length < 3 ? `Scegli 3 carte (${picked.length}/3).` : value === null ? 'Queste tre carte non formano un tris.' : <>Questo tris vale <strong>{value}</strong> armate.</>}
          </span>
          <Button tone="primary" disabled={value === null || store.busy}
            onClick={() => void store.act(() => api.trade(snap.game.id, picked)).then((ok) => ok && setPicked([]))}>
            Gioca il tris
          </Button>
        </div>
      )}
      {!canTrade && hand.length >= 3 && <p className="m-0 text-sm text-muted">I tris si giocano nella fase Rinforzi del tuo turno.</p>}
      <table className="w-full text-sm">
        <caption className="mb-1 text-left font-semibold">Valore dei tris</caption>
        <tbody className="[&_td]:py-0.5 [&_td:last-child]:text-right [&_td:last-child]:font-semibold">
          <tr><td>3 Cannoni</td><td>4</td></tr>
          <tr><td>3 Fanti</td><td>6</td></tr>
          <tr><td>3 Cavalieri</td><td>8</td></tr>
          <tr><td>Fante, Cavaliere e Cannone</td><td>10</td></tr>
          <tr><td>Jolly e 2 carte uguali</td><td>12</td></tr>
          <tr><td>Per ogni carta di un tuo territorio</td><td>+2</td></tr>
        </tbody>
      </table>
      <p className="m-0 text-xs text-muted">Carte rimaste nel mazzo e negli scarti: {snap.deckSize ?? 0}.</p>
    </section>
  );
}

export function ObjectivePanel({ snap, state }: PanelProps) {
  const [shown, setShown] = useState(false);
  const me = snap.myPlayerId;
  const obj = snap.myObjective;
  if (!obj) return <p className="m-0 text-muted">Gli obiettivi vengono assegnati all’avvio della partita.</p>;
  const def = OBJECTIVE_BY_ID[obj];
  const n = state.players.length;
  const target = snap.players.find((p) => p.id === snap.myTarget);
  const owns = (t: string) => state.territories[t].owner === me;
  const rows: { label: string; have: number; need: number }[] = [];
  if (def.continents)
    for (const c of def.continents)
      rows.push({ label: CONTINENT_BY_ID[c].name, have: TERRITORIES_BY_CONTINENT[c].filter(owns).length, need: TERRITORIES_BY_CONTINENT[c].length });
  else if (obj === 'presidio17')
    rows.push({ label: 'Territori con almeno 2 armate', have: Object.values(state.territories).filter((t) => t.owner === me && t.troops >= 2).length, need: GARRISON_GOAL[n] });
  else if (obj === 'territori26' || (obj === 'distruggi' && target?.eliminated && target.eliminated_by !== me))
    rows.push({ label: 'Territori', have: territoryCount(state, me), need: TERRITORY_GOAL[n] });

  return (
    <section aria-label="Obiettivo segreto" className="flex flex-col gap-3">
      <div className={`relative overflow-hidden rounded-xl p-4 ${shown ? 'bg-ink text-white' : 'bg-ink/90 text-white'}`}>
        <p className="m-0 text-xs font-semibold text-white/70">Obiettivo segreto</p>
        {shown ? (
          <>
            <h3 className="m-0 text-3xl font-bold">{def.name}</h3>
            <p className="m-0 mt-1">{objectiveText(obj, n, target?.name)}</p>
            {isObjectiveMet(state, me) && <p className="m-0 mt-2 font-semibold text-brass">Raggiunto!</p>}
          </>
        ) : (
          <p className="m-0 mt-1 text-white/80">Nascosto per evitare sguardi indiscreti.</p>
        )}
        <Button tone="secondary" icon={shown ? 'eyeOff' : 'eye'} className="mt-3" onClick={() => setShown(!shown)}>
          {shown ? 'Nascondi' : 'Sbircia l’obiettivo'}
        </Button>
      </div>
      {shown && rows.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tabular-nums">{Math.min(r.have, r.need)}/{r.need}</span></div>
              <div className="h-2 rounded bg-line"><div className="h-full rounded bg-ok transition-all duration-500" style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 text-sm text-muted">Appena qualcuno realizza il proprio obiettivo la partita finisce e tutti gli obiettivi vengono svelati.</p>
    </section>
  );
}

export function LogPanel({ snap }: { snap: Snapshot }) {
  const color = (id: string | null) => snap.players.find((p) => p.id === id)?.color ?? 'transparent';
  const attacks = snap.log.filter((l) => l.kind === 'attack').slice(-8).reverse();
  return (
    <section aria-label="Registro" className="flex flex-col gap-3">
      {attacks.length > 0 && (
        <div>
          <h3 className="m-0 mb-1 text-lg font-bold">Ultimi attacchi</h3>
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {attacks.map((l) => {
              const d = l.data as { from: string; to: string; attackerLosses: number; defenderLosses: number; conquered: boolean; defender: string };
              return (
                <li key={l.id} className="flex items-center gap-2 text-sm">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color(l.actor) }} />
                  <span className="min-w-0 flex-1 truncate">{TERRITORIES.find((t) => t.id === d.from)?.name} → {TERRITORIES.find((t) => t.id === d.to)?.name}</span>
                  <span className={`font-semibold ${d.conquered ? 'text-ok' : ''}`}>{d.conquered ? 'preso' : `−${d.attackerLosses} / −${d.defenderLosses}`}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div>
        <h3 className="m-0 mb-1 text-lg font-bold">Cronaca</h3>
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          {[...snap.log].reverse().map((l) => {
            const text = narrate(l, snap.players);
            return text ? (
              <li key={l.id} className="border-l-4 py-0.5 pl-2 text-sm" style={{ borderColor: color(l.actor) }}>{text}</li>
            ) : null;
          })}
        </ol>
      </div>
    </section>
  );
}
