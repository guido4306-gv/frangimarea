import type { Profile } from '../lib/api.ts';
import { ARMY_COLORS, HOUSE_AVATARS } from '../lib/info.ts';
import { Sigil } from '../ui/icons.tsx';

export function defaultProfile(taken: string[] = []): Profile {
  const free = ARMY_COLORS.filter((c) => !taken.includes(c.hex));
  return {
    name: '',
    color: (free[Math.floor(Math.random() * free.length)] ?? ARMY_COLORS[0]).hex,
    avatar: HOUSE_AVATARS[Math.floor(Math.random() * HOUSE_AVATARS.length)],
  };
}

export function ProfileFields({ value, onChange, taken = [] }: { value: Profile; onChange: (p: Profile) => void; taken?: string[] }) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Il tuo nome
        <input value={value.name} maxLength={20} autoComplete="nickname" placeholder="Es. Generale Rossi"
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          className="min-h-12 rounded-lg border border-line bg-paper px-3 text-base font-normal text-ink placeholder:text-muted/60" />
      </label>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold">Colore delle armate</legend>
        <div className="flex flex-wrap gap-2">
          {ARMY_COLORS.map((c) => {
            const used = taken.includes(c.hex);
            return (
              <button key={c.hex} type="button" disabled={used} aria-pressed={value.color === c.hex}
                aria-label={`${c.name}${used ? ' (già preso)' : ''}`} title={c.name} onClick={() => onChange({ ...value, color: c.hex })}
                className={`h-11 w-11 rounded-full border-2 border-white/45 ring-offset-2 ring-offset-card transition hover:scale-110 disabled:opacity-20 ${value.color === c.hex ? 'scale-110 ring-4 ring-brass' : ''}`}
                style={{ background: c.soft }} />
            );
          })}
        </div>
      </fieldset>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold">Emblema</legend>
        <div className="flex flex-wrap gap-1">
          {HOUSE_AVATARS.map((a) => (
            <button key={a} type="button" aria-pressed={value.avatar === a} aria-label={`Emblema ${a}`} onClick={() => onChange({ ...value, avatar: a })}
              className={`grid h-12 w-12 place-items-center rounded-lg transition ${value.avatar === a ? 'bg-brass/15 ring-2 ring-brass' : 'opacity-60 hover:opacity-100'}`}>
              <Sigil avatar={a} color={value.color} size={34} />
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
