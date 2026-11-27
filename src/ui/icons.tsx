// Icone disegnate a mano su griglia 24x24, riusate nell'interfaccia e sulla mappa.

export const PATHS = {
  // territori strategici
  faro: 'M9 21h6M10 21l1-11h2l1 11M9.5 10h5M10.5 10V7h3v3M12 4v3M4 6l4 2M20 6l-4 2M4 11l4-1M20 11l-4-1',
  sorgente: 'M12 3c1 4 6 6.5 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3-1-3 0-6.500 2-9.500z',
  bastione: 'M5 21V9l2 0V5h2v3h2V5h2v3h2V5h2v4h2v12zM10 21v-5a2 2 0 0 1 4 0v5',
  cantiere: 'M12 8v13M12 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 11h8M4 14c.500 4.500 4 7 8 7s7.500-2.500 8-7l-3 1.500M4 14l3 1.500',
  // interfaccia
  energy: 'M13 2 4 14h6l-1 8 10-13h-6z',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
  sword: 'M14.500 17.500 4 7V3h4l10.500 10.500M13 19l6-6M16 16l4 4M18 22l4-4',
  move: 'M4 12h15M13 6l6 6-6 6',
  scroll: 'M6 3h12v15a3 3 0 0 1-3 3H6M6 3a2 2 0 0 0-2 2v2h4V5a2 2 0 0 0-2-2zM8 7v12a2 2 0 0 1-4 0v-2h8M11 8h4M11 12h4',
  pact: 'M2 11l5-5 5 3 5-3 5 5-6 7-4-2-4 2zM12 9l-4 4 2 1.500 3-2 4 3',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 1v5M12 18v5M1 12h5M18 12h5',
  players: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3.500a4 4 0 0 1 0 7.500M18 14c2.500 1 4 3.500 4 7',
  book: 'M3 5c3-2 6-2 9 0 3-2 6-2 9 0v14c-3-2-6-2-9 0-3-2-6-2-9 0zM12 5v14',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9c1.500 1.500 1.500 4.500 0 6M19 6c3 3 3 9 0 12',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  home: 'M3 11l9-8 9 8M6 9v12h12V9',
  link: 'M10 14a4 4 0 0 0 6 .500l3-3a4 4 0 0 0-5.500-5.500l-1.500 1.500M14 10a4 4 0 0 0-6-.500l-3 3a4 4 0 0 0 5.500 5.500l1.500-1.500',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  check: 'M4 12.500l5 5L20 6.500',
  wave: 'M2 9c3-3 5-3 8 0s5 3 8 0l4-2M2 16c3-3 5-3 8 0s5 3 8 0l4-2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l4 2',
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

/** Emblemi delle Casate */
export const SIGILS: Record<string, string> = {
  ancora: PATHS.cantiere,
  tridente: 'M12 3v18M12 3l-2 3M12 3l2 3M5 4v5a7 7 0 0 0 14 0V4M5 4 3.500 7M5 4l1.500 3M19 4l-1.500 3M19 4l1.500 3M9 21h6',
  onda: 'M3 17c0-8 5-13 11-13 4 0 7 2.500 7 6 0 2.500-2 4-4 4s-3-1.500-3-3M3 17c3-3 6 0 9 0s6-3 9 0M3 21c3-3 6 0 9 0s6-3 9 0',
  occhio: 'M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7S5 17 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  fiamma: PATHS.sorgente,
  stella: 'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z',
  corona: 'M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z',
  piovra: 'M7 12V9a5 5 0 0 1 10 0v3M7 12c0 4-1 6-4 6M10 12c0 5-.500 7-2 9M14 12c0 5 .500 7 2 9M17 12c0 4 1 6 4 6M10 8.500v.500M14 8.500v.500',
};

export const sigilPath = (avatar: string) => (Object.hasOwn(SIGILS, avatar) ? SIGILS[avatar] : SIGILS.ancora);

export function Sigil({ avatar, color, size = 32 }: { avatar: string; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-4 -4 32 32" aria-hidden="true" className="shrink-0">
      <path d="M12-3 25 4.500v15L12 27-1 19.500v-15z" fill={color} />
      <path d={sigilPath(avatar)} transform="translate(3 3) scale(.75)" fill="none" stroke="#0b2733"
        strokeWidth={2.600} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
