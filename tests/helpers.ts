import { applyAction, createLobby, createRng, startGame, TERRITORY_IDS } from '../src/engine/index.ts';
import type { Action, GameState, PlayerId, Rng, TerritoryId } from '../src/engine/index.ts';

export function lobby(n: number) {
  return createLobby(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: `c${i}`, avatar: 'a' })));
}

export const newGame = (n = 4, seed = 42): GameState => startGame(lobby(n), createRng(seed));

/** Rng che produce esattamente le facce indicate (1..6), poi un seed */
export function diceRng(faces: number[], fallbackSeed = 7): Rng {
  const fb = createRng(fallbackSeed);
  let i = 0;
  return () => (i < faces.length ? (faces[i++] - 0.5) / 6 : fb());
}

export const seatId = (s: GameState, seat: number): PlayerId => s.players.find((p) => p.seat === seat)!.id;

/**
 * Partita su misura: preparazione conclusa, tutti i territori al giocatore `rest` con 1 armata,
 * poi le assegnazioni esplicite. Turno del seat 0 nella fase indicata (default attacco), nessun obiettivo.
 */
export function board(
  n: number,
  assign: Record<TerritoryId, [seat: number, troops: number]>,
  opts: { rest?: number; phase?: GameState['phase']; round?: number } = {},
): GameState {
  const s = newGame(n);
  for (const t of TERRITORY_IDS) s.territories[t] = { owner: seatId(s, opts.rest ?? n - 1), troops: 1 };
  for (const [t, [seat, troops]] of Object.entries(assign)) s.territories[t] = { owner: seatId(s, seat), troops };
  s.players.forEach((p) => {
    p.objective = null;
    p.target = null;
    p.setupLeft = 0;
    p.cards = [];
  });
  s.currentSeat = 0;
  s.phase = opts.phase ?? 'attack';
  s.round = opts.round ?? 1;
  s.turn = { reinforcementsLeft: 0, conquered: false, pendingConquest: null, battle: null, setupQuota: 0, setupPlaced: 0 };
  return s;
}

export const act = (s: GameState, a: Action, rng: Rng = createRng(1)) => applyAction(s, a, rng);

/** Attacco completo: tiro dell'attaccante e difesa col massimo dei dadi (o `defense`) */
export function fight(s: GameState, a: Extract<Action, { type: 'attack' }>, rng: Rng = createRng(1), defense?: number) {
  const declared = applyAction(s, a, rng).state;
  const b = declared.turn.battle!;
  return applyAction(declared, defense ? { type: 'defend', player: b.defender, dice: defense } : { type: 'autoDefend', player: a.player }, rng);
}

export function expectRule(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    const c = (e as { code?: string }).code;
    if (c === code) return;
    throw new Error(`atteso ${code}, ricevuto ${c ?? String(e)}`);
  }
  throw new Error(`atteso ${code}, ma l'azione è riuscita`);
}

export const troopsOnBoard = (s: GameState) => Object.values(s.territories).reduce((a, t) => a + t.troops, 0);

/** Completa la preparazione piazzando ogni giro sul primo territorio del giocatore */
export function finishSetup(s: GameState): GameState {
  while (s.phase === 'setup') {
    const me = s.players[s.currentSeat].id;
    const t = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
    s = act(s, { type: 'place', player: me, territory: t, count: s.turn.setupQuota - s.turn.setupPlaced }).state;
  }
  return s;
}
