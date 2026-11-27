import { useState } from 'react';
import {
  CONTINENT_BY_ID, GARRISON_GOAL, OBJECTIVE_BY_ID, TERRITORIES_BY_CONTINENT, TERRITORY_GOAL, isObjectiveMet, objectiveText, territoryCount,
} from '../../engine/index.ts';
import type { GameState } from '../../engine/index.ts';
import type { Snapshot } from '../../lib/snapshot.ts';
import { Button } from '../../ui/bits.tsx';

export function Objective({ snap, state }: { snap: Snapshot; state: GameState }) {
  const [shown, setShown] = useState(false);
  const me = snap.myPlayerId;
  const obj = snap.myObjective;
  if (!obj) return <p className="m-0 text-muted">Gli obiettivi vengono assegnati all’avvio della partita.</p>;
  const def = OBJECTIVE_BY_ID[obj];
  const n = state.players.length;
  const target = snap.players.find((p) => p.id === snap.myTarget);
  const owns = (t: string) => state.territories[t].owner === me;
  const rows: { label: string; have: number; need: number }[] = [];
  if (def.continents)
    for (const c of def.continents)
      rows.push({ label: CONTINENT_BY_ID[c].name, have: TERRITORIES_BY_CONTINENT[c].filter(owns).length, need: TERRITORIES_BY_CONTINENT[c].length });
  else if (obj === 'presidio17')
    rows.push({ label: 'Territori con almeno 2 armate', have: Object.values(state.territories).filter((t) => t.owner === me && t.troops >= 2).length, need: GARRISON_GOAL[n] });
  else if (obj === 'territori26' || (obj === 'distruggi' && target?.eliminated && target.eliminated_by !== me))
    rows.push({ label: 'Territori', have: territoryCount(state, me), need: TERRITORY_GOAL[n] });

  return (
    <section aria-label="Obiettivo segreto" className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-xs font-semibold text-brass">Obiettivo segreto</p>
        {shown ? (
          <>
            <h3 className="m-0 text-2xl font-bold">{def.name}</h3>
            <p className="m-0 mt-1 text-sm">{objectiveText(obj, n, target?.name)}</p>
            {isObjectiveMet(state, me) && <p className="m-0 mt-2 font-semibold text-brass">Raggiunto!</p>}
          </>
        ) : (
          <p className="m-0 mt-1 text-sm text-muted">Nascosto per evitare sguardi indiscreti.</p>
        )}
      </div>
      <Button tone="primary" icon={shown ? 'eyeOff' : 'eye'} onClick={() => setShown(!shown)}>{shown ? 'Nascondi' : 'Sbircia l’obiettivo'}</Button>
      {shown && rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between text-sm"><span>{r.label}</span><span>{Math.min(r.have, r.need)}/{r.need}</span></div>
          <div className="h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-ok" style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} /></div>
        </div>
      ))}
    </section>
  );
}
