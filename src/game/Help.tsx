import { useState } from 'react';
import { EVENT_DECK, EVENT_INFO, OBJECTIVES, PROTOCOL_COST, REGIONS, TERRITORIES_BY_REGION } from '../engine/index.ts';
import type { EventId, ProtocolId } from '../engine/index.ts';
import { PROTOCOL_INFO, SPECIAL_INFO } from '../lib/info.ts';
import { Button, Modal } from '../ui/bits.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'players', title: 'Conquista le terre emerse', text: 'Ogni sagoma è un territorio, col colore della Casata che lo tiene e il numero di truppe. Tocca per selezionare, trascina per muovere la carta, pizzica o usa la rotella per lo zoom.' },
  { icon: 'sword', title: 'Il turno ha tre fasi', text: 'Rinforzo: piazza le nuove truppe. Attacco: scegli un tuo territorio e poi un nemico cerchiato di rosso. Spostamento: una sola manovra, che chiude il turno.' },
  { icon: 'wave', title: 'Segui la marea', text: 'Ogni round porta un evento. Con l’Alta Marea le rotte tratteggiate si chiudono; con la Bassa Marea emergono i guadi puntinati.' },
  { icon: 'energy', title: 'Energia e patti', text: 'L’Energia paga i Protocolli (rinforzi, artiglieria, difese, rotte segrete). Con un Patto di Non Aggressione guadagnate Energia entrambi; tradirlo costa caro.' },
  { icon: 'target', title: 'Come si vince', text: 'Compi il tuo obiettivo segreto e mantienilo per un giro intero (Ultimatum), elimina tutti, oppure accumula più Prestigio entro l’ultimo round.' },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <Modal title="Prima di salpare" onClose={onClose}
      footer={
        <>
          <Button tone="ghost" onClick={onClose} className="mr-auto">Salta</Button>
          {i > 0 && <Button onClick={() => setI(i - 1)}>Indietro</Button>}
          <Button tone="primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Si parte' : 'Avanti'}</Button>
        </>
      }>
      <div key={i} className="anim-rise flex min-h-44 flex-col items-center gap-3 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-plate text-brass"><Icon name={step.icon} size={34} /></span>
        <h3 className="m-0 text-2xl font-extrabold">{step.title}</h3>
        <p className="m-0 leading-relaxed text-mist">{step.text}</p>
      </div>
      <p className="mb-0 mt-3 text-center text-sm text-mist">Passo {i + 1} di {STEPS.length}</p>
    </Modal>
  );
}

function Section({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="border-b border-line" open={open}>
      <summary className="font-display min-h-11 cursor-pointer py-3 text-xl font-extrabold">{title}</summary>
      <div className="flex flex-col gap-2 pb-4 leading-relaxed text-mist [&_li]:mb-1 [&_p]:m-0 [&_strong]:text-foam [&_ul]:m-0 [&_ul]:pl-5">{children}</div>
    </details>
  );
}

export function Rules({ onClose, onTutorial }: { onClose: () => void; onTutorial?: () => void }) {
  const events = [...new Set(EVENT_DECK)] as EventId[];
  return (
    <Modal title="Regolamento" onClose={onClose} wide
      footer={onTutorial && <Button onClick={onTutorial}>Rivedi il tutorial</Button>}>
      <Section title="Il turno" open>
        <p>A inizio turno ricevi, in quest’ordine: Prestigio (dal round 2), Energia e rinforzi.</p>
        <ul>
          <li><strong>Rinforzi:</strong> un terzo dei tuoi territori (minimo 3), più i bonus delle regioni intere e dei Cantieri.</li>
          <li><strong>Attacco:</strong> fino a 3 dadi contro 2 (3 su Bastioni e territori fortificati). Il pareggio va a chi difende. La prima conquista del turno vale +1 Energia.</li>
          <li><strong>Spostamento:</strong> una sola manovra lungo territori tuoi collegati; poi il turno passa.</li>
          <li>Con 2 giocatori, chi apre non attacca nel primo round (<strong>Primo Approdo</strong>).</li>
          <li>Se il tempo scade, i rinforzi vengono piazzati in automatico e il turno passa.</li>
        </ul>
      </Section>
      <Section title="Regioni e territori speciali">
        <ul>
          {REGIONS.map((r) => <li key={r.id}><strong>{r.name}</strong>: {TERRITORIES_BY_REGION[r.id].length} territori, +{r.bonus} rinforzi.</li>)}
        </ul>
        <ul>
          {Object.values(SPECIAL_INFO).map((s) => <li key={s.name}><strong>{s.name}</strong>: {s.text}</li>)}
        </ul>
      </Section>
      <Section title="Mare, terra, guado ed eventi">
        <p>Le <strong>strade</strong> (linee piene) sono sempre aperte. Le <strong>rotte di mare</strong> (tratteggio azzurro) si chiudono con l’Alta Marea. I <strong>guadi</strong> (puntini) si aprono con la Bassa Marea.</p>
        <ul>{events.map((e) => <li key={e}><strong>{EVENT_INFO[e].name}</strong>: {EVENT_INFO[e].text}</li>)}</ul>
      </Section>
      <Section title="Energia e Protocolli">
        <p>Rendita: 1 a turno, +1 per Sorgente, +1 con un patto attivo, +1 se sei in grande svantaggio. Massimo 10. Ogni Protocollo si usa una volta per turno.</p>
        <ul>
          {(Object.keys(PROTOCOL_INFO) as ProtocolId[]).map((p) => (
            <li key={p}><strong>{PROTOCOL_INFO[p].name}</strong> ({PROTOCOL_COST[p]} Energia, {PROTOCOL_INFO[p].when}): {PROTOCOL_INFO[p].text}</li>
          ))}
        </ul>
      </Section>
      <Section title="Patti di Non Aggressione">
        <p>Si propongono nel proprio turno e si accettano in qualsiasi momento (la proposta decade a fine round). Chi è legato da un patto non può attaccarsi, per 2 round, e riceve +1 Energia a turno. Un solo patto per volta.</p>
        <p><strong>Tradimento:</strong> −3 Energia a chi rompe, +2 a chi subisce; niente attacco al tradito in quel turno e 2 round senza poter proporre patti.</p>
      </Section>
      <Section title="Aiuti per chi è indietro">
        <p>Con metà dei territori del primo (o meno) ricevi <strong>Spirito di Resistenza</strong>: +2 truppe e +1 Energia a turno.</p>
      </Section>
      <Section title="Vittoria">
        <p><strong>Ultimatum:</strong> se a fine turno (dal round 2) il tuo obiettivo è compiuto, diventa pubblico. Se regge fino al tuo turno successivo, vinci.</p>
        <p><strong>Eliminazione:</strong> resti l’unica Casata.</p>
        <p><strong>Prestigio:</strong> al limite dei round vince chi ne ha di più. A ogni tuo turno guadagni territori + 2 per regione intera + 1 per territorio speciale.</p>
        <ul>{OBJECTIVES.map((o) => <li key={o.id}><strong>{o.name}</strong>: {o.text}</li>)}</ul>
      </Section>
    </Modal>
  );
}
