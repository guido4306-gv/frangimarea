import { useEffect, useState, type FormEvent } from 'react';
import { api, type Peek, type Profile } from '../lib/api.ts';
import { loadProfile, saveProfile } from '../lib/session.ts';
import { HOUSE_AVATARS } from '../lib/info.ts';
import { errorText } from '../lib/errors.ts';
import { Button, Spinner } from '../ui/bits.tsx';
import { toast } from '../ui/toast.tsx';
import { defaultProfile, ProfileFields } from './Profile.tsx';
import { SettingsFields } from './Settings.tsx';

interface Props {
  initialCode: string | null;
  resume: { code: string } | null;
  onResume: () => void;
  onEnter: (gameId: string, code: string) => void;
  onRules: () => void;
}

export function Home({ initialCode, resume, onResume, onEnter, onRules }: Props) {
  const [tab, setTab] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [profile, setProfile] = useState<Profile>(() => loadProfile() ?? defaultProfile());
  const [code, setCode] = useState(initialCode ?? '');
  const [peek, setPeek] = useState<Peek | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [rounds, setRounds] = useState(12);
  const [seconds, setSeconds] = useState(90);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPeek(null);
    if (tab !== 'join' || code.length !== 6) return;
    let live = true;
    setPeeking(true);
    api.peek(code)
      .then((p) => live && setPeek(p))
      .catch((e) => live && toast(errorText(e), 'danger'))
      .finally(() => live && setPeeking(false));
    return () => {
      live = false;
    };
  }, [code, tab]);

  const taken = tab === 'join' ? (peek?.players?.map((p) => p.color) ?? []) : [];
  useEffect(() => {
    if (taken.includes(profile.color)) setProfile((p) => ({ ...p, color: defaultProfile(taken).color }));
  }, [taken.join(), profile.color]);

  // appena si scopre chi è a bordo, propone un emblema non ancora usato (si può cambiare)
  useEffect(() => {
    const used = peek?.players?.map((p) => p.avatar) ?? [];
    setProfile((p) => (used.includes(p.avatar) ? { ...p, avatar: HOUSE_AVATARS.find((a) => !used.includes(a)) ?? p.avatar } : p));
  }, [peek]);

  const joinProblem =
    tab !== 'join' || !peek ? null
      : !peek.exists ? 'Nessuna stanza con questo codice.'
      : peek.member ? null
      : peek.kicked ? "L'host ti ha rimosso da questa stanza."
      : peek.status !== 'lobby' ? 'La partita è già iniziata.'
      : (peek.players?.length ?? 0) >= 6 ? 'La stanza è piena.'
      : null;
  const member = tab === 'join' && !!peek?.member;
  const ready = member || (profile.name.trim().length > 0 && (tab === 'create' || (!!peek?.exists && !joinProblem)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    try {
      if (member) {
        onEnter(peek!.gameId!, peek!.code!);
        return;
      }
      const clean = { ...profile, name: profile.name.trim() };
      saveProfile(clean);
      const res = tab === 'create' ? await api.create(clean, rounds, seconds) : await api.join(code, clean);
      onEnter(res.game_id, res.code);
    } catch (err) {
      toast(errorText(err), 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chart-bg scroll-thin h-full overflow-y-auto">
      <div className="mx-auto grid min-h-full max-w-5xl items-center gap-8 px-4 py-8 lg:grid-cols-[1.1fr_1fr]">
        <header>
          <Wordmark />
          <p className="mt-4 max-w-md text-lg text-mist">
            Anno 2311. Il mare si è preso il mondo. Da 2 a 6 Casate si contendono le ultime terre emerse, mentre la marea
            apre guadi e chiude le rotte.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button icon="book" onClick={onRules}>Leggi il regolamento</Button>
            {resume && <Button tone="good" onClick={onResume}>Riprendi la partita {resume.code}</Button>}
          </div>
        </header>

        <form onSubmit={submit} className="plate flex flex-col gap-5 p-5">
          <div className="grid grid-cols-2 gap-1 bg-abyss p-1" role="tablist">
            {(['create', 'join'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`min-h-11 font-bold ${tab === t ? 'bg-plate text-foam' : 'text-mist'}`}>
                {t === 'create' ? 'Crea una stanza' : 'Entra con codice'}
              </button>
            ))}
          </div>

          {tab === 'join' && (
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Codice invito
              <input value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC234"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="notch font-display min-h-14 bg-abyss px-3 text-center text-3xl font-extrabold tracking-[0.3em] text-brass placeholder:text-mist/30" />
              {peeking && <span className="font-normal text-mist">Cerco la stanza…</span>}
              {joinProblem && <span className="font-normal text-coral" role="alert">{joinProblem}</span>}
              {peek?.exists && !joinProblem && !member && (
                <span className="font-normal text-kelp">A bordo: {peek.players?.map((p) => p.name).join(', ')}</span>
              )}
              {member && <span className="font-normal text-kelp">Sei già in questa partita.</span>}
            </label>
          )}

          {!member && <ProfileFields value={profile} onChange={setProfile} taken={taken} />}
          {tab === 'create' && <SettingsFields rounds={rounds} seconds={seconds} onChange={(r, s) => { setRounds(r); setSeconds(s); }} />}

          {busy ? (
            <Spinner label="Salpiamo…" />
          ) : (
            <Button tone="primary" type="submit" disabled={!ready} className="min-h-13 text-lg">
              {tab === 'create' ? 'Crea la stanza' : member ? 'Rientra in partita' : 'Entra nella stanza'}
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}

/** Il titolo con la linea di marea che sale e scende attraverso le lettere */
export function Wordmark() {
  return (
    <h1 className="m-0">
      <svg viewBox="0 0 520 130" className="w-full max-w-lg" role="img" aria-label="Frangimarea">
        <defs>
          <clipPath id="letters">
            <text x="0" y="108" fontFamily="Big Shoulders Display" fontWeight="900" fontSize="124" textLength="516" lengthAdjust="spacingAndGlyphs">FRANGIMAREA</text>
          </clipPath>
        </defs>
        <g clipPath="url(#letters)">
          <rect width="520" height="130" fill="#e7f3ec" />
          <g className="anim-swell">
            <path d="M-40 76c33-18 65-18 98 0s65 18 98 0 65-18 98 0 65 18 98 0 65-18 98 0 65 18 98 0v80H-40z" fill="#4fc3e8" />
            <path d="M-40 94c33-14 65-14 98 0s65 14 98 0 65-14 98 0 65 14 98 0 65-14 98 0 65 14 98 0v60H-40z" fill="#ec7a3c" />
          </g>
        </g>
      </svg>
    </h1>
  );
}
