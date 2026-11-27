import { describe, expect, it } from 'vitest';
import { createLobby, createRng, startGame, simulateGame, territoryCount, playBotTurn } from '../src/engine/index.ts';
import type { GameState } from '../src/engine/index.ts';

// Simulazioni Monte Carlo con bot euristici identici: misurano equità dell'ordine di turno,
// durata delle partite e capacità di rimonta. Soglie larghe per tollerare il rumore statistico.

function lobby(n: number) {
  return createLobby(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: `c${i}`, avatar: 'a' })));
}

interface Stats {
  seatWins: number[];
  avgRounds: number;
  maxRounds: number;
  reasons: Record<string, number>;
  comebacks: number;
  games: number;
}

function run(n: number, games: number, seedBase: number): Stats {
  const st: Stats = { seatWins: Array(n).fill(0), avgRounds: 0, maxRounds: 0, reasons: {}, comebacks: 0, games };
  for (let g = 0; g < games; g++) {
    const rng = createRng(seedBase + g);
    let s: GameState = startGame(lobby(n), rng);
    // gioca fino alla fine del round 4 e registra il leader per territori
    let leaderAtR4: string | null = null;
    for (let i = 0; i < 5000 && s.status === 'active'; i++) {
      if (!leaderAtR4 && s.round === 5) {
        leaderAtR4 = s.players
          .filter((p) => !p.eliminated)
          .sort((a, b) => territoryCount(s, b.id) - territoryCount(s, a.id))[0].id;
      }
      s = playBotTurn(s, rng);
    }
    s = simulateGame(s, rng);
    expect(s.status).toBe('finished');
    const w = s.players.find((p) => p.id === s.winner!.playerId)!;
    st.seatWins[w.seat]++;
    st.reasons[s.winner!.reason] = (st.reasons[s.winner!.reason] ?? 0) + 1;
    st.avgRounds += s.round / games;
    st.maxRounds = Math.max(st.maxRounds, s.round);
    if (leaderAtR4 && leaderAtR4 !== w.id) st.comebacks++;
  }
  return st;
}

describe('bilanciamento (simulazioni)', () => {
  for (const n of [2, 3, 4, 6]) {
    it(`${n} giocatori: nessun seat domina, partite entro il limite di round`, () => {
      const games = n === 2 ? 300 : 200;
      const st = run(n, games, 10_000 * n);
      const rates = st.seatWins.map((w) => w / games);
      const fair = 1 / n;
      // ogni seat vince tra 0.55x e 1.6x della quota equa
      for (const r of rates) {
        expect(r).toBeGreaterThan(fair * 0.55);
        expect(r).toBeLessThan(fair * 1.6);
      }
      expect(st.maxRounds).toBeLessThanOrEqual(12);
      // nessuna partita lampo: in media almeno 5 round
      expect(st.avgRounds).toBeGreaterThan(5);
      console.log(
        `[${n}p] vittorie per seat: ${rates.map((r) => (r * 100).toFixed(0) + '%').join(' / ')} | round medi ${st.avgRounds.toFixed(1)} | esiti ${JSON.stringify(st.reasons)} | rimonte ${((st.comebacks / games) * 100).toFixed(0)}%`,
      );
    });
  }

  it('anti-snowball: il leader per territori al round 4 non vince sempre (rimonte >= 25%)', () => {
    const st = run(4, 200, 777_000);
    expect(st.comebacks / st.games).toBeGreaterThanOrEqual(0.25);
  });

  it('tutte e tre le condizioni di vittoria si verificano in pratica', () => {
    const st2 = run(2, 150, 55_000);
    const st4 = run(4, 150, 66_000);
    expect(st2.reasons.objective ?? 0).toBeGreaterThan(0);
    expect(st2.reasons.elimination ?? 0).toBeGreaterThan(0);
    expect(st4.reasons.score ?? 0).toBeGreaterThan(0);
  });
});
