import { useState } from 'react';
import { CONTINENTS, OBJECTIVES, STARTING_TROOPS, TERRITORIES_BY_CONTINENT, objectiveText } from '../engine/index.ts';
import { Button, Modal } from '../ui/bits.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'players', title: 'Conquista il mondo', text: 'Ogni territorio ha il colore del giocatore che lo controlla e il numero delle sue armate. Tocca per selezionare, trascina per spostare la mappa, pizzica o usa la rotella per lo zoom.' },
  { icon: 'shield', title: 'Rinforzi', text: 'A inizio turno ricevi un’armata ogni 3 territori, più il bonus di ogni continente che controlli per intero. Con 3 carte puoi giocare un tris per avere altre armate.' },
  { icon: 'sword', title: 'Combattimento', text: 'Scegli un tuo territorio con almeno 2 armate e un nemico confinante. Lanci fino a 3 dadi, poi il difensore lancia i suoi (fino a 3): si confrontano dal più alto e il pareggio va a chi difende.' },
  { icon: 'move', title: 'Spostamento e carte', text: 'A fine turno puoi fare un solo spostamento tra due tuoi territori confinanti. Se hai conquistato almeno un territorio, peschi una carta.' },
  { icon: 'target', title: 'Obiettivo segreto', text: 'Ognuno ha un obiettivo nascosto: sbircialo dal pulsante a bersaglio in alto. Chi lo realizza per primo vince subito.' },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <Modal title="Come si gioca" onClose={onClose}
      footer={
        <>
          <Button tone="ghost" onClick={onClose} className="mr-auto">Salta</Button>
          {i > 0 && <Button onClick={() => setI(i - 1)}>Indietro</Button>}
          <Button tone="primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Inizia' : 'Avanti'}</Button>
        </>
      }>
      <div key={i} className="anim-rise flex min-h-44 flex-col items-center gap-3 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-paper"><Icon name={step.icon} size={34} /></span>
        <h3 className="m-0 text-2xl font-bold">{step.title}</h3>
        <p className="m-0 leading-relaxed text-muted">{step.text}</p>
      </div>
      <p className="mb-0 mt-3 text-center text-sm text-muted">Passo {i + 1} di {STEPS.length}</p>
    </Modal>
  );
}

function Section({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="border-b border-line" open={open}>
      <summary className="font-display min-h-11 cursor-pointer py-2.5 text-xl font-bold">{title}</summary>
      <div className="flex flex-col gap-2 pb-4 leading-relaxed text-muted [&_li]:mb-1 [&_p]:m-0 [&_strong]:text-ink [&_ul]:m-0 [&_ul]:pl-5">{children}</div>
    </details>
  );
}

export function Rules({ onClose, onTutorial }: { onClose: () => void; onTutorial?: () => void }) {
  return (
    <Modal title="Regolamento" onClose={onClose} wide footer={onTutorial && <Button onClick={onTutorial}>Rivedi il tutorial</Button>}>
      <Section title="Preparazione" open>
        <p>I 42 territori vengono distribuiti a caso, con 1 armata ciascuno. Poi, a turno, ognuno schiera le armate rimanenti a gruppi di 3.</p>
        <p>Armate iniziali: {[2, 3, 4, 5, 6].map((n) => `${STARTING_TROOPS[n]} in ${n}`).join(', ')} giocatori. Ognuno riceve in segreto un obiettivo.</p>
      </Section>
      <Section title="1. Rinforzi">
        <p>Ricevi un’armata ogni 3 territori (arrotondando per difetto), più il bonus dei continenti che controlli per intero:</p>
        <ul>{CONTINENTS.map((c) => <li key={c.id}><strong>{c.name}</strong> ({TERRITORIES_BY_CONTINENT[c.id].length} territori): +{c.bonus}</li>)}</ul>
        <p>Puoi giocare uno o più tris di carte: 3 cannoni = 4, 3 fanti = 6, 3 cavalieri = 8, uno per tipo = 10, jolly + 2 uguali = 12. Ogni carta che raffigura un tuo territorio vale 2 armate in più.</p>
      </Section>
      <Section title="2. Combattimento">
        <ul>
          <li>Si attacca da un territorio con almeno 2 armate verso un nemico confinante, per terra o lungo una rotta marittima tratteggiata.</li>
          <li>L’attaccante sceglie da 1 a 3 dadi (sempre almeno un’armata resta indietro) e li lancia.</li>
          <li>Poi tocca al difensore: vede i dadi d’attacco, sceglie quanti dadi usare (<strong>fino a 3</strong>, al massimo uno per armata) e li lancia. Ha 20 secondi, poi si difende in automatico col massimo. I bot rispondono dopo 1 secondo.</li>
          <li>I dadi si confrontano dal più alto al più basso: ogni confronto perso costa un’armata. <strong>Il pareggio va al difensore.</strong></li>
          <li>Se il difensore resta senza armate conquisti il territorio e ci sposti almeno tante armate quanti dadi hai tirato.</li>
          <li>Puoi attaccare quante volte vuoi. Chi elimina un avversario ne prende le carte.</li>
        </ul>
      </Section>
      <Section title="3. Spostamento e fine turno">
        <p>Un solo spostamento libero di armate tra due tuoi territori confinanti, lasciandone almeno una. Se nel turno hai conquistato almeno un territorio peschi una carta.</p>
      </Section>
      <Section title="Obiettivi segreti">
        <ul>{OBJECTIVES.map((o) => <li key={o.id}><strong>{o.name}</strong>: {objectiveText(o.id, 4)}</li>)}</ul>
        <p>Con 2 giocatori le soglie salgono (30 territori, 24 territori con 2 armate). La partita finisce appena qualcuno realizza il suo obiettivo; vince anche chi elimina tutti gli avversari. Se avete scelto un limite di round, alla fine vince chi controlla più territori.</p>
      </Section>
      <Section title="Tempo e bot">
        <p>Il turno ha un tempo massimo. Se scade <strong>in combattimento</strong> non perdi il turno: passi allo spostamento con 30 secondi tutti suoi. Se scade nei rinforzi, le armate rimaste vengono piazzate in automatico e il turno passa. Lo spostamento ha sempre 30 secondi. I bot giocano da soli, un’azione alla volta.</p>
      </Section>
    </Modal>
  );
}
