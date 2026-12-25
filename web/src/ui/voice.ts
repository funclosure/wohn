// Voice mode (FUN-332, FUN-333; the person, 12-24: "send right away is the fact that making voice mode voice mode").
// Talk listens: on a touch screen the Talk pill is a microphone (a tap starts and a tap ends, or hold it and let go),
// with a small keyboard beside it that types instead, as Talk did; on a Mac, hold Space in the room (a quick tap leaves
// it on until the next). When it ends the words are written down and sent at once to whom Talk is turned to, shown in
// your line as they go; × while it listens, or while the words are being written down, throws them away. Nothing is
// sent if nothing was heard, or something failed; and never into a question or a permission that waits for an answer:
// the words then stay in your line, unsent, and a line says why (talk.ts).
// The reply to a spoken message is read aloud by itself (Listen's voice): the reply that ends the turn, its first part
// (about 600 letters to a sentence end), with "Go on" for the rest. One at a time; never over typing, a question being
// answered, or an open microphone, which is let go before anything is read. A tap on Talk cuts a reading short and
// listens. The pill says you're in voice mode, and its × leaves it. "Read replies aloud" in your menu turns the reading
// off. The session is told a message was spoken (the server's note), so it starts with a short, plain answer.
import { $, el, sessionOf } from "./common.ts";
import { canSpeak, speech, speaking, onSpeech, pressSpeak, tapSpeak, cancelSpeak, micSvg, refreshSpeech, speakBoxes, speakAlt, type Speaker } from "./speech.ts";
import { readAloud, stopListening, voiceReading, onReading, unlockPlayer, soundRefused, hearRefused, anyReading, toggleReading, readRate, nextReadRate } from "./listen.ts";
import { ICON } from "./chat/icons.ts";
import { speakClock } from "../speech-model.ts";

/** what talk.ts does for voice mode: send words spoken to whom Talk is turned to; open the line to type; whether your
 *  line holds a draft, and putting words into it */
export const voiceHooks = { say: (_w: string) => {}, type: () => {}, draft: () => false, write: (_w: string) => {},
  /** a spoken message went to `key` from somewhere else (a window's box): its turn followed from `from`, its reply read */
  follow: (_key: string, _from: number, _words: string) => {} };

// ---------- reading replies aloud: on unless turned off (your menu) ----------
const READ = "wohn.readAloud";
export const readAloudOn = () => localStorage.getItem(READ) !== "off";
export function setReadAloud(on: boolean) {
  localStorage.setItem(READ, on ? "on" : "off");
  if (!on) { queue = []; rest = null; if (voiceReading()) stopListening(); }
  paint();
}

// ---------- voice mode ----------
let on = false;
const answering = new Set<string>();                    // sessions a spoken message went to, whose reply is awaited
let queue: { key: string; text: string; part: "lead" | "first" | "rest"; at: number }[] = [];
const leads = new Map<string, string>();               // the first line read for each spoken turn, so the answer isn't read twice
/** how long a first line may wait (behind your typing, a question being answered) before it's no longer news */
const LEAD_KEEP_MS = 6000;
let rest: { key: string; text: string } | null = null;  // what's left of the last reply read, for "Go on"
let readingKey: string | null = null;
const name = (key: string) => sessionOf(key)?.name ?? "Claude";
// (stopped: the rest of that reply isn't read, its answer still to come included; voice mode stays on, and the next
// spoken message to it is read again: FUN-346)
const silenced = new Set<string>();
function silence(key: string) {
  silenced.add(key);
  queue = queue.filter((q) => q.key !== key);
  if (rest?.key === key) rest = null;
}

/** a spoken message went to `key`: voice mode, and its reply is awaited; what was still to be read from before is
 *  dropped, and a reading stops (a new message makes the old answer old: FUN-343) */
export function voiceSent(key: string) {
  on = true; answering.add(key); rest = null; queue = []; leads.delete(key);
  if (voiceReading()) stopListening();
  silenced.delete(key);                                  // (after the stop above, which silences what it stopped)
  paint();
}
/** the session's first words after a spoken message, read at once while it goes on working: short, its first
 *  sentence or two, nothing after it (FUN-343) */
export function voiceLead(key: string, text: string) {
  if (!on || !readAloudOn() || !text.trim() || !answering.has(key) || silenced.has(key)) return;
  // (once per turn, from the screen or the disk, whichever had it first)
  if (leads.has(key) || queue.some((q) => q.key === key && q.part === "lead")) return;
  queue.push({ key, text, part: "lead", at: Date.now() });
  paint(); pump();
}
/** the turn after a spoken message ended: its last reply, read aloud (or nothing, when there was none, or when it's
 *  the first line, already read) */
export function voiceReply(key: string, text: string) {
  answering.delete(key);
  // (the first line, read or still waiting to be: Codex and Pi only say the turn ended by going idle)
  const lead = leads.get(key) ?? queue.find((q) => q.key === key && q.part === "lead")?.text.trim(); leads.delete(key);
  // (the same words, as the screen drew them or as written: markdown, spaces and the like left out)
  const same = (a = "", b = "") => { const f = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); return !!f(a) && f(a) === f(b); };
  const stopped = silenced.delete(key);
  if (on && readAloudOn() && text.trim() && !same(text, lead) && !stopped) queue.push({ key, text, part: "first", at: Date.now() });
  paint(); pump();
}
/** leave voice mode: nothing more is read, and what's being read stops */
export function leaveVoice() {
  on = false; answering.clear(); queue = []; rest = null;
  if (voiceReading()) stopListening();
  paint();
}
export const voiceOn = () => on;

/** busy with something a reading mustn't talk over: typing (a field with words in it), answering a question */
function busy() {
  const a = document.activeElement as HTMLElement | null;
  if (a?.closest?.(".asks, .c-wait, .ask-card, #chat-dock")) return true;
  if (!a || !a.matches?.("input, textarea, [contenteditable]")) return false;
  const v = (a as HTMLInputElement).value ?? a.textContent ?? "";
  return v.trim().length > 0;
}
let pumpT = 0;
function pump() {
  clearTimeout(pumpT);
  // (one that waited five minutes isn't read any more; a first line, a few seconds: FUN-343)
  queue = queue.filter((q) => Date.now() - q.at < (q.part === "lead" ? LEAD_KEEP_MS : 5 * 60e3));
  if (!queue.length) return;
  if (voiceReading() || speaking() || busy()) { pumpT = window.setTimeout(pump, 1000); return; }
  const q = queue.shift()!;
  readingKey = q.key;
  if (q.part === "lead") leads.set(q.key, q.text.trim());
  readAloud(q.text, q.part, (how, more) => {
    readingKey = null;
    if (how === "stopped") silence(q.key);
    rest = how === "ended" && more && q.part !== "lead" ? { key: q.key, text: q.text } : null;
    paint(); pump();
  });
  paint();
}
onReading(() => paint());

// ---------- the voice line (FUN-346, FUN-348): pause and play, speed, close; over the message box, or under Talk's
// line, or in the pill. Esc closes first ----------
/** the session whose answer is still to be read after its first line was (the voice will speak again) */
const comingFrom = () => (on ? [...answering].find((k) => leads.has(k) && !silenced.has(k)) ?? null : null);
/** whether there's a voice to stop: a reading playing or on its way, or an answer to come after a first line */
export const voiceToStop = () => !!anyReading() || !!comingFrom() || queue.length > 0;
/** stop it: this reply, the answer still to come included; a Listen's reading too */
export function stopVoice() {
  const k = readingKey ?? comingFrom() ?? queue[0]?.key;
  if (k) silence(k);
  queue = [];
  stopListening();
  paint();
}
// (the bar: where the eyes are while a window is open or Talk's line is, both of which cover the room's pill. Laid over
// the page, just over the message box or the line, so it takes no room and moves nothing)
/** the three buttons, as icons (and the speed as its figure): one set on the bar, one in the pill */
function controls(cls: string) {
  const box = el("span", `vs-ctl ${cls}`);
  const b = (c: string) => { const x = el("button", `vs-b ${c}`) as HTMLButtonElement; x.type = "button"; box.append(x); return x; };
  const pp = b("vs-pp"), speed = b("vs-rate"), close = b("vs-x");
  close.innerHTML = ICON.close;
  pp.onclick = (e) => { e.stopPropagation(); toggleReading(); };
  speed.onclick = (e) => { e.stopPropagation(); nextReadRate(); };
  close.onclick = (e) => { e.stopPropagation(); stopVoice(); };
  // (pressed without taking the focus: Talk's line, which closes when its words lose it, stays open)
  for (const t of ["pointerdown", "mousedown"]) box.addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); });
  const label = (x: HTMLElement, t: string) => { if (x.title !== t) { x.title = t; x.setAttribute("aria-label", t); } };
  return {
    box,
    paint(reading: ReturnType<typeof anyReading>) {
      pp.hidden = speed.hidden = !reading;
      if (reading) {
        const p = reading.paused ? "play" : "pause";
        if (pp.dataset.is !== p) { pp.dataset.is = p; pp.innerHTML = p === "play" ? ICON.play : ICON.pause; }
        label(pp, p === "play" ? "Play" : "Pause");
        const r = readRate(), f = `${r}×`;
        if (speed.textContent !== f) speed.textContent = f;
        label(speed, `Speed ${f}`);
      }
      label(close, touchOnly() ? "Close" : "Close (Esc)");
    },
  };
}
const bar = el("div", "vstop"); bar.hidden = true;
const barWho = el("span", "vs-who"), barCtl = controls("vs-on-bar");
bar.append(barWho, barCtl.box);
for (const t of ["pointerdown", "mousedown"]) bar.addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); });
document.body.append(bar);
let barRaf = 0;
/** where the bar goes: just over the open window's message box (and over the cards shown just above it, on the
 *  phone), or just under Talk's line (over it are the messages sent from it) */
function barPlace(): { x: number; top?: number; bottom?: number } | null {
  const box = document.querySelector<HTMLElement>("#win.open .c-compose");
  if (box && box.offsetParent !== null) {
    const r = box.getBoundingClientRect();
    let top = r.top;
    const asks = document.querySelector<HTMLElement>("#asks");
    const a = asks?.getBoundingClientRect();              // (fixed, so no offsetParent: its size says it shows)
    const x = r.left + r.width / 2, half = bar.offsetWidth / 2 + 8;
    if (a && a.height > 0 && a.bottom > top - 40 && a.top < top && a.right > x - half && a.left < x + half) top = a.top;
    return { x, bottom: innerHeight - top + 8 };
  }
  const tag = document.querySelector<HTMLElement>("#say.open");
  if (!document.body.classList.contains("talking") || !tag) return null;
  const r = tag.getBoundingClientRect();
  return { x: r.left + r.width / 2, top: r.bottom + 8 };
}
function placeBar() {
  const at = bar.hidden ? null : barPlace();
  if (!at) { barRaf = 0; bar.style.visibility = "hidden"; return; }
  bar.style.visibility = "";
  bar.style.left = `${Math.round(at.x)}px`;
  bar.style.top = at.top !== undefined ? `${Math.round(at.top)}px` : "";
  bar.style.bottom = at.bottom !== undefined ? `${Math.round(at.bottom)}px` : "";
  barRaf = requestAnimationFrame(placeBar);             // (it follows the box as it grows, or the line as it moves)
}
/** what the voice line says: reading whose reply, paused, on its way, or an answer still to come */
function voiceWords(r: ReturnType<typeof anyReading>, coming: string | null) {
  const from = r?.voice ? name(readingKey ?? "") : null;
  if (r?.paused) return "Paused";
  if (r) return r.playing ? (from ? `Reading ${from}'s reply` : "Reading aloud") : from ? `Getting ${from}'s reply…` : "Getting it…";
  return coming ? `${name(coming)}'s answer will be read` : "";
}
/** the words keep the widest they've been while a reading lasts, so the line, centred, doesn't change its width and
 *  the buttons stay under the finger ("Reading aloud", then "Paused": FUN-348) */
const measure = document.createElement("canvas").getContext("2d")!;
function steady(words: HTMLElement, on: boolean) {
  if (!on) { if (words.dataset.w) { delete words.dataset.w; words.style.minWidth = ""; } return; }
  // (the words measured in their font, as they may be hidden just now (the pill behind Talk's line); and the padding
  // when the floor counts it: the pill's words are a button)
  const cs = getComputedStyle(words), pad = cs.boxSizing === "border-box" ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((a, k) => a + (parseFloat(cs[k as "paddingLeft"]) || 0), 0) : 0;
  measure.font = cs.font;
  const w = Math.ceil(measure.measureText(words.textContent ?? "").width + pad), was = Number(words.dataset.w || 0);
  // (a floor, not a basis: the line, placed fixed, takes its width from its content. Short of the screen less its
  // buttons, so a phone can still shorten the words)
  if (w > was) { words.dataset.w = String(w); words.style.minWidth = `min(${w}px, calc(100vw - 230px))`; }
}
function paintBar() {
  const r = anyReading(), coming = comingFrom();
  const show = !!(r || coming);
  const who = voiceWords(r, coming);
  barCtl.paint(r);
  if (barWho.textContent !== who) barWho.textContent = who;
  if (bar.hidden === show) bar.hidden = !show;
  steady(barWho, show);
  if (show && !barRaf) placeBar();
}
// (something nearer that Esc belongs to first: a recording, a list of names in a box, and what main.ts says is open
// (the picture viewer, ⌘K, a snapshot, the whiteboard up close: told from there, as importing them here would turn
// the page's modules round). Menus and cards hear Esc on the window, before this)
let open: () => boolean = () => false;
export const escFirstFor = (f: () => boolean) => { open = f; };
const nearer = () => speaking() || open() || !!document.querySelector(".mn-box.on, .t-at.on");
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.isComposing || !voiceToStop() || nearer()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  stopVoice();
}, true);

// ---------- Talk: the pill's microphone, and Space or right ⌥ held on a Mac ----------
// (a draft in your line: the words join it and wait for Send, so a half-written message never goes by itself: FUN-339)
const talker: Speaker = { key: "talk", mode: "send", words: (w) => (voiceHooks.draft() ? voiceHooks.write(w) : voiceHooks.say(w)) };
const touchOnly = () => document.documentElement.classList.contains("touch-only");

const hint = $("#keyHint");
const mic = el("button", "kh vt-mic"), micClock = el("span", "vt-clock");
mic.type = "button"; mic.innerHTML = micSvg(); mic.append(el("span", "vt-label", "Talk"), micClock);
const stateEl = el("button", "kh vt-state"); stateEl.type = "button";
const xB = el("button", "kh vt-x"); xB.type = "button"; xB.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>';
const pillCtl = controls("vs-in-pill");
const kbB = el("button", "kh vt-kb"); kbB.type = "button"; kbB.title = "Type instead"; kbB.setAttribute("aria-label", "Type instead");
kbB.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="5.5" width="15" height="9.5" rx="2"/><path d="M5.5 8.5h.01M8.5 8.5h.01M11.5 8.5h.01M14.5 8.5h.01M6.5 12h7"/></svg>';

mic.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); pressSpeak(talker, { on: mic }); });
// (iOS plays sound only from a tap, and the reply comes long after it: letting go unlocks the player for it: FUN-333)
mic.addEventListener("pointerup", () => unlockPlayer());
mic.addEventListener("contextmenu", (e) => e.preventDefault());
// (a keyboard's click, or VoiceOver's, which can't hold: it starts, the next one sends)
mic.addEventListener("click", (e) => { if (e.detail === 0) { unlockPlayer(); tapSpeak(talker); } });
kbB.onclick = () => voiceHooks.type();
xB.onclick = () => { if (speaking() && speech().owner === talker) cancelSpeak(); else leaveVoice(); };
stateEl.onclick = () => {
  if (soundRefused()) { hearRefused(); return; }
  if (voiceReading()) { toggleReading(); return; }      // (the words themselves: pause or play, as the button)
  if (rest) { const r = rest; rest = null; readingKey = r.key; readAloud(r.text, "rest", (how, more) => { readingKey = null; rest = how === "ended" && more ? r : null; paint(); }); paint(); }
};

/** Space held in the room (a Mac, or any keyboard): Talk, as the pill's microphone. True if it was taken */
export function voiceKey(e: KeyboardEvent): boolean {
  if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey || !canSpeak()) return false;
  const a = document.activeElement as HTMLElement | null;
  if (a && a !== document.body && a.matches?.("button, a, input, textarea, select, [contenteditable], [tabindex]")) return false;
  e.preventDefault();
  if (e.repeat) return true;
  unlockPlayer();
  pressSpeak(talker, { code: "Space" });
  return true;
}
// Right ⌥ held, anywhere: it types nothing by itself, so it works while writing. In a window, to its session through its
// message box; in the room, to whom Talk is turned to.
addEventListener("keydown", (e) => {
  if (!speakAlt(e) || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  if (e.repeat || speaking()) return;
  unlockPlayer();
  pressSpeak(boxSpeaker() ?? talker, { code: "AltRight" });
}, true);
/** the message box right ⌥ speaks into: the one being typed in, else the open window's */
function boxSpeaker(): Speaker | null {
  const a = document.activeElement, all = [...speakBoxes].filter((b) => b.el.isConnected && b.el.offsetParent !== null);
  const box = all.find((b) => a && b.el.contains(a)) ?? all.find((b) => b.el.closest("#win.open"));
  if (!box) return null;
  return { key: box.key, mode: box.hasDraft() ? "write" : "send", words: (w) => (box.hasDraft() ? box.write(w) : box.send(w)) };
}

function paint() {
  if (!mic.isConnected) hint.prepend(mic, stateEl, pillCtl.box, xB, kbB);   // (the pill's own buttons are drawn in menu.ts, which may come after)
  const can = canSpeak();
  hint.classList.toggle("can-speak", can);
  const s = speech(), mine = s.owner === talker && speaking();
  const ph = mine ? s.phase : "idle";
  const listening = ph === "holding" || ph === "latched";
  mic.hidden = !can || !touchOnly();
  kbB.hidden = !can || !touchOnly() || mine;
  mic.classList.toggle("speak-on", listening);
  mic.dataset.phase = ph;
  micClock.textContent = listening && s.startedAt ? speakClock(performance.now() - s.startedAt) : "";
  (mic.querySelector(".vt-label") as HTMLElement).textContent = ph === "hearing" ? "Writing…" : listening ? "" : "Talk";
  const toLine = voiceHooks.draft(), letGo = toLine ? "let go to add it to your line" : "let go to send";
  const mtitle = listening ? (ph === "holding" ? `Listening: ${letGo}` : "Listening: press again to send") : ph === "hearing" ? "Writing it down…" : "Talk: hold to speak, let go to send";
  if (mic.title !== mtitle) { mic.title = mtitle; mic.setAttribute("aria-label", mtitle); }
  // (what's going on, beside it: listening, writing it down, answering, reading; or that you're in voice mode)
  const reading = voiceReading();
  // (a phone: short, so the pill keeps clear of the buttons in the corners; the microphone itself shows the time)
  const t = touchOnly();
  let say = "";
  if (mine) say = t ? "" : ph === "hearing" ? "Writing it down…" : `Listening ${micClock.textContent} · ${ph === "holding" ? letGo : "press again to send"}${!toLine && soundRefused() ? " · then click to hear the reply" : ""}`;
  // (the browser refused sound: the reading is kept for the next click or key, FUN-343)
  else if (on && soundRefused() && (reading || answering.size)) say = t ? "Tap to hear it" : reading ? "Click anywhere to hear it" : `${name([...answering][0])} is answering · click anywhere to hear it`;
  else if (on && reading) say = t ? (reading === "paused" ? "Paused" : reading === "loading" ? "Getting it…" : "Reading") : voiceWords(anyReading(), null);
  else if (on && comingFrom()) say = t ? "Answer to come" : voiceWords(null, comingFrom());
  else if (on && rest) say = "Go on ›";
  else if (on && answering.size) say = t ? "Answering…" : `${name([...answering][0])} is answering…`;
  else if (on) say = t ? "Voice" : "Voice · hold right ⌥ to speak";
  const stitle = soundRefused() && on ? "The browser held the sound back: click to hear it" : reading ? (reading === "paused" ? "Play" : "Pause") : rest ? "Read the rest of the reply" : on ? "Voice mode: what you say with Talk is sent when you end, and the reply is read aloud" : "";
  if (stateEl.title !== stitle) stateEl.title = stitle;
  stateEl.hidden = !say;
  if (stateEl.textContent !== say) stateEl.textContent = say;
  stateEl.classList.toggle("vt-live", mine && listening);
  stateEl.disabled = !(on && (reading || rest || soundRefused()));
  paintBar();
  // (the pill's own: pause or play, speed, close, in voice mode while it reads or will; then its × is Close, and the
  // one that leaves voice mode waits till the reply is over)
  const ctl = on && !mine && !soundRefused() && (!!reading || !!comingFrom());
  pillCtl.box.hidden = !ctl;
  steady(stateEl, ctl);
  if (ctl) pillCtl.paint(reading ? anyReading() : null);
  xB.hidden = !(mine || on) || ctl;
  const xt = mine ? "Throw it away: nothing is sent" : "Leave voice mode";
  if (xB.title !== xt) { xB.title = xt; xB.setAttribute("aria-label", xt); }
  hint.classList.toggle("voice", on || mine);
}
onSpeech(paint);
/** the room changed (it may have gained or lost its speech key; names): drawn again */
export const refreshVoice = () => refreshSpeech();   // (which draws the pill too: onSpeech)
paint();
