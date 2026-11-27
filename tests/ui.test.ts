import { describe, expect, it } from 'vitest';
import { attackTargets, LINKS } from '../src/engine/index.ts';
import { BATTLE_ZOOM, battleFrame, cubicBezier, viewForBox } from '../src/ui/map/focus.ts';
import { LABELS, WORLD_HEIGHT, WORLD_WIDTH } from '../src/ui/map/world.ts';
import { EMPTY, borderTerritories, highlightsFor, tapTerritory } from '../src/game/highlights.ts';
import { conquestProbability } from '../src/lib/odds.ts';
import { errorText } from '../src/lib/errors.ts';
import { toEngineState, type Snapshot } from '../src/lib/snapshot.ts';
import { ARMY_COLORS, softOf } from '../src/lib/info.ts';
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

describe('zoom sulla battaglia', () => {
  it('ogni collegamento produce un riquadro che contiene i due segnaposto, anche attraverso il bordo', () => {
    for (const l of LINKS)
      for (const [from, to] of [[l.a, l.b], [l.b, l.a]]) {
        const f = battleFrame(from, to);
        for (const [id, dx] of [[from, f.shift.from], [to, f.shift.to]] as const) {
          const [x, y] = LABELS[id];
          expect(x + dx > f.box.x0 && x + dx < f.box.x1 && y > f.box.y0 && y < f.box.y1, `${from}->${to}`).toBe(true);
        }
        expect(f.box.x1 - f.box.x0, `${from}->${to}`).toBeLessThan(WORLD_WIDTH * 0.75);
      }
  });

  it('Alaska e Kamchatka: l’Alaska viene presa nella copia affiancata della carta', () => {
    const f = battleFrame('alaska', 'kamchatka');
    expect(f.shift).toEqual({ from: WORLD_WIDTH, to: 0 });
    expect(battleFrame('kamchatka', 'alaska').shift).toEqual({ from: 0, to: WORLD_WIDTH });
    expect(f.box.x1 - f.box.x0).toBeLessThan(700);
    expect(f.box.x1).toBeGreaterThan(WORLD_WIDTH);
    expect(battleFrame('cina', 'india').shift).toEqual({ from: 0, to: 0 });
  });

  it('zoom moderato: su schermo largo mai oltre 1,6 volte, e i due gettoni fuori dalla scheda battaglia', () => {
    const [w, h] = [1440, 900];
    const inset = { top: 80, right: 350, bottom: 80, left: 0 };
    const fit = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT);
    for (const l of LINKS) {
      const f = battleFrame(l.a, l.b);
      const v = viewForBox(f.box, w, h, fit, fit * BATTLE_ZOOM.wide, inset);
      expect(v.k / fit).toBeLessThanOrEqual(BATTLE_ZOOM.wide + 1e-9);
      for (const [id, dx] of [[l.a, f.shift.from], [l.b, f.shift.to]] as const) {
        const x = v.x + (LABELS[id][0] + dx) * v.k;
        const y = v.y + LABELS[id][1] * v.k;
        expect(x > 0 && x < w - inset.right && y > 0 && y < h, `${l.a}-${l.b}`).toBe(true);
      }
    }
  });

  it('la curva della telecamera parte da 0, arriva a 1 e cresce sempre', () => {
    const ease = cubicBezier(0.22, 1, 0.36, 1);
    expect(ease(0)).toBeCloseTo(0, 3);
    expect(ease(1)).toBeCloseTo(1, 3);
    for (let i = 1; i <= 20; i++) expect(ease(i / 20)).toBeGreaterThanOrEqual(ease((i - 1) / 20));
  });

  it('ogni colore salvato ha una tinta cartografica distinta, abbastanza chiara da reggere il testo scuro', () => {
    expect(new Set(ARMY_COLORS.map((c) => softOf(c.hex))).size).toBe(ARMY_COLORS.length);
    for (const c of ARMY_COLORS) {
      const [r, g, bl] = [1, 3, 5].map((i) => parseInt(softOf(c.hex).slice(i, i + 2), 16));
      expect(0.299 * r + 0.587 * g + 0.114 * bl, c.name).toBeGreaterThan(120);
    }
  });
});
