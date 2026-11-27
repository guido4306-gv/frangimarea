import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import type { GameStore } from '../lib/useGame.ts';
import { toEngineState, type Snapshot } from '../lib/snapshot.ts';
import { markTutorialSeen, tutorialSeen } from '../lib/session.ts';
import { isMuted, setMuted } from '../lib/sound.ts';
import { WorldMap, type MapControls } from '../ui/map/WorldMap.tsx';
import { Button } from '../ui/bits.tsx';
import { useBattle, useDefenseDriver } from '../game/battle.tsx';
import { useAnnouncement, useCameraPair, useShownSnapshot } from '../game/pacing.ts';
import { TIMING } from '../game/timing.ts';
import { useGameEffects } from '../game/effects.tsx';
import { EMPTY, highlightsFor, tapTerritory, type Selection } from '../game/highlights.ts';
import { Tutorial } from '../game/Help.tsx';
import { ActionPill } from '../game/hud/ActionPill.tsx';
import { BattleCard, plannedAttack } from '../game/hud/BattleCard.tsx';
import { CardsBox, ZoomButtons, type CardsView } from '../game/hud/CardsBox.tsx';
import { EventFeed } from '../game/hud/EventFeed.tsx';
import { TopLeft } from '../game/hud/TopLeft.tsx';
import { TurnPill } from '../game/hud/TurnPill.tsx';
import { EndScreen } from './EndScreen.tsx';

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
  // reclama subito chi è di turno; gli altri aspettano un po' di più in base al posto
  const expired = remaining !== null && !me.eliminated && remaining < -(current?.id === me.id ? 0.5 : 2 + me.seat * 2);
  useEffect(() => {
    if (!expired) return;
    const claim = () => void api.claimTimeout(game.id).catch(() => {}).finally(() => void store.refresh());
    claim();
    const id = window.setInterval(claim, 6000);
    return () => window.clearInterval(id);
  }, [expired, game.id, game.turn_deadline]);
  return remaining === null ? null : Math.max(0, Math.ceil(remaining));
}

/** Quando tocca a un bot, un umano chiede al server la prossima azione: una alla volta, con pausa */
function useBotDriver(snap: Snapshot, store: GameStore, waiting: boolean) {
  const { game, players, myPlayerId, hostPlayerId } = snap;
  const current = players.find((p) => p.seat === game.current_seat);
  const botTurn = game.status === 'active' && !!current?.is_bot && !snap.pending && !waiting;
  const me = players.find((p) => p.id === myPlayerId)!;
  const delay = myPlayerId === hostPlayerId ? TIMING.botStep : 5000 + me.seat * 1500;
  useEffect(() => {
    if (!botTurn) return;
    const id = window.setTimeout(() => void api.botPlay(game.id).catch(() => {}).finally(() => void store.refresh()), delay);
    return () => window.clearTimeout(id);
  }, [botTurn, game.version, delay]);
}

export function Game({ store, snap, onHome, onNewGame, onRules }:
  { store: GameStore; snap: Snapshot; onHome: () => void; onNewGame: () => void; onRules: () => void }) {
  // `snap` è il dato dal server; `shown` è ciò che si vede, fermo mentre si svolge una battaglia
  const view = useBattle(snap);
  const shown = useShownSnapshot(snap, view.frozen);
  const state = useMemo(() => toEngineState(snap), [snap]);
  const shownState = useMemo(() => toEngineState(shown), [shown]);
  const announcement = useAnnouncement(shown, view.busy);
  const me = snap.myPlayerId;
  const current = state.players.find((p) => p.seat === state.currentSeat)!;
  const myTurn = state.status === 'active' && current.id === me;
  // i comandi si attivano solo a scena conclusa e a banner sparito
  const paused = view.busy || !!announcement;
  const [sel, setSel] = useState<Selection>(EMPTY);
  const [cards, setCards] = useState<CardsView>(null);
  const [muted, setMutedState] = useState(isMuted);
  const [tutorial, setTutorial] = useState(() => !tutorialSeen());
  const [endOpen, setEndOpen] = useState(true);
  const mapControls = useRef<MapControls | null>(null);
  useGameEffects(shown);
  const secondsLeft = useTurnTimer(snap, store);
  useBotDriver(snap, store, paused);
  useDefenseDriver(snap, store, view);

  const { scene, stage } = view;
  const applied = stage === 'apply' || stage === 'done';
  const strike = scene ? {
    key: scene.no,
    from: scene.from,
    to: scene.to,
    applied,
    conquered: applied && !!scene.result?.conquered,
    attackerLosses: scene.result?.attackerLosses ?? 0,
    defenderLosses: scene.result?.defenderLosses ?? 0,
  } : null;
  const pair = useCameraPair(
    scene,
    view.busy,
    `${shown.game.round}:${shown.game.current_seat}`,
    shown.game.status === 'active' && shown.game.phase === 'attack',
    (p) => myTurn && !state.turn.pendingConquest && (sel.selected !== p.from || sel.target !== p.to),
  );
  // un menu aperto si chiude quando inizia una battaglia
  useEffect(() => {
    if (scene) setCards(null);
  }, [scene?.no]);

  useEffect(() => setSel(EMPTY), [state.currentSeat, state.phase, state.round]);
  useEffect(() => {
    if (state.status === 'finished') setEndOpen(true);
  }, [state.status]);
  // dopo una conquista il bersaglio diventa mio: si riparte dal territorio selezionato
  useEffect(() => {
    if (myTurn && sel.target && state.territories[sel.target].owner === me && state.phase === 'attack' && !state.turn.pendingConquest)
      setSel({ selected: sel.selected, target: null });
  }, [state]);

  const highlights = highlightsFor(shownState, me, myTurn && !paused, sel);
  const canAttack = myTurn && !paused && !snap.pending && state.phase === 'attack' && !state.turn.pendingConquest;
  const planned = view.busy ? null : plannedAttack({ canAttack, state, snap, sel });
  const battleOpen = !!scene || !!planned;
  const hud = { snap: shown, state: shownState, store };

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden">
      <WorldMap state={shownState} highlights={highlights} strike={strike} pair={pair} planned={planned} controls={mapControls}
        onTap={(id) => {
          setCards(null);
          if (myTurn && paused) return;
          setSel(tapTerritory(state, me, myTurn, sel, id));
        }} />

      {/* HUD: lascia passare tocchi e trascinamenti ovunque non ci sia un controllo */}
      <div className="pointer-events-none absolute inset-0 z-10" data-testid="hud">
        <div className="absolute left-2 top-2 z-20 lg:left-3 lg:top-3">
          <TopLeft snap={shown} state={shownState} muted={muted}
            onMute={() => { setMuted(!muted); setMutedState(!muted); }} onRules={onRules} onHome={onHome} />
        </div>
        <div className="absolute inset-x-2 top-16 flex justify-center lg:left-[21.5rem] lg:right-3 lg:top-3 xl:right-[21.5rem]">
          <TurnPill snap={shown} state={shownState} secondsLeft={secondsLeft} connection={store.connection} battling={!!snap.pending} />
        </div>

        {announcement && (
          <div className="absolute inset-x-0 top-[26%] flex justify-center px-3" data-testid="phase-banner" role="status">
            <strong key={announcement.key} className={`anim-rise glass font-display px-5 py-2 text-center text-2xl font-bold sm:text-3xl ${announcement.mine ? '!border-brass text-brass' : ''}`}>
              {announcement.title}
            </strong>
          </div>
        )}

        {/* in basso: una pila sugli schermi stretti, tre angoli separati su quelli larghi */}
        <div className="safe-bottom absolute inset-x-2 bottom-2 flex flex-col gap-2 lg:contents">
          <div className={`flex items-end justify-between gap-2 lg:contents ${battleOpen ? 'max-lg:hidden' : ''}`}>
            <div className="min-w-0 flex-1 lg:absolute lg:bottom-3 lg:left-3 lg:w-72">
              <EventFeed snap={shown} />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2 lg:absolute lg:bottom-3 lg:right-3">
              <ZoomButtons controls={mapControls} />
              <div className="pointer-events-auto">
                <CardsBox {...hud} view={cards} onView={setCards}
                  canPlay={myTurn && !paused && state.phase === 'reinforce' && !state.turn.pendingConquest} />
              </div>
            </div>
          </div>
          <div className="flex justify-center empty:hidden lg:absolute lg:right-3 lg:top-1/2 lg:-translate-y-1/2">
            <BattleCard view={view} snap={snap} state={shownState} store={store} sel={sel} setSel={setSel} canAttack={canAttack} />
          </div>
          <div className="flex flex-col items-center gap-2 lg:absolute lg:inset-x-[19.5rem] lg:bottom-3">
            {state.status === 'finished' && !endOpen && (
              <div className="pointer-events-auto"><Button tone="primary" onClick={() => setEndOpen(true)}>Mostra il risultato</Button></div>
            )}
            {/* a battaglia in corso restano solo la scheda e il registro */}
            {!view.busy && !snap.pending && (
              <div inert={!!announcement} className={`flex max-w-full justify-center transition ${announcement ? 'brightness-50' : ''}`}>
                <ActionPill snap={snap} state={state} store={store} sel={sel} setSel={setSel} />
              </div>
            )}
          </div>
        </div>
      </div>

      {store.connection === 'offline' && (
        <div className="absolute inset-x-0 top-0 z-30 flex items-center gap-3 bg-alarm px-3 py-1 text-sm font-semibold text-white" role="alert">
          <span className="flex-1">Connessione persa. Riprovo automaticamente.</span>
          <button type="button" className="min-h-9 px-2 underline" onClick={() => void store.refresh()}>Riprova ora</button>
        </div>
      )}
      {tutorial && state.status === 'active' && <Tutorial onClose={() => { markTutorialSeen(); setTutorial(false); }} />}
      {state.status === 'finished' && endOpen && !view.busy && <EndScreen snap={snap} state={state} onClose={() => setEndOpen(false)} onNewGame={onNewGame} />}
    </div>
  );
}
