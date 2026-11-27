import { describe, expect, it } from 'vitest';
import { ADJACENCY, CONTINENTS, LINKS, TERRITORIES, TERRITORIES_BY_CONTINENT, getLink } from '../src/engine/index.ts';
import { PATHS, TOUCHING, LABELS, WORLD_HEIGHT, WORLD_WIDTH } from '../src/ui/map/world.ts';

const key = (a: string, b: string) => [a, b].sort().join('|');

describe('mappa del mondo', () => {
  it('42 territori su 6 continenti con i conteggi previsti', () => {
    expect(TERRITORIES).toHaveLength(42);
    const counts = Object.fromEntries(CONTINENTS.map((c) => [c.id, TERRITORIES_BY_CONTINENT[c.id].length]));
    expect(counts).toEqual({ NA: 8, SA: 5, EU: 8, AF: 6, AS: 11, OC: 4 });
    expect(new Set(TERRITORIES.map((t) => t.id)).size).toBe(42);
  });

  it('bonus dei continenti', () => {
    expect(Object.fromEntries(CONTINENTS.map((c) => [c.id, c.bonus]))).toEqual({ NA: 5, SA: 3, EU: 5, AF: 4, AS: 7, OC: 2 });
  });

  it('i confini terrestri del gioco coincidono esattamente con quelli disegnati sulla carta', () => {
    const land = new Set(LINKS.filter((l) => l.kind === 'land').map((l) => key(l.a, l.b)));
    const drawn = new Set(TOUCHING.map(([a, b]) => key(a, b)));
    expect([...land].filter((k) => !drawn.has(k))).toEqual([]);
    expect([...drawn].filter((k) => !land.has(k))).toEqual([]);
  });

  it('nessuna rotta marittima tra territori che già confinano per terra; nessun doppione', () => {
    const keys = LINKS.map((l) => key(l.a, l.b));
    expect(new Set(keys).size).toBe(keys.length);
    const drawn = new Set(TOUCHING.map(([a, b]) => key(a, b)));
    for (const l of LINKS.filter((x) => x.kind === 'sea')) expect(drawn.has(key(l.a, l.b)), key(l.a, l.b)).toBe(false);
  });

  it('collegamenti intercontinentali classici di un mondo reale', () => {
    expect(getLink('alaska', 'kamchatka')?.kind).toBe('sea');
    expect(getLink('groenlandia', 'islanda')?.kind).toBe('sea');
    expect(getLink('brasile', 'occidentale')?.kind).toBe('sea');
    expect(getLink('messico', 'colombia')?.kind).toBe('land');
  });

  it('grafo connesso, adiacenza simmetrica, ogni continente connesso al suo interno', () => {
    for (const [a, list] of Object.entries(ADJACENCY)) for (const { to } of list) expect(ADJACENCY[to].some((x) => x.to === a)).toBe(true);
    const reach = (start: string, allowed: Set<string>) => {
      const seen = new Set([start]);
      const q = [start];
      while (q.length) for (const { to } of ADJACENCY[q.shift()!]) if (allowed.has(to) && !seen.has(to)) (seen.add(to), q.push(to));
      return seen.size;
    };
    expect(reach('alaska', new Set(TERRITORIES.map((t) => t.id)))).toBe(42);
    for (const c of CONTINENTS) expect(reach(TERRITORIES_BY_CONTINENT[c.id][0], new Set(TERRITORIES_BY_CONTINENT[c.id])), c.id).toBe(TERRITORIES_BY_CONTINENT[c.id].length);
  });

  it('ogni territorio ha una sagoma e un’etichetta dentro la carta', () => {
    for (const t of TERRITORIES) {
      expect(PATHS[t.id].length, t.id).toBeGreaterThan(20);
      const [x, y] = LABELS[t.id];
      expect(x > 0 && x < WORLD_WIDTH && y > 0 && y < WORLD_HEIGHT, t.id).toBe(true);
    }
  });

  it('il bonus cresce con la difficoltà di difesa (punti di accesso)', () => {
    const entries = (c: string) => TERRITORIES_BY_CONTINENT[c as 'NA'].filter((t) =>
      ADJACENCY[t].some(({ to }) => TERRITORIES.find((x) => x.id === to)!.continent !== c)).length;
    expect(entries('OC')).toBe(1);
    expect(entries('SA')).toBe(2);
    expect(entries('AS')).toBeGreaterThan(entries('NA'));
  });
});
