import type { Continent, ContinentId, Link, Territory, TerritoryId } from './types.ts';

// Mappa di Egemonia: 42 territori su 6 continenti reali, con una suddivisione originale.
// Fonte unica per motore, seed SQL (`npm run gen:map-sql`) e disegno (`npm run gen:world`).

export const CONTINENTS: Continent[] = [
  { id: 'NA', name: 'Nord America', bonus: 5 },
  { id: 'SA', name: 'Sud America', bonus: 3 },
  { id: 'EU', name: 'Europa', bonus: 5 },
  { id: 'AF', name: 'Africa', bonus: 4 },
  { id: 'AS', name: 'Asia', bonus: 7 },
  { id: 'OC', name: 'Oceania', bonus: 2 },
];

/** lon/lat = punto dell'etichetta e "seme" usato per dividere i paesi grandi tra più territori */
export const TERRITORIES: Territory[] = [
  // Nord America (8)
  { id: 'alaska', name: 'Alaska e Yukon', continent: 'NA', lon: -150, lat: 64 },
  { id: 'artico', name: 'Artico Canadese', continent: 'NA', lon: -100, lat: 66 },
  { id: 'groenlandia', name: 'Groenlandia', continent: 'NA', lon: -41, lat: 72 },
  { id: 'pacifica', name: 'Costa Pacifica', continent: 'NA', lon: -121, lat: 47 },
  { id: 'pianure', name: 'Grandi Pianure', continent: 'NA', lon: -100, lat: 41 },
  { id: 'laurenziana', name: 'Canada Orientale', continent: 'NA', lon: -73, lat: 52 },
  { id: 'atlantica', name: 'Costa Atlantica', continent: 'NA', lon: -81, lat: 36 },
  { id: 'messico', name: 'Messico e Centroamerica', continent: 'NA', lon: -100, lat: 22 },
  // Sud America (5)
  { id: 'colombia', name: 'Grande Colombia', continent: 'SA', lon: -70, lat: 6 },
  { id: 'amazzonia', name: 'Amazzonia', continent: 'SA', lon: -60, lat: -5 },
  { id: 'ande', name: 'Ande', continent: 'SA', lon: -73, lat: -13 },
  { id: 'brasile', name: 'Brasile Atlantico', continent: 'SA', lon: -45, lat: -15 },
  { id: 'conosud', name: 'Cono Sud', continent: 'SA', lon: -65, lat: -36 },
  // Europa (8)
  { id: 'islanda', name: 'Islanda', continent: 'EU', lon: -19, lat: 65 },
  { id: 'britannia', name: 'Isole Britanniche', continent: 'EU', lon: -3, lat: 54 },
  { id: 'scandinavia', name: 'Scandinavia', continent: 'EU', lon: 16, lat: 63 },
  { id: 'iberia', name: 'Iberia', continent: 'EU', lon: -4, lat: 40 },
  { id: 'francia', name: 'Francia e Benelux', continent: 'EU', lon: 3, lat: 47 },
  { id: 'centrale', name: 'Europa Centrale', continent: 'EU', lon: 17, lat: 51 },
  { id: 'balcani', name: 'Italia e Balcani', continent: 'EU', lon: 20, lat: 42 },
  { id: 'russia', name: 'Russia Europea', continent: 'EU', lon: 40, lat: 56 },
  // Africa (7)
  { id: 'maghreb', name: 'Maghreb', continent: 'AF', lon: 3, lat: 29 },
  { id: 'occidentale', name: 'Africa Occidentale', continent: 'AF', lon: -2, lat: 14 },
  { id: 'nilo', name: 'Valle del Nilo', continent: 'AF', lon: 30, lat: 20 },
  { id: 'corno', name: "Corno d'Africa", continent: 'AF', lon: 42, lat: 6 },
  { id: 'centrafrica', name: 'Africa Centrale', continent: 'AF', lon: 22, lat: -2 },
  { id: 'australe', name: 'Africa Australe', continent: 'AF', lon: 25, lat: -22 },
  { id: 'madagascar', name: 'Madagascar', continent: 'AF', lon: 47, lat: -19 },
  // Asia (10)
  { id: 'anatolia', name: 'Anatolia e Levante', continent: 'AS', lon: 37, lat: 37 },
  { id: 'arabia', name: 'Penisola Arabica', continent: 'AS', lon: 46, lat: 22 },
  { id: 'persia', name: 'Persia e Asia Centrale', continent: 'AS', lon: 62, lat: 39 },
  { id: 'siberia', name: 'Siberia', continent: 'AS', lon: 92, lat: 62 },
  { id: 'estremo', name: 'Estremo Oriente', continent: 'AS', lon: 138, lat: 62 },
  { id: 'mongolia', name: 'Mongolia', continent: 'AS', lon: 103, lat: 46 },
  { id: 'cina', name: 'Cina', continent: 'AS', lon: 106, lat: 31 },
  { id: 'india', name: 'Subcontinente Indiano', continent: 'AS', lon: 78, lat: 22 },
  { id: 'indocina', name: 'Indocina', continent: 'AS', lon: 102, lat: 15 },
  { id: 'giappone', name: 'Giappone', continent: 'AS', lon: 138, lat: 37 },
  // Oceania (4)
  { id: 'insulindia', name: 'Insulindia', continent: 'OC', lon: 115, lat: -3 },
  { id: 'nuovaguinea', name: 'Nuova Guinea', continent: 'OC', lon: 144, lat: -6 },
  { id: 'australia', name: 'Australia', continent: 'OC', lon: 134, lat: -25 },
  { id: 'nuovazelanda', name: 'Nuova Zelanda', continent: 'OC', lon: 172, lat: -41 },
];

const L = (a: string, b: string): Link => ({ a, b, kind: 'land' });
const S = (a: string, b: string): Link => ({ a, b, kind: 'sea' });

/** Confini terrestri (verificati contro i confini reali da tests/map.test.ts) + rotte marittime */
export const LINKS: Link[] = [
  // Nord America
  L('alaska', 'artico'), L('alaska', 'pacifica'),
  L('artico', 'pacifica'), L('artico', 'pianure'), L('artico', 'laurenziana'),
  L('pacifica', 'pianure'), L('pacifica', 'messico'),
  L('pianure', 'laurenziana'), L('pianure', 'atlantica'), L('pianure', 'messico'),
  L('laurenziana', 'atlantica'),
  S('artico', 'groenlandia'), S('groenlandia', 'laurenziana'),
  // Sud America
  L('colombia', 'amazzonia'), L('colombia', 'ande'),
  L('amazzonia', 'ande'), L('amazzonia', 'brasile'), L('ande', 'brasile'),
  L('ande', 'conosud'), L('brasile', 'conosud'),
  // Europa
  L('scandinavia', 'centrale'), L('scandinavia', 'russia'),
  L('iberia', 'francia'), L('francia', 'centrale'), L('francia', 'balcani'),
  L('centrale', 'balcani'), L('centrale', 'russia'), L('balcani', 'russia'),
  S('islanda', 'britannia'), S('islanda', 'scandinavia'),
  S('britannia', 'scandinavia'), S('britannia', 'francia'),
  // Africa
  L('maghreb', 'occidentale'), L('maghreb', 'nilo'),
  L('occidentale', 'nilo'), L('occidentale', 'centrafrica'),
  L('nilo', 'corno'), L('nilo', 'centrafrica'),
  L('corno', 'centrafrica'), L('centrafrica', 'australe'),
  S('australe', 'madagascar'), S('centrafrica', 'madagascar'),
  // Asia
  L('anatolia', 'arabia'), L('anatolia', 'persia'),
  L('persia', 'siberia'), L('persia', 'cina'), L('persia', 'india'),
  L('siberia', 'estremo'), L('siberia', 'mongolia'), L('siberia', 'cina'),
  L('estremo', 'mongolia'), L('estremo', 'cina'),
  L('mongolia', 'cina'),
  L('cina', 'india'), L('cina', 'indocina'), L('india', 'indocina'),
  S('arabia', 'persia'),
  S('giappone', 'estremo'), S('giappone', 'cina'),
  // Oceania
  S('insulindia', 'nuovaguinea'), S('insulindia', 'australia'),
  S('nuovaguinea', 'australia'), S('australia', 'nuovazelanda'),
  // Tra continenti
  L('messico', 'colombia'),
  L('russia', 'persia'), L('russia', 'siberia'), L('russia', 'anatolia'), L('balcani', 'anatolia'),
  L('nilo', 'anatolia'),
  S('groenlandia', 'islanda'),
  S('brasile', 'occidentale'),
  S('iberia', 'maghreb'), S('balcani', 'maghreb'),
  S('nilo', 'arabia'), S('corno', 'arabia'),
  S('indocina', 'insulindia'),
  S('alaska', 'estremo'),
];

export const CONTINENT_BY_ID: Record<ContinentId, Continent> = Object.fromEntries(
  CONTINENTS.map((c) => [c.id, c]),
) as Record<ContinentId, Continent>;

export const TERRITORY_BY_ID: Record<TerritoryId, Territory> = Object.fromEntries(TERRITORIES.map((t) => [t.id, t]));

export const TERRITORY_IDS: TerritoryId[] = TERRITORIES.map((t) => t.id);

export const TERRITORIES_BY_CONTINENT: Record<ContinentId, TerritoryId[]> = CONTINENTS.reduce(
  (acc, c) => {
    acc[c.id] = TERRITORIES.filter((t) => t.continent === c.id).map((t) => t.id);
    return acc;
  },
  {} as Record<ContinentId, TerritoryId[]>,
);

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

export const areAdjacent = (a: TerritoryId, b: TerritoryId) => LINK_INDEX.has(`${a}|${b}`);
