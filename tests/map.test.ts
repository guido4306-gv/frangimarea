import { describe, expect, it } from 'vitest';
import { ADJACENCY, LINKS, REGIONS, TERRITORIES, TERRITORIES_BY_REGION, getLink } from '../src/engine/index.ts';

describe('mappa di Pangea Sommersa', () => {
  it('ha 26 territori in 6 regioni', () => {
    expect(TERRITORIES).toHaveLength(26);
    expect(REGIONS).toHaveLength(6);
    for (const r of REGIONS) expect(TERRITORIES_BY_REGION[r.id].length).toBeGreaterThanOrEqual(4);
  });

  it('id univoci e regioni valide', () => {
    expect(new Set(TERRITORIES.map((t) => t.id)).size).toBe(26);
    for (const t of TERRITORIES) expect(REGIONS.map((r) => r.id)).toContain(t.region);
  });

  it('nessun collegamento duplicato, auto-anello o verso territori inesistenti', () => {
    const ids = new Set(TERRITORIES.map((t) => t.id));
    const keys = new Set<string>();
    for (const l of LINKS) {
      expect(ids.has(l.a) && ids.has(l.b)).toBe(true);
      expect(l.a).not.toBe(l.b);
      const k = [l.a, l.b].sort().join('|');
      expect(keys.has(k)).toBe(false);
      keys.add(k);
    }
  });

  it('adiacenza simmetrica', () => {
    for (const [a, list] of Object.entries(ADJACENCY))
      for (const { to, kind } of list) expect(ADJACENCY[to].some((x) => x.to === a && x.kind === kind)).toBe(true);
    expect(getLink('cg1', 'mr1')).toEqual(getLink('mr1', 'cg1'));
  });

  it('grafo connesso usando solo collegamenti terrestri + marittimi (senza guadi)', () => {
    const seen = new Set(['cg1']);
    const q = ['cg1'];
    while (q.length) {
      const c = q.shift()!;
      for (const { to, kind } of ADJACENCY[c]) if (kind !== 'ford' && !seen.has(to)) (seen.add(to), q.push(to));
    }
    expect(seen.size).toBe(26);
  });

  it('ogni territorio ha almeno 2 vicini; nessuno è un vicolo cieco', () => {
    for (const t of TERRITORIES) expect(ADJACENCY[t.id].length).toBeGreaterThanOrEqual(2);
  });

  it('ogni regione è internamente connessa', () => {
    for (const r of REGIONS) {
      const members = new Set(TERRITORIES_BY_REGION[r.id]);
      const start = [...members][0];
      const seen = new Set([start]);
      const q = [start];
      while (q.length) {
        const c = q.shift()!;
        for (const { to } of ADJACENCY[c]) if (members.has(to) && !seen.has(to)) (seen.add(to), q.push(to));
      }
      expect(seen.size, r.id).toBe(members.size);
    }
  });

  it('bonus regionali proporzionati ai punti di accesso', () => {
    for (const r of REGIONS) {
      const members = TERRITORIES_BY_REGION[r.id];
      const borders = members.filter((t) =>
        ADJACENCY[t].some(({ to }) => TERRITORIES.find((x) => x.id === to)!.region !== r.id),
      ).length;
      expect(r.bonus).toBeGreaterThanOrEqual(2);
      expect(r.bonus).toBeLessThanOrEqual(Math.max(2, borders));
    }
  });

  it('territori strategici: 2 Fari, 3 Sorgenti, 2 Bastioni, 2 Cantieri', () => {
    const count = (s: string) => TERRITORIES.filter((t) => t.special === s).length;
    expect(count('faro')).toBe(2);
    expect(count('sorgente')).toBe(3);
    expect(count('bastione')).toBe(2);
    expect(count('cantiere')).toBe(2);
  });

  it('la Caldera Madre è raggiungibile solo dal Cuore Fuso', () => {
    for (const { to } of ADJACENCY['cf1']) expect(to.startsWith('cf')).toBe(true);
  });

  it('collegamenti speciali: Rotta dei Fari e Rotta dei Mercanti', () => {
    expect(getLink('cg3', 'av2')?.kind).toBe('sea');
    expect(getLink('cs4', 'mr1')?.kind).toBe('sea');
    expect(LINKS.filter((l) => l.kind === 'ford')).toHaveLength(3);
  });
});
