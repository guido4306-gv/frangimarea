import { bestTrade } from './cards.ts';
import { applyAction, GameRuleError } from './game.ts';
import { ADJACENCY, TERRITORIES_BY_CONTINENT } from './map.ts';
import { OBJECTIVE_BY_ID } from './objectives.ts';
import { attackTargets, currentPlayer, fortifyTargets, maxAttackDice, ownedBy } from './rules.ts';
import type { Action, GameState, Rng, TerritoryId } from './types.ts';

// Bot semplice per le simulazioni di bilanciamento. Lo stesso algoritmo (semplificato) gira sul server
// in private.bot_turn (supabase/schema.sql) per i bot aggiunti dall'host.

function wantedTerritories(s: GameState, me: string): Set<TerritoryId> {
  const p = s.players.find((x) => x.id === me)!;
  const def = p.objective ? OBJECTIVE_BY_ID[p.objective] : undefined;
  return new Set(def?.continents?.flatMap((c) => TERRITORIES_BY_CONTINENT[c]) ?? []);
}

/** Territori propri che confinano con un nemico, i più forti per primi */
export function frontier(s: GameState, me: string): TerritoryId[] {
  return ownedBy(s, me)
    .filter((t) => ADJACENCY[t].some(({ to }) => s.territories[to].owner !== me))
    .sort((a, b) => s.territories[b].troops - s.territories[a].troops || a.localeCompare(b));
}

function step(s: GameState, a: Action, rng: Rng): GameState | null {
  try {
    return applyAction(s, a, rng).state;
  } catch (e) {
    if (e instanceof GameRuleError) return null;
    throw e;
  }
}

/** Gioca il turno (o il giro di preparazione) del giocatore corrente */
export function playBotTurn(start: GameState, rng: Rng): GameState {
  let s = start;
  const me = currentPlayer(s).id;
  const run = (a: Action) => {
    const next = step(s, a, rng);
    if (next) s = next;
    return !!next;
  };
  const wanted = wantedTerritories(s, me);
  const pick = () => {
    const f = frontier(s, me);
    const pref = f.filter((t) => wanted.has(t));
    return (pref.length ? pref : f)[0] ?? ownedBy(s, me)[0];
  };

  if (s.phase === 'setup') {
    run({ type: 'place', player: me, territory: pick(), count: s.turn.setupQuota - s.turn.setupPlaced });
    return s;
  }

  for (let t = bestTrade(s, me, currentPlayer(s).cards); t; t = bestTrade(s, me, currentPlayer(s).cards))
    if (!run({ type: 'trade', player: me, cards: t.cards })) break;
  if (s.turn.reinforcementsLeft > 0) run({ type: 'place', player: me, territory: pick(), count: s.turn.reinforcementsLeft });
  if (s.status !== 'active') return s;
  run({ type: 'beginAttack', player: me });

  for (let guard = 0; guard < 80 && s.status === 'active' && currentPlayer(s).id === me; guard++) {
    let best: { from: TerritoryId; to: TerritoryId; score: number } | null = null;
    for (const from of frontier(s, me)) {
      const ft = s.territories[from].troops;
      if (ft < 3) continue;
      for (const to of attackTargets(s, me, from)) {
        const score = ft / (s.territories[to].troops + 1) + (wanted.has(to) ? 0.5 : 0);
        if (score > 1.4 && (!best || score > best.score)) best = { from, to, score };
      }
    }
    if (!best) break;
    if (!run({ type: 'attack', player: me, from: best.from, to: best.to, dice: maxAttackDice(s.territories[best.from].troops) })) break;
    // nelle simulazioni il difensore usa sempre il massimo dei dadi
    if (!run({ type: 'autoDefend', player: me })) break;
    const pc = s.turn.pendingConquest;
    if (pc) run({ type: 'occupy', player: me, count: Math.max(pc.min, s.territories[pc.from].troops - 1 - Math.floor((s.territories[pc.from].troops - 1) / 3)) });
  }
  if (s.status !== 'active' || currentPlayer(s).id !== me) return s;

  // spostamento: dal territorio interno più forte verso un confinante di frontiera
  const front = new Set(frontier(s, me));
  const interior = ownedBy(s, me)
    .filter((t) => !front.has(t) && s.territories[t].troops > 1)
    .sort((a, b) => s.territories[b].troops - s.territories[a].troops);
  for (const from of interior) {
    const to = fortifyTargets(s, me, from).find((t) => front.has(t));
    if (to && run({ type: 'fortify', player: me, from, to, count: s.territories[from].troops - 1 })) return s;
  }
  run({ type: 'endTurn', player: me });
  return s;
}

export function simulateGame(s: GameState, rng: Rng, maxSteps = 4000): GameState {
  for (let i = 0; i < maxSteps && s.status === 'active'; i++) s = playBotTurn(s, rng);
  return s;
}
