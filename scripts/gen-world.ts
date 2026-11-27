/**
 * Genera src/ui/map/world.ts: le sagome SVG dei 42 territori, costruite dai confini reali dei paesi
 * (Natural Earth 1:50m, dominio pubblico, via world-atlas). I paesi grandi vengono divisi tra più
 * territori con un diagramma di Voronoi sui "semi" definiti in src/engine/map.ts.
 * Esporta anche le coppie di territori che si toccano davvero, usate dai test per verificare i confini.
 *
 * Uso: npm run gen:world
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoGraticule, geoMercator, geoPath } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { TERRITORIES } from '../src/engine/map.ts';

const W = 2000;
const NORTH = 80;
const SOUTH = -56;
const CENTER_LON = 11; // la "cucitura" della carta cade sullo Stretto di Bering

/** Paese (nome Natural Earth) -> territori candidati. Più candidati = paese diviso con Voronoi. */
const COUNTRIES: Record<string, string[]> = {
  'United States of America': ['alaska', 'pacifica', 'pianure', 'atlantica'],
  Canada: ['alaska', 'artico', 'pacifica', 'pianure', 'laurenziana'],
  Greenland: ['groenlandia'],
  'St. Pierre and Miquelon': ['laurenziana'],
  Bermuda: ['atlantica'],
  Mexico: ['messico'], Guatemala: ['messico'], Belize: ['messico'], Honduras: ['messico'], 'El Salvador': ['messico'],
  Nicaragua: ['messico'], 'Costa Rica': ['messico'], Panama: ['messico'], Cuba: ['messico'], Jamaica: ['messico'],
  Haiti: ['messico'], 'Dominican Rep.': ['messico'], Bahamas: ['messico'], 'Puerto Rico': ['messico'],
  'Turks and Caicos Is.': ['messico'], 'Cayman Is.': ['messico'],
  Colombia: ['colombia'], Venezuela: ['colombia'], Ecuador: ['colombia'], Guyana: ['colombia'], Suriname: ['colombia'],
  'Trinidad and Tobago': ['colombia'], Aruba: ['colombia'], 'Curaçao': ['colombia'],
  Brazil: ['amazzonia', 'brasile'],
  Peru: ['ande'], Bolivia: ['ande'],
  Argentina: ['conosud'], Chile: ['conosud'], Uruguay: ['conosud'], Paraguay: ['conosud'], 'Falkland Is.': ['conosud'],
  Iceland: ['islanda'], 'Faeroe Is.': ['islanda'],
  'United Kingdom': ['britannia'], Ireland: ['britannia'], 'Isle of Man': ['britannia'], Jersey: ['britannia'], Guernsey: ['britannia'],
  Norway: ['scandinavia'], Sweden: ['scandinavia'], Finland: ['scandinavia'], Denmark: ['scandinavia'], 'Åland': ['scandinavia'],
  Spain: ['iberia'], Portugal: ['iberia'], Andorra: ['iberia'],
  France: ['francia'], Belgium: ['francia'], Netherlands: ['francia'], Luxembourg: ['francia'], Switzerland: ['francia'], Monaco: ['francia'],
  Germany: ['centrale'], Poland: ['centrale'], Czechia: ['centrale'], Austria: ['centrale'], Slovakia: ['centrale'],
  Hungary: ['centrale'], Lithuania: ['centrale'], Latvia: ['centrale'], Estonia: ['centrale'], Liechtenstein: ['centrale'],
  Italy: ['balcani'], 'San Marino': ['balcani'], Vatican: ['balcani'], Malta: ['balcani'], Slovenia: ['balcani'], Croatia: ['balcani'],
  'Bosnia and Herz.': ['balcani'], Serbia: ['balcani'], Montenegro: ['balcani'], Kosovo: ['balcani'], Albania: ['balcani'],
  Macedonia: ['balcani'], Greece: ['balcani'], Bulgaria: ['balcani'], Romania: ['balcani'], Moldova: ['balcani'],
  Russia: ['russia', 'siberia', 'estremo'], Ukraine: ['russia'], Belarus: ['russia'],
  Morocco: ['maghreb'], 'W. Sahara': ['maghreb'], Algeria: ['maghreb'], Tunisia: ['maghreb'], Libya: ['maghreb'],
  Mauritania: ['occidentale'], Mali: ['occidentale'], Niger: ['occidentale'], Senegal: ['occidentale'], Gambia: ['occidentale'],
  'Guinea-Bissau': ['occidentale'], Guinea: ['occidentale'], 'Sierra Leone': ['occidentale'], Liberia: ['occidentale'],
  "Côte d'Ivoire": ['occidentale'], 'Burkina Faso': ['occidentale'], Ghana: ['occidentale'], Togo: ['occidentale'],
  Benin: ['occidentale'], Nigeria: ['occidentale'], 'Cabo Verde': ['occidentale'], Chad: ['occidentale'],
  Egypt: ['nilo'], Sudan: ['nilo'], 'S. Sudan': ['nilo'],
  Ethiopia: ['corno'], Eritrea: ['corno'], Djibouti: ['corno'], Somalia: ['corno'], Somaliland: ['corno'], Kenya: ['corno'],
  Cameroon: ['centrafrica'], 'Central African Rep.': ['centrafrica'], Gabon: ['centrafrica'], 'Eq. Guinea': ['centrafrica'],
  Congo: ['centrafrica'], 'Dem. Rep. Congo': ['centrafrica'], Rwanda: ['centrafrica'], Burundi: ['centrafrica'],
  Uganda: ['centrafrica'], Tanzania: ['centrafrica'], 'São Tomé and Principe': ['centrafrica'],
  Angola: ['australe'], Zambia: ['australe'], Malawi: ['australe'], Mozambique: ['australe'], Zimbabwe: ['australe'],
  Botswana: ['australe'], Namibia: ['australe'], 'South Africa': ['australe'], Lesotho: ['australe'], eSwatini: ['australe'],
  Madagascar: ['madagascar'], Comoros: ['madagascar'], Mauritius: ['madagascar'], Seychelles: ['madagascar'],
  Turkey: ['anatolia'], 'N. Cyprus': ['anatolia'], Cyprus: ['anatolia'], Syria: ['anatolia'], Lebanon: ['anatolia'],
  Israel: ['anatolia'], Palestine: ['anatolia'], Jordan: ['anatolia'], Iraq: ['anatolia'], Georgia: ['anatolia'],
  Armenia: ['anatolia'], Azerbaijan: ['anatolia'],
  'Saudi Arabia': ['arabia'], Yemen: ['arabia'], Oman: ['arabia'], 'United Arab Emirates': ['arabia'], Qatar: ['arabia'],
  Bahrain: ['arabia'], Kuwait: ['arabia'],
  Iran: ['persia'], Afghanistan: ['persia'], Turkmenistan: ['persia'], Uzbekistan: ['persia'], Tajikistan: ['persia'],
  Kyrgyzstan: ['persia'], Kazakhstan: ['persia'],
  Mongolia: ['mongolia'],
  China: ['cina'], Taiwan: ['cina'], 'Hong Kong': ['cina'], Macao: ['cina'], 'North Korea': ['cina'], 'South Korea': ['cina'],
  India: ['india'], Pakistan: ['india'], Nepal: ['india'], Bhutan: ['india'], Bangladesh: ['india'], 'Sri Lanka': ['india'],
  'Siachen Glacier': ['india'],
  Myanmar: ['indocina'], Thailand: ['indocina'], Laos: ['indocina'], Cambodia: ['indocina'], Vietnam: ['indocina'],
  Singapore: ['indocina'], Malaysia: ['indocina', 'insulindia'], Brunei: ['insulindia'],
  Japan: ['giappone'],
  Indonesia: ['insulindia', 'nuovaguinea'], Philippines: ['insulindia'], 'Timor-Leste': ['insulindia'],
  'Papua New Guinea': ['nuovaguinea'], 'Solomon Is.': ['nuovaguinea'], Vanuatu: ['nuovaguinea'],
  Australia: ['australia'], 'New Zealand': ['nuovazelanda'],
};

const scale = W / (2 * Math.PI);
const projection = geoMercator().rotate([-CENTER_LON, 0]).scale(scale).translate([W / 2, 0]);
const top = projection([CENTER_LON, NORTH])![1];
projection.translate([W / 2, -top]);
const H = Math.round(projection([CENTER_LON, SOUTH])![1]);
projection.clipExtent([[0, 0], [W, H]]);

/** Registra i percorsi di d3-geo come anelli di coordinate */
function rings(geom: GeoJSON.Geometry): Ring[] {
  const out: Ring[] = [];
  let cur: [number, number][] = [];
  const ctx = {
    moveTo(x: number, y: number) { cur = [[x, y]]; },
    lineTo(x: number, y: number) { cur.push([x, y]); },
    closePath() { if (cur.length > 2) out.push([...cur, cur[0]]); cur = []; },
    arc() {}, rect() {},
  };
  geoPath(projection, ctx as unknown as Parameters<typeof geoPath>[1])(geom);
  return out;
}

const area = (r: Ring) => {
  let s = 0;
  for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
  return Math.abs(s / 2);
};
const centroid = (r: Ring): [number, number] => {
  let x = 0, y = 0;
  for (const p of r) { x += p[0]; y += p[1]; }
  return [x / r.length, y / r.length];
};

const seeds: Record<string, [number, number]> = Object.fromEntries(
  TERRITORIES.map((t) => [t.id, projection([t.lon, t.lat])!]),
);
const MAX_DIST = (W / 360) * 24; // pezzi di paesi divisi lontani da ogni seme (Hawaii, Aleutine) vengono scartati
const MAX_DIST_SINGLE = (W / 360) * 40; // territori d'oltremare lontani (Guyana francese, Riunione) idem
/** Paesi divisi per isola (ogni anello va al seme più vicino) invece che con Voronoi */
const BY_ISLAND = new Set(['Malaysia', 'Indonesia']);
const MIN_AREA = 6;

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url), 'utf8'));
const countries = (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection).features;

const pieces: Record<string, Polygon[]> = Object.fromEntries(TERRITORIES.map((t) => [t.id, []]));
const unassigned = new Set(Object.keys(COUNTRIES));

for (const c of countries) {
  const name = (c.properties as { name: string }).name;
  const cands = COUNTRIES[name];
  if (!cands) continue;
  unassigned.delete(name);
  const voronoi =
    cands.length > 1
      ? Delaunay.from(cands.map((id) => seeds[id])).voronoi([-W, -H, 2 * W, 2 * H])
      : null;
  for (const ring of rings(c.geometry)) {
    if (area(ring) < MIN_AREA) continue;
    const [cx, cy] = centroid(ring);
    const near = Math.min(...cands.map((id) => Math.hypot(seeds[id][0] - cx, seeds[id][1] - cy)));
    if (near > (cands.length > 1 ? MAX_DIST : MAX_DIST_SINGLE)) continue;
    if (!voronoi || BY_ISLAND.has(name)) {
      const best = cands.reduce((a, b) =>
        Math.hypot(seeds[a][0] - cx, seeds[a][1] - cy) <= Math.hypot(seeds[b][0] - cx, seeds[b][1] - cy) ? a : b);
      pieces[best].push([ring]);
      continue;
    }
    cands.forEach((id, i) => {
      const cell = voronoi.cellPolygon(i) as Ring;
      for (const p of polygonClipping.intersection([ring], [cell])) pieces[id].push(p);
    });
  }
}
if (unassigned.size) throw new Error(`Paesi non trovati nei dati: ${[...unassigned].join(', ')}`);

const round = (v: number) => Math.round(v * 10) / 10;
const shapes: Record<string, MultiPolygon> = {};
for (const t of TERRITORIES) {
  if (!pieces[t.id].length) throw new Error(`Territorio senza terre: ${t.id}`);
  const merged = polygonClipping.union(pieces[t.id][0], ...pieces[t.id].slice(1));
  shapes[t.id] = merged
    .map((poly) => poly.map((ring) => ring.map(([x, y]) => [round(x), round(y)] as [number, number])))
    .filter((poly) => area(poly[0]) >= MIN_AREA);
}

/** Semplificazione leggera (Douglas–Peucker) per tenere il file piccolo; l'anello chiuso viene spezzato in due */
function simplify(ring: [number, number][]): [number, number][] {
  let far = 0, best = -1;
  for (let i = 1; i < ring.length - 1; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > best) { best = d; far = i; }
  }
  if (far === 0) return ring;
  return [...dp(ring.slice(0, far + 1)), ...dp(ring.slice(far)).slice(1)];
}

function dp(ring: [number, number][], eps = 0.6): [number, number][] {
  if (ring.length < 5) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack: [number, number][] = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1, idx = -1;
    const [ax, ay] = ring[a], [bx, by] = ring[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - ring[i][1]) - (ax - ring[i][0]) * (by - ay)) / len;
      if (d > best) { best = d; idx = i; }
    }
    if (best > eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}

/** Territori che si toccano davvero: condividono almeno due vertici del confine originale */
const key = (p: [number, number]) => `${p[0]}|${p[1]}`;
const vertexSets = Object.fromEntries(
  TERRITORIES.map((t) => [t.id, new Set(shapes[t.id].flatMap((poly) => poly.flatMap((r) => r.map(key))))]),
);
const touching: [string, string][] = [];
for (let i = 0; i < TERRITORIES.length; i++)
  for (let j = i + 1; j < TERRITORIES.length; j++) {
    const a = TERRITORIES[i].id, b = TERRITORIES[j].id;
    let shared = 0;
    for (const v of vertexSets[a]) if (vertexSets[b].has(v) && ++shared >= 2) break;
    if (shared >= 2) touching.push([a, b]);
  }

const pathOf = (mp: MultiPolygon) =>
  mp.map((poly) => poly.map((r) => {
    const s = simplify(r as [number, number][]);
    return 'M' + s.slice(0, -1).map(([x, y]) => `${x} ${y}`).join('L') + 'Z';
  }).join('')).join('');

const paths = Object.fromEntries(TERRITORIES.map((t) => [t.id, pathOf(shapes[t.id])]));
const labels = Object.fromEntries(TERRITORIES.map((t) => [t.id, seeds[t.id].map((v) => Math.round(v)) as [number, number]]));

const graticule = geoPath(projection)(geoGraticule().step([30, 30]).extentMajor([[-180, -80], [180, 80]])())!
  .replace(/(\d+\.\d)\d+/g, '$1');

const out = `// GENERATO da scripts/gen-world.ts (npm run gen:world): non modificare a mano.
// Dati geografici: Natural Earth 1:50m (dominio pubblico), tramite world-atlas.

export const WORLD_WIDTH = ${W};
export const WORLD_HEIGHT = ${H};

/** Punto dell'etichetta di ogni territorio, in coordinate della carta */
export const LABELS: Record<string, [number, number]> = ${JSON.stringify(labels)};

/** Coppie di territori con un confine terrestre reale sulla carta */
export const TOUCHING: [string, string][] = ${JSON.stringify(touching)};

/** Meridiani e paralleli ogni 30° */
export const GRATICULE = ${JSON.stringify(graticule)};

export const PATHS: Record<string, string> = ${JSON.stringify(paths, null, 0).replace(/","/g, '",\n"')};
`;
writeFileSync(new URL('../src/ui/map/world.ts', import.meta.url), out);
console.log(`world.ts: ${(out.length / 1024).toFixed(0)} KB, ${W}x${H}, ${touching.length} confini terrestri`);
console.log(touching.map((p) => p.join('-')).join(' '));
