import {
  ADJACENCY, arePactPartners, canTraverse, isConnectedThroughOwn, TERRITORY_IDS,
} from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';
export interface Highlights {
  selected: string | null;
  target: string | null;
  /** territori propri da cui si può agire */
  sources: Set<string>;
  /** nemici attaccabili */
  attackable: Set<string>;
  /** destinazioni di spostamento / scelte valide */
  reachable: Set<string>;
  /** miei territori di confine, da difendere */
  threatened: Set<string>;
}

export type Mode = 'normal' | 'artiglieria' | 'fortificazione';

export interface Selection {
  selected: string | null;
  target: string | null;
  mode: Mode;
}

export const EMPTY: Selection = { selected: null, target: null, mode: 'normal' };

const hostile = (s: GameState, me: string, other: string | null) =>
  !!other && other !== me && !arePactPartners(s, me, other) && s.turn.betrayedPlayer !== other;

export function attackTargets(s: GameState, me: string, from: string): string[] {
  const t = s.territories[from];
  if (t.owner !== me || t.troops < 2) return [];
  return ADJACENCY[from]
    .map((a) => a.to)
    .filter((to) => hostile(s, me, s.territories[to].owner) && canTraverse(s, me, from, to));
}

export function artilleryTargets(s: GameState, me: string): string[] {
  return TERRITORY_IDS.filter((id) => {
    const t = s.territories[id];
    return (
      hostile(s, me, t.owner) && t.troops >= 2 &&
      ADJACENCY[id].some(({ to }) => s.territories[to].owner === me && s.territories[to].troops >= 2 && canTraverse(s, me, to, id))
    );
  });
}

export function fortifyDestinations(s: GameState, me: string, from: string): string[] {
  if (s.territories[from].owner !== me || s.territories[from].troops < 2) return [];
  return TERRITORY_IDS.filter((to) => to !== from && isConnectedThroughOwn(s, me, from, to));
}

/** Territori miei che un avversario potrebbe attaccare con le maree attuali */
export function threatenedTerritories(s: GameState, me: string): string[] {
  return TERRITORY_IDS.filter(
    (id) =>
      s.territories[id].owner === me &&
      ADJACENCY[id].some(({ to }) => {
        const o = s.territories[to].owner;
        return !!o && o !== me && !arePactPartners(s, me, o) && canTraverse(s, o, to, id);
      }),
  );
}

export function highlightsFor(s: GameState, me: string, myTurn: boolean, sel: Selection): Highlights {
  const h: Highlights = {
    selected: sel.selected,
    target: sel.target,
    sources: new Set(),
    attackable: new Set(),
    reachable: new Set(),
    threatened: new Set(),
  };
  if (s.status !== 'active') return h;
  if (!myTurn) {
    h.threatened = new Set(threatenedTerritories(s, me));
    return h;
  }
  const pc = s.turn.pendingConquest;
  if (pc) {
    h.selected = pc.from;
    h.target = pc.to;
    return h;
  }
  const mine = TERRITORY_IDS.filter((t) => s.territories[t].owner === me);
  if (sel.mode === 'artiglieria') {
    h.attackable = new Set(artilleryTargets(s, me));
  } else if (sel.mode === 'fortificazione') {
    h.reachable = new Set(mine.filter((t) => !s.territories[t].fortified));
  } else if (s.phase === 'reinforce') {
    h.threatened = new Set(threatenedTerritories(s, me));
  } else if (s.phase === 'attack') {
    if (sel.selected) h.attackable = new Set(attackTargets(s, me, sel.selected));
    else h.sources = new Set(mine.filter((t) => attackTargets(s, me, t).length));
  } else {
    if (sel.selected) h.reachable = new Set(fortifyDestinations(s, me, sel.selected));
    else h.sources = new Set(mine.filter((t) => fortifyDestinations(s, me, t).length));
  }
  return h;
}

/** Cosa succede toccando un territorio */
export function tapTerritory(s: GameState, me: string, myTurn: boolean, sel: Selection, id: string | null): Selection {
  if (!id) return { ...EMPTY, mode: sel.mode };
  const inspect: Selection = { selected: sel.selected === id ? null : id, target: null, mode: 'normal' };
  if (!myTurn || s.status !== 'active' || s.turn.pendingConquest) return inspect;
  if (sel.mode !== 'normal') return { ...sel, selected: id };
  const mine = s.territories[id].owner === me;
  if (s.phase === 'attack' && sel.selected && !mine && attackTargets(s, me, sel.selected).includes(id))
    return { ...sel, target: id };
  if (s.phase === 'fortify' && sel.selected && fortifyDestinations(s, me, sel.selected).includes(id))
    return { ...sel, target: id };
  if (mine) return sel.selected === id && s.phase !== 'reinforce' ? EMPTY : { selected: id, target: null, mode: 'normal' };
  return inspect;
}
