import { describe, expect, it } from 'vitest';
import { TERRITORIES_BY_CONTINENT, TERRITORY_IDS, isObjectiveMet, objectiveText, OBJECTIVES, objectivePool } from '../src/engine/index.ts';
import type { ContinentId, ObjectiveId } from '../src/engine/index.ts';
import { act, board, fight, diceRng, seatId } from './helpers.ts';

function owning(continents: ContinentId[], objective: ObjectiveId) {
  const assign: Record<string, [number, number]> = {};
  for (const c of continents) for (const t of TERRITORIES_BY_CONTINENT[c]) assign[t] = [0, 2];
  const s = board(3, assign, { rest: 2 });
  s.territories.islanda = { owner: seatId(s, 1), troops: 1 };
  s.players[0].objective = objective;
  return s;
}

describe('obiettivi segreti', () => {
  it('continenti', () => {
    for (const [obj, cs] of [['americhe', ['NA', 'SA']], ['eurafrica', ['AF', 'EU']], ['pacifico', ['AS', 'OC']],
      ['nordatlantico', ['NA', 'EU']], ['emisferosud', ['SA', 'AF', 'OC']]] as const) {
      const s = owning(cs as unknown as ContinentId[], obj);
      if (cs.includes('EU' as never)) s.territories.islanda.owner = seatId(s, 0);
      expect(isObjectiveMet(s, seatId(s, 0)), obj).toBe(true);
      s.territories[TERRITORIES_BY_CONTINENT[cs[0]][0]].owner = seatId(s, 1);
      expect(isObjectiveMet(s, seatId(s, 0)), obj).toBe(false);
    }
  });

  it('territori e presidio (soglie per numero di giocatori)', () => {
    const assign: Record<string, [number, number]> = {};
    TERRITORY_IDS.slice(0, 26).forEach((t) => (assign[t] = [0, 1]));
    const s = board(4, assign);
    s.players[0].objective = 'territori26';
    expect(isObjectiveMet(s, seatId(s, 0))).toBe(true);
    s.players[0].objective = 'presidio17';
    expect(isObjectiveMet(s, seatId(s, 0))).toBe(false);
    TERRITORY_IDS.slice(0, 17).forEach((t) => (s.territories[t].troops = 2));
    expect(isObjectiveMet(s, seatId(s, 0))).toBe(true);
    expect(objectiveText('territori26', 2)).toContain('30');
    expect(objectiveText('presidio17', 5)).toContain('17');
  });

  it('distruggi: vince chi elimina il bersaglio; se lo elimina un altro diventa "26 territori"', () => {
    const s = board(3, { cina: [0, 5], india: [1, 1] }, { rest: 2 });
    s.players[0].objective = 'distruggi';
    s.players[0].target = seatId(s, 1);
    expect(isObjectiveMet(s, seatId(s, 0))).toBe(false);
    const st = fight(s, { type: 'attack', player: seatId(s, 0), from: 'cina', to: 'india', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    expect(st.winner).toEqual({ playerId: seatId(s, 0), reason: 'objective' });
    expect(st.turn.pendingConquest).toBeNull();

    const other = board(3, { cina: [0, 5], india: [1, 1] }, { rest: 2 });
    other.players[2].objective = 'distruggi';
    other.players[2].target = seatId(other, 1);
    const st2 = fight(other, { type: 'attack', player: seatId(other, 0), from: 'cina', to: 'india', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    // il seat 2 possiede 40 territori: con il bersaglio eliminato da altri gli bastano 26 => vince subito
    expect(st2.winner).toEqual({ playerId: seatId(other, 2), reason: 'objective' });
  });

  it('vittoria controllata dopo piazzamenti, occupazioni e spostamenti', () => {
    const s = owning(['OC', 'AS'], 'pacifico');
    s.territories.giappone = { owner: seatId(s, 1), troops: 1 };
    s.territories.cina.troops = 5;
    const me = seatId(s, 0);
    let st = fight(s, { type: 'attack', player: me, from: 'cina', to: 'giappone', dice: 3 }, diceRng([6, 6, 6, 1])).state;
    expect(st.status).toBe('finished');
    expect(st.territories.giappone.troops).toBe(3);

    const p = owning([], 'presidio17');
    TERRITORY_IDS.slice(0, 17).forEach((t, i) => (p.territories[t] = { owner: seatId(p, 0), troops: i === 0 ? 1 : 2 }));
    p.phase = 'reinforce';
    p.turn.reinforcementsLeft = 1;
    st = act(p, { type: 'place', player: seatId(p, 0), territory: TERRITORY_IDS[0], count: 1 }).state;
    expect(st.winner?.reason).toBe('objective');
  });

  it('il mazzo degli obiettivi ha un "distruggi" per ogni giocatore', () => {
    const pool = objectivePool(['a', 'b', 'c']);
    expect(pool.filter((o) => o.objective === 'distruggi').map((o) => o.target)).toEqual(['a', 'b', 'c']);
    expect(pool).toHaveLength(OBJECTIVES.length - 1 + 3);
  });
});
