import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export interface View {
  x: number;
  y: number;
  k: number;
}

const MAX_ZOOM = 3.2;

/**
 * Zoom e pan con mouse, rotella, trackpad e pinch. Un tocco senza trascinamento
 * viene consegnato a onTap con il territorio colpito.
 */
/** `boost` = zoom iniziale rispetto alla vista d'insieme (utile sugli schermi stretti) */
export function usePanZoom(width: number, height: number, onTap: (id: string | null) => void, boost = 1) {
  const ref = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const touched = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, target: null as string | null, multi: false });

  const fitScale = size.w ? Math.min(size.w / width, size.h / height) : 1;

  const clamp = useCallback(
    (v: View): View => {
      if (!size.w) return v;
      const k = Math.max(fitScale, Math.min(Math.max(MAX_ZOOM, fitScale * 4), v.k));
      const axis = (pos: number, content: number, box: number) => {
        if (content <= box) return (box - content) / 2;
        const slack = box * 0.12;
        return Math.min(slack, Math.max(box - content - slack, pos));
      };
      return { k, x: axis(v.x, width * k, size.w), y: axis(v.y, height * k, size.h) };
    },
    [size, fitScale, width, height],
  );

  const reset = useCallback(() => {
    touched.current = false;
    const k = fitScale * boost;
    setView(clamp({ x: (size.w - width * k) / 2, y: (size.h - height * k) / 2, k }));
  }, [clamp, fitScale, boost, size, width, height]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // quando cambia lo spazio disponibile: riadatta, a meno che l'utente non abbia già zoomato
  useEffect(() => {
    if (!touched.current) reset();
    else setView((v) => clamp(v));
  }, [reset, clamp]);

  const zoomAt = useCallback(
    (factor: number, cx = size.w / 2, cy = size.h / 2) => {
      touched.current = true;
      setView((v) => {
        const k = clamp({ ...v, k: v.k * factor }).k;
        return clamp({ k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k });
      });
    },
    [clamp, size],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoomAt]);

  const local = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const handlers = {
    onPointerDown(e: ReactPointerEvent) {
      if (e.button !== 0) return;
      pointers.current.set(e.pointerId, local(e));
      if (pointers.current.size === 1) {
        const hit = (e.target as Element).closest('[data-territory]');
        gesture.current = { moved: 0, target: hit?.getAttribute('data-territory') ?? null, multi: false };
      } else gesture.current.multi = true;
    },
    onPointerMove(e: ReactPointerEvent) {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      const next = local(e);
      const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      pointers.current.set(e.pointerId, next);
      gesture.current.moved += Math.hypot(next.x - prev.x, next.y - prev.y);
      if (gesture.current.moved < 6 && !gesture.current.multi) return;
      touched.current = true;
      // cattura solo quando è davvero un trascinamento
      if (!ref.current!.hasPointerCapture(e.pointerId)) ref.current!.setPointerCapture(e.pointerId);
      if (others.length) {
        const o = others[0];
        const before = Math.hypot(prev.x - o.x, prev.y - o.y);
        const after = Math.hypot(next.x - o.x, next.y - o.y);
        const cx = (next.x + o.x) / 2;
        const cy = (next.y + o.y) / 2;
        setView((v) => {
          const k = clamp({ ...v, k: v.k * (before > 0 ? after / before : 1) }).k;
          return clamp({
            k,
            x: cx - ((cx - v.x) / v.k) * k + (next.x - prev.x) / 2,
            y: cy - ((cy - v.y) / v.k) * k + (next.y - prev.y) / 2,
          });
        });
      } else {
        setView((v) => clamp({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }));
      }
    },
    onPointerUp(e: ReactPointerEvent) {
      if (!pointers.current.delete(e.pointerId)) return;
      const g = gesture.current;
      if (pointers.current.size === 0 && !g.multi && g.moved < 6) onTap(g.target);
    },
    onPointerCancel(e: ReactPointerEvent) {
      pointers.current.delete(e.pointerId);
    },
  };

  return { ref, view, handlers, zoomAt, reset };
}
