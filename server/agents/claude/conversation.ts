// A Claude Code session's conversation: where its transcript is (~/.claude/projects/…), reading it a page at a time or
// as a live tail (./transcript.ts), what it waits on, the folder it works in now, its pictures (FUN-244: moved from
// server/sessions.ts, unchanged).
import { existsSync, statSync } from "node:fs";
import * as T from "./transcript.ts";
import { CC } from "./find.ts";
import type { Session } from "../types.ts";

const pathCache = new Map<string, string>();
export async function transcriptPath(s: Session): Promise<string | null> {
  // ~/.claude/projects/<the cwd, each character that isn't a letter or digit as ->/<session id>.jsonl; else look.
  // A session that goes into a worktree writes it under the worktree's folder from then on, so what was found before
  // is looked at again: kept while it's still there and the session's folder now has none of its own
  const guess = `${CC}/projects/${s.cwd.replace(/[^A-Za-z0-9]/g, "-")}/${s.key}.jsonl`;
  const hit = pathCache.get(s.key);
  if (hit && (hit === guess || !existsSync(guess)) && existsSync(hit)) return hit;
  if (existsSync(guess)) { pathCache.set(s.key, guess); return guess; }
  // (in more than one folder: the one written last)
  let best: string | null = null, bestT = -1;
  for await (const f of new Bun.Glob(`*/${s.key}.jsonl`).scan({ cwd: `${CC}/projects`, absolute: true })) {
    const t = (() => { try { return statSync(f).mtimeMs; } catch { return -1; } })();
    if (t > bestT) { best = f; bestT = t; }
  }
  if (best) pathCache.set(s.key, best); else pathCache.delete(s.key);
  return best;
}
/** when it last said or did anything (its transcript's last write), for "most recently active first" (FUN-229): from
 *  where its transcript was found, else where it would be; null if there's none yet */
export function activeAt(s: Session): number | null {
  for (const at of [`${CC}/projects/${s.cwd.replace(/[^A-Za-z0-9]/g, "-")}/${s.key}.jsonl`, pathCache.get(s.key)]) {
    if (at) try { return Math.round(statSync(at).mtimeMs); } catch {}
  }
  return null;
}
/** a transcript gone from where it was (moved with the session into a worktree): look again, once */
const gone = (e: unknown) => (e as NodeJS.ErrnoException)?.code === "ENOENT";
export class NoTranscript extends Error {}

// What was said, a page at a time going back from the end, or the live tail after a byte offset (server/transcript.ts).
// A session just woken (FUN-206) writes no transcript of its own until something is said to it: till then its
// conversation is read from the one it carries on (main.ts says which). When its own appears, the tail says `restart`,
// so the page reads it afresh rather than at an offset into the other.
export type { Said, QueueOp, Pending } from "./transcript.ts";
let carried: ((s: Session) => Promise<Session | null>) | null = null;
/** where a session's conversation is read from while it has none of its own: the session (of its line) it carries on */
export function carriedFrom(f: (s: Session) => Promise<Session | null>) { carried = f; }
/** whether it has a conversation of its own yet */
export const hasTalk = async (s: Session) => !!(await transcriptPath(s));
const served = new Map<string, string>();               // a session's key → the transcript its conversation was last read from
export async function talkPath(s: Session): Promise<string | null> {
  return (await transcriptPath(s)) ?? (carried ? await carried(s).then((c) => (c ? transcriptPath(c) : null)).catch(() => null) : null);
}
export async function readPage(s: Session, before: number | null, limit?: number) {
  for (let i = 0; ; i++) {
    const path = await talkPath(s);
    if (path) served.set(s.key, path);
    try { return path ? T.readPage(path, s.key, { before, limit }) : { items: [], queue: [], older: null, next: 0 }; }
    catch (e) { if (!gone(e)) throw e; pathCache.delete(s.key); if (i) throw new NoTranscript(`${s.name}'s conversation isn't where Claude Code keeps it (${path})`); }
  }
}
export async function readTail(s: Session, after: number) {
  const path = await talkPath(s);
  const was = served.get(s.key);
  if (path) served.set(s.key, path);
  if (path && was && was !== path) return { items: [], queue: [], next: 0, errors: [], more: false, restart: true as const };
  try { return path ? T.readTail(path, s.key, after) : { items: [], queue: [], next: 0, errors: [], more: false }; }
  catch (e) {
    if (!gone(e)) throw e;
    // (moved: the page reads it afresh from where it is now)
    pathCache.delete(s.key);
    if (await talkPath(s)) return { items: [], queue: [], next: 0, errors: [], more: false, restart: true as const };
    throw new NoTranscript(`${s.name}'s conversation isn't where Claude Code keeps it (${path})`);
  }
}
// What a waiting session waits on (a question, or a tool asking for permission), from the end of its transcript.
export async function pending(s: Session): Promise<T.Pending | null> {
  if (s.status !== "waiting") return null;
  const path = await transcriptPath(s);
  return path ? T.pendingAt(path) : null;
}
/** the i-th picture of the prompt whose transcript line starts at byte `at` */
export async function pictureIn(s: Session, at: number, i: number): Promise<{ bytes: Buffer | Blob; type: string } | null> {
  const path = await talkPath(s);
  return path ? T.pictureAt(path, at, i) : null;
}
/** the folder a session was last working in, from the end of its transcript: a session can move into a worktree
 *  (.claude/worktrees/<name>) after it starts, and Claude Code's list still gives the folder it started in (FUN-206) */
export async function lastCwd(s: Session): Promise<string | null> {
  const path = await transcriptPath(s);
  if (!path) return null;
  const f = Bun.file(path), from = Math.max(0, f.size - 512 * 1024);
  const tail = await f.slice(from).text();
  const all = [...tail.matchAll(/"cwd":"((?:[^"\\]|\\.)*)"/g)];
  if (!all.length) return null;
  try { return JSON.parse(`"${all[all.length - 1][1]}"`); } catch { return null; }
}
export async function transcriptEnd(s: Session): Promise<number> {
  const path = await transcriptPath(s);
  return path ? Bun.file(path).size : 0;
}

