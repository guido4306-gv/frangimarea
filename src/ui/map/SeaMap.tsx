import { memo, useMemo, useState, useEffect } from 'react';
import { REGIONS, TERRITORIES_BY_REGION, TERRITORY_BY_ID, tideOf, ownsSpecial } from '../../engine/index.ts';
import type { GameState, Link } from '../../engine/index.ts';
import { coastPath, makeLayout, MAP_LINKS, MAP_TERRITORIES, NODE_R, REGION_COLOR, WRAP_LINKS, type Layout, type Pt } from './layout.ts';
import { usePanZoom } from './usePanZoom.ts';
import type { Highlights } from '../../game/highlights.ts';
import { PATHS, sigilPath } from '../icons.tsx';
import { IconButton } from '../bits.tsx';

export interface Strike {
  key: number;
  from: string;
  to: string;
  conquered: boolean;
}

interface Props {
  state: GameState;
  me: string;
  highlights: Highlights;
  strike: Strike | null;
  onTap: (id: string | null) => void;
}

function useOrientation() {
  const query = '(max-aspect-ratio: 1/1)';
  const [portrait, setPortrait] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setPortrait(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return portrait;
}

export function SeaMap({ state, me, highlights, strike, onTap }: Props) {
  const portrait = useOrientation();
  const layout = useMemo(() => makeLayout(portrait), [portrait]);
  const { ref, view, handlers, zoomAt, reset } = usePanZoom(layout.width, layout.height, onTap);
  const tide = tideOf(state);
  const lighthouse = state.players.some((p) => p.id === me) && ownsSpecial(state, me, 'faro') > 0;
  const secret = state.turn.secretRoute && state.players[state.currentSeat]?.id === me;
  const showNames = view.k * 17 >= 8.5;

  return (
    <div className="relative h-full w-full overflow-hidden transition-colors duration-[1800ms]"
      style={{ background: tide === 'alta' ? '#0d3a52' : tide === 'bassa' ? '#12383a' : '#0b2733' }}>
      <svg ref={ref} className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}
        role="application" aria-label="Mappa di Pangea Sommersa. Trascina per spostarti, usa rotella o due dita per lo zoom.">
        <defs>
          <pattern id="contours" width="220" height="160" patternUnits="userSpaceOnUse">
            <path d="M0 40C40 12 80 70 130 44s70-12 90-4M0 108c50 26 90-30 140-6s60 8 80 6" fill="none" stroke="#4fc3e8" strokeOpacity=".13" strokeWidth="1.5" />
            <text x="62" y="88" fill="#9fc2c1" fillOpacity=".22" fontSize="11">{tide === 'alta' ? '41' : tide === 'bassa' ? '6' : '23'}</text>
          </pattern>
          <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
            <path d="M0 0 10 5 0 10z" fill="#ff5d68" />
          </marker>
        </defs>
        <g className="anim-swell">
          <rect x="-1000" y="-1000" width="4000" height="4000" fill="url(#contours)" />
        </g>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <Shelves layout={layout} />
          {MAP_LINKS.map((l) => (
            <Route key={`${l.a}-${l.b}`} link={l} layout={layout}
              open={l.kind === 'land' || secret || (l.kind === 'sea' ? tide !== 'alta' || lighthouse : tide === 'bassa')}
              special={l.kind === 'sea' && tide === 'alta' && (lighthouse || secret)} />
          ))}
          {MAP_TERRITORIES.map((t) => (
            <TerritoryNode key={t.id} id={t.id} c={layout.pos[t.id]} state={state} h={highlights} showName={showNames} scale={view.k} onTap={onTap} />
          ))}
          {strike && <StrikeArrow key={strike.key} strike={strike} layout={layout} />}
          <RegionLabels layout={layout} />
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex flex-col bg-deep/90">
        <IconButton name="plus" label="Ingrandisci" onClick={() => zoomAt(1.35)} />
        <IconButton name="minus" label="Rimpicciolisci" onClick={() => zoomAt(1 / 1.35)} />
        <IconButton name="fit" label="Mostra tutta la mappa" onClick={reset} />
      </div>
    </div>
  );
}

const Shelves = memo(function Shelves({ layout }: { layout: Layout }) {
  return (
    <>
      {REGIONS.map((r) => (
        <g key={r.id} opacity={0.17} fill={REGION_COLOR[r.id]} stroke={REGION_COLOR[r.id]}>
          {MAP_LINKS.filter((l) => TERRITORY_BY_ID[l.a].region === r.id && TERRITORY_BY_ID[l.b].region === r.id && l.kind === 'land').map((l) => (
            <line key={l.a + l.b} x1={layout.pos[l.a].x} y1={layout.pos[l.a].y} x2={layout.pos[l.b].x} y2={layout.pos[l.b].y} strokeWidth={96} strokeLinecap="round" />
          ))}
          {TERRITORIES_BY_REGION[r.id].map((t) => (
            <circle key={t} cx={layout.pos[t].x} cy={layout.pos[t].y} r={72} stroke="none" />
          ))}
        </g>
      ))}
    </>
  );
});

const LABEL_AT: Record<string, { l: Pt; p: Pt }> = {
  CG: { l: { x: 520, y: 28 }, p: { x: 130, y: 345 } },
  MR: { l: { x: 150, y: 90 }, p: { x: 540, y: 80 } },
  CF: { l: { x: 735, y: 470 }, p: { x: 590, y: 505 } },
  GP: { l: { x: 960, y: 200 }, p: { x: 160, y: 1075 } },
  AV: { l: { x: 285, y: 862 }, p: { x: 790, y: 190 } },
  CS: { l: { x: 1075, y: 735 }, p: { x: 770, y: 1105 } },
};

function RegionLabels({ layout }: { layout: Layout }) {
  return (
    <g pointerEvents="none" textAnchor="middle" className="font-display">
      {REGIONS.map((r) => {
        const at = layout.portrait ? LABEL_AT[r.id].p : LABEL_AT[r.id].l;
        return (
          <text key={r.id} x={at.x} y={at.y} fill={REGION_COLOR[r.id]} fontSize={27} fontWeight={800}
            stroke="#0b2733" strokeWidth={6} paintOrder="stroke">
            {r.name} +{r.bonus}
          </text>
        );
      })}
    </g>
  );
}

function Route({ link, layout, open, special }: { link: Link; layout: Layout; open: boolean; special: boolean }) {
  const a = layout.pos[link.a];
  const b = layout.pos[link.b];
  const wrap = WRAP_LINKS[`${link.a}|${link.b}`];
  const color = link.kind === 'land' ? '#d9c79a' : link.kind === 'sea' ? (open ? '#4fc3e8' : '#ff5d68') : open ? '#f2c352' : '#6c8f93';
  const style =
    link.kind === 'land'
      ? { strokeWidth: 8, strokeOpacity: 0.75 }
      : link.kind === 'sea'
        ? { strokeWidth: 4, strokeDasharray: open ? '14 10' : '3 13', strokeOpacity: open ? 0.95 : 0.55 }
        : { strokeWidth: open ? 9 : 5, strokeDasharray: '1 15', strokeOpacity: open ? 1 : 0.55 };
  const anim = open && link.kind === 'sea' ? 'anim-march-slow' : open && link.kind === 'ford' ? 'anim-pulse-ring' : '';

  if (wrap) {
    const ends = [
      { at: a, dir: layout.dir(wrap[0]), other: link.b },
      { at: b, dir: layout.dir(wrap[1]), other: link.a },
    ];
    return (
      <g pointerEvents="none">
        {ends.map(({ at, dir, other }) => {
          const n = Math.hypot(dir.x, dir.y);
          const u = { x: dir.x / n, y: dir.y / n };
          const from = { x: at.x + u.x * (NODE_R - 6), y: at.y + u.y * (NODE_R - 6) };
          const to = { x: at.x + u.x * (NODE_R + 50), y: at.y + u.y * (NODE_R + 50) };
          return (
            <g key={other}>
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={color} strokeLinecap="round" className={anim} {...style} />
              <text x={to.x} y={to.y + (u.y < -0.5 ? -8 : 22)} textAnchor={u.x > 0.5 ? 'end' : u.x < -0.5 ? 'start' : 'middle'}
                fontSize={17} fill={color} stroke="#0b2733" strokeWidth={4} paintOrder="stroke">
                per {TERRITORY_BY_ID[other].name}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // le rotte d'acqua hanno una leggera curvatura per distinguersi dalle strade
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const bend = link.kind === 'land' ? 0 : 0.07;
  const c = { x: mx - (b.y - a.y) * bend, y: my + (b.x - a.x) * bend };
  const d = `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`;
  const mid = { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
  return (
    <g pointerEvents="none" fill="none">
      {special && <path d={d} stroke="#f2c352" strokeWidth={10} strokeOpacity={0.3} />}
      <path d={d} stroke={color} strokeLinecap="round" className={anim} {...style} />
      {link.kind === 'sea' && !open && (
        <path d={`M${mid.x - 8} ${mid.y - 8}l16 16m0-16l-16 16`} stroke="#ff5d68" strokeWidth={5} strokeLinecap="round" />
      )}
    </g>
  );
}

interface NodeProps {
  id: string;
  c: Pt;
  state: GameState;
  h: Highlights;
  showName: boolean;
  scale: number;
  onTap: (id: string) => void;
}

function TerritoryNode({ id, c, state, h, showName, scale, onTap }: NodeProps) {
  const t = TERRITORY_BY_ID[id];
  const ts = state.territories[id];
  const owner = state.players.find((p) => p.id === ts.owner);
  const color = owner?.color ?? '#5d8087';
  const path = coastPath(id, c);
  const isSel = h.selected === id;
  const isTarget = h.target === id;
  const attackable = h.attackable.has(id);
  const reachable = h.reachable.has(id);
  const source = h.sources.has(id);
  const dimmed = h.selected !== null && !isSel && !isTarget && !attackable && !reachable;
  // il numero resta leggibile anche con la mappa rimpicciolita
  const numberSize = Math.min(40, Math.max(31, 14 / scale));

  return (
    <g data-territory={id} role="button" tabIndex={0} className="cursor-pointer outline-offset-4"
      aria-label={`${t.name}, ${owner?.name ?? 'libero'}, ${ts.troops} truppe${attackable ? ', attaccabile' : ''}${isSel ? ', selezionato' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap(id);
        }
      }}>
      <circle cx={c.x} cy={c.y} r={NODE_R + 10} fill="transparent" />
      {source && !isSel && <path d={coastPath(id, c, NODE_R + 8)} fill="none" stroke="#f2c352" strokeWidth={3} strokeOpacity={0.85} />}
      {h.threatened.has(id) && <circle cx={c.x} cy={c.y} r={NODE_R + 13} fill="none" stroke="#f2c352" strokeWidth={4} strokeDasharray="4 12" strokeLinecap="round" />}
      {attackable && <circle cx={c.x} cy={c.y} r={NODE_R + 11} fill="none" stroke="#ff5d68" strokeWidth={5} strokeDasharray="14 10" className="anim-march" />}
      {reachable && <circle cx={c.x} cy={c.y} r={NODE_R + 11} fill="none" stroke="#72d9ae" strokeWidth={5} strokeDasharray="14 10" className="anim-march" />}
      <path d={path} transform="translate(0 6)" fill="#04141b" fillOpacity={0.55} />
      <path d={path} fill={color} stroke="#0b2733" strokeWidth={3} style={{ transition: 'fill .7s, opacity .2s' }} opacity={dimmed ? 0.55 : 1} />
      <path d={coastPath(id, c, NODE_R - 8)} fill="none" stroke="#0b2733" strokeOpacity={0.28} strokeWidth={2} />
      {isSel && <path d={coastPath(id, c, NODE_R + 6)} fill="none" stroke="#ffffff" strokeWidth={6} className="anim-pulse-ring" />}
      {isTarget && <path d={coastPath(id, c, NODE_R + 6)} fill="none" stroke="#ff5d68" strokeWidth={7} />}

      {owner && (
        <path d={sigilPath(owner.avatar)} transform={`translate(${c.x - 11} ${c.y - 38}) scale(.92)`}
          fill="none" stroke="#0b2733" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      )}
      <text x={c.x} y={c.y + 6 + numberSize * 0.45} textAnchor="middle" className="font-display" fontWeight={900} fontSize={numberSize + 5} fill="#06202a">
        {ts.troops}
      </text>

      {t.special && (
        <g transform={`translate(${c.x + 20} ${c.y - 56})`}>
          <circle cx={15} cy={15} r={18} fill="#0b2733" stroke="#f2c352" strokeWidth={2.5} />
          <path d={PATHS[t.special]} transform="translate(3 3)" fill="none" stroke="#f2c352" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {ts.fortified && (
        <g transform={`translate(${c.x - 52} ${c.y - 56})`}>
          <circle cx={15} cy={15} r={18} fill="#0b2733" stroke="#e7f3ec" strokeWidth={2.5} />
          <path d={PATHS.shield} transform="translate(3 3)" fill="#e7f3ec" stroke="#e7f3ec" strokeWidth={1.5} />
        </g>
      )}
      {(showName || isSel || isTarget) && (
        <text x={c.x} y={c.y + NODE_R + 19} textAnchor="middle" fontSize={17} fontWeight={700} fill="#e7f3ec"
          stroke="#0b2733" strokeWidth={5} paintOrder="stroke" pointerEvents="none">
          {t.name}
        </text>
      )}
    </g>
  );
}

function StrikeArrow({ strike, layout }: { strike: Strike; layout: Layout }) {
  const a = layout.pos[strike.from];
  const b = layout.pos[strike.to];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const wraps = len > 520;
  return (
    <g pointerEvents="none">
      {!wraps && (
        <line x1={a.x + u.x * 40} y1={a.y + u.y * 40} x2={b.x - u.x * 52} y2={b.y - u.y * 52} stroke="#ff5d68" strokeWidth={11}
          strokeDasharray="18 6" strokeLinecap="round" markerEnd="url(#arrow)" className="anim-march" />
      )}
      <circle cx={b.x} cy={b.y} r={40} fill="none" stroke={strike.conquered ? '#f2c352' : '#ff5d68'} strokeWidth={8} className="anim-burst" />
      <path d={coastPath(strike.to, b)} fill={strike.conquered ? '#fff6d5' : '#ff5d68'} className="anim-flash" />
    </g>
  );
}
