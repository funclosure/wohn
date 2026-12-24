// Files sent to the room, of any practical size (FUN-315: "for the file over 250MB, can I still send as message?").
// The transfer only: a file goes up in numbered pieces of 8 MB, each written to disk at its own place as it comes, so
// the server's memory stays flat however big the file is. Several are on their way at once (his MacBook is some 90 ms
// away: one after another, each would wait that long for the last), in any order. A piece is noted once it's all here;
// a connection that drops (a MacBook closed, a phone locked, Tailscale switching networks) goes on with the pieces not
// noted yet, not from nothing.
//
// What a file may be, how big, and where it ends up is a kind's to say, not this file's: a kind is added with
// addKind() (a video in a message is one: server/sessions.ts), and another kind of file, in another folder, is another
// addKind() with nothing here changed.
//
//   POST /api/upload/start   {kind, name, type, size}   → {id, piece, have: []}   (or refused at once: its kind, its
//                                                                                  size, the disk)
//   GET  /api/upload/<id>                               → {size, piece, have}      (the pieces here; or, all here,
//                                                                                  where it ended up: {done})
//   POST /api/upload/<id>?piece=<k>   piece k (application/octet-stream)
//                                                        → {have: k}, or for the one that makes it whole, {path, file}
//
// On its way it's <room>/uploads/<id> (with <id>.json, what it is and where it goes, and <id>.have, the pieces here),
// never something that looks whole where it ends up. Whole, it's moved there. One not added to for a day is taken
// away: a laptop closed overnight may still go on in the morning; a page that went for good won't.
import { mkdirSync, readdirSync, statSync, existsSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { copyFile, open, rename, rm, statfs } from "node:fs/promises";
import { dirname, join } from "node:path";
import { WOHN_HOME } from "./world.ts";

/** a kind of file that can be sent: whether this one may be, and if so where it ends up */
export interface UploadKind {
  /** what's said of it before any of it is sent; its name is as the sender gave it */
  accept(f: { name: string; type: string; size: number }): { dir: string; file: string; max: number; what: string } | { error: string; status?: number };
}
const kinds = new Map<string, UploadKind>();
export function addKind(name: string, k: UploadKind) { kinds.set(name, k); }

const GOING = `${WOHN_HOME}/uploads`;
/** what the disk keeps free: a file that would leave less is refused before anything is sent */
export const DISK_KEEP = Number(process.env.WOHN_DISK_KEEP) || 20 * 1000 ** 3;             // 20 GB
export const PIECE = 8 * 1024 * 1024;                                                      // (the page's pieces)
export const KEEP_GOING_MS = Number(process.env.WOHN_KEEP_GOING_MS) || 24 * 3600_000;

interface Going { id: string; kind: string; dir: string; file: string; type: string; size: number; name: string; at: number; done?: { path: string; file: string } }
/** a size in words: "340 MB", "1.2 GB", "18 GB" */
export const GB = (n: number) => n < 1000 ** 3 ? `${Math.max(1, Math.round(n / 1000 ** 2))} MB`
  : `${(n / 1000 ** 3).toFixed(n < 10 * 1000 ** 3 ? 1 : 0).replace(/\.0$/, "")} GB`;
const metaOf = (id: string) => `${GOING}/${id}.json`, dataOf = (id: string) => `${GOING}/${id}`, haveOf = (id: string) => `${GOING}/${id}.have`;
const piecesOf = (size: number) => Math.ceil(size / PIECE);
const lengthOf = (g: Going, k: number) => Math.min(PIECE, g.size - k * PIECE);
const okId = (id: string) => /^[0-9a-f]{24}$/.test(id);

// (the pieces here, of each; one writer for a piece at a time: one sent again after a drop takes over from one still
// trickling in, whose bytes after that aren't written; and it's made whole once)
const have = new Map<string, Set<number>>(), turn = new Map<string, number>(), finishing = new Set<string>();
function readMeta(id: string): Going | null {
  if (!okId(id)) return null;
  try { return JSON.parse(readFileSync(metaOf(id), "utf8")) as Going; } catch { return null; }
}
function haveNow(id: string): Set<number> {
  let h = have.get(id);
  if (!h) {
    h = new Set<number>();
    try { for (const l of readFileSync(haveOf(id), "utf8").split("\n")) if (/^\d+$/.test(l)) h.add(Number(l)); } catch {}
    have.set(id, h);
  }
  return h;
}

/** free space on the disk a folder is on (the nearest one that's there) */
async function freeAt(dir: string): Promise<number> {
  let d = dir;
  while (!existsSync(d) && dirname(d) !== d) d = dirname(d);
  const s = await statfs(d);
  return Number(s.bavail) * Number(s.bsize);
}

/** a new one: what it is, checked before a byte of it is sent */
export async function startUpload(b: { kind?: unknown; name?: unknown; type?: unknown; size?: unknown }):
  Promise<{ id: string; piece: number; have: number[] } | { error: string; status: number }> {
  const kind = kinds.get(String(b.kind ?? ""));
  if (!kind) return { error: `no such kind of file to send: ${String(b.kind ?? "")}`, status: 400 };
  const size = Number(b.size), name = String(b.name ?? "file").slice(0, 200), type = String(b.type ?? "").split(";")[0].trim();
  if (!Number.isSafeInteger(size) || size <= 0) return { error: "there's nothing in it", status: 400 };
  const k = kind.accept({ name, type, size });
  if ("error" in k) return { error: k.error, status: k.status ?? 415 };
  if (size > k.max) return { error: `it's ${GB(size)}: ${k.what} up to ${GB(k.max)}`, status: 413 };
  // (the disk it waits on and the one it ends up on: each keeps what it keeps free)
  for (const d of new Set([GOING, k.dir])) {
    const free = await freeAt(d).catch(() => Infinity);
    if (free - size < DISK_KEEP)
      return { error: `it's ${GB(size)}, and the Mac has ${GB(free)} free: sent, it would leave less than the ${GB(DISK_KEEP)} it keeps free`, status: 507 };
  }
  clearGoing();
  mkdirSync(GOING, { recursive: true });
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const g: Going = { id, kind: String(b.kind), dir: k.dir, file: k.file, type, size, name, at: Date.now() };
  writeFileSync(dataOf(id), "");
  writeFileSync(haveOf(id), "");
  writeFileSync(metaOf(id), JSON.stringify(g));
  have.set(id, new Set());
  return { id, piece: PIECE, have: [] };
}

/** where one goes on from: the pieces here (or, all here, where it ended up) */
export async function uploadAt(id: string): Promise<{ size: number; piece: number; have: number[] } | { size: number; done: { path: string; file: string } } | null> {
  const g = readMeta(id);
  if (!g) return null;
  if (!g.done && whole(g)) { const d = await finish(g); if (d) return { size: g.size, done: d }; }
  return g.done ? { size: g.size, done: g.done } : { size: g.size, piece: PIECE, have: [...haveNow(id)].sort((a, b) => a - b) };
}
/** all its pieces here (it may not have been moved yet: the server stopped between the last one and the move) */
const whole = (g: Going) => haveNow(g.id).size >= piecesOf(g.size);

/** piece k, written at its own place as it comes; noted once it's all here; the one that makes it whole moves it */
export async function putPiece(id: string, k: number, body: ReadableStream<Uint8Array> | null, length?: number):
  Promise<{ have: number } | { path: string; file: string } | { error: string; status: number }> {
  const g = readMeta(id);
  if (!g) return { error: "nothing like it is on its way: send it again", status: 404 };
  if (g.done) return g.done;
  if (!Number.isInteger(k) || k < 0 || k >= piecesOf(g.size)) return { error: "no such piece", status: 400 };
  const want = lengthOf(g, k), h = haveNow(id);
  if (h.has(k)) { if (whole(g)) { const d = await finish(g); if (d) return d; } return { have: k }; }
  if (length !== undefined && length !== want) return { error: `piece ${k} is ${want} bytes, not ${length}`, status: 400 };
  const key = `${id}:${k}`, mine = (turn.get(key) ?? 0) + 1;
  turn.set(key, mine);
  let n = 0;
  if (body) {
    const f = await open(dataOf(id), "r+");
    try {
      for await (const chunk of body) {
        if (turn.get(key) !== mine) break;                  // (sent again meanwhile: what this one brings isn't written)
        if (n + chunk.length > want) return { error: "more than the piece is", status: 400 };
        await f.write(chunk, 0, chunk.length, k * PIECE + n);
        n += chunk.length;
      }
    } catch {
      return { error: "it stopped half way", status: 400 };    // (cut off: it isn't noted, and it's sent again whole)
    } finally {
      await f.close().catch(() => {});
    }
  }
  if (turn.get(key) !== mine) return { error: "sent again meanwhile", status: 409 };
  if (n !== want) return { error: "it stopped half way", status: 400 };
  turn.delete(key);
  if (!h.has(k)) { h.add(k); appendFileSync(haveOf(id), `${k}\n`); }
  if (!whole(g)) return { have: k };
  return (await finish(g)) ?? { have: k };
}

/** whole: moved to where its kind said (copied, then taken away here, if that's another disk); it says where, for a
 *  day. After the last piece, or, if the server stopped between that and the move, when it's next asked about or a
 *  piece comes (all of them here, nothing would be sent again: it would never be whole otherwise). null: being moved
 *  already */
async function finish(g: Going): Promise<{ path: string; file: string } | null> {
  const id = g.id;
  if (g.done) return g.done;
  if (finishing.has(id)) return null;
  finishing.add(id);
  try {
    const path = join(g.dir, g.file);
    mkdirSync(g.dir, { recursive: true });
    try { await rename(dataOf(id), path); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
      await copyFile(dataOf(id), path + ".tmp");
      await rename(path + ".tmp", path);
      await rm(dataOf(id), { force: true });
    }
    g.done = { path, file: g.file };
    writeFileSync(metaOf(id), JSON.stringify(g));
    await rm(haveOf(id), { force: true });
    have.delete(id);
    return g.done;
  } finally { finishing.delete(id); }
}

/** what was never finished, and hasn't been added to for a day (KEEP_GOING_MS), taken away */
export function clearGoing(olderThan = KEEP_GOING_MS) {
  if (!existsSync(GOING)) return;
  for (const n of readdirSync(GOING)) {
    if (!n.endsWith(".json")) continue;
    const id = n.slice(0, -5);
    let last = 0;
    for (const f of [dataOf(id), metaOf(id)]) { try { last = Math.max(last, statSync(f).mtimeMs); } catch {} }
    if (Date.now() - last > olderThan) {
      for (const f of [dataOf(id), haveOf(id), metaOf(id)]) rm(f, { force: true }).catch(() => {});
      have.delete(id);
    }
  }
}
