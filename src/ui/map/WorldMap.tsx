import { memo, useEffect, useMemo, useRef, useState, type SVGProps } from 'react';
import { CONTINENTS, LINKS, TERRITORIES, TERRITORY_BY_ID } from '../../engine/index.ts';
import type { ContinentId, GameState } from '../../engine/index.ts';
import { GRATICULE, LABELS, PATHS, WORLD_HEIGHT as H, WORLD_WIDTH as W } from './world.ts';
import { usePanZoom } from './usePanZoom.ts';
import { BATTLE_ZOOM, battleFrame, type BattleFrame } from './focus.ts';
import { accentOf } from '../../lib/info.ts';
import { IconButton } from '../bits.tsx';
import type { Highlights } from '../../game/highlights.ts';

/** La battaglia da inquadrare: identica per tutti i giocatori perché viene dallo stato condiviso */
/** La battaglia in corso: identica per tutti perché viene dallo stato condiviso */
export interface Strike {
  key: number;
  from: string;
  to: string;
  /** true quando i contatori sono stati aggiornati: parte il flash sui territori colpiti */
  applied: boolean;
  conquered: boolean;
  attackerLosses: number;
  defenderLosses: number;
}

/** Colore del bordo costiero di ogni continente */
export const CONTINENT_TINT: Record<ContinentId, string> = {
  NA: '#d9a441', SA: '#8a5a3c', EU: '#3f6f8f', AF: '#b5653a', AS: '#5c8a3a', OC: '#8a4f7d',
};

const NEUTRAL = '#c9cfc6';

/** Collegamento che attraversa il bordo della carta (Stretto di Bering) */
const WRAPS = new Set(['alaska|kamchatka', 'kamchatka|alaska']);

function useNarrow() {
  const q = '(max-aspect-ratio: 1/1)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

interface Props {
  state: GameState;
  highlights: Highlights;
  strike: Strike | null;
  /** coppia inquadrata dalla telecamera: resta la stessa finché si insiste sullo stesso scontro */
  pair: { from: string; to: string } | null;
  onTap: (id: string | null) => void;
}

export function WorldMap({ state, highlights: h, strike, pair, onTap }: Props) {
  const narrow = useNarrow();
  const { ref, view, handlers, zoomAt, reset, focus, ready } = usePanZoom(W, H, onTap, {
    boost: narrow ? 2.3 : 1,
    reserve: narrow ? 120 : 130,
    focusReserve: narrow ? 230 : 160,
    focusZoom: narrow ? BATTLE_ZOOM.narrow : BATTLE_ZOOM.wide,
  });
  const pairKey = pair ? `${pair.from}|${pair.to}` : '';
  // l'inquadratura si calcola una volta sola per coppia attaccante-difensore
  const focusRef = useRef(focus);
  focusRef.current = focus;
  useEffect(() => {
    if (ready) focusRef.current(pair ? battleFrame(pair.from, pair.to).box : null);
  }, [pairKey, ready]);
  const frame = useMemo(() => (strike ? battleFrame(strike.from, strike.to) : null), [strike?.from, strike?.to]);
  const shown = pair ?? strike;
  const wraps = shown ? Object.values(battleFrame(shown.from, shown.to).shift).some(Boolean) : false;
  // misure in pixel dello schermo, convertite in unità della carta
  const px = 1 / view.k;
  const badge = Math.max(14, Math.min(19, 13 + (view.k - 0.4) * 6)) * px;
  const showNames = view.k >= 0.75;
  const anySelection = h.selected !== null;
  const colorOf = (owner: string | null) => state.players.find((p) => p.id === owner)?.color ?? NEUTRAL;

  return (
    <div className="relative h-full w-full overflow-hidden bg-sea">
      <svg ref={ref} className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}
        role="application" aria-label="Mappa del mondo. Trascina per spostarti, usa la rotella o due dita per lo zoom.">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <g id="world-base">
          <rect x={0} y={0} width={W} height={H} fill="#b7d0da" />
          <path d={GRATICULE} fill="none" stroke="#16202a" strokeOpacity={0.08} strokeWidth={1.5 / view.k} />
          <Coasts />
          {TERRITORIES.map((t) => {
            const ts = state.territories[t.id];
            const dim = anySelection && h.selected !== t.id && h.target !== t.id && !h.attackable.has(t.id) && !h.reachable.has(t.id);
            return (
              <path key={t.id} d={PATHS[t.id]} data-territory={t.id} fill={colorOf(ts.owner)} fillOpacity={dim ? 0.45 : 0.86}
                stroke="#0b1220" strokeOpacity={h.selected === t.id || h.target === t.id ? 0.95 : 0.55}
                strokeWidth={h.selected === t.id || h.target === t.id ? 1.5 : 0.7} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
                style={{ transition: 'fill .6s, fill-opacity .2s' }} className="cursor-pointer" />
            );
          })}
          {TERRITORIES.filter((t) => h.attackable.has(t.id) || h.reachable.has(t.id) || h.selected === t.id || h.target === t.id).map((t) => (
            <path key={t.id} d={PATHS[t.id]} fill="none" pointerEvents="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
              stroke={h.selected === t.id || h.reachable.has(t.id) ? '#ffffff' : '#7a0d1c'}
              strokeWidth={h.selected === t.id || h.target === t.id ? 1.5 : 1.1}
              strokeDasharray={h.selected === t.id || h.target === t.id ? undefined : '5 4'} />
          ))}
          <SeaRoutes k={view.k} />
          {TERRITORIES.map((t) => {
            const [x, y] = LABELS[t.id];
            const ts = state.territories[t.id];
            const owner = state.players.find((p) => p.id === ts.owner);
            const sel = h.selected === t.id || h.target === t.id;
            const marked = h.attackable.has(t.id) || h.reachable.has(t.id);
            const w = Math.max(badge * 1.35, badge * (0.55 * String(ts.troops).length + 0.7));
            const edge = owner ? accentOf(owner.color) : NEUTRAL;
            const ring = (pad: number, color: string, dash?: string) => (
              <rect x={x - w / 2 - pad * px} y={y - badge / 2 - pad * px} width={w + 2 * pad * px} height={badge + 2 * pad * px} rx={5 * px}
                fill="none" stroke={color} strokeWidth={1.5} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
            );
            return (
              <g key={t.id} data-territory={t.id} role="button" tabIndex={0} className="cursor-pointer outline-none"
                aria-label={`${t.name}, ${owner?.name ?? 'nessuno'}, ${ts.troops} armate${h.attackable.has(t.id) ? ', attaccabile' : ''}${sel ? ', selezionato' : ''}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onTap(t.id);
                  }
                }}>
                <rect x={x - 12 * px} y={y - 11 * px} width={24 * px} height={22 * px} fill="transparent" />
                {h.sources.has(t.id) && ring(3, '#ffc247')}
                {marked && ring(3, h.attackable.has(t.id) ? '#ff2d46' : '#2fe091', '3 2')}
                <rect data-badge x={x - w / 2} y={y - badge / 2} width={w} height={badge} rx={3 * px}
                  fill={sel ? '#ffffff' : '#101826'} fillOpacity={0.93} stroke={edge} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <PopText value={ts.troops} x={x} y={y + badge * 0.29} textAnchor="middle" fontFamily="Barlow Condensed" fontWeight={700}
                  fontSize={badge * 0.84} fill={sel ? '#101826' : '#ffffff'} />
                {(showNames || sel) && (
                  <text x={x} y={y + badge / 2 + 11 * px} textAnchor="middle" fontSize={10.5 * px} fontWeight={600} fill="#101826"
                    stroke="#ffffff" strokeOpacity={0.8} strokeWidth={2.5 * px} paintOrder="stroke" pointerEvents="none">
                    {t.name}
                  </text>
                )}
              </g>
            );
          })}
          </g>
          {wraps && <use href="#world-base" x={W} pointerEvents="none" />}
          {strike && frame && <BattleFx strike={strike} frame={frame} k={view.k} badge={badge} />}
        </g>
      </svg>
      <div className="satin absolute right-2 top-2 flex flex-col rounded-2xl border border-line">
        <IconButton name="plus" label="Ingrandisci" onClick={() => zoomAt(1.4)} />
        <IconButton name="minus" label="Rimpicciolisci" onClick={() => zoomAt(1 / 1.4)} />
        <IconButton name="fit" label="Vista iniziale" onClick={reset} />
      </div>
      <Legend />
    </div>
  );
}

/** Bordo costiero colorato per continente (disegnato sotto i territori) */
const Coasts = memo(function Coasts() {
  return (
    <g pointerEvents="none" fill="none" strokeLinejoin="round">
      {TERRITORIES.map((t) => (
        <path key={t.id} d={PATHS[t.id]} stroke={CONTINENT_TINT[t.continent]} strokeWidth={2.4} vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  );
});

const SeaRoutes = memo(function SeaRoutes({ k }: { k: number }) {
  const dash = `${9 / Math.max(k, 0.5)} ${7 / Math.max(k, 0.5)}`;
  return (
    <g pointerEvents="none" fill="none" stroke="#16202a" strokeOpacity={0.7} strokeLinecap="round">
      {LINKS.filter((l) => l.kind === 'sea').map((l) => {
        const [ax, ay] = LABELS[l.a];
        const [bx, by] = LABELS[l.b];
        if (WRAPS.has(`${l.a}|${l.b}`)) {
          const west = ax < bx ? [ax, ay, l.b] : [bx, by, l.a];
          const east = ax < bx ? [bx, by, l.a] : [ax, ay, l.b];
          return (
            <g key={l.a + l.b}>
              <line x1={west[0] as number} y1={west[1] as number} x2={4} y2={(west[1] as number) - 30} strokeWidth={3} strokeDasharray={dash} />
              <line x1={east[0] as number} y1={east[1] as number} x2={W - 4} y2={(east[1] as number) - 30} strokeWidth={3} strokeDasharray={dash} />
              <text x={10} y={(west[1] as number) - 42} fontSize={Math.max(18, 12 / k)} fill="#16202a" stroke="none">← {TERRITORY_BY_ID[west[2] as string].name}</text>
              <text x={W - 10} y={(east[1] as number) - 42} textAnchor="end" fontSize={Math.max(18, 12 / k)} fill="#16202a" stroke="none">{TERRITORY_BY_ID[east[2] as string].name} →</text>
            </g>
          );
        }
        const mx = (ax + bx) / 2 - (by - ay) * 0.12;
        const my = (ay + by) / 2 + (bx - ax) * 0.12;
        return <path key={l.a + l.b} d={`M${ax} ${ay}Q${mx} ${my} ${bx} ${by}`} strokeWidth={3} strokeDasharray={dash} />;
      })}
    </g>
  );
});

/** Numero sulla carta con un piccolo pop quando cambia (mai al primo disegno) */
function PopText({ value, ...props }: { value: number } & SVGProps<SVGTextElement>) {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) setChanged(true);
  return <text key={value} {...props} className={changed ? 'anim-pop' : undefined}>{value}</text>;
}

/** Contorni dei due contendenti, arco d'attacco sottile e flash quando cambiano le armate */
function BattleFx({ strike, frame, k, badge }: { strike: Strike; frame: BattleFrame; k: number; badge: number }) {
  const { shift } = frame;
  const px = 1 / k;
  const ax = LABELS[strike.from][0] + shift.from;
  const ay = LABELS[strike.from][1];
  const bx = LABELS[strike.to][0] + shift.to;
  const by = LABELS[strike.to][1];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  // arco di Bézier accorciato alle estremità per non coprire i gettoni
  const gap = Math.min(badge * 1.05 + 4 * px, len * 0.3);
  const x0 = ax + ux * gap;
  const y0 = ay + uy * gap;
  const x1 = bx - ux * gap;
  const y1 = by - uy * gap;
  const lift = len * 0.2;
  const cx = (x0 + x1) / 2 + uy * lift * (ux >= 0 ? 1 : -1);
  const cy = (y0 + y1) / 2 - Math.abs(ux) * lift;
  const d = `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`;
  const angle = (Math.atan2(y1 - cy, x1 - cx) * 180) / Math.PI;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const side = (id: string, dx: number, color: string, flash: string | null) => (
    <g transform={`translate(${dx} 0)`}>
      {flash && <path key={strike.key} d={PATHS[id]} fill={flash} className="anim-hit" />}
      <path d={PATHS[id]} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        style={{ filter: `drop-shadow(0 0 ${3 * px}px ${color})` }} />
    </g>
  );
  const counterFlash = (x: number, y: number) => (
    <circle cx={x} cy={y} r={badge * 0.8} fill="none" stroke="#ffffff" strokeWidth={3} vectorEffect="non-scaling-stroke" className="anim-counter"
      style={{ transformOrigin: `${x}px ${y}px` }} />
  );
  const hitFrom = strike.applied && strike.attackerLosses > 0;
  const hitTo = strike.applied && (strike.defenderLosses > 0 || strike.conquered);

  return (
    <g pointerEvents="none" data-testid="battle-fx">
      {side(strike.from, shift.from, '#ffc247', hitFrom ? '#ffffff' : null)}
      {side(strike.to, shift.to, '#ff2d46', hitTo ? (strike.conquered ? '#ffd45e' : '#ffffff') : null)}
      <path d={d} fill="none" stroke="#101826" strokeOpacity={0.55} strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      <path data-testid="attack-arc" d={d} fill="none" stroke="#ffc247" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      <path d={`M0 0L${-9 * px} ${-4.5 * px}L${-6.5 * px} 0L${-9 * px} ${4.5 * px}Z`} fill="#ffc247" stroke="#101826" strokeWidth={0.8 * px}
        transform={`translate(${x1 + Math.cos((angle * Math.PI) / 180) * 4 * px} ${y1 + Math.sin((angle * Math.PI) / 180) * 4 * px}) rotate(${angle})`} />
      {!calm && (
        <circle r={3 * px} fill="#fff6d6" style={{ filter: `drop-shadow(0 0 ${3 * px}px #ffc247)` }}>
          <animateMotion dur="1.5s" repeatCount="indefinite" path={d} />
        </circle>
      )}
      {hitFrom && counterFlash(ax, ay)}
      {hitTo && counterFlash(bx, by)}
    </g>
  );
}

function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="satin absolute left-2 top-2 max-w-[15rem] rounded-2xl border border-line text-xs">
      <button type="button" className="min-h-9 w-full px-3 text-left font-semibold" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Nascondi legenda' : 'Legenda'}
      </button>
      {open && (
        <div className="flex flex-col gap-1 px-3 pb-2">
          {CONTINENTS.map((c) => (
            <span key={c.id} className="flex items-center gap-2">
              <span className="h-2 w-4 rounded" style={{ background: CONTINENT_TINT[c.id] }} />
              {c.name} <strong className="ml-auto">+{c.bonus}</strong>
            </span>
          ))}
          <span className="mt-1 flex items-center gap-2"><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" strokeWidth="2" strokeDasharray="5 4" /></svg>Rotta via mare</span>
          <span>I confini di terra collegano i territori che si toccano.</span>
        </div>
      )}
    </div>
  );
}
