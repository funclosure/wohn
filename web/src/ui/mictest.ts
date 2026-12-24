// Trying the microphone (FUN-332, the first step of speaking to the room): the smallest thing that records and gives
// the words back, for the person to try from their Home Screen icon before the rest is built on it. Does the
// microphone open there, does iOS ask once or each time, does it still work after the app is closed and opened again,
// after the phone is locked? The card says what it can see of that each time, and keeps the last tries.
// A tap on the button starts and a tap ends; held, it ends when let go. The recording goes to the room's server once
// (/api/hear), which has it written down and gives the words back; nothing is sent anywhere else, nothing is kept.
import "./mictest.css";
import { el, state } from "./common.ts";
import { stopListening } from "./listen.ts";

const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
const HOLD_MS = 300, MAX_S = 120, LOG = "wohn.mictest";
type Try = { at: number; home: boolean; perm: string; openMs: number | null; ok: boolean; said: string };

const card = el("div", "mt-card"); card.hidden = true;
card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Try the microphone");
const head = el("div", "mt-head"), x = el("button", "mt-x", "×");
x.type = "button"; x.ariaLabel = "Close"; x.onclick = () => toggleMicTest(false);
head.append(el("b", "", "Try the microphone"), x);
const where = el("div", "mt-where");
const note = el("div", "mt-note", "What you say goes to ElevenLabs to be written down. Nothing is sent by itself.");
const btn = el("button", "mt-btn"); btn.type = "button"; btn.ariaLabel = "Speak";
btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>`;
const clock = el("div", "mt-clock"), meterBar = el("div", "mt-meter"), meterFill = el("i");
meterBar.append(meterFill);
const status = el("div", "mt-status", "Tap to speak, tap again to end. Or hold it."), said = el("div", "mt-said");
const logEl = el("div", "mt-log");
card.append(head, where, note, btn, clock, meterBar, status, said, logEl);
document.body.append(card);

let phase: "idle" | "opening" | "on" | "hearing" = "idle", latched = false, pressedAt = 0;
let rec: { stream: MediaStream; r: MediaRecorder; chunks: Blob[]; type: string; t0: number; stopMeter: () => void } | null = null;
let openMs: number | null = null, perm = "?", timer = 0, tick = 0;

const home = () => !!(navigator as { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
async function permState() {
  try { return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state; } catch { return "unknown"; }
}
const tries = (): Try[] => { try { return JSON.parse(localStorage.getItem(LOG) ?? "[]"); } catch { return []; } };
function remember(t: Try) { localStorage.setItem(LOG, JSON.stringify([t, ...tries()].slice(0, 8))); drawLog(); }
function drawLog() {
  const ts = tries();
  logEl.replaceChildren(...(ts.length ? [el("div", "mt-log-h", "Last tries")] : []), ...ts.map((t) => {
    const d = new Date(t.at), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
    return el("div", "mt-log-row", `${hm} · ${t.home ? "Home Screen" : "browser"} · asked: ${t.perm} · opened ${t.openMs == null ? "–" : t.openMs + " ms"} · ${t.ok ? "✓ " + t.said.slice(0, 40) : "✗ " + t.said.slice(0, 60)}`);
  }));
}
async function drawWhere() {
  perm = await permState();
  where.textContent = `${home() ? "From the Home Screen" : "In the browser"} · microphone permission: ${perm}`;
}

export const micTestOpen = () => !card.hidden;
export function toggleMicTest(on = card.hidden) {
  if (!on) { cancel(); card.hidden = true; return; }
  card.hidden = false; said.textContent = ""; status.textContent = "Tap to speak, tap again to end. Or hold it.";
  void drawWhere(); drawLog();
}
/** the room can hear: only then is it offered (the menu's row) */
export const canTryMic = () => !!(state.room as { voice?: boolean } | null)?.voice && isSecureContext && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

btn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (phase === "idle") { pressedAt = performance.now(); latched = false; void start(); const up = () => { removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); if (performance.now() - pressedAt < HOLD_MS) latched = true; else stop(); }; addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true); }
  else if (phase === "on" || phase === "opening") { if (latched) stop(); }
});
btn.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (!card.hidden && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (phase === "idle") toggleMicTest(false); else cancel(); } }, true);

async function start() {
  stopListening();                                            // (the microphone opening stops a reading: FUN-333)
  phase = "opening"; paint(); said.textContent = "";
  const t = performance.now();
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    const n = (e as Error).name;
    const why = n === "NotAllowedError" || n === "SecurityError" ? "The microphone wasn't allowed." : n === "NotFoundError" ? "No microphone found." : `The microphone didn't open (${n}).`;
    phase = "idle"; paint(); status.textContent = why;
    remember({ at: Date.now(), home: home(), perm: await permState(), openMs: null, ok: false, said: why });
    void drawWhere(); return;
  }
  openMs = Math.round(performance.now() - t);
  if (phase !== "opening") { for (const k of stream.getTracks()) k.stop(); return; }   // (cancelled while it opened)
  const type = TYPES.find((x) => MediaRecorder.isTypeSupported?.(x)) ?? "";
  let r: MediaRecorder;
  try { r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 }); } catch { r = new MediaRecorder(stream); }
  rec = { stream, r, chunks: [], type: r.mimeType || type || "audio/mp4", t0: performance.now(), stopMeter: meter(stream) };
  const chunks = rec.chunks;
  r.addEventListener("dataavailable", (ev) => { if (ev.data?.size) chunks.push(ev.data); });
  r.start();
  phase = "on"; paint();
  timer = window.setTimeout(stop, MAX_S * 1000);
  tick = window.setInterval(paint, 250);
  // (a hold that ended while the microphone was still opening: it runs on as a tap)
  if (!latched && performance.now() - pressedAt >= HOLD_MS && !pointerHeld) latched = true;
}
let pointerHeld = false;
addEventListener("pointerdown", () => { pointerHeld = true; }, true);
addEventListener("pointerup", () => { pointerHeld = false; }, true);

function end(r: NonNullable<typeof rec>) { for (const k of r.stream.getTracks()) k.stop(); r.stopMeter(); clearTimeout(timer); clearInterval(tick); }
function stop() {
  if (phase === "opening") { phase = "idle"; paint(); return; }
  const r = rec; if (!r || phase !== "on") return;
  rec = null; phase = "hearing"; paint();
  const took = performance.now() - r.t0;
  r.r.addEventListener("stop", () => {
    end(r);
    const blob = new Blob(r.chunks, { type: r.type });
    if (took < 500 || !blob.size) { phase = "idle"; paint(); status.textContent = "Too short: hold it, or tap, speak, and tap again."; return; }
    void send(blob, Math.round(took / 100) / 10);
  }, { once: true });
  r.r.stop();
}
function cancel() {
  const r = rec; rec = null;
  if (r) { r.r.addEventListener("stop", () => end(r), { once: true }); try { r.r.stop(); } catch { end(r); } }
  if (phase !== "idle") { phase = "idle"; paint(); status.textContent = "Dropped."; }
}
async function send(blob: Blob, secs: number) {
  const kb = Math.max(1, Math.round(blob.size / 1024));
  status.textContent = `Writing it down… (${secs} s, ${kb} KB, ${blob.type.split(";")[0]})`;
  try {
    const res = await fetch("/api/hear", { method: "POST", headers: { "content-type": blob.type.split(";")[0] }, body: blob });
    const b = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(b.error || res.statusText);
    said.textContent = b.text || "(nothing heard)";
    status.textContent = `${secs} s heard in ${((b.ms ?? 0) / 1000).toFixed(1)} s${b.language ? " · " + b.language : ""}`;
    remember({ at: Date.now(), home: home(), perm, openMs, ok: true, said: b.text || "(nothing)" });
  } catch (e) {
    status.textContent = String((e as Error).message ?? e);
    remember({ at: Date.now(), home: home(), perm, openMs, ok: false, said: String((e as Error).message ?? e) });
  }
  phase = "idle"; paint(); void drawWhere();
}

function paint() {
  card.dataset.phase = phase;
  btn.setAttribute("aria-pressed", String(phase === "on"));
  btn.ariaLabel = phase === "on" ? "End" : "Speak";
  if (phase === "opening") status.textContent = "Opening the microphone…";
  if (phase === "on") status.textContent = latched ? "Listening. Tap to end." : "Listening. Let go to end.";
  const s = rec ? Math.floor((performance.now() - rec.t0) / 1000) : 0;
  clock.textContent = phase === "on" ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "";
}
/** how loud it hears you, as the bar under the button */
function meter(stream: MediaStream) {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  let ctx: AudioContext; try { ctx = new Ctx(); void ctx.resume(); } catch { return () => {}; }
  const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize); let level = 0, frame = 0;
  const step = () => { an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; level = Math.max(Math.min(1, Math.sqrt(sum / buf.length) * 6), level * 0.85); meterFill.style.width = `${Math.round(level * 100)}%`; frame = requestAnimationFrame(step); };
  frame = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(frame); meterFill.style.width = "0"; void ctx.close().catch(() => {}); };
}
