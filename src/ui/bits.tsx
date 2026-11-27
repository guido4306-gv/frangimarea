import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';
import { sfx } from '../lib/sound.ts';

type Tone = 'primary' | 'secondary' | 'danger' | 'ghost' | 'good';

const TONES: Record<Tone, string> = {
  primary: 'tactile bg-gradient-to-b from-[#ffd36b] to-[#f0a21c] text-[#231600] [--edge:#9a6208]',
  good: 'tactile bg-gradient-to-b from-[#52eda0] to-[#18b567] text-[#032314] [--edge:#0b6b3c]',
  danger: 'tactile bg-gradient-to-b from-[#ff6676] to-[#d71f38] text-white [--edge:#7e0d1e]',
  secondary: 'tactile bg-raise text-ink',
  ghost: 'bg-transparent text-muted transition hover:bg-white/10 hover:text-ink active:scale-95 disabled:opacity-35',
};

export function Button({ tone = 'secondary', icon, className = '', children, onClick, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; icon?: IconName }) {
  return (
    <button type="button"
      className={`inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] font-semibold disabled:cursor-not-allowed ${TONES[tone]} ${className}`}
      onClick={(e) => {
        sfx.tap();
        onClick?.(e);
      }}
      {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function IconButton({ name, label, onClick, className = '' }: { name: IconName; label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-ink active:scale-90 ${className}`}>
      <Icon name={name} size={22} />
    </button>
  );
}

export function Modal({ title, onClose, children, footer, wide }:
  { title: string; onClose?: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current?.();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#050912]/70 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`anim-rise flex max-h-[90dvh] w-full flex-col satin rounded-t-2xl border border-line outline-none sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}>
        <header className="flex items-center gap-3 border-b border-line py-2 pl-5 pr-2">
          <h2 className="m-0 flex-1 text-2xl font-bold">{title}</h2>
          {onClose && <IconButton name="close" label="Chiudi" onClick={onClose} />}
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <Button aria-label="Diminuisci" disabled={value <= min} onClick={() => onChange(clamp(value - 1))} className="w-11 !px-0"><Icon name="minus" /></Button>
      <output className="font-display w-12 text-center text-3xl font-bold tabular-nums">{value}</output>
      <Button aria-label="Aumenta" disabled={value >= max} onClick={() => onChange(clamp(value + 1))} className="w-11 !px-0"><Icon name="plus" /></Button>
      <Button tone="ghost" disabled={value >= max} onClick={() => onChange(max)} className="!px-2">Tutte</Button>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 text-muted" role="status">
      <svg width="48" height="48" viewBox="0 0 48 48" className="animate-spin">
        <circle cx="24" cy="24" r="19" fill="none" stroke="var(--color-line)" strokeWidth="5" />
        <path d="M24 5a19 19 0 0 1 19 19" fill="none" stroke="var(--color-brass)" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <span>{label}</span>
    </div>
  );
}
