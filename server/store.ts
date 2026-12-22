// The room's files, read and written one way (FUN-278: "nothing you write or place gets lost"). A file that's there but
// can't be read is moved aside to <name>.bad-<time> at once, before anything could save over it, and the person is told
// in the room (a slip with the file: main.ts). The rest of the room goes on from what could be read. Every write goes to
// a temp file first and is renamed over the old one, so a file is never left half written.
import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from "node:fs";
import { rename } from "node:fs/promises";
import { dirname, basename } from "node:path";

export interface BadFile { file: string; movedTo: string; why: string; at: number }
const waiting: BadFile[] = [];
let tell: ((b: BadFile) => void) | null = null;
/** who tells the person about a file that couldn't be read (main.ts: a slip); the ones found before it's set, at once */
export function onBadFile(f: (b: BadFile) => void) { tell = f; for (const b of waiting.splice(0)) f(b); }

/** a file that couldn't be read: moved aside, and told */
function setAside(file: string, why: string): BadFile {
  const at = Date.now(), movedTo = `${file}.bad-${new Date(at).toISOString().replace(/[:.]/g, "-")}`;
  try { renameSync(file, movedTo); } catch (e) { console.error(`wohn: ${file} couldn't be read, nor moved aside (${e})`); }
  const b = { file, movedTo, why: why.slice(0, 200), at };
  console.error(`wohn: ${basename(file)} couldn't be read (${b.why}); moved to ${basename(movedTo)}, and the room goes on without it`);
  if (tell) tell(b); else waiting.push(b);
  return b;
}

export type Read<T> = { ok: true; missing: false; value: T } | { ok: false; missing: true } | { ok: false; missing: false; bad: BadFile };
/** a file's text, checked by `parse` (null or a throw: it can't be read, and is moved aside) */
export function readWith<T>(file: string, parse: (text: string) => T | null): Read<T> {
  if (!existsSync(file)) return { ok: false, missing: true };
  let why = "it isn't what it should be";
  try { const v = parse(readFileSync(file, "utf8")); if (v !== null) return { ok: true, missing: false, value: v }; }
  catch (e) { why = String((e as Error)?.message ?? e); }
  return { ok: false, missing: false, bad: setAside(file, why) };
}
/** a JSON file holding an object */
export const readJson = (file: string): Read<any> =>
  readWith(file, (t) => { const v = JSON.parse(t); if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object"); return v; });

/** write a file whole: a temp file beside it, then renamed over it */
export function writeSafe(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;   // (*.tmp: never kept in the room's git)
  writeFileSync(tmp, text);
  renameSync(tmp, file);
}
export async function writeSafeAsync(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;   // (*.tmp: never kept in the room's git)
  await Bun.write(tmp, text);
  await rename(tmp, file);
}
