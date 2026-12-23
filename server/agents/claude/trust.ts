// Trusting a folder from a slip (FUN-180, 12-13: "how can we better solve this issue to make the process of
// bring up new claude on to table smooth" … "lets try it"). A background session can't start in a folder Claude Code
// hasn't trusted: `claude --bg` refuses, as there's no screen for the question. An earlier hub app runs `claude` in a real pane and
// shows that question as a card ("a menu without numbers"). Here Wohn does the same out of sight: it
// runs `claude` in the folder in a terminal of its own (server/screen.ts reads it), waits for the trust question, and
// the room shows it as a slip: which session, which folder, Yes or No. Only the person's tap answers it, never Wohn.
// On Yes, Wohn picks "Yes, I trust this folder" on that screen, waits until Claude Code has it noted, lets that `claude`
// go, and starts the background session as `wohn new` asked; main.ts then has it arrive at the tray's edge (or puts it on
// the desk, with arrivals auto). On No, it picks
// "No, exit" and nothing starts.
//
// The question, as Claude Code 2.1.310 draws it (as an earlier hub app's tests have it):
//   Accessing workspace: … Quick safety check: Is this a project you created or one you trust? …
//   ❯ No, exit
//     Yes, I trust this folder
//   Enter to confirm · Esc to cancel
import { homedir } from "node:os";
import { Screen } from "../../screen.ts";
import { startBackground } from "./life.ts";

import { CLAUDE } from "./find.ts";
const YES = /Yes, I trust this folder/, NO = /No, exit/;

/** a folder waiting on the person, as the room shows it */
export interface Trust { id: string; name: string; cwd: string; at: number }
type State = "asking" | "starting" | "started" | "declined" | "failed";
interface Pending extends Trust { prompt?: string; proc: any; screen: Screen; state: State; out: string; polled: number }

const pending = new Map<string, Pending>();
/** the folders waiting on the person now: slips in the room */
export const trustsNow = (): Trust[] => [...pending.values()].filter((p) => p.state === "asking").map(({ id, name, cwd, at }) => ({ id, name, cwd, at }));

/** whether `claude --bg` refused for want of trust */
export const untrusted = (out: string) => /not trusted|trust (this|the) (folder|workspace)|trust dialog/i.test(out);

/** whether Claude Code has noted the folder as trusted (~/.claude.json, its projects by path) */
async function noted(cwd: string) {
  try {
    // (Claude Code's own config: in CLAUDE_CONFIG_DIR when that's set, else the home folder)
    const j = await Bun.file(`${process.env.CLAUDE_CONFIG_DIR || homedir()}/.claude.json`).json();
    return j?.projects?.[cwd]?.hasTrustDialogAccepted === true;
  } catch { return false; }
}
const asking = (s: Screen) => { const t = s.text(); return t.some((l) => YES.test(l)) && t.some((l) => NO.test(l)); };

/** Run `claude` in the folder out of sight until it asks to be trusted; the question then waits in the room. `changed`
 *  is called whenever what the room shows changes. */
export async function askTrust(name: string, cwd: string, prompt: string | undefined, changed: () => void): Promise<{ ok: boolean; id?: string; out: string }> {
  for (const p of pending.values()) if (p.cwd === cwd && p.state === "asking") return { ok: true, id: p.id, out: "already waiting" };
  const screen = new Screen(120, 40);
  let proc: any;
  try {
    proc = Bun.spawn([CLAUDE], {
      cwd, env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" },
      terminal: { cols: 120, rows: 40, data(_t: any, bytes: Uint8Array) { screen.write(bytes); } },
    } as any);
  } catch (e) { return { ok: false, out: `couldn't run claude in ${cwd}: ${e}` }; }
  let gone = false;
  proc.exited.then(() => { gone = true; });
  for (const t0 = Date.now(); Date.now() - t0 < 25_000 && !gone && !asking(screen);) await Bun.sleep(200);
  if (!asking(screen)) {
    try { proc.kill(); } catch {}
    const seen = screen.text().filter((l) => l.trim()).slice(-6).join(" / ");
    return { ok: false, out: `Claude Code didn't ask to trust ${cwd}${seen ? ` (its screen: ${seen.slice(0, 300)})` : ""}` };
  }
  const id = crypto.randomUUID().slice(0, 8);
  const p: Pending = { id, name, cwd, at: Date.now(), prompt, proc, screen, state: "asking", out: "", polled: Date.now() };
  pending.set(id, p);
  proc.exited.then(() => { if (p.state === "asking") { p.state = "failed"; p.out = "the question went away before it was answered (claude quit)"; changed(); } });
  changed();
  return { ok: true, id, out: "waiting" };
}

/** what became of a folder's question: for `wohn new`, which waits on it */
export function trustState(id: string): { state: State; name: string; cwd: string; out: string } | null {
  const p = pending.get(id);
  if (!p) return null;
  p.polled = Date.now();
  return { state: p.state, name: p.name, cwd: p.cwd, out: p.out };
}
/** whether whoever asked is still waiting on it (`wohn new` asks every two seconds) */
export const watched = (id: string) => Date.now() - (pending.get(id)?.polled ?? 0) < 10_000;

const keys = (p: Pending, s: string) => { try { p.proc.terminal.write(s); } catch {} };

/** The person's answer. On yes: trust it on that screen, then start the session; `started` hears how it went */
export async function answerTrust(id: string, yes: boolean, changed: () => void, started: (p: Trust, ok: boolean, out: string) => Promise<void>) {
  const p = pending.get(id);
  if (!p || p.state !== "asking") return { ok: false, error: "that question isn't waiting any more" };
  p.state = yes ? "starting" : "declined";
  changed();
  // move the ❯ to the answer, a line at a time, then Enter
  const lines = p.screen.text(), at = lines.findIndex((l) => /❯/.test(l) && (YES.test(l) || NO.test(l))), want = lines.findIndex((l) => (yes ? YES : NO).test(l));
  const steps = at >= 0 && want >= 0 ? want - at : yes ? 1 : 0;
  for (let i = 0; i < Math.abs(steps); i++) { keys(p, steps > 0 ? "\x1b[B" : "\x1b[A"); await Bun.sleep(120); }
  keys(p, "\r");
  if (!yes) {
    await Promise.race([p.proc.exited, Bun.sleep(3000)]);
    try { p.proc.kill(); } catch {}
    p.out = `not trusted: ${p.name} wasn't started`;
    later(p);
    return { ok: true };
  }
  // Claude Code notes the folder as trusted; then the `claude` that asked can go
  for (const t0 = Date.now(); Date.now() - t0 < 15_000 && !(await noted(p.cwd)); ) await Bun.sleep(250);
  keys(p, "\x03"); await Bun.sleep(150); keys(p, "\x03");
  await Promise.race([p.proc.exited, Bun.sleep(2500)]);
  try { p.proc.kill(); } catch {}
  const r = await startBackground(p.name, p.cwd, p.prompt);
  p.state = r.ok ? "started" : "failed";
  p.out = r.out || (r.ok ? "started" : "it didn't start");
  await started(p, r.ok, p.out);
  changed();
  later(p);
  return { ok: true };
}
// what became of it is kept ten minutes, for a `wohn new` still asking
function later(p: Pending) { setTimeout(() => { if (pending.get(p.id) === p) pending.delete(p.id); }, 600_000); }
