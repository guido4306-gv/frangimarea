import { describe, expect, it } from 'vitest';
import { ADJACENCY, TERRITORY_IDS } from '../src/engine/index.ts';
import { attackTargets, EMPTY, highlightsFor, tapTerritory, threatenedTerritories } from '../src/game/highlights.ts';
import { makeLayout, NODE_R } from '../src/ui/map/layout.ts';
import { conquestProbability } from '../src/lib/odds.ts';
import { errorText } from '../src/lib/errors.ts';
import { toEngineState, type Snapshot } from '../src/lib/snapshot.ts';
import { board, seatId } from './helpers.ts';

describe('mappa: disposizione', () => {
  for (const portrait of [false, true]) {
    it(`${portrait ? 'verticale' : 'orizzontale'}: tutti i territori dentro la carta, senza sovrapposizioni`, () => {
      const l = makeLayout(portrait);
      for (const id of TERRITORY_IDS) {
        const p = l.pos[id];
        expect(p.x).toBeGreaterThan(NODE_R);
        expect(p.x).toBeLessThan(l.width - NODE_R);
        expect(p.y).toBeGreaterThan(NODE_R);
        expect(p.y).toBeLessThan(l.height - NODE_R);
        for (const other of TERRITORY_IDS)
          if (other !== id) expect(Math.hypot(p.x - l.pos[other].x, p.y - l.pos[other].y), `${id}-${other}`).toBeGreaterThan(2 * NODE_R);
      }
    });
  }
});

describe('interazione sulla mappa', () => {
  const setup = () => {
    const s = board(2, { cg1: [0, 5], cg2: [0, 1] }, { rest: 1 });
    return { s, me: seatId(s, 0) };
  };

  it('in attacco: selezione della partenza, poi del bersaglio', () => {
    const { s, me } = setup();
    let sel = tapTerritory(s, me, true, EMPTY, 'cg1');
    expect(highlightsFor(s, me, true, sel).attackable).toEqual(new Set(['cg3', 'mr1']));
    sel = tapTerritory(s, me, true, sel, 'cg3');
    expect(sel).toMatchObject({ selected: 'cg1', target: 'cg3' });
  });

  it('le maree e i patti tolgono i bersagli', () => {
    const { s, me } = setup();
    s.event = 'alta_marea';
    expect(attackTargets(s, me, 'cg1')).toEqual(['cg3']);
    s.pacts = [{ id: 'x', a: me, b: seatId(s, 1), status: 'active', proposedBy: me, createdRound: 1, expiresAfterRound: 9, endedRound: null }];
    expect(attackTargets(s, me, 'cg1')).toEqual([]);
    expect(threatenedTerritories(s, me)).toEqual([]);
  });

  it('fuori dal proprio turno si può solo ispezionare', () => {
    const { s, me } = setup();
    const sel = tapTerritory(s, me, false, EMPTY, 'cg3');
    expect(sel.selected).toBe('cg3');
    const h = highlightsFor(s, me, false, sel);
    expect(h.attackable.size).toBe(0);
    expect(h.threatened.has('cg1')).toBe(true);
  });

  it('evidenzia solo bersagli realmente adiacenti', () => {
    const { s, me } = setup();
    for (const t of attackTargets(s, me, 'cg1')) expect(ADJACENCY.cg1.some((a) => a.to === t)).toBe(true);
  });
});

describe('probabilità e messaggi', () => {
  it('più truppe aumentano le probabilità; il Bastione le riduce', () => {
    expect(conquestProbability(1, 1, 2, 3)).toBe(0);
    const p = conquestProbability(10, 3, 2, 3);
    expect(p).toBeGreaterThan(conquestProbability(5, 3, 2, 3));
    expect(p).toBeGreaterThan(conquestProbability(10, 3, 3, 3));
    expect(conquestProbability(2, 1, 2, 3)).toBeCloseTo(15 / 36, 6);
  });

  it('i codici del server diventano frasi leggibili', () => {
    expect(errorText(new Error('NOT_YOUR_TURN'))).toBe('Non è il tuo turno.');
    expect(errorText(new Error('Failed to fetch'))).toMatch(/Connessione assente/);
  });

  it("l'adattatore dello snapshot non espone obiettivi altrui non rivelati", () => {
    const snap = {
      myPlayerId: 'a',
      myObjective: 'espansione',
      game: { status: 'active', max_rounds: 12, turn_seconds: 90, round: 1, current_seat: 0, phase: 'reinforce', event: 'calma', reinforcements_left: 3, protocols_used: [], conquest_bonus_taken: false, secret_route: false, betrayed_player: null, pending_from: null, pending_to: null, pending_min: null, winner_player: null, win_reason: null },
      players: [{ id: 'a', seat: 0, revealed_objective: null }, { id: 'b', seat: 1, revealed_objective: null }],
      territories: [{ id: 'cg1', owner: 'a', troops: 4, fortified: false }],
      pacts: [],
    } as unknown as Snapshot;
    const s = toEngineState(snap);
    expect(s.players.map((p) => p.objective)).toEqual(['espansione', null]);
    expect(s.territories.cg1.troops).toBe(4);
  });
});
