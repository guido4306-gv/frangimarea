import { rollBattle } from './combat.ts';
import {
  BETRAYAL_COMPENSATION,
  BETRAYAL_ENERGY_PENALTY,
  CONQUEST_ENERGY_BONUS,
  DEFAULT_MAX_ROUNDS,
  DEFAULT_TURN_SECONDS,
  EVENT_DECK,
  FIRST_LANDING_MAX_PLAYERS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MOBILITAZIONE_TROOPS,
  OBJECTIVE_MIN_ROUND,
  PRESTIGE_START_ROUND,
  PACT_COOLDOWN_ROUNDS,
  PACT_DURATION_ROUNDS,
  STARTING_ENERGY_BASE,
  STARTING_TROOPS,
  SEAT_TROOP_BONUS,
  TRAITOR_ROUNDS,
} from './constants.ts';
import { REGIONS, TERRITORIES_BY_REGION, TERRITORY_IDS } from './map.ts';
import { OBJECTIVES, isObjectiveMet } from './objectives.ts';
import { randInt, shuffle } from './rng.ts';
import {
  activePactOf,
  alivePlayers,
  arePactPartners,
  canTraverse,
  capEnergy,
  computeEnergyIncome,
  computeReinforcements,
  currentPlayer,
  defenderDiceFor,
  isConnectedThroughOwn,
  maxAttackDice,
  ownedBy,
  pactPartner,
  playerById,
  protocolCost,
  ranking,
  scoreOf,
  territoryCount,
} from './rules.ts';
import type {
  Action,
  BattleResult,
  GameSettings,
  GameState,
  PlayerId,
  PlayerState,
  ProtocolId,
  Rng,
  TerritoryId,
  WinReason,
} from './types.ts';
import { ADJACENCY } from './map.ts';

export class GameRuleError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'GameRuleError';
  }
}

const fail = (code: string, msg?: string): never => {
  throw new GameRuleError(code, msg);
};

export interface NewPlayer {
  id: PlayerId;
  name: string;
  color: string;
  avatar: string;
}

export function createLobby(players: NewPlayer[], settings: Partial<GameSettings> = {}): GameState {
  return {
    status: 'lobby',
    settings: {
      maxRounds: settings.maxRounds ?? DEFAULT_MAX_ROUNDS,
      turnSeconds: settings.turnSeconds ?? DEFAULT_TURN_SECONDS,
    },
    players: players.map((p, i) => ({
      ...p,
      seat: i,
      energy: 0,
      eliminated: false,
      objective: null,
      ultimatum: false,
      prestige: 0,
      traitorUntilRound: 0,
    })),
    territories: Object.fromEntries(TERRITORY_IDS.map((t) => [t, { owner: null, troops: 0, fortified: false }])),
    round: 0,
    currentSeat: 0,
    phase: 'reinforce',
    event: 'calma',
    eventDeck: [],
    eventIndex: 0,
    turn: emptyTurn(),
    pacts: [],
    winner: null,
    log: [],
    nextPactId: 1,
  };
}

function emptyTurn() {
  return {
    reinforcementsLeft: 0,
    protocolsUsed: [] as ProtocolId[],
    conquestBonusTaken: false,
    secretRoute: false,
    betrayedPlayer: null,
    pendingConquest: null,
  };
}

function log(state: GameState, actor: PlayerId | null, kind: string, data: Record<string, unknown> = {}) {
  state.log.push({ round: state.round, actor, kind, data });
}

/**
 * Distribuzione iniziale (server-side in produzione):
 * - ordine di turno casuale;
 * - territori distribuiti a rotazione partendo dall'ULTIMO seat (chi gioca dopo riceve gli eventuali extra);
 * - nessuno può iniziare con una regione completa (ridistribuzione);
 * - 1 truppa per territorio, il resto piazzato casualmente;
 * - Energia iniziale = 2 + seat; obiettivi segreti unici.
 */
export function startGame(lobby: GameState, rng: Rng): GameState {
  if (lobby.status !== 'lobby') fail('NOT_IN_LOBBY');
  const n = lobby.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail('PLAYER_COUNT');
  const state = structuredClone(lobby);

  const order = shuffle(rng, state.players.map((p) => p.id));
  state.players = order.map((id, seat) => ({ ...state.players.find((p) => p.id === id)!, seat }));

  let attempts = 0;
  for (;;) {
    attempts++;
    const deck = shuffle(rng, TERRITORY_IDS);
    for (const t of TERRITORY_IDS) state.territories[t] = { owner: null, troops: 0, fortified: false };
    deck.forEach((t, i) => {
      const seat = n - 1 - (i % n);
      state.territories[t] = { owner: state.players[seat].id, troops: 1, fortified: false };
    });
    const someoneHasRegion = REGIONS.some((r) => {
      const owners = new Set(TERRITORIES_BY_REGION[r.id].map((t) => state.territories[t].owner));
      return owners.size === 1;
    });
    if (!someoneHasRegion || attempts > 100) break;
  }

  for (const p of state.players) {
    const mine = ownedBy(state, p.id);
    let remaining = STARTING_TROOPS[n] + (SEAT_TROOP_BONUS[n]?.[p.seat] ?? 0) - mine.length;
    while (remaining-- > 0) state.territories[mine[randInt(rng, mine.length)]].troops++;
    p.energy = STARTING_ENERGY_BASE + Math.floor(p.seat / 2);
  }

  const objectives = shuffle(
    rng,
    OBJECTIVES.map((o) => o.id),
  );
  state.players.forEach((p, i) => (p.objective = objectives[i]));

  state.eventDeck = shuffle(rng, EVENT_DECK);
  state.eventIndex = 0;
  state.event = 'calma';
  state.status = 'active';
  state.round = 1;
  log(state, null, 'game_started', { order });
  beginTurn(state, 0);
  return state;
}

function beginTurn(state: GameState, seat: number) {
  state.currentSeat = seat;
  const p = currentPlayer(state);
  // Ultimatum: l'obiettivo dichiarato va mantenuto per un giro completo
  if (p.ultimatum) {
    if (p.objective && isObjectiveMet(state, p.id, p.objective)) {
      finish(state, p.id, 'objective');
      return;
    }
    p.ultimatum = false;
    log(state, p.id, 'ultimatum_failed', { objective: p.objective });
  }
  // Prestigio: misurato all'inizio del proprio turno, dopo un turno di ogni avversario
  if (state.round >= PRESTIGE_START_ROUND) {
    const gained = scoreOf(state, p.id);
    p.prestige += gained;
    log(state, p.id, 'prestige', { gained, total: p.prestige });
  }
  for (const t of Object.values(state.territories)) if (t.owner === p.id) t.fortified = false;
  state.turn = emptyTurn();
  const energy = computeEnergyIncome(state, p.id);
  p.energy = capEnergy(p.energy + energy);
  const reinf = computeReinforcements(state, p.id);
  state.turn.reinforcementsLeft = reinf.total;
  state.phase = 'reinforce';
  log(state, p.id, 'turn_started', { reinforcements: reinf.total, energy });
}

function finish(state: GameState, playerId: PlayerId, reason: WinReason) {
  state.status = 'finished';
  state.winner = { playerId, reason };
  log(state, playerId, 'game_won', { reason });
}

function startRound(state: GameState) {
  state.round++;
  state.event = state.eventDeck[state.eventIndex % state.eventDeck.length];
  state.eventIndex++;
  for (const pact of state.pacts) {
    if (pact.status === 'active' && pact.expiresAfterRound < state.round) {
      pact.status = 'ended';
      pact.endedRound = state.round - 1;
    }
    if (pact.status === 'proposed' && pact.createdRound < state.round) pact.status = 'declined';
  }
  log(state, null, 'round_started', { event: state.event });
}

function advanceTurn(state: GameState) {
  const me = currentPlayer(state);
  if (!me.ultimatum && state.round >= OBJECTIVE_MIN_ROUND && me.objective && isObjectiveMet(state, me.id, me.objective)) {
    me.ultimatum = true;
    log(state, me.id, 'ultimatum', { objective: me.objective });
  }
  const seats = state.players.length;
  let next = state.currentSeat;
  let wrapped = false;
  do {
    next = (next + 1) % seats;
    if (next === 0) wrapped = true;
  } while (state.players[next].eliminated);
  if (wrapped) {
    if (state.round >= state.settings.maxRounds) {
      const holder = alivePlayers(state)
        .filter((p) => p.ultimatum && p.objective && isObjectiveMet(state, p.id, p.objective))
        .sort((a, b) => a.seat - b.seat)[0];
      if (holder) finish(state, holder.id, 'objective');
      else finish(state, ranking(state)[0].playerId, 'score');
      return;
    }
    startRound(state);
  }
  beginTurn(state, next);
}

/** Primo Approdo: in 2 giocatori chi apre la partita non può attaccare nel round 1 */
export function isFirstLanding(state: GameState): boolean {
  return state.players.length <= FIRST_LANDING_MAX_PLAYERS && state.round === 1 && state.currentSeat === 0;
}

function assertActive(state: GameState) {
  if (state.status !== 'active') fail('GAME_NOT_ACTIVE');
}

function assertTurn(state: GameState, player: PlayerId): PlayerState {
  assertActive(state);
  const cur = currentPlayer(state);
  if (cur.id !== player) fail('NOT_YOUR_TURN');
  return cur;
}

function assertNoPending(state: GameState) {
  if (state.turn.pendingConquest) fail('PENDING_CONQUEST');
}

function assertOwn(state: GameState, player: PlayerId, t: TerritoryId) {
  const ts = state.territories[t];
  if (!ts) fail('UNKNOWN_TERRITORY');
  if (ts.owner !== player) fail('NOT_OWNER');
}

function assertCount(n: number) {
  if (!Number.isInteger(n) || n < 1) fail('BAD_COUNT');
}

function canBeHostileTarget(state: GameState, player: PlayerId, target: PlayerId | null): boolean {
  if (!target || target === player) return false;
  if (arePactPartners(state, player, target)) return false;
  if (state.turn.betrayedPlayer === target) return false;
  return true;
}

export interface ActionOutcome {
  state: GameState;
  battle?: BattleResult;
  conquered?: boolean;
}

/** Applica un'azione e restituisce un NUOVO stato. Lancia GameRuleError se l'azione non è valida. */
export function applyAction(prev: GameState, action: Action, rng: Rng): ActionOutcome {
  // `log` contiene solo gli eventi prodotti da QUESTA azione (evita stati che crescono all'infinito)
  const state = structuredClone({ ...prev, log: [] });
  switch (action.type) {
    case 'place': {
      assertTurn(state, action.player);
      if (state.phase !== 'reinforce') fail('WRONG_PHASE');
      assertOwn(state, action.player, action.territory);
      assertCount(action.count);
      if (action.count > state.turn.reinforcementsLeft) fail('NOT_ENOUGH_REINFORCEMENTS');
      state.territories[action.territory].troops += action.count;
      state.turn.reinforcementsLeft -= action.count;
      log(state, action.player, 'placed', { territory: action.territory, count: action.count });
      return { state };
    }
    case 'beginAttack': {
      assertTurn(state, action.player);
      if (state.phase !== 'reinforce') fail('WRONG_PHASE');
      if (state.turn.reinforcementsLeft > 0) fail('REINFORCEMENTS_LEFT');
      if (isFirstLanding(state)) fail('FIRST_LANDING');
      state.phase = 'attack';
      return { state };
    }
    case 'attack': {
      assertTurn(state, action.player);
      if (state.phase !== 'attack') fail('WRONG_PHASE');
      assertNoPending(state);
      assertOwn(state, action.player, action.from);
      const to = state.territories[action.to];
      if (!to) fail('UNKNOWN_TERRITORY');
      if (to.owner === action.player) fail('CANNOT_ATTACK_SELF');
      if (!ADJACENCY[action.from].some((x) => x.to === action.to)) fail('NOT_ADJACENT');
      if (!canTraverse(state, action.player, action.from, action.to)) fail('LINK_CLOSED');
      if (!canBeHostileTarget(state, action.player, to.owner)) fail('PROTECTED_BY_PACT');
      const from = state.territories[action.from];
      const maxDice = maxAttackDice(state, from.troops);
      if (maxDice < 1) fail('NOT_ENOUGH_TROOPS');
      if (!Number.isInteger(action.dice) || action.dice < 1 || action.dice > maxDice) fail('BAD_DICE');
      const defenderId = to.owner!;
      const battle = rollBattle(rng, action.dice, defenderDiceFor(state, action.to));
      from.troops -= battle.attackerLosses;
      to.troops -= battle.defenderLosses;
      log(state, action.player, 'attack', { from: action.from, to: action.to, ...battle });
      if (to.troops > 0) return { state, battle, conquered: false };

      // Conquista
      to.owner = action.player;
      to.fortified = false;
      state.turn.pendingConquest = { from: action.from, to: action.to, min: Math.min(action.dice, from.troops - 1) };
      const me = currentPlayer(state);
      if (!state.turn.conquestBonusTaken) {
        state.turn.conquestBonusTaken = true;
        me.energy = capEnergy(me.energy + CONQUEST_ENERGY_BONUS);
      }
      log(state, action.player, 'conquered', { territory: action.to, from: defenderId });
      if (territoryCount(state, defenderId) === 0) eliminate(state, defenderId, me);
      if (alivePlayers(state).length === 1) {
        doOccupy(state, state.turn.pendingConquest.min);
        finish(state, me.id, 'elimination');
      }
      return { state, battle, conquered: true };
    }
    case 'occupy': {
      assertTurn(state, action.player);
      const pc = state.turn.pendingConquest;
      if (!pc) fail('NO_PENDING_CONQUEST');
      assertCount(action.count);
      if (action.count < pc!.min || action.count > state.territories[pc!.from].troops - 1) fail('BAD_COUNT');
      doOccupy(state, action.count);
      return { state };
    }
    case 'beginFortify': {
      assertTurn(state, action.player);
      if (state.phase === 'fortify') fail('WRONG_PHASE');
      if (state.phase === 'reinforce' && state.turn.reinforcementsLeft > 0) fail('REINFORCEMENTS_LEFT');
      assertNoPending(state);
      state.phase = 'fortify';
      return { state };
    }
    case 'fortify': {
      assertTurn(state, action.player);
      if (state.phase !== 'attack' && state.phase !== 'fortify') fail('WRONG_PHASE');
      assertNoPending(state);
      assertOwn(state, action.player, action.from);
      assertOwn(state, action.player, action.to);
      if (action.from === action.to) fail('SAME_TERRITORY');
      assertCount(action.count);
      if (action.count > state.territories[action.from].troops - 1) fail('NOT_ENOUGH_TROOPS');
      if (!isConnectedThroughOwn(state, action.player, action.from, action.to)) fail('NOT_CONNECTED');
      state.territories[action.from].troops -= action.count;
      state.territories[action.to].troops += action.count;
      log(state, action.player, 'fortified', { from: action.from, to: action.to, count: action.count });
      advanceTurn(state);
      return { state };
    }
    case 'endTurn': {
      assertTurn(state, action.player);
      assertNoPending(state);
      if (state.phase === 'reinforce' && state.turn.reinforcementsLeft > 0) fail('REINFORCEMENTS_LEFT');
      log(state, action.player, 'turn_ended');
      advanceTurn(state);
      return { state };
    }
    case 'useProtocol':
      useProtocol(state, action.player, action.protocol, action.target);
      return { state };
    case 'proposePact': {
      const me = assertTurn(state, action.player);
      const target = playerById(state, action.target);
      if (!target || target.eliminated || target.id === me.id) fail('BAD_TARGET');
      if (me.traitorUntilRound >= state.round) fail('TRAITOR');
      if (activePactOf(state, me.id) || activePactOf(state, target!.id)) fail('ALREADY_IN_PACT');
      if (state.pacts.some((p) => p.status === 'proposed' && p.proposedBy === me.id)) fail('PROPOSAL_PENDING');
      const cooldown = state.pacts.some(
        (p) =>
          p.status === 'ended' &&
          ((p.a === me.id && p.b === target!.id) || (p.b === me.id && p.a === target!.id)) &&
          (p.endedRound ?? 0) + PACT_COOLDOWN_ROUNDS >= state.round,
      );
      if (cooldown) fail('PACT_COOLDOWN');
      const id = `pact-${state.nextPactId++}`;
      state.pacts.push({
        id,
        a: me.id,
        b: target!.id,
        status: 'proposed',
        proposedBy: me.id,
        createdRound: state.round,
        expiresAfterRound: 0,
        endedRound: null,
      });
      log(state, me.id, 'pact_proposed', { target: target!.id, pactId: id });
      return { state };
    }
    case 'respondPact': {
      assertActive(state);
      const pact = state.pacts.find((p) => p.id === action.pactId);
      if (!pact || pact.status !== 'proposed') fail('NO_SUCH_PROPOSAL');
      if (pact!.proposedBy === action.player || (pact!.a !== action.player && pact!.b !== action.player))
        fail('NOT_RECIPIENT');
      if (!action.accept) {
        pact!.status = 'declined';
        log(state, action.player, 'pact_declined', { pactId: pact!.id });
        return { state };
      }
      if (activePactOf(state, pact!.a) || activePactOf(state, pact!.b)) fail('ALREADY_IN_PACT');
      if (playerById(state, pact!.a)!.eliminated || playerById(state, pact!.b)!.eliminated) fail('BAD_TARGET');
      pact!.status = 'active';
      pact!.expiresAfterRound = state.round + PACT_DURATION_ROUNDS;
      for (const other of state.pacts) {
        if (other !== pact && other.status === 'proposed' && [pact!.a, pact!.b].some((x) => x === other.a || x === other.b))
          other.status = 'declined';
      }
      log(state, action.player, 'pact_accepted', { pactId: pact!.id });
      return { state };
    }
    case 'breakPact': {
      const me = assertTurn(state, action.player);
      assertNoPending(state);
      const pact = activePactOf(state, me.id);
      if (!pact) fail('NO_ACTIVE_PACT');
      const partner = playerById(state, pactPartner(pact!, me.id))!;
      pact!.status = 'ended';
      pact!.endedRound = state.round;
      state.turn.betrayedPlayer = partner.id;
      me.energy = capEnergy(me.energy - BETRAYAL_ENERGY_PENALTY);
      partner.energy = capEnergy(partner.energy + BETRAYAL_COMPENSATION);
      me.traitorUntilRound = state.round + TRAITOR_ROUNDS;
      log(state, me.id, 'pact_broken', { partner: partner.id });
      return { state };
    }
    case 'timeout': {
      assertActive(state);
      const claimer = playerById(state, action.player);
      if (!claimer || claimer.eliminated) fail('NOT_A_PLAYER');
      const cur = currentPlayer(state);
      if (state.turn.pendingConquest) doOccupy(state, state.turn.pendingConquest.min);
      const mine = ownedBy(state, cur.id).sort();
      let i = 0;
      if (mine.length === 0) state.turn.reinforcementsLeft = 0;
      while (state.turn.reinforcementsLeft > 0) {
        state.territories[mine[i++ % mine.length]].troops++;
        state.turn.reinforcementsLeft--;
      }
      log(state, cur.id, 'turn_timeout', { claimedBy: action.player });
      advanceTurn(state);
      return { state };
    }
    default:
      return fail('UNKNOWN_ACTION');
  }
}

function doOccupy(state: GameState, count: number) {
  const pc = state.turn.pendingConquest!;
  state.territories[pc.from].troops -= count;
  state.territories[pc.to].troops += count;
  state.turn.pendingConquest = null;
}

function eliminate(state: GameState, loserId: PlayerId, winner: PlayerState) {
  const loser = playerById(state, loserId)!;
  loser.eliminated = true;
  loser.ultimatum = false;
  winner.energy = capEnergy(winner.energy + Math.floor(loser.energy / 2));
  loser.energy = 0;
  for (const p of state.pacts) {
    if ((p.a === loserId || p.b === loserId) && (p.status === 'active' || p.status === 'proposed')) {
      p.status = p.status === 'active' ? 'ended' : 'declined';
      p.endedRound = state.round;
    }
  }
  log(state, winner.id, 'player_eliminated', { player: loserId });
}

function useProtocol(state: GameState, player: PlayerId, protocol: ProtocolId, target?: TerritoryId) {
  const me = assertTurn(state, player);
  assertNoPending(state);
  if (state.turn.protocolsUsed.includes(protocol)) fail('PROTOCOL_ALREADY_USED');
  const cost = protocolCost(state, protocol);
  if (me.energy < cost) fail('NOT_ENOUGH_ENERGY');
  switch (protocol) {
    case 'mobilitazione':
      if (state.phase !== 'reinforce') fail('WRONG_PHASE');
      state.turn.reinforcementsLeft += MOBILITAZIONE_TROOPS;
      break;
    case 'artiglieria': {
      if (state.phase !== 'attack') fail('WRONG_PHASE');
      if (!target || !state.territories[target]) fail('UNKNOWN_TERRITORY');
      const tt = state.territories[target!];
      if (!canBeHostileTarget(state, player, tt.owner)) fail('BAD_TARGET');
      if (tt.troops < 2) fail('TARGET_TOO_WEAK');
      const inRange = ADJACENCY[target!].some(
        ({ to }) =>
          state.territories[to].owner === player &&
          state.territories[to].troops >= 2 &&
          canTraverse(state, player, to, target!),
      );
      if (!inRange) fail('NOT_IN_RANGE');
      tt.troops -= 1;
      break;
    }
    case 'fortificazione':
      if (!target) fail('UNKNOWN_TERRITORY');
      assertOwn(state, player, target!);
      if (state.territories[target!].fortified) fail('ALREADY_FORTIFIED');
      state.territories[target!].fortified = true;
      break;
    case 'rotta_segreta':
      if (state.phase !== 'attack') fail('WRONG_PHASE');
      state.turn.secretRoute = true;
      break;
    default:
      fail('UNKNOWN_PROTOCOL');
  }
  me.energy -= cost;
  state.turn.protocolsUsed.push(protocol);
  log(state, player, 'protocol', { protocol, target: target ?? null, cost });
}
