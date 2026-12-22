// Topics (FUN-228): the threads of work the person and the room carry, a file each in ~/.wohn/topics/<id>.md, kept in
// the room's git. The person wants Wohn standalone: nothing here reads another session's files or a hub app's; the room keeps its own.
//
// A topic says what it is about (its title and project), who it waits on (you, the person; the session working it; or
// Wohn, the main session), what comes next, and whether it's open or done. Its body is a dated log, a line per thing
// that happened, newest last. This step is the structure only: `wohn topic …` and the main session's brief use it, and
// `wohn look` carries the open ones; the room shows nothing of it yet.
//
//   ---
//   title: Social post
//   project: Docs Site
//   session: writer
//   waiting: you
//   next: pick one of the three drafts
//   state: open
//   opened: 2026-12-15T11:40
//   updated: 2026-12-15T12:05
//   ---
//
//   - 2026-12-15 11:40 · opened
//   - 2026-12-15 12:05 · three drafts in docs/social.md
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { WOHN_HOME } from "./world.ts";
import { readWith, writeSafe } from "./store.ts";
import { commit } from "./home.ts";
import { shelfNow } from "./shelf.ts";

export const TOPICS_DIR = "topics";
const dir = () => `${WOHN_HOME}/${TOPICS_DIR}`;
export type Waiting = "you" | "session" | "wohn";
export const WAITING: Waiting[] = ["you", "session", "wohn"];
export interface Topic {
  id: string; title: string; project: string; session?: string; waiting: Waiting; next: string;
  state: "open" | "done"; opened: string; updated: string;
}
const FIELDS = ["title", "project", "session", "waiting", "next", "state", "opened", "updated"] as const;

// a minute, in local time, as the log writes it (2026-12-15 11:40) and the frontmatter keeps it (2026-12-15T11:40)
const two = (n: number) => String(n).padStart(2, "0");
function stamp(d = new Date()) { return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; }
const oneLine = (s: string, max = 300) => s.replace(/\s+/g, " ").trim().slice(0, max);

function slug(s: string) {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "topic";
}
const fileOf = (id: string) => `${dir()}/${id}.md`;
const validId = (id: string) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);

function parse(id: string, text: string): { t: Topic; body: string } | null {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const f: Record<string, string> = {};
  for (const line of m[1].split("\n")) { const k = /^(\w+):\s?(.*)$/.exec(line); if (k) f[k[1]] = k[2].trim(); }
  const waiting = (WAITING as string[]).includes(f.waiting) ? (f.waiting as Waiting) : "wohn";
  const t: Topic = {
    id, title: f.title || id, project: f.project || "", waiting, next: f.next || "",
    state: f.state === "done" ? "done" : "open", opened: f.opened || "", updated: f.updated || f.opened || "",
    ...(f.session ? { session: f.session } : {}),
  };
  return { t, body: m[2] };
}
function render(t: Topic, body: string) {
  const head = FIELDS.filter((k) => k !== "session" || t.session).map((k) => `${k}: ${oneLine(String((t as any)[k] ?? ""))}`).join("\n");
  return `---\n${head}\n---\n\n${body.trim()}\n`;
}
function read(id: string): { t: Topic; body: string } | null {
  if (!validId(id) || !existsSync(fileOf(id))) return null;
  // (one that can't be read is moved aside and told, FUN-278, store.ts: its id is free again, its words kept beside it)
  const r = readWith(fileOf(id), (text) => parse(id, text));
  return r.ok ? r.value : null;
}
/** write it, and keep it in the room's git: a commit of its own before the next change, so each keeps its own words */
async function write(t: Topic, body: string, what: string) {
  writeSafe(fileOf(t.id), render(t, body));
  // (a plain message, as the room's other changes have: "Topic: Docs Site · Social post opened")
  await commit(`Topic: ${t.project ? `${t.project} · ` : ""}${t.title} ${what}`, [`${TOPICS_DIR}/${t.id}.md`]);
}
const logLine = (text: string) => `- ${stamp().replace("T", " ")} · ${oneLine(text, 500)}`;

/** the projects the room knows by name: set by main.ts (its sessions' projects, FUN-225) */
let known: () => string[] = () => [];
export function knownProjects(f: () => string[]) { known = f; }
/** a project as the room names it, when one it knows matches: on the shelf, a session's, a topic's already
 *  (docs-site, "docs" → Docs Site); else as given */
function projectName(p: string) {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const q = flat(p);
  const names = [...shelfNow().flatMap((x) => [x.name, x.id]), ...known(), ...topicsNow({ all: true }).map((t) => t.project)].filter(Boolean);
  const name = (n: string) => shelfNow().find((x) => x.id === n)?.name ?? n;   // (a shelf id: its name)
  const hit = names.find((n) => flat(n) === q) ?? (q.length >= 3 ? names.find((n) => flat(n).startsWith(q)) : undefined);
  return hit ? name(hit) : oneLine(p, 60);
}

/** all the topics, newest change first; the open ones only unless `all`; of one project if given */
export function topicsNow(o: { project?: string; all?: boolean } = {}): Topic[] {
  if (!existsSync(dir())) return [];
  const want = o.project ? projectName(o.project).toLowerCase() : null;
  return readdirSync(dir()).filter((f) => f.endsWith(".md")).map((f) => read(f.slice(0, -3))?.t).filter((t): t is Topic => !!t)
    .filter((t) => (o.all || t.state === "open") && (!want || t.project.toLowerCase() === want))
    .sort((a, b) => b.updated.localeCompare(a.updated));
}
export function topicShow(id: string): { topic: Topic; log: string } | null {
  const r = read(id);
  return r ? { topic: r.t, log: r.body.trim() } : null;
}
export async function topicNew(project: string, title: string, session?: string): Promise<Topic | { error: string }> {
  if (!project?.trim() || !title?.trim()) return { error: "wohn topic new <project> <title> [--session <name>]" };
  const proj = projectName(project), ttl = oneLine(title, 120);
  let id = slug(ttl), n = 2;
  while (existsSync(fileOf(id))) id = `${slug(ttl).slice(0, 44)}-${n++}`;
  const now = stamp();
  const t: Topic = { id, title: ttl, project: proj, waiting: "wohn", next: "", state: "open", opened: now, updated: now, ...(session?.trim() ? { session: oneLine(session, 60) } : {}) };
  await write(t, logLine("opened" + (t.session ? `, with ${t.session}` : "")), "opened");
  return t;
}
export type TopicOp = { op: "next"; text: string } | { op: "log"; text: string } | { op: "wait"; who: string } | { op: "session"; name: string } | { op: "done"; by?: string } | { op: "open"; by?: string };
/** change a topic: what comes next, a line in its log, who it waits on, its session, done (or open again) */
export async function topicChange(id: string, c: TopicOp): Promise<Topic | { error: string }> {
  const r = read(id);
  if (!r) return { error: `no topic ${id}: wohn topic ls --all lists them` };
  const { t } = r;
  let body = r.body.trim(), what = "";
  if (c.op === "next") { if (!c.text?.trim()) return { error: "wohn topic next <id> <text>" }; t.next = oneLine(c.text); body += "\n" + logLine(`next: ${t.next}`); what = "· next: " + oneLine(c.text, 60); }
  else if (c.op === "log") { if (!c.text?.trim()) return { error: "wohn topic log <id> <text>" }; body += "\n" + logLine(c.text); what = "· " + oneLine(c.text, 60); }
  else if (c.op === "wait") {
    if (!(WAITING as string[]).includes(c.who)) return { error: "wohn topic wait <id> you|session|wohn" };
    // (its session by name, as `ls` says it: "waits on yun")
    t.waiting = c.who as Waiting;
    const on = c.who === "you" ? "you" : c.who === "wohn" ? "Wohn" : t.session ?? "its session";
    body += "\n" + logLine(`waiting on ${on}`); what = `waits on ${on}`;
  } else if (c.op === "session") { if (!c.name?.trim()) return { error: "wohn topic session <id> <session>" }; t.session = oneLine(c.name, 60); body += "\n" + logLine(`with ${t.session}`); what = `· with ${t.session}`; }
  // (who closed it or opened it again, when known: "you, in the room", or a session by name: FUN-252; the log line has when)
  else if (c.op === "done") { if (t.state === "done") return t; t.state = "done"; const by = c.by ? ` by ${oneLine(c.by, 60)}` : ""; body += "\n" + logLine(`done: closed${by}`); what = `closed${by}`; }
  else if (c.op === "open") { if (t.state === "open") return t; t.state = "open"; const by = c.by ? ` by ${oneLine(c.by, 60)}` : ""; body += "\n" + logLine(`opened again${by}`); what = `opened again${by}`; }
  else return { error: "no such change" };
  t.updated = stamp();
  await write(t, body, what);
  return t;
}
