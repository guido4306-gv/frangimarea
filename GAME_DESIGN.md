# FRANGIMAREA — Documento di Game Design

> *"Il mare si è preso il mondo. Le terre che restano si prendono con le armi."*

Gioco strategico di conquista territoriale a turni, **2–6 giocatori online**, partite da **30–45 minuti**.
Il regolamento qui descritto è implementato in modo identico in due posti:

| Dove | Ruolo |
|---|---|
| `src/engine/` (TypeScript puro) | Riferimento delle regole, simulazioni di bilanciamento, futura UI (anteprime, probabilità) |
| `supabase/schema.sql` (PL/pgSQL) | **Autorità in produzione**: ogni azione è validata e applicata dal server |

La coerenza fra i due è verificata automaticamente (`tests/sql.test.ts`, sezione *parità*).

---

## 1. Ambientazione

Anno 2311. Il **Grande Scioglimento** ha sommerso il vecchio continente: ciò che resta è **Pangea Sommersa**, un mosaico di altopiani, isole e città annegate. Le maree non seguono più la luna ma le turbine geotermiche impazzite sotto la crosta: un giorno aprono guadi tra le isole, il giorno dopo chiudono gli stretti.

Sei potenze — le **Casate** dei giocatori — si contendono le terre emerse. Ognuna governa da un'arca-fortezza, combatte con truppe di sbarco e alimenta i propri **Protocolli** con l'**Energia** estratta dalle Sorgenti geotermiche. Nessuno può vincere da solo a lungo: alleanze temporanee, tradimenti e maree decidono la guerra.

**Identità del gioco:** la mappa *respira*. Le maree (eventi globali) cambiano quali collegamenti sono percorribili, e i territori strategici (Fari, Sorgenti, Bastioni, Cantieri) danno poteri concreti, non solo punti.

---

## 2. La mappa: Pangea Sommersa

26 territori, 6 regioni, 51 collegamenti di tre tipi.

### 2.1 Regioni

| Id | Regione | Territori | Bonus | Note |
|---|---|---|---|---|
| CG | Corona Glaciale | 4 | **+2** | Nord. Contiene un Faro. |
| MR | Marche di Ruggine | 5 | **+3** | Ovest. Bastione + Cantiere. Molti accessi. |
| CF | Cuore Fuso | 4 | **+3** | Centro vulcanico. La Caldera è raggiungibile solo dall'interno. |
| GP | Giardini Pensili | 5 | **+3** | Est. Una Sorgente, 4 territori di confine. |
| AV | Arcipelago di Vetro | 4 | **+2** | Sud-ovest. Isole: molto sensibile alle maree. |
| CS | Città Sommerse | 4 | **+2** | Sud-est. Sorgente + Cantiere. |

Totale bonus: 15. Il bonus è ≤ al numero di territori di confine della regione (verificato dai test): regioni più difficili da tenere valgono di più.

### 2.2 Territori

| Id | Nome | Regione | Speciale |
|---|---|---|---|
| cg1 | Spira Boreale | CG | |
| cg2 | Vallo di Brina | CG | |
| cg3 | Faro di Ultima | CG | **Faro** |
| cg4 | Ghiacciaio Nero | CG | |
| mr1 | Porto Cenere | MR | **Cantiere** |
| mr2 | Dune Rugginose | MR | |
| mr3 | Forte Ferrovia | MR | **Bastione** |
| mr4 | Piana dei Relitti | MR | |
| mr5 | Gola del Vento | MR | |
| cf1 | Caldera Madre | CF | **Sorgente** |
| cf2 | Rocca Ossidiana | CF | **Bastione** |
| cf3 | Fumarole | CF | |
| cf4 | Crocevia di Lava | CF | |
| gp1 | Serra Grande | GP | |
| gp2 | Foresta di Spore | GP | |
| gp3 | Acquedotto Vivo | GP | **Sorgente** |
| gp4 | Terrazze di Giada | GP | |
| gp5 | Delta Verde | GP | |
| av1 | Isola Specchio | AV | |
| av2 | Atollo Prisma | AV | **Faro** |
| av3 | Laguna Opale | AV | |
| av4 | Scoglio dei Naufraghi | AV | |
| cs1 | Cupola Abissale | CS | **Sorgente** |
| cs2 | Torri Annegate | CS | |
| cs3 | Fossa Nera | CS | |
| cs4 | Porto Leviatano | CS | **Cantiere** |

### 2.3 Territori strategici

| Tipo | Quanti | Effetto |
|---|---|---|
| **Faro** | 2 (cg3, av2) | Chi ne controlla almeno uno può usare le **rotte marittime anche con l'Alta Marea**. |
| **Sorgente** | 3 (cf1, gp3, cs1) | **+1 Energia** a inizio turno ciascuna. |
| **Bastione** | 2 (mr3, cf2) | Il difensore tira **fino a 3 dadi** invece di 2. |
| **Cantiere** | 2 (mr1, cs4) | **+1 rinforzo** a inizio turno ciascuno. |

Ogni territorio strategico vale anche +1 punto nel calcolo del Punteggio (§8).

### 2.4 Collegamenti

Tre tipi di collegamento, tutti bidirezionali:

* **Terra** (`land`): sempre percorribile.
* **Mare** (`sea`): percorribile, **chiuso con l'Alta Marea** (salvo chi controlla un Faro).
* **Guado** (`ford`): **chiuso normalmente**, aperto solo con la **Bassa Marea** (o con il Protocollo *Rotta Segreta*).

```
Terra (interni)
  CG: cg1-cg2 cg1-cg3 cg2-cg3 cg2-cg4 cg3-cg4
  MR: mr1-mr2 mr1-mr5 mr2-mr5 mr2-mr3 mr2-mr4 mr3-mr4 mr3-mr5
  CF: cf1-cf2 cf1-cf3 cf1-cf4 cf2-cf3 cf2-cf4
  GP: gp1-gp2 gp1-gp3 gp2-gp3 gp2-gp5 gp3-gp4 gp3-gp5 gp4-gp5
  AV: av1-av2 av2-av3                     (ponti di vetro)
  CS: cs1-cs2 cs2-cs3 cs3-cs4 cs4-cs1 cs1-cs3
Terra (confini)
  cg2-mr5  cg4-gp1  mr3-cf2  cf3-gp1  cf3-gp2  cf4-gp5  gp5-cs2
Mare
  av1-av3  av2-av4  av3-av4               (rotte lagunari interne)
  cg1-mr1  Stretto del Gelo
  mr4-av1  Canale dei Relitti
  cf4-av3  Bocca di Lava
  gp4-cs1  Cascata Abissale
  av4-cs3  Fossa dei Naufraghi
  cs4-mr1  Rotta dei Mercanti   (collega i due Cantieri, "avvolge" la mappa)
  cg3-av2  Rotta dei Fari       (collega i due Fari, scorciatoia nord-sud)
Guadi
  cg4-cf3  mr4-cf4  av4-cs4
```

Collegamenti tra regioni (linea piena = terra, tratteggiata = mare, puntinata `~` = guado):

```mermaid
graph LR
  CG["Corona Glaciale (+2)"]
  MR["Marche di Ruggine (+3)"]
  CF["Cuore Fuso (+3)"]
  GP["Giardini Pensili (+3)"]
  AV["Arcipelago di Vetro (+2)"]
  CS["Città Sommerse (+2)"]
  CG ---|"cg2-mr5"| MR
  CG -.-|"cg1-mr1 Stretto del Gelo"| MR
  CG ---|"cg4-gp1"| GP
  CG -.-|"~ cg4-cf3 guado"| CF
  CG -.-|"cg3-av2 Rotta dei Fari"| AV
  MR ---|"mr3-cf2"| CF
  MR -.-|"~ mr4-cf4 guado"| CF
  MR -.-|"mr4-av1"| AV
  MR -.-|"mr1-cs4 Rotta dei Mercanti"| CS
  CF ---|"cf3-gp1, cf3-gp2, cf4-gp5"| GP
  CF -.-|"cf4-av3 Bocca di Lava"| AV
  GP ---|"gp5-cs2"| CS
  GP -.-|"gp4-cs1 Cascata Abissale"| CS
  AV -.-|"av4-cs3"| CS
  AV -.-|"~ av4-cs4 guado"| CS
```

Letture strategiche:
* **Cuore Fuso** confina con tutte le regioni tranne Città Sommerse, ma la **Caldera Madre** (Sorgente) è raggiungibile solo dall'interno della regione.
* **Arcipelago di Vetro** è collegato al resto del mondo **solo via mare o guado**: con l'Alta Marea diventa una fortezza (o una prigione), a meno di controllare un Faro.
* La **Rotta dei Mercanti** (mr1-cs4) e la **Rotta dei Fari** (cg3-av2) impediscono che esistano "angoli sicuri" sulla mappa.

Proprietà verificate dai test: grafo simmetrico, connesso anche senza guadi, ogni regione internamente connessa, ogni territorio con ≥ 2 vicini, nessun collegamento duplicato.

---

## 3. Preparazione (tutta lato server)

1. **Lobby**: un giocatore crea la stanza e riceve un codice di 6 caratteri (alfabeto senza caratteri ambigui) da condividere via link `/?room=CODICE`. Ognuno sceglie nome, colore (unico) e emblema. Max 6 giocatori. Gli ospiti si dichiarano **Pronti** prima dell'avvio; l'host può cambiare le impostazioni (azzerando i Pronti) e rimuovere giocatori, solo in lobby.
2. **Ordine di turno** casuale.
3. **Territori** mescolati e distribuiti a rotazione **partendo dall'ultimo seat**: se la divisione non è esatta, i territori extra vanno a chi gioca dopo. Se qualcuno riceve una regione completa, si ridistribuisce.
4. **Truppe**: 1 per territorio, il resto piazzato casualmente sui propri territori.

   | Giocatori | 2 | 3 | 4 | 5 | 6 |
   |---|---|---|---|---|---|
   | Truppe iniziali | 26 | 21 | 18 | 15 | 13 |
   | Bonus truppe per seat | 0 / +3 | 0 / +1 / +2 | – | – | – |
   | Territori ciascuno | 13 | 8–9 | 6–7 | 5–6 | 4–5 |

5. **Energia iniziale** = 2 + ⌊seat/2⌋ (0–1: 2, 2–3: 3, 4–5: 4).
6. **Obiettivo segreto** unico per giocatore (§7).
7. **Mazzo eventi** mescolato. Il round 1 è sempre *Calma Piatta*.

---

## 4. Flusso del turno

```
Inizio turno ──► [Ultimatum?] ──► Prestigio ──► Energia ──► Rinforzi
                                                                │
   ┌────────────────────────────────────────────────────────────┘
   ▼
 RINFORZI ──(rinforzi = 0)──► ATTACCO ──► MANOVRA ──► fine turno
   │  piazza truppe                │ attacchi illimitati      │ 1 spostamento
   │  Protocollo: Mobilitazione    │ Protocolli: Artiglieria, │ (termina il turno)
   │                               │   Rotta Segreta           │
   └── Fortificazione e diplomazia utilizzabili in qualsiasi fase del proprio turno
```

### 4.1 Inizio turno (automatico)
1. Le Fortificazioni del giocatore decadono.
2. **Ultimatum**: se il giocatore aveva dichiarato l'obiettivo e lo mantiene ancora → **vince**. Altrimenti l'Ultimatum decade.
3. **Prestigio** (dal round 2): +Punteggio attuale (§8).
4. **Energia**: rendita aggiunta (tetto 10).
5. **Rinforzi** calcolati.
6. Parte il timer del turno (default 90 s).

### 4.2 Rinforzi
```
base       = max(3, ⌊territori / 3⌋)
+ regioni  = somma dei bonus delle regioni controllate interamente
+ cantieri = +1 per Cantiere
+ resistenza = +2 se hai ≤ metà dei territori del leader (Spirito di Resistenza)
+ evento   = +2 Leva di Massa / −2 Rivolta (solo al leader per territori)
totale     = max(3, somma)
```
Tutti i rinforzi vanno piazzati su territori propri prima di passare all'attacco (o alla manovra).

### 4.3 Attacco
* Da un territorio proprio con ≥ 2 truppe verso un territorio **nemico adiacente** tramite un collegamento **aperto**.
* **Dadi attaccante**: da 1 a `min(3, truppe − 1)` (max 2 con *Nebbia di Sale*).
* **Dadi difensore**: `min(truppe, 2)`, oppure fino a **3** se è un **Bastione** o è **Fortificato** (non cumulabili).
* Si confrontano i dadi ordinati dal più alto; ogni coppia persa costa 1 truppa. **Pareggio al difensore.**
* Non si può attaccare un partner di patto, né l'ex-partner tradito in questo stesso turno.
* Attacchi illimitati finché ci sono truppe.

**Conquista**: se il difensore resta a 0 truppe, il territorio passa all'attaccante, che **deve** spostarvi almeno tante truppe quanti dadi ha lanciato (max: tutte tranne 1). Finché lo spostamento non è fatto, nessun'altra azione è possibile.
* **Bottino**: la prima conquista del turno dà **+1 Energia**.
* **Eliminazione**: chi perde l'ultimo territorio è eliminato; il conquistatore eredita **metà della sua Energia** (arrotondata per difetto). I patti dell'eliminato terminano.

### 4.4 Manovra
Un solo spostamento per turno: da un territorio proprio a un altro **collegato attraverso territori propri** e collegamenti aperti, lasciando almeno 1 truppa. La manovra **termina il turno**. Si può anche terminare il turno senza manovrare.

### 4.5 Timer e AFK
Se il timer scade, **qualsiasi giocatore attivo** può reclamare il turno (`claim_timeout`, il server verifica l'orario): eventuale conquista completata con il minimo, rinforzi rimasti distribuiti a rotazione, turno passato. La partita non si blocca mai per un assente. Il server rifiuta le mosse arrivate oltre 5 secondi dopo la scadenza (`TURN_EXPIRED`). Se tutti escono, la partita resta ferma e salvata; al primo rientro il turno ormai scaduto passa.

---

## 5. Seconda risorsa: Energia e Protocolli

**Rendita a inizio turno** (tetto 10):
`+1 base` `+1 per Sorgente` `+1 se in un Patto attivo` `+1 Spirito di Resistenza` `+2 Corrente Abbondante` — tutto azzerato da *Blackout*.

**Protocolli** (ognuno **una volta per turno**):

| Protocollo | Costo | Fase | Effetto |
|---|---|---|---|
| **Mobilitazione** | 3 | Rinforzi | +2 rinforzi |
| **Artiglieria** | 2 | Attacco | −1 truppa a un territorio nemico con ≥ 2 truppe, adiacente (collegamento aperto) a un tuo territorio con ≥ 2 truppe |
| **Fortificazione** | 2 | Qualsiasi | Un tuo territorio difende con 3 dadi fino all'inizio del tuo prossimo turno |
| **Rotta Segreta** | 2 | Attacco | Per questo turno puoi usare rotte marittime chiuse e guadi (attacco e manovra) |

*Mercato Nero* riduce tutti i costi di 1 (minimo 1).

**Perché funziona**: l'Energia converte vantaggi *posizionali* (Sorgenti, patti) in flessibilità tattica, ma è limitata dal tetto 10 e dall'uso singolo per turno: non diventa mai un moltiplicatore di forza illimitato.

---

## 6. Eventi Globali: il Ciclo delle Maree

All'inizio di ogni round (dal 2) si rivela il prossimo evento di un mazzo di 11 carte mescolato a inizio partita (ordine segreto, conservato solo sul server). L'evento vale per l'intero round.

| Evento | Copie | Effetto |
|---|---|---|
| **Alta Marea** | 2 | Rotte marittime chiuse (salvo chi controlla un Faro) |
| **Bassa Marea** | 2 | Guadi aperti |
| **Corrente Abbondante** | 1 | +2 Energia di rendita |
| **Blackout** | 1 | Nessuna rendita di Energia |
| **Nebbia di Sale** | 1 | Attaccante max 2 dadi |
| **Leva di Massa** | 1 | +2 rinforzi a tutti |
| **Rivolta** | 1 | −2 rinforzi a chi ha più territori (min 3) |
| **Mercato Nero** | 1 | Protocolli −1 Energia |
| **Calma Piatta** | 1 | Nessun effetto |

Con 12 round si vedono 11 eventi: il mazzo si esaurisce quasi esattamente in una partita.

---

## 7. Diplomazia e Obiettivi Segreti

### 7.1 Patti di Non Aggressione
* **Proposta**: durante il proprio turno, a un giocatore attivo. Una proposta pendente alla volta. Le proposte non accettate decadono al round successivo.
* **Risposta**: il destinatario può accettare/rifiutare **in qualsiasi momento**, anche fuori turno.
* **Vincoli**: un solo patto attivo per giocatore; dopo la scadenza naturale, **2 round di raffreddamento** prima di ripetere un patto con lo stesso giocatore.
* **Durata**: fino alla fine del round `accettazione + 2`.
* **Effetti reali**: i due non possono attaccarsi né usare Artiglieria l'uno sull'altro; entrambi ricevono **+1 Energia** di rendita per turno.
* **Tradimento** (rottura anticipata, nel proprio turno):
  * il traditore perde **3 Energia**, il tradito ne guadagna **2**;
  * il traditore **non può comunque attaccare l'ex-partner in questo turno** (niente pugnalate a sorpresa);
  * marchio di **Traditore** per 2 round: non può proporre patti.

### 7.2 Obiettivi Segreti
Ogni giocatore riceve uno di 9 obiettivi (tutti diversi):

| Obiettivo | Condizione |
|---|---|
| Signore del Nord | Corona Glaciale + Marche di Ruggine (9 territori) |
| Fuoco e Linfa | Cuore Fuso + Giardini Pensili (9) |
| Talassocrazia | Arcipelago di Vetro + Città Sommerse (8, ma isolate dalle maree) |
| Via del Ferro | Marche di Ruggine + Cuore Fuso (9) |
| Muraglia Verde | Corona Glaciale + Giardini Pensili (9) |
| Corona di Corallo | Giardini Pensili + Città Sommerse (9) |
| Custode delle Sorgenti | Tutte e 3 le Sorgenti + almeno 1 Cantiere |
| Fari e Bastioni | Entrambi i Fari + entrambi i Bastioni |
| Grande Espansione | N territori con ≥ 2 truppe ciascuno (N = 18/16/15/14/13 per 2/3/4/5/6 giocatori) |

### 7.3 Ultimatum
Se a fine turno (dal round 2) un giocatore soddisfa il proprio obiettivo, dichiara **Ultimatum**: l'obiettivo diventa **pubblico** e tutti gli avversari hanno **un giro completo** per spezzarlo. Se all'inizio del suo turno successivo l'obiettivo è ancora soddisfatto → **vittoria**. Altrimenti l'Ultimatum decade (l'obiettivo resta noto).

Questo è il cuore del gioco nel finale: crea momenti di "tutti contro uno", impedisce vittorie improvvise di chi gioca per primo nel round e premia chi sa *difendere* un obiettivo, non solo raggiungerlo.

---

## 8. Condizioni di vittoria

1. **Obiettivo** — Ultimatum mantenuto per un giro completo.
2. **Eliminazione** — sei l'ultima Casata rimasta.
3. **Prestigio** — al termine dell'ultimo round (default 12; configurabile 6–20):
   * se qualcuno ha un Ultimatum ancora valido, vince lui;
   * altrimenti vince chi ha più **Prestigio**.

**Punteggio** = territori + 2 × regioni complete + territori strategici.
**Prestigio** = somma del Punteggio misurato **all'inizio di ogni proprio turno** dal round 2.
Spareggi: Punteggio attuale → truppe totali → seat più alto.

> **Perché il Prestigio e non il punteggio finale?** Le simulazioni mostravano che con un punteggio "istantaneo" a fine partita l'ultimo seat vinceva il 35% delle partite a 4 giocatori (contro il 25% atteso): attacca per ultimo e nessuno può rispondere. Misurare il punteggio all'inizio di ogni proprio turno — cioè dopo esattamente un turno di ogni avversario — rende la misura simmetrica e premia il controllo **costante** nel tempo.

---

## 9. Bilanciamento

### 9.1 Contro lo snowballing
| Meccanica | Effetto |
|---|---|
| Niente carte con valore crescente | Nessuna escalation esponenziale dei rinforzi |
| Rinforzi sub-lineari (⌊t/3⌋) e bonus regionali modesti | Il vantaggio cresce lentamente |
| **Rivolta** (evento) | −2 rinforzi al leader |
| **Ultimatum** pubblico | Il leader diventa bersaglio di tutti per un giro |
| Eliminazione → solo metà Energia | Eliminare non "regala" una seconda economia |
| Tetto Energia 10, Protocolli 1×turno | Nessun accumulo infinito |
| Patti | I deboli si alleano contro il leader (+1 Energia ciascuno) |

### 9.2 Recupero per chi è in difficoltà
* **Spirito di Resistenza**: chi ha ≤ metà dei territori del leader riceve **+2 truppe e +1 Energia** per turno.
* **Minimo garantito** di 3 rinforzi.
* **Obiettivi segreti**: si può vincere senza essere i più grandi (es. *Fari e Bastioni* con 4 territori chiave).
* **Prestigio cumulativo**: una buona prima metà di partita conta anche se si subisce un attacco tardivo.

### 9.3 Equità dell'ordine di turno
* Territori extra a chi gioca dopo; Energia iniziale +⌊seat/2⌋.
* **2 giocatori**: *Primo Approdo* (chi apre non attacca nel round 1) + 3 truppe extra al secondo.
* **3 giocatori**: +1 / +2 truppe al secondo e al terzo.
* Obiettivi verificabili solo dal round 2, e solo tramite Ultimatum (un giro di attesa).

### 9.4 Risultati delle simulazioni
Bot euristici identici (`src/engine/bot.ts`), 800 partite per configurazione (1200 per 3 giocatori):

| Giocatori | Vittorie per seat | Round medi | Esiti (obiettivo / punteggio / eliminazione) |
|---|---|---|---|
| 2 | 50% / 50% | 7.8 | 78% / 14% / 9% |
| 3 | 34% / 34% / 33% | 9.6 | 61% / 37% / 2% |
| 4 | 25% / 23% / 28% / 25% | 10.9 | 36% / 63% / 1% |
| 5 | 19% / 22% / 20% / 18% / 21% | 11.5 | 23% / 77% / <1% |
| 6 | 16% / 17% / 16% / 17% / 19% / 16% | 11.6 | 18% / 82% / 0% |

**Rimonte** (il leader per territori al round 4 *non* vince): 24% (2p), 35% (3p), 52% (4p), 61% (6p).

Iterazioni di design guidate dai dati: con le regole iniziali il primo giocatore vinceva il **68%** delle partite a 2 e l'ultimo seat il **35%** a 4. Le regole *Ultimatum*, *Prestigio*, *Primo Approdo* e i bonus per seat sono nate da queste misure.

### 9.5 Durata stimata
Con turni reali di 40–60 s:

| Giocatori | Round tipici | Durata stimata | Impostazioni consigliate |
|---|---|---|---|
| 2 | ~8 | 15–25 min | 12 round, 90 s |
| 3–4 | 10–11 | 30–40 min | 12 round, 90 s |
| 5–6 | 10 (limite) | 35–45 min | **10 round, 75 s** |

---

## 10. Architettura multiplayer e anti-cheat

```
 Browser (React)                      Supabase
 ┌─────────────────┐  supabase.rpc()  ┌─────────────────────────────────────┐
 │ UI + motore TS  │ ───────────────► │ RPC SECURITY DEFINER (PL/pgSQL)     │
 │ (solo anteprime)│                  │  • lock FOR UPDATE sulla partita    │
 │                 │ ◄─────────────── │  • validazione regole + dadi        │
 │                 │   Realtime       │  • scrittura atomica (transazione)  │
 └─────────────────┘ (postgres_changes└─────────────────────────────────────┘
   localStorage:       con RLS)           Tabelle: lettura solo membri,
   sessione anonima                       nessuna scrittura diretta
```

* **Identità**: Supabase *Anonymous Sign-In*. La sessione è salvata in `localStorage` → ricaricando la pagina si mantiene lo stesso `auth.uid()` e si rientra nella partita al punto esatto (`join_game` è idempotente). La partita vive nel DB anche se tutti escono.
* **Nessuna fiducia nel client**: nessuna policy INSERT/UPDATE/DELETE; tutte le mutazioni passano da RPC che verificano turno, fase, proprietà, adiacenza, maree, patti, Energia, conteggi.
* **Casualità solo lato server**: dadi, ordine di turno, distribuzione, obiettivi, mazzo eventi.
* **Informazioni nascoste**: `player_secrets` leggibile solo dal proprietario; `game_secrets` (ordine del mazzo) non leggibile da nessun client. Gli obiettivi si rivelano solo con l'Ultimatum o a fine partita.
* **Concorrenza**: ogni RPC blocca la riga `games` (`SELECT … FOR UPDATE`): azioni simultanee sulla stessa partita vengono serializzate.
* **Funzioni interne** nello schema `private`, non esposto da PostgREST né eseguibile dai ruoli client.
* **Realtime**: nella publication `supabase_realtime` c'è solo `games` (ogni mutazione ne incrementa `version`); il client poi legge lo stato con `get_snapshot`. Le RLS filtrano gli eventi per membro.

### Codici di errore (identici in TS e SQL)
`NOT_AUTHENTICATED` `NOT_A_PLAYER` `GAME_NOT_FOUND` `GAME_NOT_ACTIVE` `GAME_ALREADY_STARTED` `GAME_FULL` `COLOR_TAKEN` `BAD_NAME` `BAD_COLOR` `BAD_SETTINGS` `NOT_HOST` `NOT_IN_LOBBY` `PLAYER_COUNT` `NOT_YOUR_TURN` `WRONG_PHASE` `UNKNOWN_TERRITORY` `NOT_OWNER` `BAD_COUNT` `NOT_ENOUGH_REINFORCEMENTS` `REINFORCEMENTS_LEFT` `FIRST_LANDING` `PENDING_CONQUEST` `NO_PENDING_CONQUEST` `CANNOT_ATTACK_SELF` `NOT_ADJACENT` `LINK_CLOSED` `PROTECTED_BY_PACT` `NOT_ENOUGH_TROOPS` `BAD_DICE` `SAME_TERRITORY` `NOT_CONNECTED` `UNKNOWN_PROTOCOL` `PROTOCOL_ALREADY_USED` `NOT_ENOUGH_ENERGY` `TARGET_TOO_WEAK` `NOT_IN_RANGE` `BAD_TARGET` `ALREADY_FORTIFIED` `TRAITOR` `ALREADY_IN_PACT` `PROPOSAL_PENDING` `PACT_COOLDOWN` `NO_SUCH_PROPOSAL` `NOT_RECIPIENT` `NO_ACTIVE_PACT` `TOO_EARLY` `TURN_EXPIRED` `TOO_MANY_LOBBIES`
