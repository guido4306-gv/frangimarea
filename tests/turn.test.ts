import { describe, expect, it } from 'vitest';
import {
  computeEnergyIncome,
  computeReinforcements,
  ENERGY_CAP,
  TERRITORIES_BY_REGION,
  TERRITORY_IDS,
} from '../src/engine/index.ts';
import { act, board, expectRule, newGame, seatId, totalTroopsOnBoard } from './helpers.ts';

describe('rinforzi ed Energia', () => {
  it('minimo 3 rinforzi, poi territori/3', () => {
    const s = board(2, {}, { rest: 1 });
    const p1 = seatId(s, 1);
    // seat 1 ha 26 territori => 8 + tutte le regioni
    const r = computeReinforcements(s, p1);
    expect(r.base).toBe(8);
    expect(r.regions).toBe(15);
    // seat 0 senza territori => minimo 3 + Resistenza
    expect(computeReinforcements(s, seatId(s, 0)).total).toBe(3 + 2);
  });

  it('bonus regione solo con controllo completo', () => {
    const assign: Record<string, [number, number]> = {};
    for (const t of TERRITORIES_BY_REGION.CF) assign[t] = [0, 1];
    const s = board(2, assign);
    expect(computeReinforcements(s, seatId(s, 0)).regions).toBe(3);
    s.territories.cf1.owner = seatId(s, 1);
    expect(computeReinforcements(s, seatId(s, 0)).regions).toBe(0);
  });

  it('Cantiere: +1 rinforzo ciascuno', () => {
    const s = board(3, { mr1: [0, 1], cs4: [0, 1] }, { rest: 1 });
    expect(computeReinforcements(s, seatId(s, 0)).cantieri).toBe(2);
  });

  it('Spirito di Resistenza: +2 truppe e +1 Energia se hai al massimo metà dei territori del leader', () => {
    const assign: Record<string, [number, number]> = {};
    TERRITORY_IDS.slice(0, 4).forEach((t) => (assign[t] = [0, 1]));
    TERRITORY_IDS.slice(4, 14).forEach((t) => (assign[t] = [1, 1]));
    const s = board(3, assign, { rest: 2 }); // seat0: 4, seat1: 10, seat2: 12
    expect(computeReinforcements(s, seatId(s, 0)).resistance).toBe(2);
    expect(computeReinforcements(s, seatId(s, 1)).resistance).toBe(0);
    expect(computeEnergyIncome(s, seatId(s, 0))).toBe(1 + 1); // base + resistenza (nessuna sorgente in slice 0..3)
  });

  it('Sorgenti: +1 Energia ciascuna; Blackout azzera la rendita; Corrente Abbondante +2', () => {
    const s = board(2, { cf1: [0, 1], gp3: [0, 1], cs1: [0, 1] }, { rest: 1 });
    const p = seatId(s, 0);
    // Sorgenti 3 + base 1 + Resistenza 1 (3 territori contro 23)
    expect(computeEnergyIncome(s, p)).toBe(5);
    s.event = 'blackout';
    expect(computeEnergyIncome(s, p)).toBe(0);
    s.event = 'corrente_abbondante';
    expect(computeEnergyIncome(s, p)).toBe(7);
  });

  it('Leva di Massa +2 e Rivolta -2 al leader (minimo 3)', () => {
    const s = board(2, {}, { rest: 1, event: 'leva_di_massa' });
    expect(computeReinforcements(s, seatId(s, 1)).event).toBe(2);
    s.event = 'rivolta';
    const r = computeReinforcements(s, seatId(s, 1));
    expect(r.event).toBe(-2);
    expect(computeReinforcements(s, seatId(s, 0)).event).toBe(0);
  });

  it("l'Energia non supera mai il tetto", () => {
    let s = newGame(2, 3);
    for (let i = 0; i < 40 && s.status === 'active'; i++) {
      const me = s.players[s.currentSeat].id;
      while (s.turn.reinforcementsLeft > 0) {
        const t = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
        s = act(s, { type: 'place', player: me, territory: t, count: s.turn.reinforcementsLeft }).state;
      }
      s = act(s, { type: 'endTurn', player: me }).state;
      for (const p of s.players) expect(p.energy).toBeLessThanOrEqual(ENERGY_CAP);
    }
  });
});

describe('fasi del turno', () => {
  it('solo il giocatore di turno può agire', () => {
    const s = newGame(3);
    const other = s.players[1].id;
    const t = TERRITORY_IDS.find((x) => s.territories[x].owner === other)!;
    expectRule(() => act(s, { type: 'place', player: other, territory: t, count: 1 }), 'NOT_YOUR_TURN');
    expectRule(() => act(s, { type: 'endTurn', player: other }), 'NOT_YOUR_TURN');
  });

  it('piazzamento: solo su territori propri, non oltre i rinforzi disponibili', () => {
    const s = newGame(3);
    const me = s.players[0].id;
    const mine = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
    const theirs = TERRITORY_IDS.find((x) => s.territories[x].owner !== me)!;
    expectRule(() => act(s, { type: 'place', player: me, territory: theirs, count: 1 }), 'NOT_OWNER');
    expectRule(() => act(s, { type: 'place', player: me, territory: mine, count: 99 }), 'NOT_ENOUGH_REINFORCEMENTS');
    expectRule(() => act(s, { type: 'place', player: me, territory: mine, count: 0 }), 'BAD_COUNT');
    expectRule(() => act(s, { type: 'place', player: me, territory: mine, count: 1.5 }), 'BAD_COUNT');
    expectRule(() => act(s, { type: 'place', player: me, territory: 'atlantide', count: 1 }), 'UNKNOWN_TERRITORY');
    const before = totalTroopsOnBoard(s);
    const n = s.turn.reinforcementsLeft;
    const after = act(s, { type: 'place', player: me, territory: mine, count: n }).state;
    expect(totalTroopsOnBoard(after)).toBe(before + n);
    expect(after.turn.reinforcementsLeft).toBe(0);
  });

  it("non si attacca né si chiude il turno con rinforzi da piazzare", () => {
    const s = newGame(3);
    const me = s.players[0].id;
    expectRule(() => act(s, { type: 'beginAttack', player: me }), 'REINFORCEMENTS_LEFT');
    expectRule(() => act(s, { type: 'endTurn', player: me }), 'REINFORCEMENTS_LEFT');
    expectRule(() => act(s, { type: 'beginFortify', player: me }), 'REINFORCEMENTS_LEFT');
  });

  it('Primo Approdo: in 2 giocatori il primo non attacca al round 1, ma può manovrare', () => {
    let s = newGame(2);
    const me = s.players[0].id;
    const mine = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
    s = act(s, { type: 'place', player: me, territory: mine, count: s.turn.reinforcementsLeft }).state;
    expectRule(() => act(s, { type: 'beginAttack', player: me }), 'FIRST_LANDING');
    s = act(s, { type: 'beginFortify', player: me }).state;
    expect(s.phase).toBe('fortify');
    // con 3+ giocatori nessuna restrizione
    let s3 = newGame(3);
    const m3 = s3.players[0].id;
    const t3 = TERRITORY_IDS.find((x) => s3.territories[x].owner === m3)!;
    s3 = act(s3, { type: 'place', player: m3, territory: t3, count: s3.turn.reinforcementsLeft }).state;
    expect(act(s3, { type: 'beginAttack', player: m3 }).state.phase).toBe('attack');
  });

  it('il turno passa al seat successivo e il round avanza con un nuovo evento', () => {
    let s = newGame(3);
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      const me = s.players[s.currentSeat].id;
      seen.push(s.currentSeat);
      const mine = TERRITORY_IDS.find((x) => s.territories[x].owner === me)!;
      s = act(s, { type: 'place', player: me, territory: mine, count: s.turn.reinforcementsLeft }).state;
      s = act(s, { type: 'endTurn', player: me }).state;
    }
    expect(seen).toEqual([0, 1, 2]);
    expect(s.round).toBe(2);
    expect(s.currentSeat).toBe(0);
    expect(s.event).toBe(s.eventDeck[0]);
  });

  it('i giocatori eliminati vengono saltati', () => {
    let s = board(3, { cg1: [0, 5] }, { rest: 2, phase: 'attack' });
    s.players[1].eliminated = true;
    s = act(s, { type: 'endTurn', player: seatId(s, 0) }).state;
    expect(s.currentSeat).toBe(2);
  });

  it('timeout: piazza i rinforzi rimasti, completa la conquista e passa il turno', () => {
    const s = newGame(3);
    const left = s.turn.reinforcementsLeft;
    const before = totalTroopsOnBoard(s);
    const out = act(s, { type: 'timeout', player: s.players[2].id }).state;
    expect(out.currentSeat).toBe(1);
    // il seat 1 non ha ancora piazzato: le truppe sul tabellone = prima + rinforzi del seat 0
    expect(totalTroopsOnBoard(out)).toBe(before + left);
  });
});

describe('manovra (fortify)', () => {
  it('sposta truppe lungo territori propri collegati, poi termina il turno', () => {
    const s = board(2, { cg1: [0, 6], cg2: [0, 1], cg4: [0, 1] });
    const me = seatId(s, 0);
    const out = act(s, { type: 'fortify', player: me, from: 'cg1', to: 'cg4', count: 5 }).state;
    expect(out.territories.cg1.troops).toBe(1);
    expect(out.territories.cg4.troops).toBe(6);
    expect(out.currentSeat).toBe(1);
  });

  it('non attraversa territori nemici, lascia sempre 1 truppa', () => {
    const s = board(2, { cg1: [0, 6], cg4: [0, 1] });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'fortify', player: me, from: 'cg1', to: 'cg4', count: 1 }), 'NOT_CONNECTED');
    const s2 = board(2, { cg1: [0, 6], cg2: [0, 1] });
    expectRule(() => act(s2, { type: 'fortify', player: me, from: 'cg1', to: 'cg2', count: 6 }), 'NOT_ENOUGH_TROOPS');
    expectRule(() => act(s2, { type: 'fortify', player: me, from: 'cg1', to: 'cg1', count: 1 }), 'SAME_TERRITORY');
  });

  it('i guadi chiusi bloccano anche la manovra; la Bassa Marea li apre', () => {
    const s = board(2, { cg4: [0, 4], cf3: [0, 1] });
    const me = seatId(s, 0);
    expectRule(() => act(s, { type: 'fortify', player: me, from: 'cg4', to: 'cf3', count: 1 }), 'NOT_CONNECTED');
    s.event = 'bassa_marea';
    expect(act(s, { type: 'fortify', player: me, from: 'cg4', to: 'cf3', count: 3 }).state.territories.cf3.troops).toBe(4);
  });
});
