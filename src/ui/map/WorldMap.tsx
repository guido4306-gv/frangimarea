import { memo, useEffect, useState } from 'react';
import { CONTINENTS, LINKS, TERRITORIES, TERRITORY_BY_ID } from '../../engine/index.ts';
import type { ContinentId, GameState } from '../../engine/index.ts';
import { GRATICULE, LABELS, PATHS, WORLD_HEIGHT as H, WORLD_WIDTH as W } from './world.ts';
import { usePanZoom } from './usePanZoom.ts';
import { IconButton } from '../bits.tsx';
import type { Highlights } from '../../game/highlights.ts';

export interface Strike {
  key: number;
  from: string;
  to: string;
  conquered: boolean;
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
  onTap: (id: string | null) => void;
}

export function WorldMap({ state, highlights: h, strike, onTap }: Props) {
  const narrow = useNarrow();
  const { ref, view, handlers, zoomAt, reset } = usePanZoom(W, H, onTap, narrow ? 2.3 : 1);
  // dimensioni in unità della carta che restano leggibili a ogni zoom
  const r = Math.max(17, 14 / view.k);
  const showNames = view.k >= 0.75;
  const anySelection = h.selected !== null;
  const colorOf = (owner: string | null) => state.players.find((p) => p.id === owner)?.color ?? NEUTRAL;

  return (
    <div className="relative h-full w-full overflow-hidden bg-sea">
      <svg ref={ref} className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}
        role="application" aria-label="Mappa del mondo. Trascina per spostarti, usa la rotella o due dita per lo zoom.">
        <defs>
          <marker id="arrowhead" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto">
            <path d="M0 0 10 5 0 10z" fill="#16202a" />
          </marker>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <rect x={0} y={0} width={W} height={H} fill="#b7d0da" />
          <path d={GRATICULE} fill="none" stroke="#16202a" strokeOpacity={0.08} strokeWidth={1.5 / view.k} />
          <Coasts />
          {TERRITORIES.map((t) => {
            const ts = state.territories[t.id];
            const dim = anySelection && h.selected !== t.id && h.target !== t.id && !h.attackable.has(t.id) && !h.reachable.has(t.id);
            return (
              <path key={t.id} d={PATHS[t.id]} data-territory={t.id} fill={colorOf(ts.owner)} fillOpacity={dim ? 0.45 : 0.86}
                stroke="#16202a" strokeOpacity={0.55} strokeWidth={1.2 / view.k} strokeLinejoin="round"
                style={{ transition: 'fill .6s, fill-opacity .2s' }} className="cursor-pointer" />
            );
          })}
          {TERRITORIES.filter((t) => h.attackable.has(t.id) || h.reachable.has(t.id) || h.selected === t.id || h.target === t.id).map((t) => (
            <path key={t.id} d={PATHS[t.id]} fill="none" pointerEvents="none" strokeLinejoin="round"
              stroke={h.selected === t.id ? '#ffffff' : h.reachable.has(t.id) && h.target !== t.id ? '#ffffff' : '#16202a'}
              strokeWidth={(h.selected === t.id || h.target === t.id ? 5 : 3.5) / view.k}
              strokeDasharray={h.selected === t.id || h.target === t.id ? undefined : `${10 / view.k} ${7 / view.k}`}
              className={h.selected === t.id || h.target === t.id ? '' : 'anim-march'} />
          ))}
          <SeaRoutes k={view.k} />
          {strike && <StrikeArrow key={strike.key} strike={strike} r={r} />}
          {TERRITORIES.map((t) => {
            const [x, y] = LABELS[t.id];
            const ts = state.territories[t.id];
            const owner = state.players.find((p) => p.id === ts.owner);
            const sel = h.selected === t.id || h.target === t.id;
            const marked = h.attackable.has(t.id) || h.reachable.has(t.id);
            return (
              <g key={t.id} data-territory={t.id} role="button" tabIndex={0} className="cursor-pointer outline-none"
                aria-label={`${t.name}, ${owner?.name ?? 'nessuno'}, ${ts.troops} armate${h.attackable.has(t.id) ? ', attaccabile' : ''}${sel ? ', selezionato' : ''}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onTap(t.id);
                  }
                }}>
                {h.sources.has(t.id) && <circle cx={x} cy={y} r={r * 1.45} fill="none" stroke="#c98b10" strokeWidth={r * 0.2} className="anim-blink" />}
                {marked && <circle cx={x} cy={y} r={r * 1.4} fill="none" stroke={h.attackable.has(t.id) ? '#c0392b' : '#1f7a46'}
                  strokeWidth={r * 0.22} strokeDasharray={`${r * 0.6} ${r * 0.4}`} className="anim-march" />}
                <circle cx={x} cy={y + r * 0.12} r={r} fill="#16202a" opacity={0.25} />
                <circle cx={x} cy={y} r={r} fill={sel ? '#16202a' : '#ffffff'} stroke={owner?.color ?? NEUTRAL} strokeWidth={r * 0.28} />
                <text x={x} y={y + r * 0.36} textAnchor="middle" fontFamily="Barlow Condensed" fontWeight={700}
                  fontSize={r * (ts.troops > 99 ? 0.85 : 1.05)} fill={sel ? '#ffffff' : '#16202a'}>
                  {ts.troops}
                </text>
                {(showNames || sel) && (
                  <text x={x} y={y + r * 2.05} textAnchor="middle" fontSize={r * 0.68} fontWeight={600} fill="#16202a"
                    stroke="#ffffff" strokeOpacity={0.85} strokeWidth={r * 0.22} paintOrder="stroke" pointerEvents="none">
                    {t.name}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex flex-col rounded-xl bg-card/90 shadow">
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
        <path key={t.id} d={PATHS[t.id]} stroke={CONTINENT_TINT[t.continent]} strokeWidth={7} />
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

function StrikeArrow({ strike, r }: { strike: Strike; r: number }) {
  const [ax, ay] = LABELS[strike.from];
  const [bx, by] = LABELS[strike.to];
  const len = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const far = len > W / 2; // attacco attraverso il bordo della carta
  return (
    <g pointerEvents="none">
      <path d={PATHS[strike.to]} fill={strike.conquered ? '#ffffff' : '#c0392b'} className="anim-flash" />
      {!far && (
        <line x1={ax + ux * r * 1.3} y1={ay + uy * r * 1.3} x2={bx - ux * r * 1.7} y2={by - uy * r * 1.7}
          stroke="#16202a" strokeWidth={r * 0.45} strokeLinecap="round" markerEnd="url(#arrowhead)" />
      )}
      <circle cx={bx} cy={by} r={r} fill="none" stroke={strike.conquered ? '#c98b10' : '#c0392b'} strokeWidth={r * 0.3} className="anim-ring" />
    </g>
  );
}

function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute bottom-2 left-2 max-w-[15rem] rounded-xl bg-card/90 text-xs shadow">
      <button type="button" className="min-h-9 w-full px-3 text-left font-semibold" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Nascondi legenda' : 'Legenda e continenti'}
      </button>
      {open && (
        <div className="flex flex-col gap-1 px-3 pb-2">
          {CONTINENTS.map((c) => (
            <span key={c.id} className="flex items-center gap-2">
              <span className="h-2 w-4 rounded" style={{ background: CONTINENT_TINT[c.id] }} />
              {c.name} <strong className="ml-auto">+{c.bonus}</strong>
            </span>
          ))}
          <span className="mt-1 flex items-center gap-2"><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="#16202a" strokeWidth="2" strokeDasharray="5 4" /></svg>Rotta via mare</span>
          <span>I confini di terra collegano i territori che si toccano.</span>
        </div>
      )}
    </div>
  );
}
