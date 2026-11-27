import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import { toEngineState, type Snapshot } from '../lib/snapshot.ts';
import { markTutorialSeen, tutorialSeen } from '../lib/session.ts';
import { isMuted, setMuted } from '../lib/sound.ts';
import { WorldMap } from '../ui/map/WorldMap.tsx';
import { Button, IconButton } from '../ui/bits.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import { Dock } from '../game/Dock.tsx';
import { TopBar } from '../game/TopBar.tsx';
import { CardsPanel, LogPanel, ObjectivePanel, PlayersPanel, PlayersStrip } from '../game/Panels.tsx';
import { BattleBar, beforeResult, useBattle, useDefenseDriver, type BattleView } from '../game/battle.tsx';
import { useGameEffects } from '../game/effects.tsx';
import { EMPTY, highlightsFor, tapTerritory, type Selection } from '../game/highlights.ts';
import { Tutorial } from '../game/Help.tsx';
import { EndScreen } from './EndScreen.tsx';

type Tab = 'players' | 'cards' | 'objective' | 'log';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'players', label: 'Giocatori', icon: 'players' },
  { id: 'cards', label: 'Carte', icon: 'cards' },
  { id: 'objective', label: 'Obiettivo', icon: 'target' },
  { id: 'log', label: 'Registro', icon: 'scroll' },
];

function useDesktop() {
  const q = '(min-width: 1024px)';
  const [match, setMatch] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return match;
}

/** Secondi rimasti; a tempo scaduto reclama il turno (il server verifica l'orario) */
function useTurnTimer(snap: Snapshot, store: GameStore) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const { game, players, myPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat);
  // il tempo del turno è fermo mentre si aspetta la difesa
  const deadline = game.status === 'active' && !snap.pending && game.turn_deadline && !current?.is_bot ? Date.parse(game.turn_deadline) : null;
  const remaining = deadline === null ? null : (deadline - (now + store.clockOffset)) / 1000;
  const me = players.find((p) => p.id === myPlayerId)!;
  // ogni dispositivo attende un po' di più in base al posto, per non reclamare tutti insieme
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

/** Quando tocca a un bot, un giocatore umano chiede al server di farlo giocare (l'host per primo) */
function useBotDriver(snap: Snapshot, store: GameStore, view: BattleView) {
  const { game, players, myPlayerId, hostPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat);
  // il bot aspetta la difesa e la fine dell'animazione prima di muovere ancora
  const botTurn = game.status === 'active' && !!current?.is_bot && !view.pending && !view.revealing;
  const me = players.find((p) => p.id === myPlayerId)!;
  const delay = myPlayerId === hostPlayerId ? 1100 : 4000 + me.seat * 1500;
  useEffect(() => {
    if (!botTurn) return;
    const id = window.setTimeout(() => void api.botPlay(game.id).catch(() => {}).finally(() => void store.refresh()), delay);
    return () => window.clearTimeout(id);
  }, [botTurn, game.version, delay]);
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
  const [sideTab, setSideTab] = useState<Exclude<Tab, 'players'>>('cards');
  const [muted, setMutedState] = useState(isMuted);
  const [tutorial, setTutorial] = useState(() => !tutorialSeen());
  const [endOpen, setEndOpen] = useState(true);
  useGameEffects(snap);
  const view = useBattle(snap);
  const secondsLeft = useTurnTimer(snap, store);
  useBotDriver(snap, store, view);
  useDefenseDriver(snap, store);
  // finché i dadi rotolano mappa, giocatori e registro mostrano la situazione di prima
  const hidden = view.revealing ? view.resolved : null;
  const shownState = hidden ? beforeResult(state, hidden) : state;
  const shownSnap = hidden ? { ...snap, log: snap.log.filter((l) => l.id < hidden.key) } : snap;
  const arrow = view.pending ?? view.resolved;
  const outcome = !view.pending && !view.revealing ? view.resolved : null;
  const strike = arrow ? {
    key: view.pending ? -view.pending.battle : view.resolved!.key,
    from: arrow.from,
    to: arrow.to,
    done: !!outcome,
    conquered: !!outcome?.conquered,
    attackerLosses: outcome?.attackerLosses ?? 0,
    defenderLosses: outcome?.defenderLosses ?? 0,
  } : null;
  // finché i dadi sono in gioco la barra di combattimento prende il posto dei comandi
  const fighting = !!view.pending || view.revealing;
  // su telefono un pannello aperto si chiude quando inizia una battaglia
  useEffect(() => {
    if (view.pending) setTab(null);
  }, [view.pending?.battle]);

  useEffect(() => setSel(EMPTY), [state.currentSeat, state.phase, state.round]);
  useEffect(() => {
    if (state.status === 'finished') setEndOpen(true);
  }, [state.status]);
  // dopo una conquista il bersaglio diventa mio: si riparte dal territorio selezionato
  useEffect(() => {
    if (myTurn && sel.target && state.territories[sel.target].owner === me && state.phase === 'attack' && !state.turn.pendingConquest)
      setSel({ selected: sel.selected, target: null });
  }, [state]);

  const highlights = highlightsFor(state, me, myTurn, sel);
  const panelProps = { snap, state: shownState, store };
  const panel = (t: Tab) =>
    t === 'players' ? <PlayersPanel {...panelProps} /> : t === 'cards' ? <CardsPanel {...panelProps} /> : t === 'objective' ? <ObjectivePanel {...panelProps} /> : <LogPanel snap={shownSnap} />;
  const openCards = () => (desktop ? setSideTab('cards') : setTab('cards'));

  const tabButton = (t: (typeof TABS)[number], on: boolean, onClick: () => void) => (
    <button key={t.id} type="button" aria-pressed={on} onClick={onClick}
      className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 border-t-4 text-xs font-bold transition active:scale-95 ${on ? 'border-brass bg-brass/10 text-brass' : 'border-transparent text-muted hover:text-ink'}`}>
      <Icon name={t.icon} size={18} />
      {t.label}
      {t.id === 'cards' && snap.myCards.length > 0 && (
        <span className="absolute right-[22%] top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brass px-1 text-[10px] text-[#231600]">{snap.myCards.length}</span>
      )}
    </button>
  );

  const bottom = (
    <>
      <BattleBar view={view} snap={snap} state={shownState} store={store} />
      {!fighting && <Dock {...panelProps} state={state} sel={sel} setSel={setSel} onOpenCards={openCards} />}
    </>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar snap={snap} secondsLeft={secondsLeft} connection={store.connection} muted={muted}
        onMute={() => { setMuted(!muted); setMutedState(!muted); }} onRules={onRules} onHome={onHome} />
      {store.connection === 'offline' && (
        <div className="flex items-center gap-3 bg-alarm px-3 py-1 text-sm font-semibold text-white" role="alert">
          <span className="flex-1">Connessione persa. Riprovo automaticamente.</span>
          <button type="button" className="min-h-9 px-2 underline" onClick={() => void store.refresh()}>Riprova ora</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {desktop && (
          <aside className="scroll-thin w-72 shrink-0 overflow-y-auto border-r border-line bg-paper p-2.5">
            <PlayersPanel {...panelProps} />
          </aside>
        )}
        <main className="flex min-w-0 flex-1 flex-col">
          {!desktop && <PlayersStrip {...panelProps} onOpen={() => setTab(tab === 'players' ? null : 'players')} />}
          <div className="relative min-h-0 flex-1">
            <WorldMap state={shownState} highlights={highlights} strike={strike}
              onTap={(id) => { setSel(tapTerritory(state, me, myTurn, sel, id)); if (!desktop) setTab(null); }} />
            {state.status === 'finished' && !endOpen && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2"><Button tone="primary" onClick={() => setEndOpen(true)}>Mostra il risultato</Button></div>
            )}
          </div>
          {desktop ? bottom : (
            <div className="safe-bottom flex shrink-0 flex-col bg-card">
              {tab && !fighting ? (
                <section className="anim-rise flex max-h-[50dvh] flex-col border-t-2 border-brass bg-paper">
                  <div className="flex items-center border-b border-line pl-3">
                    <h2 className="m-0 flex-1 text-xl font-bold">{TABS.find((t) => t.id === tab)!.label}</h2>
                    <IconButton name="close" label="Chiudi pannello" onClick={() => setTab(null)} />
                  </div>
                  <div className="scroll-thin h-[40dvh] overflow-y-auto p-3">{panel(tab)}</div>
                </section>
              ) : bottom}
              <nav className="grid grid-cols-4 border-t border-line" aria-label="Pannelli">
                {TABS.map((t) => tabButton(t, tab === t.id, () => setTab(tab === t.id ? null : t.id)))}
              </nav>
            </div>
          )}
        </main>
        {desktop && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-line bg-paper">
            <nav className="satin grid grid-cols-3 border-b border-line" aria-label="Pannelli">
              {TABS.slice(1).map((t) => tabButton(t, sideTab === t.id, () => setSideTab(t.id as Exclude<Tab, 'players'>)))}
            </nav>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">{panel(sideTab)}</div>
          </aside>
        )}
      </div>

      {tutorial && state.status === 'active' && <Tutorial onClose={() => { markTutorialSeen(); setTutorial(false); }} />}
      {state.status === 'finished' && endOpen && !view.revealing && <EndScreen snap={snap} state={state} onClose={() => setEndOpen(false)} onNewGame={onNewGame} />}
    </div>
  );
}
