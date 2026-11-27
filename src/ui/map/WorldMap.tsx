import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent, type SVGProps } from 'react';
import { CONTINENT_BY_ID, LINKS, TERRITORIES, TERRITORY_BY_ID } from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import { softOf } from '../../lib/info.ts';
import type { Highlights } from '../../game/highlights.ts';
import { GRATICULE, LABELS, PATHS, WORLD_HEIGHT as H, WORLD_WIDTH as W } from './world.ts';
import { usePanZoom } from './usePanZoom.ts';
import { BATTLE_ZOOM, battleFrame, type BattleFrame } from './focus.ts';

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

export interface MapControls {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
}

const OCEAN = '#41607a';
const BORDER = '#0f172a';
const NEUTRAL = '#cbd5e1';

/** Collegamento che attraversa il bordo della carta (Stretto di Bering) */
const WRAPS = new Set(['alaska|kamchatka', 'kamchatka|alaska']);

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

interface Props {
  state: GameState;
  highlights: Highlights;
  strike: Strike | null;
  /** coppia inquadrata dalla telecamera: resta la stessa finché si insiste sullo stesso scontro */
  pair: { from: string; to: string } | null;
  /** attacco in preparazione: dove la scheda copre il basso dello schermo lo si inquadra subito */
  planned: { from: string; to: string } | null;
  onTap: (id: string | null) => void;
  controls: MutableRefObject<MapControls | null>;
}

export function WorldMap({ state, highlights: h, strike, pair: held, planned, onTap, controls }: Props) {
  const phone = useMedia('(max-width: 639px)');
  const wide = useMedia('(min-width: 1024px)');
  const pair = held ?? (wide ? null : planned);
  const { ref, view, handlers, zoomAt, reset, focus, ready } = usePanZoom(W, H, onTap, {
    // sui grandi schermi un filo di margine, così nessun gettone nasce sotto i riquadri
    boost: phone ? 2.5 : wide ? 0.9 : 1,
    // spazi occupati dall'HUD: la carta resta a tutto schermo, ma si inquadra nella parte libera
    inset: phone ? { top: 108, right: 0, bottom: 190, left: 0 } : { top: 64, right: wide ? 150 : 0, bottom: wide ? 100 : 72, left: 0 },
    // la scheda battaglia sta a destra sui grandi schermi, in basso sugli altri
    focusInset: wide ? { top: 80, right: 350, bottom: 80, left: 0 } : { top: 112, right: 0, bottom: 360, left: 0 },
    focusZoom: phone ? BATTLE_ZOOM.narrow : BATTLE_ZOOM.wide,
  });
  controls.current = { zoomIn: () => zoomAt(1.4), zoomOut: () => zoomAt(1 / 1.4), reset };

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
  const token = Math.max(24, Math.min(28, 24 + (view.k - 0.55) * 6)) * px;
  const anySelection = h.selected !== null;
  const colorOf = (owner: string | null) => {
    const p = state.players.find((x) => x.id === owner);
    return p ? softOf(p.color) : NEUTRAL;
  };

  // nome del territorio: al passaggio del mouse, oppure su quelli selezionati
  const [hover, setHover] = useState<string | null>(null);
  const onHover = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    setHover((e.target as Element).closest('[data-territory]')?.getAttribute('data-territory') ?? null);
  };
  // con un attacco in preparazione o in corso i nomi sono già nella scheda battaglia
  const quiet = !!strike || !!planned;
  const tips = [...new Set([hover, quiet ? null : h.selected, quiet ? null : h.target].filter((x): x is string => !!x))];

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: OCEAN }} data-testid="map-area">
      <svg ref={ref} className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}
        onPointerMove={(e) => {
          handlers.onPointerMove(e);
          onHover(e);
        }}
        onPointerLeave={() => setHover(null)}
        role="application" aria-label="Mappa del mondo. Trascina per spostarti, usa la rotella o due dita per lo zoom.">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <g id="world-base">
            <rect x={0} y={0} width={W} height={H} fill={OCEAN} />
            <path d={GRATICULE} fill="none" stroke="#ffffff" strokeOpacity={0.07} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <SeaRoutes />
            <Shores />
            {TERRITORIES.map((t) => {
              const dim = anySelection && h.selected !== t.id && h.target !== t.id && !h.attackable.has(t.id) && !h.reachable.has(t.id);
              return (
                <path key={t.id} d={PATHS[t.id]} data-territory={t.id} fill={colorOf(state.territories[t.id].owner)}
                  stroke={BORDER} strokeWidth={0.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
                  style={{ transition: 'fill .6s, filter .2s', filter: dim ? 'saturate(0.7) brightness(0.86)' : hover === t.id ? 'brightness(1.08)' : undefined }}
                  className="cursor-pointer" />
              );
            })}
            {TERRITORIES.filter((t) => h.attackable.has(t.id) || h.reachable.has(t.id) || h.selected === t.id || h.target === t.id).map((t) => (
              <path key={t.id} d={PATHS[t.id]} fill="none" pointerEvents="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
                stroke={h.attackable.has(t.id) && h.target !== t.id ? '#7f1d1d' : '#ffffff'}
                strokeWidth={h.selected === t.id || h.target === t.id ? 2 : 1.4}
                strokeDasharray={h.selected === t.id || h.target === t.id ? undefined : '5 4'} />
            ))}
            {TERRITORIES.map((t) => {
              const [x, y] = LABELS[t.id];
              const ts = state.territories[t.id];
              const owner = state.players.find((p) => p.id === ts.owner);
              const sel = h.selected === t.id || h.target === t.id;
              const marked = h.attackable.has(t.id) || h.reachable.has(t.id);
              const r = token / 2;
              const ring = (color: string, dash?: string) => (
                <circle cx={x} cy={y} r={r + 4 * px} fill="none" stroke={color} strokeWidth={2} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
              );
              return (
                <g key={t.id} data-territory={t.id} role="button" tabIndex={0} className="cursor-pointer outline-none"
                  aria-label={`${t.name}, ${owner?.name ?? 'nessuno'}, ${ts.troops} armate${h.attackable.has(t.id) ? ', attaccabile' : ''}${sel ? ', selezionato' : ''}`}
                  onFocus={() => setHover(t.id)} onBlur={() => setHover(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onTap(t.id);
                    }
                  }}>
                  {h.sources.has(t.id) && ring('#fef3c7', '3 3')}
                  {marked && ring(h.attackable.has(t.id) ? '#b91c1c' : '#15803d', '4 3')}
                  <circle cx={x} cy={y + 1.5 * px} r={r} fill="#020617" opacity={0.3} />
                  {sel && ring('#0f172a')}
                  <circle data-token cx={x} cy={y} r={r - 1.25 * px} fill="#ffffff" stroke={owner ? softOf(owner.color) : NEUTRAL}
                    strokeWidth={3 * px} />
                  <circle cx={x} cy={y} r={r} fill="none" stroke={BORDER} strokeOpacity={0.45} strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
                  <PopText value={ts.troops} x={x} y={y + token * 0.18} textAnchor="middle" fontFamily="Barlow" fontWeight={700}
                    fontSize={token * (ts.troops > 99 ? 0.38 : 0.5)} fill="#0b1220" style={{ fontVariantNumeric: 'tabular-nums' }} />
                </g>
              );
            })}
          </g>
          {wraps && <use href="#world-base" x={W} pointerEvents="none" />}
          {strike && frame && <BattleFx strike={strike} frame={frame} k={view.k} token={token} />}
        </g>
      </svg>
      {tips.map((id) => {
        const t = TERRITORY_BY_ID[id];
        const c = CONTINENT_BY_ID[t.continent];
        const ts = state.territories[id];
        const owner = state.players.find((p) => p.id === ts.owner);
        return (
          <div key={id} role="tooltip" className="glass pointer-events-none absolute z-[5] -translate-x-1/2 -translate-y-full whitespace-nowrap !rounded-xl px-2.5 py-1 text-center leading-tight"
            style={{ left: view.x + LABELS[id][0] * view.k, top: view.y + LABELS[id][1] * view.k - (token * view.k) / 2 - 8 }}>
            <strong className="block text-sm">{t.name}</strong>
            <span className="block text-[11px] text-muted">{owner?.name}, {ts.troops} armate · {c.name} +{c.bonus}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Un filo chiaro lungo le coste stacca le terre dall'oceano */
const Shores = memo(function Shores() {
  return (
    <g pointerEvents="none" fill="none" stroke="#ffffff" strokeOpacity={0.28} strokeLinejoin="round">
      {TERRITORIES.map((t) => <path key={t.id} d={PATHS[t.id]} strokeWidth={4} vectorEffect="non-scaling-stroke" />)}
    </g>
  );
});

/** Rotte marittime: tratteggio chiaro e discreto */
const SeaRoutes = memo(function SeaRoutes() {
  return (
    <g pointerEvents="none" fill="none" stroke="#ffffff" strokeOpacity={0.7} strokeLinecap="round">
      {LINKS.filter((l) => l.kind === 'sea').map((l) => {
        const [ax, ay] = LABELS[l.a];
        const [bx, by] = LABELS[l.b];
        const line = { strokeWidth: 1.2, strokeDasharray: '4 4', vectorEffect: 'non-scaling-stroke' as const };
        if (WRAPS.has(`${l.a}|${l.b}`)) {
          const [wx, wy] = ax < bx ? [ax, ay] : [bx, by];
          const [ex, ey] = ax < bx ? [bx, by] : [ax, ay];
          return (
            <g key={l.a + l.b}>
              <line className="sea-route" x1={wx} y1={wy} x2={0} y2={wy - 30} {...line} />
              <line className="sea-route" x1={ex} y1={ey} x2={W} y2={ey - 30} {...line} />
            </g>
          );
        }
        const mx = (ax + bx) / 2 - (by - ay) * 0.12;
        const my = (ay + by) / 2 + (bx - ax) * 0.12;
        return <path key={l.a + l.b} className="sea-route" d={`M${ax} ${ay}Q${mx} ${my} ${bx} ${by}`} {...line} />;
      })}
    </g>
  );
});

/** Numero sul gettone con un piccolo pop quando cambia (mai al primo disegno) */
function PopText({ value, ...props }: { value: number } & SVGProps<SVGTextElement>) {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) setChanged(true);
  return <text key={value} {...props} className={changed ? 'anim-pop' : undefined}>{value}</text>;
}

/** Contorni dei contendenti, arco tratteggiato luminoso e flash quando cambiano le armate */
function BattleFx({ strike, frame, k, token }: { strike: Strike; frame: BattleFrame; k: number; token: number }) {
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
  const gap = Math.min(token / 2 + 6 * px, len * 0.3);
  const x0 = ax + ux * gap;
  const y0 = ay + uy * gap;
  const x1 = bx - ux * gap;
  const y1 = by - uy * gap;
  const lift = len * 0.22;
  const cx = (x0 + x1) / 2 + uy * lift * (ux >= 0 ? 1 : -1);
  const cy = (y0 + y1) / 2 - Math.abs(ux) * lift;
  const d = `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`;
  const angle = Math.atan2(y1 - cy, x1 - cx);

  const side = (id: string, dx: number, flash: boolean) => (
    <g transform={`translate(${dx} 0)`}>
      {flash && <path key={strike.key} d={PATHS[id]} fill={strike.conquered && id === strike.to ? '#fde68a' : '#ffffff'} className="anim-hit" />}
      <path d={PATHS[id]} fill="none" stroke="#ffffff" strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        style={{ filter: `drop-shadow(0 0 ${4 * px}px #ffffff)` }} />
    </g>
  );
  const counterFlash = (x: number, y: number) => (
    <circle cx={x} cy={y} r={token * 0.55} fill="none" stroke="#ffffff" strokeWidth={3} vectorEffect="non-scaling-stroke" className="anim-counter"
      style={{ transformOrigin: `${x}px ${y}px` }} />
  );
  const hitFrom = strike.applied && strike.attackerLosses > 0;
  const hitTo = strike.applied && (strike.defenderLosses > 0 || strike.conquered);

  return (
    <g pointerEvents="none" data-testid="battle-fx">
      {side(strike.from, shift.from, hitFrom)}
      {side(strike.to, shift.to, hitTo)}
      <g>
        <path d={d} fill="none" stroke="#ffffff" strokeOpacity={0.3} strokeWidth={7} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="#0f172a" strokeOpacity={0.55} strokeWidth={3.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path data-testid="attack-arc" d={d} fill="none" stroke="#ffffff" strokeWidth={2} strokeDasharray="7 5" strokeLinecap="round"
          vectorEffect="non-scaling-stroke" className="anim-flow" />
        <path d={`M0 0L${-10 * px} ${-5 * px}L${-7 * px} 0L${-10 * px} ${5 * px}Z`} fill="#ffffff" stroke="#0f172a" strokeWidth={px}
          transform={`translate(${x1 + Math.cos(angle) * 4 * px} ${y1 + Math.sin(angle) * 4 * px}) rotate(${(angle * 180) / Math.PI})`} />
      </g>
      {hitFrom && counterFlash(ax, ay)}
      {hitTo && counterFlash(bx, by)}
    </g>
  );
}
