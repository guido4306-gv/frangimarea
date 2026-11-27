/**
 * Genera src/ui/map/world.ts: le sagome SVG dei 42 territori.
 *
 * Fonte: Natural Earth 1:10m "admin 1 states and provinces" (dominio pubblico), v5.1.2. Ogni territorio è
 * l'unione di unità amministrative intere (stati, province, oblast o paesi): nessun taglio geometrico.
 * I confini tra territori sono quindi confini reali, identici sui due lati grazie alla topologia condivisa.
 * Il file sorgente (~40 MB) viene scaricato in .geodata/ (ignorata da git) se manca.
 *
 * Uso: npm run gen:world
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { geoArea, geoGraticule, geoMercator, geoPath } from 'd3-geo';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { merge, mergeArcs, neighbors } from 'topojson-client';
import { TERRITORIES } from '../src/engine/map.ts';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson';
const CACHE = new URL('../.geodata/admin1.geojson', import.meta.url);

/** Paesi interi assegnati a un territorio (nomi Natural Earth) */
const COUNTRIES: Record<string, string> = {};
const give = (territory: string, names: string) => names.split('|').forEach((n) => (COUNTRIES[n] = territory));
give('groenlandia', 'Greenland');
give('messico', 'Mexico|Guatemala|Belize|Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Cuba|Jamaica|Haiti|Dominican Republic|The Bahamas|Puerto Rico|Turks and Caicos Islands|Cayman Islands');
give('colombia', 'Colombia|Venezuela|Ecuador|Guyana|Suriname|Trinidad and Tobago|Aruba|Curaçao');
give('ande', 'Peru|Bolivia');
give('conosud', 'Argentina|Chile|Uruguay|Paraguay|Falkland Islands');
give('islanda', 'Iceland|Faroe Islands');
give('britannia', 'United Kingdom|Ireland|Isle of Man|Jersey|Guernsey');
give('scandinavia', 'Norway|Sweden|Finland|Denmark|Aland');
give('iberia', 'Spain|Portugal|Andorra|Gibraltar');
give('francia', 'France|Belgium|Netherlands|Luxembourg|Switzerland|Monaco');
give('centrale', 'Germany|Poland|Czech Republic|Austria|Slovakia|Hungary|Lithuania|Latvia|Estonia|Liechtenstein');
give('balcani', 'Italy|San Marino|Vatican|Malta|Slovenia|Croatia|Bosnia and Herzegovina|Republic of Serbia|Montenegro|Kosovo|Albania|Macedonia|Greece|Bulgaria|Romania|Moldova');
give('russia', 'Ukraine|Belarus');
give('maghreb', 'Morocco|Western Sahara|Algeria|Tunisia|Libya');
give('occidentale', 'Mauritania|Mali|Niger|Senegal|Gambia|Guinea Bissau|Guinea|Sierra Leone|Liberia|Ivory Coast|Burkina Faso|Ghana|Togo|Benin|Nigeria|Cape Verde|Chad');
give('nilo', 'Egypt|Sudan|S. Sudan');
give('corno', 'Ethiopia|Eritrea|Djibouti|Somalia|Somaliland|Kenya');
give('centrafrica', 'Cameroon|Central African Republic|Gabon|Equatorial Guinea|Republic of the Congo|Democratic Republic of the Congo|Rwanda|Burundi|Uganda|United Republic of Tanzania|Sao Tome and Principe');
give('australe', 'Angola|Zambia|Malawi|Mozambique|Zimbabwe|Botswana|Namibia|South Africa|Lesotho|Swaziland|Madagascar|Comoros');
give('medioriente', 'Turkey|Northern Cyprus|Cyprus|Syria|Lebanon|Israel|West Bank|Gaza Strip|Jordan|Iraq|Georgia|Armenia|Azerbaijan|Saudi Arabia|Yemen|Oman|United Arab Emirates|Qatar|Bahrain|Kuwait|Akrotiri Sovereign Base Area|Dhekelia Sovereign Base Area');
give('persia', 'Iran|Afghanistan|Turkmenistan|Uzbekistan|Tajikistan|Kyrgyzstan|Kazakhstan|Baykonur Cosmodrome');
give('mongolia', 'Mongolia');
give('cina', 'China|Taiwan|Hong Kong S.A.R.|Macau S.A.R|North Korea|South Korea');
give('india', 'India|Pakistan|Nepal|Bhutan|Bangladesh|Sri Lanka|Siachen Glacier');
give('indocina', 'Myanmar|Thailand|Laos|Cambodia|Vietnam|Singapore');
give('giappone', 'Japan');
give('insulindia', 'Philippines|Brunei|East Timor');
give('nuovaguinea', 'Papua New Guinea|Solomon Islands|Vanuatu');
give('australia', 'Australia');
give('nuovazelanda', 'New Zealand');

/** Unità amministrative (codice ISO 3166-2) dei paesi divisi tra più territori */
const UNITS: Record<string, string> = {};
const units = (territory: string, prefix: string, codes: string) => codes.split(' ').forEach((c) => (UNITS[`${prefix}-${c}`] = territory));
// Stati Uniti
units('alaska', 'US', 'AK');
units('pacifica', 'US', 'WA OR CA NV ID');
units('pianure', 'US', 'MT WY UT CO AZ NM ND SD NE KS OK TX MN IA MO AR LA');
units('atlantica', 'US', 'ME NH VT MA RI CT NY NJ PA DE MD DC VA WV NC SC GA FL OH MI IN IL WI KY TN MS AL');
// Canada
units('artico', 'CA', 'YT NT NU');
units('pacifica', 'CA', 'BC');
units('pianure', 'CA', 'AB SK MB');
units('laurenziana', 'CA', 'ON QC NB NS PE NL');
// Brasile
units('amazzonia', 'BR', 'AC AM RR PA AP RO TO MT');
units('brasile', 'BR', 'MA PI CE RN PB PE AL SE BA MG ES RJ SP PR SC RS MS GO DF');
// Russia: Europea (fino agli Urali), Urali e Siberia Occidentale, Siberia Centrale,
// Bajkal (con la Mongolia), Jacuzia e Amur, Kamchatka e costa del Pacifico
units('russia', 'RU', 'AD AST BA BEL BRY CE CU DA IN IVA KB KC KDA KIR KL KLU KO KOS KR KRS LEN LIP ME MO MOS MOW MUR NEN NGR NIZ ORE ORL PER PNZ PSK ROS RYA SAM SAR SE SMO SPE STA TA TAM TUL TVE UD ULY VGG VLA VLG VOR YAR ARK');
units('russia', 'UA', '43 40');
units('centrale', 'RU', 'KGD');
units('urali', 'RU', 'TYU KGN CHE SVE KHM YAN OMS NVS TOM ALT AL KEM X01~');
units('siberia', 'RU', 'KYA KK IRK');
units('mongolia', 'RU', 'TY BU ZAB');
units('jacuzia', 'RU', 'SA AMU YEV');
units('kamchatka', 'RU', 'KHA PRI SAK MAG CHU KAM');
// Malaysia e Indonesia
units('insulindia', 'MY', '12 13 15');
units('indocina', 'MY', '01 02 03 04 05 06 07 08 09 10 11 14 16');
units('nuovaguinea', 'ID', 'PA PB');
// Ceuta e Melilla stanno sulla costa africana: restano con il Maghreb (tra Iberia e Africa si passa per mare)
units('maghreb', 'ES', 'CE ML');
// Francia d'oltremare
units('colombia', 'FR', 'GF');
units('messico', 'FR', 'MQ GP');

/** Isole remote che allungherebbero i territori attraverso l'oceano */
const EXCLUDED_UNITS = new Set(['US-HI', 'FR-RE', 'FR-YT', 'ES-GC', 'ES-TF', 'PT-20', 'PT-30', 'NO-21', 'NO-22']);
const DEFAULT_BY_PREFIX: Record<string, string> = { ID: 'insulindia' };

const W = 2000;
const NORTH = 80;
const SOUTH = -56;
const CENTER_LON = 11; // la "cucitura" della carta cade sullo Stretto di Bering

if (!existsSync(CACHE)) {
  console.log('scarico Natural Earth…');
  mkdirSync(new URL('.', CACHE), { recursive: true });
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`download fallito: ${res.status}`);
  writeFileSync(CACHE, Buffer.from(await res.arrayBuffer()));
}

type Props = { admin: string; iso_3166_2: string; name: string | null };
const source = JSON.parse(readFileSync(CACHE, 'utf8')) as GeoJSON.FeatureCollection<GeoJSON.Geometry, Props>;
const SPLIT = new Set(['United States of America', 'Canada', 'Brazil', 'Russia', 'Malaysia']);

/**
 * L'isoletta di Killiniq è divisa tra Nunavut e Labrador: la sua parte nord passa alla Laurenziana,
 * così sulla carta Artico e Laurenziana restano separati dal mare come nelle regole.
 */
const isKilliniq = (ring: GeoJSON.Position[]) => ring.every(([lon, lat]) => lon > -65 && lon < -64.4 && lat > 60.3 && lat < 60.5);

const unknown = new Set<string>();
const features: GeoJSON.Feature<GeoJSON.Geometry, { t: string }>[] = [];
for (const f of source.features) {
  const { admin, iso_3166_2: iso } = f.properties;
  if (!f.geometry || EXCLUDED_UNITS.has(iso)) continue;
  const prefix = iso.split('-')[0];
  const t = UNITS[iso] ?? (SPLIT.has(admin) ? undefined : (DEFAULT_BY_PREFIX[prefix] ?? COUNTRIES[admin]));
  if (t && iso === 'CA-NU' && f.geometry.type === 'MultiPolygon') {
    const island = f.geometry.coordinates.filter((p) => isKilliniq(p[0]));
    const rest = f.geometry.coordinates.filter((p) => !isKilliniq(p[0]));
    features.push({ type: 'Feature', properties: { t }, geometry: { type: 'MultiPolygon', coordinates: rest } });
    if (island.length) features.push({ type: 'Feature', properties: { t: 'laurenziana' }, geometry: { type: 'MultiPolygon', coordinates: island } });
  } else if (t) features.push({ type: 'Feature', properties: { t }, geometry: f.geometry });
  else if (SPLIT.has(admin)) unknown.add(`${admin} ${iso} ${f.properties.name}`);
}
if (unknown.size) throw new Error(`Unità senza territorio:\n${[...unknown].join('\n')}`);

// Topologia condivisa: la semplificazione non crea fessure tra territori vicini
const collection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features };
let topo = topology({ units: collection }, 1e6) as any;
topo = presimplify(topo);
topo = simplify(topo, 0.025);
// niente filtro delle aree piccole qui: scarterebbe comuni e province prima dell'unione, lasciando
// buchi di mare dentro le terre. I frammenti minuscoli si tolgono dopo, sul territorio già unito.

type Geom = { type: string; arcs?: unknown; properties?: { t: string } };
const geometries: Geom[] = topo.objects.units.geometries.filter((g: Geom) => g.type);
const byTerritory = TERRITORIES.map((t) => geometries.filter((g) => g.properties!.t === t.id));
byTerritory.forEach((list, i) => {
  if (!list.length) throw new Error(`Territorio senza terre: ${TERRITORIES[i].id}`);
});

// confinano se condividono almeno un arco (non basta un angolo)
const near = neighbors(byTerritory.map((list) => mergeArcs(topo, list as any)) as any);
const touching: [string, string][] = [];
near.forEach((list, i) => list.forEach((j) => i < j && touching.push([TERRITORIES[i].id, TERRITORIES[j].id])));

const scale = W / (2 * Math.PI);
const projection = geoMercator().rotate([-CENTER_LON, 0]).scale(scale).translate([W / 2, 0]);
const top = projection([CENTER_LON, NORTH])![1];
projection.translate([W / 2, -top]);
const H = Math.round(projection([CENTER_LON, SOUTH])![1]);
projection.clipExtent([[0, 0], [W, H]]);
const path = geoPath(projection).digits(1);

const paths: Record<string, string> = {};
TERRITORIES.forEach((t, i) => {
  const merged = merge(topo, byTerritory[i] as any);
  const polygons = merged.coordinates
    // d3-geo vuole gli anelli esterni in senso orario: un poligono "più grande di mezzo mondo" è rovesciato
    .map((rings) => (geoArea({ type: 'Polygon', coordinates: rings }) > 2 * Math.PI ? rings.map((r) => [...r].reverse()) : rings))
    // solo il contorno esterno: nessun territorio ne racchiude un altro, e laghi o fessure
    // tra unità amministrative sulla carta sembrerebbero buchi
    .map((rings) => [rings[0]])
    .filter((rings) => path.area({ type: 'Polygon', coordinates: rings }) >= 5);
  paths[t.id] = path({ type: 'MultiPolygon', coordinates: polygons }) ?? '';
});

const labels = Object.fromEntries(TERRITORIES.map((t) => [t.id, projection([t.lon, t.lat])!.map((v) => Math.round(v)) as [number, number]]));
const graticule = geoPath(projection).digits(1)(geoGraticule().step([30, 30]).extentMajor([[-180, -80], [180, 80]])())!;

const out = `// GENERATO da scripts/gen-world.ts (npm run gen:world): non modificare a mano.
// Dati geografici: Natural Earth 1:10m (dominio pubblico).

export const WORLD_WIDTH = ${W};
export const WORLD_HEIGHT = ${H};

/** Punto dell'etichetta di ogni territorio, in coordinate della carta */
export const LABELS: Record<string, [number, number]> = ${JSON.stringify(labels)};

/** Coppie di territori che condividono un confine terrestre sulla carta */
export const TOUCHING: [string, string][] = ${JSON.stringify(touching)};

/** Meridiani e paralleli ogni 30° */
export const GRATICULE = ${JSON.stringify(graticule)};

export const PATHS: Record<string, string> = ${JSON.stringify(paths).replace(/","/g, '",\n"')};
`;
writeFileSync(new URL('../src/ui/map/world.ts', import.meta.url), out);
console.log(`world.ts: ${(out.length / 1024).toFixed(0)} KB, ${W}x${H}, ${touching.length} confini terrestri`);
console.log(touching.map((p) => p.join('-')).join(' '));
