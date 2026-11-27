import { useEffect, useMemo, useState } from 'react';
import { OBJECTIVE_BY_ID } from '../engine/index.ts';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import { toEngineState, type Snapshot } from '../lib/snapshot.ts';
import { markTutorialSeen, tutorialSeen } from '../lib/session.ts';
import { isMuted, setMuted } from '../lib/sound.ts';
import { SeaMap } from '../ui/map/SeaMap.tsx';
import { Button, IconButton } from '../ui/bits.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import { Dock } from '../game/Dock.tsx';
import { TopBar } from '../game/TopBar.tsx';
import { LogPanel, ObjectivePanel, PlayersPanel, ProtocolsPanel } from '../game/Panels.tsx';
import { BattleOverlay, EventAnnouncement } from '../game/Overlays.tsx';
import { useGameEffects } from '../game/effects.tsx';
import { EMPTY, highlightsFor, tapTerritory, type Selection } from '../game/highlights.ts';
import { Tutorial } from '../game/Help.tsx';
import { EndScreen } from './EndScreen.tsx';

type Tab = 'players' | 'protocols' | 'objective' | 'log';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'players', label: 'Casate', icon: 'players' },
  { id: 'protocols', label: 'Protocolli', icon: 'energy' },
  { id: 'objective', label: 'Obiettivo', icon: 'target' },
  { id: 'log', label: 'Registro', icon: 'scroll' },
];

function useDesktop() {
  const query = '(min-width: 1024px)';
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return match;
}

/** Secondi rimanenti; quando il tempo è scaduto reclama il turno (il server verifica l'orario) */
function useTurnTimer(snap: Snapshot, store: GameStore) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const { game, players, myPlayerId } = snap;
  const deadline = game.status === 'active' && game.turn_deadline ? Date.parse(game.turn_deadline) : null;
  const remaining = deadline === null ? null : (deadline - (now + store.clockOffset)) / 1000;
  const me = players.find((p) => p.id === myPlayerId)!;
  // ogni dispositivo aspetta un po' di più in base al posto, per non chiamare tutti insieme
  const expired = remaining !== null && !me.eliminated && remaining < -(1 + me.seat * 2);

  useEffect(() => {
    if (!expired) return;
    const claim = () => void api.claimTimeout(game.id).catch(() => {}).finally(() => void store.refresh());
    claim();
    const id = window.setInterval(claim, 6000);
    return () => window.clearInterval(id);
  }, [expired, game.id, game.turn_deadline]);

  return remaining === null ? null : Math.max(0, Math.ceil(remaining));
}

export function Game({ store, snap, onHome, onNewGame, onRules }:
  { store: GameStore; snap: Snapshot; onHome: () => void; onNewGame: () => void; onRules: () => void }) {
  const state = useMemo(() => toEngineState(snap), [snap]);
  const me = snap.myPlayerId;
  const current = state.players.find((p) => p.seat === state.currentSeat)!;
  const myTurn = state.status === 'active' && current.id === me;
  const desktop = useDesktop();
  const [sel, setSel] = useState<Selection>(EMPTY);
  const [tab, setTab] = useState<Tab | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  const [tutorial, setTutorial] = useState(() => !tutorialSeen());
  const [endOpen, setEndOpen] = useState(true);
  const { battle, strike, announcement } = useGameEffects(snap);
  const secondsLeft = useTurnTimer(snap, store);

  useEffect(() => setSel(EMPTY), [state.currentSeat, state.phase, state.round]);
  useEffect(() => {
    if (state.status === 'finished') setEndOpen(true);
  }, [state.status]);

  // se la situazione cambia e il territorio di partenza non è più mio, si azzera
  useEffect(() => {
    if (myTurn && sel.target && state.territories[sel.target].owner === me && state.phase === 'attack') {
      if (!state.turn.pendingConquest) setSel({ ...EMPTY, selected: sel.selected });
    }
  }, [state]);

  const highlights = highlightsFor(state, me, myTurn, sel);
  const panelProps = { snap, state, store };
  const incoming = state.pacts.filter((p) => state.status === 'active' && p.status === 'proposed' && p.proposedBy !== me && (p.a === me || p.b === me));
  const ultimatums = state.players.filter((p) => p.ultimatum && !p.eliminated);
  const activeTab: Tab = tab ?? 'protocols';

  const panel = (t: Tab) =>
    t === 'players' ? <PlayersPanel {...panelProps} />
      : t === 'protocols' ? (
        <ProtocolsPanel {...panelProps} onTargeting={(mode) => { setSel({ selected: null, target: null, mode }); setTab(null); }} />
      )
      : t === 'objective' ? <ObjectivePanel {...panelProps} />
      : <LogPanel snap={snap} />;

  const tabBar = (ids: typeof TABS) => (
    <nav className="grid shrink-0 bg-abyss" style={{ gridTemplateColumns: `repeat(${ids.length}, 1fr)` }} aria-label="Pannelli">
      {ids.map((t) => {
        const on = desktop ? activeTab === t.id : tab === t.id;
        return (
          <button key={t.id} type="button" aria-pressed={on} onClick={() => setTab(!desktop && tab === t.id ? null : t.id)}
            className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 border-t-4 text-xs font-bold ${on ? 'border-brass bg-deep text-foam' : 'border-transparent text-mist'}`}>
            <Icon name={t.icon} size={18} />
            {t.label}
            {t.id === 'players' && incoming.length > 0 && <span className="absolute right-3 top-1 h-2.5 w-2.5 rounded-full bg-coral" />}
          </button>
        );
      })}
    </nav>
  );

  const dock = (
    <Dock {...panelProps} sel={sel} setSel={setSel} onOpenProtocols={() => setTab('protocols')} />
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar snap={snap} secondsLeft={secondsLeft} connection={store.connection} muted={muted}
        onMute={() => { setMuted(!muted); setMutedState(!muted); }} onRules={onRules} onHome={onHome} />

      {store.connection === 'offline' && (
        <div className="flex items-center gap-3 bg-coral px-3 py-1 text-sm font-bold text-abyss" role="alert">
          <span className="flex-1">Connessione persa. Riprovo automaticamente.</span>
          <button type="button" className="min-h-9 px-2 underline" onClick={() => void store.refresh()}>Riprova ora</button>
        </div>
      )}
      {state.status === 'active' && ultimatums.map((p) => (
        <div key={p.id} className="border-l-8 bg-plate px-3 py-1 text-sm" style={{ borderColor: p.color }} role="alert">
          <strong className="text-coral">Ultimatum di {p.name}:</strong> {OBJECTIVE_BY_ID[p.objective!].text}{' '}
          {p.id === me ? 'Difendilo fino al tuo prossimo turno.' : 'Spezzalo prima del suo prossimo turno.'}
        </div>
      ))}
      {incoming.map((p) => {
        const from = state.players.find((x) => x.id === p.proposedBy)!;
        return (
          <div key={p.id} className="anim-rise flex flex-wrap items-center gap-2 border-l-8 bg-plate px-3 py-1.5" style={{ borderColor: from.color }}>
            <span className="min-w-40 flex-1 text-sm"><strong>{from.name}</strong> propone un Patto di Non Aggressione.</span>
            <Button tone="good" disabled={store.busy} onClick={() => void store.act(() => api.respondPact(snap.game.id, p.id, true))}>Accetta</Button>
            <Button disabled={store.busy} onClick={() => void store.act(() => api.respondPact(snap.game.id, p.id, false))}>Rifiuta</Button>
          </div>
        );
      })}

      <div className="flex min-h-0 flex-1">
        {desktop && (
          <aside className="scroll-thin w-72 shrink-0 overflow-y-auto border-r border-line bg-deep p-2">
            <PlayersPanel {...panelProps} />
          </aside>
        )}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <SeaMap state={state} me={me} highlights={highlights} strike={strike}
              onTap={(id) => { setSel(tapTerritory(state, me, myTurn, sel, id)); if (!desktop) setTab(null); }} />
            {battle && <BattleOverlay battle={battle} players={snap.players} />}
            {announcement && <EventAnnouncement a={announcement} />}
            {state.status === 'finished' && !endOpen && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
                <Button tone="primary" onClick={() => setEndOpen(true)}>Mostra la classifica</Button>
              </div>
            )}
          </div>
          {desktop ? (
            dock
          ) : (
            <div className="safe-bottom flex shrink-0 flex-col bg-abyss">
              {tab ? (
                <section className="anim-rise flex max-h-[46dvh] flex-col border-t-2 border-brass bg-deep">
                  <div className="flex items-center border-b border-line pl-3">
                    <h2 className="m-0 flex-1 text-xl font-extrabold">{TABS.find((t) => t.id === tab)!.label}</h2>
                    <IconButton name="close" label="Chiudi pannello" onClick={() => setTab(null)} />
                  </div>
                  <div className="scroll-thin h-[36dvh] overflow-y-auto p-2">{panel(tab)}</div>
                </section>
              ) : (
                dock
              )}
              {tabBar(TABS)}
            </div>
          )}
        </main>
        {desktop && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-line bg-deep">
            {tabBar(TABS.slice(1))}
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">{panel(activeTab === 'players' ? 'protocols' : activeTab)}</div>
          </aside>
        )}
      </div>

      {tutorial && state.status === 'active' && <Tutorial onClose={() => { markTutorialSeen(); setTutorial(false); }} />}
      {state.status === 'finished' && endOpen && (
        <EndScreen snap={snap} state={state} onClose={() => setEndOpen(false)} onNewGame={onNewGame} />
      )}
    </div>
  );
}
