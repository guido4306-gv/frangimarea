import { applyAction, GameRuleError } from './game.ts';
import { ADJACENCY, TERRITORIES_BY_REGION } from './map.ts';
import { OBJECTIVE_BY_ID } from './objectives.ts';
import {
  activePactOf,
  alivePlayers,
  canTraverse,
  currentPlayer,
  maxAttackDice,
  ownedBy,
  protocolCost,
  scoreOf,
  arePactPartners,
} from './rules.ts';
import type { Action, GameState, PlayerId, Rng, TerritoryId } from './types.ts';

// Bot euristico semplice: serve per le simulazioni di bilanciamento (e in futuro come
// sostituto per i giocatori AFK). Non bara: usa solo informazioni pubbliche + il proprio obiettivo.

function targetTerritories(state: GameState, me: PlayerId): Set<TerritoryId> {
  const p = state.players.find((x) => x.id === me)!;
  const def = p.objective ? OBJECTIVE_BY_ID[p.objective] : undefined;
  const out = new Set<TerritoryId>();
  if (def?.regions) for (const r of def.regions) for (const t of TERRITORIES_BY_REGION[r]) out.add(t);
  return out;
}

function frontier(state: GameState, me: PlayerId): TerritoryId[] {
  return ownedBy(state, me).filter((t) =>
    ADJACENCY[t].some(({ to }) => state.territories[to].owner !== me),
  );
}

function step(state: GameState, act: Action, rng: Rng): GameState | null {
  try {
    return applyAction(state, act, rng).state;
  } catch (e) {
    if (e instanceof GameRuleError) return null;
    throw e;
  }
}

/** Gioca un intero turno del giocatore corrente. Restituisce il nuovo stato. */
export function playBotTurn(start: GameState, rng: Rng, aggression = 1): GameState {
  let state = start;
  const me = currentPlayer(state).id;
  const wanted = targetTerritories(state, me);
  const run = (a: Action) => {
    const next = step(state, a, rng);
    if (next) state = next;
    return !!next;
  };

  // Diplomazia: chi è indietro cerca un patto con il leader (lo "frena")
  if (!activePactOf(state, me) && rng() < 0.3) {
    const leader = alivePlayers(state)
      .filter((p) => p.id !== me)
      .sort((a, b) => scoreOf(state, b.id) - scoreOf(state, a.id))[0];
    if (leader) {
      const proposed = step(state, { type: 'proposePact', player: me, target: leader.id }, rng);
      if (proposed) {
        state = proposed;
        const pact = state.pacts[state.pacts.length - 1];
        // Il destinatario accetta se non è nettamente in testa
        if (scoreOf(state, leader.id) <= scoreOf(state, me) + 6 && rng() < 0.6)
          run({ type: 'respondPact', player: leader.id, pactId: pact.id, accept: true });
        else run({ type: 'respondPact', player: leader.id, pactId: pact.id, accept: false });
      }
    }
  }

  // Rinforzi
  if (currentPlayer(state).energy >= protocolCost(state, 'mobilitazione') + 2)
    run({ type: 'useProtocol', player: me, protocol: 'mobilitazione' });
  while (state.status === 'active' && state.turn.reinforcementsLeft > 0) {
    const fr = frontier(state, me);
    const pool = fr.length ? fr : ownedBy(state, me);
    pool.sort((a, b) => (wanted.has(b) ? 1 : 0) - (wanted.has(a) ? 1 : 0) || state.territories[b].troops - state.territories[a].troops);
    const pick = pool[Math.floor(rng() * Math.min(3, pool.length))];
    run({ type: 'place', player: me, territory: pick, count: 1 });
  }
  if (!run({ type: 'beginAttack', player: me })) run({ type: 'beginFortify', player: me });

  // Attacchi: finché c'è un vantaggio sufficiente
  for (let guard = 0; guard < 60 && state.status === 'active' && currentPlayer(state).id === me; guard++) {
    let best: { from: TerritoryId; to: TerritoryId; score: number } | null = null;
    for (const from of ownedBy(state, me)) {
      const ft = state.territories[from];
      if (ft.troops < 3) continue;
      for (const { to } of ADJACENCY[from]) {
        const tt = state.territories[to];
        if (tt.owner === me || !tt.owner) continue;
        if (arePactPartners(state, me, tt.owner) || state.turn.betrayedPlayer === tt.owner) continue;
        if (!canTraverse(state, me, from, to)) continue;
        const ratio = ft.troops / (tt.troops + (tt.fortified ? 1 : 0) + 0.5);
        const s = ratio + (wanted.has(to) ? 0.8 : 0);
        if (s > 1.3 / aggression && (!best || s > best.score)) best = { from, to, score: s };
      }
    }
    if (!best) break;
    const dice = maxAttackDice(state, state.territories[best.from].troops);
    if (!run({ type: 'attack', player: me, from: best.from, to: best.to, dice })) break;
    if (state.turn.pendingConquest) {
      const pc = state.turn.pendingConquest;
      const avail = state.territories[pc.from].troops - 1;
      run({ type: 'occupy', player: me, count: Math.max(pc.min, Math.ceil(avail * 0.7)) });
    }
  }
  if (state.status !== 'active' || currentPlayer(state).id !== me) return state;

  // Fortifica il territorio di frontiera più debole se possibile, poi a fine turno
  const fr = frontier(state, me);
  const interior = ownedBy(state, me).filter((t) => !fr.includes(t) && state.territories[t].troops > 1);
  if (interior.length && fr.length) {
    interior.sort((a, b) => state.territories[b].troops - state.territories[a].troops);
    fr.sort((a, b) => state.territories[a].troops - state.territories[b].troops);
    for (const to of fr) {
      if (run({ type: 'fortify', player: me, from: interior[0], to, count: state.territories[interior[0]].troops - 1 }))
        return state;
    }
  }
  run({ type: 'endTurn', player: me });
  return state;
}

export function simulateGame(state: GameState, rng: Rng, maxTurns = 2000, aggressionBySeat?: number[]): GameState {
  for (let i = 0; i < maxTurns && state.status === 'active'; i++) {
    state = playBotTurn(state, rng, aggressionBySeat?.[state.currentSeat] ?? 1);
  }
  return state;
}
