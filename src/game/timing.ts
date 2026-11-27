// Ritmo del gioco, in millisecondi. Un solo posto per rallentare o accelerare tutto.

export const TIMING = {
  /** la telecamera inquadra l'attacco */
  focus: 450,
  /** rotazione dei dadi (attacco e difesa) */
  roll: 1400,
  /** il tiro d'attacco resta leggibile prima di passare oltre */
  attackShow: 800,
  /** confronto con dadi vincenti e perdenti evidenziati */
  verdict: 1700,
  /** contatori aggiornati con flash, prima di restituire i comandi */
  apply: 900,
  /** riepilogo compatto che resta sopra i comandi */
  summary: 4000,
  /** banner di cambio turno o fase */
  announce: 1200,
  /** pausa tra un'azione e l'altra di un bot */
  botStep: 1100,
} as const;
