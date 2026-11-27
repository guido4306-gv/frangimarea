# Egemonia

Gioco di strategia e conquista online per 2–6 giocatori (con bot), su una mappa del mondo reale divisa
in 42 territori. Regole in [GAME_DESIGN.md](GAME_DESIGN.md), pubblicazione in [DEPLOY.md](DEPLOY.md).

**Stack**: React + TypeScript + Vite + Tailwind CSS · Supabase (Postgres + RPC + Realtime + accesso anonimo) · Vercel.

## Struttura
- `src/engine/`: regole in TypeScript puro (riferimento, anteprime nella UI, simulazioni con i bot).
- `supabase/schema.sql`: tabelle, RLS, RPC transazionali (l'autorità del gioco), bot lato server, Realtime.
- `src/ui/map/world.ts`: sagome dei territori, generate dai confini amministrativi reali (Natural Earth).
- `src/screens/`, `src/game/`, `src/ui/`: home, lobby, partita, carte, obiettivo, regolamento, fine partita.

## Comandi
```bash
npm install
npm run dev:local     # gioca in locale senza Supabase (Postgres emulato in memoria)
npm run dev           # usa il progetto Supabase configurato in .env
npm test
npm run build
npm run gen:world     # rigenera le sagome (la prima volta scarica ~40 MB in .geodata/)
npm run gen:map-sql   # rigenera il seed di mappa e carte in schema.sql
```
Per provare più giocatori in locale usa finestre in incognito o browser diversi. `dev:local` non emula
Realtime (aggiornamento periodico) e perde i dati quando si chiude.

## Regola d'oro
Ogni modifica alle regole va fatta **sia** in `src/engine/` **sia** in `supabase/schema.sql`:
`tests/sql.test.ts` fallisce se mappa, carte, costanti o calcoli divergono. La composizione geografica dei territori è in `scripts/gen-world.ts`.
Se cambi i territori, rilancia `gen:world` e `gen:map-sql`: `tests/map.test.ts` verifica che i confini
di gioco coincidano con quelli disegnati.
