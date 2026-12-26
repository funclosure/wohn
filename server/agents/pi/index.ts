// Pi as an agent adapter (FUN-244, docs/48 §16–17). Pi has no daemon: its RPC mode talks only to the process that
// started it. So a Pi that Wohn starts runs under a relay of its own (relay.ts), apart from Wohn's server, and Wohn
// talks to it through the relay's socket: live, said to, asked and answered, through restarts of the server. A Pi in
// a terminal is shown read only, from its session file. Pi asks only through extensions (it has no permission
// prompts): their dialogs come over RPC and are answered there.
//
// Wohn never carries on a session that's open in a terminal (by its process: Pi takes no lock), and every Pi it starts
// runs with PI_SKIP_VERSION_CHECK=1 and PI_TELEMETRY=0 (the relay sets them).
import { processes, freshProcesses, startOf, keptStartOf, cwdOf, cwdNow, type Proc } from "../../procs.ts";
import { toolPaths } from "../../workproject.ts";
import { lineWriter, lineReader } from "./lines.ts";
const toRelay = lineWriter();             // (whole lines, however long: a prompt with pictures)
import { withWohn } from "../path.ts";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, unlinkSync } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import { WOHN_HOME } from "../../world.ts";
import type { AgentAdapter, Session, Can, Ended, Ask, Dialog, Answered, Choice, Page, Tail, Pending, ModelNow, ModelChoice } from "../types.ts";
import { RELAY_VERSION } from "./relay.ts";
import { pageOf, tailOf, pictureAt, midTurn, nameOf, readFile } from "./said.ts";
import * as room from "./room-agent.ts";

const AGENT_DIR = () => process.env.PI_CODING_AGENT_DIR || `${homedir()}/.pi/agent`;
const SESSIONS = () => process.env.PI_CODING_AGENT_SESSION_DIR || `${AGENT_DIR()}/sessions`;
const RUN = () => `${WOHN_HOME}/run/pi`;
const RELAY = `${import.meta.dir}/relay.ts`;
const piBin = () => process.env.WOHN_PI || Bun.which("pi") || null;
const keyOf = (id: string) => `pi:${id}`;
const idOf = (s: Pick<Session, "key">) => s.key.slice(3);
/** the server's environment without a Claude session's identity, should it have one (started from inside one) */
const withoutClaude = (e: NodeJS.ProcessEnv) => Object.fromEntries(Object.entries(e).filter(([k]) => !["CLAUDE_CODE_SESSION_ID", "CLAUDE_PID", "CLAUDECODE"].includes(k)));
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// ---------- what went wrong, for the room to say (a relay without its Pi, a Pi without its relay…) ----------
const problems: { at: number; text: string }[] = [];
function report(text: string) { console.error(`wohn: Pi: ${text}`); problems.push({ at: Date.now(), text }); }

// ---------- the session files ----------
interface File { file: string; id: string; cwd: string; started: number; mtime: number }
const headers = new Map<string, { mtime: number; f: File | null }>();
let files: File[] = [], filesAt = 0;
/** recent session files (two weeks), newest first */
function sessionFiles(): File[] {
  if (Date.now() - filesAt < 3000) return files;
  filesAt = Date.now();
  const out: File[] = [], root = SESSIONS();
  if (!existsSync(root)) return (files = []);
  const since = Date.now() - 14 * 86400_000;
  for (const d of readdirSync(root)) {
    let names: string[];
    try { names = readdirSync(`${root}/${d}`); } catch { continue; }
    for (const n of names) {
      if (!n.endsWith(".jsonl")) continue;
      const file = `${root}/${d}/${n}`;
      let mtime: number;
      try { mtime = statSync(file).mtimeMs; } catch { continue; }
      if (mtime < since) continue;
      let h = headers.get(file);
      if (!h || h.mtime !== mtime) {
        let f: File | null = null;
        try { const x = readFile(file).header; if (x?.id && x.cwd) f = { file, id: x.id, cwd: x.cwd, started: Date.parse(x.timestamp) || mtime, mtime }; } catch {}
        h = { mtime, f }; headers.set(file, h);
      }
      if (h.f) out.push({ ...h.f, mtime });
    }
  }
  return (files = out.sort((a, b) => b.mtime - a.mtime));
}
const fileOfId = (id: string) => sessionFiles().find((f) => f.id === id) ?? null;

// ---------- Pi in a terminal (any `pi` that isn't under a relay of Wohn's) ----------
interface Term { pid: number; cwd: string; started: number; file: File | null }
let terms: Term[] = [], termsAt = 0, procsSeen: Proc[] | null = null;
// (from the process list kept, and each one's folder once known: never waiting on ps or lsof, FUN-369)
const isPi = (args: string) => args === "pi" || /^pi\s/.test(args) || /\/pi-coding-agent\/dist\/cli\.js(\s|$)/.test(args);
function terminals(list: Proc[] = processes(), cwd: (p: Proc) => string | null = cwdOf): Term[] {
  if (list === procsSeen && Date.now() - termsAt < 3000) return terms;
  termsAt = Date.now(); procsSeen = list;
  const ours = new Set([...relays.values()].map((r) => r.pi));
  const out: Term[] = [];
  for (const p of list) {
    // (Pi sets its process title to "pi"; before that it's node running its cli.js)
    if (!isPi(p.args)) continue;
    if (ours.has(p.pid) || [...relays.values()].some((r) => r.relay === p.ppid)) continue;
    const dir = cwd(p);
    if (!dir) continue;                                  // (its folder not known yet: it shows at the next look)
    out.push({ pid: p.pid, cwd: dir, started: p.started, file: null });
  }
  // each with the newest session for its folder written since it started (none until its first message)
  const taken = new Set<string>();
  for (const t of out.sort((a, b) => b.started - a.started)) {
    const f = sessionFiles().find((x) => !taken.has(x.file) && x.cwd === t.cwd && x.mtime >= t.started - 1000);
    if (f) { t.file = f; taken.add(f.file); }
  }
  return (terms = out);
}
/** why it can't be carried on here: open in a terminal (null: it can). Asked fresh, as it acts on the answer */
async function openInTerminal(f: File): Promise<string | null> {
  // (couldn't be told, on a very busy Mac: not carried on, so it isn't opened twice)
  const BUSY = "the Mac is too busy just now to tell whether it's open in a terminal: try again in a moment";
  const list = await freshProcesses(), dirs = new Map<number, string | null>();
  if (list === null) return BUSY;
  for (const p of list) if (isPi(p.args)) { const d = await cwdNow(p); if (d === undefined) return BUSY; dirs.set(p.pid, d); }
  termsAt = 0;
  for (const t of terminals(list, (p) => dirs.get(p.pid) ?? null)) {
    if (t.file?.file === f.file) return "it's open in a terminal: carry it on there";
    // (a Pi in its folder that hasn't written yet may have resumed it)
    if (t.cwd === f.cwd && !t.file) return "a Pi in its folder may have it open: carry it on there, or close that one first";
  }
  return null;
}

// ---------- the relays: Wohn's own Pi sessions ----------
interface Relay {
  id: string; relay: number; pi: number; cwd: string; started: number;
  conn: any | null; ok: boolean;                // connected; its version is this server's
  session: { id: string; file: string; name: string | null } | null;
  model?: { provider: string; id: string; name: string; reasoning: boolean } | null;   // as its get_state last said (FUN-265)
  thinking?: string;
  busy: boolean;
  dialogs: any[];                                // open dialogs, oldest first
  waiting: Map<string, (m: any) => void>;
  n: number;
}
const relays = new Map<string, Relay>();       // by relay id
let checked = false;

function line(r: Relay, m: any) {
  if (m.type === "relay") {
    r.ok = m.v === RELAY_VERSION;
    if (!r.ok) report(`the relay of a Pi session (${r.cwd}) is version ${m.v}, this Wohn speaks ${RELAY_VERSION}: it's shown read only until it ends`);
    return;
  }
  if (m.type === "response" && m.id && r.waiting.has(m.id)) { r.waiting.get(m.id)!(m); r.waiting.delete(m.id); return; }
  if (m.type === "agent_start") r.busy = true;
  else if (m.type === "agent_end") { r.busy = false; void state(r); }
  else if (m.type === "extension_ui_request" && ["select", "confirm", "input", "editor"].includes(m.method)) {
    if (!r.dialogs.some((d) => d.id === m.id)) r.dialogs.push({ ...m, until: m.timeout ? Date.now() + m.timeout : Infinity });
  }
}
function call(r: Relay, o: any, ms = 10000): Promise<any> {
  return new Promise((ok, no) => {
    if (!r.conn) return no(new Error("not connected to its relay"));
    const id = `w${++r.n}`;
    const t = setTimeout(() => { r.waiting.delete(id); no(new Error(`Pi didn't answer ${o.type}`)); }, ms);
    r.waiting.set(id, (m) => { clearTimeout(t); m.success === false ? no(new Error(m.error ?? `${o.type} failed`)) : ok(m.data ?? {}); });
    toRelay.send(r.conn, JSON.stringify({ ...o, id }));
  });
}
const tell = (r: Relay, o: any) => { if (r.conn) toRelay.send(r.conn, JSON.stringify(o)); };
async function state(r: Relay) {
  const d = await call(r, { type: "get_state" }).catch(() => null);
  if (d?.sessionId) { r.session = { id: d.sessionId, file: d.sessionFile, name: d.sessionName ?? null }; r.busy = !!d.isStreaming || r.busy && !!d.isStreaming; }
  if (d?.model) r.model = { provider: String(d.model.provider ?? ""), id: String(d.model.id ?? ""), name: String(d.model.name ?? d.model.id ?? ""), reasoning: !!d.model.reasoning };
  if (typeof d?.thinkingLevel === "string") r.thinking = d.thinkingLevel;
}
async function connect(r: Relay) {
  const read = lineReader((l) => { try { line(r, JSON.parse(l)); } catch {} });
  r.conn = await Bun.connect({ unix: `${RUN()}/${r.id}.sock`, socket: {
    data(_s, b) { read(b); },
    drain(s) { toRelay.drain(s); },
    close(s) { r.conn = null; toRelay.drop(s); },
    error(s) { r.conn = null; toRelay.drop(s); },
  } }).catch(() => null);
  if (r.conn) await state(r);
}

/** the relays in the runtime folder: connected to; and at start, anything left over found and reported */
async function stepRelays() {
  const dir = RUN();
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) {
    if (!n.endsWith(".json") || n === "started.json") continue;
    const id = n.slice(0, -5);
    if (relays.has(id)) continue;
    let meta: any;
    try { meta = JSON.parse(readFileSync(`${dir}/${n}`, "utf8")); } catch { continue; }
    // (each pid only if it's still the process the note names: one started after the note was written is another
    // process that got the same number, after a restart, and is never stopped: FUN-278)
    const ra = await sameProcess(meta.relay, meta.started), pa = await sameProcess(meta.pi, meta.started);
    // (couldn't be told, on a very busy Mac: its note is left as it is, and looked at again at the next look)
    if (ra === null || pa === null) continue;
    if (ra && pa) {
      const r: Relay = { id, relay: meta.relay, pi: meta.pi, cwd: meta.cwd, started: meta.started, conn: null, ok: true, session: null, busy: false, dialogs: [], waiting: new Map(), n: 0 };
      relays.set(id, r);
      await connect(r);
      continue;
    }
    // (left over: a relay without its Pi, a Pi without its relay, or a note of neither)
    if (ra) { report(`a relay without its Pi (pid ${meta.relay}, ${meta.cwd}): stopped it`); try { process.kill(meta.relay, "SIGTERM"); } catch {} }
    else if (pa) { report(`a Pi without its relay (pid ${meta.pi}, ${meta.cwd}): Wohn can't reach it, so it was stopped; its conversation is kept`); try { process.kill(meta.pi, "SIGTERM"); } catch {} }
    else console.error(`wohn: Pi: the note of a relay that ended (${id}) cleared`);
    for (const f of [`${dir}/${id}.json`, `${dir}/${id}.sock`]) try { unlinkSync(f); } catch {}
  }
  for (const [id, r] of relays) if (!alive(r.relay)) { relays.delete(id); r.conn = null; }
  for (const r of relays.values()) if (!r.conn && alive(r.relay)) await connect(r);
  // what Wohn started, kept by pid and start time (Pi 1.10 sets its title over its environment, so a mark there can't
  // be read): once, at start, one still running without its relay (its note gone too) is found
  const kept = startedRecord();
  if (!checked && await freshProcesses() !== null) {
    checked = true;
    for (const [pid, k] of Object.entries(kept)) {
      if ([...relays.values()].some((r) => r.pi === Number(pid))) continue;
      const at = await startOf(Number(pid));
      if (at === null) { checked = false; continue; }           // (couldn't be told: kept, looked at again next time)
      if (same(at, k.at)) {
        report(`a Pi without its relay (pid ${pid}, ${k.cwd}): Wohn can't reach it, so it was stopped; its conversation is kept`);
        try { process.kill(Number(pid), "SIGTERM"); } catch {}
      }
      delete kept[pid];
    }
  }
  // (from the list kept, a few seconds old at most: one not in it yet is noted at the next look)
  if (Object.keys(kept).length || relays.size) {
    const list = processes();
    if (list.length) {
      for (const r of relays.values()) if (!kept[r.pi]) { const at = keptStartOf(r.pi); if (at) kept[r.pi] = { at, cwd: r.cwd }; }
      for (const pid of Object.keys(kept)) if (!keptStartOf(Number(pid))) delete kept[pid];
    }
  }
  saveStarted(kept);
}
/** whether `pid` can be the process a note written at `at` (ms) names: running, and started no later than that (ps
 *  gives the start to the second) */
async function sameProcess(pid: unknown, at: unknown): Promise<boolean | null> {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 1 || typeof at !== "number" || !alive(pid)) return false;
  const started = await startOf(pid);
  if (started === null) return null;                     // (couldn't be told)
  const t = new Date(started).getTime();
  return Number.isFinite(t) && t <= at + 2000;
}
/** two starts as ps writes them, the same (a day under 10 has two spaces before it, or one) */
const same = (a: string, b: string) => !!a && a.replace(/\s+/g, " ").trim() === String(b ?? "").replace(/\s+/g, " ").trim();
const STARTED = () => `${RUN()}/started.json`;
function startedRecord(): Record<string, { at: string; cwd: string }> {
  try { return JSON.parse(readFileSync(STARTED(), "utf8")); } catch { return {}; }
}
let startedWas = "";
function saveStarted(k: Record<string, { at: string; cwd: string }>) {
  const t = JSON.stringify(k);
  if (t === startedWas) return;
  startedWas = t;
  try { writeFileSync(STARTED(), t + "\n", { mode: 0o600 }); } catch {}
}
const relayOf = (sessionId: string) => [...relays.values()].find((r) => r.session?.id === sessionId) ?? null;

// ---------- the sessions ----------
function sessionOfRelay(r: Relay): Session | null {
  if (!r.session) return null;
  r.dialogs = r.dialogs.filter((d) => d.until > Date.now());
  const f = r.session.file && existsSync(r.session.file) ? r.session.file : null;
  const name = r.session.name ?? (f ? nameOf(f) : "Pi");
  const status = r.dialogs.length ? "waiting" : r.busy ? "busy" : "idle";
  return { key: keyOf(r.session.id), id: r.session.id, pid: r.pi, name, cwd: r.cwd, kind: r.ok ? "protocol" : "interactive", status, ...(status === "waiting" ? { waitingFor: r.dialogs[0].title } : {}) };
}
const fileOf = (s: Session): string | null => relayOf(idOf(s))?.session?.file ?? fileOfId(idOf(s))?.file ?? null;
const pic = (key: string) => (at: number, i: number) => `/api/picture?key=${encodeURIComponent(key)}&at=${at}&i=${i}`;

/** a dialog as the room's: choices, a typed row for words */
function dialogOf(d: any): Dialog {
  const choices: Choice[] = d.method === "select" ? (d.options ?? []).map((o: string, i: number) => ({ n: i + 1, label: String(o) }))
    : d.method === "confirm" ? [{ n: 1, label: "Yes" }, { n: 2, label: "No" }]
    : [{ n: 1, label: "Type your answer", typed: true }];
  const [title, ...rest] = String(d.title ?? "It asks you").split("\n").filter((x) => x.trim());
  return { title: title ?? "It asks you", lines: [...rest.map((x) => x.trim()), ...(d.message ? [String(d.message)] : [])], choices, multi: false };
}
function answerWith(s: Session, n: number, label: string, words?: string): Answered {
  const r = relayOf(idOf(s)), d = r?.dialogs[0];
  if (!r || !d) return { ok: false, error: "it isn't asking anything now" };
  const dl = dialogOf(d), c = dl.choices[n - 1];
  if (!c || c.label.trim().toLowerCase() !== label.trim().toLowerCase()) return { ok: false, error: "the question has changed", dialog: dl };
  if (c.typed && !words?.trim()) return { ok: false, error: "say something to answer with", dialog: dl };
  tell(r, { type: "extension_ui_response", id: d.id, ...(d.method === "confirm" ? { confirmed: n === 1 } : c.typed ? { value: words!.trim() } : { value: c.label }) });
  r.dialogs.shift();
  return { ok: true, next: r.dialogs[0] ? dialogOf(r.dialogs[0]) : null };
}
const imageType = (p: string) => /\.png$/i.test(p) ? "image/png" : /\.gif$/i.test(p) ? "image/gif" : /\.webp$/i.test(p) ? "image/webp" : "image/jpeg";

// ---------- its model (FUN-265): Pi's own RPC, get_available_models, set_model, set_thinking_level ----------
const THINKING = ["off", "minimal", "low", "medium", "high"];   // (xhigh and max: only some models have them; Pi says which when set)
const pickId = (m: { provider: string; id: string }) => `${m.provider}/${m.id}`;
function piModelNow(s: Session): ModelNow | null {
  const r = relayOf(idOf(s));
  if (!r?.model?.id) return null;
  return { id: pickId(r.model), name: r.model.name, ...(r.model.reasoning && r.thinking ? { effort: r.thinking } : {}) };
}
async function piModels(s: Session): Promise<ModelChoice[]> {
  const r = relayOf(idOf(s));
  if (!r) return [];
  const d = await call(r, { type: "get_available_models" });
  return (d.models ?? []).map((m: any) => ({ id: pickId({ provider: String(m.provider), id: String(m.id) }), name: String(m.name ?? m.id), ...(m.reasoning ? { efforts: THINKING } : {}) }));
}
async function piSetModel(s: Session, id: string, effort?: string): Promise<{ ok: boolean; out: string }> {
  const r = relayOf(idOf(s));
  if (!r) return { ok: false, out: "its Pi isn't reachable now" };
  const at = id.indexOf("/");
  if (at < 1) return { ok: false, out: `not a model of Pi's: ${id}` };
  try {
    if (!r.model || pickId(r.model) !== id) await call(r, { type: "set_model", provider: id.slice(0, at), modelId: id.slice(at + 1) });
    if (effort) await call(r, { type: "set_thinking_level", level: effort });
    await state(r);
    return { ok: true, out: `now ${r.model?.name ?? id}${effort ? `, thinking ${effort}` : ""}` };
  } catch (e) { return { ok: false, out: (e as Error).message }; }
}

/** the folders and files it worked in, oldest first (FUN-274): its folder, and the paths its tools named */
async function piWorkPaths(s: Session): Promise<string[]> {
  const file = fileOf(s);
  if (!file) return [];
  let r: ReturnType<typeof readFile>; try { r = readFile(file); } catch { return []; }
  const cwd = String(r.header?.cwd ?? s.cwd), out: string[] = [cwd];
  for (const { e } of r.entries.slice(-2000)) {
    const blocks: any[] = Array.isArray(e.message?.content) ? e.message.content : [];
    for (const b of blocks) if (b?.type === "toolCall") { out.push(cwd, ...toolPaths(b.arguments, cwd)); }
  }
  return out;
}

export const pi: AgentAdapter = {
  id: "pi",
  name: "Pi",
  worktree: /$^/,                                  // (Pi has no worktrees of its own)
  workPaths: piWorkPaths,                          // (FUN-274)
  models: { now: piModelNow, can: (s) => s.kind === "protocol" && !!relayOf(idOf(s)), list: piModels, set: piSetModel },   // (FUN-265)
  can(s: Session): Can {
    const live = s.kind === "protocol";
    return { read: true, say: live ? "typed" : false, answer: live ? "protocol" : false, terminal: false, rename: live, wake: live || s.status === "asleep", stop: live };
  },
  async list() {
    await stepRelays();
    const out: Session[] = [];
    for (const r of relays.values()) { const s = sessionOfRelay(r); if (s) out.push(s); }
    for (const t of terminals()) {
      if (!t.file || out.some((s) => s.id === t.file!.id)) continue;
      out.push({ key: keyOf(t.file.id), id: t.file.id, pid: t.pid, name: nameOf(t.file.file), cwd: t.cwd, kind: "interactive", status: midTurn(t.file.file) ? "busy" : "idle" });
    }
    return out;
  },
  ended(): Ended[] {
    const live = new Set([...relays.values()].map((r) => r.session?.id).filter(Boolean));
    const open = new Set(terminals().map((t) => t.file?.id).filter(Boolean));
    return sessionFiles().filter((f) => !live.has(f.id) && !open.has(f.id)).slice(0, 60)
      .map((f) => ({ key: keyOf(f.id), id: f.id, name: nameOf(f.file), cwd: f.cwd, startedAt: f.started, state: "stopped", kind: "protocol" as const }));
  },
  retired() {
    // (a session not running anywhere is asleep: it wakes by being carried on)
    return new Map(pi.ended().map((e) => [e.id, { at: fileOfId(e.id)?.mtime ?? e.startedAt, why: "stopped" }]));
  },

  async read(s, before, limit = 30): Promise<Page> {
    const f = fileOf(s);
    return f && existsSync(f) ? pageOf(f, before, limit, pic(s.key)) : { items: [], queue: [], older: null, next: 0 };
  },
  async tail(s, after): Promise<Tail> {
    const f = fileOf(s);
    return f && existsSync(f) ? tailOf(f, after, pic(s.key)) : { items: [], queue: [], next: 0, errors: [], more: false };
  },
  async end(s) { const f = fileOf(s); return f && existsSync(f) ? readFile(f).end : 0; },
  async pending(s): Promise<Pending | null> {
    const d = relayOf(idOf(s))?.dialogs[0];
    if (!d) return null;
    const dl = dialogOf(d);
    return { tool: "question", text: dl.title, questions: [{ question: dl.title, options: dl.choices.filter((c) => !c.typed).map((c) => ({ label: c.label })) }] };
  },
  async cwdNow(s) { return s.cwd; },
  activeAt(s) { const f = fileOf(s); try { return f ? statSync(f).mtimeMs : null; } catch { return null; } },
  async picture(s, at, i) { const f = fileOf(s); return f && existsSync(f) ? pictureAt(f, at, i) : null; },
  async hasTalk(s) { return !!fileOfId(idOf(s)) || !!relayOf(idOf(s)); },

  async ask(s): Promise<Ask | null> {
    const d = relayOf(idOf(s))?.dialogs[0];
    if (!d) return null;
    const dl = dialogOf(d);
    return { kind: d.method === "confirm" ? "permission" : d.method === "select" ? "question" : "input", text: dl.title,
      ...(d.method === "select" ? { options: dl.choices.map((c) => ({ label: c.label })) } : {}), questions: 1 };
  },
  async dialog(s) { const d = relayOf(idOf(s))?.dialogs[0]; return d ? dialogOf(d) : null; },
  async dismiss(s) {
    const r = relayOf(idOf(s)), d = r?.dialogs[0];
    if (r && d) { tell(r, { type: "extension_ui_response", id: d.id, cancelled: true }); r.dialogs.shift(); }
    return { ok: true };
  },
  async answer(s, n, label) { return answerWith(s, n, label); },
  async answerTyped(s, n, label, words) { return answerWith(s, n, label, words); },
  async answerMany(s, picks, words) { return picks.length === 1 ? answerWith(s, picks[0].n, picks[0].label, words) : { ok: false, error: "pick one" }; },
  async pane() { return null; },

  async say(s, text, pictures) {
    const r = relayOf(idOf(s));
    if (!r?.conn || !r.ok) throw new Error("Pi isn't running here");
    const images = pictures.map((p) => ({ type: "image", data: readFileSync(p).toString("base64"), mimeType: imageType(p) }));
    // (mid-turn, as typing into its terminal does: it's taken in before its next step)
    // (busy before it's sent: its turn can be over before the reply to the prompt comes, and a late mark would stick)
    const was = r.busy;
    r.busy = true;
    try { await call(r, { type: "prompt", message: text, ...(images.length ? { images } : {}), ...(was ? { streamingBehavior: "steer" } : {}) }); }
    catch (e) { r.busy = was; throw e; }
    return "typed";
  },
  async rename(s, name) {
    const r = relayOf(idOf(s));
    if (!r?.conn) return { ok: false, error: "Pi isn't running here" };
    return call(r, { type: "set_session_name", name }).then(() => { if (r.session) r.session.name = name; return { ok: true }; }, (e) => ({ ok: false, error: (e as Error).message }));
  },
  async start(o) {
    const bin = piBin();
    if (!bin) return { ok: false, out: "Pi isn't installed here" };
    // (the room's agent: its note besides its brief, and Wohn's gate, as Pi asks nothing itself: FUN-247)
    let args = ["--mode", "rpc", ...(o.room ? ["--append-system-prompt", o.room.note, "-e", room.GATE] : [])];
    if (o.resume) {
      const f = fileOfId(o.resume.replace(/^pi:/, ""));
      if (!f) return { ok: false, out: "its conversation isn't there any more" };
      const why = await openInTerminal(f);
      if (why) return { ok: false, out: why };
      if (relayOf(f.id)) return { ok: true, out: f.id };
      args = [...args, "--session", f.file];
    }
    mkdirSync(RUN(), { recursive: true, mode: 0o700 });
    const ignore = `${WOHN_HOME}/run/.gitignore`;
    if (!existsSync(ignore)) writeFileSync(ignore, "# what runs now (sockets): never kept\n*\n");
    const id = randomBytes(4).toString("hex");
    const c = spawn(process.execPath, [RELAY, RUN(), id, o.cwd, bin, ...args], {
      detached: true, stdio: "ignore", env: { ...withoutClaude(process.env), PATH: withWohn(`${dirname(bin)}:${process.env.PATH ?? ""}`), ...(o.room ? { WOHN_GATE_HOME: o.room.home } : {}) },
    });
    c.unref();
    for (let i = 0; i < 100 && !existsSync(`${RUN()}/${id}.json`); i++) await Bun.sleep(100);
    await stepRelays();
    const r = relays.get(id);
    if (!r?.conn) return { ok: false, out: "Pi didn't start" };
    for (let i = 0; i < 30 && !r.session; i++) { await Bun.sleep(200); await state(r); }
    if (!r.session) return { ok: false, out: "Pi started, but didn't say which session it is" };
    await call(r, { type: "set_session_name", name: o.name }).catch(() => {});
    r.session.name = o.name;
    if (o.prompt) { r.busy = true; await call(r, { type: "prompt", message: o.prompt }).catch(() => { r.busy = false; }); }
    return { ok: true, out: r.session.id };
  },
  async stop(id) {
    const r = relayOf(id);
    if (!r) return { ok: false, out: "it isn't running here" };
    tell(r, { type: "relay_stop" });
    for (let i = 0; i < 40 && alive(r.relay); i++) await Bun.sleep(150);
    return alive(r.relay) ? { ok: false, out: "it didn't stop" } : { ok: true, out: "" };
  },
  problems() { return problems.filter((p) => Date.now() - p.at < 3600_000).map((p) => p.text); },
  roomAgent: {
    briefFile: room.briefFile, prepare: room.prepare, allow: room.allow, ready: room.ready,
    // (only its own last, if it's still there: never another Pi conversation in its folder, which may be the person's own,
    // from a terminal there)
    carryOn: (_cwd, last) => (last?.startsWith("pi:") && fileOfId(last.slice(3)) ? last : undefined),
    briefNotes: (_wohn, home) => `You run on Pi. Pi asks nothing before it acts, so Wohn's gate goes with you: a push, deleting a folder,
throwing away git work, sudo, or changing a file outside ${home} is asked of the person in the room first (a slip), and
if they say no, that step is stopped: take it as their answer. Linear: only through an MCP server in Pi's own mcp.json,
which is the person's to add; if you have no Linear tools, hand that part to the builder session (see below).`,
  },
};
