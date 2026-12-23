// Codex as an agent adapter (FUN-244 step 5, docs/48 §13–14). Codex runs its sessions (threads) in an app-server.
// The shared daemon, which Codex starts itself by default, holds every thread on the machine, the terminal's too:
// Wohn keeps one client on its control socket and sees them all live. Wohn never starts the daemon, and never asks
// anyone to change their Codex settings. Without a daemon, a session started from the room runs on an app-server of
// Wohn's own (started then, not before). What a thread asks (approve a command, a file change; a question) comes to
// Wohn as a request and is answered by replying to it: nothing is read off a screen.
import { toolPaths } from "../../workproject.ts";
import { withWohn } from "../path.ts";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import type { AgentAdapter, Session, Can, Ended, Ask, Dialog, Answered, Status, Page, Tail, Pending, StartOptions, ModelNow, ModelChoice } from "../types.ts";
import { openDaemon, openOwn, type Rpc, type Msg } from "./rpc.ts";
import { pageOf, tailOf, type Entry } from "./said.ts";
import { askOf, dialogOf, replyFor, refusal, type Req } from "./asks.ts";
import { storedSessions, read as readStored, type Stored } from "./stored.ts";
import * as room from "./room-agent.ts";

const HOME = () => process.env.CODEX_HOME || `${homedir()}/.codex`;
const SOCK = () => `${HOME()}/app-server-control/app-server-control.sock`;
const codexBin = () => process.env.WOHN_CODEX || Bun.which("codex") || ["/opt/homebrew/bin/codex", "/usr/local/bin/codex"].find(existsSync) || null;
// (threads people talk to: from a terminal, an editor, or an app-server client such as Wohn; not sub-agents)
const SOURCES = ["cli", "vscode", "appServer"];

// model, effort: as Codex last said; next: chosen in the room, sent with its next turn (FUN-265)
interface Thread { id: string; name: string; cwd: string; status: any; createdAt: number; updatedAt: number; via: "daemon" | "own"; turn?: string;
  model?: string; effort?: string; next?: { model: string; effort?: string } }
const threads = new Map<string, Thread>();            // by thread id: the loaded ones, as of the last list
let stored: Thread[] = [];                             // recent stored threads not loaded: asleep, to wake
const held = new Map<string, Req[]>();                // what each thread asks, waiting for an answer, oldest first
const subscribed = new Set<string>();                  // threads Wohn resumed on the daemon, to be sent their requests
const mine = new Set<string>();                        // threads Wohn started (it stays subscribed to these)
const entries = new Map<string, { at: number; list: Entry[] }>();   // a thread's items, read lately

let daemon: Rpc | null = null, own: Rpc | null = null, lastTry = 0;
let terminal: Stored[] = [];                           // with no daemon: the terminal sessions, read from what Codex stores
const keyOf = (id: string) => `codex:${id}`;
const idOf = (s: Pick<Session, "key">) => s.key.slice("codex:".length);
const statusOf = (st: any): Status => st?.type === "active" ? (st.activeFlags?.some((f: string) => /^waitingOn/.test(f)) ? "waiting" : "busy")
  : st?.type === "notLoaded" ? "asleep" : "idle";
const nameOf = (t: any) => (t.name?.trim() || String(t.preview ?? "").trim().split("\n")[0].slice(0, 40) || "Codex");
const rpcOf = (id: string): Rpc | null => (threads.get(id)?.via === "own" ? own : daemon) ?? daemon ?? own;

const handlers = (via: Thread["via"]) => ({
  note(m: Msg) {
    const p = m.params ?? {}, id: string | undefined = p.threadId ?? p.thread?.id;
    if (id) entries.delete(id);
    if (m.method === "thread/status/changed" && id) {
      const t = threads.get(id);
      if (t) t.status = p.status;
      // waiting on the person: subscribe, so the request comes to Wohn too (§13: only subscribed clients get it)
      if (statusOf(p.status) === "waiting" && !subscribed.has(id)) void subscribe(id);
    } else if (m.method === "thread/started" && p.thread?.id) {
      const t = p.thread;
      threads.set(t.id, { id: t.id, name: nameOf(t), cwd: t.cwd, status: t.status, createdAt: t.createdAt, updatedAt: t.updatedAt, via, model: t.model, effort: t.reasoningEffort });
    } else if (m.method === "thread/settings/updated" && id) {   // (its model or effort changed, here or in its own terminal)
      const t = threads.get(id), st = p.threadSettings ?? {};
      if (t) { if (st.model) t.model = st.model; if (st.effort) t.effort = st.effort; if (t.next && t.next.model === t.model) delete t.next; }
    } else if (m.method === "thread/name/updated" && id) {
      const t = threads.get(id);
      if (t && typeof p.threadName === "string") t.name = p.threadName;
    } else if (m.method === "turn/started" && id) {
      const t = threads.get(id);
      if (t) t.turn = p.turn?.id;
    } else if (m.method === "turn/completed" && id) {
      const t = threads.get(id);
      if (t) t.turn = undefined;
    } else if (m.method === "serverRequest/resolved") {
      // answered (here, or in its terminal): let it go, and let go of a thread Wohn only joined to hear it
      for (const [tid, list] of held) {
        const left = list.filter((r) => r.id !== p.requestId);
        if (left.length !== list.length) {
          if (left.length) held.set(tid, left); else held.delete(tid);
          if (!left.length && !mine.has(tid) && subscribed.has(tid)) { subscribed.delete(tid); void daemon?.call("thread/unsubscribe", { threadId: tid }).catch(() => {}); }
        }
      }
    } else if (m.method === "thread/closed" && id) threads.delete(id);
  },
  request(m: Msg) {
    const tid = m.params?.threadId;
    if (!tid) { (via === "own" ? own : daemon)?.reply(m.id!, refusal(m as Req)); return; }
    held.set(tid, [...(held.get(tid) ?? []).filter((r) => r.id !== m.id), m as Req]);
  },
  closed() {
    if (via === "daemon") { daemon = null; for (const id of subscribed) subscribed.delete(id); }
    else own = null;
    for (const [id, t] of threads) if (t.via === via) { threads.delete(id); held.delete(id); }
  },
});

async function subscribe(id: string) {
  const r = rpcOf(id);
  if (!r || r !== daemon) return;
  subscribed.add(id);
  await r.call("thread/resume", { threadId: id, excludeTurns: true }).catch(() => subscribed.delete(id));
}

/** onto the daemon, when it's running (each list, at most every 5 s while it isn't) */
async function connect() {
  if (daemon?.open || Date.now() - lastTry < 5000 || !existsSync(SOCK())) return;
  lastTry = Date.now();
  daemon = await openDaemon(SOCK(), handlers("daemon")).catch(() => null);
}
// (Wohn's own app-server ends once no thread on it is loaded, after a minute: nothing of Wohn's lingers)
let ownIdle = 0;
const OWN_IDLE_MS = Number(process.env.WOHN_CODEX_IDLE_MS) || 60_000;
function stepOwn() {
  if (!own?.open) { ownIdle = 0; return; }
  // (needed: a thread on it that Wohn started and hasn't stopped, or follows; a stopped one can stay loaded there)
  if ([...threads.values()].some((t) => t.via === "own" && (mine.has(t.id) || subscribed.has(t.id)))) { ownIdle = 0; return; }
  if (!ownIdle) { ownIdle = Date.now(); return; }
  if (Date.now() - ownIdle < OWN_IDLE_MS) return;
  own.close(); own = null; ownIdle = 0;
}
/** the app-server of Wohn's own, started the first time a session needs it */
async function ownServer(): Promise<Rpc> {
  ownIdle = 0;
  if (own?.open) return own;
  const bin = codexBin();
  if (!bin) throw new Error("Codex isn't installed here");
  own = await openOwn(bin, handlers("own"));
  return own;
}

async function loadedOn(r: Rpc, via: Thread["via"], recent: Map<string, any>) {
  const ids: string[] = (await r.call("thread/loaded/list", {})).data ?? [];
  for (const id of ids) {
    let t = recent.get(id);
    if (!t) {
      t = (await r.call("thread/read", { threadId: id }).catch(() => null))?.thread;
      if (!t || !SOURCES.includes(typeof t.source === "string" ? t.source : t.source?.type ?? "")) continue;   // (a helper thread)
    }
    const was = threads.get(id);
    threads.set(id, { id, name: nameOf(t), cwd: t.cwd, status: was?.status ?? t.status, createdAt: t.createdAt, updatedAt: t.updatedAt, via, turn: was?.turn,
      model: t.model ?? was?.model, effort: t.reasoningEffort ?? was?.effort, ...(was?.next ? { next: was.next } : {}) });
  }
  return new Set(ids);
}

/** a thread's items, all of them, oldest first (read again once something in it changed, or after a second) */
async function itemsOf(id: string): Promise<Entry[]> {
  const c = entries.get(id);
  if (c && Date.now() - c.at < 1000) return c.list;
  const st = !threads.has(id) && terminal.find((t) => t.id === id);
  if (st) return readStored(st.path).entries;
  const r = rpcOf(id) ?? (await connect(), daemon);
  if (!r) throw new Error("Codex isn't running");
  const list: Entry[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 100; i++) {
    const page: any = await r.call("thread/items/list", { threadId: id, limit: 500, ...(cursor ? { cursor } : {}) });
    list.push(...(page.data ?? []));
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  // (only what's complete: an item still being written is read once it's done, at the same position)
  // (a reply still streaming in the turn that's on now counts as not done; an item left open by a turn that ended,
  // interrupted say, doesn't hold back what came after it)
  const on = statusOf(threads.get(id)?.status) !== "idle" ? list.at(-1)?.turnId : undefined;
  const n = list.findIndex((e) => (e.item?.status === "inProgress" && e.completedAtMs == null) || (on && e.turnId === on && e.completedAtMs == null));
  const done = n < 0 ? list : list.slice(0, n);
  entries.set(id, { at: Date.now(), list: done });
  return done;
}
const pic = (key: string) => (at: number, i: number) => `/api/picture?key=${encodeURIComponent(key)}&at=${at}&i=${i}`;

function sessionOf(t: Thread): Session {
  const status = statusOf(t.status), ask = held.get(t.id)?.[0];
  return { key: keyOf(t.id), id: t.id, pid: 0, name: t.name, cwd: t.cwd, kind: "protocol", status, ...(status === "waiting" && ask ? { waitingFor: askOf(ask).text } : {}) };
}
/** answered: once Codex says the question is resolved (its next one, if any, is there by then), not after a fixed wait
 *  a busy Mac can outrun (FUN-299); not resolved in 5 s, said so */
const answered = async (s: Session, a: Answered & { rid?: Req["id"] }): Promise<Answered> => {
  if (!a.ok) return a;
  const id = idOf(s), open = () => (held.get(id) ?? []).some((r) => r.id === a.rid);
  for (const t0 = Date.now(); open(); await Bun.sleep(50))
    if (Date.now() - t0 > 5000) return { ok: false, error: "the answer was sent, but Codex hasn't taken it yet: look before answering again" };
  const next = held.get(id)?.[0];
  return { ok: true, next: next ? dialogOf(next) : null };
};
function replyTo(s: Session, n: number, label: string, words?: string): Answered & { rid?: Req["id"] } {
  const r = held.get(idOf(s))?.[0], rpc = rpcOf(idOf(s));
  if (!r || !rpc) return { ok: false, error: "it isn't asking anything now" };
  const x = replyFor(r, n, label, words);
  if (!x) return { ok: false, error: "it can't be answered from the room" };
  if ("error" in x) return { ok: false, error: x.error, dialog: dialogOf(r) };
  rpc.reply(r.id, x.result);
  return { ok: true, rid: r.id };
}

// ---------- its model (FUN-265): model/list, and a thread's model set with its next turn (Codex has no other way) ----------
let modelsSeen: { at: number; list: ModelChoice[]; names: Map<string, string> } | null = null;
async function codexModels(): Promise<ModelChoice[]> {
  if (modelsSeen && Date.now() - modelsSeen.at < 600_000) return modelsSeen.list;
  await connect();
  const r = daemon ?? (await ownServer());
  const d: any = await r.call("model/list", {});
  const list: ModelChoice[] = (d.data ?? []).filter((m: any) => !m.hidden).map((m: any) => {
    const ef: string[] = (m.supportedReasoningEfforts ?? []).map((e: any) => String(e.reasoningEffort ?? e)).filter(Boolean);
    const first = m.defaultReasoningEffort ? [String(m.defaultReasoningEffort)] : [];
    return { id: String(m.model ?? m.id), name: String(m.displayName ?? m.model ?? m.id), ...(ef.length ? { efforts: [...new Set([...first, ...ef])] } : {}) };
  });
  modelsSeen = { at: Date.now(), list, names: new Map(list.map((m) => [m.id, m.name])) };
  return list;
}
const nameOfModel = (id: string) => modelsSeen?.names.get(id) ?? id;
function codexModelNow(s: Session): ModelNow | null {
  const t = threads.get(idOf(s));
  if (!t?.model) return null;
  return { id: t.model, name: nameOfModel(t.model), ...(t.effort ? { effort: t.effort } : {}),
    ...(t.next ? { next: { id: t.next.model, name: nameOfModel(t.next.model), ...(t.next.effort ? { effort: t.next.effort } : {}) } } : {}) };
}
async function codexSetModel(s: Session, id: string, effort?: string): Promise<{ ok: boolean; out: string; next?: boolean }> {
  const t = threads.get(idOf(s));
  if (!t) return { ok: false, out: "Codex isn't running it now" };
  const list = await codexModels().catch(() => [] as ModelChoice[]);
  if (list.length && !list.some((m) => m.id === id)) return { ok: false, out: `not one of Codex's models: ${id}` };
  if (id === t.model && (!effort || effort === t.effort)) { delete t.next; return { ok: true, out: "as it is" }; }
  t.next = { model: id, ...(effort ? { effort } : {}) };
  return { ok: true, out: `${nameOfModel(id)} from its next turn`, next: true };
}

/** the folders and files it worked in, oldest first (FUN-274): each command's folder and where it went, each file it changed */
async function codexWorkPaths(s: Session): Promise<string[]> {
  const list = await itemsOf(idOf(s)).catch(() => [] as Entry[]);
  const out: string[] = [];
  for (const { item: it } of list.slice(-2000)) {
    const cwd = typeof it?.cwd === "string" ? it.cwd : s.cwd;
    if (it?.type === "commandExecution") out.push(cwd, ...toolPaths({ command: it.command }, cwd));
    else if (it?.type === "fileChange") for (const c of it.changes ?? []) { if (typeof c?.path === "string") out.push(...toolPaths({ path: c.path }, cwd)); }
  }
  return out;
}

export const codex: AgentAdapter = {
  workPaths: codexWorkPaths,                       // (FUN-274)
  models: { now: codexModelNow, can: (s) => threads.has(idOf(s)), list: () => codexModels(), set: codexSetModel },   // (FUN-265)
  id: "codex",
  name: "Codex",
  worktree: /\/\.codex\/worktrees\/[^/]+\/?$/,
  can(s: Session): Can {
    const live = s.kind === "protocol";
    return { read: true, say: live ? "typed" : false, answer: live ? "protocol" : false, terminal: false, rename: live, wake: live || s.status === "asleep", stop: live };
  },
  async list() {
    await connect();
    const out: Session[] = [];
    for (const [r, via] of [[daemon, "daemon"], [own, "own"]] as const) {
      if (!r?.open) continue;
      try {
        const page: any = await r.call("thread/list", { limit: 40, sourceKinds: SOURCES });
        const recent = new Map<string, any>((page.data ?? []).map((t: any) => [t.id, t]));
        const loaded = await loadedOn(r, via, recent);
        for (const [id, t] of threads) if (t.via === via && !loaded.has(id)) { threads.delete(id); held.delete(id); }
        if (via === "daemon") stored = [...recent.values()].filter((t) => !loaded.has(t.id))
          .map((t) => ({ id: t.id, name: nameOf(t), cwd: t.cwd, status: { type: "notLoaded" }, createdAt: t.createdAt, updatedAt: t.updatedAt, via }));
      } catch { /* (a listing that failed: the last one stands) */ }
    }
    stepOwn();
    for (const t of threads.values()) out.push(sessionOf(t));
    // (no daemon: a terminal's session is shown read only, from what Codex stores)
    terminal = daemon?.open ? [] : storedSessions(HOME()).filter((t) => !threads.has(t.id));
    for (const t of terminal) out.push({ key: keyOf(t.id), id: t.id, pid: t.pid, name: t.name, cwd: t.cwd, kind: "interactive", status: t.busy ? "busy" : "idle" });
    return out;
  },
  ended(): Ended[] {
    return stored.map((t) => ({ key: keyOf(t.id), id: t.id, name: t.name, cwd: t.cwd, startedAt: t.createdAt * 1000, state: "stopped", kind: "protocol" as const }));
  },
  retired() {
    // (a stored thread not loaded is asleep: it wakes by being resumed)
    return new Map(stored.map((t) => [t.id, { at: t.updatedAt * 1000, why: "stopped" }]));
  },

  async read(s, before, limit = 30): Promise<Page> { return pageOf(await itemsOf(idOf(s)), before, limit, pic(s.key)); },
  async tail(s, after): Promise<Tail> { return tailOf(await itemsOf(idOf(s)), after, pic(s.key)); },
  async end(s) { return (await itemsOf(idOf(s))).length; },
  async pending(s): Promise<Pending | null> {
    const r = held.get(idOf(s))?.[0];
    if (!r) return null;
    const a = askOf(r);
    return { tool: a.tool ?? "question", text: a.text, ...(a.detail ? { detail: a.detail } : {}),
      ...(a.kind === "question" ? { questions: [{ question: a.text, options: a.options ?? [] }] } : {}) };
  },
  async cwdNow(s) { return threads.get(idOf(s))?.cwd ?? s.cwd; },
  activeAt(s) {
    const t = threads.get(idOf(s)) ?? stored.find((x) => x.id === idOf(s));
    return t ? t.updatedAt * 1000 : terminal.find((x) => x.id === idOf(s))?.at ?? null;
  },
  async picture(s, at, i) {
    const e = (await itemsOf(idOf(s)))[at];
    const part = e?.item?.type === "userMessage" ? e.item.content?.[i] : null;
    if (part?.type === "localImage" && typeof part.path === "string" && existsSync(part.path)) {
      const type = /\.png$/i.test(part.path) ? "image/png" : /\.gif$/i.test(part.path) ? "image/gif" : /\.webp$/i.test(part.path) ? "image/webp" : "image/jpeg";
      return { bytes: readFileSync(part.path), type };
    }
    const m = part?.type === "image" && typeof part.url === "string" ? /^data:([^;]+);base64,(.*)$/s.exec(part.url) : null;
    return m ? { bytes: Buffer.from(m[2], "base64"), type: m[1] } : null;
  },
  async hasTalk() { return true; },

  async ask(s): Promise<Ask | null> { const r = held.get(idOf(s))?.[0]; return r ? askOf(r) : null; },
  async dialog(s): Promise<Dialog | null> { const r = held.get(idOf(s))?.[0]; return r ? dialogOf(r) : null; },
  async dismiss(s) {
    const r = held.get(idOf(s))?.[0], rpc = rpcOf(idOf(s));
    if (!r || !rpc) return { ok: true };
    rpc.reply(r.id, refusal(r));
    return { ok: true };
  },
  async answer(s, n, label) { return answered(s, replyTo(s, n, label)); },
  async answerTyped(s, n, label, words) { return answered(s, replyTo(s, n, label, words)); },
  async answerMany(s, picks, words) {
    if (picks.length !== 1) return { ok: false, error: "pick one" };
    return answered(s, replyTo(s, picks[0].n, picks[0].label, words));
  },
  async pane() { return null; },

  async say(s, text, pictures) {
    const id = idOf(s), r = rpcOf(id);
    if (!r) throw new Error("Codex isn't running");
    if (r === daemon && !subscribed.has(id)) await subscribe(id);
    const input = [{ type: "text", text, text_elements: [] }, ...pictures.map((path) => ({ type: "localImage", path }))];
    const t = threads.get(id);
    // (mid-turn, the words join the turn it's in, as typing into its terminal does)
    if (t?.turn && statusOf(t.status) === "busy") {
      const ok = await r.call("turn/steer", { threadId: id, input, expectedTurnId: t.turn }).then(() => true, () => false);
      if (ok) return "typed";
    }
    // (a model chosen in the room since its last turn goes with this one: Codex keeps it for the turns after, FUN-265)
    const nx = t?.next;
    await r.call("turn/start", { threadId: id, input, ...(nx ? { model: nx.model, ...(nx.effort ? { effort: nx.effort } : {}) } : {}) });
    if (t && nx) { t.model = nx.model; if (nx.effort) t.effort = nx.effort; delete t.next; }
    entries.delete(id);
    return "typed";
  },

  async rename(s, name) {
    const r = rpcOf(idOf(s));
    if (!r) return { ok: false, error: "Codex isn't running" };
    return r.call("thread/name/set", { threadId: idOf(s), name }).then(() => {
      const t = threads.get(idOf(s)); if (t) t.name = name;
      return { ok: true };
    }, (e) => ({ ok: false, error: (e as Error).message }));
  },
  async start(o) {
    try {
      await connect();
      const r = daemon ?? (await ownServer());
      let id: string;
      if (o.resume) {
        id = o.resume.replace(/^codex:/, "");
        await r.call("thread/resume", { threadId: id, excludeTurns: true, ...params(o) });
        subscribed.add(id);
      } else {
        const t = (await r.call("thread/start", { cwd: o.cwd, ...params(o) })).thread;
        id = t.id;
        threads.set(id, { id, name: o.name, cwd: t.cwd ?? o.cwd, status: t.status, createdAt: t.createdAt, updatedAt: t.updatedAt, via: r === daemon ? "daemon" : "own", model: t.model, effort: t.reasoningEffort });
        if (r === daemon) subscribed.add(id);
      }
      mine.add(id);
      await r.call("thread/name/set", { threadId: id, name: o.name }).catch(() => {});
      if (o.prompt) await r.call("turn/start", { threadId: id, input: [{ type: "text", text: o.prompt, text_elements: [] }] });
      return { ok: true, out: id };
    } catch (e) { return { ok: false, out: (e as Error).message }; }
  },
  async stop(id) {
    const r = rpcOf(id), t = threads.get(id);
    if (!r) return { ok: false, out: "Codex isn't running" };
    try {
      if (t?.turn) await r.call("turn/interrupt", { threadId: id, turnId: t.turn }).catch(() => {});
      await r.call("thread/unsubscribe", { threadId: id });
      subscribed.delete(id); mine.delete(id);
      return { ok: true, out: "" };
    } catch (e) { return { ok: false, out: (e as Error).message }; }
  },
  roomAgent: {
    briefFile: room.briefFile, prepare: room.prepare, allow: room.allow, ready: room.ready,
    // (only its own last: never another thread in its folder, which may be the person's own, from a terminal there)
    carryOn: (_cwd, last) => (last?.startsWith("codex:") ? last : undefined),
    briefNotes: (_wohn, home) => `You run on Codex. Your sandbox lets \`wohn\` reach the room and write in ${home}; for anything else
(another folder, the network beyond this machine) you ask, and your question comes to the person in the room as a slip.
Linear: only through an MCP server in Codex's own config, which is the person's to add (\`codex mcp add\` and its login); if
you have no Linear tools, hand that part to the builder session (see below).`,
  },
};

/** what a thread Wohn starts or carries on is given: `wohn` on its commands' PATH, and the room's agent's part */
function params(o: StartOptions) {
  const p: any = o.room ? room.startParams(o.room) : {};
  return { ...p, config: { ...(p.config ?? {}), "shell_environment_policy.set.PATH": withWohn() } };
}

/** for tests: let go of every connection */
export function closeCodex() { daemon?.close(); own?.close(); daemon = own = null; terminal = []; threads.clear(); held.clear(); subscribed.clear(); mine.clear(); entries.clear(); stored = []; lastTry = 0; }
