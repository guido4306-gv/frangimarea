import { LINKS, TERRITORIES } from '../../engine/index.ts';
import type { RegionId } from '../../engine/index.ts';

// Coordinate della carta in orientamento orizzontale (1200x880). In verticale (telefono)
// si scambiano x e y: la topologia dei collegamenti resta identica, senza incroci nuovi.

export interface Pt {
  x: number;
  y: number;
}

export const NODE_R = 46;

const LANDSCAPE: Record<string, [number, number]> = {
  cg1: [430, 90], cg2: [470, 200], cg3: [600, 105], cg4: [645, 228],
  mr1: [150, 180], mr2: [165, 320], mr3: [305, 420], mr4: [150, 470], mr5: [300, 262],
  cf1: [570, 432], cf2: [450, 428], cf3: [625, 342], cf4: [622, 540],
  gp1: [800, 252], gp2: [862, 362], gp3: [962, 298], gp4: [1085, 322], gp5: [902, 500],
  av1: [228, 650], av2: [372, 640], av3: [430, 755], av4: [578, 805],
  cs1: [1042, 640], cs2: [868, 628], cs3: [832, 735], cs4: [975, 822],
};

export const REGION_COLOR: Record<RegionId, string> = {
  CG: '#a9d8f0',
  MR: '#d98a5b',
  CF: '#f0685a',
  GP: '#7fd08a',
  AV: '#6fe0dc',
  CS: '#9d93ee',
};

/** Collegamenti che "girano" intorno alla carta: disegnati come due tronconi con etichetta */
export const WRAP_LINKS: Record<string, [Pt, Pt]> = {
  // direzione del troncone per (a, b), in coordinate orizzontali
  'cs4|mr1': [{ x: 1, y: 0.15 }, { x: -1, y: -0.2 }],
  'cg3|av2': [{ x: 1, y: -0.25 }, { x: 0, y: -1 }],
};

export interface Layout {
  width: number;
  height: number;
  pos: Record<string, Pt>;
  portrait: boolean;
  dir: (p: Pt) => Pt;
}

export function makeLayout(portrait: boolean): Layout {
  const dir = (p: Pt) => (portrait ? { x: p.y, y: p.x } : p);
  const pos = Object.fromEntries(Object.entries(LANDSCAPE).map(([id, [x, y]]) => [id, dir({ x, y })]));
  return { width: portrait ? 900 : 1200, height: portrait ? 1200 : 900, pos, portrait, dir };
}

/** Profilo costiero irregolare ma deterministico per ogni territorio */
export function coastPath(id: string, c: Pt, r = NODE_R): string {
  let seed = 7;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = 11;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
    const k = r * (0.88 + rnd() * 0.3);
    return { x: c.x + Math.cos(a) * k, y: c.y + Math.sin(a) * k };
  });
  const mid = (p: Pt, q: Pt) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const f = (v: number) => v.toFixed(1);
  let m = mid(pts[n - 1], pts[0]);
  let d = `M${f(m.x)} ${f(m.y)}`;
  for (let i = 0; i < n; i++) {
    m = mid(pts[i], pts[(i + 1) % n]);
    d += `Q${f(pts[i].x)} ${f(pts[i].y)} ${f(m.x)} ${f(m.y)}`;
  }
  return d + 'Z';
}

export const MAP_TERRITORIES = TERRITORIES;
export const MAP_LINKS = LINKS;
