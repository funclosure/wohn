// A bell when a session needs you (FUN-165; the person, 12-13: "when you need me, can you make sounds, like wayside cafe").
// Wayside's order bell (wayside app/src/tap.ts `bell`): a small counter bell, two soft high notes, G6 then C7. A link
// Claude shows you (a slip at the bottom left, FUN-157) gets one note, quieter: it can wait. Once per new slip, never for
// what was already waiting when the page opened. While you look elsewhere the tab says so too.
// On or off is yours (your menu, "Bell"); this browser keeps it.

const PREF = "wohn.bell";
export const bellOn = () => localStorage.getItem(PREF) !== "off";
export function setBell(on: boolean) { localStorage.setItem(PREF, on ? "on" : "off"); }

let ctx: AudioContext | null = null;
// a browser lets a page sound only after you've touched it: make the audio then, so a later slip can ring
function wake() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
}
addEventListener("pointerdown", wake, true);
addEventListener("keydown", wake, true);

function ring(notes: readonly (readonly [number, number, number])[]) {
  if (!bellOn() || !ctx || ctx.state !== "running") return;
  const t0 = ctx.currentTime + 0.03;
  for (const [dt, f, peak] of notes) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f, t0 + dt);
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(peak, t0 + dt + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.9);
    o.connect(g).connect(ctx.destination);
    o.start(t0 + dt);
    o.stop(t0 + dt + 0.95);
  }
}

/** a session asks you something: the counter bell, and the tab if you're looking elsewhere */
export function askBell(name: string) {
  ring([[0, 1568, 0.09], [0.11, 2093, 0.07]]);
  markTab(`${name} needs you`);
}
/** Claude shows you something: one note, softer */
export function showBell(name: string) {
  ring([[0, 2093, 0.035]]);
  markTab(`${name} shows you something`);
}

/** a new session has come to the tray's edge (FUN-279): two soft low notes, rising, quieter than a question's bell */
export function arriveBell(name: string) {
  ring([[0, 1046.5, 0.03], [0.14, 1568, 0.022]]);
  markTab(`${name} is new`);
}
/** a new version of the room is out (FUN-166): the same soft note */
export function versionBell() {
  ring([[0, 2093, 0.035]]);
  markTab("New version of Wohn");
}

// ---------- the tab, while you look elsewhere ----------
let plain = "", marked = false;
const away = () => document.hidden || !document.hasFocus();
function markTab(text: string) {
  if (!away()) return;
  if (!marked) plain = document.title;
  marked = true;
  document.title = `● ${text} · ${plain}`;
}
function unmark() {
  if (!marked) return;
  marked = false;
  document.title = plain;
}
addEventListener("focus", unmark);
document.addEventListener("visibilitychange", () => { if (!document.hidden) unmark(); });
