import { CARDS } from '../src/engine/cards.ts';
import { CONTINENTS, LINKS, TERRITORIES } from '../src/engine/map.ts';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** SQL di seed della mappa e del mazzo, generato dalla fonte unica in src/engine */
export function generateMapSeedSql(): string {
  const continents = CONTINENTS.map((c) => `  (${q(c.id)}, ${q(c.name)}, ${c.bonus})`).join(',\n');
  const territories = TERRITORIES.map((t) => `  (${q(t.id)}, ${q(t.name)}, ${q(t.continent)})`).join(',\n');
  const links = LINKS.flatMap((l) => [`  (${q(l.a)}, ${q(l.b)}, ${q(l.kind)})`, `  (${q(l.b)}, ${q(l.a)}, ${q(l.kind)})`]).join(',\n');
  const cards = CARDS.map((c) => `  (${c.id}, ${c.territory ? q(c.territory) : 'null'}, ${q(c.symbol)})`).join(',\n');
  const ids = TERRITORIES.map((t) => q(t.id)).join(', ');
  // Se la mappa è cambiata, le partite salvate non sono più compatibili: si eliminano insieme ai territori rimossi
  const upgrade = `do $$ begin
  if to_regclass('public.games') is not null
     and exists (select 1 from public.map_territories where id not in (${ids})) then
    delete from public.games where true;
  end if;
end $$;
delete from public.map_links where true;
delete from public.map_cards where true;
delete from public.map_territories where id not in (${ids});`;
  return [
    upgrade,
    `insert into public.map_continents (id, name, bonus) values\n${continents}\non conflict (id) do update set name = excluded.name, bonus = excluded.bonus;`,
    `insert into public.map_territories (id, name, continent_id) values\n${territories}\non conflict (id) do update set name = excluded.name, continent_id = excluded.continent_id;`,
    `insert into public.map_links (a, b, kind) values\n${links};`,
    `insert into public.map_cards (id, territory_id, symbol) values\n${cards}\non conflict (id) do update set territory_id = excluded.territory_id, symbol = excluded.symbol;`,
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
