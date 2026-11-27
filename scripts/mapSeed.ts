import { LINKS, REGIONS, TERRITORIES } from '../src/engine/map.ts';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** SQL di seed della mappa generato dalla fonte unica src/engine/map.ts */
export function generateMapSeedSql(): string {
  const regions = REGIONS.map((r) => `  (${q(r.id)}, ${q(r.name)}, ${r.bonus})`).join(',\n');
  const territories = TERRITORIES.map(
    (t) => `  (${q(t.id)}, ${q(t.name)}, ${q(t.region)}, ${t.special ? q(t.special) : 'null'})`,
  ).join(',\n');
  const links = LINKS.flatMap((l) => [
    `  (${q(l.a)}, ${q(l.b)}, ${q(l.kind)})`,
    `  (${q(l.b)}, ${q(l.a)}, ${q(l.kind)})`,
  ]).join(',\n');
  return [
    `insert into public.map_regions (id, name, bonus) values\n${regions}\non conflict (id) do update set name = excluded.name, bonus = excluded.bonus;`,
    `insert into public.map_territories (id, name, region_id, special) values\n${territories}\non conflict (id) do update set name = excluded.name, region_id = excluded.region_id, special = excluded.special;`,
    `delete from public.map_links;`,
    `insert into public.map_links (a, b, kind) values\n${links};`,
  ].join('\n\n');
}

export const SEED_BEGIN = '-- @@MAP_SEED_BEGIN@@ (generato da `npm run gen:map-sql`, non modificare a mano)';
export const SEED_END = '-- @@MAP_SEED_END@@';

export function extractSeed(schema: string): string {
  const a = schema.indexOf(SEED_BEGIN);
  const b = schema.indexOf(SEED_END);
  if (a < 0 || b < 0) throw new Error('marker del seed non trovati');
  return schema.slice(a + SEED_BEGIN.length, b).trim();
}
