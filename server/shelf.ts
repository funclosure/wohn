// The shelf on the left wall (FUN-189, 12-13: "I need to shelf, but having books, but also, I want to put
// something that representing the Apps I'm building, and some Projects"). Among its books stand plates, one for each
// app or project, as a Mac mini stands on its edge: its icon and its name on the face. Which ones: a list in
// ~/.wohn/shelf.json (`wohn shelf add|rm`), begun with the ones the person named.
//
// Each one's icon is found in its own folder: an app's AppIcon (Assets.xcassets, or Icon Composer's .icon, composed),
// a web app's icon (public/icons, apple-touch-icon, favicon); none found, the page draws its initial. What it is: the
// first paragraph of its CLAUDE.md, README.md or docs/brief.md, unless the list says.
import { sitesFor } from "./sites.ts";
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { WOHN_HOME } from "./world.ts";
import { readJson, writeSafe } from "./store.ts";

const FILE = `${WOHN_HOME}/shelf.json`;
// where to look for projects to put up: the folders beside this copy of Wohn (here, ~/Workspace/Projects)
const P = resolve(import.meta.dir, "../..");
// a new room's shelf: just Wohn itself (where this copy of it lives). A room from before shelf.json existed got the
// list it had then, written out once (keepShelf); after that the shelf is the person's own, in their folder
const FIRST = [{ name: "Wohn", folder: resolve(import.meta.dir, "..") }];
export const SHELF_MAX = 12;
/** the shelf kept in the room's folder (FUN-208): written out once, as it stands, when there's no shelf.json yet, so
 *  it's the person's from then on; true if it wrote it */
export function keepShelf(): boolean {
  if (existsSync(FILE)) return false;
  write(read());
  return true;
}

export interface ShelfEntry { id: string; name: string; folder: string; about?: string; site?: string }
/** as the page gets it: what it is, and whether it has an icon (/api/shelf/icon?id=) */
/** sites: where it's hosted, its own \`site\` in shelf.json first (for one hosted elsewhere), then those found (FUN-222) */
export interface ShelfItem { id: string; name: string; folder: string; about: string; icon: boolean; sites?: string[] }

const idOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
const expand = (f: string) => f.replace(/^~(?=\/|$)/, homedir());

function read(): ShelfEntry[] {
  // (one that can't be read is moved aside and told, FUN-278: the shelf is empty until it's put back or added to)
  const r = readJson(FILE);
  if (r.missing) return badShelf ? [] : FIRST.map((x) => ({ id: idOf(x.name), ...x }));
  if (!r.ok) { badShelf = true; return []; }
  try {
    const j = r.value;
    const list: ShelfEntry[] = [];
    for (const x of Array.isArray(j.items) ? j.items : []) {
      if (typeof x?.name !== "string" || typeof x?.folder !== "string" || !x.name.trim()) continue;
      const name = x.name.trim().slice(0, 40);
      list.push({ id: idOf(name), name, folder: expand(x.folder), ...(typeof x.about === "string" && x.about.trim() ? { about: x.about.trim().slice(0, 300) } : {}),
        ...(typeof x.site === "string" && /^https?:\/\/\S+$/.test(x.site.trim()) ? { site: x.site.trim() } : {}) });
    }
    return list.slice(0, SHELF_MAX);
  } catch { return []; }
}
let badShelf = false;
function write(list: ShelfEntry[]) {
  writeSafe(FILE, JSON.stringify({ items: list.map(({ id: _i, ...x }) => x) }, null, 2) + "\n");
  cache.clear();
}

// ---------- what each one is, and its icon (found once, kept while its folder's files don't change) ----------
const cache = new Map<string, { about: string; icon: string | null; same: string; at: number }>();
const SKIP = new Set(["node_modules", ".git", "dist", "build", ".build", "DerivedData", ".claude", ".next", ".astro", ".wrangler", "Pods", "vendor", ".venv", "coverage", "playwright-report", "test-results"]);

/** files under a folder, a few levels down, not into what's built or kept for others */
function walk(dir: string, depth: number, out: string[]) {
  if (depth < 0 || out.length > 4000) return;
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const n of names) {
    if (SKIP.has(n) || (n.startsWith(".") && n !== ".icon")) continue;
    const p = join(dir, n);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      if (n.endsWith(".appiconset") || n.endsWith(".icon")) out.push(p);
      walk(p, depth - 1, out);
    } else out.push(p);
  }
}
// (where an icon that isn't the project's own sits: a vendored template, a reference copy, a build's output, design
// drafts; one project's reference/astrogon-main had its apple-touch-icon taken for the project's own: FUN-225)
const NOT_OWN = /(^|\/)(reference|references|vendor|vendored|third[-_]?party|templates?|examples?|samples?|demos?|fixtures?|mocks?|design|drafts?|archive|old|backup|dist[-\w]*|build[-\w]*|out|tmp|docs?)\//;
function scoreOf(p: string, root = ""): number {
  const f = basename(p).toLowerCase(), path = (root && p.startsWith(root + "/") ? p.slice(root.length + 1) : p).toLowerCase();
  let s = 0;
  if (path.endsWith(".icon")) s = 100;                                      // Icon Composer's, the app's own
  else if (path.includes(".appiconset/") && f.endsWith(".png")) s = 90 + Math.min(9, Number(f.match(/(\d{3,4})/)?.[1] ?? 0) / 128);
  else if (/^icon-?(512|1024)\.png$/.test(f)) s = 85;
  else if (/^apple-touch-icon.*\.png$/.test(f)) s = 80;
  else if (/^icon-?\d+\.png$/.test(f)) s = 70 + Math.min(9, Number(f.match(/(\d+)/)?.[1] ?? 0) / 64);
  else if (/^(icon|icon-home|app-icon|logo)\.svg$/.test(f)) s = 65;
  else if (/^favicon\.svg$/.test(f)) s = 55;
  else if (/^favicon.*\.png$/.test(f)) s = 40;
  else return 0;
  if (/example|test|probe|fixture|sample|maskable/.test(path)) s -= 35;
  if (NOT_OWN.test(path)) s -= 60;
  // (nearer the top, more likely its own: a step down costs a little)
  s -= Math.max(0, path.split("/").length - 3) * 2;
  return s;
}
function findIcon(folder: string): string | null {
  const files: string[] = [];
  walk(folder, 5, files);
  let best: string | null = null, bs = 0;
  bs = 30;                                                  // (below that, none: its initial rather than someone else's picture)
  for (const f of files) { const s = scoreOf(f, folder); if (s > bs) { bs = s; best = f; } }
  return best;
}
function findAbout(folder: string): string {
  for (const f of ["CLAUDE.md", "README.md", "docs/brief.md"]) {
    let t = "";
    try { t = readFileSync(join(folder, f), "utf8"); } catch { continue; }
    const paras = t.replace(/<[^>]+>/g, "").split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith("#") && !x.startsWith("```") && !x.startsWith("|") && !x.startsWith("- ") && !x.startsWith(">"));
    if (!paras.length) continue;
    const p = paras[0].replace(/\s+/g, " ").replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    // its first sentence or two, up to about 220 letters
    let out = "";
    for (const s of p.split(/(?<=[.!?。])\s+/)) { if (out && (out + " " + s).length > 220) break; out = out ? out + " " + s : s; }
    return out.length > 240 ? out.slice(0, 237).trimEnd() + "…" : out;
  }
  return "";
}
function infoOf(e: ShelfEntry) {
  let at = 0;
  try { at = statSync(e.folder).mtimeMs; } catch {}
  const c = cache.get(e.folder);
  if (c && c.at === at) return c;
  const icon = existsSync(e.folder) ? findIcon(e.folder) : null;
  let same = "";
  try { if (icon && !icon.endsWith(".icon")) same = String(Bun.hash(readFileSync(icon))); else if (icon) same = icon; } catch {}
  const info = { about: findAbout(e.folder), icon, same, at };
  cache.set(e.folder, info);
  return info;
}

/** the icon each one shows: its own, unless an older folder on the shelf shows the very same picture (an open
 *  twin of a project, made later, can have its icon): then its initial, so two plates never look alike (FUN-200) */
const born = (f: string) => { try { return statSync(f).birthtimeMs; } catch { return Infinity; } };
function iconsShown(): Map<string, string | null> {
  const out = new Map<string, string | null>(), seen = new Set<string>();
  for (const e of [...read()].sort((a, b) => born(a.folder) - born(b.folder))) {
    const i = infoOf(e);
    if (i.icon && i.same && seen.has(i.same)) { out.set(e.id, null); continue; }
    if (i.same) seen.add(i.same);
    out.set(e.id, i.icon);
  }
  return out;
}
export function shelfNow(): ShelfItem[] {
  const shown = iconsShown();
  return read().map((e) => {
    const i = infoOf(e), sites = [...new Set([...(e.site ? [e.site] : []), ...sitesFor(e.folder)])];
    return { id: e.id, name: e.name, folder: e.folder, about: e.about ?? i.about, icon: !!shown.get(e.id), ...(sites.length ? { sites } : {}) };
  });
}

// ---------- an icon, as a picture the page can draw ----------
const TYPES: Record<string, string> = { png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
/** Icon Composer's .icon: its fill, and its layers' pictures one over the other (the first group in front) */
function composed(dir: string): string | null {
  try {
    const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8"));
    const m = String(j.fill?.solid ?? "").match(/srgb:([\d.]+),([\d.]+),([\d.]+)/);
    const fill = m ? `rgb(${[m[1], m[2], m[3]].map((v) => Math.round(Number(v) * 255)).join(",")})` : "#ffffff";
    const layers: string[] = [];
    for (const g of [...(j.groups ?? [])].reverse()) for (const l of [...(g.layers ?? [])].reverse()) {
      const name = l["image-name-specializations"]?.find((x: any) => !x.appearance)?.value ?? l["image-name"];
      if (!name) continue;
      const f = join(dir, "Assets", name), ext = name.split(".").pop()!.toLowerCase();
      if (!existsSync(f) || !TYPES[ext]) continue;
      layers.push(`<image href="data:${TYPES[ext]};base64,${readFileSync(f).toString("base64")}" x="0" y="0" width="1024" height="1024"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><rect width="1024" height="1024" fill="${fill}"/>${layers.join("")}</svg>`;
  } catch { return null; }
}
export function shelfIcon(id: string): Response | null {
  const e = read().find((x) => x.id === id);
  if (!e) return null;
  return iconFile(iconsShown().get(e.id) ?? null);
}
/** a folder's own icon, found as the shelf's are, for a project not on the shelf (FUN-225): its path, or null */
export function folderIcon(folder: string): string | null {
  const i = infoOf({ id: "", name: "", folder });
  return i.icon && !i.icon.endsWith(".appiconset") ? i.icon : null;
}
/** a found icon, as a picture the page can draw */
export function iconFile(icon: string | null): Response | null {
  if (!icon) return null;
  const headers = { "cache-control": "no-cache" };
  if (icon.endsWith(".icon")) { const s = composed(icon); return s ? new Response(s, { headers: { ...headers, "content-type": "image/svg+xml" } }) : null; }
  if (icon.endsWith(".appiconset")) return null;
  const ext = icon.split(".").pop()!.toLowerCase();
  if (!TYPES[ext]) return null;
  return new Response(Bun.file(icon), { headers: { ...headers, "content-type": TYPES[ext] } });
}

// ---------- changing the list (`wohn shelf add|rm`) ----------
export function shelfAdd(folder: string, name?: string, about?: string): { ok: true; item: ShelfEntry } | { error: string } {
  const f = expand(folder.trim()).replace(/\/+$/, "");
  if (!f.startsWith("/")) return { error: "give its folder as a full path (or ~/…)" };
  if (!existsSync(f) || !statSync(f).isDirectory()) return { error: `no folder at ${f}` };
  const nm = (name?.trim() || basename(f)).slice(0, 40);
  const list = read();
  const id = idOf(nm);
  const at = list.findIndex((x) => x.id === id || x.folder === f);
  const item: ShelfEntry = { id, name: nm, folder: f, ...(about?.trim() ? { about: about.trim().slice(0, 300) } : {}) };
  if (at >= 0) list[at] = item;
  else { if (list.length >= SHELF_MAX) return { error: `the shelf holds ${SHELF_MAX}: take one off first` }; list.push(item); }
  write(list);
  return { ok: true, item };
}
/** where the shelf's + looks: the folder Wohn's own folder sits in, wherever it was cloned, home as ~ */
export const shelfRoot = () => (process.env.HOME && P.startsWith(process.env.HOME) ? `~${P.slice(process.env.HOME.length)}` : P);
/** the folders in the folder Wohn sits in (its own repo's parent) not on the shelf yet, for its + (FUN-192): a name to start from, and what it is */
export function shelfFolders(): { folder: string; name: string; about: string }[] {
  const on = new Set(read().map((x) => x.folder));
  let names: string[] = [];
  try { names = readdirSync(P); } catch { return []; }
  const out: { folder: string; name: string; about: string }[] = [];
  for (const n of names.sort((a, b) => a.localeCompare(b))) {
    const f = join(P, n);
    if (n.startsWith(".") || on.has(f)) continue;
    try { if (!statSync(f).isDirectory()) continue; } catch { continue; }
    const name = /[A-Z]/.test(n) ? n : n.split(/[-_]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    out.push({ folder: f, name: name.slice(0, 40), about: findAbout(f) });
  }
  return out;
}
export function shelfRemove(which: string): { ok: true } | { error: string } {
  const list = read(), w = which.trim().toLowerCase();
  const at = list.findIndex((x) => x.id === idOf(which) || x.name.toLowerCase() === w || x.folder === expand(which.trim()).replace(/\/+$/, ""));
  if (at < 0) return { error: `nothing called ${which} on the shelf` };
  list.splice(at, 1);
  write(list);
  return { ok: true };
}
