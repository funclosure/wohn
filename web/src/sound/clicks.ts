// Your keyboard's clicks (FUN-151: "a soft, satisfying click, quiet enough to leave on. A way to turn the sound off").
// Made in the page, no sound file, the way a key sounds, as Wayside's table tap is made (wayside app/src/sound/table.ts):
// a short contact rings a few modes, each dying at its own rate, over a little noise.
//   - Going down, the cap bottoms out: the case's low modes (the "thock"), the cap's higher ones (the clack), a breath
//     of noise.
//   - Coming up, the stem returns: a lighter, higher tick.
//   - The space bar is lower and longer, with its stabiliser's small second knock.
// Each kind is rendered once, in a few variants (pitch and level a touch apart), and played from its buffer; a key's
// sound is panned a little to where it is on the board. Quiet by design.
// On or off is yours (your menu, "Key clicks"); this browser keeps it.

const PREF = "wohn.clicks";
export const clicksOn = () => localStorage.getItem(PREF) !== "off";
export function setClicks(on: boolean) { localStorage.setItem(PREF, on ? "on" : "off"); }

type Kind = "key" | "big" | "space";
type Mode = [number, number, number];                    // Hz, dB, T60 s
interface Spec { modes: Mode[]; noise: [number, number, number]; rise: number; len: number; knock?: [number, number] }

// going down: the case and plate under the cap, then the cap. noise: [high-pass Hz, decay s, dB]
const DOWN: Record<Kind, Spec> = {
  key: { modes: [[210, -7, 0.05], [380, 0, 0.042], [640, -4, 0.032], [1080, -9, 0.022], [2350, -12, 0.014], [3700, -18, 0.01]], noise: [1800, 0.0022, -13], rise: 0.0006, len: 0.12 },
  big: { modes: [[180, -5, 0.055], [330, 0, 0.046], [560, -4, 0.034], [960, -9, 0.024], [2100, -13, 0.014], [3300, -19, 0.01]], noise: [1500, 0.0026, -13], rise: 0.0007, len: 0.13 },
  space: { modes: [[150, -4, 0.065], [280, 0, 0.055], [470, -3, 0.04], [820, -8, 0.028], [1800, -13, 0.016]], noise: [1200, 0.003, -12], rise: 0.0008, len: 0.16, knock: [0.007, -9] },
};
const UP_SHIFT = 1.32, UP_DB = -9;
const GAIN = { down: 0.085, up: 0.04 };
const VARIANTS = 5;

let ctx: AudioContext | null = null, out: GainNode | null = null;
const bank = new Map<string, AudioBuffer[]>();

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // a little of the room: two near reflections (the desk, the window), softer and duller
  out = ctx.createGain(); out.connect(ctx.destination);
  for (const [s, g] of [[0.0031, 0.22], [0.0074, 0.12]] as const) {
    const d = ctx.createDelay(0.05); d.delayTime.value = s;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
    const gg = ctx.createGain(); gg.gain.value = g;
    out.connect(d).connect(lp).connect(gg).connect(ctx.destination);
  }
  return ctx;
}

function render(c: AudioContext, s: Spec, shift: number, db: number): AudioBuffer {
  const sr = c.sampleRate, n = Math.round(s.len * sr);
  const b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
  const hits: [number, number][] = [[0, 0], ...(s.knock ? [s.knock] : [])];
  for (const [t0, hdb] of hits) {
    const i0 = Math.round(t0 * sr), ha = Math.pow(10, hdb / 20);
    for (const [f0, mdb, t60] of s.modes) {
      const f = f0 * shift * (1 + (Math.random() - 0.5) * 0.02), a = ha * Math.pow(10, mdb / 20), ph = Math.random() * Math.PI * 2;
      const w = (2 * Math.PI * f) / sr, k = 6.908 / (t60 * sr), r = s.rise * sr;
      for (let i = i0; i < n; i++) { const j = i - i0; d[i] += a * Math.sin(w * j + ph) * Math.exp(-k * j) * (1 - Math.exp(-j / r)); }
    }
    // the noise: high-passed, dying fast
    const [hp, tau, ndb] = s.noise, na = ha * Math.pow(10, ndb / 20), al = Math.exp((-2 * Math.PI * hp * shift) / sr);
    let prev = 0, y = 0;
    for (let i = i0; i < n; i++) {
      const x = Math.random() * 2 - 1; y = al * (y + x - prev); prev = x;
      d[i] += na * 3 * y * Math.exp(-(i - i0) / (tau * sr));
    }
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  const g = Math.pow(10, db / 20) / (peak || 1);
  for (let i = 0; i < n; i++) d[i] *= g * (i > n - 200 ? (n - i) / 200 : 1);
  return b;
}
function buffers(c: AudioContext, kind: Kind, down: boolean): AudioBuffer[] {
  const key = kind + (down ? "↓" : "↑");
  let v = bank.get(key);
  if (!v) {
    const s = DOWN[kind];
    v = Array.from({ length: VARIANTS }, () => render(c, down ? s : { ...s, knock: undefined, len: s.len * 0.6 },
      (down ? 1 : UP_SHIFT) * (1 + (Math.random() - 0.5) * 0.06), (down ? 0 : UP_DB) + (Math.random() - 0.5) * 2));
    bank.set(key, v);
  }
  return v;
}

/** a key going down or coming up; x: where it is on the board (your frame, +x your left), for its place in your ears */
export function keyClick(down: boolean, kind: Kind, x: number) {
  if (!clicksOn()) return;
  const c = audio();
  if (!c || !out) return;
  if (c.state === "suspended") void c.resume();
  const v = buffers(c, kind, down);
  const src = c.createBufferSource(); src.buffer = v[(Math.random() * v.length) | 0];
  src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.03;
  const g = c.createGain(); g.gain.value = (down ? GAIN.down : GAIN.up) * Math.pow(10, ((Math.random() - 0.5) * 2) / 20);
  const pan = c.createStereoPanner(); pan.pan.value = Math.max(-0.4, Math.min(0.4, (-x / 0.19) * 0.35));
  src.connect(g).connect(pan).connect(out);
  src.start();
  src.onended = () => { src.disconnect(); g.disconnect(); pan.disconnect(); };
}
