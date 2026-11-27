# EGEMONIA — Documento di Game Design

Gioco di strategia e conquista a turni, **2–6 giocatori online** (con bot per completare il tavolo).
Regole classiche dei giochi di conquista all'italiana, su una mappa del mondo reale con una
**suddivisione originale** in 42 territori.

Le regole esistono in due copie che devono coincidere:

| Dove | Ruolo |
|---|---|
| `src/engine/` (TypeScript puro) | Riferimento, anteprime nell'interfaccia, simulazioni con i bot |
| `supabase/schema.sql` (PL/pgSQL) | **Autorità in produzione**: ogni azione è validata e applicata dal server |

La parità è verificata dai test (`tests/sql.test.ts`).

---

## 1. La mappa

42 territori su 6 continenti veri. Ogni territorio è l'unione di **unità amministrative intere**
(paesi, stati, province, oblast) prese da Natural Earth 1:10 000 000 (dominio pubblico): non ci sono
tagli geometrici. Dove un confine appare dritto (es. Alaska–Yukon lungo il 141° meridiano, o il 49°
parallelo tra Canada e Stati Uniti) è perché il confine reale è dritto.

Paesi divisi tra più territori:
- **Stati Uniti**: Alaska; Costa Pacifica; Grandi Pianure; Stati Uniti Orientali (confine sul Mississippi).
- **Canada**: Artico (Yukon, Territori del Nord-Ovest, Nunavut); Costa Pacifica (British Columbia);
  Grandi Pianure (Alberta, Saskatchewan, Manitoba); Canada Orientale.
- **Russia**: Europea; Siberia Occidentale (Urali e bacino dell'Ob); Siberia Centrale (Krasnojarsk,
  Chakassia, Irkutsk); Mongolia e Bajkal (Tuva, Buriazia, Zabajkal'e); Jacuzia e Amur; Kamchatka e
  costa del Pacifico (Čukotka, Magadan, Kamchatka, Chabarovsk, Primorje, Sachalin).
- **Brasile**: Amazzonia; Brasile Atlantico. **Indonesia** e **Malaysia**: divise per province.

- **Confini terrestri**: due territori confinano se condividono un tratto di confine sulla carta.
  Un test confronta i collegamenti di gioco con la geometria: devono coincidere al 100%.
- **Rotte marittime** (tratteggiate): collegano territori separati dal mare. Valgono come un confine.

| Continente | Territori | Territori di accesso | Bonus |
|---|---|---|---|
| Nord America | 8 | 3 | **+5** |
| Sud America | 5 | 2 | **+3** |
| Europa | 8 | 4 | **+5** |
| Africa | 6 | 4 | **+4** |
| Asia | 11 | 5 | **+7** |
| Oceania | 4 | 1 | **+2** |

### Nord America (8 territori, +5)

| Territorio | Confina con | Carta |
|---|---|---|
| Alaska | Artico Canadese, Costa Pacifica, Kamchatka (mare) | fante |
| Artico Canadese | Alaska, Costa Pacifica, Grandi Pianure, Canada Orientale (mare), Groenlandia (mare) | cavaliere |
| Groenlandia | Artico Canadese (mare), Canada Orientale (mare), Islanda (mare) | cannone |
| Costa Pacifica | Alaska, Artico Canadese, Grandi Pianure, Messico e Centroamerica | fante |
| Grandi Pianure | Artico Canadese, Costa Pacifica, Canada Orientale, Stati Uniti Orientali, Messico e Centroamerica | cavaliere |
| Canada Orientale | Grandi Pianure, Stati Uniti Orientali, Artico Canadese (mare), Groenlandia (mare) | cannone |
| Stati Uniti Orientali | Grandi Pianure, Canada Orientale | fante |
| Messico e Centroamerica | Costa Pacifica, Grandi Pianure, Grande Colombia | cavaliere |

### Sud America (5 territori, +3)

| Territorio | Confina con | Carta |
|---|---|---|
| Grande Colombia | Amazzonia, Ande, Messico e Centroamerica | cannone |
| Amazzonia | Grande Colombia, Ande, Brasile Atlantico | fante |
| Ande | Grande Colombia, Amazzonia, Brasile Atlantico, Cono Sud | cavaliere |
| Brasile Atlantico | Amazzonia, Ande, Cono Sud, Africa Occidentale (mare) | cannone |
| Cono Sud | Ande, Brasile Atlantico | fante |

### Europa (8 territori, +5)

| Territorio | Confina con | Carta |
|---|---|---|
| Islanda | Isole Britanniche (mare), Scandinavia (mare), Groenlandia (mare) | cavaliere |
| Isole Britanniche | Islanda (mare), Scandinavia (mare), Francia e Benelux (mare) | cannone |
| Scandinavia | Europa Centrale, Russia Europea, Islanda (mare), Isole Britanniche (mare) | fante |
| Iberia | Francia e Benelux, Maghreb (mare) | cavaliere |
| Francia e Benelux | Iberia, Europa Centrale, Italia e Balcani, Isole Britanniche (mare) | cannone |
| Europa Centrale | Scandinavia, Francia e Benelux, Italia e Balcani, Russia Europea | fante |
| Italia e Balcani | Francia e Benelux, Europa Centrale, Russia Europea, Medio Oriente, Maghreb (mare) | cavaliere |
| Russia Europea | Scandinavia, Europa Centrale, Italia e Balcani, Persia e Asia Centrale, Siberia Occidentale, Medio Oriente | cannone |

### Africa (6 territori, +4)

| Territorio | Confina con | Carta |
|---|---|---|
| Maghreb | Africa Occidentale, Valle del Nilo, Iberia (mare), Italia e Balcani (mare) | fante |
| Africa Occidentale | Maghreb, Valle del Nilo, Africa Centrale, Brasile Atlantico (mare) | cavaliere |
| Valle del Nilo | Maghreb, Africa Occidentale, Corno d'Africa, Africa Centrale, Medio Oriente | cannone |
| Corno d'Africa | Valle del Nilo, Africa Centrale, Medio Oriente (mare) | fante |
| Africa Centrale | Africa Occidentale, Valle del Nilo, Corno d'Africa, Africa Australe | cavaliere |
| Africa Australe | Africa Centrale | cannone |

### Asia (11 territori, +7)

| Territorio | Confina con | Carta |
|---|---|---|
| Medio Oriente | Persia e Asia Centrale, Russia Europea, Italia e Balcani, Valle del Nilo, Corno d'Africa (mare) | fante |
| Persia e Asia Centrale | Medio Oriente, Siberia Occidentale, Cina, Subcontinente Indiano, Russia Europea | cavaliere |
| Siberia Occidentale | Persia e Asia Centrale, Siberia Centrale, Mongolia e Bajkal, Cina, Russia Europea | cannone |
| Siberia Centrale | Siberia Occidentale, Jacuzia e Amur, Mongolia e Bajkal | fante |
| Jacuzia e Amur | Siberia Centrale, Kamchatka, Mongolia e Bajkal, Cina | cavaliere |
| Kamchatka | Jacuzia e Amur, Cina, Giappone (mare), Alaska (mare) | cannone |
| Mongolia e Bajkal | Siberia Occidentale, Siberia Centrale, Jacuzia e Amur, Cina | fante |
| Cina | Persia e Asia Centrale, Siberia Occidentale, Jacuzia e Amur, Kamchatka, Mongolia e Bajkal, Subcontinente Indiano, Indocina, Giappone (mare) | cavaliere |
| Subcontinente Indiano | Persia e Asia Centrale, Cina, Indocina | cannone |
| Indocina | Cina, Subcontinente Indiano, Insulindia (mare) | fante |
| Giappone | Kamchatka (mare), Cina (mare) | cavaliere |

### Oceania (4 territori, +2)

| Territorio | Confina con | Carta |
|---|---|---|
| Insulindia | Nuova Guinea (mare), Australia (mare), Indocina (mare) | cannone |
| Nuova Guinea | Insulindia (mare), Australia (mare) | fante |
| Australia | Insulindia (mare), Nuova Guinea (mare), Nuova Zelanda (mare) | cavaliere |
| Nuova Zelanda | Australia (mare) | cannone |

**Rotte marittime (20)**: Artico Canadese – Canada Orientale; Artico Canadese – Groenlandia; Groenlandia – Canada Orientale; Islanda – Isole Britanniche; Islanda – Scandinavia; Isole Britanniche – Scandinavia; Isole Britanniche – Francia e Benelux; Giappone – Kamchatka; Giappone – Cina; Insulindia – Nuova Guinea; Insulindia – Australia; Nuova Guinea – Australia; Australia – Nuova Zelanda; Groenlandia – Islanda; Brasile Atlantico – Africa Occidentale; Iberia – Maghreb; Italia e Balcani – Maghreb; Corno d'Africa – Medio Oriente; Indocina – Insulindia; Alaska – Kamchatka.


---

## 2. Preparazione (eseguita dal server)

1. **Lobby**: l'host crea la stanza (codice di 6 caratteri, link `?room=CODICE`). Ognuno sceglie nome,
   uno dei 6 colori (rosso, blu, verde, giallo, viola, nero) ed emblema. L'host può aggiungere **bot**,
   rimuovere giocatori e cambiare le impostazioni; gli ospiti dichiarano "Pronto".
2. **Ordine di turno** casuale.
3. **Territori** distribuiti a caso, 1 armata ciascuno (con 42 territori non divisibili, gli extra vanno
   a chi gioca dopo).
4. **Armate iniziali**: 40 in 2, **35 in 3, 30 in 4, 25 in 5, 20 in 6**. Le armate rimanenti si
   piazzano **a turno, 3 alla volta**, finché tutti hanno finito.
5. **Obiettivo segreto** a ciascuno (§6). **Mazzo** di 44 carte mescolato.

## 3. Il turno

### 3.1 Rinforzi
- **Territori posseduti ÷ 3**, arrotondato per difetto (nessun minimo).
- **+ bonus** di ogni continente controllato per intero.
- **Tris di carte**, giocabili in questa fase (anche più di uno):

| Combinazione | Armate |
|---|---|
| 3 Cannoni | 4 |
| 3 Fanti | 6 |
| 3 Cavalieri | 8 |
| Fante + Cavaliere + Cannone | 10 |
| Jolly + 2 carte uguali | 12 |
| Ogni carta giocata che raffigura un **proprio** territorio | +2 |

Tutte le armate vanno piazzate prima di passare al combattimento.

### 3.2 Combattimento (due fasi)

**Fase 1, attacco.** Da un proprio territorio con almeno 2 armate verso un territorio nemico
confinante, l'attaccante sceglie **da 1 a 3 dadi** (al massimo armate − 1) e li lancia.

**Fase 2, difesa.** La battaglia resta "in attesa della difesa". Il difensore vede da dove arriva
l'attacco e i dadi usciti, sceglie **da 1 a 3 dadi** (al massimo uno per armata) e li lancia.
- Ha **20 secondi**; allo scadere il server difende col massimo dei dadi. Oltre 3 secondi dopo la
  scadenza un tiro manuale è rifiutato.
- Un **bot** difende dopo 1 secondo col massimo dei dadi. Un bot che attacca un umano si ferma ad
  aspettare la sua difesa.
- Mentre si aspetta, l'attaccante non può fare altro e il tempo del suo turno è fermo.

**Esito.** I dadi si ordinano dal più alto e si confrontano a coppie: chi perde un confronto perde
un'armata. **Il pareggio va al difensore.**
- **Conquista**: se il difensore resta senza armate, il territorio passa all'attaccante, che deve
  spostarvi **almeno tante armate quanti dadi ha tirato** (fino a tutte tranne una).
- Attacchi illimitati. Chi elimina un avversario ne riceve tutte le carte.

> **Nota di bilanciamento.** Il difensore sceglie quanti dadi usare **dopo** aver visto quelli
> dell'attacco: contro un tiro alto può usarne uno solo per limitare le perdite. È un vantaggio per
> chi difende rispetto al gioco da tavolo con tiri simultanei. Le simulazioni qui sotto usano sempre
> il massimo dei dadi e non lo misurano.

Il server non ha un timer proprio: la difesa automatica viene eseguita quando il dispositivo di un
giocatore la richiede (il server controlla l'orario). Se non c'è nessuno collegato, avviene al
primo rientro.

### 3.3 Spostamento e fine turno
- **Un solo spostamento** di armate tra **due propri territori confinanti**, lasciandone almeno una.
  Lo spostamento chiude il turno (si può anche chiudere senza spostare).
- Se nel turno si è conquistato **almeno un territorio**, si **pesca una carta**. A mazzo esaurito
  si rimescolano gli scarti.

### 3.4 Tempo
Il turno ha un tempo impostabile (default 90 s) per rinforzi e combattimento; lo **spostamento
strategico ha un timer proprio di 30 s**, che parte quando si entra in quella fase (per scelta o per
scadenza). Il server rifiuta le mosse arrivate oltre 5 s dopo la scadenza (`TURN_EXPIRED`); poi
qualsiasi giocatore può reclamare il tempo scaduto:

| Scaduto durante | Effetto |
|---|---|
| Schieramento o Rinforzi | le armate rimaste vengono piazzate in automatico e il turno passa |
| **Combattimento** | il turno **non** finisce: un'eventuale conquista si completa col minimo e si passa allo spostamento (30 s) |
| Spostamento | il turno passa |

Mentre si aspetta la difesa il tempo del turno è fermo; a battaglia risolta vengono restituiti anche
4 s per le animazioni.

## 4. Carte
44 carte: una per territorio (14 Fanti, 14 Cavalieri, 14 Cannoni, simboli assegnati in modo fisso)
più 2 Jolly. La mano è segreta: gli altri vedono solo quante carte hai.

## 5. Bot
I bot sono giocatori a tutti gli effetti, gestiti dal server (`private.bot_turn`) con le stesse
funzioni validate degli umani: tris più ricco, rinforzi sul fronte (preferendo i continenti del
proprio obiettivo), attacchi quando il rapporto di forze è favorevole, spostamento verso il fronte.
Ogni chiamata `bot_play` compie **una sola azione**; il dispositivo dell'host le richiede una alla
volta, con circa 1,1 s di pausa e solo dopo che animazioni e banner sono finiti (gli altri dispositivi
subentrano se l'host è assente). Anche tra due bot la difesa passa dallo stesso flusso a due fasi.

## 5-bis. Ritmo visivo
Una battaglia è fatta solo dei suoi lanci (`src/game/timing.ts`): inquadratura 0,45 s (saltata se si
insiste sulla stessa coppia), dadi d'attacco 1,4 s, attesa della difesa, dadi di difesa 1,4 s. Appena
i dadi si fermano si aggiornano le armate e i comandi si riattivano; il riepilogo resta in vista 4 s
senza bloccare nulla e un nuovo lancio lo sostituisce. Il difensore può tirare fin dalla
dichiarazione. Cambio turno e fase sono annunciati per 1,2 s prima di attivare i comandi.

## 6. Obiettivi segreti e vittoria

| Obiettivo | Condizione |
|---|---|
| Le Americhe | Nord America e Sud America |
| Eurafrica | Europa e Africa |
| Signore del Pacifico | Asia e Oceania |
| Nord Atlantico | Nord America ed Europa |
| Emisfero Sud | Sud America, Africa e Oceania |
| Grande Impero | 26 territori (30 in due giocatori) |
| Presidio | 17 territori con almeno 2 armate ciascuno (24 in due giocatori) |
| Annientamento | Eliminare un giocatore indicato. Se lo elimina qualcun altro, l'obiettivo diventa 26 territori (30 in due) |

Il mazzo degli obiettivi contiene quelli fissi più un "Annientamento" per ogni giocatore al tavolo;
nessuno riceve l'ordine di eliminare se stesso.

**Vittoria immediata**, controllata dal server dopo ogni piazzamento, conquista e spostamento:
1. **Obiettivo** realizzato (se più giocatori lo realizzano nello stesso istante vince chi è di turno,
   poi l'ordine di posto);
2. **Eliminazione** di tutti gli avversari;
3. **Limite di round** (facoltativo, impostabile dall'host): alla fine dell'ultimo round vince chi ha
   più territori, poi più armate.

A fine partita tutti gli obiettivi vengono svelati, con l'indicazione di chi li ha realizzati.

## 7. Bilanciamento

Partite simulate tra bot identici (200 per configurazione):

| Giocatori | Vittorie per posto di gioco | Round medi | Finite per obiettivo |
|---|---|---|---|
| 2 | 67% / 33% | 7.2 | 83% |
| 3 | 36% / 35% / 29% | 9.1 | 90% |
| 4 | 30% / 26% / 21% / 24% | 10.0 | 92% |
| 5 | 18% / 26% / 22% / 16% / 19% | 11.1 | 96% |
| 6 | 23% / 22% / 17% / 11% / 13% / 16% | 11.8 | 93% |

Da 3 giocatori in su l'ordine di turno conta poco (a 6 gli ultimi posti restano un po' indietro).
**Con 2 giocatori chi apre è avvantaggiato**:
è una caratteristica delle regole classiche (chi muove per primo colpisce prima che gli altri abbiano
rinforzato), non della mappa. Le regole sono state lasciate fedeli; per partite in due è consigliabile
aggiungere uno o due bot.

## 8. Architettura e anti-cheat

- **Identità**: accesso anonimo di Supabase, sessione salvata nel browser; ricaricando si rientra
  allo stesso posto (`join_game` è idempotente).
- **Nessuna fiducia nel client**: RLS in sola lettura su tutte le tabelle, nessun permesso di
  scrittura per i ruoli client; tutte le mutazioni passano da RPC che bloccano la partita
  (`SELECT … FOR UPDATE`) e validano turno, fase, proprietà, confini, dadi, carte e tempi.
- **Casualità e segreti sul server**: dadi, distribuzione, obiettivi, mazzo. Le mani e gli obiettivi
  altrui non sono leggibili (`player_secrets`, `game_secrets`).
- **Realtime**: è pubblicata solo la tabella `games` (ogni mutazione ne incrementa `version`); il
  client poi legge lo stato completo con `get_snapshot`, con un aggiornamento periodico di riserva.

### Codici di errore (identici in TS e SQL)
`NOT_AUTHENTICATED` `NOT_A_PLAYER` `GAME_NOT_FOUND` `GAME_NOT_ACTIVE` `GAME_ALREADY_STARTED` `GAME_FULL`
`KICKED` `COLOR_TAKEN` `BAD_NAME` `BAD_COLOR` `BAD_AVATAR` `BAD_SETTINGS` `TOO_MANY_LOBBIES` `NOT_HOST`
`NOT_READY` `NOT_IN_LOBBY` `PLAYER_COUNT` `NOT_YOUR_TURN` `WRONG_PHASE` `UNKNOWN_TERRITORY` `NOT_OWNER`
`BAD_COUNT` `NOT_ENOUGH_REINFORCEMENTS` `REINFORCEMENTS_LEFT` `PENDING_CONQUEST` `NO_PENDING_CONQUEST`
`CANNOT_ATTACK_SELF` `NOT_ADJACENT` `NOT_ENOUGH_TROOPS` `BAD_DICE` `SAME_TERRITORY` `NOT_YOUR_CARDS`
`BAD_TRIS` `BATTLE_PENDING` `NO_BATTLE` `NOT_DEFENDER` `DEFENSE_EXPIRED` `BAD_TARGET` `NOT_A_BOT_TURN` `TURN_EXPIRED` `TOO_EARLY`
