import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// La sessione anonima viene persistita in localStorage dal client Supabase:
// ricaricando la pagina l'utente mantiene lo stesso auth.uid() e quindi la sua partita.
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'frangimarea-auth' },
  realtime: { params: { eventsPerSecond: 20 } },
});

export const isConfigured = Boolean(url && key);
