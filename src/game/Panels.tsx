import { useState } from 'react';
import {
  activePactOf, computeEnergyIncome, computeReinforcements, ENERGY_CAP, EXPANSION_TARGET, hasResistance,
  OBJECTIVE_BY_ID, pactPartner, PACT_COOLDOWN_ROUNDS, protocolCost, scoreOf, TERRITORIES, TERRITORIES_BY_REGION,
  territoryCount, totalTroops, REGION_BY_ID,
} from '../engine/index.ts';
import type { GameState, ProtocolId, Special } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import type { Snapshot } from '../lib/snapshot.ts';
import { PROTOCOL_INFO, SPECIAL_INFO } from '../lib/info.ts';
import { narrate } from '../lib/narrate.ts';
import { Button, Modal } from '../ui/bits.tsx';
import { Icon, Sigil } from '../ui/icons.tsx';

export interface PanelProps {
  snap: Snapshot;
  state: GameState;
  store: GameStore;
}

const isMyTurn = ({ snap }: PanelProps) =>
  snap.game.status === 'active' && snap.players.find((p) => p.seat === snap.game.current_seat)?.id === snap.myPlayerId;

export function PlayersPanel(props: PanelProps) {
  const { snap, state, store } = props;
  const me = snap.myPlayerId;
  const myTurn = isMyTurn(props);
  const mePlayer = state.players.find((p) => p.id === me)!;
  const myPact = activePactOf(state, me);
  const [betray, setBetray] = useState(false);
  const pendingOut = state.pacts.find((p) => p.status === 'proposed' && p.proposedBy === me);

  /** Motivo per cui non si può proporre un patto (null = si può) */
  const whyNot = (other: string): string | null => {
    if (!myTurn) return 'Solo nel tuo turno';
    if (mePlayer.traitorUntilRound >= state.round) return 'Marchio del tradimento';
    if (myPact) return 'Hai già un patto';
    if (activePactOf(state, other)) return 'Ha già un patto';
    if (pendingOut) return 'Proposta già in attesa';
    const cooling = state.pacts.some(
      (p) => p.status === 'ended' && ((p.a === me && p.b === other) || (p.b === me && p.a === other)) &&
        (p.endedRound ?? 0) + PACT_COOLDOWN_ROUNDS >= state.round,
    );
    return cooling ? 'Patto appena concluso' : null;
  };

  return (
    <section aria-label="Casate">
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {state.players.map((p) => {
          const turn = p.seat === state.currentSeat && state.status === 'active';
          const pact = activePactOf(state, p.id);
          const withMe = myPact && p.id !== me && pactPartner(myPact, me) === p.id;
          const reason = p.id !== me && !p.eliminated ? whyNot(p.id) : null;
          return (
            <li key={p.id} className={`notch border-l-4 bg-plate px-2.5 py-2 ${p.eliminated ? 'opacity-45' : ''}`}
              style={{ borderColor: turn ? p.color : 'transparent' }}>
              <div className="flex items-center gap-2">
                <Sigil avatar={p.avatar} color={p.color} size={30} />
                <strong className="min-w-0 flex-1 truncate">
                  {p.name}{p.id === me && <span className="font-normal text-mist"> (tu)</span>}
                </strong>
                <span className="font-display text-xl font-extrabold text-brass" title="Prestigio">{p.prestige}<span className="text-xs text-mist"> pt</span></span>
              </div>
              {p.eliminated ? (
                <p className="m-0 text-sm text-mist">Casata caduta</p>
              ) : (
                <p className="m-0 flex flex-wrap gap-x-3 text-sm text-mist">
                  <span>{territoryCount(state, p.id)} territori</span>
                  <span>{totalTroops(state, p.id)} truppe</span>
                  <span className="inline-flex items-center gap-0.5"><Icon name="energy" size={13} />{p.energy}</span>
                  {hasResistance(state, p.id) && <span className="text-kelp">Resistenza</span>}
                  {pact && <span className="text-tide">Patto con {state.players.find((x) => x.id === pactPartner(pact, p.id))?.name}</span>}
                  {p.traitorUntilRound >= state.round && <span className="text-coral">Traditore</span>}
                  {p.ultimatum && <span className="text-coral">Ultimatum</span>}
                </p>
              )}
              {!p.eliminated && p.id !== me && !mePlayer.eliminated && state.status === 'active' && (
                withMe ? (
                  <div className="mt-1.5 flex items-center gap-2 text-sm">
                    <span className="flex-1 text-tide">Vostro patto fino al round {myPact.expiresAfterRound}</span>
                    {myTurn && <Button tone="danger" disabled={store.busy || !!state.turn.pendingConquest} onClick={() => setBetray(true)}>Tradisci</Button>}
                  </div>
                ) : pendingOut?.b === p.id ? (
                  <p className="m-0 mt-1 text-sm text-tide">Proposta inviata, in attesa.</p>
                ) : myTurn ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Button icon="pact" disabled={!!reason || store.busy} onClick={() => void store.act(() => api.proposePact(snap.game.id, p.id))}>
                      Proponi patto
                    </Button>
                    {reason && <span className="text-xs text-mist">{reason}</span>}
                  </div>
                ) : null
              )}
            </li>
          );
        })}
      </ul>
      {betray && myPact && (
        <Modal title="Tradire il patto?" onClose={() => setBetray(false)}
          footer={
            <>
              <Button onClick={() => setBetray(false)}>Mantieni il patto</Button>
              <Button tone="danger" disabled={store.busy} onClick={() => void store.act(() => api.breakPact(snap.game.id)).then(() => setBetray(false))}>
                Tradisci
              </Button>
            </>
          }>
          <p className="m-0">Perdi 3 Energia e l’ex alleato ne guadagna 2. Non potrai attaccarlo in questo turno, e per 2 round non potrai proporre patti.</p>
        </Modal>
      )}
    </section>
  );
}

export function ProtocolsPanel(props: PanelProps & { onTargeting: (p: 'artiglieria' | 'fortificazione') => void }) {
  const { snap, state, store, onTargeting } = props;
  const me = state.players.find((p) => p.id === snap.myPlayerId)!;
  const myTurn = isMyTurn(props);
  const income = computeEnergyIncome(state, me.id);
  const reinf = computeReinforcements(state, me.id);

  const blocked = (p: ProtocolId): string | null => {
    if (!myTurn) return 'Solo nel tuo turno';
    if (state.turn.pendingConquest) return 'Completa la conquista';
    if (state.turn.protocolsUsed.includes(p)) return 'Già usato in questo turno';
    if (p === 'mobilitazione' && state.phase !== 'reinforce') return 'Solo in Rinforzo';
    if ((p === 'artiglieria' || p === 'rotta_segreta') && state.phase !== 'attack') return 'Solo in Attacco';
    if (me.energy < protocolCost(state, p)) return 'Energia insufficiente';
    return null;
  };

  return (
    <section aria-label="Protocolli" className="flex flex-col gap-2">
      <div className="bg-plate p-3">
        <div className="flex items-baseline justify-between">
          <strong className="font-display text-2xl text-brass">Energia {me.energy}</strong>
          <span className="text-sm text-mist">massimo {ENERGY_CAP}</span>
        </div>
        <div className="mt-1 flex gap-0.5" aria-hidden="true">
          {Array.from({ length: ENERGY_CAP }, (_, i) => <span key={i} className={`h-2.5 flex-1 ${i < me.energy ? 'bg-brass' : 'bg-abyss'}`} />)}
        </div>
        <p className="mb-0 mt-2 text-sm text-mist">Prossime entrate con la situazione attuale: +{income} Energia, {reinf.total} rinforzi.</p>
      </div>
      {(Object.keys(PROTOCOL_INFO) as ProtocolId[]).map((p) => {
        const why = blocked(p);
        return (
          <div key={p} className="bg-plate p-3">
            <div className="flex items-center gap-2">
              <strong className="flex-1">{PROTOCOL_INFO[p].name}</strong>
              <span className="inline-flex items-center gap-0.5 font-bold text-brass"><Icon name="energy" size={14} />{protocolCost(state, p)}</span>
            </div>
            <p className="m-0 mb-2 text-sm text-mist">{PROTOCOL_INFO[p].text}</p>
            <div className="flex items-center gap-2">
              <Button tone="primary" disabled={!!why || store.busy}
                onClick={() => {
                  if (p === 'artiglieria' || p === 'fortificazione') onTargeting(p);
                  else void store.act(() => api.protocol(snap.game.id, p));
                }}>
                {p === 'artiglieria' || p === 'fortificazione' ? 'Scegli bersaglio' : 'Attiva'}
              </Button>
              {why && <span className="text-xs text-mist">{why}</span>}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function ObjectivePanel({ snap, state }: PanelProps) {
  const me = snap.myPlayerId;
  const mine = snap.myObjective ? OBJECTIVE_BY_ID[snap.myObjective] : null;
  const owns = (id: string) => state.territories[id].owner === me;
  const rows: { label: string; have: number; need: number }[] = [];
  if (mine?.regions)
    for (const r of mine.regions)
      rows.push({ label: REGION_BY_ID[r].name, have: TERRITORIES_BY_REGION[r].filter(owns).length, need: TERRITORIES_BY_REGION[r].length });
  if (mine?.specials)
    for (const [sp, need] of Object.entries(mine.specials))
      rows.push({
        label: SPECIAL_INFO[sp as Exclude<Special, null>].name,
        have: Math.min(need!, TERRITORIES.filter((t) => t.special === sp && owns(t.id)).length),
        need: need!,
      });
  if (mine?.expansion)
    rows.push({
      label: 'Territori con almeno 2 truppe',
      have: Object.values(state.territories).filter((t) => t.owner === me && t.troops >= 2).length,
      need: EXPANSION_TARGET[state.players.length],
    });
  const others = state.players.filter((p) => p.id !== me && p.objective);

  return (
    <section aria-label="Obiettivo" className="flex flex-col gap-3">
      {mine && (
        <div className="bg-plate p-3">
          <p className="m-0 text-sm text-mist">Il tuo obiettivo segreto</p>
          <h3 className="m-0 text-2xl font-extrabold text-brass">{mine.name}</h3>
          <p className="m-0 mt-1">{mine.text}</p>
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {rows.map((r) => (
              <li key={r.label}>
                <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tabular-nums">{r.have}/{r.need}</span></div>
                <div className="h-2 bg-abyss">
                  <div className="h-full bg-kelp transition-all duration-500" style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mb-0 mt-3 text-sm text-mist">Completalo a fine turno (dal round 2) per lanciare l’Ultimatum; vinci se regge fino al tuo turno successivo.</p>
        </div>
      )}
      <div className="bg-plate p-3">
        <p className="m-0 text-sm text-mist">Punteggio attuale (quanto Prestigio guadagni al prossimo turno)</p>
        <strong className="font-display text-3xl">{scoreOf(state, me)}</strong>
      </div>
      {others.map((p) => (
        <div key={p.id} className="border-l-4 bg-plate p-3" style={{ borderColor: p.color }}>
          <p className="m-0 text-sm text-mist">Obiettivo rivelato di {p.name}</p>
          <strong>{OBJECTIVE_BY_ID[p.objective!].name}</strong>
          <p className="m-0 text-sm">{OBJECTIVE_BY_ID[p.objective!].text}</p>
        </div>
      ))}
    </section>
  );
}

export function LogPanel({ snap }: { snap: Snapshot }) {
  const color = (id: string | null) => snap.players.find((p) => p.id === id)?.color ?? 'transparent';
  return (
    <section aria-label="Registro">
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {[...snap.log].reverse().map((l) => {
          const text = narrate(l, snap.players);
          return text ? (
            <li key={l.id} className={`anim-rise border-l-4 py-1 pl-2 text-sm ${l.kind === 'round_started' ? 'mt-1 font-bold text-brass' : ''}`}
              style={{ borderColor: color(l.actor) }}>
              {text}
            </li>
          ) : null;
        })}
      </ol>
    </section>
  );
}
