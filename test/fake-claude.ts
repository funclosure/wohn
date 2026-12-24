#!/usr/bin/env bun
// A stand-in for `claude attach <id>` (FUN-244 step 3 tests): it draws a recorded screen (FAKE_SCREEN) as Claude Code
// would, logs every byte it's sent (FAKE_LOG, JSON lines), and on a digit (a dialog answered) draws FAKE_AFTER instead.
// Wohn runs it in place of claude through WOHN_CLAUDE, so its real attach code is what's tested.
//
// A screen with a prompt box (a rule, named or not, "❯", a rule) is a prompt that works (FUN-299): what's typed shows
// after "❯" (what the screen had there is a suggestion, drawn faint, until something is typed), Option+Enter is a new
// line, a paste goes in as it is, and Enter takes the line (written to FAKE_SUBMITTED, a JSON line each) and empties
// the prompt. And the ways a busy Mac, or a newer Claude Code, goes wrong:
//   FAKE_LATE_MS     its screen is drawn only after this long; what's typed before is lost (FAKE_EARLY=buffer: kept,
//                    and taken by whatever is drawn then, as a real terminal's input waits for it)
//   FAKE_SLOW_MS     each piece it's sent is read this long after it came (one after another)
//   FAKE_QUESTION_MS a question (FAKE_QUESTION, a screen) comes up this long after it started; what's typed into it is
//                    written to FAKE_ANSWERED
//   FAKE_NEVER       it never draws anything
//   FAKE_LOSE_ENTER  Enter does nothing
//   FAKE_LOSE_FIRST_ENTER  the first Enter does nothing; the next ones work (FUN-317)
//   FAKE_FIRST_ENTER_LATE_MS  the first Enter is read this long after it came, and what came after it waits behind it
//                    (a Mac so busy that the line is taken after Wohn stopped waiting: FUN-317)
//   FAKE_ADD_AFTER_MS, FAKE_ADD  this long after it started, these words are added to its prompt (someone typing)
// (Enter on an empty prompt does nothing, as in Claude Code)
//   FAKE_DRAFT       words someone typed in its prompt already (not faint)
//   FAKE_EAT_FIRST   the first character typed is lost
//   FAKE_PROMPT      a prompt drawn in a way Wohn doesn't know: the screen's line that starts with this is where what's
//                    typed shows (FAKE_NO_ECHO: it doesn't show)
// A survey on its screen ("1: Bad … 0: Dismiss") takes a digit typed into an empty prompt as its answer (FAKE_ANSWERED),
// and goes.
import { appendFileSync, readFileSync } from "node:fs";
const [cmd] = process.argv.slice(2);
if (cmd !== "attach") process.exit(2);
const env = process.env, ms = (k: string) => Number(env[k]) || 0;
const fileOf = (f?: string) => (f ? readFileSync(f, "utf8") : "");
const RULE = /^\s*─{4,}(?:\s.*\S\s+─+)?\s*$/, PROMPT = /^\s*❯/, SURVEY = /1:\s*Bad.*0:\s*Dismiss/;

let screen = fileOf(env.FAKE_SCREEN), drawn = false, question = false, input = env.FAKE_DRAFT ?? "", eaten = false, enters = 0;
const early: string[] = [];
const promptAt = (t: string) => t.split("\n").findIndex((l, i, a) => env.FAKE_PROMPT ? l.startsWith(env.FAKE_PROMPT) : PROMPT.test(l) && RULE.test(a[i - 1] ?? ""));
const answer = (s: string) => { if (env.FAKE_ANSWERED) appendFileSync(env.FAKE_ANSWERED, JSON.stringify(s) + "\n"); };
function render() {
  if (env.FAKE_NEVER) return;
  let t = question ? fileOf(env.FAKE_QUESTION) : screen;
  const at = question ? -1 : promptAt(t);
  if (at >= 0) {
    const lines = t.split("\n"), mark = env.FAKE_PROMPT ?? "❯ ";
    const suggestion = lines[at].slice(lines[at].indexOf(mark.trim()) + mark.trim().length).trim();
    const shown = env.FAKE_NO_ECHO ? "" : input;
    lines.splice(at, 1, ...(shown ? shown.split("\n").map((l, i) => (i ? "  " : mark) + l) : [mark + (suggestion ? `\x1b[2m${suggestion}\x1b[22m` : "")]));
    t = lines.join("\n");
  }
  process.stdout.write("\x1b[2J\x1b[H" + t.replace(/\n/g, "\r\n"));
}
function take(s: string) {
  if (question) { answer(s); return; }
  if (promptAt(screen) < 0) {                             // (a dialog's screen, as before: a digit answers it)
    if (/[1-9]/.test(s) && env.FAKE_AFTER) { screen = fileOf(env.FAKE_AFTER); render(); }
    return;
  }
  for (let i = 0; i < s.length; ) {
    if (s.startsWith("\x1b[200~", i)) { const end = s.indexOf("\x1b[201~", i); input += s.slice(i + 6, end < 0 ? s.length : end); i = end < 0 ? s.length : end + 6; continue; }
    if (s.startsWith("\x1b\r", i)) { input += "\n"; i += 2; continue; }
    const c = s[i++];
    if (c === "\r") {
      if (env.FAKE_LOSE_ENTER || (env.FAKE_LOSE_FIRST_ENTER && enters++ === 0)) continue;
      if (!input) continue;                              // (nothing to send)
      if (env.FAKE_SUBMITTED) appendFileSync(env.FAKE_SUBMITTED, JSON.stringify(input) + "\n");
      input = "";
    }
    else if (c === "\x1b") continue;
    else if (c >= " ") {
      if (env.FAKE_EAT_FIRST && !eaten) { eaten = true; continue; }
      if (!input && /[0-3]/.test(c) && SURVEY.test(screen)) { answer(c); screen = screen.split("\n").filter((l) => !SURVEY.test(l)).join("\n"); continue; }
      input += c;
    }
  }
  render();
}
// (read one after another, each FAKE_SLOW_MS after it came)
let queue = Promise.resolve(), firstEnterSeen = false;
function got(s: string) {
  if (!drawn) { if (env.FAKE_EARLY === "buffer") early.push(s); return; }
  const late = ms("FAKE_FIRST_ENTER_LATE_MS") && s.includes("\r") && !firstEnterSeen ? ms("FAKE_FIRST_ENTER_LATE_MS") : 0;
  if (s.includes("\r")) firstEnterSeen = true;
  queue = queue.then(async () => { if (ms("FAKE_SLOW_MS")) await Bun.sleep(ms("FAKE_SLOW_MS")); if (late) await Bun.sleep(late); take(s); });
}
process.stdin.setRawMode?.(true);
process.stdin.on("data", (b: Buffer) => {
  if (env.FAKE_LOG) appendFileSync(env.FAKE_LOG, JSON.stringify(b.toString("latin1")) + "\n");
  got(b.toString("latin1"));
});
const start = () => { drawn = true; render(); for (const s of early.splice(0)) got(s); };
if (ms("FAKE_LATE_MS")) setTimeout(start, ms("FAKE_LATE_MS")); else start();
if (ms("FAKE_QUESTION_MS")) setTimeout(() => { question = true; render(); }, ms("FAKE_QUESTION_MS"));
if (ms("FAKE_ADD_AFTER_MS")) setTimeout(() => { input += env.FAKE_ADD ?? ""; render(); }, ms("FAKE_ADD_AFTER_MS"));
process.on("SIGHUP", () => process.exit(0));
setTimeout(() => process.exit(0), 40000);
