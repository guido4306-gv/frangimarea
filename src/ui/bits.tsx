import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';
import { sfx } from './../lib/sound.ts';

type Tone = 'primary' | 'secondary' | 'danger' | 'ghost' | 'good';

const TONES: Record<Tone, string> = {
  primary: 'bg-rust text-abyss hover:brightness-110',
  good: 'bg-kelp text-abyss hover:brightness-110',
  danger: 'bg-coral text-abyss hover:brightness-110',
  secondary: 'bg-plate text-foam hover:bg-line',
  ghost: 'bg-transparent text-mist hover:text-foam hover:bg-plate',
};

export function Button({ tone = 'secondary', icon, className = '', children, onClick, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; icon?: IconName }) {
  return (
    <button
      type="button"
      className={`notch inline-flex min-h-11 select-none items-center justify-center gap-2 px-4 py-2 text-[15px] font-bold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:active:translate-y-0 ${TONES[tone]} ${className}`}
      onClick={(e) => {
        sfx.tap();
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function IconButton({ name, label, onClick, className = '' }:
  { name: IconName; label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`relative grid h-11 w-11 shrink-0 place-items-center text-mist transition hover:bg-plate hover:text-foam ${className}`}>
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
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/65 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`anim-rise plate flex max-h-[88dvh] w-full flex-col outline-none ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}>
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <h2 className="m-0 flex-1 text-2xl font-extrabold">{title}</h2>
          {onClose && <IconButton name="close" label="Chiudi" onClick={onClose} />}
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }:
  { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <Button aria-label="Diminuisci" disabled={value <= min} onClick={() => onChange(clamp(value - 1))} className="w-11 !px-0"><Icon name="minus" /></Button>
      <output className="font-display w-12 text-center text-3xl font-extrabold tabular-nums">{value}</output>
      <Button aria-label="Aumenta" disabled={value >= max} onClick={() => onChange(clamp(value + 1))} className="w-11 !px-0"><Icon name="plus" /></Button>
      <Button tone="ghost" disabled={value >= max} onClick={() => onChange(max)} className="!px-2">Tutte</Button>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 text-mist" role="status">
      <svg width="56" height="56" viewBox="0 0 56 56" className="animate-spin">
        <circle cx="28" cy="28" r="22" fill="none" stroke="var(--color-line)" strokeWidth="5" />
        <path d="M28 6a22 22 0 0 1 22 22" fill="none" stroke="var(--color-brass)" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <span>{label}</span>
    </div>
  );
}
