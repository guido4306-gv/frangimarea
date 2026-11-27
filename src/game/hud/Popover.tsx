import { useEffect, useRef, type ReactNode } from 'react';

/** Menu a tendina: si chiude toccando fuori o con Esc */
export function Popover({ open, onOpenChange, button, children, panelClass }:
  { open: boolean; onOpenChange: (open: boolean) => void; button: ReactNode; children: ReactNode; panelClass: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const change = useRef(onOpenChange);
  change.current = onOpenChange;
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && change.current(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && change.current(false);
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="pointer-events-auto relative">
      {button}
      {open && <div className={`anim-rise glass scroll-thin absolute z-30 overflow-y-auto p-3 ${panelClass}`}>{children}</div>}
    </div>
  );
}
