import { ADJACENCY, attackTargets, fortifyTargets, TERRITORY_IDS } from '../engine/index.ts';
import type { GameState } from '../engine/index.ts';

export interface Highlights {
  selected: string | null;
  target: string | null;
  /** territori propri da cui si può agire adesso */
  sources: Set<string>;
  /** nemici attaccabili dal territorio selezionato */
  attackable: Set<string>;
  /** destinazioni dello spostamento */
  reachable: Set<string>;
}

export interface Selection {
  selected: string | null;
  target: string | null;
}

export const EMPTY: Selection = { selected: null, target: null };

const mine = (s: GameState, me: string) => TERRITORY_IDS.filter((t) => s.territories[t].owner === me);

/** Territori propri che confinano con un nemico */
export const borderTerritories = (s: GameState, me: string) =>
  mine(s, me).filter((t) => ADJACENCY[t].some(({ to }) => s.territories[to].owner !== me));

export function highlightsFor(s: GameState, me: string, myTurn: boolean, sel: Selection): Highlights {
  const h: Highlights = { selected: sel.selected, target: sel.target, sources: new Set(), attackable: new Set(), reachable: new Set() };
  if (s.status !== 'active') return h;
  // battaglia in corso: tutti vedono da dove parte e dove arriva
  if (s.turn.battle) return { ...h, selected: s.turn.battle.from, target: s.turn.battle.to };
  if (!myTurn) return h;
  const pc = s.turn.pendingConquest;
  if (pc) return { ...h, selected: pc.from, target: pc.to };
  if (s.phase === 'setup' || s.phase === 'reinforce') {
    if (!sel.selected) h.sources = new Set(borderTerritories(s, me));
  } else if (s.phase === 'attack') {
    if (sel.selected) h.attackable = new Set(attackTargets(s, me, sel.selected));
    else h.sources = new Set(mine(s, me).filter((t) => attackTargets(s, me, t).length));
  } else if (sel.selected) h.reachable = new Set(fortifyTargets(s, me, sel.selected));
  else h.sources = new Set(mine(s, me).filter((t) => fortifyTargets(s, me, t).length));
  return h;
}

/** Cosa succede toccando un territorio (o il mare, id null) */
export function tapTerritory(s: GameState, me: string, myTurn: boolean, sel: Selection, id: string | null): Selection {
  if (!id) return EMPTY;
  const inspect = { selected: sel.selected === id ? null : id, target: null };
  if (!myTurn || s.status !== 'active' || s.turn.pendingConquest || s.turn.battle) return inspect;
  const own = s.territories[id].owner === me;
  if (s.phase === 'attack' && sel.selected && !own && attackTargets(s, me, sel.selected).includes(id)) return { ...sel, target: id };
  if (s.phase === 'fortify' && sel.selected && fortifyTargets(s, me, sel.selected).includes(id)) return { ...sel, target: id };
  if (own) return sel.selected === id && !sel.target ? EMPTY : { selected: id, target: null };
  return inspect;
}
