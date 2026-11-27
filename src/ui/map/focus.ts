import { LABELS, PATHS, WORLD_WIDTH } from './world.ts';

// Calcoli per inquadrare una battaglia. Non modificano la carta: leggono le sagome esistenti.

/** Riquadro in coordinate della carta */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const cache = new Map<string, Box>();

/** Riquadro della terra principale di un territorio (le isole sparse non allargano l'inquadratura) */
export function mainBox(id: string): Box {
  let box = cache.get(id);
  if (box) return box;
  let best = 0;
  for (const part of PATHS[id].split('M')) {
    const n = part.match(/-?\d+(\.\d+)?/g)?.map(Number);
    if (!n || n.length < 6) continue;
    const xs = n.filter((_, i) => i % 2 === 0);
    const ys = n.filter((_, i) => i % 2 === 1);
    const b = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    const area = (b.x1 - b.x0) * (b.y1 - b.y0);
    if (area > best) {
      best = area;
      box = b;
    }
  }
  const [x, y] = LABELS[id];
  box ??= { x0: x, y0: y, x1: x, y1: y };
  cache.set(id, box);
  return box;
}

export interface BattleFrame {
  box: Box;
  /** spostamento orizzontale di ciascun territorio: ≠ 0 quando si attraversa il bordo della carta */
  shift: { from: number; to: number };
}

/**
 * Riquadro che contiene attaccante e difensore. Se la rotta attraversa il bordo (Stretto di Bering)
 * il territorio occidentale viene preso nella copia affiancata della carta, così risultano vicini.
 */
export function battleFrame(from: string, to: string): BattleFrame {
  const [ax] = LABELS[from];
  const [bx] = LABELS[to];
  const wraps = Math.abs(ax - bx) > WORLD_WIDTH / 2;
  const shift = { from: wraps && ax < bx ? WORLD_WIDTH : 0, to: wraps && bx < ax ? WORLD_WIDTH : 0 };
  const parts = ([['from', from], ['to', to]] as const).map(([side, id]) => {
    const b = mainBox(id);
    const [x, y] = LABELS[id];
    const dx = shift[side];
    return { x0: Math.min(b.x0, x - 30) + dx, y0: Math.min(b.y0, y - 30), x1: Math.max(b.x1, x + 30) + dx, y1: Math.max(b.y1, y + 50) };
  });
  const pad = 28;
  return {
    shift,
    box: {
      x0: Math.min(parts[0].x0, parts[1].x0) - pad,
      y0: Math.min(parts[0].y0, parts[1].y0) - pad,
      x1: Math.max(parts[0].x1, parts[1].x1) + pad,
      y1: Math.max(parts[0].y1, parts[1].y1) + pad,
    },
  };
}
