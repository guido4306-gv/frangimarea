import { memo, useEffect, useMemo, useState, type SVGProps } from 'react';
import { CONTINENTS, LINKS, TERRITORIES, TERRITORY_BY_ID } from '../../engine/index.ts';
import type { ContinentId, GameState } from '../../engine/index.ts';
import { GRATICULE, LABELS, PATHS, WORLD_HEIGHT as H, WORLD_WIDTH as W } from './world.ts';
import { usePanZoom } from './usePanZoom.ts';
import { battleFrame, type BattleFrame } from './focus.ts';
import { IconButton } from '../bits.tsx';
import type { Highlights } from '../../game/highlights.ts';

/** La battaglia da inquadrare: identica per tutti i giocatori perché viene dallo stato condiviso */
export interface Strike {
  key: number;
  from: string;
  to: string;
  /** true dopo che i dadi di difesa si sono fermati */
  done: boolean;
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
  onTap: (id: string | null) => void;
}

export function WorldMap({ state, highlights: h, strike, onTap }: Props) {
  const narrow = useNarrow();
  const { ref, view, handlers, zoomAt, reset, focus } = usePanZoom(W, H, onTap, narrow ? 2.3 : 1);
  const frame = useMemo(() => (strike ? battleFrame(strike.from, strike.to) : null), [strike?.from, strike?.to]);
  // zoom automatico sulla battaglia, ripristinato quando finisce
  useEffect(() => focus(frame?.box ?? null), [frame, focus]);
  // dimensioni in unità della carta che restano leggibili a ogni zoom
  const r = Math.max(17, 14 / view.k);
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
                <PopText value={ts.troops} x={x} y={y + r * 0.36} textAnchor="middle" fontFamily="Barlow Condensed" fontWeight={700}
                  fontSize={r * (ts.troops > 99 ? 0.85 : 1.05)} fill={sel ? '#ffffff' : '#16202a'} />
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
          {frame && (frame.shift.from || frame.shift.to) ? <use href="#world-base" x={W} pointerEvents="none" /> : null}
          {strike && frame && <BattleFx strike={strike} frame={frame} k={view.k} r={r} />}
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

/** Numero sulla carta con un piccolo pop quando cambia (mai al primo disegno) */
function PopText({ value, ...props }: { value: number } & SVGProps<SVGTextElement>) {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) setChanged(true);
  return <text key={value} {...props} className={changed ? 'anim-pop' : undefined}>{value}</text>;
}

/** Bagliori sui due territori, freccia animata e scossa su chi subisce perdite: tutto sopra la carta */
function BattleFx({ strike, frame, k, r }: { strike: Strike; frame: BattleFrame; k: number; r: number }) {
  const { shift } = frame;
  const ax = LABELS[strike.from][0] + shift.from;
  const ay = LABELS[strike.from][1];
  const bx = LABELS[strike.to][0] + shift.to;
  const by = LABELS[strike.to][1];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  // curva leggera, con partenza e arrivo fuori dai segnaposto
  const x0 = ax + ux * r * 1.35;
  const y0 = ay + uy * r * 1.35;
  const x1 = bx - ux * r * 1.9;
  const y1 = by - uy * r * 1.9;
  const cx = (x0 + x1) / 2 + uy * len * 0.16;
  const cy = (y0 + y1) / 2 - ux * len * 0.16;
  const d = `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`;
  const px = 1 / k;
  const side = (id: string, dx: number, color: string, hit: boolean, flash: string) => (
    <g transform={`translate(${dx} 0)`}>
      <g className={hit ? 'anim-shake' : undefined} key={`${strike.key}-${strike.done}`}>
        {hit && <path d={PATHS[id]} fill={flash} className="anim-hit" />}
        <path d={PATHS[id]} fill="none" stroke={color} strokeWidth={6 * px} strokeLinejoin="round" className="anim-glow"
          style={{ filter: `drop-shadow(0 0 ${6}px ${color}) drop-shadow(0 0 ${12}px ${color})` }} />
      </g>
    </g>
  );
  return (
    <g pointerEvents="none" data-testid="battle-fx">
      {side(strike.from, shift.from, '#ffc247', strike.done && strike.attackerLosses > 0, '#ff2d46')}
      {side(strike.to, shift.to, '#ff2d46', strike.done && (strike.defenderLosses > 0 || strike.conquered), strike.conquered ? '#ffd45e' : '#ff2d46')}
      <path d={d} fill="none" stroke="#16202a" strokeWidth={11 * px} strokeLinecap="round" />
      <path d={d} fill="none" stroke="#ffc247" strokeWidth={6 * px} strokeLinecap="round" strokeDasharray={`${14 * px} ${9 * px}`} className="anim-march" />
      <path d={`M0 0L${-18 * px} ${-11 * px}L${-18 * px} ${11 * px}Z`} fill="#ffc247" stroke="#16202a" strokeWidth={2 * px}
        transform={`translate(${x1 + ux * 6 * px} ${y1 + uy * 6 * px}) rotate(${(Math.atan2(y1 - cy, x1 - cx) * 180) / Math.PI})`} />
      {strike.done && <circle key={strike.key} cx={bx} cy={by} r={r} fill="none" stroke={strike.conquered ? '#ffc247' : '#ff2d46'} strokeWidth={r * 0.3} className="anim-ring" />}
    </g>
  );
}

function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <div className="satin absolute bottom-2 left-2 max-w-[15rem] rounded-2xl border border-line text-xs">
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
          <span className="mt-1 flex items-center gap-2"><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" strokeWidth="2" strokeDasharray="5 4" /></svg>Rotta via mare</span>
          <span>I confini di terra collegano i territori che si toccano.</span>
        </div>
      )}
    </div>
  );
}
