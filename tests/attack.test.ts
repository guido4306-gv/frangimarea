import { describe, expect, it } from 'vitest';
import { defenderDiceFor, CONQUEST_ENERGY_BONUS } from '../src/engine/index.ts';
import { act, board, diceRng, expectRule, seatId, totalTroopsOnBoard } from './helpers.ts';

describe('attacco: validazione', () => {
  it('solo verso territori adiacenti e nemici', () => {
    const s = board(2, { cg1: [0, 5], cg2: [0, 1] });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg1', to: 'cs3', dice: 1 }), 'NOT_ADJACENT');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg2', dice: 1 }), 'CANNOT_ATTACK_SELF');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg3', to: 'cg4', dice: 1 }), 'NOT_OWNER');
  });

  it('dadi: 1..min(3, truppe-1); con 1 truppa non si attacca', () => {
    const s = board(2, { cg1: [0, 3], cg2: [0, 1] });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg3', dice: 3 }), 'BAD_DICE');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg3', dice: 0 }), 'BAD_DICE');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg2', to: 'cg3', dice: 1 }), 'NOT_ENOUGH_TROOPS');
  });

  it('solo in fase di attacco', () => {
    const s = board(2, { cg1: [0, 5] }, { phase: 'reinforce' });
    expectRule(() => act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 1 }), 'WRONG_PHASE');
  });

  it('Nebbia di Sale: massimo 2 dadi', () => {
    const s = board(2, { cg1: [0, 10] }, { event: 'nebbia' });
    expectRule(() => act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 3 }), 'BAD_DICE');
    expect(act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 2 }).battle).toBeDefined();
  });
});

describe('maree e collegamenti speciali', () => {
  it('rotte marittime: aperte normalmente, chiuse con Alta Marea', () => {
    const s = board(2, { cg1: [0, 5] });
    const me = seatId(s, 0);
    expect(act(s, { type: 'attack', player: me, from: 'cg1', to: 'mr1', dice: 1 }).battle).toBeDefined();
    s.event = 'alta_marea';
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg1', to: 'mr1', dice: 1 }), 'LINK_CLOSED');
  });

  it('il Faro permette di navigare anche con Alta Marea', () => {
    const s = board(2, { cg1: [0, 5], av2: [0, 1] }, { event: 'alta_marea' });
    expect(act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'mr1', dice: 1 }).battle).toBeDefined();
  });

  it('guadi: chiusi normalmente, aperti con Bassa Marea', () => {
    const s = board(2, { cg4: [0, 5] });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cg4', to: 'cf3', dice: 1 }), 'LINK_CLOSED');
    s.event = 'bassa_marea';
    expect(act(s, { type: 'attack', player: me, from: 'cg4', to: 'cf3', dice: 1 }).battle).toBeDefined();
  });

  it('il terreno è sempre percorribile, qualunque marea', () => {
    for (const ev of ['alta_marea', 'bassa_marea', 'calma'] as const) {
      const s = board(2, { cg1: [0, 5] }, { event: ev });
      expect(act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 1 }).battle).toBeDefined();
    }
  });
});

describe('risoluzione e conquista', () => {
  it('applica le perdite (pareggio al difensore)', () => {
    const s = board(2, { cg1: [0, 5], cg2: [1, 3] });
    // attaccante 6,4,1 — difensore 4,4 => 6>4 (D-1), 4=4 (A-1)
    const r = act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 3 }, diceRng([6, 4, 1, 4, 4]));
    expect(r.state.territories.cg1.troops).toBe(4);
    expect(r.state.territories.cg2.troops).toBe(2);
    expect(r.conquered).toBe(false);
  });

  it('conquista: cambio proprietario, spostamento obbligatorio >= dadi usati, bonus Energia una volta per turno', () => {
    const s = board(3, { cg1: [0, 6], cg2: [1, 1], cg3: [1, 1], cs3: [1, 1] }, { rest: 2 });
    const me = seatId(s, 0);
    const e0 = s.players[0].energy;
    let r = act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg2', dice: 3 }, diceRng([6, 6, 6, 1]));
    expect(r.conquered).toBe(true);
    let st = r.state;
    expect(st.territories.cg2.owner).toBe(me);
    expect(st.turn.pendingConquest).toEqual({ from: 'cg1', to: 'cg2', min: 3 });
    expect(st.players[0].energy).toBe(Math.min(10, e0 + CONQUEST_ENERGY_BONUS));
    // finché non occupa non può fare altro
    expectRule(() => act(st, { type: 'attack', player: me, from: 'cg1', to: 'cg3', dice: 1 }), 'PENDING_CONQUEST');
    expectRule(() => act(st, { type: 'endTurn', player: me }), 'PENDING_CONQUEST');
    expectRule(() => act(st, { type: 'occupy', player: me, count: 2 }), 'BAD_COUNT');
    expectRule(() => act(st, { type: 'occupy', player: me, count: 6 }), 'BAD_COUNT');
    st = act(st, { type: 'occupy', player: me, count: 4 }).state;
    expect(st.territories.cg1.troops).toBe(2);
    expect(st.territories.cg2.troops).toBe(4);
    // seconda conquista nello stesso turno: niente bonus extra
    const e1 = st.players[0].energy;
    r = act(st, { type: 'attack', player: me, from: 'cg2', to: 'cg3', dice: 3 }, diceRng([6, 6, 6, 1]));
    expect(r.conquered).toBe(true);
    expect(r.state.players[0].energy).toBe(e1);
  });

  it('le truppe non si creano né si distruggono fuori dalle regole', () => {
    const s = board(2, { cg1: [0, 8], cg2: [1, 4] });
    const r = act(s, { type: 'attack', player: seatId(s, 0), from: 'cg1', to: 'cg2', dice: 3 });
    const lost = r.battle!.attackerLosses + r.battle!.defenderLosses;
    expect(totalTroopsOnBoard(r.state)).toBe(totalTroopsOnBoard(s) - lost);
  });

  it('Bastione e Fortificazione: il difensore tira fino a 3 dadi (non cumulabili)', () => {
    const s = board(2, { mr3: [1, 5], cg2: [1, 5] });
    expect(defenderDiceFor(s, 'mr3')).toBe(3);
    expect(defenderDiceFor(s, 'cg2')).toBe(2);
    s.territories.cg2.fortified = true;
    expect(defenderDiceFor(s, 'cg2')).toBe(3);
    s.territories.mr3.fortified = true;
    expect(defenderDiceFor(s, 'mr3')).toBe(3);
    s.territories.mr3.troops = 1;
    expect(defenderDiceFor(s, 'mr3')).toBe(1);
  });

  it('eliminazione: il conquistatore eredita metà Energia; ultima eliminazione = vittoria', () => {
    const s = board(2, { cg2: [1, 1] }, { rest: 0 });
    s.territories.cg1.troops = 5;
    s.players[1].energy = 7;
    s.players[0].energy = 0;
    const me = seatId(s, 0);
    const r = act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg2', dice: 3 }, diceRng([6, 6, 6, 1]));
    expect(r.state.players[1].eliminated).toBe(true);
    expect(r.state.players[0].energy).toBe(1 + 3); // bonus conquista + floor(7/2)
    expect(r.state.status).toBe('finished');
    expect(r.state.winner).toEqual({ playerId: me, reason: 'elimination' });
    expect(r.state.turn.pendingConquest).toBeNull();
  });

  it('eliminazione con 3 giocatori: la partita continua e il turno salta il giocatore eliminato', () => {
    const s = board(3, { cg2: [1, 1], cg1: [0, 5] }, { rest: 2 });
    const me = seatId(s, 0);
    let st = act(s, { type: 'attack', player: me, from: 'cg1', to: 'cg2', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    expect(st.status).toBe('active');
    expect(st.players[1].eliminated).toBe(true);
    st = act(st, { type: 'occupy', player: me, count: 3 }).state;
    st = act(st, { type: 'endTurn', player: me }).state;
    expect(st.currentSeat).toBe(2);
  });
});
