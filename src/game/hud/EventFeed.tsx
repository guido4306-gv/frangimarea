import type { Snapshot } from '../../lib/snapshot.ts';
import { softOf } from '../../lib/info.ts';
import { narrate } from '../../lib/narrate.ts';

/** Ultimi eventi, scritti direttamente sull'oceano */
export function EventFeed({ snap }: { snap: Snapshot }) {
  const lines = snap.log
    .map((l) => ({ l, text: narrate(l, snap.players) }))
    .filter((x) => x.text)
    .slice(-5);
  return (
    <ol aria-label="Registro" data-testid="event-feed" className="hud-log m-0 flex list-none flex-col gap-0.5 p-0 text-[13px] leading-snug">
      {lines.map(({ l, text }, i) => {
        const actor = snap.players.find((p) => p.id === l.actor);
        return (
          // su telefono bastano le ultime tre righe
          <li key={l.id} className={`anim-rise flex items-start gap-1.5 text-white ${i < lines.length - 3 ? 'max-lg:hidden' : ''}`}
            style={{ opacity: 0.55 + (0.45 * (i + 1)) / lines.length }}>
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full ring-1 ring-white/60" style={{ background: actor ? softOf(actor.color) : '#cbd5e1' }} />
            <span>{text}</span>
          </li>
        );
      })}
    </ol>
  );
}
