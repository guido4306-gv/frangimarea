import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// La sessione anonima resta in localStorage: ricaricando la pagina si mantiene lo stesso auth.uid().
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'egemonia-auth' },
  realtime: { params: { eventsPerSecond: 20 } },
});

export const isConfigured = Boolean(url && key);
