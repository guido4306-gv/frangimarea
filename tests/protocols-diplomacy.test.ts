import { describe, expect, it } from 'vitest';
import { PACT_DURATION_ROUNDS, TERRITORY_IDS, protocolCost, computeEnergyIncome } from '../src/engine/index.ts';
import type { GameState } from '../src/engine/index.ts';
import { act, board, expectRule, seatId } from './helpers.ts';

const withEnergy = (s: GameState, e: number) => {
  s.players.forEach((p) => (p.energy = e));
  return s;
};

describe('Protocolli (spesa di Energia)', () => {
  it('Mobilitazione: +2 rinforzi, solo in fase rinforzi, costa 3', () => {
    const s = withEnergy(board(2, { cg1: [0, 3] }, { phase: 'reinforce' }), 5);
    s.turn.reinforcementsLeft = 3;
    const me = seatId(s, 0);
    const out = act(s, { type: 'useProtocol', player: me, protocol: 'mobilitazione' }).state;
    expect(out.turn.reinforcementsLeft).toBe(5);
    expect(out.players[0].energy).toBe(2);
    expectRule(() => act(out, { type: 'useProtocol', player: me, protocol: 'mobilitazione' }), 'PROTOCOL_ALREADY_USED');
    const atk = withEnergy(board(2, { cg1: [0, 3] }), 5);
    expectRule(() => act(atk, { type: 'useProtocol', player: me, protocol: 'mobilitazione' }), 'WRONG_PHASE');
  });

  it('Energia insufficiente => rifiutato', () => {
    const s = withEnergy(board(2, { cg1: [0, 3] }, { phase: 'reinforce' }), 2);
    expectRule(
      () => act(s, { type: 'useProtocol', player: seatId(s, 0), protocol: 'mobilitazione' }),
      'NOT_ENOUGH_ENERGY',
    );
  });

  it('Mercato Nero: costi -1 (minimo 1)', () => {
    const s = board(2, {}, { event: 'mercato_nero' });
    expect(protocolCost(s, 'mobilitazione')).toBe(2);
    expect(protocolCost(s, 'artiglieria')).toBe(1);
  });

  it('Artiglieria: -1 truppa su un nemico adiacente con >= 2 truppe, mai sotto 1', () => {
    const s = withEnergy(board(2, { cg1: [0, 3], cg2: [1, 3] }), 5);
    const me = seatId(s, 0);
    const out = act(s, { type: 'useProtocol', player: me, protocol: 'artiglieria', target: 'cg2' }).state;
    expect(out.territories.cg2.troops).toBe(2);
    const weak = withEnergy(board(2, { cg1: [0, 3], cg2: [1, 1] }), 5);
    expectRule(() => act(weak, { type: 'useProtocol', player: me, protocol: 'artiglieria', target: 'cg2' }), 'TARGET_TOO_WEAK');
    const far = withEnergy(board(2, { cg1: [0, 3], cs3: [1, 4] }), 5);
    expectRule(() => act(far, { type: 'useProtocol', player: me, protocol: 'artiglieria', target: 'cs3' }), 'NOT_IN_RANGE');
  });

  it('Fortificazione: il territorio difende con 3 dadi fino al prossimo turno del proprietario', () => {
    let s = withEnergy(board(2, { cg1: [0, 3] }), 5);
    const me = seatId(s, 0);
    s = act(s, { type: 'useProtocol', player: me, protocol: 'fortificazione', target: 'cg1' }).state;
    expect(s.territories.cg1.fortified).toBe(true);
    s = act(s, { type: 'endTurn', player: me }).state; // turno del seat 1: ancora fortificato
    expect(s.territories.cg1.fortified).toBe(true);
    const p1 = seatId(s, 1);
    const t = TERRITORY_IDS.find((x) => s.territories[x].owner === p1)!;
    s = act(s, { type: 'place', player: p1, territory: t, count: s.turn.reinforcementsLeft }).state;
    s = act(s, { type: 'endTurn', player: p1 }).state; // torna al seat 0: decade
    expect(s.territories.cg1.fortified).toBe(false);
  });

  it('Rotta Segreta: per questo turno guadi e rotte chiuse sono percorribili', () => {
    let s = withEnergy(board(2, { cg4: [0, 5] }), 5);
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg4', to: 'cf3', dice: 1 }), 'LINK_CLOSED');
    s = act(s, { type: 'useProtocol', player: me, protocol: 'rotta_segreta' }).state;
    expect(act(s, { type: 'attack', player: me, from: 'cg4', to: 'cf3', dice: 1 }).battle).toBeDefined();
  });
});

describe('Diplomazia: Patti di Non Aggressione', () => {
  const setup = () => {
    const s = withEnergy(board(3, { cg1: [0, 6], cg2: [1, 2], cg3: [2, 2] }, { rest: 2 }), 4);
    return { s, a: seatId(s, 0), b: seatId(s, 1), c: seatId(s, 2) };
  };

  it('proposta + accettazione => attacchi reciproci vietati', () => {
    const { s, a, b } = setup();
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    const id = st.pacts[0].id;
    expectRule(() => act(st, { type: 'respondPact', player: a, pactId: id, accept: true }), 'NOT_RECIPIENT');
    st = act(st, { type: 'respondPact', player: b, pactId: id, accept: true }).state;
    expect(st.pacts[0].status).toBe('active');
    expect(st.pacts[0].expiresAfterRound).toBe(st.round + PACT_DURATION_ROUNDS);
    expectRule(() => act(st, { type: 'attack', player: a, from: 'cg1', to: 'cg2', dice: 3 }), 'PROTECTED_BY_PACT');
    expectRule(() => act(st, { type: 'useProtocol', player: a, protocol: 'artiglieria', target: 'cg2' }), 'BAD_TARGET');
    // il terzo resta attaccabile
    expect(act(st, { type: 'attack', player: a, from: 'cg1', to: 'cg3', dice: 3 }).battle).toBeDefined();
  });

  it('il patto dà +1 Energia di rendita a entrambi', () => {
    const { s, a, b } = setup();
    const before = computeEnergyIncome(s, b);
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    st = act(st, { type: 'respondPact', player: b, pactId: st.pacts[0].id, accept: true }).state;
    expect(computeEnergyIncome(st, b)).toBe(before + 1);
  });

  it('un solo patto attivo per giocatore; niente auto-patti; una proposta pendente alla volta', () => {
    const { s, a, b, c } = setup();
    expectRule(() => act(s, { type: 'proposePact', player: a, target: a }), 'BAD_TARGET');
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    expectRule(() => act(st, { type: 'proposePact', player: a, target: c }), 'PROPOSAL_PENDING');
    st = act(st, { type: 'respondPact', player: b, pactId: st.pacts[0].id, accept: true }).state;
    expectRule(() => act(st, { type: 'proposePact', player: a, target: c }), 'ALREADY_IN_PACT');
  });

  it('rifiuto: nessun effetto', () => {
    const { s, a, b } = setup();
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    st = act(st, { type: 'respondPact', player: b, pactId: st.pacts[0].id, accept: false }).state;
    expect(st.pacts[0].status).toBe('declined');
    expect(act(st, { type: 'attack', player: a, from: 'cg1', to: 'cg2', dice: 3 }).battle).toBeDefined();
  });

  it('il patto scade dopo la durata prevista, poi c’è un periodo di raffreddamento', () => {
    const { s, a, b } = setup();
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    st = act(st, { type: 'respondPact', player: b, pactId: st.pacts[0].id, accept: true }).state;
    const expires = st.pacts[0].expiresAfterRound;
    for (let guard = 0; guard < 50 && st.round <= expires; guard++) {
      const me = st.players[st.currentSeat].id;
      const t = TERRITORY_IDS.find((x) => st.territories[x].owner === me)!;
      if (st.turn.reinforcementsLeft) st = act(st, { type: 'place', player: me, territory: t, count: st.turn.reinforcementsLeft }).state;
      st = act(st, { type: 'endTurn', player: me }).state;
    }
    expect(st.pacts[0].status).toBe('ended');
    // primo turno del seat 0 dopo la scadenza: raffreddamento attivo
    expect(st.currentSeat).toBe(0);
    expectRule(() => act(st, { type: 'proposePact', player: a, target: b }), 'PACT_COOLDOWN');
  });

  it('Tradimento: rompe il patto, -3 Energia, +2 al tradito, niente attacco in questo turno e marchio di Traditore', () => {
    const { s, a, b } = setup();
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    st = act(st, { type: 'respondPact', player: b, pactId: st.pacts[0].id, accept: true }).state;
    st = act(st, { type: 'breakPact', player: a }).state;
    expect(st.pacts[0].status).toBe('ended');
    expect(st.players[0].energy).toBe(1);
    expect(st.players[1].energy).toBe(6);
    expectRule(() => act(st, { type: 'attack', player: a, from: 'cg1', to: 'cg2', dice: 3 }), 'PROTECTED_BY_PACT');
    expect(st.players[0].traitorUntilRound).toBeGreaterThanOrEqual(st.round + 1);
    expectRule(() => act(st, { type: 'proposePact', player: a, target: seatId(st, 2) }), 'TRAITOR');
  });

  it('le proposte non accettate decadono al round successivo', () => {
    const { s, a, b } = setup();
    let st = act(s, { type: 'proposePact', player: a, target: b }).state;
    for (let i = 0; i < 3; i++) {
      const me = st.players[st.currentSeat].id;
      const t = TERRITORY_IDS.find((x) => st.territories[x].owner === me)!;
      if (st.turn.reinforcementsLeft) st = act(st, { type: 'place', player: me, territory: t, count: st.turn.reinforcementsLeft }).state;
      st = act(st, { type: 'endTurn', player: me }).state;
    }
    expect(st.pacts[0].status).toBe('declined');
  });
});
