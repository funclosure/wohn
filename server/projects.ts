// A session's project (FUN-225: "the current session didn't show which Project it is (it's optional but I think
// thinking in projects is easier for me)"). The shelf's project whose folder holds the session's folder, the deepest
// if more than one; else the git repository it works in (a worktree's own repository, not the worktree), named from its
// folder (my-llm-app → "My LLM App") and marked as not on the shelf. None for a folder that's neither, nor
// for the room's own agent. Found once per folder and kept, as folders don't move.
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, basename, resolve } from "node:path";
import { shelfNow, folderIcon } from "./shelf.ts";

export interface Project { name: string; folder: string; shelf?: string; icon?: boolean }

const HOME = homedir();
const within = (a: string, b: string) => a === b || a.startsWith(b.replace(/\/$/, "") + "/");

/** the repository a folder is in: its top folder; for a worktree, the repository it was made from */
const roots = new Map<string, string | null>();
function gitRoot(dir: string): string | null {
  if (roots.has(dir)) return roots.get(dir)!;
  let found: string | null = null;
  for (let d = dir; d !== dirname(d) && d !== HOME && within(d, HOME); d = dirname(d)) {
    const g = join(d, ".git");
    if (!existsSync(g)) continue;
    try {
      if (statSync(g).isDirectory()) { found = d; break; }
      // a worktree's .git is a file: "gitdir: <repo>/.git/worktrees/<name>"
      const m = readFileSync(g, "utf8").match(/^gitdir:\s*(.+)$/m);
      const to = m ? resolve(d, m[1].trim()) : "";
      const i = to.indexOf("/.git/");
      found = i > 0 ? to.slice(0, i) : d;
    } catch { found = d; }
    break;
  }
  roots.set(dir, found);
  return found;
}

const SMALL = new Set(["llm", "ios", "ai", "api", "ui", "ux", "mcp", "cli", "sdk", "css", "html", "js", "ts", "tui", "url", "pdf", "vr", "ar", "id"]);
/** a folder's name, as a person would write it: my-llm-app → My LLM App; MyApp stays MyApp */
export function niceName(folder: string): string {
  const b = basename(folder);
  if (!/[-_ ]/.test(b) && /[A-Z]/.test(b)) return b;
  return b.split(/[-_ ]+/).filter(Boolean).map((w) => SMALL.has(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(" ");
}

// (the shelf, read once a second at most: a room is sent with twenty sessions in it)
let shelfAt = 0, shelfList: ReturnType<typeof shelfNow> = [];
const shelf = () => { if (Date.now() - shelfAt > 1000) { shelfList = shelfNow(); shelfAt = Date.now(); } return shelfList; };

export function projectOf(cwd: string | undefined): Project | null {
  if (!cwd) return null;
  const onShelf = shelf().filter((it) => within(cwd, it.folder)).sort((a, b) => b.folder.length - a.folder.length)[0];
  if (onShelf) return { name: onShelf.name, folder: onShelf.folder, shelf: onShelf.id, icon: onShelf.icon };
  const root = gitRoot(cwd);
  // (the shelf's project may be the repository a worktree came from)
  if (root) {
    const s = shelf().find((it) => it.folder === root);
    if (s) return { name: s.name, folder: s.folder, shelf: s.id, icon: s.icon };
    // (its own icon, found as the shelf's are: a web app's public/favicon.svg)
    return { name: niceName(root), folder: root, ...(folderIcon(root) ? { icon: true } : {}) };
  }
  return null;
}
