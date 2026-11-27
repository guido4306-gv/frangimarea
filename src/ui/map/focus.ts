import { LABELS, WORLD_WIDTH } from './world.ts';

// Calcoli della telecamera. Si basano sui segnaposto dei territori: inquadratura stabile e moderata.

/** Riquadro in coordinate della carta */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface BattleFrame {
  box: Box;
  /** spostamento orizzontale di ciascun territorio: ≠ 0 quando si attraversa il bordo della carta */
  shift: { from: number; to: number };
}

/** Zoom in battaglia rispetto alla vista d'insieme del mondo */
export const BATTLE_ZOOM = { wide: 1.6, narrow: 2.9 };

/**
 * Riquadro che contiene attaccante e difensore. Se la rotta attraversa il bordo (Stretto di Bering)
 * il territorio occidentale viene preso nella copia affiancata della carta, così risultano vicini.
 */
export function battleFrame(from: string, to: string): BattleFrame {
  const [ax, ay] = LABELS[from];
  const [bx, by] = LABELS[to];
  const wraps = Math.abs(ax - bx) > WORLD_WIDTH / 2;
  const shift = { from: wraps && ax < bx ? WORLD_WIDTH : 0, to: wraps && bx < ax ? WORLD_WIDTH : 0 };
  const x1 = ax + shift.from;
  const x2 = bx + shift.to;
  return {
    shift,
    box: { x0: Math.min(x1, x2) - 90, y0: Math.min(ay, by) - 80, x1: Math.max(x1, x2) + 90, y1: Math.max(ay, by) + 80 },
  };
}

export interface View {
  x: number;
  y: number;
  k: number;
}

/** Margini dello schermo coperti dall'HUD, in pixel */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Vista per un riquadro: zoom moderato, mai oltre `maxK`, centrata nella parte di mappa scoperta */
export function viewForBox(box: Box, width: number, height: number, fit: number, maxK: number, inset: Insets): View {
  const w = Math.max(160, width - inset.left - inset.right);
  const h = Math.max(120, height - inset.top - inset.bottom);
  const needed = Math.min(w / (box.x1 - box.x0), h / (box.y1 - box.y0));
  const k = Math.max(fit * 0.9, Math.min(maxK, needed));
  return { k, x: inset.left + w / 2 - ((box.x0 + box.x1) / 2) * k, y: inset.top + h / 2 - ((box.y0 + box.y1) / 2) * k };
}

/** Curva di Bézier per le transizioni (come cubic-bezier in CSS) */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t ** 2 + t ** 3;
  return (x: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
