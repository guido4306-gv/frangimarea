# Frangimarea

Gioco strategico multiplayer di conquista territoriale (2–6 giocatori, 30–45 minuti).
Regole complete: [GAME_DESIGN.md](GAME_DESIGN.md).

**Stack**: React + TypeScript + Vite + Tailwind CSS · Supabase (Postgres + RPC + Realtime + Anonymous Auth) · Vercel.

## Stato: gioco completo (motore, server e interfaccia)
- `src/engine/`: regole in TypeScript puro (riferimento e anteprime nella UI).
- `supabase/schema.sql`: tabelle, RLS, RPC transazionali (autorità del gioco), Realtime.
- `src/screens/`, `src/game/`, `src/ui/`: home, lobby, partita con mappa SVG, pannelli, tutorial, regolamento, fine partita.
- `src/lib/`: sessione anonima, sincronizzazione (Realtime + polling di sicurezza), suoni Web Audio.

## Comandi
```bash
npm install
npm run dev:local     # gioca subito in locale, senza Supabase (Postgres emulato in memoria)
npm run dev           # usa il progetto Supabase configurato in .env
npm test
npm run build
npm run gen:map-sql   # rigenera il seed della mappa in schema.sql da src/engine/map.ts
```
Per provare più giocatori in locale usa finestre in incognito o browser diversi: due schede normali
condividono la stessa sessione anonima. `dev:local` non emula Realtime (il pallino in alto resta giallo:
aggiornamento periodico) e perde i dati quando si chiude.

## Pubblicazione
Guida passo-passo in [DEPLOY.md](DEPLOY.md).

## Regola d'oro
Ogni modifica alle regole va fatta **in entrambi** `src/engine/` e `supabase/schema.sql`.
I test `tests/sql.test.ts` falliscono se mappa, costanti o calcoli divergono.
