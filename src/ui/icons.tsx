import { softOf } from '../lib/info.ts';
// Icone disegnate a mano su griglia 24x24.

export const PATHS = {
  sword: 'M14.5 17.5 4 7V3h4l10.5 10.5M13 19l6-6M16 16l4 4M18 22l4-4',
  move: 'M4 12h15M13 6l6 6-6 6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  cards: 'M8 3h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 6v13a2 2 0 0 0 2 2h10',
  scroll: 'M6 3h12v15a3 3 0 0 1-3 3H6M6 3a2 2 0 0 0-2 2v2h4V5a2 2 0 0 0-2-2zM8 7v12a2 2 0 0 1-4 0v-2h8M11 8h4M11 12h4',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 1v5M12 18v5M1 12h5M18 12h5',
  players: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.5a4 4 0 0 1 0 7.5M18 14c2.5 1 4 3.5 4 7',
  book: 'M3 5c3-2 6-2 9 0 3-2 6-2 9 0v14c-3-2-6-2-9 0-3-2-6-2-9 0zM12 5v14',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9c1.5 1.5 1.5 4.5 0 6M19 6c3 3 3 9 0 12',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  home: 'M3 11l9-8 9 8M6 9v12h12V9',
  link: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.5-5.5l-1.5 1.5M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.5 5.5l1.5-1.5',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  check: 'M4 12.5l5 5L20 6.5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l4 2',
  eye: 'M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7S5 17 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1C11 5 11.5 5 12 5c3.5 0 7 2 10 7-1 1.6-2 2.9-3.2 3.9M6.6 6.6C4.9 7.7 3.4 9.5 2 12c3 5 6.5 7 10 7 1.7 0 3.3-.5 4.8-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2',
  bot: 'M12 3v3M7 6h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM9 12h.01M15 12h.01M9 16h6',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  tank: 'M4 15h15a3 3 0 0 1 0 6H5a3 3 0 0 1-1-6zM6 15l1-4h6l2 4M13 12h8M6 18h.01M11 18h.01M16 18h.01',
  // simboli delle carte
  fante: 'M12 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 22l1.5-8L7 12l2-3h6l2 3-2.5 2L16 22M12 9v5M17 9l3-6',
  cavaliere: 'M5 21h12M7 21c0-4 1-6 4-8-2 0-3.5-.5-4-2l4-6c1-2 3-2 4 0l3 4-1 2h-3c3 2 4 5 4 10',
  cannone: 'M3 17a3 3 0 1 0 6 0 3 3 0 0 0-6 0zM7.5 14.5 20 6l1.5 2.5L10 16.5M13 17h8',
  jolly: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Emblemi dei giocatori */
export const SIGILS: Record<string, string> = {
  ancora: 'M12 8v13M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 11h8M4 14c.5 4.5 4 7 8 7s7.5-2.5 8-7l-3 1.5M4 14l3 1.5',
  tridente: 'M12 3v18M12 3l-2 3M12 3l2 3M5 4v5a7 7 0 0 0 14 0V4M5 4 3.5 7M5 4l1.5 3M19 4l-1.5 3M19 4l1.5 3M9 21h6',
  aquila: 'M2 9c3 0 6 1 8 3l2-6 2 6c2-2 5-3 8-3-2 3-5 5-8 5l-2 6-2-6c-3 0-6-2-8-5z',
  occhio: PATHS.eye,
  fiamma: 'M12 3c1 4 6 6.5 6 11a6 6 0 0 1-12 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3-1-3 0-6.5 2-9.5z',
  stella: PATHS.jolly,
  corona: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  leone: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9 10h.01M15 10h.01M10 15c1 1 3 1 4 0M12 12v3',
  ingranaggio: PATHS.bot,
};

export const sigilPath = (avatar: string) => (Object.hasOwn(SIGILS, avatar) ? SIGILS[avatar] : SIGILS.ancora);

export function Sigil({ avatar, color, size = 32 }: { avatar: string; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="26" height="26" rx="13" fill={softOf(color)} stroke="#fff" strokeOpacity={0.7} strokeWidth={1.5} />
      <path d={sigilPath(avatar)} transform="translate(5 5) scale(.75)" fill="none" stroke="#0f172a" strokeWidth={2.4}
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
