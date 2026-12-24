// The sessions, as the room uses them, whatever tool runs them (FUN-244, docs/48-agents.md). Each call goes to the
// session's own agent (server/agents/: Claude Code, Codex); what's the room's own stays here: the pictures it saves,
// and saying something (where a reply starts, then the agent puts the line in). Nothing here knows a tool's files or
// commands: those are in server/agents/<tool>/.
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { rm, rename } from "node:fs/promises";
import { WOHN_HOME } from "./world.ts";
import { addKind } from "./uploads.ts";
import { agentOf, defaultAgent, agents } from "./agents/index.ts";
import type { Session, AgentAdapter, Can, StartOptions } from "./agents/types.ts";
export type { Kind, Status, Session, Ended, Can, Ask, Dialog, Choice, Answered, Said, QueueOp, Pending } from "./agents/types.ts";
export { listSessions, endedSessions, retiredSessions, defaultAgent, agentOf, agents, agentProblems } from "./agents/index.ts";
export { NoTranscript } from "./agents/claude/conversation.ts";
export { ASK_NOTE } from "./agents/claude/life.ts";

/** which agent runs it, and what Wohn can do with it (the page reads these, not `kind`: docs/48 §4) */
export const agentFor = (s: Session) => { const a = agentOf(s); return { agent: a.id, agentName: a.name, can: a.can(s) }; };

/** how Wohn can answer what a waiting session asks: by the tool's protocol, attached (a background Claude Code
 *  session), or through the terminal pane it runs in when one is found (Rex, Herdr); null: only in its terminal */
export async function reachFor(can: Can, paneFound: () => Promise<boolean>): Promise<"protocol" | "attach" | "pane" | null> {
  if (can.answer === "protocol") return "protocol";
  if (can.terminal) return "attach";
  return can.answer === "screen" && (await paneFound()) ? "pane" : null;
}

// ---------- what was said ----------
export const readPage = (s: Session, before: number | null, limit?: number) => agentOf(s).read(s, before, limit);
export const readTail = (s: Session, after: number) => agentOf(s).tail(s, after);
export const transcriptEnd = (s: Session) => agentOf(s).end(s);
export const pending = (s: Session) => agentOf(s).pending(s);
export const lastCwd = (s: Session) => agentOf(s).cwdNow(s);
export const activeAt = (s: Session) => agentOf(s).activeAt(s);
export const hasTalk = (s: Session) => agentOf(s).hasTalk(s);
/** what a session reads while it has no conversation of its own: the room says which it carries on (every agent asks) */
export const carriedFrom = (f: (s: Session) => Promise<Session | null>) => { for (const a of agents) a.carriedFrom?.(f); };

// ---------- what a waiting session asks, and answering it ----------
export const askOf = (s: Session) => agentOf(s).ask(s);
export const dialog = (s: Session) => agentOf(s).dialog(s);
export const dismiss = (s: Session) => agentOf(s).dismiss(s);
export const answer = (s: Session, n: number, label: string) => agentOf(s).answer(s, n, label);
export const answerTyped = (s: Session, n: number, label: string, words: string) => agentOf(s).answerTyped(s, n, label, words);
export const answerMany = (s: Session, picks: { n: number; label: string }[], words?: string) => agentOf(s).answerMany(s, picks, words);
export const paneOfSession = (s: Session) => agentOf(s).pane(s);

// ---------- pictures ----------
const IMG_DIR = `${WOHN_HOME}/pictures`;                // (the room's folder: FUN-208)
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
export interface Picture { type: string; data: string }   // data: base64
/** pictures sent from the page, saved in the room's folder: their paths */
export async function savePictures(pics: Picture[] = []): Promise<string[]> {
  const paths: string[] = [];
  for (const p of (Array.isArray(pics) ? pics : []).slice(0, 6)) {
    const ext = EXT[p?.type];
    if (!ext || typeof p.data !== "string") continue;
    const bytes = Buffer.from(p.data, "base64");
    if (bytes.length > 20 * 1024 * 1024) continue;
    const path = `${IMG_DIR}/${Date.now()}-${paths.length}.${ext}`;
    await Bun.write(path, bytes);
    paths.push(path);
  }
  return paths;
}
// a video dropped in a message (FUN-257), saved as it's dropped, before the message is sent: the room's pictures/,
// named by the time and its own name (letters, digits, . _ - only), so the line it's sent as can name it
const VIDEO_EXT: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
export const MAX_VIDEO = 200 * 1024 * 1024;
const videoName = (name: string, ext: string) =>
  `${Date.now()}-${(name.replace(/\.[^.]*$/, "").replace(/[^\w.-]+/g, "-").replace(/^[-.]+|-+$/g, "") || "video").slice(0, 60)}.${ext}`;
// (sent in pieces, FUN-315: a video, up to 4 GB, ends up in pictures/ under the name the old way gave it; the transfer
// itself is server/uploads.ts, which knows nothing of videos)
export const MAX_VIDEO_UPLOAD = Number(process.env.WOHN_MAX_UPLOAD) || 4 * 1000 ** 3;
addKind("video", {
  accept: ({ name, type }) => {
    const ext = VIDEO_EXT[type];
    return ext ? { dir: IMG_DIR, file: videoName(name, ext), max: MAX_VIDEO_UPLOAD, what: "videos" } : { error: "only mp4, mov or webm videos", status: 415 };
  },
});
// (written under a name of its own until it's whole, then renamed: a page that goes away half way, or a phone that
// locks, leaves no half video that looks whole; what such a one leaves is cleared once it's an hour old: FUN-293)
const PART = ".part";
export function clearParts(dir = IMG_DIR, olderThan = 3600_000) {
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const n of names) {
    if (!n.endsWith(PART)) continue;
    try { if (Date.now() - statSync(`${dir}/${n}`).mtimeMs > olderThan) rm(`${dir}/${n}`, { force: true }).catch(() => {}); } catch {}
  }
}
export async function saveVideo(body: ReadableStream<Uint8Array> | null, type: string, name: string, length?: number): Promise<{ path: string; file: string } | { error: string }> {
  const ext = VIDEO_EXT[type.split(";")[0].trim()];
  if (!ext) return { error: "only mp4, mov or webm videos" };
  if (!body) return { error: "no video in it" };
  const file = videoName(name, ext), path = `${IMG_DIR}/${file}`;
  mkdirSync(IMG_DIR, { recursive: true });
  clearParts();
  const part = path + PART, w = Bun.file(part).writer();
  let n = 0;
  const drop = async (error: string) => { try { await w.end(); } catch {} await rm(part, { force: true }); return { error }; };
  try {
    for await (const chunk of body) {
      n += chunk.length;
      if (n > MAX_VIDEO) return drop("too big: videos up to 200 MB");
      w.write(chunk);
    }
  } catch { return drop("it stopped half way"); }
  // (cut off half way, the stream can also just end: what it said it would send is the measure)
  if (length !== undefined && Number.isFinite(length) && n !== length) return drop("it stopped half way");
  if (!n) return drop("no video in it");
  await w.end();
  await rename(part, path);
  return { path, file };
}
/** a picture: one Wohn saved (`file`), or the i-th of the prompt at `at` in a session's conversation */
export async function picture(s: Session | null, q: { at?: number; i?: number; file?: string }): Promise<{ bytes: Buffer | Blob; type: string } | null> {
  if (q.file !== undefined) {
    if (!/^[\w-]+\.(png|jpe?g|gif|webp)$/.test(q.file) && !/^\d+-[\w.-]+\.(mp4|mov|webm)$/.test(q.file)) return null;   // (a video too: FUN-257)
    const f = Bun.file(`${IMG_DIR}/${q.file}`);
    return (await f.exists()) ? { bytes: f, type: f.type } : null;
  }
  return s && q.at !== undefined ? agentOf(s).picture(s, q.at, q.i ?? 0) : null;
}

// ---------- talking ----------
/** Say something to a session in the best way it allows (its agent says which). Returns where its conversation ended
 *  before, to read replies from. */
export async function say(s: Session, text: string, pics: Picture[] = []): Promise<{ from: number; how: "typed" | "message" }> {
  const from = await transcriptEnd(s);
  const paths = await savePictures(pics);
  return { from, how: await agentOf(s).say(s, text, paths) };
}
/** the same, its pictures already saved (what was held for a sleeper: FUN-299) */
export async function sayFiles(s: Session, text: string, paths: string[]): Promise<{ from: number; how: "typed" | "message" }> {
  const from = await transcriptEnd(s);
  return { from, how: await agentOf(s).say(s, text, paths) };
}

// ---------- a session's life: started, carried on, stopped ----------
/** start a background session (carrying on conversation `resume`, if given): by the agent whose conversation it carries
 *  on, else the one asked for, else the default (Claude Code) */
export const startBackground = (name: string, cwd: string, prompt?: string, resume?: string, agent?: string, room?: StartOptions["room"], model?: string) =>
  (resume ? agentOf({ key: resume }) : agents.find((a) => a.id === agent) ?? defaultAgent).start({ name, cwd, prompt, resume, ...(room ? { room } : {}), ...(model ? { model } : {}) });
/** stop a background session by its id (its conversation is kept, to carry on); by its agent, given its key */
export const stopBackground = (id: string, key?: string) => (key ? agentOf({ key }) : defaultAgent).stop(id);

// ---------- a folder the agent must be told it may work in (Claude Code's trust question, asked in the room) ----------
const trust = () => defaultAgent.trust!;
export const untrusted = (out: string) => trust().untrusted(out);
export const askTrust: NonNullable<AgentAdapter["trust"]>["ask"] = (...a) => trust().ask(...a);
export const answerTrust: NonNullable<AgentAdapter["trust"]>["answer"] = (...a) => trust().answer(...a);
export const trustState = (id: string) => trust().state(id);
export const trustsNow = () => trust().now();
export const watched = (id: string) => trust().watched(id);

// ---------- each session's status line, by its agent (FUN-219) ----------
export const stepStatusLines = async (list: Session[], onChange: () => void) => { for (const a of agents) await a.statusLines?.step(list.filter((s) => agentOf(s) === a), onChange); };
export const statusLineOf = (key: string) => agentOf({ key }).statusLines?.of(key) ?? null;
