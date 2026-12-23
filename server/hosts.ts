// The terminal a session runs in (FUN-242: "can Wohn also work with Herdr (instead of Rex)"). An interactive
// session lives in some terminal app's pane; Wohn reads that pane's screen and presses keys in it to answer a dialog
// for you (FUN-162). Each app is an adapter: find the session's pane, read it, send keys, send text. Rex and Herdr so
// far; a session in neither (a plain terminal) still works, only its dialogs are answered where it runs.
// Which app a session is in comes from its process's environment (sessions.ts reads it with the command line, once
// per process): Herdr gives every pane HERDR_PANE_ID and HERDR_SESSION, Rex REX_BLOCK. Then the app's own list is
// asked whether that pane's program really is the session (it may have moved): if not, its panes are looked through.
// Wohn never starts either app: Rex's CLI with --autostart=false; Herdr's control commands don't start its server.
import { existsSync } from "node:fs";
import { homedir } from "node:os";

export type HostName = "Rex" | "Herdr" | "claude-bg";
/** what a session's environment says of where it runs */
export interface HostHint { host: HostName; pane: string; session?: string; bin?: string }
/** a session's pane: read its screen (its last lines), press a key (a digit, or up / down / enter / tab / escape),
 *  type words */
export interface Pane {
  host: HostName; id: string;
  read(): Promise<string[]>; key(k: string): Promise<void>; text(t: string): Promise<void>;
  /** its screen with what's drawn faint left out (a suggestion in grey in Claude Code's prompt): where it can tell */
  bright?(): Promise<string[]>;
  /** let it go, once done with (a pane opened for the purpose: an attach detaches); none for an app's own pane */
  close?(): void;
  /** how its screen is waited for: ms before the first read, between reads, and for a dialog to finish drawing */
  pace?: { first: number; every: number; settle: number };
}
/** an app's own pane is read as it is: at once, every 250 ms */
export const PANE_PACE = { first: 0, every: 250, settle: 0 };

/** where a process runs, from its environment as `ps -E` gives it (innermost first: Herdr's panes may carry Rex's
 *  variables too, when its server was started from a Rex pane) */
export function hintFrom(env: string): HostHint | null {
  const v = (k: string) => new RegExp(`(?:^|\\s)${k}=(\\S+)`).exec(env)?.[1];
  const hp = v("HERDR_PANE_ID");
  if (hp) return { host: "Herdr", pane: hp, session: v("HERDR_SESSION"), bin: v("HERDR_BIN_PATH") };
  const rb = v("REX_BLOCK");
  if (rb) return { host: "Rex", pane: rb };
  return null;
}

async function run(cmd: string[], json = true): Promise<any> {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0) throw new Error(err.trim().split("\n")[0] || `${cmd[0]} exited ${code}`);
  return json ? JSON.parse(out) : out;
}
const lastLines = (t: string) => t.replace(/\s+$/, "").split("\n").slice(-60);

// ---------- Rex ----------
const REX = process.env.WOHN_REX_BIN ?? `${homedir()}/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex`;
// (never --autostart: starting Rex again would end every session in it)
const rex = (args: string[], json = true) => run([REX, "--autostart=false", ...args], json);
const rexPid = async (block: string) => (await rex(["block", "call", "-b", block, "process"]).catch(() => null))?.foreground?.pid;
const rexBlocks = new Map<number, string>();             // a process id → the Rex block it's the program of
let rexLooked = 0;
async function rexBlockOf(pid: number, hint: string | null): Promise<string | null> {
  for (const b of [rexBlocks.get(pid), hint]) if (b && (await rexPid(b)) === pid) { rexBlocks.set(pid, b); return b; }
  rexBlocks.delete(pid);
  // look through every block at most every 20 s (a session not in Rex would have every poll walk all of Rex)
  if (Date.now() - rexLooked < 20_000 || !existsSync(REX)) return null;
  rexLooked = Date.now();
  const sessions = (await rex(["api", "call", "session.list"]).catch(() => null))?.sessions ?? [];
  for (const ss of sessions) {
    const blocks = (await rex(["api", "call", "session.list_blocks", JSON.stringify({ session_id: ss.session_id })]).catch(() => null))?.blocks ?? [];
    for (const b of blocks) {
      if (b?.creator_name !== "com.superlogical.terminal" || typeof b.block_id !== "string") continue;
      const p = await rexPid(b.block_id);
      if (Number.isInteger(p)) rexBlocks.set(p, b.block_id);
    }
  }
  return rexBlocks.get(pid) ?? null;
}
function rexPane(block: string): Pane {
  return {
    host: "Rex", id: block,
    read: async () => lastLines(await rex(["capture", "-b", block, "--format", "text"], false)),
    key: async (k) => { await rex(["send-key", "-b", block, k], false); },
    text: async (t) => { await rex(["send", "-b", block, t], false); },
  };
}

// ---------- Herdr ----------
const HERDR = process.env.WOHN_HERDR_BIN ?? (existsSync(`${homedir()}/.local/bin/herdr`) ? `${homedir()}/.local/bin/herdr` : "herdr");
const herdr = (h: HostHint, args: string[], json = true) =>
  run([h.bin && existsSync(h.bin) ? h.bin : HERDR, ...(h.session ? ["--session", h.session] : []), ...args], json);
const herdrPids = async (h: HostHint, pane: string): Promise<number[]> =>
  ((await herdr(h, ["pane", "process-info", "--pane", pane]).catch(() => null))?.result?.process_info?.foreground_processes ?? [])
    .map((p: any) => Number(p?.pid)).filter(Number.isInteger);
const herdrPanes = new Map<number, string>();
const herdrLooked = new Map<string, number>();         // by Herdr session: when its panes were last looked through
async function herdrPaneOf(pid: number, h: HostHint): Promise<string | null> {
  for (const p of [herdrPanes.get(pid), h.pane]) if (p && (await herdrPids(h, p)).includes(pid)) { herdrPanes.set(pid, p); return p; }
  herdrPanes.delete(pid);
  // (moved to another pane, which gets a new id: its session's panes looked through, at most every 20 s)
  const k = h.session ?? "";
  if (Date.now() - (herdrLooked.get(k) ?? 0) < 20_000) return null;
  herdrLooked.set(k, Date.now());
  const panes = (await herdr(h, ["pane", "list"]).catch(() => null))?.result?.panes ?? [];
  for (const p of panes) if (typeof p?.pane_id === "string" && (await herdrPids(h, p.pane_id)).includes(pid)) { herdrPanes.set(pid, p.pane_id); return p.pane_id; }
  return null;
}
// (its key names: Herdr says esc; a digit or a letter goes as text)
const HERDR_KEY: Record<string, string> = { escape: "esc", esc: "esc", up: "up", down: "down", enter: "enter", tab: "tab", left: "left", right: "right" };
function herdrPane(id: string, h: HostHint): Pane {
  return {
    host: "Herdr", id,
    read: async () => lastLines(await herdr(h, ["pane", "read", id, "--source", "visible", "--format", "text"], false)),
    key: async (k) => {
      const name = HERDR_KEY[k.toLowerCase()];
      if (name) await herdr(h, ["pane", "send-keys", id, name], false); else await herdr(h, ["pane", "send-text", id, k], false);
    },
    text: async (t) => { await herdr(h, ["pane", "send-text", id, t], false); },
  };
}

/** the pane an interactive session runs in, by the app its environment names (or Rex, looked through, when it names
 *  none: a session started before Wohn read environments); null when it can't be reached */
export async function paneOf(pid: number, hint: HostHint | null): Promise<Pane | null> {
  if (hint?.host === "Herdr") { const p = await herdrPaneOf(pid, hint); return p ? herdrPane(p, hint) : null; }
  const b = await rexBlockOf(pid, hint?.host === "Rex" ? hint.pane : null);
  return b ? rexPane(b) : null;
}
