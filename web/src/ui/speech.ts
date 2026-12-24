// Speaking to the room (FUN-332): one recording at a time, for whoever asked: Talk in voice mode (its words are sent
// when it ends: ui/voice.ts), or the microphone in a message box (its words go into the box and wait for Send). A press
// held is a hold, let go to end; a quick tap starts it and the next tap ends it; × (or Esc) drops it; it stops by itself
// at two minutes. The recording goes once to the room's server (/api/hear), which has it written down by the person's
// speech service and gives the words back; it's held in memory for that one request and kept nowhere.
// Offered only where the room has a speech key and the page may record (a secure context). Opening the microphone stops
// a reading (Listen), and the microphone is let go before anything is read again.
import { state, toast } from "./common.ts";
import { stopListening } from "./listen.ts";
import { speakStep, pickAudioType, SPEAK_BITS, SPEAK_SECONDS_MAX, TOO_SHORT_MS, type Phase, type SpeakEvent } from "../speech-model.ts";

/** who a recording is for: `send` (Talk, voice mode) or `write` (a message box); `words` takes what was heard */
export interface Speaker { key: string; mode: "send" | "write"; words(w: string): void }

let st: { phase: Phase; since: number } = { phase: "idle", since: 0 };
let owner: Speaker | null = null;
let gen = 0;                                             // bumped as a recording ends: a microphone that opens late is shut again
let opening = false;                                     // asked for, not yet answered (a permission prompt may be up)
let rec: { stream: MediaStream; recorder: MediaRecorder; chunks: Blob[]; type: string; t0: number; stopMeter: () => void } | null = null;
let hearing: AbortController | null = null;
let timers: number[] = [];
let letGo: (() => void) | null = null;
let level = 0;
const watchers = new Set<() => void>();

/** whether the room can hear here: it has a speech key, and this page may record */
export const canSpeak = () => !!(state.room as { voice?: boolean } | null)?.voice && globalThis.isSecureContext === true
  && typeof navigator.mediaDevices?.getUserMedia === "function" && typeof MediaRecorder !== "undefined";
/** where a recording is: its phase, for whom, since when it records, how loud */
export const speech = () => ({ phase: st.phase, owner, startedAt: rec?.t0 ?? 0, level, opening });
/** whether the microphone is open (held, or running after a tap) or its words are on their way */
export const speaking = () => st.phase !== "idle";
/** run `fn` as a recording moves along (to draw the buttons) */
export function onSpeech(fn: () => void) { watchers.add(fn); return () => watchers.delete(fn); }
const tell = () => { for (const f of watchers) f(); };
/** the room changed (it may have gained or lost its speech key): the microphones drawn again */
export const refreshSpeech = () => tell();
// (Esc while the microphone is open, or its words are on their way: dropped, before anything else hears the key)
addEventListener("keydown", (e) => { if (e.key === "Escape" && st.phase !== "idle") { e.preventDefault(); e.stopImmediatePropagation(); step("cancel"); } }, true);

/** a press on a microphone (a finger, or the key held): held, it ends when let go; a quick one leaves it on until the next */
export function pressSpeak(who: Speaker, via: "pointer" | "key") {
  const before = st.phase;
  step("press", who);
  if (before !== "idle" || st.phase !== "holding") return;
  const end = (e: Event) => {
    if (e.type === "keyup" && (e as KeyboardEvent).code !== "Space") return;
    if (e.type === "keyup") e.preventDefault();
    letGo?.();
    step("release");
  };
  const types = via === "key" ? ["keyup"] : ["pointerup", "pointercancel"];
  for (const t of types) addEventListener(t, end, true);
  addEventListener("blur", end);
  letGo = () => { for (const t of types) removeEventListener(t, end, true); removeEventListener("blur", end); letGo = null; };
}
/** a keyboard's click on a microphone button: it starts, and the next one ends */
export const tapSpeak = (who: Speaker) => step("tap", who);
/** ×, or Esc: what was recorded goes unheard, and words already on their way aren't waited for */
export const cancelSpeak = () => step("cancel");

function step(event: SpeakEvent, who: Speaker | null = owner) {
  const next = speakStep(st, event, performance.now());
  st = next.state;
  if (next.act === "start" && who) start(who);
  else if (next.act === "stop") stop();
  else if (next.act === "discard") discard();
  if (st.phase === "idle" || st.phase === "hearing") letGo?.();
  tell();
}

const TOLD = "wohn.speech.told";
async function start(who: Speaker) {
  owner = who;
  stopListening();                                       // (a reading stops as the microphone opens: FUN-333)
  if (!localStorage.getItem(TOLD)) { localStorage.setItem(TOLD, "1"); toast("What you say goes to ElevenLabs to be written down."); }
  const g = ++gen;
  opening = true; tell();
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    opening = false;
    if (g !== gen) return;
    st = { phase: "idle", since: 0 }; owner = null; letGo?.(); tell();
    const n = (e as Error).name;
    toast(n === "NotAllowedError" || n === "SecurityError" ? "The microphone isn't allowed: allow it for this page in the browser's settings, and try again"
      : n === "NotFoundError" ? "No microphone found" : `The microphone didn't open (${n || (e as Error).message})`);
    return;
  }
  opening = false;
  if (g !== gen || (st.phase !== "holding" && st.phase !== "latched")) { for (const t of stream.getTracks()) t.stop(); tell(); return; }
  const type = pickAudioType((x) => MediaRecorder.isTypeSupported?.(x) ?? false);
  let recorder: MediaRecorder;
  try { recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: SPEAK_BITS }); }
  catch { recorder = new MediaRecorder(stream); }
  rec = { stream, recorder, chunks: [], type: recorder.mimeType || type || "audio/mp4", t0: performance.now(), stopMeter: meter(stream) };
  const chunks = rec.chunks;
  recorder.addEventListener("dataavailable", (ev) => { if (ev.data?.size) chunks.push(ev.data); });
  recorder.start();
  timers.push(window.setTimeout(() => step("limit"), SPEAK_SECONDS_MAX * 1000), window.setInterval(tell, 250));
  tell();
}
function clearTimers() { for (const id of timers) { clearTimeout(id); clearInterval(id); } timers = []; }
/** the microphone let go: its tracks stop (the recording light goes out), and the level with them */
function close(r: NonNullable<typeof rec>) { for (const t of r.stream.getTracks()) t.stop(); r.stopMeter(); }

function stop() {
  clearTimers();
  const r = rec; rec = null;
  if (!r) {
    // (a hold that ended while the microphone was still being asked for runs on as a tap: the next press ends it)
    if (opening) st = { phase: "latched", since: performance.now() };
    else { st = { phase: "idle", since: 0 }; owner = null; }
    return;
  }
  const took = performance.now() - r.t0, who = owner, g = gen;
  r.recorder.addEventListener("stop", () => {
    close(r);
    const blob = new Blob(r.chunks, { type: r.type });
    if (g !== gen) return;
    if (took < TOO_SHORT_MS || !blob.size) { owner = null; step("heard"); toast(who?.mode === "send" ? "Too short to hear: nothing was sent" : "Too short to hear"); return; }
    void hear(blob, who, g);
  }, { once: true });
  r.recorder.stop();
}
function discard() {
  clearTimers();
  gen++;
  const r = rec; rec = null;
  if (r) { r.recorder.addEventListener("stop", () => close(r), { once: true }); try { r.recorder.stop(); } catch { close(r); } }
  hearing?.abort(); hearing = null;
  owner = null;
}

async function hear(blob: Blob, who: Speaker | null, g: number) {
  const c = new AbortController();
  hearing = c;
  try {
    const res = await fetch("/api/hear", { method: "POST", headers: { "content-type": blob.type.split(";")[0] }, body: blob, signal: c.signal });
    const b = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(b.error || `the room answered ${res.status}`);
    if (g !== gen) return;
    const words = typeof b.text === "string" ? b.text.trim() : "";
    if (!words) toast(who?.mode === "send" ? "Nothing heard: nothing was sent" : "Nothing heard");
    else if (who) { hearing = null; owner = null; st = { phase: "idle", since: 0 }; tell(); who.words(words); }
  } catch (e) {
    if (g === gen && (e as Error).name !== "AbortError") toast(`Couldn't write it down: ${(e as Error).message}${who?.mode === "send" ? " · nothing was sent" : ""}`);
  } finally {
    if (hearing === c) { hearing = null; owner = null; step("heard"); }
  }
}

/** how loud it hears you (0–1), for the buttons; quick to rise, slow to fall, so speech reads as one level */
function meter(stream: MediaStream) {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  let ctx: AudioContext;
  try { ctx = new Ctx(); void ctx.resume(); } catch { return () => {}; }
  const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize); let frame = 0;
  const tick = () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0; for (const v of buf) sum += v * v;
    level = Math.max(Math.min(1, Math.sqrt(sum / buf.length) * 6), level * 0.85);
    for (const e of document.querySelectorAll<HTMLElement>(".speak-on")) e.style.setProperty("--level", level.toFixed(3));
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(frame); level = 0; for (const e of document.querySelectorAll<HTMLElement>("[style*='--level']")) e.style.removeProperty("--level"); void ctx.close().catch(() => {}); };
}

const MIC = '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="7.4" y="2.6" width="5.2" height="9.4" rx="2.6"/><path d="M4.6 9.6a5.4 5.4 0 0 0 10.8 0M10 15v2.6"/></svg>';
export const micSvg = () => MIC;

/** the microphone in a message box: its words go into the box at the caret, to read, change and send */
export function micButton(who: Speaker, cls: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button"; b.className = cls + " speak-mic";
  b.innerHTML = MIC;
  b.addEventListener("pointerdown", (e) => { if (e.button !== 0 || b.disabled) return; e.preventDefault(); pressSpeak(who, "pointer"); });
  b.addEventListener("mousedown", (e) => e.preventDefault());               // (the caret stays in the words)
  b.addEventListener("contextmenu", (e) => e.preventDefault());             // (a long press is the hold, not a menu)
  b.addEventListener("click", (e) => { if (e.detail === 0) tapSpeak(who); }); // (Enter or Space on it: a tap)
  const paint = () => {
    const mine = owner?.key === who.key && speaking();
    const ph = mine ? st.phase : "idle";
    b.dataset.phase = ph;
    b.classList.toggle("speak-on", ph === "holding" || ph === "latched");
    b.hidden = !canSpeak();
    const label = ph === "hearing" ? "Writing it down…" : ph === "idle" ? "Speak: your words go into the box" : st.phase === "holding" ? "Listening: let go to end" : "Listening: tap to end";
    if (b.title !== label) { b.title = label; b.setAttribute("aria-label", label); }
    b.setAttribute("aria-pressed", String(ph === "holding" || ph === "latched"));
  };
  onSpeech(paint); paint();
  return b;
}
