import { useEffect, useState, type FormEvent } from 'react';
import { api, type Peek, type Profile } from '../lib/api.ts';
import { loadProfile, saveProfile } from '../lib/session.ts';
import { ARMY_COLORS, HOUSE_AVATARS } from '../lib/info.ts';
import { errorText } from '../lib/errors.ts';
import { TERRITORIES } from '../engine/index.ts';
import { PATHS, WORLD_HEIGHT, WORLD_WIDTH } from '../ui/map/world.ts';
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

/** Il mondo diviso tra sei eserciti: l'immagine della home */
function WorldArt() {
  return (
    <svg viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`} className="w-full" role="img" aria-label="Il mondo diviso in 42 territori">
      {TERRITORIES.map((t, i) => (
        <path key={t.id} d={PATHS[t.id]} fill={ARMY_COLORS[(i * 5 + (i >> 2)) % 6].hex} fillOpacity={0.85} stroke="#16202a" strokeOpacity={0.5} strokeWidth={1.5} />
      ))}
    </svg>
  );
}

export function Home({ initialCode, resume, onResume, onEnter, onRules }: Props) {
  const [tab, setTab] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [profile, setProfile] = useState<Profile>(() => loadProfile() ?? defaultProfile());
  const [code, setCode] = useState(initialCode ?? '');
  const [peek, setPeek] = useState<Peek | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [rounds, setRounds] = useState(0);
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
  useEffect(() => {
    const used = peek?.players?.map((p) => p.avatar) ?? [];
    setProfile((p) => (used.includes(p.avatar) ? { ...p, avatar: HOUSE_AVATARS.find((a) => !used.includes(a)) ?? p.avatar } : p));
  }, [peek]);
  // profili salvati con un colore della vecchia versione
  useEffect(() => {
    if (!ARMY_COLORS.some((c) => c.hex === profile.color)) setProfile((p) => ({ ...p, color: defaultProfile(taken).color }));
  }, []);

  const joinProblem =
    tab !== 'join' || !peek ? null
      : !peek.exists ? 'Nessuna stanza con questo codice.'
      : peek.member ? null
      : peek.kicked ? "L'host ti ha rimosso da questa stanza."
      : peek.status !== 'lobby' ? 'La partita è già iniziata.'
      : (peek.players?.length ?? 0) >= 6 ? 'Il tavolo è pieno.'
      : null;
  const member = tab === 'join' && !!peek?.member;
  const ready = member || (profile.name.trim().length > 0 && (tab === 'create' || (!!peek?.exists && !joinProblem)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    try {
      if (member) return onEnter(peek!.gameId!, peek!.code!);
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
    <div className="grid-bg scroll-thin h-full overflow-y-auto">
      <div className="mx-auto grid min-h-full max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-[1.25fr_1fr]">
        <header>
          <h1 className="m-0 bg-gradient-to-b from-[#ffe29a] to-[#ee9a12] bg-clip-text text-7xl font-bold leading-none tracking-wide text-transparent sm:text-8xl">EGEMONIA</h1>
          <p className="mt-3 max-w-lg text-lg">
            Strategia di conquista per 2–6 giocatori. Rinforza, attacca, gioca i tuoi tris e realizza il tuo obiettivo segreto prima degli altri.
          </p>
          <div className="mt-5 rounded-2xl border border-line bg-[#b7d0da] p-3 shadow-xl"><WorldArt /></div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button icon="book" onClick={onRules}>Leggi il regolamento</Button>
            {resume && <Button tone="good" onClick={onResume}>Riprendi la partita {resume.code}</Button>}
          </div>
        </header>

        <form onSubmit={submit} className="flex flex-col gap-5 satin rounded-2xl border border-line p-5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1" role="tablist">
            {(['create', 'join'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`min-h-11 rounded-lg font-semibold ${tab === t ? 'bg-brass text-[#231600]' : 'text-muted'}`}>
                {t === 'create' ? 'Crea una stanza' : 'Entra con codice'}
              </button>
            ))}
          </div>

          {tab === 'join' && (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Codice invito
              <input value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC234"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="font-display min-h-14 rounded-lg border border-line bg-paper px-3 text-center text-4xl font-bold tracking-[0.3em] placeholder:text-muted/30" />
              {peeking && <span className="font-normal text-muted">Cerco la stanza…</span>}
              {joinProblem && <span className="font-normal text-alarm" role="alert">{joinProblem}</span>}
              {peek?.exists && !joinProblem && !member && <span className="font-normal text-ok">Al tavolo: {peek.players?.map((p) => p.name).join(', ')}</span>}
              {member && <span className="font-normal text-ok">Sei già in questa partita.</span>}
            </label>
          )}

          {!member && <ProfileFields value={profile} onChange={setProfile} taken={taken} />}
          {tab === 'create' && <SettingsFields rounds={rounds} seconds={seconds} onChange={(r, s) => { setRounds(r); setSeconds(s); }} />}

          {busy ? <Spinner label="Preparo il tavolo…" /> : (
            <Button tone="primary" type="submit" disabled={!ready} className="min-h-13 text-lg">
              {tab === 'create' ? 'Crea la stanza' : member ? 'Rientra in partita' : 'Entra nella stanza'}
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}
