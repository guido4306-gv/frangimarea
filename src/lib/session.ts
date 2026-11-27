import { supabase } from './supabase.ts';
import type { Profile } from './api.ts';

const KEY = 'frangimarea-session';
const PROFILE_KEY = 'frangimarea-profile';
const TUTORIAL_KEY = 'frangimarea-tutorial-seen';

export interface StoredSession {
  gameId: string;
  code: string;
  /** false quando si è tornati alla home di proposito: si propone "Riprendi" invece di rientrare */
  autoResume: boolean;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage non disponibile (es. navigazione privata): si rientra tramite codice */
  }
}

export const loadSession = () => read<StoredSession>(KEY);
export const saveSession = (s: StoredSession) => write(KEY, s);
export const clearSession = () => write(KEY, null);
export const loadProfile = () => read<Profile>(PROFILE_KEY);
export const saveProfile = (p: Profile) => write(PROFILE_KEY, p);
export const tutorialSeen = () => read<boolean>(TUTORIAL_KEY) === true;
export const markTutorialSeen = () => write(TUTORIAL_KEY, true);

let pendingIdentity: Promise<string> | null = null;

/** Identità anonima (nessuna registrazione). La sessione persiste in localStorage. */
export function ensureIdentity(): Promise<string> {
  pendingIdentity ??= (async () => {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (data.session) return data.session.user.id;
    // Errore nel rinnovo (es. rete assente): NON creare una nuova identità, si perderebbe il posto in partita
    if (sessionError) throw sessionError;
    const { data: signed, error } = await supabase.auth.signInAnonymously();
    if (error || !signed.user) throw error ?? new Error('anonymous sign-in failed');
    return signed.user.id;
  })().catch((e) => {
    pendingIdentity = null;
    throw e;
  });
  return pendingIdentity;
}

export function roomFromUrl(): string | null {
  const code = new URLSearchParams(window.location.search).get('room');
  return code ? code.trim().toUpperCase().slice(0, 6) : null;
}

export function setRoomInUrl(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}

export function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}?room=${code}`;
}
