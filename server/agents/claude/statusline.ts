// A session's status line (FUN-219: "i want to reuse that rules and rebuild it for the sessions, so that we can
// utilize the statusline"). Claude Code draws the person's `statusLine` command under its prompt, from a JSON it pipes
// in; a background session never draws it, and the room never saw it. So Wohn builds the same JSON for each session from
// its transcript (its model, how full its context is, its folder), runs the person's own command on it, and keeps what
// it printed: the words, and their colours as data (the ANSI codes read, not shown). When they change their command, the
// room follows. No command, or one that fails: Wohn's own, the same three things (the model, a ten-cell bar of the
// context, green / amber from 50% / red from 80%, and the git branch, or the short hash).
//
// It runs only when a session's transcript has changed (and not more than every few seconds for a busy one), one at a
// time, with a timeout. `rate_limits` is left out of what it's given, so a command that records those (the person's does)
// doesn't write anything when the room runs it. The person's settings.json is only read, never written.
import { mark } from "../../held.ts";
import { statSync, readFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { CC } from "./find.ts";
import { output } from "../../procs.ts";
import { talkPath } from "./conversation.ts";
import type { Session } from "../types.ts";

export interface Seg { t: string; c?: string; b?: true }
export interface StatusLine {
  segs: Seg[];
  level: "ok" | "amber" | "red";     // how full its context is, by the colours the command gave it (or the percentage)
  pct: number; model: string; branch?: string;
  own?: true;                        // Wohn's own rules (no statusLine, or it failed)
}

const EVERY_MS = 8_000, TIMEOUT_MS = 4_000, TAIL = 768 << 10;
const known = new Map<string, { sig: string; at: number; line: StatusLine | null }>();
const missing = new Map<string, number>();
let queue: Promise<void> = Promise.resolve(), busy = new Set<string>();

/** its status line as last made (null: none yet) */
export const statusLineOf = (key: string) => known.get(key)?.line ?? null;

/** look at these sessions' transcripts; make the line again for any that changed. onChange when one did */
export async function stepStatusLines(list: Pick<Session, "key" | "cwd" | "name" | "kind" | "pid" | "id" | "status">[], onChange: () => void) {
  for (const s of list) {
    if (busy.has(s.key)) continue;
    // (its own transcript, or, woken and not spoken to since, the one it carries on: FUN-206. None yet: looked for
    // again now and then, not every poll)
    if ((missing.get(s.key) ?? 0) > Date.now()) continue;
    const path = await talkPath(s as Session).catch(() => null);
    if (!path) { missing.set(s.key, Date.now() + 15_000); continue; }
    missing.delete(s.key);
    let sig = "";
    try { const st = statSync(path); sig = `${st.size}:${st.mtimeMs}:${s.cwd}`; } catch { continue; }
    const k = known.get(s.key);
    if (k && (k.sig === sig || Date.now() - k.at < EVERY_MS)) continue;
    busy.add(s.key);
    queue = queue.then(async () => {
      try {
        mark(`status line: ${s.name}`);
        const line = await make(path, s.key, s.cwd);
        const was = JSON.stringify(known.get(s.key)?.line ?? null);
        known.set(s.key, { sig, at: Date.now(), line });
        if (JSON.stringify(line) !== was) onChange();
      } catch (e) { console.error(`wohn: ${s.name}'s status line:`, e); known.set(s.key, { sig, at: Date.now(), line: k?.line ?? null }); }
      finally { busy.delete(s.key); }
    });
  }
  for (const key of known.keys()) if (!list.some((s) => s.key === key)) known.delete(key);
}

// ---------- what Claude Code would give the command ----------
interface Usage { model: string; used: number }
/** the session's model now and how much of the context its last reply used (input, cache read, cache made: as Claude
 *  Code counts). The model is the newest of: the last request Claude Code made (an "api-request" entry, its params.model,
 *  2.1.347 on), a /model since ("Set model to `Fable 5.2`"), the last reply's model (FUN-219: "the model update
 *  didn't refresh the statusline"). Read from the end; what was found is kept per transcript, so the next look reads only
 *  what's new, and a long run of big entries with no reply in it (a busy turn's requests) doesn't lose it. */
const seen = new Map<string, { size: number; model: string | null; used: number | null }>();
// (FUN-369: read awaited, in pieces from the end, never the whole of a transcript at once: the first look at one used to
// read it all in a single synchronous call, 1.9 GB for one of them, and nothing else was served meanwhile. A transcript
// that isn't there (yet, or any more) is no line, quietly)
const PIECE = 2 << 20, AT_MOST = 256 << 20;
type Fh = Awaited<ReturnType<typeof open>>;
export async function lastUsage(path: string): Promise<Usage | null> {
  let fh: Fh;
  try { fh = await open(path, "r"); } catch { return null; }
  try {
    const size = (await fh.stat()).size, was = seen.get(path), kept = !!was && was.size <= size;
    // (from where it was read to last, or from the end; nothing found there, further back, piece by piece)
    const to = kept ? was!.size : 0;
    let { model, used } = await scanBack(fh, Math.max(to, size - TAIL), size);
    if (model === null) model = kept ? was!.model : null;
    if (used === null) used = kept ? was!.used : null;
    if ((model === null || used === null) && !kept && size > TAIL) {
      const more = await scanBack(fh, Math.max(0, size - AT_MOST), size - TAIL, { model, used });
      model ??= more.model; used ??= more.used;
    }
    seen.set(path, { size, model, used });
    for (const k of seen.keys()) if (seen.size > 200) seen.delete(k); else break;
    return model ? { model, used: used ?? 0 } : null;
  } finally { await fh.close(); }
}
/** what the lines between `from` and `to` say, the newest first: read backwards a piece at a time (a line cut by a
 *  piece's start goes with the piece before), until both are found */
async function scanBack(fh: Fh, from: number, to: number, have: { model: string | null; used: number | null } = { model: null, used: null }) {
  let model: string | null = have.model, used: number | null = have.used, end = to, carry = Buffer.alloc(0);
  while (end > from && (model === null || used === null)) {
    const start = Math.max(from, end - PIECE), buf = Buffer.alloc(end - start);
    await fh.read(buf, 0, buf.length, start);
    const all = Buffer.concat([buf, carry]);
    // (the first line may be cut, unless this is where the reading starts)
    const cut = start > from ? all.indexOf(10) : -1;
    carry = cut >= 0 ? Buffer.from(all.subarray(0, cut)) : Buffer.alloc(0);
    const r = scan(all.subarray(cut + 1).toString("utf8"));
    model ??= r.model; used ??= r.used;
    end = start;
  }
  return { model: have.model === null ? model : null, used: have.used === null ? used : null };
}
function scan(text: string): { model: string | null; used: number | null } {
  const lines = text.split("\n");
  let model: string | null = null, used: number | null = null;
  for (let i = lines.length - 1; i >= 0 && (model === null || used === null); i--) {
    const l = lines[i];
    if (model === null && l.startsWith('{"type":"api-request",')) {
      let d: any; try { d = JSON.parse(l); } catch { continue; }
      if (d.params?.model && (!d.querySource || d.querySource === "repl_main_thread" || d.querySource === "sdk")) model = String(d.params.model);
      continue;
    }
    if (model === null && l.includes("Set model to")) {
      let d: any; try { d = JSON.parse(l); } catch { continue; }
      const c = typeof d.message?.content === "string" ? d.message.content : "";
      const m = /<local-command-stdout>Set model to (?:`|\*\*)?([^`*\n]+?)(?:`|\*\*)?(?:\s+and saved|\s*<|\s*$)/.exec(c);
      if (d.type === "user" && !d.isSidechain && m) { model = idOf(m[1]); continue; }
    }
    if (!l.includes('"assistant"') || !l.includes('"usage"')) continue;
    let d: any; try { d = JSON.parse(l); } catch { continue; }
    if (d.type !== "assistant" || d.isSidechain || !d.message?.usage) continue;
    const m = String(d.message.model ?? ""), u = d.message.usage;
    if (!m || m === "<synthetic>") continue;
    model ??= m;
    used ??= (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
  }
  return { model, used };
}
/** what /model says it set ("Fable 5.2", "Opus 4.8 (1M context)", "sonnet", "claude-opus-5-5[1m]") → a model id, as near
 *  as can be told; a name it can't read stays as it is (displayName then shows it as it came) */
export function idOf(said: string): string {
  const t = said.trim(), one = /1M/i.test(t) ? "[1m]" : "";
  if (/^claude-/.test(t)) return t;
  const m = /^(fable|opus|sonnet|haiku)\s+(\d+)(?:\.(\d{1,2}))?/i.exec(t);
  if (m) return `claude-${m[1].toLowerCase()}-${m[2]}${m[3] ? "-" + m[3] : ""}${one}`;
  return t.replace(/\s*\(.*\)$/, "");
}
/** "claude-opus-5-5" → "Opus 5.5", as Claude Code names it */
export function displayName(id: string) {
  const m = /^claude-(?:3-(?:5|7)-)?([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?/.exec(id.replace(/\[.*\]$/, ""));
  if (!m) return id;
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? "." + m[3] : ""}`;
}
/** the model's context window, in tokens (code.claude.com model-config and platform context-windows docs, 2026-12):
 *  1M for the 5.x models and Opus 4.6 to 4.8; 200K for the rest, unless chosen with [1m] */
export function windowOf(id: string, used: number) {
  if (process.env.CLAUDE_CODE_DISABLE_1M_CONTEXT === "1") return 200_000;
  if (/\[1m\]/i.test(id) || used > 200_000) return 1_000_000;
  if (/^claude-(fable-5|opus-5|sonnet-5|haiku-5|opus-4-[678])/.test(id)) return 1_000_000;
  return 200_000;
}
// (used_percentage is of the whole window: wayside-55's own terminal read 47% at 473,899 tokens on Opus 5.5, 12-14;
// the docs' "against the auto-compact window, about 400K" didn't match what Claude Code draws)

// ---------- running the person's command ----------
function settings(): any { try { return JSON.parse(readFileSync(`${CC}/settings.json`, "utf8")); } catch { return null; } }
function command(): string | null {
  try {
    const s = settings();
    return s?.statusLine?.type === "command" && typeof s.statusLine.command === "string" && s.statusLine.command.trim() ? s.statusLine.command : null;
  } catch { return null; }
}
async function make(path: string, key: string, cwd: string): Promise<StatusLine | null> {
  const u = await lastUsage(path);
  if (!u) return null;
  const model = displayName(u.model), size = windowOf(u.model, u.used);
  const pct = Math.max(0, Math.min(100, (u.used / size) * 100));
  const input = {
    hook_event_name: "Status", session_id: key, transcript_path: path, cwd,
    model: { id: u.model, display_name: model },
    workspace: { current_dir: cwd, project_dir: cwd },
    context_window: { used_percentage: Math.round(pct * 10) / 10, remaining_percentage: Math.round((100 - pct) * 10) / 10, context_window_size: size, total_input_tokens: u.used },
    exceeds_200k_tokens: u.used > 200_000,
  };
  const cmd = command();
  if (cmd) {
    const out = await run(cmd, JSON.stringify(input), cwd);
    if (out !== null && out.trim()) {
      const segs = readAnsi(out.split("\n")[0]);
      return { segs, level: levelOf(segs, pct), pct: Math.round(pct), model, ...branchIn(segs, model) };
    }
  }
  return own(model, pct, cwd);
}
async function run(cmd: string, stdin: string, cwd: string): Promise<string | null> {
  try {
    const p = Bun.spawn(["/bin/sh", "-c", cmd], { cwd, stdin: new TextEncoder().encode(stdin), stdout: "pipe", stderr: "ignore", env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: "" } });
    const t = setTimeout(() => p.kill(), TIMEOUT_MS);
    const [out, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
    clearTimeout(t);
    return code === 0 ? out : null;
  } catch { return null; }
}

// ---------- the colours, as data ----------
// (on the room's cream cards: the terminal's colours made a little deeper so they read)
const BASIC = ["#2b2722", "#c0392b", "#3f8a4a", "#b7791f", "#3a64a8", "#8e4a8e", "#2a7f8f", "#8a8580"];
const BRIGHT = ["#8a8580", "#d9483b", "#4fa35b", "#c98a22", "#4a78c0", "#a45ca4", "#3a95a6", "#6f6a64"];
export function readAnsi(text: string): Seg[] {
  const segs: Seg[] = [];
  let c: string | undefined, b = false;
  const push = (t: string) => {
    if (!t) return;
    const last = segs[segs.length - 1];
    if (last && last.c === c && !!last.b === b) last.t += t; else segs.push({ t, ...(c ? { c } : {}), ...(b ? { b: true as const } : {}) });
  };
  const re = /\x1b\[([0-9;]*)m|\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g;
  let at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    push(text.slice(at, m.index)); at = re.lastIndex;
    if (m[1] === undefined) continue;
    const n = (m[1] || "0").split(";").map(Number);
    for (let i = 0; i < n.length; i++) {
      const x = n[i];
      if (x === 0) { c = undefined; b = false; }
      else if (x === 1) b = true;
      else if (x === 22) b = false;
      else if (x === 39) c = undefined;
      else if (x >= 30 && x <= 37) c = BASIC[x - 30];
      else if (x >= 90 && x <= 97) c = BRIGHT[x - 90];
      else if (x === 38 && n[i + 1] === 5) { c = xterm(n[i + 2]); i += 2; }
      else if (x === 38 && n[i + 1] === 2) { c = "#" + [n[i + 2], n[i + 3], n[i + 4]].map((v) => (v & 255).toString(16).padStart(2, "0")).join(""); i += 4; }
    }
  }
  push(text.slice(at));
  return segs.map((s) => ({ ...s, t: s.t.replace(/[\x00-\x1f\x7f]/g, "") })).filter((s) => s.t);
}
function xterm(n: number) {
  if (n < 8) return BASIC[n];
  if (n < 16) return BRIGHT[n - 8];
  if (n >= 232) { const v = 8 + (n - 232) * 10; return "#" + v.toString(16).padStart(2, "0").repeat(3); }
  const k = n - 16, f = (v: number) => (v ? 55 + v * 40 : 0).toString(16).padStart(2, "0");
  return "#" + f(Math.floor(k / 36)) + f(Math.floor(k / 6) % 6) + f(k % 6);
}
/** red or amber, as the command coloured it; with no colours at all, by the percentage */
function levelOf(segs: Seg[], pct: number): StatusLine["level"] {
  const cs = segs.map((s) => s.c).filter(Boolean) as string[];
  if (!cs.length) return pct >= 80 ? "red" : pct >= 50 ? "amber" : "ok";
  if (cs.some((c) => c === BASIC[1] || c === BRIGHT[1] || hueOf(c) === "red")) return "red";
  if (cs.some((c) => c === BASIC[3] || c === BRIGHT[3] || hueOf(c) === "amber")) return "amber";
  return "ok";
}
function hueOf(hex: string): "red" | "amber" | null {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (r > 150 && g < 90 && b < 90) return "red";
  if (r > 170 && g > 110 && g < 200 && b < 90) return "amber";
  return null;
}
/** the branch, if the line ends with it after a separator (for `wohn ls`) */
function branchIn(segs: Seg[], model: string): { branch?: string } {
  const parts = segs.map((s) => s.t).join("").split(/\s+[|│·]\s+/);
  const last = parts.length > 2 ? parts[parts.length - 1].trim() : "";
  return last && last !== model && !/%$/.test(last) ? { branch: last } : {};
}

// ---------- Wohn's own, when there's no command ----------
async function own(model: string, pct: number, cwd: string): Promise<StatusLine> {
  const p = Math.round(pct), filled = Math.round(p / 10), level = p >= 80 ? "red" : p >= 50 ? "amber" : "ok";
  const c = level === "red" ? BASIC[1] : level === "amber" ? BASIC[3] : BASIC[2];
  const branch = (await git(cwd, ["branch", "--show-current"])) || (await git(cwd, ["rev-parse", "--short", "HEAD"]));
  const segs: Seg[] = [{ t: model, c: BASIC[6], b: true }, { t: " | ", c: BRIGHT[0] }, { t: `${"█".repeat(filled)}${"░".repeat(10 - filled)} ${p}%`, c }];
  if (branch) segs.push({ t: " | ", c: BRIGHT[0] }, { t: branch, c: BASIC[5] });
  return { segs, level, pct: p, model, ...(branch ? { branch } : {}), own: true };
}
// (awaited, with a time limit: FUN-369)
async function git(cwd: string, args: string[]) {
  return ((await output(["git", "--no-optional-locks", "-C", cwd, ...args], 4000)) ?? "").trim();
}
