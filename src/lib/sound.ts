// Effetti sonori sintetizzati con la Web Audio API: nessun file audio.

const MUTE_KEY = 'frangimarea-muted';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

function audio(): { c: AudioContext; out: GainNode } | null {
  if (muted || typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { c: ctx, out: master! };
}

/** I browser mobili richiedono un gesto prima di poter suonare */
export function unlockAudio() {
  audio();
}

export const isMuted = () => muted;

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignora */
  }
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  slideTo?: number;
}

function tone(freq: number, dur: number, { type = 'sine', gain = 0.5, delay = 0, slideTo }: ToneOpts = {}) {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + delay;
  const osc = a.c.createOscillator();
  const g = a.c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur: number, { gain = 0.4, delay = 0, from = 1200, to = 400, q = 1 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + delay;
  const len = Math.floor(a.c.sampleRate * dur);
  const buf = a.c.createBuffer(1, len, a.c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = a.c.createBufferSource();
  src.buffer = buf;
  const f = a.c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.05, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.out);
  src.start(t);
}

export const sfx = {
  tap: () => tone(620, 0.07, { type: 'triangle', gain: 0.25 }),
  place: () => {
    tone(180, 0.14, { type: 'square', gain: 0.18, slideTo: 90 });
    noise(0.08, { gain: 0.2, from: 900, to: 500 });
  },
  dice: () => {
    for (let i = 0; i < 7; i++) noise(0.045, { gain: 0.45, delay: i * 0.055 + Math.random() * 0.02, from: 2600, to: 1400, q: 4 });
  },
  hit: () => {
    tone(110, 0.3, { type: 'sawtooth', gain: 0.35, slideTo: 45, delay: 0.42 });
    noise(0.25, { gain: 0.4, delay: 0.42, from: 600, to: 120 });
  },
  conquest: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.35, delay: 0.5 + i * 0.09 })),
  turn: () => {
    // campana di bordo: due rintocchi
    for (const d of [0, 0.28]) {
      tone(880, 0.9, { gain: 0.3, delay: d });
      tone(2210, 0.5, { gain: 0.08, delay: d });
    }
  },
  tide: () => {
    noise(1.6, { gain: 0.5, from: 200, to: 1100, q: 0.6 });
    noise(1.4, { gain: 0.3, delay: 0.5, from: 900, to: 180, q: 0.6 });
  },
  event: () => {
    tone(146, 1.2, { gain: 0.4 });
    tone(219, 1.0, { gain: 0.2 });
    tone(311, 0.8, { gain: 0.1 });
  },
  pact: () => [523, 659, 880].forEach((f, i) => tone(f, 0.5, { gain: 0.22, delay: i * 0.12 })),
  alarm: () => [0, 0.25, 0.5].forEach((d) => tone(330, 0.18, { type: 'square', gain: 0.16, delay: d, slideTo: 262 })),
  error: () => tone(200, 0.16, { type: 'square', gain: 0.15, slideTo: 150 }),
  victory: () =>
    [392, 392, 523, 659, 784, 1046].forEach((f, i) => tone(f, i === 5 ? 1.1 : 0.3, { type: 'triangle', gain: 0.4, delay: i * 0.17 })),
  defeat: () => [392, 370, 330, 262].forEach((f, i) => tone(f, 0.5, { gain: 0.3, delay: i * 0.22 })),
};
