// Answering a Claude Code session's dialog from the room (FUN-244: moved from server/sessions.ts, unchanged but for
// pickOne, the one-choice answer, taken out of answer() so it can be tested as the others are). Its screen is reached
// by attaching (a background session) or through its terminal's pane (Rex, Herdr: server/hosts.ts), read with
// server/screen.ts, and answered with keys as Claude Code takes them.
import { paneOf, PANE_PACE, type Pane } from "../../hosts.ts";
import { openAttach } from "./attach.ts";
import { dialogOf, promptOf, sameChoice, norm } from "./dialog.ts";
import { DRAW_MS } from "./talk.ts";
import { hintOf } from "./find.ts";
import { queued } from "../queue.ts";
import type { Session, Dialog } from "../types.ts";

// ---------- answering a dialog: its screen, then one key (server/screen.ts) ----------
// Two ways in. A background session: attach to it (`claude attach`) and read its screen as it draws. A session in a
// terminal app's pane: that app's own command reads the pane's screen and presses keys in it (FUN-162: Rex, as an earlier hub app
// does; FUN-242: Herdr; server/hosts.ts); the pane is the one whose program is this session's process.
/** a session's screen: read it, press a key (a digit, or up / down / enter / tab), type words */
export interface Term { read(): Promise<string[]>; key(k: string): Promise<void>; text(t: string): Promise<void> }
/** Its screen (a background session attached; else its terminal's pane), read until it's drawn: a dialog, or its prompt
 *  with none (FUN-299: a busy Mac draws late; given 3.5 s, a dialog not drawn yet read as none). Then `then` with the
 *  dialog; the pane let go after. Not drawn in `ms`: said so, nothing pressed. */
async function withTerm<R>(s: Session, then: (d: Dialog | null, term: Term) => Promise<R>, ms = DRAW_MS, lenient = false): Promise<R> {
  const term = await terminalFor(s);
  if (!term) throw new Error(`Wohn can't reach its pane: answer it in ${s.host ?? "its terminal"}`);
  const pace = term.pace ?? PANE_PACE;
  try {
    let d: Dialog | null = null, drawn = false;
    if (pace.first) await Bun.sleep(pace.first);
    for (const t0 = Date.now(); Date.now() - t0 < ms; await Bun.sleep(pace.every)) {
      const sc = await term.read();
      if ((d = dialogOf(sc))) { drawn = true; break; }
      if (promptOf(sc) !== null) { drawn = true; break; }
    }
    // (only reading what it asks, `lenient`: a screen that isn't one of these is read as no dialog, as before)
    if (!drawn && !lenient) throw new Error("couldn't reach it: its screen didn't come up in time");
    // (a dialog: let it finish drawing; its prompt: a moment for a question that's drawing just now)
    if (pace.settle) { await Bun.sleep(pace.settle); d = dialogOf(await term.read()) ?? d; }
    return await then(d, term);
  } finally { term.close?.(); }
}

/** the pane its screen is in, opened for the purpose: a background session attached (claude-bg), else its terminal
 *  app's (Rex, Herdr); null if Wohn can't reach one */
async function terminalFor(s: Session): Promise<Pane | null> {
  return s.kind === "background" && s.id ? openAttach(s.id) : paneOfSession(s);
}

// ---------- the pane an interactive session runs in (server/hosts.ts: Rex, Herdr) ----------
/** the pane of the terminal app a session runs in, to read and press keys in; null if Wohn can't reach one */
export async function paneOfSession(s: Session): Promise<Pane | null> {
  if (s.kind === "background") return null;
  return paneOf(s.pid, hintOf(s.pid));
}

/** the dialog a session waits on, from its screen (a background session's, or its terminal pane's) */
export function dialog(s: Session): Promise<Dialog | null> {
  return queued(s, () => withTerm(s, async (d) => d, DRAW_MS, true));
}
/** Answer the dialog with its choice number `n`, if the choice there is still `label` (the dialog may have moved on
 *  since the page read it). One key, the number: that picks it at once (server/screen.ts). A question in parts goes
 *  on to its next part (or the review of the answers): that comes back as `next`, for the page to show. */
/** put aside the dialog its screen shows (Esc: a question goes unanswered, a permission prompt is a no), so the session
 *  takes a line again: "Skip the question and send" (docs/45-wohn-ask.md) */
export function dismiss(s: Session): Promise<{ ok: boolean; error?: string }> {
  return queued(s, () => withTerm(s, async (d, term) => {
    if (!d) return { ok: true };                                  // (nothing on its screen now: nothing to put aside)
    await term.key("escape");
    return (await waitFor(term, (x) => !x, 1500)) ? { ok: false, error: "its question is still on its screen" } : { ok: true };
  }));
}
export function answer(s: Session, n: number, label: string): Promise<{ ok: boolean; error?: string; dialog?: Dialog | null; next?: Dialog | null }> {
  return queued(s, () => withTerm(s, (d, term) => pickOne(d, term, n, label)));
}
/** one choice, by its number: the key that picks it */
export async function pickOne(d: Dialog | null, term: Term, n: number, label: string): Promise<{ ok: boolean; error?: string; dialog?: Dialog | null; next?: Dialog | null }> {
    if (!d) return { ok: false, error: "its screen shows no question now", dialog: null };
    const c = d.choices.find((x) => x.n === n);
    if (!c || !sameChoice(c.label, label)) return { ok: false, error: "the question on its screen has changed", dialog: d };
    if (c.typed) return { ok: false, error: "that one asks you to type: answer it in its terminal", dialog: d };
    if (d.multi) return { ok: false, error: "it takes several answers: answer it in its terminal", dialog: d };
    // the cursor in a row you type in: a number would be typed there, so first up out of it, onto a choice
    if (d.choices.find((x) => x.n === d.at)?.typed) {
      await term.key("up");
      const now = await waitFor(term, (x) => !x || !x.choices.find((y) => y.n === x.at)?.typed, 800);
      if (!now || now.choices.find((x) => x.n === now.at)?.typed) return { ok: false, error: "its cursor is in a row you type in: answer it in its terminal", dialog: now };
    }
    await term.key(String(n));
    // gone, or a different one now: taken
    const now = await waitFor(term, (x) => !x || !sameDialog(x, d), 3000);
    if (!now) return { ok: true, next: null };
    if (!sameDialog(now, d)) return { ok: true, next: await steady(term, now) };
    return { ok: false, error: "it didn't take the key: answer it in its terminal", dialog: now };
  }

// ---------- answering with words, or with several ticks (FUN-190: "whats the limitation for having this on our
// UI") ----------
// Found on Claude Code 2.1.346 (docs/19-answer-everything.md): in a question, the cursor on "Type something else" makes
// that row take what's typed (it shows it), and Enter sends it. In a permission prompt, Tab on a choice ("tab to amend")
// opens it to words ("No, and tell Claude what to do differently"), then the same. In a multi-select a digit ticks or
// unticks its row wherever the cursor is, typing in its "Type something else" row ticks that row, and Enter on the
// Submit row under them sends them all. The cursor is moved with the arrows, a row at a time, the screen read after
// each, never by a digit (in a permission prompt that would answer at once).
type Answered = { ok: boolean; error?: string; dialog?: Dialog | null; next?: Dialog | null };
const sameDialog = (a: Dialog, b: Dialog) => a.title === b.title && a.choices.length === b.choices.length && sameChoice(a.choices[0].label, b.choices[0].label) && a.tabs === b.tabs;
/** words as one line: no returns (Enter would send them half-written), no control characters */
const typedLine = (t: string) => t.replace(/[\r\n\t]+/g, " ").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 2000);
/** its screen read again and again (at once, then every 50 ms) until `ok` says what was pressed shows, or `ms` pass;
 *  the dialog as last read. In place of fixed waits (FUN-271: Send seemed to do nothing for 2 s): a screen that draws
 *  fast answers fast, a slow one still gets its time */
export async function waitFor(term: Term, ok: (d: Dialog | null) => boolean, ms = 1500): Promise<Dialog | null> {
  let d: Dialog | null = null;
  for (const t0 = Date.now(); ; await Bun.sleep(50)) {
    d = dialogOf(await term.read());
    if (ok(d) || Date.now() - t0 > ms) return d;
  }
}
/** a dialog drawn to its end: read until two reads agree (a question's next part draws in a few frames) */
async function steady(term: Term, d: Dialog, ms = 600): Promise<Dialog> {
  let was = JSON.stringify(d);
  for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
    await Bun.sleep(60);
    const now = dialogOf(await term.read());
    if (!now) return d;
    const sig = JSON.stringify(now);
    if (sig === was) return now;
    was = sig; d = now;
  }
  return d;
}
/** the cursor to choice `n` (or to the Submit row), a row at a time; the dialog as it is then, or null if it won't go */
async function moveTo(term: Term, d: Dialog, n: number | "submit"): Promise<Dialog | null> {
  let now: Dialog | null = d;
  for (let k = 0; k < 24 && now; k++) {
    if (n === "submit" ? now.onSubmit : now.at === n) return now;
    const from = now.onSubmit ? now.choices.length + 1 : now.at;
    if (!from) return null;                                   // (no cursor to count from)
    await term.key((n === "submit" ? now.choices.length + 1 : n) > from ? "down" : "up");
    // (until the cursor has moved off the row it was on)
    now = await waitFor(term, (x) => !x || (x.onSubmit ? x.choices.length + 1 : x.at) !== from, 800);
  }
  return null;
}
/** after the last key: the dialog gone, or a different one (the next part of a question in parts) */
async function landed(term: Term, d: Dialog): Promise<Answered> {
  const now = await waitFor(term, (x) => !x || !sameDialog(x, d), 3500);
  if (!now) return { ok: true, next: null };
  if (!sameDialog(now, d)) return { ok: true, next: await steady(term, now) };
  return { ok: false, error: "it didn't take it: answer it in its terminal", dialog: now };
}

/** Answer with words: in choice `n`'s row (a question's "Type something else", or a permission prompt's choice amended:
 *  "No, and tell Claude…"), typed, read back, then sent. */
export function answerTyped(s: Session, n: number, label: string, words: string): Promise<Answered> {
  return queued(s, () => withTerm(s, (d, term) => wordsInto(d, term, n, label, words)));
}
export async function wordsInto(d: Dialog | null, term: Term, n: number, label: string, words: string): Promise<Answered> {
  const text = typedLine(words);
  {
    if (!d) return { ok: false, error: "its screen shows no question now", dialog: null };
    if (!text) return { ok: false, error: "nothing to type", dialog: d };
    const c = d.choices.find((x) => x.n === n);
    if (!c || !sameChoice(c.label, label)) return { ok: false, error: "the question on its screen has changed", dialog: d };
    if (!c.typed && !d.amend) return { ok: false, error: "that one doesn't take words", dialog: d };
    let now = await moveTo(term, d, n);
    if (!now) return { ok: false, error: "couldn't reach that row: answer it in its terminal", dialog: dialogOf(await term.read()) };
    if (!now.choices[n - 1]?.typed) {                         // (a permission prompt's choice: open it to words)
      await term.key("tab");
      now = await waitFor(term, (x) => !x || (x.at === n && !!x.choices[n - 1]?.typed), 1200);
      if (!now || now.at !== n || !now.choices[n - 1]?.typed) return { ok: false, error: "it didn't open that one to words: answer it in its terminal", dialog: now };
    }
    await term.text(text);
    // read back: the row shows what was typed (its start, on a narrow screen), and the cursor is still there
    const shows = (x: Dialog | null) => { const row = x?.choices[n - 1]?.label ?? ""; return !!x && x.at === n && (sameChoice(row, text) || norm(row).includes(norm(text).slice(0, 24))); };
    let back: Dialog | null = await waitFor(term, shows, 2000);
    if (!shows(back)) back = null;
    if (!back) return { ok: false, error: "what was typed didn't show in its row: answer it in its terminal", dialog: dialogOf(await term.read()) };
    await term.key("enter");
    return landed(term, back);
  }
}

/** Answer a multi-select: these choices ticked (and no others), with words in its "Type something else" row if given,
 *  then Submit. Each tick is read back. */
export function answerMany(s: Session, picks: { n: number; label: string }[], words?: string): Promise<Answered> {
  return queued(s, () => withTerm(s, (d, term) => tickAll(d, term, picks, words)));
}
export async function tickAll(d: Dialog | null, term: Term, picks: { n: number; label: string }[], words?: string): Promise<Answered> {
  const text = words ? typedLine(words) : "";
  {
    if (!d) return { ok: false, error: "its screen shows no question now", dialog: null };
    if (!d.multi) return { ok: false, error: "it takes one answer", dialog: d };
    for (const p of picks) { const c = d.choices.find((x) => x.n === p.n); if (!c || !sameChoice(c.label, p.label)) return { ok: false, error: "the question on its screen has changed", dialog: d }; }
    const own = d.choices.find((c) => c.typed);
    if (text && !own) return { ok: false, error: "it has no row to type in", dialog: d };
    if (!picks.length && !text) return { ok: false, error: "pick at least one", dialog: d };
    let now: Dialog | null = d;
    // out of the row you type in first: a digit there would be typed
    if (own && now.at === own.n) { await term.key("up"); now = await waitFor(term, (x) => !x || x.at !== own.n, 800); if (!now || now.at === own.n) return { ok: false, error: "its cursor is in a row you type in: answer it in its terminal", dialog: now }; }
    const want = new Set(picks.map((p) => p.n));
    for (const c of now.choices) {
      if (c === own || c.n > 9) continue;
      if (!!c.checked !== want.has(c.n)) { const was = !!c.checked; await term.key(String(c.n)); now = await waitFor(term, (x) => !x || !!x.choices[c.n - 1]?.checked !== was, 800); if (!now) break; }
    }
    if (!now) return { ok: false, error: "the question went away: look at its terminal", dialog: null };
    if (now.choices.some((c) => c.n !== own?.n && c.n <= 9 && !!c.checked !== want.has(c.n))) return { ok: false, error: "the ticks didn't all take: answer it in its terminal", dialog: now };
    if (picks.some((p) => p.n > 9)) return { ok: false, error: "a choice past 9: answer it in its terminal", dialog: now };
    if (text && own) {
      now = await moveTo(term, now, own.n);
      if (!now) return { ok: false, error: "couldn't reach its row to type in: answer it in its terminal", dialog: dialogOf(await term.read()) };
      await term.text(text);
      now = await waitFor(term, (x) => { const rw = x?.choices[own.n - 1]; return !x || (!!rw && (sameChoice(rw.label, text) || norm(rw.label).includes(norm(text).slice(0, 24)))); }, 1500);
      const row = now?.choices[own.n - 1];
      if (!now || !row || !(sameChoice(row.label, text) || norm(row.label).includes(norm(text).slice(0, 24)))) return { ok: false, error: "what was typed didn't show: answer it in its terminal", dialog: now };
    }
    now = await moveTo(term, now, "submit");
    if (!now) return { ok: false, error: "couldn't reach its Submit: answer it in its terminal", dialog: dialogOf(await term.read()) };
    await term.key("enter");
    return landed(term, now);
  }
}

