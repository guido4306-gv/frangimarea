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

42 territori su 6 continenti veri. Le sagome sono costruite dai confini reali dei paesi
(Natural Earth 1:50 000, dominio pubblico): ogni paese appartiene a un territorio, e i paesi più grandi
(Stati Uniti, Canada, Russia, Brasile) sono divisi tra più territori. Proiezione di Mercatore, con la
"cucitura" della carta sullo Stretto di Bering.

- **Confini terrestri**: due territori confinano se le loro sagome si toccano davvero. Un test
  confronta i confini di gioco con quelli calcolati dalla geometria: devono coincidere al 100%.
- **Rotte marittime** (tratteggiate): collegano territori separati dal mare. Valgono come un confine.

| Continente | Territori | Punti d'accesso | Bonus |
|---|---|---|---|
| Nord America | 8 | 3 | **+5** |
| Sud America | 5 | 2 | **+3** |
| Europa | 8 | 4 | **+5** |
| Africa | 7 | 4 | **+4** |
| Asia | 10 | 6 | **+7** |
| Oceania | 4 | 1 | **+2** |

I bonus seguono dimensione e difficoltà di difesa (numero di territori di confine con altri continenti).

### Nord America (8 territori, +5)

| Territorio | Confina con | Carta |
|---|---|---|
| Alaska e Yukon | Artico Canadese, Costa Pacifica, Estremo Oriente (mare) | fante |
| Artico Canadese | Alaska e Yukon, Costa Pacifica, Grandi Pianure, Canada Orientale, Groenlandia (mare) | cavaliere |
| Groenlandia | Artico Canadese (mare), Canada Orientale (mare), Islanda (mare) | cannone |
| Costa Pacifica | Alaska e Yukon, Artico Canadese, Grandi Pianure, Messico e Centroamerica | fante |
| Grandi Pianure | Artico Canadese, Costa Pacifica, Canada Orientale, Costa Atlantica, Messico e Centroamerica | cavaliere |
| Canada Orientale | Artico Canadese, Grandi Pianure, Costa Atlantica, Groenlandia (mare) | cannone |
| Costa Atlantica | Grandi Pianure, Canada Orientale | fante |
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
| Italia e Balcani | Francia e Benelux, Europa Centrale, Russia Europea, Anatolia e Levante, Maghreb (mare) | cavaliere |
| Russia Europea | Scandinavia, Europa Centrale, Italia e Balcani, Persia e Asia Centrale, Siberia, Anatolia e Levante | cannone |

### Africa (7 territori, +4)

| Territorio | Confina con | Carta |
|---|---|---|
| Maghreb | Africa Occidentale, Valle del Nilo, Iberia (mare), Italia e Balcani (mare) | fante |
| Africa Occidentale | Maghreb, Valle del Nilo, Africa Centrale, Brasile Atlantico (mare) | cavaliere |
| Valle del Nilo | Maghreb, Africa Occidentale, Corno d'Africa, Africa Centrale, Anatolia e Levante, Penisola Arabica (mare) | cannone |
| Corno d'Africa | Valle del Nilo, Africa Centrale, Penisola Arabica (mare) | fante |
| Africa Centrale | Africa Occidentale, Valle del Nilo, Corno d'Africa, Africa Australe, Madagascar (mare) | cavaliere |
| Africa Australe | Africa Centrale, Madagascar (mare) | cannone |
| Madagascar | Africa Australe (mare), Africa Centrale (mare) | fante |

### Asia (10 territori, +7)

| Territorio | Confina con | Carta |
|---|---|---|
| Anatolia e Levante | Penisola Arabica, Persia e Asia Centrale, Russia Europea, Italia e Balcani, Valle del Nilo | cavaliere |
| Penisola Arabica | Anatolia e Levante, Persia e Asia Centrale (mare), Valle del Nilo (mare), Corno d'Africa (mare) | cannone |
| Persia e Asia Centrale | Anatolia e Levante, Siberia, Cina, Subcontinente Indiano, Penisola Arabica (mare), Russia Europea | fante |
| Siberia | Persia e Asia Centrale, Estremo Oriente, Mongolia, Cina, Russia Europea | cavaliere |
| Estremo Oriente | Siberia, Mongolia, Cina, Giappone (mare), Alaska e Yukon (mare) | cannone |
| Mongolia | Siberia, Estremo Oriente, Cina | fante |
| Cina | Persia e Asia Centrale, Siberia, Estremo Oriente, Mongolia, Subcontinente Indiano, Indocina, Giappone (mare) | cavaliere |
| Subcontinente Indiano | Persia e Asia Centrale, Cina, Indocina | cannone |
| Indocina | Cina, Subcontinente Indiano, Insulindia (mare) | fante |
| Giappone | Estremo Oriente (mare), Cina (mare) | cavaliere |

### Oceania (4 territori, +2)

| Territorio | Confina con | Carta |
|---|---|---|
| Insulindia | Nuova Guinea (mare), Australia (mare), Indocina (mare) | cannone |
| Nuova Guinea | Insulindia (mare), Australia (mare) | fante |
| Australia | Insulindia (mare), Nuova Guinea (mare), Nuova Zelanda (mare) | cavaliere |
| Nuova Zelanda | Australia (mare) | cannone |

**Rotte marittime (23)**: Artico Canadese – Groenlandia; Groenlandia – Canada Orientale; Islanda – Isole Britanniche; Islanda – Scandinavia; Isole Britanniche – Scandinavia; Isole Britanniche – Francia e Benelux; Africa Australe – Madagascar; Africa Centrale – Madagascar; Penisola Arabica – Persia e Asia Centrale; Giappone – Estremo Oriente; Giappone – Cina; Insulindia – Nuova Guinea; Insulindia – Australia; Nuova Guinea – Australia; Australia – Nuova Zelanda; Groenlandia – Islanda; Brasile Atlantico – Africa Occidentale; Iberia – Maghreb; Italia e Balcani – Maghreb; Valle del Nilo – Penisola Arabica; Corno d'Africa – Penisola Arabica; Indocina – Insulindia; Alaska e Yukon – Estremo Oriente.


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

### 3.2 Combattimento
- Da un proprio territorio con **almeno 2 armate** verso un territorio **nemico confinante**.
- L'attaccante tira **da 1 a 3 dadi** (al massimo armate − 1).
- Il difensore tira **fino a 3 dadi**, uno per armata (regola italiana).
- I dadi si ordinano dal più alto e si confrontano a coppie: chi perde un confronto perde un'armata.
  **Il pareggio va al difensore.**
- **Conquista**: se il difensore resta senza armate, il territorio passa all'attaccante, che deve
  spostarvi **almeno tante armate quanti dadi ha tirato** (fino a tutte tranne una). Finché lo
  spostamento non è fatto, nient'altro è possibile.
- Attacchi illimitati. Chi elimina un avversario ne riceve tutte le carte.

### 3.3 Spostamento e fine turno
- **Un solo spostamento** di armate tra **due propri territori confinanti**, lasciandone almeno una.
  Lo spostamento chiude il turno (si può anche chiudere senza spostare).
- Se nel turno si è conquistato **almeno un territorio**, si **pesca una carta**. A mazzo esaurito
  si rimescolano gli scarti.

### 3.4 Tempo
Ogni turno (anche di schieramento) ha un tempo massimo, impostabile (default 90 s). Allo scadere
qualsiasi giocatore può reclamare il turno: il server piazza le armate rimaste, completa
un'eventuale conquista con il minimo e passa la mano. Mosse inviate oltre 5 s dopo la scadenza
vengono rifiutate (`TURN_EXPIRED`).

## 4. Carte
44 carte: una per territorio (14 Fanti, 14 Cavalieri, 14 Cannoni, simboli assegnati in modo fisso)
più 2 Jolly. La mano è segreta: gli altri vedono solo quante carte hai.

## 5. Bot
I bot sono giocatori a tutti gli effetti, gestiti dal server (`private.bot_turn`). Giocano con le
stesse funzioni validate degli umani: tris più ricco, rinforzi sul fronte (preferendo i continenti
del proprio obiettivo), attacchi quando il rapporto di forze è favorevole, spostamento verso il fronte.
Quando tocca a un bot, il dispositivo dell'host chiede al server di farlo giocare (gli altri
dispositivi subentrano dopo qualche secondo se l'host è assente).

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
| 2 | 74% / 26% | 7.6 | 84% |
| 3 | 41% / 31% / 28% | 10.0 | 85% |
| 4 | 35% / 21% / 23% / 22% | 11.3 | 91% |
| 5 | 21% / 24% / 22% / 18% / 16% | 12.4 | 93% |
| 6 | 20% / 16% / 18% / 13% / 18% / 17% | 13.1 | 94% |

Da 4 giocatori in su l'ordine di turno conta poco. **Con 2 o 3 giocatori chi apre è avvantaggiato**:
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
`BAD_TRIS` `BAD_TARGET` `NOT_A_BOT_TURN` `TURN_EXPIRED` `TOO_EARLY`
