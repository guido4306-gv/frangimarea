import type { CardSymbol, WinReason } from '../engine/index.ts';

/** I sei colori delle armate (gli stessi accettati dal server) */
export const ARMY_COLORS = [
  { hex: '#d7263d', name: 'Rosso' },
  { hex: '#1b6ca8', name: 'Blu' },
  { hex: '#2a9d4b', name: 'Verde' },
  { hex: '#f2b705', name: 'Giallo' },
  { hex: '#7b4fb3', name: 'Viola' },
  { hex: '#2b2d42', name: 'Nero' },
];

/** Variante leggibile sul fondo scuro (il Nero delle armate vi sparirebbe) */
export const accentOf = (hex: string) => (hex === '#2b2d42' ? '#9aa3e8' : hex);

export const colorName = (hex: string) => ARMY_COLORS.find((c) => c.hex === hex)?.name ?? '';

export const HOUSE_AVATARS = ['ancora', 'tridente', 'aquila', 'occhio', 'fiamma', 'stella', 'corona', 'leone'];

export const WIN_REASON: Record<WinReason, string> = {
  objective: 'Obiettivo segreto raggiunto.',
  elimination: 'Tutti gli avversari sono stati eliminati.',
  rounds: 'Limite di round raggiunto: vince chi controlla più territori.',
};

export const SYMBOL_NAME: Record<CardSymbol, string> = {
  fante: 'Fante',
  cavaliere: 'Cavaliere',
  cannone: 'Cannone',
  jolly: 'Jolly',
};

export const ROUND_PRESETS = [
  { label: 'Classica', rounds: 0, seconds: 90, hint: 'nessun limite' },
  { label: 'Serata', rounds: 15, seconds: 75, hint: '15 round' },
  { label: 'Lampo', rounds: 8, seconds: 60, hint: '8 round' },
];
