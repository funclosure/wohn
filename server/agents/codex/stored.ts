// Codex sessions in a terminal when there's no daemon (FUN-244 step 5, docs/48 §14): the TUI runs its own app-server
// inside itself, which nobody else can reach. The room still shows them, read only, from what Codex stores: a running
// `codex` process, its folder, and the newest thread stored for that folder since it started
// (CODEX_HOME/sessions/YYYY/MM/DD/rollout-*.jsonl). No process is started and nothing of Codex's is written.
import { existsSync, readdirSync, readFileSync, statSync, openSync, readSync, closeSync } from "node:fs";
import type { Entry } from "./said.ts";
import { processes, cwdOf } from "../../procs.ts";

export interface Stored { pid: number; id: string; cwd: string; name: string; path: string; busy: boolean; at: number }

const NOT_A_SESSION = ["exec", "app-server", "mcp", "mcp-server", "login", "logout", "proxy", "features", "completion", "debug", "apply", "sandbox", "cloud"];
/** the interactive `codex` processes running now, with their folders (not its app-server, daemon, exec or tools): from
 *  the process list kept, and each one's folder once known, never waiting on ps or lsof (FUN-369) */
function terminals(): { pid: number; cwd: string; started: number }[] {
  const out: { pid: number; cwd: string; started: number }[] = [];
  for (const p of processes()) {
    const args = p.args.split(/\s+/);
    // (the binary itself, or the npm package's launcher run by node)
    const i = /(^|\/)codex$/.test(args[0]) ? 0 : /(^|\/)node$/.test(args[0]) && /\/codex(\.js)?$/.test(args[1] ?? "") ? 1 : -1;
    if (i < 0) continue;
    const sub = args.slice(i + 1).find((a) => !a.startsWith("-"));
    if (sub && NOT_A_SESSION.includes(sub)) continue;
    const cwd = cwdOf(p);
    if (cwd) out.push({ pid: p.pid, cwd, started: p.started });
  }
  return out;
}

/** the rollouts of the last few days, newest first */
function rollouts(home: string): { path: string; mtime: number }[] {
  const out: { path: string; mtime: number }[] = [];
  for (let d = 0; d < 3; d++) {
    const t = new Date(Date.now() - d * 86400_000);
    const dir = `${home}/sessions/${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, "0")}/${String(t.getDate()).padStart(2, "0")}`;
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) if (f.startsWith("rollout-") && f.endsWith(".jsonl")) {
      try { out.push({ path: `${dir}/${f}`, mtime: statSync(`${dir}/${f}`).mtimeMs }); } catch {}
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

// (its start only, not the whole file: a rollout grows to many MB, and this is asked of each recent one: FUN-369)
function firstLine(path: string): string {
  let fd = -1;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(256 << 10), n = readSync(fd, buf, 0, buf.length, 0), s = buf.subarray(0, n).toString("utf8"), i = s.indexOf("\n");
    return i >= 0 ? s.slice(0, i) : "";
  } catch { return ""; } finally { if (fd >= 0) closeSync(fd); }
}

let cache: { at: number; list: Stored[] } = { at: 0, list: [] };
/** the terminal sessions running now, each with its stored thread (at most every 3 s) */
export function storedSessions(home: string): Stored[] {
  if (Date.now() - cache.at < 3000) return cache.list;
  const procs = terminals(), list: Stored[] = [];
  if (procs.length) {
    const files = rollouts(home), taken = new Set<string>();
    for (const p of procs.sort((a, b) => b.started - a.started)) {
      for (const f of files) {
        if (taken.has(f.path) || f.mtime < p.started - 1000) continue;
        let meta: any = null;
        try { meta = JSON.parse(firstLine(f.path)).payload; } catch { continue; }
        if (!meta?.id || meta.cwd !== p.cwd || /subagent/i.test(JSON.stringify(meta.source ?? ""))) continue;
        taken.add(f.path);
        const r = read(f.path);
        list.push({ pid: p.pid, id: meta.id, cwd: p.cwd, name: meta.thread_name || r.name || "Codex", path: f.path, busy: r.busy, at: f.mtime });
        break;
      }
    }
  }
  cache = { at: Date.now(), list };
  return list;
}

const reads = new Map<string, { size: number; entries: Entry[]; busy: boolean; name: string }>();
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** a stored thread's items, as the app-server gives them (so the same mapping reads them), and whether a turn is on */
export function read(path: string): { entries: Entry[]; busy: boolean; name: string } {
  const size = statSync(path).size, c = reads.get(path);
  if (c && c.size === size) return c;
  const entries: Entry[] = [];
  let busy = false, name = "";
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line) continue;
    let r: any;
    try { r = JSON.parse(line); } catch { continue; }
    const p = r.payload;
    if (r.type !== "event_msg" || !p) continue;
    if (p.type === "task_started") busy = true;
    else if (p.type === "task_complete" || p.type === "turn_aborted") busy = false;
    else if (p.type === "thread_name_updated" && typeof p.thread_name === "string") name = p.thread_name;
    else if (p.type === "item_completed" && p.item) {
      const it = itemOf(p.item);
      if (it) entries.push({ turnId: p.turn_id, item: it, startedAtMs: Date.parse(r.timestamp) || null, completedAtMs: Date.parse(r.timestamp) || null });
      if (!name && it?.type === "userMessage") name = String(it.content?.find((x: any) => x.type === "text")?.text ?? "").split("\n")[0].slice(0, 40);
    }
  }
  const out = { size, entries, busy, name };
  reads.set(path, out);
  return out;
}
/** Codex's stored item (its core shape) as the app-server's */
function itemOf(x: any): any {
  const type = lower(String(x.type ?? ""));
  if (type === "userMessage") return { type, id: x.id, content: (x.content ?? []).map((c: any) => ({ ...c, type: c.type === "local_image" ? "localImage" : c.type })) };
  if (type === "agentMessage") return { type, id: x.id, text: (x.content ?? []).map((c: any) => c.text ?? "").join("") };
  if (type === "commandExecution") return { type, id: x.id, command: Array.isArray(x.command) ? x.command.join(" ") : x.command,
    commandActions: (x.parsed_cmd ?? []).map((c: any) => ({ type: c.type, command: c.cmd })), status: x.status, exitCode: x.exit_code ?? null };
  if (type === "fileChange") return { type, id: x.id, changes: Object.keys(x.changes ?? {}).map((path) => ({ path })), status: x.status };
  if (type === "mcpToolCall") return { type, id: x.id, server: x.server, tool: x.tool, arguments: x.arguments, error: x.error ?? null };
  if (type === "webSearch") return { type, id: x.id, query: x.query };
  return null;
}
