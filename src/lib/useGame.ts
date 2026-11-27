import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { supabase } from './supabase.ts';
import type { Snapshot } from './snapshot.ts';
import { errorCode, errorText } from './errors.ts';
import { toast } from '../ui/toast.tsx';
import { sfx } from './sound.ts';

export type Connection = 'live' | 'polling' | 'offline';

export interface GameStore {
  snapshot: Snapshot | null;
  /** true quando il server conferma che non siamo (più) nella partita */
  removed: boolean;
  loadError: string | null;
  connection: Connection;
  busy: boolean;
  /** Differenza (ms) tra orologio del server e del dispositivo */
  clockOffset: number;
  refresh: () => Promise<void>;
  /** Esegue una RPC bloccando i doppi click; restituisce true se riuscita */
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
}

/**
 * Sincronizzazione: ogni mutazione lato server incrementa games.version; ci iscriviamo a quella riga
 * via Realtime e ricarichiamo la fotografia atomica. Un polling di sicurezza copre reti che bloccano
 * i WebSocket, eventi persi e riconnessioni.
 */
export function useGame(gameId: string): GameStore {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [removed, setRemoved] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [failing, setFailing] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const offsetRef = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const alive = useRef(true);

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const run = async () => {
      do {
        again.current = false;
        try {
          const sent = Date.now();
          const snap = await api.snapshot(gameId);
          if (!alive.current) return;
          setFailing(false);
          setLoadError(null);
          if (!snap) {
            setRemoved(true);
            return;
          }
          offsetRef.current = Date.parse(snap.now) - (sent + Date.now()) / 2;
          setSnapshot((prev) => (prev && prev.game.version > snap.game.version ? prev : snap));
        } catch (e) {
          if (!alive.current) return;
          setFailing(true);
          setLoadError(errorText(e));
        }
      } while (again.current);
    };
    inFlight.current = run().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [gameId]);

  useEffect(() => {
    alive.current = true;
    setSnapshot(null);
    setRemoved(false);
    void refresh();
    const channel = supabase
      .channel(`game:${gameId}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `id=eq.${gameId}` }, () => {
        void refresh();
      })
      .subscribe((status) => {
        const ok = status === 'SUBSCRIBED';
        setLive(ok);
        if (ok) void refresh(); // recupera ciò che può essere successo mentre eravamo scollegati
      });

    const onOnline = () => {
      setOnline(true);
      void refresh();
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      void supabase.removeChannel(channel);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [gameId, refresh]);

  const fighting = !!snapshot?.pending;
  useEffect(() => {
    // con una difesa in corso si controlla più spesso: il difensore ha solo 20 secondi
    const every = fighting ? 1_200 : live ? 10_000 : 2_500;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, every);
    return () => window.clearInterval(id);
  }, [live, fighting, refresh]);

  const act = useCallback(
    async (fn: () => Promise<unknown>) => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      try {
        await fn();
        await refresh();
        return true;
      } catch (e) {
        sfx.error();
        toast(errorText(e), 'danger');
        if (errorCode(e) !== 'NOT_READY') void refresh();
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [refresh],
  );

  const connection: Connection = !online || failing ? 'offline' : live ? 'live' : 'polling';
  return { snapshot, removed, loadError, connection, busy, clockOffset: offsetRef.current, refresh, act };
}
