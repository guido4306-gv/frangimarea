import { useSyncExternalStore } from 'react';

export type ToastTone = 'info' | 'good' | 'danger';
interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

export type BannerTone = 'gold' | 'green' | 'red';
interface Banner {
  id: number;
  title: string;
  text: string;
  tone: BannerTone;
  ms: number;
}

let toasts: Toast[] = [];
let banners: Banner[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(text: string, tone: ToastTone = 'info') {
  if (toasts.some((t) => t.text === text)) return;
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, text, tone }];
  emit();
  window.setTimeout(() => dismiss(id), tone === 'danger' ? 4500 : 3000);
}

function nextBanner() {
  window.setTimeout(() => {
    banners = banners.slice(1);
    emit();
    if (banners.length) nextBanner();
  }, banners[0].ms);
}

/** Annuncio grande per gli eventi chiave; più annunci vengono mostrati uno alla volta */
export function banner(title: string, text: string, tone: BannerTone = 'gold', ms = 2200) {
  if (banners.some((b) => b.title === title && b.text === text)) return;
  banners = [...banners.slice(0, 3), { id: nextId++, title, text, tone, ms }];
  emit();
  if (banners.length === 1) nextBanner();
}

const EDGE: Record<ToastTone, string> = { info: 'border-brass', good: 'border-ok', danger: 'border-alarm' };
const BANNER: Record<BannerTone, string> = {
  gold: 'from-[#ffd36b] to-[#ee9a12] text-[#241700] shadow-[0_0_34px_rgb(255_194_71/0.65)]',
  green: 'from-[#5cf0a8] to-[#14a85f] text-[#032314] shadow-[0_0_34px_rgb(62_224_143/0.6)]',
  red: 'from-[#ff6b7a] to-[#c3152f] text-white shadow-[0_0_34px_rgb(255_77_97/0.6)]',
};

export function Toasts() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  const queue = useSyncExternalStore(subscribe, () => banners);
  const current = queue[0];
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[7.75rem] z-50 lg:top-[4.75rem] flex flex-col items-center gap-2 px-3" aria-live="polite">
      {current && (
        <div key={current.id} data-testid="banner" style={{ animationDuration: `${current.ms}ms` }} className={`anim-banner rounded-2xl border border-white/40 bg-gradient-to-b px-5 py-1 text-center ${BANNER[current.tone]}`}>
          <strong className="font-display block text-2xl font-bold leading-tight sm:text-3xl">{current.title}</strong>
          <span className="block text-xs font-semibold sm:text-sm">{current.text}</span>
        </div>
      )}
      <div className="flex flex-col items-center gap-1.5 [&>*:nth-last-child(n+3)]:hidden sm:[&>*]:!block">
        {list.map((t) => (
          <div key={t.id} className={`anim-rise satin max-w-md rounded-xl border-l-4 px-3 py-1.5 text-sm font-semibold ${EDGE[t.tone]}`}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}
