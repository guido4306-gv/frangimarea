import { EXPANSION_TARGET } from './constants.ts';
import { TERRITORIES, TERRITORIES_BY_REGION } from './map.ts';
import type { GameState, ObjectiveId, PlayerId, RegionId, Special } from './types.ts';

export interface ObjectiveDef {
  id: ObjectiveId;
  name: string;
  text: string;
  regions?: RegionId[];
  specials?: Partial<Record<Exclude<Special, null>, number>>;
  expansion?: boolean;
}

export const OBJECTIVES: ObjectiveDef[] = [
  { id: 'signore_del_nord', name: 'Signore del Nord', text: 'Controlla Corona Glaciale e Marche di Ruggine.', regions: ['CG', 'MR'] },
  { id: 'fuoco_e_linfa', name: 'Fuoco e Linfa', text: 'Controlla Cuore Fuso e Giardini Pensili.', regions: ['CF', 'GP'] },
  { id: 'talassocrazia', name: 'Talassocrazia', text: 'Controlla Arcipelago di Vetro e Città Sommerse.', regions: ['AV', 'CS'] },
  { id: 'via_del_ferro', name: 'Via del Ferro', text: 'Controlla Marche di Ruggine e Cuore Fuso.', regions: ['MR', 'CF'] },
  { id: 'muraglia_verde', name: 'Muraglia Verde', text: 'Controlla Corona Glaciale e Giardini Pensili.', regions: ['CG', 'GP'] },
  { id: 'corona_di_corallo', name: 'Corona di Corallo', text: 'Controlla Giardini Pensili e Città Sommerse.', regions: ['GP', 'CS'] },
  { id: 'custode_sorgenti', name: 'Custode delle Sorgenti', text: 'Controlla tutte e 3 le Sorgenti e almeno 1 Cantiere.', specials: { sorgente: 3, cantiere: 1 } },
  { id: 'fari_e_bastioni', name: 'Fari e Bastioni', text: 'Controlla entrambi i Fari ed entrambi i Bastioni.', specials: { faro: 2, bastione: 2 } },
  { id: 'espansione', name: 'Grande Espansione', text: 'Controlla N territori (dipende dai giocatori) con almeno 2 truppe ciascuno.', expansion: true },
];

export const OBJECTIVE_BY_ID: Record<ObjectiveId, ObjectiveDef> = Object.fromEntries(
  OBJECTIVES.map((o) => [o.id, o]),
) as Record<ObjectiveId, ObjectiveDef>;

export function isObjectiveMet(state: GameState, playerId: PlayerId, objective: ObjectiveId): boolean {
  const def = OBJECTIVE_BY_ID[objective];
  const owns = (t: string) => state.territories[t].owner === playerId;
  if (def.regions) {
    return def.regions.every((r) => TERRITORIES_BY_REGION[r].every(owns));
  }
  if (def.specials) {
    return Object.entries(def.specials).every(
      ([sp, n]) => TERRITORIES.filter((t) => t.special === sp && owns(t.id)).length >= (n ?? 0),
    );
  }
  if (def.expansion) {
    const alive = state.players.filter((p) => !p.eliminated).length;
    const target = EXPANSION_TARGET[state.players.length] ?? EXPANSION_TARGET[alive];
    const count = Object.values(state.territories).filter((t) => t.owner === playerId && t.troops >= 2).length;
    return count >= target;
  }
  return false;
}
