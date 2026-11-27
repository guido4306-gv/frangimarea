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
              className={`min-h-14 rounded-lg px-2 py-1.5 text-sm leading-tight transition disabled:opacity-60 ${on ? 'tactile bg-brass text-[#231600] [--edge:#9a6208]' : 'bg-raise ring-1 ring-line'}`}>
              <strong className="block">{p.label}</strong>
              {p.hint}, {p.seconds}s
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
        <label className="flex flex-col gap-1">
          Limite di round
          <select value={rounds} disabled={disabled} onChange={(e) => onChange(Number(e.target.value), seconds)}
            className="min-h-11 rounded-lg border border-line bg-raise px-2 text-base font-normal">
            <option value={0}>Nessuno</option>
            {[5, 8, 10, 12, 15, 20, 25, 30].map((n) => <option key={n} value={n}>{n} round</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Tempo per turno
          <select value={seconds} disabled={disabled} onChange={(e) => onChange(rounds, Number(e.target.value))}
            className="min-h-11 rounded-lg border border-line bg-raise px-2 text-base font-normal">
            {[45, 60, 75, 90, 120, 150, 200, 300].map((n) => <option key={n} value={n}>{n} secondi</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
