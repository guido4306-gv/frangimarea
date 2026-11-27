import { useSyncExternalStore } from 'react';

export type ToastTone = 'info' | 'good' | 'danger' | 'tide';
interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(text: string, tone: ToastTone = 'info') {
  if (toasts.some((t) => t.text === text)) return;
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, text, tone }];
  emit();
  window.setTimeout(() => dismiss(id), tone === 'danger' ? 4500 : 3200);
}

const EDGE: Record<ToastTone, string> = {
  info: 'border-mist',
  good: 'border-kelp',
  danger: 'border-coral',
  tide: 'border-tide',
};

export function Toasts() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[38%] z-50 flex flex-col items-center gap-1.5 px-3 sm:top-24 [&>*:nth-last-child(n+3)]:hidden sm:[&>*]:!block" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`anim-rise max-w-md border-l-4 bg-plate/95 px-3 py-1.5 text-sm shadow-lg shadow-black/40 ${EDGE[t.tone]}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
