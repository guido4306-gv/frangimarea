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

/** lon/lat = punto dell'etichetta. La composizione geografica dei territori è in scripts/gen-world.ts */
export const TERRITORIES: Territory[] = [
  // Nord America (8)
  { id: 'alaska', name: 'Alaska', continent: 'NA', lon: -151, lat: 64 },
  { id: 'artico', name: 'Artico Canadese', continent: 'NA', lon: -112, lat: 65 },
  { id: 'groenlandia', name: 'Groenlandia', continent: 'NA', lon: -41, lat: 72 },
  { id: 'pacifica', name: 'Costa Pacifica', continent: 'NA', lon: -121, lat: 46 },
  { id: 'pianure', name: 'Grandi Pianure', continent: 'NA', lon: -101, lat: 43 },
  { id: 'laurenziana', name: 'Canada Orientale', continent: 'NA', lon: -76, lat: 52 },
  { id: 'atlantica', name: 'Stati Uniti Orientali', continent: 'NA', lon: -83, lat: 36 },
  { id: 'messico', name: 'Messico e Centroamerica', continent: 'NA', lon: -101, lat: 22 },
  // Sud America (5)
  { id: 'colombia', name: 'Grande Colombia', continent: 'SA', lon: -68, lat: 5 },
  { id: 'amazzonia', name: 'Amazzonia', continent: 'SA', lon: -57, lat: -6 },
  { id: 'ande', name: 'Ande', continent: 'SA', lon: -71, lat: -14 },
  { id: 'brasile', name: 'Brasile Atlantico', continent: 'SA', lon: -46, lat: -15 },
  { id: 'conosud', name: 'Cono Sud', continent: 'SA', lon: -66, lat: -35 },
  // Europa (8)
  { id: 'islanda', name: 'Islanda', continent: 'EU', lon: -19, lat: 65 },
  { id: 'britannia', name: 'Isole Britanniche', continent: 'EU', lon: -3, lat: 54 },
  { id: 'scandinavia', name: 'Scandinavia', continent: 'EU', lon: 16, lat: 63 },
  { id: 'iberia', name: 'Iberia', continent: 'EU', lon: -4, lat: 40 },
  { id: 'francia', name: 'Francia e Benelux', continent: 'EU', lon: 3, lat: 47 },
  { id: 'centrale', name: 'Europa Centrale', continent: 'EU', lon: 16, lat: 51 },
  { id: 'balcani', name: 'Italia e Balcani', continent: 'EU', lon: 21, lat: 43 },
  { id: 'russia', name: 'Russia Europea', continent: 'EU', lon: 41, lat: 56 },
  // Africa (6)
  { id: 'maghreb', name: 'Maghreb', continent: 'AF', lon: 4, lat: 29 },
  { id: 'occidentale', name: 'Africa Occidentale', continent: 'AF', lon: 0, lat: 15 },
  { id: 'nilo', name: 'Valle del Nilo', continent: 'AF', lon: 30, lat: 19 },
  { id: 'corno', name: "Corno d'Africa", continent: 'AF', lon: 40, lat: 6 },
  { id: 'centrafrica', name: 'Africa Centrale', continent: 'AF', lon: 22, lat: -1 },
  { id: 'australe', name: 'Africa Australe', continent: 'AF', lon: 24, lat: -21 },
  // Asia (11)
  { id: 'medioriente', name: 'Medio Oriente', continent: 'AS', lon: 44, lat: 28 },
  { id: 'persia', name: 'Persia e Asia Centrale', continent: 'AS', lon: 62, lat: 40 },
  { id: 'urali', name: 'Siberia Occidentale', continent: 'AS', lon: 72, lat: 61 },
  { id: 'siberia', name: 'Siberia Centrale', continent: 'AS', lon: 96, lat: 64 },
  { id: 'jacuzia', name: 'Jacuzia e Amur', continent: 'AS', lon: 128, lat: 63 },
  { id: 'kamchatka', name: 'Kamchatka', continent: 'AS', lon: 159, lat: 63 },
  { id: 'mongolia', name: 'Mongolia e Bajkal', continent: 'AS', lon: 104, lat: 49 },
  { id: 'cina', name: 'Cina', continent: 'AS', lon: 105, lat: 33 },
  { id: 'india', name: 'Subcontinente Indiano', continent: 'AS', lon: 77, lat: 23 },
  { id: 'indocina', name: 'Indocina', continent: 'AS', lon: 101, lat: 16 },
  { id: 'giappone', name: 'Giappone', continent: 'AS', lon: 138, lat: 36 },
  // Oceania (4)
  { id: 'insulindia', name: 'Insulindia', continent: 'OC', lon: 114, lat: -1 },
  { id: 'nuovaguinea', name: 'Nuova Guinea', continent: 'OC', lon: 142, lat: -6 },
  { id: 'australia', name: 'Australia', continent: 'OC', lon: 134, lat: -25 },
  { id: 'nuovazelanda', name: 'Nuova Zelanda', continent: 'OC', lon: 172, lat: -42 },
];

const L = (a: string, b: string): Link => ({ a, b, kind: 'land' });
const S = (a: string, b: string): Link => ({ a, b, kind: 'sea' });

/** Confini terrestri (verificati contro i confini reali da tests/map.test.ts) + rotte marittime */
export const LINKS: Link[] = [
  // Nord America
  L('alaska', 'artico'), L('alaska', 'pacifica'),
  L('artico', 'pacifica'), L('artico', 'pianure'),
  L('pacifica', 'pianure'), L('pacifica', 'messico'),
  L('pianure', 'laurenziana'), L('pianure', 'atlantica'), L('pianure', 'messico'),
  L('laurenziana', 'atlantica'),
  S('artico', 'laurenziana'), S('artico', 'groenlandia'), S('groenlandia', 'laurenziana'),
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
  // Asia
  L('medioriente', 'persia'),
  L('persia', 'urali'), L('persia', 'cina'), L('persia', 'india'),
  L('urali', 'siberia'), L('urali', 'mongolia'), L('urali', 'cina'),
  L('siberia', 'jacuzia'), L('siberia', 'mongolia'),
  L('jacuzia', 'kamchatka'), L('jacuzia', 'mongolia'), L('jacuzia', 'cina'),
  L('kamchatka', 'cina'),
  L('mongolia', 'cina'),
  L('cina', 'india'), L('cina', 'indocina'), L('india', 'indocina'),
  S('giappone', 'kamchatka'), S('giappone', 'cina'),
  // Oceania
  S('insulindia', 'nuovaguinea'), S('insulindia', 'australia'),
  S('nuovaguinea', 'australia'), S('australia', 'nuovazelanda'),
  // Tra continenti
  L('messico', 'colombia'),
  L('russia', 'persia'), L('russia', 'urali'), L('russia', 'medioriente'), L('balcani', 'medioriente'),
  L('nilo', 'medioriente'),
  S('groenlandia', 'islanda'),
  S('brasile', 'occidentale'),
  S('iberia', 'maghreb'), S('balcani', 'maghreb'),
  S('corno', 'medioriente'),
  S('indocina', 'insulindia'),
  S('alaska', 'kamchatka'),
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
