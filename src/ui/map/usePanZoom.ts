import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { cubicBezier, viewForBox, type Box, type Insets, type View } from './focus.ts';

export type { View };

const MAX_ZOOM = 3.2;
const FOCUS_MS = 450;
const EASE = cubicBezier(0.22, 1, 0.36, 1);


/**
 * Zoom e pan con mouse, rotella, trackpad e pinch. Un tocco senza trascinamento
 * viene consegnato a onTap con il territorio colpito.
 */
export interface PanZoomOptions {
  /** zoom iniziale rispetto alla vista d'insieme (utile sugli schermi stretti) */
  boost: number;
  /** parti dello schermo coperte dall'HUD: di norma e durante una battaglia */
  inset: Insets;
  focusInset: Insets;
  /** zoom massimo in battaglia rispetto alla vista d'insieme */
  focusZoom: number;
}

export function usePanZoom(width: number, height: number, onTap: (id: string | null) => void, opts: PanZoomOptions) {
  const { boost, inset, focusInset, focusZoom } = opts;
  const ref = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const touched = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  // messa a fuoco di una battaglia: riquadro richiesto, vista da ripristinare, animazione in corso
  const focusBox = useRef<Box | null>(null);
  const saved = useRef<{ view: View; touched: boolean } | null>(null);
  const userMoved = useRef(false);
  const frame = useRef(0);
  const extraRight = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, target: null as string | null, multi: false });

  const fitScale = size.w ? Math.min(size.w / width, size.h / height) : 1;

  const clamp = useCallback(
    (v: View): View => {
      if (!size.w) return v;
      const k = Math.max(fitScale * Math.min(1, boost), Math.min(Math.max(MAX_ZOOM, fitScale * 4), v.k));
      // margine generoso: ogni angolo della carta si può portare fuori da sotto l'HUD
      const axis = (pos: number, content: number, box: number) => {
        const slack = box * 0.22;
        return Math.min(Math.max(0, box - content) + slack, Math.max(Math.min(0, box - content) - slack, pos));
      };
      return { k, x: axis(v.x, (width + extraRight.current) * k, size.w), y: axis(v.y, height * k, size.h) };
    },
    [size, fitScale, width, height, boost],
  );

  /** Vista di partenza, centrata nella parte scoperta; la stessa a cui si torna dopo una battaglia */
  const home = useCallback((): View => {
    const k = fitScale * boost;
    const x = inset.left + (size.w - inset.left - inset.right - width * k) / 2;
    const y = inset.top + (size.h - inset.top - inset.bottom - height * k) / 2;
    return clamp({ x, y, k });
  }, [clamp, fitScale, boost, size, width, height, inset.top, inset.right, inset.bottom, inset.left]);

  const reset = useCallback(() => {
    touched.current = false;
    setView(home());
  }, [home]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const animateTo = useCallback(
    (target: View, ms: number) => {
      cancelAnimationFrame(frame.current);
      const start = viewRef.current;
      if (!size.w || ms <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setView(target);
      // si interpola il punto della carta al centro e lo zoom in scala logaritmica
      const c0 = { x: (size.w / 2 - start.x) / start.k, y: (size.h / 2 - start.y) / start.k };
      const c1 = { x: (size.w / 2 - target.x) / target.k, y: (size.h / 2 - target.y) / target.k };
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - t0) / ms));
        const e = EASE(p);
        const k = start.k * (target.k / start.k) ** e;
        setView({ k, x: size.w / 2 - (c0.x + (c1.x - c0.x) * e) * k, y: size.h / 2 - (c0.y + (c1.y - c0.y) * e) * k });
        if (p < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [size],
  );

  const viewFor = useCallback(
    (b: Box) => viewForBox(b, size.w, size.h, fitScale, fitScale * focusZoom, focusInset),
    [size, fitScale, focusZoom, focusInset.top, focusInset.right, focusInset.bottom, focusInset.left],
  );

  /** Inquadra un riquadro; con null torna alla vista di prima (se l'utente non si è mosso nel frattempo) */
  const focus = useCallback(
    (box: Box | null) => {
      if (box) {
        if (!focusBox.current) saved.current = { view: viewRef.current, touched: touched.current };
        focusBox.current = box;
        extraRight.current = Math.max(0, box.x1 - width);
        userMoved.current = false;
        if (size.w) animateTo(viewFor(box), FOCUS_MS);
        return;
      }
      if (!focusBox.current) return;
      focusBox.current = null;
      extraRight.current = 0;
      const back = saved.current;
      if (!back || userMoved.current) return;
      touched.current = back.touched;
      animateTo(back.touched ? back.view : home(), FOCUS_MS);
    },
    [size, width, animateTo, viewFor, home],
  );

  /** L'utente prende il comando: si interrompe l'animazione */
  const takeOver = () => {
    cancelAnimationFrame(frame.current);
    userMoved.current = true;
    touched.current = true;
  };

  // solo se cambia la finestra: i comandi sono in sovrimpressione e non ridimensionano la carta
  useEffect(() => {
    if (focusBox.current && !userMoved.current) setView(viewFor(focusBox.current));
    else if (!touched.current) reset();
    else setView((v) => clamp(v));
  }, [reset, clamp, viewFor]);

  const zoomAt = useCallback(
    (factor: number, cx = size.w / 2, cy = size.h / 2) => {
      takeOver();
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
      takeOver();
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

  const recenter = useCallback(() => {
    cancelAnimationFrame(frame.current);
    userMoved.current = true;
    reset();
  }, [reset]);

  return { ref, view, handlers, zoomAt, reset: recenter, focus, ready: size.w > 0 };
}
