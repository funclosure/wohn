// Listen (FUN-333, hearing the reply): on any reply, in a window and in the room's chat card, a button that has it read
// aloud, whole (its prose: the server leaves out code, tables, paths and the like), in the reply's own language, by
// the voice the person picked (`wohn setup reader`). Again pauses; again goes on. One thing reads at a time: another
// Listen stops this one, and so does opening the microphone (stopListening). Only where the room has a speech key.
// iOS plays sound only from a tap, so the tap that asks plays a moment of silence on the one player there is, and the
// reading itself follows on that same player once the server has it ready (POST /api/speak, then GET its id).
import { el, state, toast } from "./common.ts";
import "./listen.css";

const SPEAKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z"/><path class="l-wave" d="M13.5 7.2a3.8 3.8 0 0 1 0 5.6M15.6 5a7 7 0 0 1 0 10"/><path class="l-pause" d="M13 6.5v7M16.5 6.5v7"/></svg>';

const player = new Audio();
player.preload = "auto";
// ---------- speed (FUN-348): 1×, 1.25×, 1.5×, the player's own rate (the voice's pitch kept), remembered ----------
const RATE = "wohn.readRate", RATES = [1, 1.25, 1.5];
let rate = RATES.includes(Number(localStorage.getItem(RATE))) ? Number(localStorage.getItem(RATE)) : 1;
// (a new reading on the player starts at its default rate, so both are set)
const setPlayerRate = () => { player.defaultPlaybackRate = rate; player.playbackRate = rate; };
// (faster without the voice going higher: Safari's own name for it as well)
player.preservesPitch = true;
(player as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
setPlayerRate();
player.addEventListener("loadedmetadata", () => { if (player.playbackRate !== rate) setPlayerRate(); });
/** how fast it reads */
export const readRate = () => rate;
/** the next speed, round: 1×, 1.25×, 1.5×; at once on what's being read too */
export function nextReadRate() {
  rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
  localStorage.setItem(RATE, String(rate));
  setPlayerRate();
  tell();
}
// (btn null: voice mode reading a reply by itself, ui/voice.ts; `done` hears how it ended)
type Done = (how: "ended" | "stopped" | "failed", more: boolean) => void;
// (paused: by the person, Pause on the voice line or the Listen button, or a quick tap of right ⌥; kept even while the
// reading is still on its way, so it doesn't start by itself: FUN-348)
let cur: { btn: HTMLElement | null; gen: number; done?: Done; more?: boolean; paused?: boolean } | null = null, gen = 0;

/** a moment of silence, as a WAV, to unlock the player in the tap (iOS) */
const silence = (() => {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), s = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
})();

/** whether the room can read aloud (it has a speech key) */
export const canListen = () => !!(state.room as { voice?: boolean } | null)?.voice;

function paint(btn: HTMLElement | null, st: "" | "loading" | "playing" | "paused", why = "") {
  tell();
  if (!btn) return;
  btn.dataset.st = st;
  const label = st === "playing" ? "Pause" : st === "paused" ? "Go on" : st === "loading" ? "Getting it…" : "Listen";
  btn.querySelector(".l-label")!.textContent = label;
  btn.title = why || (st === "playing" ? "Pause the reading" : st === "paused" ? "Go on reading" : "Read this reply aloud");
  btn.setAttribute("aria-label", btn.title);
}

/** stop whatever is being read (another Listen, or the microphone opening) */
export function stopListening() {
  gen++;
  clearTimeout(pausedT);
  player.pause();
  const was = cur;
  cur = null;
  if (was) { paint(was.btn, ""); was.done?.("stopped", false); }
}
/** a reading's end, told to whoever asked for it */
function ended(how: "ended" | "failed", why = "") {
  clearTimeout(pausedT);
  const was = cur;
  cur = null;
  if (!was) return;
  paint(was.btn, "", why);
  was.done?.(how, how === "ended" && !!was.more);
}
// (voice mode watches what's read: ui/voice.ts)
const watchers = new Set<() => void>();
export function onReading(fn: () => void) { watchers.add(fn); }
function tell() { for (const f of watchers) f(); }
const playing = () => player.src !== silence && !player.paused;
/** anything being read: voice mode's reading or a Listen's; whether it plays yet, or is paused (FUN-346, FUN-348) */
export const anyReading = () => (cur ? { voice: !cur.btn, playing: !cur.paused && playing(), paused: !!cur.paused } : null);
/** voice mode reading a reply by itself (not a Listen button): playing, paused, or still being fetched */
export const voiceReading = () => (cur && !cur.btn ? (cur.paused ? "paused" : playing() ? "playing" : "loading") : null);

// ---------- pause and play (FUN-348): from the same place; paused ten minutes, it closes by itself ----------
const PAUSED_MAX_MS = 10 * 60e3;
let pausedT = 0;
function pausedNow() {
  clearTimeout(pausedT);
  pausedT = window.setTimeout(() => { if (cur?.paused) stopListening(); }, PAUSED_MAX_MS);
}
/** pause what's being read (or, still on its way, keep it from starting) */
export function pauseReading() {
  if (!cur || cur.paused) return;
  cur.paused = true;
  if (player.src !== silence) player.pause();
  pausedNow();
  paint(cur.btn, "paused");
}
/** go on from where it was paused (or start it, if it came while paused) */
export function playReading() {
  if (!cur?.paused) return;
  cur.paused = false;
  clearTimeout(pausedT);
  if (player.src === silence) { paint(cur.btn, "loading"); return; }   // (still on its way: it plays when it comes)
  const mine = cur;
  void player.play().then(() => heard(), (e) => { if (cur === mine && !refusedBy(e, "reading")) ended("failed", "This browser wouldn't play it: try again"); });
}
/** pause, or play if paused */
export const toggleReading = () => (cur?.paused ? playReading() : pauseReading());

/** in a tap that will want sound later (Talk, in voice mode): a moment of silence on the one player, so iOS lets it
 *  play the reply when it comes, long after the tap. Nothing if something is being read. */
export function unlockPlayer() {
  if (cur) return;
  player.src = silence; void player.play().then(() => heard(), (e) => refusedBy(e, "unlock"));
}

// ---------- sound refused (FUN-343): a page just loaded, with only right ⌥ pressed, isn't yet allowed sound by Chrome ----------
// (a modifier key alone doesn't count as the person doing something). The reading is kept, voice mode says so, and the
// next click or key plays it.
let refused = false;
/** whether the browser refused sound and is waiting for a click or a key */
export const soundRefused = () => refused;
// (said in a note as well as on the voice line: that line is hidden while Talk's line is open on a Mac)
function refusedBy(e: unknown, what: "unlock" | "reading") {
  if ((e as { name?: string })?.name !== "NotAllowedError") return false;
  if (!refused) { refused = true; for (const t of ["pointerup", "keydown", "touchend"]) addEventListener(t, retry, true); }
  toast(what === "reading" ? "The browser held the sound back: click anywhere to hear the reply" : "The browser holds sound back until you click in the page: click once to hear the reply");
  tell();
  return true;
}
function heard() {
  if (!refused) return;
  refused = false;
  for (const t of ["pointerup", "keydown", "touchend"]) removeEventListener(t, retry, true);
  tell();
}
/** the click or key the browser waited for: what was kept is played (or the player unlocked, with nothing yet to read) */
export function hearRefused() {
  if (!refused) return;
  if (cur && !cur.btn && player.src !== silence) void player.play().then(heard, () => {});
  else if (!cur) { player.src = silence; void player.play().then(heard, () => {}); }
  else heard();   // (a Listen of its own took the player: it was a click, so sound is allowed)
}
function retry(e: Event) {
  // (Esc stops; the voice line's own button and a Listen button play by themselves)
  if (e instanceof KeyboardEvent && (e.key === "Escape" || ["Alt", "Shift", "Control", "Meta"].includes(e.key))) return;
  if ((e.target as Element | null)?.closest?.(".vt-state, .listen")) return;
  hearRefused();
}

/** voice mode (FUN-333): a reply read by itself, its first part (about 600 letters to a sentence end) or the rest
 *  after it; `done` hears how it ended, and whether there's more to read */
export function readAloud(text: string, part: "lead" | "first" | "rest", done: Done) {
  stopListening();
  const mine: NonNullable<typeof cur> = { btn: null, gen: ++gen, done };
  cur = mine;
  tell();
  void (async () => {
    let id = "";
    try {
      const r = await fetch("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, part }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || `the room answered ${r.status}`);
      id = b.id; mine.more = !!b.more;
    } catch { if (cur === mine) ended("failed"); return; }
    if (cur !== mine || mine.gen !== gen) return;
    player.src = `/api/speak/${id}`;
    if (mine.paused) { tell(); return; }                   // (paused while it came: it waits for Play)
    // (refused, a page with no click or key in it yet: kept, and played at the next one)
    void player.play().then(() => heard(), (e) => { if (cur === mine && !refusedBy(e, "reading")) ended("failed"); });
  })();
}

player.addEventListener("playing", () => { if (cur && player.src !== silence) { cur.paused = false; clearTimeout(pausedT); paint(cur.btn, "playing"); } });
// (paused from outside the page too: the system's own media keys, a call coming in)
player.addEventListener("pause", () => { if (cur && player.src !== silence && !player.ended && !cur.paused) { cur.paused = true; pausedNow(); paint(cur.btn, "paused"); } });
player.addEventListener("ended", () => { if (cur && player.src !== silence) ended("ended"); });
player.addEventListener("error", () => { if (cur && player.src !== silence) ended("failed", "The reading didn't play: try again"); });

async function toggle(btn: HTMLElement, text: string) {
  if (cur?.btn === btn) {
    if (cur.paused) { playReading(); return; }
    if (btn.dataset.st === "playing") { pauseReading(); return; }
    stopListening(); return;                                  // (getting it: a second tap lets it go)
  }
  stopListening();
  const mine: NonNullable<typeof cur> = { btn, gen: ++gen };
  cur = mine;
  paint(btn, "loading");
  player.src = silence; void player.play().catch(() => {});  // (in the tap: iOS lets this player play later)
  let id = "";
  try {
    const r = await fetch("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error || `the room answered ${r.status}`);
    id = b.id;
  } catch (e) {
    if (cur === mine) ended("failed", String((e as Error).message || e));
    return;
  }
  if (cur !== mine || mine.gen !== gen) return;
  player.src = `/api/speak/${id}`;
  if (mine.paused) { tell(); return; }
  void player.play().catch(() => { if (cur === mine) ended("failed", "This browser wouldn't play it: tap Listen again"); });
}

/** a Listen button for a reply (its text when tapped); icon only for the room's small card */
export function listenBtn(text: () => string, cls = "", small = false): HTMLElement {
  const b = el("button", `listen${small ? " small" : ""}${cls ? " " + cls : ""}`);
  (b as HTMLButtonElement).type = "button";
  b.innerHTML = SPEAKER;
  b.append(el("span", "l-label"));
  paint(b, "");
  b.hidden = !canListen();
  b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); void toggle(b, text()); });
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  return b;
}
