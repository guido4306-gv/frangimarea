import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api.ts';
import { errorText } from './lib/errors.ts';
import { isConfigured } from './lib/supabase.ts';
import { useGame } from './lib/useGame.ts';
import { unlockAudio } from './lib/sound.ts';
import {
  clearSession, ensureIdentity, loadSession, markTutorialSeen, roomFromUrl, saveSession, setRoomInUrl,
} from './lib/session.ts';
import { Button, Spinner } from './ui/bits.tsx';
import { Toasts, toast } from './ui/toast.tsx';
import { Home } from './screens/Home.tsx';
import { Lobby } from './screens/Lobby.tsx';
import { Game } from './screens/Game.tsx';
import { Rules, Tutorial } from './game/Help.tsx';

type View =
  | { name: 'boot' }
  | { name: 'error'; message: string }
  | { name: 'home'; code: string | null }
  | { name: 'room'; gameId: string; code: string };

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid-bg grid h-full place-items-center p-6 text-center">{children}</div>;
}

export default function App() {
  const [view, setView] = useState<View>({ name: 'boot' });
  const [rules, setRules] = useState(false);
  const [tutorial, setTutorial] = useState(false);

  const enter = useCallback((gameId: string, code: string) => {
    saveSession({ gameId, code, autoResume: true });
    setRoomInUrl(code);
    setView({ name: 'room', gameId, code });
  }, []);

  const boot = useCallback(async () => {
    setView({ name: 'boot' });
    try {
      await ensureIdentity();
      const urlCode = roomFromUrl();
      const stored = loadSession();
      const code = urlCode ?? (stored?.autoResume ? stored.code : null);
      if (!code) return setView({ name: 'home', code: null });
      const peek = await api.peek(code);
      if (peek.member && peek.gameId) return enter(peek.gameId, peek.code!);
      if (!urlCode) clearSession();
      setView({ name: 'home', code: urlCode });
    } catch (e) {
      setView({ name: 'error', message: errorText(e) });
    }
  }, [enter]);

  useEffect(() => {
    if (isConfigured) void boot();
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [boot]);

  // quando torna la rete, la schermata d'errore si risolve da sola
  useEffect(() => {
    if (view.name !== 'error') return;
    const reload = () => window.location.reload();
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [view.name]);

  /** Torna alla home senza abbandonare la partita */
  const goHome = () => {
    const s = loadSession();
    if (s) saveSession({ ...s, autoResume: false });
    setRoomInUrl(null);
    setView({ name: 'home', code: null });
  };
  /** Chiude definitivamente il legame con la stanza corrente */
  const forget = () => {
    clearSession();
    setRoomInUrl(null);
    setView({ name: 'home', code: null });
  };

  const resume = view.name === 'home' ? loadSession() : null;

  let screen: React.ReactNode;
  if (!isConfigured) {
    screen = (
      <Centered>
        <div className="max-w-md satin rounded-2xl border border-line p-6">
          <h1 className="mt-0 text-3xl">Manca il collegamento a Supabase</h1>
          <p className="text-muted">
            Imposta VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (vedi .env.example), poi riavvia. In alternativa prova in
            locale con <code>npm run dev:local</code>.
          </p>
        </div>
      </Centered>
    );
  } else if (view.name === 'boot') {
    screen = <Centered><Spinner label="Preparo il tavolo…" /></Centered>;
  } else if (view.name === 'error') {
    screen = (
      <Centered>
        <div className="max-w-md satin rounded-2xl border border-line p-6">
          <h1 className="mt-0 text-3xl">Impossibile collegarsi</h1>
          <p className="text-muted" role="alert">{view.message}</p>
          {/* ricarica: auth-js tiene in cache per 60 s un rinnovo fallito, un client nuovo ritenta subito */}
          <Button tone="primary" onClick={() => window.location.reload()}>Riprova</Button>
        </div>
      </Centered>
    );
  } else if (view.name === 'home') {
    screen = (
      <Home initialCode={view.code} onEnter={enter} onRules={() => setRules(true)}
        resume={resume ? { code: resume.code } : null}
        onResume={() => resume && enter(resume.gameId, resume.code)} />
    );
  } else {
    screen = <Room key={view.gameId} gameId={view.gameId} onHome={goHome} onForget={forget} onRules={() => setRules(true)} />;
  }

  return (
    <>
      {screen}
      {rules && <Rules onClose={() => setRules(false)} onTutorial={() => { setRules(false); setTutorial(true); }} />}
      {tutorial && <Tutorial onClose={() => { markTutorialSeen(); setTutorial(false); }} />}
      <Toasts />
    </>
  );
}

function Room({ gameId, onHome, onForget, onRules }:
  { gameId: string; onHome: () => void; onForget: () => void; onRules: () => void }) {
  const store = useGame(gameId);
  const snap = store.snapshot;

  useEffect(() => {
    if (store.removed) {
      toast('Non fai più parte di quella stanza.', 'danger');
      onForget();
    }
  }, [store.removed]);

  if (!snap) {
    return (
      <Centered>
        <div className="flex flex-col items-center gap-4">
          <Spinner label="Raggiungo la partita…" />
          {store.loadError && (
            <>
              <p className="m-0 text-alarm" role="alert">{store.loadError}</p>
              <div className="flex gap-2">
                <Button onClick={() => void store.refresh()}>Riprova</Button>
                <Button tone="ghost" onClick={onHome}>Torna alla home</Button>
              </div>
            </>
          )}
        </div>
      </Centered>
    );
  }
  if (snap.game.status === 'lobby')
    return <Lobby store={store} snap={snap} onExit={onForget} onHome={onHome} onRules={onRules} />;
  return <Game store={store} snap={snap} onHome={onHome} onNewGame={onForget} onRules={onRules} />;
}
