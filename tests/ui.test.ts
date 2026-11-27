import { describe, expect, it } from 'vitest';
import { attackTargets } from '../src/engine/index.ts';
import { EMPTY, borderTerritories, highlightsFor, tapTerritory } from '../src/game/highlights.ts';
import { conquestProbability } from '../src/lib/odds.ts';
import { errorText } from '../src/lib/errors.ts';
import { toEngineState, type Snapshot } from '../src/lib/snapshot.ts';
import { ARMY_COLORS } from '../src/lib/info.ts';
import { schemaSql } from './sql/db.ts';
import { board, seatId } from './helpers.ts';

describe('interazione con la mappa', () => {
  it('in combattimento: prima il territorio di partenza, poi il bersaglio', () => {
    const s = board(2, { cina: [0, 5], india: [0, 1] }, { rest: 1 });
    const me = seatId(s, 0);
    expect(highlightsFor(s, me, true, EMPTY).sources.has('cina')).toBe(true);
    expect(highlightsFor(s, me, true, EMPTY).sources.has('india')).toBe(false);
    let sel = tapTerritory(s, me, true, EMPTY, 'cina');
    expect(highlightsFor(s, me, true, sel).attackable).toEqual(new Set(attackTargets(s, me, 'cina')));
    sel = tapTerritory(s, me, true, sel, 'giappone');
    expect(sel).toEqual({ selected: 'cina', target: 'giappone' });
    expect(tapTerritory(s, me, true, sel, null)).toEqual(EMPTY);
  });

  it('nello spostamento solo i confinanti propri sono destinazioni', () => {
    const s = board(2, { cina: [0, 5], india: [0, 1], brasile: [0, 1] }, { rest: 1, phase: 'fortify' });
    const me = seatId(s, 0);
    const sel = tapTerritory(s, me, true, EMPTY, 'cina');
    expect(highlightsFor(s, me, true, sel).reachable).toEqual(new Set(['india']));
  });

  it('fuori turno si può solo ispezionare; con una conquista in sospeso si evidenziano partenza e arrivo', () => {
    const s = board(2, { cina: [0, 5] }, { rest: 1 });
    const me = seatId(s, 0);
    expect(tapTerritory(s, me, false, EMPTY, 'india')).toEqual({ selected: 'india', target: null });
    expect(highlightsFor(s, me, false, EMPTY).sources.size).toBe(0);
    s.turn.pendingConquest = { from: 'cina', to: 'india', min: 1 };
    expect(highlightsFor(s, me, true, EMPTY)).toMatchObject({ selected: 'cina', target: 'india' });
    expect(borderTerritories(s, me)).toEqual(['cina']);
  });
});

describe('supporto all’interfaccia', () => {
  it('probabilità di conquista con il difensore a 3 dadi', () => {
    expect(conquestProbability(1, 1, 3, 3)).toBe(0);
    expect(conquestProbability(2, 1, 3, 3)).toBeCloseTo(15 / 36, 6);
    expect(conquestProbability(10, 3, 3, 3)).toBeGreaterThan(conquestProbability(5, 3, 3, 3));
  });

  it('codici del server tradotti in frasi', () => {
    expect(errorText(new Error('BAD_TRIS'))).toBe('Queste tre carte non formano un tris valido.');
    expect(errorText(new Error('Failed to fetch'))).toMatch(/Connessione assente/);
  });

  it('i colori della UI sono quelli accettati dal server', () => {
    for (const c of ARMY_COLORS) expect(schemaSql).toContain(`'${c.hex}'`);
  });

  it('lo snapshot non espone carte e obiettivi altrui allo stato del motore', () => {
    const snap = {
      myPlayerId: 'a', myObjective: 'americhe', myTarget: null, myCards: [1, 2],
      game: { status: 'active', max_rounds: 0, turn_seconds: 90, round: 1, current_seat: 0, phase: 'reinforce', reinforcements_left: 3,
        setup_quota: 0, setup_placed: 0, conquered: false, pending_from: null, pending_to: null, pending_min: null, winner_player: null, win_reason: null },
      players: [{ id: 'a', seat: 0, revealed_objective: null, revealed_target: null }, { id: 'b', seat: 1, revealed_objective: null, revealed_target: null }],
      territories: [{ id: 'cina', owner: 'a', troops: 4 }],
    } as unknown as Snapshot;
    const s = toEngineState(snap);
    expect(s.players.map((p) => [p.objective, p.cards])).toEqual([['americhe', [1, 2]], [null, []]]);
    expect(s.territories.cina.troops).toBe(4);
  });
});
