// Listen (FUN-333, hearing the reply): on any reply, in a window and in the room's chat card, a button that has it read
// aloud, whole (its prose: the server leaves out code, tables, paths and the like), in the reply's own language, by
// the voice the person picked (`wohn setup reader`). Again pauses; again goes on. One thing reads at a time: another
// Listen stops this one, and so does opening the microphone (stopListening). Only where the room has a speech key.
// iOS plays sound only from a tap, so the tap that asks plays a moment of silence on the one player there is, and the
// reading itself follows on that same player once the server has it ready (POST /api/speak, then GET its id).
import { el, state } from "./common.ts";
import "./listen.css";

const SPEAKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z"/><path class="l-wave" d="M13.5 7.2a3.8 3.8 0 0 1 0 5.6M15.6 5a7 7 0 0 1 0 10"/><path class="l-pause" d="M13 6.5v7M16.5 6.5v7"/></svg>';

const player = new Audio();
player.preload = "auto";
let cur: { btn: HTMLElement; gen: number } | null = null, gen = 0;

/** a moment of silence, as a WAV, to unlock the player in the tap (iOS) */
const silence = (() => {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), s = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
})();

/** whether the room can read aloud (it has a speech key) */
export const canListen = () => !!(state.room as { voice?: boolean } | null)?.voice;

function paint(btn: HTMLElement, st: "" | "loading" | "playing" | "paused", why = "") {
  btn.dataset.st = st;
  const label = st === "playing" ? "Pause" : st === "paused" ? "Go on" : st === "loading" ? "Getting it…" : "Listen";
  btn.querySelector(".l-label")!.textContent = label;
  btn.title = why || (st === "playing" ? "Pause the reading" : st === "paused" ? "Go on reading" : "Read this reply aloud");
  btn.setAttribute("aria-label", btn.title);
}

/** stop whatever is being read (another Listen, or the microphone opening) */
export function stopListening() {
  gen++;
  player.pause();
  if (cur) paint(cur.btn, "");
  cur = null;
}

player.addEventListener("playing", () => { if (cur && player.src !== silence) paint(cur.btn, "playing"); });
player.addEventListener("pause", () => { if (cur && player.src !== silence && !player.ended) paint(cur.btn, "paused"); });
player.addEventListener("ended", () => { if (cur && player.src !== silence) { paint(cur.btn, ""); cur = null; } });
player.addEventListener("error", () => { if (cur && player.src !== silence) { paint(cur.btn, "", "The reading didn't play: try again"); cur = null; } });

async function toggle(btn: HTMLElement, text: string) {
  if (cur?.btn === btn) {
    if (btn.dataset.st === "playing") { player.pause(); return; }
    if (btn.dataset.st === "paused") { void player.play().catch(() => {}); return; }
    stopListening(); return;                                  // (getting it: a second tap lets it go)
  }
  stopListening();
  const mine = { btn, gen: ++gen };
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
    if (cur === mine) { paint(btn, "", String((e as Error).message || e)); cur = null; }
    return;
  }
  if (cur !== mine || mine.gen !== gen) return;
  player.src = `/api/speak/${id}`;
  void player.play().catch(() => { if (cur === mine) { paint(btn, "", "This browser wouldn't play it: tap Listen again"); cur = null; } });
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
