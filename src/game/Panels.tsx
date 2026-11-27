import { useState } from 'react';
import {
  CARD_BY_ID, OBJECTIVE_BY_ID, computeReinforcements, controlledContinents, TERRITORIES, TERRITORIES_BY_CONTINENT, CONTINENT_BY_ID, GARRISON_GOAL, TERRITORY_GOAL,
  isObjectiveMet, objectiveText, territoryCount, totalTroops, tradeValue,
} from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import { SYMBOL_NAME, accentOf } from '../lib/info.ts';
import { narrate } from '../lib/narrate.ts';
import { Button } from '../ui/bits.tsx';
import { Icon, Sigil, type IconName } from '../ui/icons.tsx';
import { PopNumber } from './Overlays.tsx';

export interface PanelProps {
  snap: Snapshot;
  state: GameState;
  store: GameStore;
}

export const isMyTurn = ({ snap }: { snap: Snapshot }) =>
  snap.game.status === 'active' && snap.players.find((p) => p.seat === snap.game.current_seat)?.id === snap.myPlayerId;

/** Rinforzi che un giocatore riceverebbe a inizio turno con la mappa di adesso (tris esclusi) */
function income(state: GameState, id: string) {
  const r = computeReinforcements(state, id);
  const held = controlledContinents(state, id).map((c) => `${CONTINENT_BY_ID[c].name} +${CONTINENT_BY_ID[c].bonus}`);
  const detail = `${territoryCount(state, id)} territori ÷ 3 = ${r.territories}; continenti = ${r.continents}${held.length ? ` (${held.join(', ')})` : ''}. Tris esclusi.`;
  return { ...r, held, detail };
}

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <span className="flex flex-col items-center rounded-lg bg-black/30 px-1 py-1" title={label}>
      <span className="flex items-center gap-1 text-muted">
        <Icon name={icon} size={13} />
        <strong className="font-display text-xl font-bold leading-none text-ink"><PopNumber value={value} /></strong>
      </span>
      <span className="text-[10px] leading-tight text-muted">{label}</span>
    </span>
  );
}

export function PlayersPanel({ snap, state }: PanelProps) {
  return (
    <section aria-label="Giocatori">
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {snap.players.map((p) => {
          const turn = p.seat === state.currentSeat && state.status === 'active';
          const accent = accentOf(p.color);
          const r = income(state, p.id);
          return (
            <li key={p.id} data-testid="player-card"
              className={`satin relative overflow-hidden rounded-2xl border p-2.5 transition hover:-translate-y-0.5 ${turn ? 'anim-turn' : ''} ${p.eliminated ? 'opacity-45 grayscale' : ''}`}
              style={{ '--glow': accent, borderColor: accent, backgroundImage: `linear-gradient(135deg, ${accent}40, transparent 55%)` } as React.CSSProperties}>
              <div className="flex items-center gap-2">
                <Sigil avatar={p.avatar} color={p.color} size={32} />
                <strong className="font-display min-w-0 flex-1 truncate text-xl font-bold">
                  {p.name}
                  {p.id === snap.myPlayerId && <span className="font-normal text-muted"> (tu)</span>}
                </strong>
                {p.is_bot && <span className="rounded-md bg-black/35 px-1.5 text-xs font-semibold text-muted">bot</span>}
                {turn && <span className="rounded-full px-2 py-0.5 text-xs font-bold text-[#101624]" style={{ background: accent }}>di turno</span>}
              </div>
              {p.eliminated ? (
                <p className="m-0 mt-1 text-sm text-muted">Eliminato</p>
              ) : (
                <>
                  <div className="mt-2 grid grid-cols-[1fr_1fr_1fr_1.25fr] gap-1">
                    <Stat icon="map" value={territoryCount(state, p.id)} label="territori" />
                    <Stat icon="tank" value={totalTroops(state, p.id)} label="armate" />
                    <Stat icon="cards" value={p.card_count} label="carte" />
                    <span className="flex flex-col items-center rounded-lg border border-brass/60 bg-brass/15 px-1 py-1" title={r.detail} data-testid="income">
                      <strong className="font-display text-2xl font-bold leading-none text-brass">+<PopNumber value={r.total} /></strong>
                      <span className="text-[10px] leading-tight text-brass">carri/turno</span>
                    </span>
                  </div>
                  <p className="m-0 mt-1 text-xs text-muted" title={r.detail}>
                    Territori +{r.territories}, continenti +{r.continents}
                    {r.held.length > 0 && <span className="text-brass">: {r.held.join(', ')}</span>}
                  </p>
                  {state.phase === 'setup' && <p className="m-0 text-xs font-semibold text-ink">{p.setup_left} armate ancora da schierare</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Su telefono: riepilogo di tutti sempre in vista, una riga scorrevole */
export function PlayersStrip({ snap, state, onOpen }: PanelProps & { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label="Riepilogo giocatori: apri le schede" data-testid="players-strip"
      className="scroll-thin flex shrink-0 gap-1.5 overflow-x-auto border-b border-line bg-paper px-1.5 py-1 text-left">
      {snap.players.map((p) => {
        const turn = p.seat === state.currentSeat && state.status === 'active';
        const accent = accentOf(p.color);
        const r = income(state, p.id);
        return (
          <span key={p.id} className={`flex min-w-[7.4rem] flex-1 flex-col rounded-lg border bg-card px-1.5 py-0.5 ${turn ? 'anim-turn' : ''} ${p.eliminated ? 'opacity-45' : ''}`}
            style={{ '--glow': accent, borderColor: accent } as React.CSSProperties}>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/50" style={{ background: p.color }} />
              <strong className="min-w-0 flex-1 truncate text-xs">{p.name}</strong>
              <strong className="font-display text-base font-bold leading-none text-brass">+<PopNumber value={r.total} /></strong>
            </span>
            <span className="flex gap-1.5 text-xs text-muted">
              <span className="flex items-center gap-0.5" title="territori"><Icon name="map" size={11} /><PopNumber value={territoryCount(state, p.id)} /></span>
              <span className="flex items-center gap-0.5" title="armate"><Icon name="tank" size={11} /><PopNumber value={totalTroops(state, p.id)} /></span>
              <span className="flex items-center gap-0.5" title="carte"><Icon name="cards" size={11} />{p.card_count}</span>
              <span className="ml-auto text-[10px]" title={r.detail}>{r.territories}+{r.continents}</span>
            </span>
          </span>
        );
      })}
    </button>
  );
}

export function CardFace({ id, selected, onClick, owned }: { id: number; selected?: boolean; onClick?: () => void; owned?: boolean }) {
  const c = CARD_BY_ID[id];
  return (
    <button type="button" onClick={onClick} disabled={!onClick} aria-pressed={selected}
      className={`flex h-32 w-24 shrink-0 flex-col items-center justify-between rounded-xl border-2 bg-gradient-to-b from-[#fff3d1] to-[#e8c77e] p-2 text-center text-[#2a1d05] shadow-[0_5px_0_#8a6a24,0_8px_14px_rgb(0_0_0/0.45)] transition ${selected ? '-translate-y-2 rotate-1 border-white shadow-[0_5px_0_#8a6a24,0_0_20px_rgb(255_194_71/0.9)]' : 'border-[#b8933f]'} ${onClick ? 'cursor-pointer hover:-translate-y-1' : ''}`}>
      <span className="text-[11px] font-bold leading-tight text-[#6e520f]">{SYMBOL_NAME[c.symbol]}</span>
      <Icon name={c.symbol} size={40} className={c.symbol === 'jolly' ? 'text-[#b4571b]' : 'text-[#2a1d05]'} />
      <span className="text-xs font-semibold leading-tight">
        {c.territory ? TERRITORIES.find((t) => t.id === c.territory)!.name : 'Vale come qualsiasi simbolo'}
        {owned && <span className="block font-bold text-[#0f6b3a]">+2: è tuo</span>}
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
      <div className="satin relative overflow-hidden rounded-2xl border border-brass/70 p-4">
        <p className="m-0 text-xs font-semibold text-brass">Obiettivo segreto</p>
        {shown ? (
          <>
            <h3 className="m-0 text-3xl font-bold">{def.name}</h3>
            <p className="m-0 mt-1">{objectiveText(obj, n, target?.name)}</p>
            {isObjectiveMet(state, me) && <p className="m-0 mt-2 font-semibold text-brass">Raggiunto!</p>}
          </>
        ) : (
          <p className="m-0 mt-1 text-muted">Nascosto per evitare sguardi indiscreti.</p>
        )}
        <Button tone="primary" icon={shown ? 'eyeOff' : 'eye'} className="mt-3" onClick={() => setShown(!shown)}>
          {shown ? 'Nascondi' : 'Sbircia l’obiettivo'}
        </Button>
      </div>
      {shown && rows.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tabular-nums">{Math.min(r.have, r.need)}/{r.need}</span></div>
              <div className="h-2.5 rounded-full bg-black/40"><div className="h-full rounded-full bg-ok shadow-[0_0_10px_rgb(62_224_143/0.7)] transition-all duration-500" style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} /></div>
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
