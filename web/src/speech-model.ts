// The pure parts of speaking to the room (FUN-332, ui/speech.ts): how a press, a release, × and the time limit move a
// recording along, which kind of recording a browser makes, and where heard words go among the words already typed.

/** the longest one recording runs before it stops by itself, and the words so far are heard */
export const SPEAK_SECONDS_MAX = 120;
/** the bit rate speech is recorded at */
export const SPEAK_BITS = 48_000;
/** a press let go sooner than this was no hold: nothing is recorded, and it says to hold (FUN-339) */
export const HOLD_MS = 300;
/** a recording shorter than this holds nothing to hear, and is dropped without asking the server */
export const TOO_SHORT_MS = 500;

/** the recording kinds to ask a browser for, best first: Opus in WebM (Chrome, Firefox), AAC in MP4 (Safari), Opus in Ogg */
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
export const pickAudioType = (supports: (t: string) => boolean) => AUDIO_TYPES.find((t) => supports(t)) ?? "";

export type Phase = "idle" | "holding" | "latched" | "hearing";
export type Step = { state: { phase: Phase; since: number }; act: "start" | "stop" | "discard" | null; short?: true };
export type SpeakEvent = "press" | "release" | "tap" | "cancel" | "limit" | "heard";

/**
 * One step of a recording. `holding`: pressed and still held; `latched`: started by a keyboard's click on the button
 * (or VoiceOver's), which can't hold, so the next one stops it; `hearing`: the words are on their way. Events: `press`
 * and `release` (a finger, or a key held), `tap` (a keyboard's click on the button), `cancel` (×, Esc, a finger slid
 * off, the window left), `limit` (the time ran out), `heard` (the words came back, or failed to). A press let go
 * within HOLD_MS was no hold (FUN-339: "tapping again to stop felt weird"): dropped, and `short` says so.
 */
export function speakStep(state: { phase: Phase; since: number }, event: SpeakEvent, now: number): Step {
  const { phase } = state;
  const to = (next: Phase, act: Step["act"] = null): Step => ({ state: { phase: next, since: next === phase ? state.since : now }, act });
  if (event === "cancel") return phase === "idle" ? to("idle") : to("idle", "discard");
  if (phase === "idle") return event === "press" ? to("holding", "start") : event === "tap" ? to("latched", "start") : to("idle");
  if (phase === "holding") {
    if (event === "release") return now - state.since < HOLD_MS ? { ...to("idle", "discard"), short: true } : to("hearing", "stop");
    if (event === "tap" || event === "limit") return to("hearing", "stop");
    return to("holding");
  }
  if (phase === "latched") return event === "press" || event === "tap" || event === "limit" ? to("hearing", "stop") : to("latched");
  return event === "heard" ? to("idle") : to("hearing");
}

const WIDE_PUNCT = /[　-〿＀-￯]/u;                       // 。，、「」 and full-width forms
const CJK = /[⺀-⿿぀-鿿가-힯豈-﫿]/u;
const CLOSERS = /[,.;:!?%)\]}”’]/u;
const OPENERS = /[([{“‘]/u;
/** what goes between two characters where heard words meet typed ones: a space, or nothing (none inside Chinese) */
function gap(a?: string, b?: string) {
  if (!a || !b || /\s/u.test(a) || /\s/u.test(b)) return "";
  if (WIDE_PUNCT.test(a) || WIDE_PUNCT.test(b)) return "";
  if (CJK.test(a) && CJK.test(b)) return "";
  if (CLOSERS.test(b) || OPENERS.test(a)) return "";
  return " ";
}

/** heard words put into a box at its selection (`start`, `end`), replacing what's selected: the new text, and the
 *  caret after the words */
export function insertWords(value: string, start: number | null, end: number | null, words: string): { value: string; caret: number } {
  const said = String(words ?? "").trim(), text = String(value ?? "");
  const from = Math.max(0, Math.min(start ?? text.length, text.length));
  const to = Math.max(from, Math.min(end ?? from, text.length));
  if (!said) return { value: text, caret: to };
  const before = text.slice(0, from), after = text.slice(to);
  const lead = gap(before.at(-1), said[0]), tail = gap(said.at(-1), after[0]);
  return { value: before + lead + said + tail + after, caret: before.length + lead.length + said.length };
}

/** how long a recording has run, as a clock: 0:07, 1:52 */
export function speakClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
