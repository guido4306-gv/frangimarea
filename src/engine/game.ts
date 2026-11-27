import { CARDS, tradeValue } from './cards.ts';
import { compareDice } from './combat.ts';
import {
  DEFAULT_MAX_ROUNDS, DEFAULT_TURN_SECONDS, FORTIFY_SECONDS, MAX_PLAYERS, MIN_PLAYERS, SETUP_BATCH, STARTING_TROOPS,
} from './constants.ts';
import { areAdjacent, TERRITORY_IDS } from './map.ts';
import { OBJECTIVES, isObjectiveMet } from './objectives.ts';
import { rollDie, shuffle } from './rng.ts';
import {
  alivePlayers, computeReinforcements, currentPlayer, defenderDice, maxAttackDice, ownedBy, playerById, ranking,
  territoryCount,
} from './rules.ts';
import type {
  Action, BattleResult, GameSettings, GameState, ObjectiveId, PlayerId, Rng, TerritoryId, TurnState, WinReason,
} from './types.ts';

export class GameRuleError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
    this.name = 'GameRuleError';
  }
}

const fail = (code: string): never => {
  throw new GameRuleError(code);
};

export interface NewPlayer {
  id: PlayerId;
  name: string;
  color: string;
  avatar: string;
  isBot?: boolean;
}

const emptyTurn = (): TurnState => ({
  reinforcementsLeft: 0, conquered: false, pendingConquest: null, battle: null, setupQuota: 0, setupPlaced: 0,
});

export function createLobby(players: NewPlayer[], settings: Partial<GameSettings> = {}): GameState {
  return {
    status: 'lobby',
    settings: { maxRounds: settings.maxRounds ?? DEFAULT_MAX_ROUNDS, turnSeconds: settings.turnSeconds ?? DEFAULT_TURN_SECONDS },
    players: players.map((p, i) => ({
      id: p.id, name: p.name, color: p.color, avatar: p.avatar, isBot: !!p.isBot, seat: i,
      eliminated: false, eliminatedBy: null, objective: null, target: null, cards: [], setupLeft: 0,
    })),
    territories: Object.fromEntries(TERRITORY_IDS.map((t) => [t, { owner: null, troops: 0 }])),
    round: 0,
    currentSeat: 0,
    phase: 'setup',
    turn: emptyTurn(),
    deck: [],
    discard: [],
    winner: null,
    log: [],
  };
}

const log = (s: GameState, actor: PlayerId | null, kind: string, data: Record<string, unknown> = {}) =>
  s.log.push({ actor, kind, data });

/** Mazzo degli obiettivi: quelli fissi più un "distruggi" per ogni giocatore al tavolo */
export function objectivePool(playerIds: PlayerId[]): { objective: ObjectiveId; target: PlayerId | null }[] {
  return [
    ...OBJECTIVES.filter((o) => o.id !== 'distruggi').map((o) => ({ objective: o.id, target: null })),
    ...playerIds.map((id) => ({ objective: 'distruggi' as const, target: id })),
  ];
}

/**
 * Preparazione (in produzione la esegue il server): ordine casuale, territori distribuiti a caso
 * (gli eventuali extra a chi gioca dopo), 1 armata per territorio, obiettivi segreti, mazzo mescolato.
 * Poi le armate restanti si piazzano a giri di 3.
 */
export function startGame(lobby: GameState, rng: Rng): GameState {
  if (lobby.status !== 'lobby') fail('NOT_IN_LOBBY');
  const n = lobby.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail('PLAYER_COUNT');
  const s = structuredClone({ ...lobby, log: [] });
  const order = shuffle(rng, s.players.map((p) => p.id));
  s.players = order.map((id, seat) => ({ ...s.players.find((p) => p.id === id)!, seat }));

  shuffle(rng, TERRITORY_IDS).forEach((t, i) => {
    s.territories[t] = { owner: s.players[n - 1 - (i % n)].id, troops: 1 };
  });
  for (const p of s.players) p.setupLeft = STARTING_TROOPS[n] - territoryCount(s, p.id);

  let pool = shuffle(rng, objectivePool(s.players.map((p) => p.id)));
  for (const p of s.players) {
    const pick = pool.find((o) => o.target !== p.id)!;
    pool = pool.filter((o) => o !== pick);
    p.objective = pick.objective;
    p.target = pick.target;
  }

  s.deck = shuffle(rng, CARDS.map((c) => c.id));
  s.status = 'active';
  s.round = 0;
  s.phase = 'setup';
  log(s, null, 'game_started', { order });
  beginSetupTurn(s, 0);
  return s;
}

function beginSetupTurn(s: GameState, seat: number) {
  s.currentSeat = seat;
  s.turn = emptyTurn();
  s.turn.setupQuota = Math.min(SETUP_BATCH, currentPlayer(s).setupLeft);
}

function advanceSetup(s: GameState) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const seat = (s.currentSeat + k) % n;
    if (s.players[seat].setupLeft > 0) return beginSetupTurn(s, seat);
  }
  s.round = 1;
  log(s, null, 'setup_done');
  beginTurn(s, 0);
}

function beginTurn(s: GameState, seat: number) {
  s.currentSeat = seat;
  s.turn = emptyTurn();
  s.phase = 'reinforce';
  const p = currentPlayer(s);
  s.turn.reinforcementsLeft = computeReinforcements(s, p.id).total;
  log(s, p.id, 'turn_started', { reinforcements: s.turn.reinforcementsLeft });
}

function finish(s: GameState, playerId: PlayerId, reason: WinReason) {
  s.status = 'finished';
  s.winner = { playerId, reason };
  log(s, playerId, 'game_won', { reason });
}

/** Vince subito chi realizza il proprio obiettivo (prima chi è di turno, poi gli altri) */
function checkVictory(s: GameState): boolean {
  if (s.status !== 'active' || s.phase === 'setup') return false;
  const me = currentPlayer(s);
  const winner = [me, ...s.players.filter((p) => p !== me)].find((p) => isObjectiveMet(s, p.id));
  if (!winner) return false;
  if (s.turn.pendingConquest) doOccupy(s, s.turn.pendingConquest.min);
  finish(s, winner.id, 'objective');
  return true;
}

function drawCard(s: GameState, rng: Rng, p: PlayerId) {
  if (!s.deck.length && s.discard.length) {
    s.deck = shuffle(rng, s.discard);
    s.discard = [];
  }
  const card = s.deck.pop();
  if (card === undefined) return;
  playerById(s, p)!.cards.push(card);
  log(s, p, 'card_drawn');
}

function endTurn(s: GameState, rng: Rng) {
  if (s.turn.conquered) drawCard(s, rng, currentPlayer(s).id);
  const n = s.players.length;
  let next = s.currentSeat;
  do next = (next + 1) % n;
  while (s.players[next].eliminated);
  if (next <= s.currentSeat) {
    if (s.settings.maxRounds > 0 && s.round >= s.settings.maxRounds) return finish(s, ranking(s)[0], 'rounds');
    s.round++;
  }
  beginTurn(s, next);
}

function doOccupy(s: GameState, count: number) {
  const pc = s.turn.pendingConquest!;
  s.territories[pc.from].troops -= count;
  s.territories[pc.to].troops += count;
  s.turn.pendingConquest = null;
}

function eliminate(s: GameState, loser: PlayerId, winner: PlayerId) {
  const l = playerById(s, loser)!;
  const w = playerById(s, winner)!;
  l.eliminated = true;
  l.eliminatedBy = winner;
  w.cards.push(...l.cards);
  l.cards = [];
  log(s, winner, 'player_eliminated', { player: loser });
}

function assertTurn(s: GameState, player: PlayerId) {
  if (s.status !== 'active') fail('GAME_NOT_ACTIVE');
  if (currentPlayer(s).id !== player) fail('NOT_YOUR_TURN');
  if (s.turn.battle) fail('BATTLE_PENDING');
}

function assertOwn(s: GameState, player: PlayerId, t: TerritoryId) {
  if (!s.territories[t]) fail('UNKNOWN_TERRITORY');
  if (s.territories[t].owner !== player) fail('NOT_OWNER');
}

const assertCount = (n: number) => {
  if (!Number.isInteger(n) || n < 1) fail('BAD_COUNT');
};

const assertNoPending = (s: GameState) => {
  if (s.turn.pendingConquest) fail('PENDING_CONQUEST');
};

export interface ActionOutcome {
  state: GameState;
  battle?: BattleResult;
  conquered?: boolean;
}

const roll = (rng: Rng, n: number) => Array.from({ length: n }, () => rollDie(rng)).sort((a, b) => b - a);

/** Il difensore tira, si confrontano i dadi e si applica l'esito */
function resolveBattle(s: GameState, dice: number, rng: Rng): ActionOutcome {
  const { from: fromId, to: toId, defender, attackerDice } = s.turn.battle!;
  const from = s.territories[fromId];
  const to = s.territories[toId];
  if (!Number.isInteger(dice) || dice < 1 || dice > defenderDice(to.troops)) fail('BAD_DICE');
  const attacker = currentPlayer(s).id;
  const battle = compareDice(attackerDice, roll(rng, dice));
  from.troops -= battle.attackerLosses;
  to.troops -= battle.defenderLosses;
  s.turn.battle = null;
  log(s, attacker, 'attack', { from: fromId, to: toId, defender, ...battle, conquered: to.troops === 0 });
  if (to.troops > 0) return { state: s, battle, conquered: false };

  to.owner = attacker;
  s.turn.conquered = true;
  s.turn.pendingConquest = { from: fromId, to: toId, min: Math.min(attackerDice.length, from.troops - 1) };
  log(s, attacker, 'conquered', { territory: toId, from: defender });
  if (territoryCount(s, defender) === 0) eliminate(s, defender, attacker);
  if (alivePlayers(s).length === 1) {
    doOccupy(s, s.turn.pendingConquest.min);
    finish(s, attacker, 'elimination');
  } else checkVictory(s);
  return { state: s, battle, conquered: true };
}

/** Applica un'azione e restituisce un NUOVO stato; lancia GameRuleError se non è valida. */
export function applyAction(prev: GameState, action: Action, rng: Rng): ActionOutcome {
  const s = structuredClone({ ...prev, log: [] });
  switch (action.type) {
    case 'place': {
      assertTurn(s, action.player);
      assertOwn(s, action.player, action.territory);
      assertCount(action.count);
      if (s.phase === 'setup') {
        if (action.count > s.turn.setupQuota - s.turn.setupPlaced) fail('NOT_ENOUGH_REINFORCEMENTS');
        s.territories[action.territory].troops += action.count;
        s.turn.setupPlaced += action.count;
        currentPlayer(s).setupLeft -= action.count;
        log(s, action.player, 'placed', { territory: action.territory, count: action.count });
        if (s.turn.setupPlaced === s.turn.setupQuota) advanceSetup(s);
        return { state: s };
      }
      if (s.phase !== 'reinforce') fail('WRONG_PHASE');
      if (action.count > s.turn.reinforcementsLeft) fail('NOT_ENOUGH_REINFORCEMENTS');
      s.territories[action.territory].troops += action.count;
      s.turn.reinforcementsLeft -= action.count;
      log(s, action.player, 'placed', { territory: action.territory, count: action.count });
      checkVictory(s);
      return { state: s };
    }
    case 'trade': {
      assertTurn(s, action.player);
      if (s.phase !== 'reinforce') fail('WRONG_PHASE');
      const me = currentPlayer(s);
      if (new Set(action.cards).size !== 3 || !action.cards.every((c) => me.cards.includes(c))) fail('NOT_YOUR_CARDS');
      const value = tradeValue(s, me.id, action.cards);
      if (value === null) fail('BAD_TRIS');
      me.cards = me.cards.filter((c) => !action.cards.includes(c));
      s.discard.push(...action.cards);
      s.turn.reinforcementsLeft += value!;
      log(s, me.id, 'cards_traded', { cards: action.cards, value });
      return { state: s };
    }
    case 'beginAttack': {
      assertTurn(s, action.player);
      if (s.phase !== 'reinforce') fail('WRONG_PHASE');
      if (s.turn.reinforcementsLeft > 0) fail('REINFORCEMENTS_LEFT');
      s.phase = 'attack';
      return { state: s };
    }
    case 'attack': {
      assertTurn(s, action.player);
      if (s.phase !== 'attack') fail('WRONG_PHASE');
      assertNoPending(s);
      assertOwn(s, action.player, action.from);
      const to = s.territories[action.to];
      if (!to) fail('UNKNOWN_TERRITORY');
      if (to.owner === action.player) fail('CANNOT_ATTACK_SELF');
      if (!areAdjacent(action.from, action.to)) fail('NOT_ADJACENT');
      const from = s.territories[action.from];
      const max = maxAttackDice(from.troops);
      if (max < 1) fail('NOT_ENOUGH_TROOPS');
      if (!Number.isInteger(action.dice) || action.dice < 1 || action.dice > max) fail('BAD_DICE');
      const attackerDice = roll(rng, action.dice);
      s.turn.battle = { from: action.from, to: action.to, defender: to.owner!, attackerDice };
      log(s, action.player, 'attack_declared', { from: action.from, to: action.to, defender: to.owner, attackerDice });
      return { state: s };
    }
    case 'defend': {
      if (s.status !== 'active') fail('GAME_NOT_ACTIVE');
      if (!s.turn.battle) fail('NO_BATTLE');
      if (s.turn.battle!.defender !== action.player) fail('NOT_DEFENDER');
      return resolveBattle(s, action.dice, rng);
    }
    case 'autoDefend': {
      if (s.status !== 'active') fail('GAME_NOT_ACTIVE');
      if (!playerById(s, action.player)) fail('NOT_A_PLAYER');
      if (!s.turn.battle) fail('NO_BATTLE');
      return resolveBattle(s, defenderDice(s.territories[s.turn.battle!.to].troops), rng);
    }
    case 'occupy': {
      assertTurn(s, action.player);
      const pc = s.turn.pendingConquest;
      if (!pc) fail('NO_PENDING_CONQUEST');
      assertCount(action.count);
      if (action.count < pc!.min || action.count > s.territories[pc!.from].troops - 1) fail('BAD_COUNT');
      doOccupy(s, action.count);
      checkVictory(s);
      return { state: s };
    }
    case 'beginFortify': {
      assertTurn(s, action.player);
      if (s.phase !== 'attack') fail('WRONG_PHASE');
      assertNoPending(s);
      s.phase = 'fortify';
      return { state: s };
    }
    case 'fortify': {
      assertTurn(s, action.player);
      if (s.phase !== 'attack' && s.phase !== 'fortify') fail('WRONG_PHASE');
      assertNoPending(s);
      assertOwn(s, action.player, action.from);
      assertOwn(s, action.player, action.to);
      if (action.from === action.to) fail('SAME_TERRITORY');
      if (!areAdjacent(action.from, action.to)) fail('NOT_ADJACENT');
      assertCount(action.count);
      if (action.count > s.territories[action.from].troops - 1) fail('NOT_ENOUGH_TROOPS');
      s.territories[action.from].troops -= action.count;
      s.territories[action.to].troops += action.count;
      log(s, action.player, 'fortified', { from: action.from, to: action.to, count: action.count });
      if (!checkVictory(s)) endTurn(s, rng);
      return { state: s };
    }
    case 'endTurn': {
      assertTurn(s, action.player);
      if (s.phase === 'setup') fail('WRONG_PHASE');
      assertNoPending(s);
      if (s.turn.reinforcementsLeft > 0) fail('REINFORCEMENTS_LEFT');
      log(s, action.player, 'turn_ended');
      endTurn(s, rng);
      return { state: s };
    }
    case 'timeout': {
      if (s.status !== 'active') fail('GAME_NOT_ACTIVE');
      const claimer = playerById(s, action.player);
      if (!claimer || claimer.eliminated) fail('NOT_A_PLAYER');
      if (s.turn.battle) fail('BATTLE_PENDING');
      const cur = currentPlayer(s);
      // in combattimento il turno non finisce: si passa allo spostamento strategico
      if (s.phase === 'attack') {
        if (s.turn.pendingConquest) {
          doOccupy(s, s.turn.pendingConquest.min);
          if (checkVictory(s)) return { state: s };
        }
        log(s, cur.id, 'attack_timeout', { seconds: FORTIFY_SECONDS });
        s.phase = 'fortify';
        return { state: s };
      }
      log(s, cur.id, 'turn_timeout', { claimedBy: action.player });
      const mine = ownedBy(s, cur.id).sort();
      if (s.phase === 'setup') {
        const left = s.turn.setupQuota - s.turn.setupPlaced;
        for (let i = 0; i < left; i++) s.territories[mine[i % mine.length]].troops++;
        cur.setupLeft -= left;
        advanceSetup(s);
        return { state: s };
      }
      if (s.turn.pendingConquest) doOccupy(s, s.turn.pendingConquest.min);
      for (let i = 0; s.turn.reinforcementsLeft > 0 && mine.length; i++, s.turn.reinforcementsLeft--)
        s.territories[mine[i % mine.length]].troops++;
      s.turn.reinforcementsLeft = 0;
      if (!checkVictory(s)) endTurn(s, rng);
      return { state: s };
    }
    default:
      return fail('UNKNOWN_ACTION');
  }
}
