// Your room is yours, kept in git (FUN-208, stage 1 of FUN-179: "we can provide the enough affordances between
// the room and the person, but for interio and some setup, they can have the most control without changing our repo").
//
// The room's folder (~/.wohn, or WOHN_HOME, or where `wohn home` points) is a git repository. What the person made is
// kept: room.json (the interior: how it's dressed, the city, the motto, the door, their figure, the main session's
// setup), rules.md (the main session's rules; brief.md, its old name, is still read), books.json and shelf.json, and
// parts/ (their own things, from stage 2). What changes as they work is not: block places and the view (state.json),
// the whiteboard's ink, pictures, covers, builds, the main session's own folder, mocks and builds to try.
//
// One change, one commit, with a plain message ("Walls: Sage"), whether it comes from the room, `wohn dress`, or an edit
// to a file (the main session writing a part, the person editing rules.md): those are seen and committed after a
// moment's quiet. `wohn undo` takes back the last change (a new commit, so nothing is lost); `wohn history` lists them.
// Wohn never pushes: sharing the room (a remote, a push) is the person's.
import { existsSync, writeFileSync, watch, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { WOHN_HOME } from "./world.ts";

// (memory/: the room's agent's notes, kept as its brief says: FUN-278)
export const TRACKED = ["room.json", "rules.md", "brief.md", "books.json", "shelf.json", "board.md", "parts", "topics", "memory", ".gitignore"];
const IGNORE = `# Kept: what you made (room.json, rules.md, books.json, shelf.json, parts/), and the room's agent's memory/. Not kept: what changes as you work.
state.json
world.json
*.tmp
ink.json
pictures/
uploads/
covers/
builds.json
main/
mocks/
try/
run/
.DS_Store
`;

let ok = false;                                         // git is there and the folder is a repository
async function git(args: string[], quiet = false): Promise<{ code: number; out: string }> {
  const p = Bun.spawn(["git", "-C", WOHN_HOME, ...args], { stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0 && !quiet) console.error(`wohn: git ${args[0]}: ${err.trim().split("\n")[0]}`);
  return { code, out: (out + (code ? err : "")).trim() };
}
/** who the commits are by: the person's own git name, else Wohn */
let who: string[] = [];
/** the folder as a repository: made one the first time ("Moved in"), with what's kept and what isn't */
export async function ensureHome(): Promise<void> {
  mkdirSync(WOHN_HOME, { recursive: true });
  if (!existsSync(`${WOHN_HOME}/.gitignore`)) writeFileSync(`${WOHN_HOME}/.gitignore`, IGNORE);
  const fresh = !existsSync(`${WOHN_HOME}/.git`);
  if (fresh) {
    const r = await git(["init", "-q", "-b", "main"]);
    if (r.code !== 0) { console.error("wohn: git isn't available, so the room's changes aren't kept in git"); return; }
  }
  const name = (await git(["config", "user.name"], true)).out, email = (await git(["config", "user.email"], true)).out;
  who = name && email ? [] : ["-c", "user.name=Wohn", "-c", "user.email=wohn@localhost"];
  ok = true;
  // a new room's rules: a page of headings for the person to fill, no one else's way of working (FUN-213)
  if (fresh && !existsSync(`${WOHN_HOME}/rules.md`) && !existsSync(`${WOHN_HOME}/brief.md`)) writeFileSync(`${WOHN_HOME}/rules.md`, STARTER_RULES);
  // the first time, the room as it was; after that, anything changed while Wohn wasn't running
  await commit(fresh ? "Moved in: the room as it was" : "Changed while Wohn was off");
}
let chain = Promise.resolve();
const STARTER_RULES = `# My rules for Wohn's main session

<!-- This file is yours. Wohn adds it to the end of its main session's brief each time that session starts, and
where it differs from Wohn's own brief, it wins. Fill in what you like, leave the rest; the main session can
also write here when you ask it to ("remember that I…"). Every change is kept in the room's history. -->

## Who I am

<!-- your name as you like it, what you work on, the language you'd like answers in -->

## How I like to work

<!-- how much to ask before doing; how short or long the answers; when to tell you something, when not to -->

## My board

<!-- what the board on the wall shows, if anything, and how to keep it: wohn setup board shows the choices
(a Linear project, GitHub issues, a board.md here, or none) -->

## My sessions

<!-- the other Claude sessions you keep, and what each is for, so the main session knows who to ask -->
`;
/** commit what's changed in these kept files (all of them, if none named), with this message; nothing changed: no
 *  commit. (A change the server makes names its own file, so a hand edit elsewhere isn't swept into it, and taking it
 *  back takes back only it.) */
export function commit(message: string, files: string[] = TRACKED, o: { fold?: number; key?: string; describe?: (before: string, after: string) => string } = {}): Promise<void> {
  if (!ok) return Promise.resolve();
  chain = chain.then(async () => {
    // (what's there, and what git keeps that has gone: a kept file removed is a change too)
    const kept = [...(await git(["ls-files", "--", ...files], true)).out.split("\n"), ...(await git(["ls-tree", "-r", "--name-only", "HEAD", "--", ...files], true)).out.split("\n")].filter(Boolean);
    const these = files.filter((f) => existsSync(`${WOHN_HOME}/${f}`) || kept.some((k) => k === f || k.startsWith(`${f}/`)));
    if (!these.length) return;
    await git(["add", "-A", "--", ...these], true);
    // (only the paths with a change in them: an empty folder, say parts/, isn't one git can commit)
    const changed = (await git(["diff", "--cached", "--name-only", "--", ...these], true)).out.split("\n").filter(Boolean);
    if (!changed.length) return;                        // (nothing to keep)
    // picks of the same parts a moment apart (the sofa tried in rust, then oat): one change, the last one's words.
    // Folded into the commit before when that was the last thing kept, of the same parts, under `fold` ms ago; back
    // where it began, no change at all
    const keys = o.key ?? keysOf(message), head = (await git(["rev-parse", "HEAD"], true)).out;
    if (o.fold && last && head === last.sha && Date.now() - last.at < o.fold && last.keys === keys && last.files === these.join()) {
      const back = await git(["diff", "--cached", "--quiet", "HEAD~1", "--", ...these], true);
      if (back.code === 0) { await git(["reset", "-q", "--soft", "HEAD~1"], true); await git(["reset", "-q", "--", ...these], true); last = null; return; }
      // (a part added, then edited a moment later: still "added"; a room change folded in: the words for the whole of
      // it, from before the first, so nothing in it goes unnamed)
      if (last.message.endsWith(" added") && message.endsWith(" edited")) message = last.message;
      if (o.describe && these.length === 1) {
        const before = await git(["show", `HEAD~1:${these[0]}`], true);
        try { if (!before.code) message = o.describe(before.out, readFileSync(`${WOHN_HOME}/${these[0]}`, "utf8")); } catch {}
      }
      await git([...who, "commit", "-q", "--amend", "-m", message, "--", ...changed]);
    } else await git([...who, "commit", "-q", "-m", message, "--", ...changed]);
    last = { sha: (await git(["rev-parse", "HEAD"], true)).out, at: Date.now(), keys, files: these.join(), message };
    lastOwn = Date.now();
  }).catch((e) => console.error("wohn: couldn't commit the room:", e));
  return chain;
}
let last: { sha: string; at: number; keys: string; files: string; message: string } | null = null;
/** the parts a message names ("Sofa: Rust felt; Walls: Clay" → "Sofa|Walls") */
const keysOf = (m: string) => m.split("; ").map((x) => x.split(":")[0].trim()).sort().join("|");
let lastOwn = 0;

// ---------- edits made to the files themselves: seen, and committed after a moment's quiet ----------
const SAY: Record<string, string> = { "rules.md": "Rules", "brief.md": "Rules", "books.json": "Books", "shelf.json": "Shelf", "board.md": "Board", "topics": "Topics", "memory": "Memory", ".gitignore": "What's kept" };
let pending = new Set<string>(), touched = new Set<string>(), timer: Timer | undefined, roomTimer: Timer | undefined;
/** commit now what the watcher has seen and not committed yet (undo does, first, so it never travels in another
 *  commit: FUN-278) */
let flushNow: () => Promise<void> = async () => {};
export function watchHome(roomEdited?: () => void) {
  if (!ok) return;
  // the parts known, to say a part was added, edited or removed
  const partFiles = () => { try { return new Set(readdirSync(`${WOHN_HOME}/parts`).filter((f) => /^[a-z0-9][a-z0-9-]*\.ts$/.test(f))); } catch { return new Set<string>(); } };
  // (what git keeps of parts/ is what's known: a part made yours, or committed by the server, is known at once)
  const keptParts = async () => new Set((await git(["ls-files", "--", "parts"], true)).out.split("\n").map((f) => f.split("/")[1]).filter((f) => f && /^[a-z0-9][a-z0-9-]*\.ts$/.test(f)));
  const flush = async () => {
    const now = partFiles(), known = await keptParts();
    for (const f of now) if (!known.has(f)) pending.add(`Part: ${f.slice(0, -3)} added`);
    for (const f of known) if (!now.has(f)) pending.add(`Part: ${f.slice(0, -3)} removed`);
    for (const f of edited) if (now.has(f) && known.has(f)) pending.add(`Part: ${f.slice(0, -3)} edited`);
    edited = new Set();
    const what = [...pending], files = [...touched]; pending = new Set(); touched = new Set();
    // one part (or memory note) saved again and again, as it's worked on: one change while it's within two minutes of the last
    const one = what.length === 1 && /^(Part|Memory): (.+) (added|edited)$/.exec(what[0]);
    if (what.length) await commit(what.join(", "), files, one ? { fold: 120_000, key: `${one[1].toLowerCase()} ${one[2]}` } : {});
  };
  flushNow = async () => { if (!timer) return; clearTimeout(timer); timer = undefined; await flush(); };
  let edited = new Set<string>(), watching = false;
  const seen = (f: string | null) => {
    if (!f) return;
    const top = f.split("/")[0];
    if (top === "room.json") { clearTimeout(roomTimer); roomTimer = setTimeout(() => roomEdited?.(), 600); return; }   // (the server reads it again: FUN-211)
    if (!TRACKED.includes(top)) return;
    if (top === "parts") {
      if (!watching) watchParts();                          // (the folder just made: watch inside it from now)
      const leaf = f.split("/").pop() ?? "";
      if (f !== "parts" && !/^[a-z0-9][a-z0-9-]*\.ts$/.test(leaf)) return;   // (an editor's own files as it saves)
      if (f !== "parts") edited.add(leaf);
    } else if (top === "memory") {
      if (!watchingMemory) watchMemory();                   // (the folder just made: watch inside it from now)
      const leaf = f === "memory" ? "" : f.split("/").pop() ?? "";
      if (leaf && !/^[^.].*\.md$/.test(leaf)) return;       // (a note is a .md file: not an editor's own files)
      pending.add(leaf ? `Memory: ${leaf.slice(0, -3)} ${existsSync(`${WOHN_HOME}/memory/${leaf}`) ? "edited" : "removed"}` : "Memory edited");
    } else pending.add(`${SAY[top] ?? top} ${existsSync(`${WOHN_HOME}/${top}`) ? "edited" : "removed"}`);
    touched.add(top);
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; void flush(); }, 1500);
  };
  try { watch(WOHN_HOME, (_e, f) => seen(f ? String(f) : null)); } catch {}
  const watchParts = () => { try { watch(`${WOHN_HOME}/parts`, { recursive: true }, (_e, f) => seen(f ? `parts/${f}` : null)); watching = true; } catch {} };
  if (existsSync(`${WOHN_HOME}/parts`)) watchParts();
  let watchingMemory = false;
  const watchMemory = () => { try { watch(`${WOHN_HOME}/memory`, (_e, f) => seen(f ? `memory/${f}` : null)); watchingMemory = true; } catch {} };
  if (existsSync(`${WOHN_HOME}/memory`)) watchMemory();
}

// ---------- the room's history, and taking a change back ----------
export interface Change { id: string; at: string; what: string }
export async function history(n = 20): Promise<Change[]> {
  if (!ok) return [];
  const r = await git(["log", `-n${Math.max(1, Math.min(200, n))}`, "--format=%h%x09%aI%x09%s"], true);
  return r.code ? [] : r.out.split("\n").filter(Boolean).map((l) => { const [id, at, ...s] = l.split("\t"); return { id, at, what: s.join("\t") }; });
}
/** take back the last change not taken back yet (a new commit, "Undo: …"); what it took back, or why not */
export async function undo(): Promise<{ ok: true; undid: string } | { error: string }> {
  if (!ok) return { error: "the room isn't kept in git here" };
  // (what the watcher has seen goes in its own commit first; then the undo in the same line as every commit, so none
  // runs in between and lends it what it staged: FUN-278)
  await flushNow();
  let out!: { ok: true; undid: string } | { error: string };
  chain = chain.then(async () => { out = await undoNow(); }).catch((e) => { out = { error: String(e) }; });
  await chain;
  return out;
}
async function undoNow(): Promise<{ ok: true; undid: string } | { error: string }> {
  const r = await git(["log", "-n200", "--format=%H%x09%s"], true);
  if (r.code) return { error: "no history yet" };
  let skip = 0, target: { id: string; what: string } | null = null;
  for (const l of r.out.split("\n").filter(Boolean)) {
    const [id, ...s] = l.split("\t"), what = s.join("\t");
    if (what.startsWith("Undo: ")) { skip++; continue; }
    if (/^Memory\b/.test(what)) continue;              // (the room's agent's notes, kept as it writes them: not a change of the person's to take back)
    if (skip) { skip--; continue; }
    target = { id, what }; break;
  }
  if (!target || target.what.startsWith("Moved in")) return { error: "nothing to take back" };
  const rv = await git(["revert", "--no-commit", target.id], true);
  if (rv.code) { await git(["revert", "--abort"], true); return { error: `couldn't take back "${target.what}": it's tangled with what came after` }; }
  // (only what it takes back: its own files)
  const files = (await git(["diff-tree", "--no-commit-id", "--name-only", "-r", target.id], true)).out.split("\n").filter(Boolean);
  await git([...who, "commit", "-q", "-m", `Undo: ${target.what}`, "--", ...files]);
  return { ok: true, undid: target.what };
}
/** where the room's folder is, and whether it's kept in git */
export const homeNow = () => ({ home: WOHN_HOME, git: ok, remote: ok ? readRemote() : null });
function readRemote(): string | null {
  try { return /\[remote "origin"\][^[]*url = (.+)/.exec(readFileSync(`${WOHN_HOME}/.git/config`, "utf8"))?.[1]?.trim() ?? null; } catch { return null; }
}
