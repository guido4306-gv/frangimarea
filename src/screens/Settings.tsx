import { ROUND_PRESETS } from '../lib/info.ts';

export function SettingsFields({ rounds, seconds, onChange, disabled }:
  { rounds: number; seconds: number; onChange: (rounds: number, seconds: number) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Preimpostazioni">
        {ROUND_PRESETS.map((p) => {
          const on = p.rounds === rounds && p.seconds === seconds;
          return (
            <button key={p.label} type="button" disabled={disabled} aria-pressed={on} onClick={() => onChange(p.rounds, p.seconds)}
              className={`notch min-h-14 px-2 py-1.5 text-sm leading-tight transition disabled:opacity-60 ${on ? 'bg-brass text-abyss' : 'bg-plate'}`}>
              <strong className="block">{p.label}</strong>
              {p.rounds} round, {p.seconds}s
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm font-bold">
        <label className="flex flex-col gap-1">
          Round
          <select value={rounds} disabled={disabled} onChange={(e) => onChange(Number(e.target.value), seconds)}
            className="notch min-h-11 bg-abyss px-2 text-base text-foam">
            {[6, 8, 10, 12, 14, 16, 18, 20].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Tempo per turno
          <select value={seconds} disabled={disabled} onChange={(e) => onChange(rounds, Number(e.target.value))}
            className="notch min-h-11 bg-abyss px-2 text-base text-foam">
            {[45, 60, 75, 90, 120, 150, 200, 300].map((n) => <option key={n} value={n}>{n} secondi</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
