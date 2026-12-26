// Claude Code's sessions on this machine: which there are, their state, the ones that ended and the ones it retired,
// and what each one's process says of where it runs (FUN-244: moved from server/sessions.ts, unchanged).
import { homedir } from "node:os";
import { basename } from "node:path";
import { readFileSync } from "node:fs";
import { hintFrom, type HostHint } from "../../hosts.ts";
import { output } from "../../procs.ts";
import type { Session, Ended } from "../types.ts";

const HOME = homedir();
// where Claude Code keeps its sessions, jobs and transcripts (CLAUDE_CONFIG_DIR moves them, as it does for Claude Code)
export const CC = process.env.CLAUDE_CONFIG_DIR || `${HOME}/.claude`;
export const CLAUDE = process.env.WOHN_CLAUDE ?? "claude";

export async function listSessions(): Promise<Session[]> {
  // (--all: the background sessions that have ended too, kept in `ended`: FUN-206)
  const p = Bun.spawn([CLAUDE, "agents", "--json", "--all"], { stdout: "pipe", stderr: "ignore" });
  const text = await new Response(p.stdout).text();
  let raw: any[] = [];
  try { raw = JSON.parse(text); } catch { return []; }
  ended = raw
    .filter((a) => a && a.sessionId && !a.pid && a.kind === "background" && /^[0-9a-f]{8}$/.test(a.id ?? ""))
    .map((a) => ({ key: String(a.sessionId), id: String(a.id), name: String(a.name || basename(a.cwd || "")), cwd: String(a.cwd ?? ""), startedAt: Number(a.startedAt) || 0, state: String(a.state ?? "") }));
  const live = raw.filter((a) => a && a.sessionId && a.pid);
  const skip = await oneShots(live.map((a) => Number(a.pid)));
  return live
    .filter((a) => !skip.has(Number(a.pid)) && !SCRATCH.test(String(a.cwd ?? "")))
    .map((a) => ({
      key: String(a.sessionId),
      id: a.kind === "background" && /^[0-9a-f]{8}$/.test(a.id ?? "") ? a.id : null,
      pid: Number(a.pid),
      name: String(a.name || basename(a.cwd || "") || a.sessionId.slice(0, 8)),
      cwd: String(a.cwd ?? ""),
      kind: a.kind === "background" ? "background" : "interactive",
      status: a.status === "busy" || a.status === "waiting" ? a.status : "idle",
      ...(a.waitingFor ? { waitingFor: String(a.waitingFor) } : {}),
      ...(a.kind !== "background" && procOf.get(Number(a.pid))?.label ? { host: procOf.get(Number(a.pid))!.label! } : {}),
    }));
}

// ---------- one-shot calls: not sessions for the room; and the terminal each session runs in ----------
// A script's `claude -p` (or --print, or --no-session-persistence) is a call that answers and ends in seconds, with no
// transcript; a tally running five at a time filled the room with cnt-16, cnt-1d… (FUN-229). Claude Code lists them as
// sessions, so they're told apart by their command line (`ps`, once per process), and by a folder under a session's
// scratchpad (/private/tmp/claude-…/…/scratchpad). The same `ps` reads its environment, which says the terminal app it
// runs in (FUN-242: server/hosts.ts).
export const SCRATCH = /^\/(?:private\/)?tmp\/claude-[^/]+\/.*\/scratchpad(?:\/|$)/;
const ONE_SHOT = new Set(["-p", "--print", "--no-session-persistence"]);
const procOf = new Map<number, { shot: boolean; hint: HostHint | null; label: string | null }>();
// (what a plain terminal calls itself in TERM_PROGRAM, as the list shows it)
const TERM_NAMES: Record<string, string> = { ghostty: "Ghostty", Apple_Terminal: "Terminal", "iTerm.app": "iTerm", vscode: "VS Code", WezTerm: "WezTerm", tmux: "tmux", zed: "Zed", kitty: "kitty", Hyper: "Hyper", WarpTerminal: "Warp", rex: "Rex" };
// (awaited, with a time limit: asked with spawnSync, nothing else was served meanwhile, FUN-369)
export async function oneShots(pids: number[]): Promise<Set<number>> {
  const unknown = pids.filter((p) => !procOf.has(p));
  if (unknown.length) {
    const text = await output(["ps", "-E", "-ww", "-o", "pid=,command=", "-p", unknown.join(",")], 5000, true) ?? "";
    for (const line of text.split("\n")) {
      const m = /^\s*(\d+)\s+(.*)$/.exec(line);
      if (!m) continue;
      const hint = hintFrom(m[2]);
      const tp = /(?:^|\s)TERM_PROGRAM=(\S+)/.exec(m[2])?.[1];
      procOf.set(Number(m[1]), { shot: m[2].split(/\s+/).some((t) => ONE_SHOT.has(t)), hint, label: hint?.host ?? (tp ? TERM_NAMES[tp] ?? tp : null) });
    }
    for (const p of unknown) if (!procOf.has(p)) procOf.set(p, { shot: false, hint: null, label: null });
  }
  for (const p of procOf.keys()) if (!pids.includes(p)) procOf.delete(p);
  return new Set(pids.filter((p) => procOf.get(p)?.shot));
}

// ---------- background sessions that have ended, and which of them Claude Code retired (FUN-206) ----------
// Claude Code's daemon retires a background session after about an hour idle ("bg retire 63f737f3: settled, idle 61m"
// in ~/.claude/daemon.log). That's normal, not a failure: Wohn takes such a session as asleep, and wakes it (resumes it)
// when it's wanted. One stopped by hand or crashed has no such line, and stays gone.
export let ended: Ended[] = [];
let retireSig = "", retires = new Map<string, { at: number; why: string }>();
/** the background sessions Claude Code retired for idling, by short id: when, and how it was ("settled", "idle-prompt") */
export function retired(): Map<string, { at: number; why: string }> {
  const f = Bun.file(`${CC}/daemon.log`);
  const sig = `${f.size}:${f.lastModified}`;
  if (sig === retireSig) return retires;
  retireSig = sig;
  const m = new Map<string, { at: number; why: string }>();
  try {
    const text = readFileSync(`${CC}/daemon.log`, "utf8");
    for (const x of text.matchAll(/^\[([^\]]+)\] \[bg\] bg retire ([0-9a-f]{8}): ([\w-]+)/gm)) m.set(x[2], { at: Date.parse(x[1]) || 0, why: x[3] });
  } catch {}
  retires = m;
  return m;
}

/** what its process's environment says of the terminal it runs in */
export const hintOf = (pid: number): HostHint | null => procOf.get(pid)?.hint ?? null;
