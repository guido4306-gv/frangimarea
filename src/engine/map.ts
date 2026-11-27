import type { Link, Region, RegionId, Territory, TerritoryId } from './types.ts';

// Mappa di Pangea Sommersa: 26 territori, 6 regioni.
// Generare il seed SQL con `npm run gen:map-sql` dopo ogni modifica.

export const REGIONS: Region[] = [
  { id: 'CG', name: 'Corona Glaciale', bonus: 2 },
  { id: 'MR', name: 'Marche di Ruggine', bonus: 3 },
  { id: 'CF', name: 'Cuore Fuso', bonus: 3 },
  { id: 'GP', name: 'Giardini Pensili', bonus: 3 },
  { id: 'AV', name: 'Arcipelago di Vetro', bonus: 2 },
  { id: 'CS', name: 'Città Sommerse', bonus: 2 },
];

export const TERRITORIES: Territory[] = [
  // Corona Glaciale
  { id: 'cg1', name: 'Spira Boreale', region: 'CG', special: null },
  { id: 'cg2', name: 'Vallo di Brina', region: 'CG', special: null },
  { id: 'cg3', name: 'Faro di Ultima', region: 'CG', special: 'faro' },
  { id: 'cg4', name: 'Ghiacciaio Nero', region: 'CG', special: null },
  // Marche di Ruggine
  { id: 'mr1', name: 'Porto Cenere', region: 'MR', special: 'cantiere' },
  { id: 'mr2', name: 'Dune Rugginose', region: 'MR', special: null },
  { id: 'mr3', name: 'Forte Ferrovia', region: 'MR', special: 'bastione' },
  { id: 'mr4', name: 'Piana dei Relitti', region: 'MR', special: null },
  { id: 'mr5', name: 'Gola del Vento', region: 'MR', special: null },
  // Cuore Fuso
  { id: 'cf1', name: 'Caldera Madre', region: 'CF', special: 'sorgente' },
  { id: 'cf2', name: 'Rocca Ossidiana', region: 'CF', special: 'bastione' },
  { id: 'cf3', name: 'Fumarole', region: 'CF', special: null },
  { id: 'cf4', name: 'Crocevia di Lava', region: 'CF', special: null },
  // Giardini Pensili
  { id: 'gp1', name: 'Serra Grande', region: 'GP', special: null },
  { id: 'gp2', name: 'Foresta di Spore', region: 'GP', special: null },
  { id: 'gp3', name: 'Acquedotto Vivo', region: 'GP', special: 'sorgente' },
  { id: 'gp4', name: 'Terrazze di Giada', region: 'GP', special: null },
  { id: 'gp5', name: 'Delta Verde', region: 'GP', special: null },
  // Arcipelago di Vetro
  { id: 'av1', name: 'Isola Specchio', region: 'AV', special: null },
  { id: 'av2', name: 'Atollo Prisma', region: 'AV', special: 'faro' },
  { id: 'av3', name: 'Laguna Opale', region: 'AV', special: null },
  { id: 'av4', name: 'Scoglio dei Naufraghi', region: 'AV', special: null },
  // Città Sommerse
  { id: 'cs1', name: 'Cupola Abissale', region: 'CS', special: 'sorgente' },
  { id: 'cs2', name: 'Torri Annegate', region: 'CS', special: null },
  { id: 'cs3', name: 'Fossa Nera', region: 'CS', special: null },
  { id: 'cs4', name: 'Porto Leviatano', region: 'CS', special: 'cantiere' },
];

const L = (a: string, b: string): Link => ({ a, b, kind: 'land' });
const S = (a: string, b: string): Link => ({ a, b, kind: 'sea' });
const F = (a: string, b: string): Link => ({ a, b, kind: 'ford' });

export const LINKS: Link[] = [
  // --- Corona Glaciale (interni)
  L('cg1', 'cg2'), L('cg1', 'cg3'), L('cg2', 'cg3'), L('cg2', 'cg4'), L('cg3', 'cg4'),
  // --- Marche di Ruggine (interni)
  L('mr1', 'mr2'), L('mr1', 'mr5'), L('mr2', 'mr5'), L('mr2', 'mr3'), L('mr2', 'mr4'),
  L('mr3', 'mr4'), L('mr3', 'mr5'),
  // --- Cuore Fuso (interni): la Caldera è raggiungibile solo dall'interno
  L('cf1', 'cf2'), L('cf1', 'cf3'), L('cf1', 'cf4'), L('cf2', 'cf3'), L('cf2', 'cf4'),
  // --- Giardini Pensili (interni)
  L('gp1', 'gp2'), L('gp1', 'gp3'), L('gp2', 'gp3'), L('gp2', 'gp5'), L('gp3', 'gp4'),
  L('gp3', 'gp5'), L('gp4', 'gp5'),
  // --- Arcipelago di Vetro (interni): ponti di vetro + rotte lagunari
  L('av1', 'av2'), L('av2', 'av3'), S('av1', 'av3'), S('av2', 'av4'), S('av3', 'av4'),
  // --- Città Sommerse (interni)
  L('cs1', 'cs2'), L('cs2', 'cs3'), L('cs3', 'cs4'), L('cs4', 'cs1'), L('cs1', 'cs3'),
  // --- Confini terrestri tra regioni
  L('cg2', 'mr5'), L('cg4', 'gp1'), L('mr3', 'cf2'), L('cf3', 'gp1'), L('cf3', 'gp2'),
  L('cf4', 'gp5'), L('gp5', 'cs2'),
  // --- Rotte marittime
  S('cg1', 'mr1'), // Stretto del Gelo
  S('mr4', 'av1'), // Canale dei Relitti
  S('cf4', 'av3'), // Bocca di Lava
  S('gp4', 'cs1'), // Cascata Abissale
  S('av4', 'cs3'), // Fossa dei Naufraghi
  S('cs4', 'mr1'), // Rotta dei Mercanti (collega i due Cantieri, avvolge la mappa)
  S('cg3', 'av2'), // Rotta dei Fari (collega i due Fari)
  // --- Guadi (aperti solo con Bassa Marea o Rotta Segreta)
  F('cg4', 'cf3'), F('mr4', 'cf4'), F('av4', 'cs4'),
];

export const REGION_BY_ID: Record<RegionId, Region> = Object.fromEntries(
  REGIONS.map((r) => [r.id, r]),
) as Record<RegionId, Region>;

export const TERRITORY_BY_ID: Record<TerritoryId, Territory> = Object.fromEntries(
  TERRITORIES.map((t) => [t.id, t]),
);

export const TERRITORY_IDS: TerritoryId[] = TERRITORIES.map((t) => t.id);

export const TERRITORIES_BY_REGION: Record<RegionId, TerritoryId[]> = REGIONS.reduce(
  (acc, r) => {
    acc[r.id] = TERRITORIES.filter((t) => t.region === r.id).map((t) => t.id);
    return acc;
  },
  {} as Record<RegionId, TerritoryId[]>,
);

/** Lista di adiacenza: territorio -> [{to, kind}] (grafo non orientato) */
export const ADJACENCY: Record<TerritoryId, { to: TerritoryId; kind: Link['kind'] }[]> = (() => {
  const adj: Record<TerritoryId, { to: TerritoryId; kind: Link['kind'] }[]> = {};
  for (const t of TERRITORIES) adj[t.id] = [];
  for (const l of LINKS) {
    adj[l.a].push({ to: l.b, kind: l.kind });
    adj[l.b].push({ to: l.a, kind: l.kind });
  }
  return adj;
})();

const LINK_INDEX = new Map<string, Link>();
for (const l of LINKS) {
  LINK_INDEX.set(`${l.a}|${l.b}`, l);
  LINK_INDEX.set(`${l.b}|${l.a}`, l);
}

export function getLink(a: TerritoryId, b: TerritoryId): Link | undefined {
  return LINK_INDEX.get(`${a}|${b}`);
}
