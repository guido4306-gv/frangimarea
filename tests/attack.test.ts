import { describe, expect, it } from 'vitest';
import { attackTargets } from '../src/engine/index.ts';
import { act, board, fight, diceRng, expectRule, seatId, troopsOnBoard } from './helpers.ts';

describe('attacco', () => {
  it('solo da un proprio territorio con almeno 2 armate verso un nemico confinante', () => {
    const s = board(2, { cina: [0, 5], india: [0, 1] }, { rest: 1 });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cina', to: 'brasile', dice: 1 }), 'NOT_ADJACENT');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 1 }), 'CANNOT_ATTACK_SELF');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'india', to: 'persia', dice: 1 }), 'NOT_ENOUGH_TROOPS');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'mongolia', to: 'siberia', dice: 1 }), 'NOT_OWNER');
    expect(attackTargets(s, me, 'cina').sort()).toEqual(['giappone', 'indocina', 'jacuzia', 'kamchatka', 'mongolia', 'persia', 'urali']);
  });

  it('dadi da 1 a min(3, armate − 1)', () => {
    const s = board(2, { cina: [0, 3] }, { rest: 1 });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 3 }), 'BAD_DICE');
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 0 }), 'BAD_DICE');
    s.phase = 'reinforce';
    expectRule(() => act(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 1 }), 'WRONG_PHASE');
  });

  it('il difensore tira fino a 3 dadi e vince i pareggi', () => {
    const s = board(2, { cina: [0, 6], india: [1, 5] }, { rest: 1 });
    // attacco 6 5 4, difesa 6 4 4 => perde l'attacco sul 6=6, vince 5>4, vince 4=4? no: pareggio alla difesa
    const r = fight(s, { type: 'attack', player: seatId(s, 0), from: 'cina', to: 'india', dice: 3 }, diceRng([6, 5, 4, 6, 4, 4]));
    expect(r.battle!.defenderDice).toHaveLength(3);
    expect(r.battle).toMatchObject({ attackerLosses: 2, defenderLosses: 1 });
    expect(r.state.territories.cina.troops).toBe(4);
    expect(r.state.territories.india.troops).toBe(4);
  });

  it('con 2 armate il difensore tira 2 dadi, con 1 armata uno solo', () => {
    const s = board(2, { cina: [0, 6], india: [1, 2], persia: [1, 1] }, { rest: 1 });
    const me = seatId(s, 0);
    expect(fight(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 3 }).battle!.defenderDice).toHaveLength(2);
    expect(fight(s, { type: 'attack', player: me, from: 'cina', to: 'persia', dice: 3 }).battle!.defenderDice).toHaveLength(1);
  });

  it('conquista: spostamento obbligatorio da “dadi usati” a “tutte tranne 1”, poi via libera', () => {
    const s = board(3, { cina: [0, 7], india: [1, 1], giappone: [1, 1] }, { rest: 2 });
    const me = seatId(s, 0);
    let r = fight(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 3 }, diceRng([6, 6, 6, 1]));
    expect(r.conquered).toBe(true);
    let st = r.state;
    expect(st.territories.india.owner).toBe(me);
    expect(st.turn).toMatchObject({ conquered: true, pendingConquest: { from: 'cina', to: 'india', min: 3 } });
    expectRule(() => act(st, { type: 'endTurn', player: me }), 'PENDING_CONQUEST');
    expectRule(() => act(st, { type: 'attack', player: me, from: 'cina', to: 'persia', dice: 1 }), 'PENDING_CONQUEST');
    expectRule(() => act(st, { type: 'occupy', player: me, count: 2 }), 'BAD_COUNT');
    expectRule(() => act(st, { type: 'occupy', player: me, count: 7 }), 'BAD_COUNT');
    st = act(st, { type: 'occupy', player: me, count: 6 }).state;
    expect(st.territories.cina.troops).toBe(1);
    expect(st.territories.india.troops).toBe(6);
    r = fight(st, { type: 'attack', player: me, from: 'india', to: 'indocina', dice: 3 });
    expect(r.battle).toBeDefined();
  });

  it('le armate si perdono solo combattendo', () => {
    const s = board(2, { cina: [0, 9], india: [1, 5] }, { rest: 1 });
    const r = fight(s, { type: 'attack', player: seatId(s, 0), from: 'cina', to: 'india', dice: 3 });
    expect(troopsOnBoard(r.state)).toBe(troopsOnBoard(s) - r.battle!.attackerLosses - r.battle!.defenderLosses);
  });

  it('eliminazione: il vincitore riceve le carte; con 3+ giocatori si continua', () => {
    const s = board(3, { cina: [0, 5], india: [1, 1] }, { rest: 2 });
    s.players[1].cards = [3, 4];
    const me = seatId(s, 0);
    const st = fight(s, { type: 'attack', player: me, from: 'cina', to: 'india', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    expect(st.players[1]).toMatchObject({ eliminated: true, eliminatedBy: me, cards: [] });
    expect(st.players[0].cards).toEqual([3, 4]);
    expect(st.status).toBe('active');
  });

  it('ultimo avversario eliminato: vittoria immediata', () => {
    const s = board(2, { india: [1, 1] }, { rest: 0 });
    s.territories.cina.troops = 4;
    const st = fight(s, { type: 'attack', player: seatId(s, 0), from: 'cina', to: 'india', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    expect(st.status).toBe('finished');
    expect(st.winner).toEqual({ playerId: seatId(s, 0), reason: 'elimination' });
    expect(st.turn.pendingConquest).toBeNull();
  });
});

describe('battaglia in due fasi', () => {
  const setup = () => {
    const s = board(3, { cina: [0, 6], india: [1, 5] }, { rest: 2 });
    return { s, atk: seatId(s, 0), def: seatId(s, 1), third: seatId(s, 2) };
  };
  const declare = (s: ReturnType<typeof setup>['s'], player: string) =>
    act(s, { type: 'attack', player, from: 'cina', to: 'india', dice: 3 }, diceRng([6, 5, 4])).state;

  it('il tiro d’attacco non cambia le armate: si resta in attesa della difesa', () => {
    const { s, atk, def } = setup();
    const st = declare(s, atk);
    expect(st.turn.battle).toEqual({ from: 'cina', to: 'india', defender: def, attackerDice: [6, 5, 4] });
    expect(st.territories.cina.troops).toBe(6);
    expect(st.territories.india.troops).toBe(5);
  });

  it('mentre si aspetta la difesa l’attaccante non può fare altro, nemmeno farsi scadere il turno', () => {
    const { s, atk, third } = setup();
    const st = declare(s, atk);
    for (const a of [
      { type: 'attack', player: atk, from: 'cina', to: 'india', dice: 1 },
      { type: 'beginFortify', player: atk },
      { type: 'endTurn', player: atk },
    ] as const)
      expectRule(() => act(st, a), 'BATTLE_PENDING');
    expectRule(() => act(st, { type: 'timeout', player: third }), 'BATTLE_PENDING');
  });

  it('solo il difensore tira, da 1 a 3 dadi secondo le sue armate', () => {
    const { s, atk, def, third } = setup();
    const st = declare(s, atk);
    expectRule(() => act(st, { type: 'defend', player: atk, dice: 3 }), 'NOT_DEFENDER');
    expectRule(() => act(st, { type: 'defend', player: third, dice: 3 }), 'NOT_DEFENDER');
    expectRule(() => act(st, { type: 'defend', player: def, dice: 4 }), 'BAD_DICE');
    expectRule(() => act(st, { type: 'defend', player: def, dice: 0 }), 'BAD_DICE');
    expectRule(() => act(s, { type: 'defend', player: def, dice: 1 }), 'NO_BATTLE');
    const weak = board(2, { cina: [0, 6], india: [1, 2] }, { rest: 1 });
    const w = act(weak, { type: 'attack', player: seatId(weak, 0), from: 'cina', to: 'india', dice: 3 }).state;
    expectRule(() => act(w, { type: 'defend', player: seatId(weak, 1), dice: 3 }), 'BAD_DICE');
  });

  it('chi difende con meno dadi rischia meno armate', () => {
    const { s, atk, def } = setup();
    const out = act(declare(s, atk), { type: 'defend', player: def, dice: 1 }, diceRng([2]));
    expect(out.battle).toMatchObject({ attackerDice: [6, 5, 4], defenderDice: [2], attackerLosses: 0, defenderLosses: 1 });
    expect(out.state.turn.battle).toBeNull();
    expect(out.state.territories.india.troops).toBe(4);
  });

  it('difesa automatica: massimo dei dadi', () => {
    const { s, atk, third } = setup();
    const out = act(declare(s, atk), { type: 'autoDefend', player: third });
    expect(out.battle!.defenderDice).toHaveLength(3);
  });
});
