# Pubblicare Egemonia

Servono tre account gratuiti: **Supabase** (database), **GitHub** (codice) e **Vercel** (sito).
I nomi dei menu sono quelli della documentazione di novembre 2026 e possono cambiare leggermente.

---

## 1. Supabase

### 1.1 Crea il progetto
1. Vai su <https://supabase.com/dashboard> → **New project**.
2. Scegli un nome, una password per il database (salvala) e una regione europea.
3. Attendi che il progetto sia pronto.

### 1.2 Attiva l'accesso anonimo
**Authentication → Sign In / Providers** → attiva **Allow anonymous sign-ins** → **Save**.

> **Non attivare il CAPTCHA** (Attack Protection): il gioco non invia il token CAPTCHA e nessuno
> riuscirebbe più a entrare. Supabase lo consiglia contro gli abusi; per attivarlo andrebbe prima
> aggiunto al client.
>
> Limite predefinito: 30 nuovi accessi anonimi all'ora per indirizzo IP (**Authentication → Rate Limits**).

### 1.3 Crea lo schema del database
1. Apri **SQL Editor → New query**.
2. Copia **tutto** il contenuto di `supabase/schema.sql`, incollalo e premi **Run**.
   Su Mac: `pbcopy < supabase/schema.sql`.
3. Se compare l'avviso "destructive operation", conferma: lo script ricarica i collegamenti della mappa
   e ricrea le policy, senza cancellare partite.
4. Il risultato atteso è **Success. No rows returned**.

Lo script si può rieseguire per aggiornare un database esistente. **Se avevi installato una versione precedente**: quando cambia la mappa (o se avevi Frangimarea) lo script cancella le partite salvate, che non sarebbero compatibili.

### 1.4 Controlla
Incolla ed esegui:

```sql
select
  (select count(*) from public.map_territories) as territori,        -- 42
  (select count(*) from public.map_links)       as collegamenti,     -- 152
  (select count(*) from public.map_cards)       as carte,            -- 44
  (select count(*) from pg_tables where schemaname = 'public' and rowsecurity) as tabelle_con_rls, -- 10
  (select string_agg(tablename, ', ') from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public') as realtime;  -- games
```

### 1.5 Copia le due chiavi
Dal pulsante **Connect** (in alto), oppure da **Settings → API Keys**:

| Variabile del gioco | Valore in Supabase |
|---|---|
| `VITE_SUPABASE_URL` | Project URL, es. `https://abcdefgh.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | **Publishable key** (`sb_publishable_…`) |

La chiave `anon` "legacy" funziona ancora, ma Supabase la dismette a inizio 2027.
**Non usare mai** la *secret key* né la `service_role`: scavalcano tutte le protezioni.
La publishable key è pubblica per natura; la sicurezza sta nelle RLS e nelle funzioni del database.

### 1.6 (Facoltativo) Prova dal tuo computer
```bash
export PATH=~/.local/node/bin:$PATH
cp .env.example .env      # poi inserisci i due valori
npm run dev
```
Apri una finestra normale e una in incognito, crea una stanza e fai entrare il secondo giocatore.

---

## 2. GitHub

La repository ha già il primo commit, firmato con un'identità neutra
(`Egemonia <dev@localhost>`). Se vuoi il tuo nome, **prima di caricarla**:

```bash
git config user.name  "Il tuo nome"
git config user.email "la-tua-email"   # su GitHub puoi usare l'indirizzo "noreply" (Settings → Emails)
git commit --amend --reset-author --no-edit
```

Poi:
1. Vai su <https://github.com/new>, scegli un nome (es. `egemonia`) e **non** aggiungere README,
   licenza o `.gitignore`.
2. Nel terminale:

```bash
git remote add origin https://github.com/TUO-UTENTE/egemonia.git
git push -u origin main
```

Se chiede la password, serve un *Personal Access Token* (GitHub → Settings → Developer settings),
oppure usa GitHub Desktop (**File → Add local repository** → **Publish repository**).

Il file `.env` è escluso da git: le chiavi non finiscono nella repository.

---

## 3. Vercel

1. Vai su <https://vercel.com/new>, accedi con GitHub e **importa** la repository.
2. **Framework Preset:** Vite (rilevato da solo). Lascia i valori predefiniti:
   build `npm run build`, output `dist`, Node.js 24.x.
3. In **Environment Variables** aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
   (per Production e Preview).
4. Premi **Deploy**.

Le variabili `VITE_` vengono inserite **durante la build**: se le aggiungi o le cambi dopo, vai in
**Deployments → ⋯ → Redeploy**. Se il sito mostra "Manca il collegamento a Supabase", è questo il motivo.

Da qui in poi ogni `git push` su `main` pubblica una nuova versione.

---

## 4. Collaudo finale (5 minuti, due dispositivi)

- [ ] Crea una stanza dal computer e premi **Copia link invito**.
- [ ] Apri il link (`…/?room=CODICE`) dal telefono, scegli nome e colore e premi **Sono pronto**.
- [ ] Dal computer premi **Aggiungi bot**, poi **Avvia**: la mappa compare su entrambi senza ricaricare e il bot gioca da solo il suo turno.
- [ ] Il pallino in alto è **verde** (Realtime attivo). Giallo = il gioco funziona, ma si aggiorna ogni
      pochi secondi: ricontrolla il punto 1.4 (`realtime` deve contenere `games`).
- [ ] Attacca il telefono dal computer: sul telefono compare il pannello di difesa con i dadi d'attacco e il timer.
- [ ] Ricarica il telefono a metà turno: torni nello stesso posto, con le stesse truppe.
- [ ] Prova pinch, trascinamento e suoni sul telefono (l'iPhone in modalità silenziosa può non suonare).

---

## 5. Manutenzione

- **Pausa per inattività:** i progetti Supabase gratuiti vengono messi in pausa dopo circa una settimana
  senza attività. Si riattivano dalla dashboard (**Restore project**).
- **Pulizia** (ogni tanto, dal SQL Editor). Cancella le partite ferme da oltre 30 giorni:

```sql
delete from public.games where updated_at < now() - interval '30 days';
```

  e, se vuoi, gli utenti anonimi vecchi (chi li usava ripartirà con una nuova identità):

```sql
delete from auth.users where is_anonymous is true and created_at < now() - interval '30 days';
```

- **Modifiche alle regole:** aggiorna `src/engine/` *e* `supabase/schema.sql`, esegui `npm test`,
  rilancia lo schema nel SQL Editor e fai `git push`.

---

## Cose da sapere
- L'identità è salvata nel browser: cancellando i dati del sito, usando la navigazione privata o
  cambiando dispositivo **non si può riprendere** il proprio posto.
- Il tempo del turno continua anche se il giocatore è scollegato. Se escono tutti, la partita resta
  salvata; al primo rientro il turno ormai scaduto passa.
- Non essendoci account, nulla impedisce a una persona di entrare due volte con due browser:
  condividi il codice solo con chi vuoi al tavolo (l'host può rimuovere giocatori in lobby).
