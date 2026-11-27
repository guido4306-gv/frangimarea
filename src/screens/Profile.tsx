import type { Profile } from '../lib/api.ts';
import { HOUSE_AVATARS, HOUSE_COLORS } from '../lib/info.ts';
import { Sigil, SIGILS } from '../ui/icons.tsx';

export function defaultProfile(taken: string[] = []): Profile {
  const free = HOUSE_COLORS.filter((c) => !taken.includes(c));
  return {
    name: '',
    color: free[Math.floor(Math.random() * free.length)] ?? HOUSE_COLORS[0],
    avatar: HOUSE_AVATARS[Math.floor(Math.random() * HOUSE_AVATARS.length)],
  };
}

const COLOR_NAMES = ['Corallo', 'Ottone', 'Alga', 'Marea', 'Ametista', 'Anemone', 'Perla', 'Rame'];

export function ProfileFields({ value, onChange, taken = [] }:
  { value: Profile; onChange: (p: Profile) => void; taken?: string[] }) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Nome della tua Casata
        <input value={value.name} maxLength={20} autoComplete="nickname" placeholder="Es. Casa Tempesta"
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          className="notch min-h-12 bg-abyss px-3 text-base font-normal text-foam placeholder:text-mist/50" />
      </label>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1.5 text-sm font-bold">Colore</legend>
        <div className="flex flex-wrap gap-2">
          {HOUSE_COLORS.map((c, i) => {
            const used = taken.includes(c);
            return (
              <button key={c} type="button" disabled={used} aria-pressed={value.color === c}
                aria-label={`${COLOR_NAMES[i]}${used ? ' (già preso)' : ''}`} onClick={() => onChange({ ...value, color: c })}
                className={`h-11 w-11 rounded-full border-4 transition disabled:opacity-20 ${value.color === c ? 'scale-110 border-foam' : 'border-transparent'}`}
                style={{ background: c }} />
            );
          })}
        </div>
      </fieldset>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1.5 text-sm font-bold">Emblema</legend>
        <div className="flex flex-wrap gap-1">
          {Object.keys(SIGILS).map((a) => (
            <button key={a} type="button" aria-pressed={value.avatar === a} aria-label={`Emblema ${a}`}
              onClick={() => onChange({ ...value, avatar: a })}
              className={`grid h-12 w-12 place-items-center transition ${value.avatar === a ? 'bg-line' : 'opacity-60 hover:opacity-100'}`}>
              <Sigil avatar={a} color={value.color} size={36} />
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
