import { OWNED_CARD_BONUS, TRADE_VALUES } from './constants.ts';
import { TERRITORY_IDS } from './map.ts';
import type { Card, CardSymbol, GameState, PlayerId } from './types.ts';

const SYMBOLS: CardSymbol[] = ['fante', 'cavaliere', 'cannone'];

/** 42 carte territorio (14 per simbolo) + 2 jolly */
export const CARDS: Card[] = [
  ...TERRITORY_IDS.map((t, i) => ({ id: i, territory: t, symbol: SYMBOLS[i % 3] })),
  { id: 42, territory: null, symbol: 'jolly' },
  { id: 43, territory: null, symbol: 'jolly' },
];

export const CARD_BY_ID: Record<number, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]));

/** Valore base di un tris, o null se le tre carte non formano una combinazione valida */
export function trisValue(symbols: CardSymbol[]): number | null {
  if (symbols.length !== 3) return null;
  const jolly = symbols.filter((s) => s === 'jolly').length;
  const rest = symbols.filter((s) => s !== 'jolly');
  if (jolly === 0) {
    if (rest.every((s) => s === rest[0])) return TRADE_VALUES[rest[0] as Exclude<CardSymbol, 'jolly'>];
    if (new Set(rest).size === 3) return TRADE_VALUES.misto;
    return null;
  }
  if (jolly === 1 && rest[0] === rest[1]) return TRADE_VALUES.jolly;
  return null;
}

/** Valore totale (tris + 2 per ogni territorio raffigurato posseduto), o null se non valido */
export function tradeValue(state: GameState, player: PlayerId, cardIds: number[]): number | null {
  if (new Set(cardIds).size !== 3 || cardIds.some((id) => !CARD_BY_ID[id])) return null;
  const base = trisValue(cardIds.map((id) => CARD_BY_ID[id].symbol));
  if (base === null) return null;
  const owned = cardIds.filter((id) => {
    const t = CARD_BY_ID[id].territory;
    return t !== null && state.territories[t].owner === player;
  }).length;
  return base + owned * OWNED_CARD_BONUS;
}

/** Il tris di valore massimo tra le carte in mano (per i bot e per i suggerimenti) */
export function bestTrade(state: GameState, player: PlayerId, hand: number[]): { cards: number[]; value: number } | null {
  let best: { cards: number[]; value: number } | null = null;
  for (let i = 0; i < hand.length; i++)
    for (let j = i + 1; j < hand.length; j++)
      for (let k = j + 1; k < hand.length; k++) {
        const cards = [hand[i], hand[j], hand[k]];
        const value = tradeValue(state, player, cards);
        if (value !== null && (!best || value > best.value)) best = { cards, value };
      }
  return best;
}
