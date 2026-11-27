import type { CardSymbol, WinReason } from '../engine/index.ts';

/**
 * I sei colori delle armate. `hex` è il valore salvato (e validato) dal server; `soft` è la tinta
 * cartografica con cui lo si disegna.
 */
export const ARMY_COLORS = [
  { hex: '#d7263d', soft: '#e06c75', name: 'Corallo' },
  { hex: '#1b6ca8', soft: '#8cc3e8', name: 'Azzurro' },
  { hex: '#2a9d4b', soft: '#9fbf8f', name: 'Salvia' },
  { hex: '#f2b705', soft: '#e8d089', name: 'Sabbia' },
  { hex: '#7b4fb3', soft: '#b7a3dc', name: 'Lavanda' },
  { hex: '#2b2d42', soft: '#f6ab5c', name: 'Arancio' },
];

export const softOf = (hex: string) => ARMY_COLORS.find((c) => c.hex === hex)?.soft ?? hex;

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
