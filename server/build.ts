// Which build of the page is out (FUN-166, 12-13: "how to have you to remind me that I can refresh").
// A build is named by its script (web/dist/index.html → assets/index-<hash>.js): a page knows the one it runs, the
// room says the one that's out now, and a page running an older one shows a slip with a Reload button (web/src/ui/reload.ts).
// Each new build is noted with the commit it went out at (~/.wohn/builds.json), so a page can be told what's new since
// its own: the commits after it, by their tickets.

import { output } from "./procs.ts";
import { WOHN_HOME } from "./world.ts";

// (WOHN_DIST: a test room served from another build of the page)
const DIST = `${process.env.WOHN_DIST ?? `${import.meta.dir}/../web/dist`}/index.html`;
const REPO = `${import.meta.dir}/..`;
const LOG = `${WOHN_HOME}/builds.json`;
interface Built { id: string; at: number; commit: string | null }

let seen = { mtime: -1, id: null as string | null };
let log: Built[] | null = null;

async function loadLog(): Promise<Built[]> {
  if (log) return log;
  try { log = (await Bun.file(LOG).json()) as Built[]; } catch { log = []; }
  return log!;
}
// (git awaited, with a time limit: FUN-369)
async function head(): Promise<string | null> {
  return (await output(["git", "-C", REPO, "rev-parse", "HEAD"]))?.trim() || null;
}

/** the build that's out now (its script's name), noting it if it's new; null when there's no built page (dev) */
export async function buildNow(): Promise<string | null> {
  const f = Bun.file(DIST);
  const mtime = (await f.exists()) ? f.lastModified : 0;
  if (mtime === seen.mtime) return seen.id;
  const id = mtime ? (/assets\/(index-[\w-]+\.js)/.exec(await f.text())?.[1] ?? null) : null;
  seen = { mtime, id };
  if (id) {
    const l = await loadLog();
    if (!l.some((b) => b.id === id)) {
      l.push({ id, at: Date.now(), commit: await head() });
      if (l.length > 60) l.splice(0, l.length - 60);
      await Bun.write(LOG, JSON.stringify(l, null, 1));
    }
  }
  return id;
}

/** what went out after build `since`: the commits since, newest first, as their ticket and a short line */
export async function newsSince(since: string): Promise<{ id: string | null; text: string }[]> {
  const from = (await loadLog()).find((b) => b.id === since)?.commit;
  if (!from) return [];
  const log = await output(["git", "-C", REPO, "log", "--format=%s", "-n", "12", `${from}..HEAD`]);
  if (log === null) return [];
  return log.split("\n").filter(Boolean).map((s) => {
    const id = /\((FUN-\d+)\)\s*$/.exec(s)?.[1] ?? null;
    let text = s.replace(/\s*\(FUN-\d+\)\s*$/, "");
    const cut = text.search(/[:;]\s/);
    if (cut > 12) text = text.slice(0, cut);
    if (text.length > 80) text = text.slice(0, 79) + "…";
    return { id, text };
  });
}
