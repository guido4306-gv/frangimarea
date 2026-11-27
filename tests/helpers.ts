import { createLobby, startGame, createRng, applyAction, TERRITORY_IDS } from '../src/engine/index.ts';
import type { Action, GameState, Rng, TerritoryId, PlayerId, EventId } from '../src/engine/index.ts';

export function newGame(n = 4, seed = 42): GameState {
  const lobby = createLobby(
    Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: `c${i}`, avatar: 'a' })),
  );
  return startGame(lobby, createRng(seed));
}

/** Rng che produce esattamente le facce indicate (1..6), poi ripiega su un seed */
export function diceRng(faces: number[], fallbackSeed = 7): Rng {
  const fb = createRng(fallbackSeed);
  let i = 0;
  return () => (i < faces.length ? (faces[i++] - 0.5) / 6 : fb());
}

/** Id del giocatore al seat indicato */
export const seatId = (s: GameState, seat: number): PlayerId => s.players.find((p) => p.seat === seat)!.id;

/**
 * Stato su misura: tutti i territori al `rest` (1 truppa), poi le assegnazioni esplicite.
 * Il turno è del seat 0, in fase di attacco, senza rinforzi pendenti.
 */
export function board(
  n: number,
  assign: Record<TerritoryId, [seat: number, troops: number]>,
  opts: { rest?: number; event?: EventId; phase?: GameState['phase']; round?: number } = {},
): GameState {
  const s = newGame(n);
  const restSeat = opts.rest ?? n - 1;
  for (const t of TERRITORY_IDS) s.territories[t] = { owner: seatId(s, restSeat), troops: 1, fortified: false };
  for (const [t, [seat, troops]] of Object.entries(assign))
    s.territories[t] = { owner: seatId(s, seat), troops, fortified: false };
  s.currentSeat = 0;
  s.phase = opts.phase ?? 'attack';
  s.turn.reinforcementsLeft = 0;
  s.event = opts.event ?? 'calma';
  s.round = opts.round ?? 3;
  // Gli obiettivi vengono assegnati esplicitamente nei test che li riguardano
  s.players.forEach((p) => (p.objective = null));
  return s;
}

export function act(s: GameState, a: Action, rng: Rng = createRng(1)) {
  return applyAction(s, a, rng);
}

export function expectRule(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    const c = (e as { code?: string }).code;
    if (c === code) return;
    throw new Error(`expected rule ${code}, got ${c ?? String(e)}`);
  }
  throw new Error(`expected rule ${code}, but action succeeded`);
}

export function totalTroopsOnBoard(s: GameState) {
  return Object.values(s.territories).reduce((a, t) => a + t.troops, 0);
}
