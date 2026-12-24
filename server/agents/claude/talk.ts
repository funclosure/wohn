// Saying something to a Claude Code session (FUN-244: moved from server/sessions.ts, unchanged). A background one is
// typed into, as you would (attached: ./attach.ts), pictures pasted in as file paths; any other gets a message through its
// messaging socket, arriving as one from another session, pictures as paths it can open.
import { queued } from "../queue.ts";
import { CC } from "./find.ts";
import { openAttach } from "./attach.ts";
import type { Session } from "../types.ts";
import { dialogOf, promptOf, headOf, tailOf, showsLine, holdsLine, surveyOn, choicesOn, timesOn } from "./dialog.ts";
import { SAY_MAX_SENT, tooLong } from "../../../web/src/say.ts";

/** typed into a background session; rejects when it couldn't be (FUN-278: said so, not reported as typed) */
export function typeInto(s: Session, text: string, pictures: string[] = []): Promise<void> {
  if (!s.id) return Promise.reject(new Error("not a background session"));
  return queued(s, () => typeOnce(s.id!, text, pictures));
}
async function typeOnce(id: string, text: string, pictures: string[]) {
  const p = openAttach(id);
  try { await typeIn(p, text, pictures); } finally { p.close!(); }
}
// Typed in, and seen to be (FUN-299: on a busy Mac a line was lost while Wohn said it was typed, and a question drawn late
// could have taken it as its answer). Nothing rests on a fixed wait: its screen is read until each step shows.
//   1. its prompt drawn (up to 15 s), no question on its screen, and nothing typed in it already (a suggestion in grey
//      is fine: typing replaces it): else nothing is typed, and it says so;
//   2. the line typed, then seen in its prompt, its start and its end (wherever it wraps), pictures pasted after;
//   3. Enter, then the line seen gone from its prompt: only then is it typed. On a very busy Mac the Enter may not take
//      (FUN-317): if, when the wait is up, its prompt holds just what was typed, exactly as when Enter was pressed, and
//      no question is on its screen, Enter is pressed once more, and it waits again. Never when anything else is in its
//      prompt or a question is up, where Enter would answer it; an Enter that comes late finds the prompt empty, where
//      another does nothing.
// What can't be confirmed is said plainly and never typed a second time by itself.
// A prompt drawn in a way not known here (the next Claude Code, say) doesn't stop every line: once its screen has stopped
// changing, with no question and no list of choices on it, the line is typed, and goes on only if it shows up on the
// screen (start and end); Enter, then the screen seen to change. The log says its prompt wasn't recognised.
export const DRAW_MS = Number(process.env.WOHN_DRAW_MS) || 15_000, SHOW_MS = Number(process.env.WOHN_SHOW_MS) || 10_000,
  TAKE_MS = Number(process.env.WOHN_TAKE_MS) || 10_000, STILL_MS = 1500;   // (WOHN_DRAW_MS, _SHOW_MS, _TAKE_MS: shorter, for a test)
const ASKING = "it's asking you something on its screen now: answer it, or skip it and send";
type AttachPane = ReturnType<typeof openAttach>;
/** its screen read again and again (every 60 ms) until `f` says something, or `ms` pass (null) */
async function until<T>(p: AttachPane, f: (lines: string[]) => T | null, ms: number): Promise<T | null> {
  for (const t0 = Date.now(); ; await Bun.sleep(60)) {
    const r = f(await p.read());
    if (r !== null) return r;
    if (Date.now() - t0 > ms) return null;
  }
}
/** its screen drawn: its prompt ("prompt"), a question ("dialog"), or, with neither known, a screen that has stopped
 *  changing for STILL_MS with no list of choices on it ("still"); null if none in `ms` */
async function drawn(p: AttachPane, ms: number): Promise<"prompt" | "dialog" | "still" | null> {
  let last = "", since = Date.now();
  return until(p, (sc) => {
    if (dialogOf(sc)) return "dialog";
    if (promptOf(sc) !== null) return "prompt";
    const now = sc.join("\n");
    if (now !== last) { last = now; since = Date.now(); return null; }
    return now.trim() && Date.now() - since >= STILL_MS && !choicesOn(sc) && !surveyOn(sc) ? "still" : null;
  }, ms);
}
async function typeIn(p: AttachPane, text: string, pictures: string[], id = p.id) {
  // 1. drawn and ready: its prompt, no question (one drawing as we look gets a moment to show), nothing typed in it
  const how = await drawn(p, DRAW_MS);
  if (!how) throw new Error("couldn't reach it: its screen didn't come up in time. Nothing was typed");
  if (how === "dialog") throw new Error(ASKING);
  await Bun.sleep(200);
  const sc0 = await p.read();
  if (dialogOf(sc0)) throw new Error(ASKING);
  const blind = promptOf(sc0) === null;
  // (words in its prompt already: this very line, left there by a try that couldn't finish, is sent with Enter, as Try
  // again; anything else is someone's, and stops it)
  let typedAlready = false;
  if (!blind && p.bright) {
    const had = promptOf(await p.bright());
    if (had && had.trim()) {
      if (!pictures.length && had.replace(/\s+/g, "") === text.replace(/\s+/g, "")) typedAlready = true;
      else throw new Error(`there are words typed in its prompt already ("${had.trim().slice(0, 60)}"): send or clear them in its terminal first. Nothing was typed`);
    }
  }
  // (its survey over the prompt, "1: Bad 2: Fine 3: Good 0: Dismiss", takes a digit as its answer)
  if (surveyOn(sc0) && /^\s*\d/.test(text)) throw new Error("Claude Code's survey (1: Bad … 0: Dismiss) is over its prompt, and this starts with a digit it would take as the answer: dismiss the survey in its terminal, or start the line another way. Nothing was typed");
  const head = headOf(text), tail = tailOf(text);
  const was = { head: timesOn(sc0, head), tail: timesOn(sc0, tail) };
  // 2. typed, and seen: in its prompt, its start and its end; blind, newly on its screen
  const lines = typedAlready ? [] : text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (i) await p.text("\x1b\r");                              // a new line in the prompt, as Option+Enter
    await p.text(lines[i]);
    await Bun.sleep(30);
  }
  if (tail) {
    const shown = await until(p, (sc) => dialogOf(sc) ? "dialog"
      : (blind ? timesOn(sc, head) > was.head && timesOn(sc, tail) > was.tail : showsLine(promptOf(sc) ?? "", text)) ? "ok" : null, SHOW_MS);
    if (shown === "dialog") throw new Error("a question came up on its screen as this was typed: it wasn't sent, and what was typed is still in its prompt");
    if (!shown) throw new Error("what was typed didn't show whole in its prompt, so it wasn't sent: what did show is still in its prompt. Look at its terminal");
  }
  for (const path of pictures) {                                 // pasted, as a file dragged into the terminal
    const before = (await p.read()).join("\n");
    await p.text(" \x1b[200~" + path + "\x1b[201~");
    await until(p, (sc) => sc.join("\n") !== before ? true : null, 3000);
    await Bun.sleep(150);
  }
  // 3. Enter, and seen taken: the line gone from its prompt (a suggestion in grey may come back there; that's not it)
  const before = await p.read(), was2 = promptOf(before) ?? "";
  const gone = (sc: string[]) => {
    if (blind) return sc.join("\n") !== before.join("\n") ? true : null;
    const now = promptOf(sc);
    if (now === null) return null;
    return (tail ? !holdsLine(now, text) : now !== was2) ? true : null;
  };
  await p.key("enter");
  let taken = await until(p, gone, TAKE_MS);
  if (!taken && !blind && tail) {
    // (still there: once more, only if it's just as it was when Enter was pressed and nothing is asking)
    const sc = await p.read(), now = promptOf(sc);
    // (a question takes its prompt's place, so with its prompt drawn and no question there's nothing for Enter to answer;
    // a numbered list in what it said above is not one)
    if (!dialogOf(sc) && now !== null && holdsLine(now, text) && now.replace(/\s+/g, "") === was2.replace(/\s+/g, "")) {
      console.error(`wohn: Enter didn't take in ${id} in ${TAKE_MS / 1000} s, and the line was still in its prompt as typed: Enter pressed once more`);
      await p.key("enter");
      taken = await until(p, gone, TAKE_MS);
    }
  }
  if (!taken) throw new Error("Enter was pressed, but the line is still in its prompt: it may not have gone in. Look at its terminal before trying again");
  if (blind) console.error(`wohn: typed into ${id} without recognising its prompt (its screen is drawn in a way Wohn doesn't know yet): seen on its screen, Enter seen to change it`);
}

// A line through the session's messaging socket: it arrives as a message from another session.
export async function sendToSocket(s: Session, text: string): Promise<void> {
  const info = await Bun.file(`${CC}/sessions/${s.pid}.json`).json().catch(() => null);
  const path = info?.messagingSocketPath;
  if (!path) throw new Error("this session has no messaging socket");
  // (all of it, FUN-278: the socket takes what it can now and says how much; the rest goes on its drain, as Pi's
  // lines.ts does. Sent only once the whole line is)
  const line = Buffer.from(JSON.stringify({ type: "user", message: { role: "user", content: text } }) + "\n");
  await new Promise<void>((resolve, reject) => {
    let at = 0, done = false;
    const fail = (e: unknown) => { if (!done) { done = true; clearTimeout(t); reject(e instanceof Error ? e : new Error(String(e))); } };
    const t = setTimeout(() => fail(new Error("its messaging socket didn't take the whole message")), 10_000);
    const more = (sock: any) => {
      while (at < line.length) { const n = sock.write(line.subarray(at)); if (n <= 0) return; at += n; }
      if (done) return;
      done = true; clearTimeout(t); sock.flush();
      setTimeout(() => { sock.end(); resolve(); }, 300);
    };
    Bun.connect({
      unix: path,
      socket: { open: more, drain: more, error(_s, e) { fail(e); }, close() { if (at < line.length) fail(new Error("its messaging socket closed before the whole message went")); }, data() {} },
    }).catch(fail);
  });
}

/** a line to it, pictures (saved files) with it: typed in (a background session) or as a message */
export async function sayTo(s: Session, text: string, paths: string[]): Promise<"typed" | "message"> {
  // (too long: refused whole, never cut. FUN-278)
  if (text.length > SAY_MAX_SENT) throw new Error(tooLong(text.length));
  if (s.kind === "background" && s.id) {
    await typeInto(s, text, paths);                   // (typed, or why not: FUN-278)
    return "typed";
  }
  // an interactive session can't be typed into from here: a message, with any picture as a path it can open
  const withPics = text + paths.map((p) => `\n[picture: ${p}]`).join("");
  await sendToSocket(s, withPics);
  return "message";
}
