import type { ProtocolId, Special, WinReason } from '../engine/index.ts';

export const PROTOCOL_INFO: Record<ProtocolId, { name: string; text: string; when: string }> = {
  mobilitazione: { name: 'Mobilitazione', text: '+2 rinforzi da piazzare.', when: 'in Rinforzo' },
  artiglieria: { name: 'Artiglieria', text: 'Toglie 1 truppa a un nemico confinante (con almeno 2).', when: 'in Attacco' },
  fortificazione: { name: 'Fortificazione', text: 'Un tuo territorio difende con 3 dadi fino al tuo prossimo turno.', when: 'sempre nel tuo turno' },
  rotta_segreta: { name: 'Rotta Segreta', text: 'Guadi e rotte chiuse percorribili per questo turno.', when: 'in Attacco' },
};

export const SPECIAL_INFO: Record<Exclude<Special, null>, { name: string; text: string }> = {
  faro: { name: 'Faro', text: 'Le rotte di mare restano aperte per te anche con l’Alta Marea.' },
  sorgente: { name: 'Sorgente', text: '+1 Energia a inizio turno.' },
  bastione: { name: 'Bastione', text: 'Chi difende qui tira fino a 3 dadi.' },
  cantiere: { name: 'Cantiere', text: '+1 rinforzo a inizio turno.' },
};

export const WIN_REASON: Record<WinReason, string> = {
  objective: 'Ultimatum mantenuto: obiettivo segreto compiuto.',
  elimination: 'Tutte le altre Casate sono state spazzate via.',
  score: 'Limite di round raggiunto: vince il Prestigio più alto.',
};

export const HOUSE_COLORS = ['#ff6b5a', '#f5b83d', '#8fd66b', '#3ec8ff', '#a98bff', '#ff7fc4', '#e9f0ea', '#c98d5c'];

export const HOUSE_AVATARS = ['ancora', 'tridente', 'onda', 'occhio', 'fiamma', 'stella', 'corona', 'piovra'];

export const ROUND_PRESETS = [
  { label: '2–4 giocatori', rounds: 12, seconds: 90 },
  { label: '5–6 giocatori', rounds: 10, seconds: 75 },
  { label: 'Con calma', rounds: 14, seconds: 150 },
];
