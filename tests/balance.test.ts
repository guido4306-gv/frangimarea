import { describe, expect, it } from 'vitest';
import { createRng, simulateGame, startGame } from '../src/engine/index.ts';
import { lobby } from './helpers.ts';

// Partite simulate tra bot identici: verificano che il regolamento porti a una conclusione
// e misurano il vantaggio di chi gioca per primo (tipico dei giochi di conquista a turni).

function run(n: number, games: number, base: number) {
  const wins = Array(n).fill(0);
  const reasons: Record<string, number> = {};
  let finished = 0;
  let rounds = 0;
  for (let g = 0; g < games; g++) {
    const rng = createRng(base + g);
    const s = simulateGame(startGame(lobby(n), rng), rng);
    if (s.status !== 'finished') continue;
    finished++;
    rounds += s.round;
    wins[s.players.find((p) => p.id === s.winner!.playerId)!.seat]++;
    reasons[s.winner!.reason] = (reasons[s.winner!.reason] ?? 0) + 1;
  }
  return { wins, reasons, finished, avgRounds: rounds / finished };
}

describe('simulazioni', () => {
  for (const n of [3, 4, 6]) {
    it(`${n} giocatori: le partite finiscono, per lo più con un obiettivo; nessun posto oltre il doppio della quota`, () => {
      const r = run(n, 120, 5000 * n);
      expect(r.finished / 120).toBeGreaterThan(0.95);
      expect((r.reasons.objective ?? 0) / r.finished).toBeGreaterThan(0.6);
      for (const w of r.wins) expect(w / r.finished).toBeLessThan((2 / n));
      console.log(`[${n}p] vittorie per posto: ${r.wins.map((w) => Math.round((100 * w) / r.finished) + '%').join(' / ')}, round medi ${r.avgRounds.toFixed(1)}, ${JSON.stringify(r.reasons)}`);
    });
  }
});
