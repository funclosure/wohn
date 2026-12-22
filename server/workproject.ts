// A session's project from its work (FUN-274: "I cannot tell this is from Jiyu"): one started in a folder that's in no
// project (the home folder, say) shows the project it works in. Each agent's adapter gives the folders and files its
// session worked in, oldest first (`workPaths`): the folders its steps ran in, the files its tools read and wrote, the
// folders its commands went into. Each is taken to its project, if it's in one; the paths in none don't count either
// way. Recent work counts most; a project must have enough of it to win, and the one shown keeps its place unless
// another clearly takes over, so one look into another repository doesn't change it. With no clear winner: none.
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";

const HOME = homedir();
/** a path as a step wrote it (~, relative to the folder it ran in), made absolute; null for one that isn't a path */
export function fullPath(p: unknown, cwd: string): string | null {
  if (typeof p !== "string") return null;
  const t = p.trim().replace(/^["']|["']$/g, "");
  if (!t || /[\n\r]/.test(t) || /^[a-z]+:\/\//i.test(t)) return null;
  const x = t.replace(/^~(?=\/|$)/, HOME);
  return isAbsolute(x) ? resolve(x) : resolve(cwd, x);
}
/** where a shell command goes first: `cd <folder>` at its start, or after && / ; */
export function cdOf(command: unknown, cwd: string): string | null {
  if (typeof command !== "string") return null;
  const m = /(?:^|&&|;)\s*cd\s+("[^"]+"|'[^']+'|[^\s&;|]+)/.exec(command);
  return m ? fullPath(m[1], cwd) : null;
}
/** the paths one tool call names: its file or folder, and where its command goes */
export function toolPaths(input: any, cwd: string): string[] {
  const out: string[] = [];
  for (const k of ["file_path", "path", "notebook_path", "cwd", "workdir"]) { const p = fullPath(input?.[k], cwd); if (p) out.push(p); }
  const cd = cdOf(input?.command ?? input?.cmd, cwd);
  if (cd) out.push(cd);
  return out;
}

/** the project folders its work went into, most first (for the person to pick from) */
export function seenIn(paths: string[], projectFolder: (p: string) => string | null, n = 5): string[] {
  const count = new Map<string, number>();
  for (const p of paths.slice(-400)) { const f = projectFolder(p); if (f) count.set(f, (count.get(f) ?? 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([f]) => f);
}
/** the project folder its work says, from its paths (oldest first) and the project each is in; `was`, the one it showed */
export function guessFrom(paths: string[], projectFolder: (p: string) => string | null, was: string | null = null): string | null {
  const last = paths.slice(-400), n = last.length;
  const score = new Map<string, { w: number; hits: number }>();
  let total = 0;
  last.forEach((p, i) => {
    const f = projectFolder(p);
    if (!f) return;
    const w = 1 + 2 * (i / Math.max(1, n - 1));           // (the most recent count three times the oldest)
    const s = score.get(f) ?? { w: 0, hits: 0 };
    s.w += w; s.hits++; score.set(f, s); total += w;
  });
  if (!total) return null;
  const ranked = [...score.entries()].sort((a, b) => b[1].w - a[1].w);
  const [top, ts] = ranked[0];
  // (the one shown stays while it keeps a fair share; another takes over only with a clear lead)
  if (was && was !== top && (score.get(was)?.w ?? 0) / total >= 0.3) return was;
  return ts.hits >= 5 && ts.w / total >= 0.6 ? top : was && score.has(was) && (score.get(was)!.w / total) >= 0.3 ? was : null;
}
