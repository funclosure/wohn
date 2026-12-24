// The Playground (FUN-262): things to try, each a repo of its own, listed in an index, the playground.json of
// funclosure/wohn-playground (or another the room's setup names, a folder while testing, or none: `wohn setup
// playground`). Wohn knows only where to look: what each is, where it lives, how it runs and what it needs come from
// the index. Nothing about any one of them lives here.
//
// In the room: a row of lighter plates on the shelf, each one's card with what it needs (checked on this Mac; Wohn
// installs nothing) and Try. Try clones that one's repo into a folder of its own under ~/Wohn/playground (where, asked
// the first time), sets it to run in its session's Play tab, starts a session there to keep the person company, and for
// a page, puts up a slip to open it.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

export const PLAYGROUND_DEFAULT = "funclosure/wohn-playground";
// tool: a tool Wohn knows how to check (TOOLS); the index names it, never a command (FUN-277)
export interface PlayNeed { what: string; tool?: string; min?: string; os?: string; how?: string; optional?: boolean }
// repo: where it's cloned from (owner/name on GitHub, a git address, or a folder); folder: where in it it runs ("" its top)
export interface PlayEntry { id: string; name: string; about: string; repo: string; folder: string; kind: "terminal" | "web"; run: string; url?: string; needs: PlayNeed[] }
export interface PlayNeedNow extends PlayNeed { ok: boolean | null; found?: string }   // (null: not checked yet)
export interface PlayNow {
  source: string | null;                // where it's read from; null: the room has none
  dir: string | null;                   // the folder the things tried go under (each in <dir>/<its id>), once one was
  error?: string;                       // why there's no list
  entries: (Omit<PlayEntry, "needs"> & { needs: PlayNeedNow[]; ready: boolean; path: string | null; tried: boolean })[];
}

const expand = (p: string) => p.replace(/^~(?=\/|$)/, homedir());
/** what `wohn setup playground` takes: owner/name on GitHub, a git address, a folder, or none */
export function cleanPlaygroundSource(v: unknown): string | undefined {
  const t = typeof v === "string" ? v.trim() : "";
  if (t === "none" || /^[\w.-]+\/[\w.-]+$/.test(t) || /^(https:\/\/|git@)[^\s]+$/.test(t) || /^(~|\/)/.test(t)) return t.slice(0, 300);
  return undefined;
}
const isFolder = (s: string) => /^(~|\/)/.test(s);
/** where to clone it from */
/** git, awaited, not blocking the server while it fetches (FUN-308: Try ran it with spawnSync, and the room answered
 *  no one until a clone was done), and given up after a time (WOHN_GIT_MS, 2 minutes; git clone takes its half-made
 *  copy away when it's stopped). It never asks for a password: a repo that wants one fails at once. */
export const GIT_MS = Number(process.env.WOHN_GIT_MS) || 120_000;
export async function git(args: string[], ms = GIT_MS): Promise<{ code: number; out: string; err: string; late: boolean }> {
  const p = Bun.spawn(["git", ...args], { stdout: "pipe", stderr: "pipe", stdin: "ignore", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  let late = false, hard: ReturnType<typeof setTimeout> | undefined;
  const limit = setTimeout(() => { late = true; p.kill("SIGTERM"); hard = setTimeout(() => p.kill("SIGKILL"), 5000); }, ms);
  const all = Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  // (once stopped, what it wrote is not waited for: a helper of its own may hold the pipes a while longer)
  const r = await Promise.race([all, p.exited.then(() => (late ? null : all))]);
  clearTimeout(limit);
  if (!r) { await p.exited; clearTimeout(hard); return { code: p.exitCode ?? 1, out: "", err: `took longer than ${Math.round(ms / 1000)} s, so it was stopped`, late }; }
  clearTimeout(hard);
  const [out, err, code] = r;
  return { code, out, err, late };
}

export const cloneUrl = (s: string) => (/^[\w.-]+\/[\w.-]+$/.test(s) ? `https://github.com/${s}.git` : expand(s));

// ---------- the list ----------
function cleanEntries(raw: any): PlayEntry[] {
  const list: any[] = Array.isArray(raw?.entries) ? raw.entries : Array.isArray(raw) ? raw : [];
  const out: PlayEntry[] = [];
  for (const e of list) {
    const str = (v: unknown, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    // (its folder, inside its own copy: no ".." anywhere in it, checked before "./" and a trailing "/" are tidied away)
    const rawFolder = str(e?.folder, 120), folder = rawFolder.replace(/^(\.\/)+/, "").replace(/\/+$/, "").replace(/^\.$/, "");
    const id = str(e?.id, 40), run = str(e?.run, 300), repo = cleanPlaygroundSource(e?.repo);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !repo || repo === "none" || rawFolder.split("/").includes("..") || isAbsolute(rawFolder) || !run) continue;
    const kind = e?.kind === "web" ? "web" : "terminal";
    const url = str(e?.url, 300);
    const needs: PlayNeed[] = (Array.isArray(e?.needs) ? e.needs : []).slice(0, 8).flatMap((n: any) => {
      const what = str(n?.what, 120);
      if (!what) return [];
      // (the tool it names: `tool`, or the first word of an older index's `check`; nothing of it is run but Wohn's own check)
      const tool = str(n?.tool, 40) || (Array.isArray(n?.check) && typeof n.check[0] === "string" ? str(n.check[0], 40) : "");
      return [{ what, ...(tool ? { tool } : {}), ...(str(n?.min, 20) ? { min: str(n.min, 20) } : {}), ...(str(n?.os, 20) ? { os: str(n.os, 20) } : {}),
        ...(str(n?.how, 200) ? { how: str(n.how, 200) } : {}), ...(n?.optional ? { optional: true } : {}) }];
    });
    if (!out.some((x) => x.id === id)) out.push({ id, name: str(e?.name, 60) || id, about: str(e?.about, 300), repo, folder, kind, run, ...(kind === "web" && /^https?:\/\//.test(url) ? { url } : {}), needs });
  }
  return out.slice(0, 24);
}

let fetched: { source: string; at: number; entries: PlayEntry[] | null; error?: string } | null = null;
/** the index, from where the room's setup points: a folder's playground.json, or a GitHub repo's (read from there) */
async function entriesOf(source: string): Promise<{ entries: PlayEntry[]; error?: string }> {
  const fromFile = (f: string) => { try { return { entries: cleanEntries(JSON.parse(readFileSync(f, "utf8"))) }; } catch (e) { return { entries: [], error: `${f} doesn't read (${(e as Error).message})` }; } };
  if (isFolder(source)) return existsSync(join(expand(source), "playground.json")) ? fromFile(join(expand(source), "playground.json")) : { entries: [], error: `no playground.json in ${source}` };
  // (on GitHub: its playground.json read from there, once an hour; it has to be public)
  if (fetched && fetched.source === source && Date.now() - fetched.at < 3_600_000) return { entries: fetched.entries ?? [], ...(fetched.error ? { error: fetched.error } : {}) };
  const m = /^([\w.-]+)\/([\w.-]+)$/.exec(source) ?? /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(source);
  if (!m) return { entries: [], error: `the index is read from GitHub (owner/name) or a folder, not ${source}` };
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/playground.json`, { signal: AbortSignal.timeout(6000) });
    // (one that can't be read is asked again in two minutes, not an hour: it may just have been made public)
    fetched = r.ok ? { source, at: Date.now(), entries: cleanEntries(await r.json()) }
      : { source, at: Date.now() - 3_480_000, entries: null, error: r.status === 404 ? `${m[1]}/${m[2]} has no playground.json that can be read (is it public?)` : `GitHub said ${r.status}` };
  } catch (e) { fetched = { source, at: Date.now() - 3_480_000, entries: null, error: `couldn't reach GitHub (${(e as Error).message})` }; }
  return { entries: fetched.entries ?? [], ...(fetched.error ? { error: fetched.error } : {}) };
}

// ---------- what each needs, checked on this Mac (never installed) ----------
const checked = new Map<string, { at: number; ok: boolean; found?: string }>();
const versionOf = (s: string) => /(\d+)\.(\d+)(?:\.(\d+))?/.exec(s)?.slice(1).map((x) => Number(x ?? 0)) ?? null;
/** a `min` as written: "0.12", "22.0", or a bare "22" */
const minOf = (s: string) => versionOf(s) ?? (/^\d+$/.test(s.trim()) ? [Number(s), 0, 0] : null);
const atLeast = (have: number[], want: number[]) => { for (let i = 0; i < 3; i++) { const a = have[i] ?? 0, b = want[i] ?? 0; if (a !== b) return a > b; } return true; };
// The tools Wohn knows how to check, and how (FUN-277): the index only names one. Any other: "not checked" (ok null).
export const TOOLS: Record<string, string[]> = {
  nvim: ["nvim", "--version"], vim: ["vim", "--version"], node: ["node", "--version"], npm: ["npm", "--version"],
  pnpm: ["pnpm", "--version"], bun: ["bun", "--version"], deno: ["deno", "--version"], python3: ["python3", "--version"],
  uv: ["uv", "--version"], swift: ["swift", "--version"], swiftc: ["swiftc", "--version"], swiftlint: ["swiftlint", "version"],
  xcodebuild: ["xcodebuild", "-version"], git: ["git", "--version"], gh: ["gh", "--version"], go: ["go", "version"],
  ruby: ["ruby", "--version"], rustc: ["rustc", "--version"], cargo: ["cargo", "--version"], java: ["java", "-version"],
  ffmpeg: ["ffmpeg", "-version"], brew: ["brew", "--version"], tmux: ["tmux", "-V"], lua: ["lua", "-v"],
  claude: ["claude", "--version"], codex: ["codex", "--version"], pi: ["pi", "--version"],
};
async function checkNeed(n: PlayNeed): Promise<{ ok: boolean | null; found?: string }> {
  if (n.os && n.os !== process.platform) return { ok: false };
  if (!n.tool) return n.os ? { ok: true } : { ok: null };
  const argv = TOOLS[n.tool];
  if (!argv) return { ok: null };                        // (a tool Wohn doesn't know: not checked)
  const key = JSON.stringify([argv, n.min ?? ""]), c = checked.get(key);
  if (c && Date.now() - c.at < 600_000) return c;
  let r: { ok: boolean; found?: string };
  try {
    const p = Bun.spawn(argv, { stdout: "pipe", stderr: "pipe", stdin: "ignore", env: process.env });   // (the PATH as it is now)
    const t = setTimeout(() => p.kill(), 5000);
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    const code = await p.exited; clearTimeout(t);
    const v = versionOf(out + "\n" + err), found = v ? v.join(".").replace(/\.0$/, "") : undefined;
    r = { ok: code === 0 && (!n.min || (!!v && atLeast(v, minOf(n.min) ?? [0]))), ...(found ? { found } : {}) };
  } catch { r = { ok: false }; }
  checked.set(key, { at: Date.now(), ...r });
  return r;
}

/** whether something on this Mac answers on a port */
async function inUse(port: number): Promise<boolean> {
  try { const sock = await Bun.connect({ hostname: "127.0.0.1", port, socket: { data() {}, open(sk) { sk.end(); } } }); sock.end(); return true; }
  catch { return false; }
}
/** a page's port for Try: its own, or the next free one after it (something else may have it already, as an older copy
 *  of the same game), and its address with that port. It runs with PORT set to it. null: not a page on this Mac */
export async function freePort(url: string): Promise<{ port: number; url: string } | null> {
  let u: URL; try { u = new URL(url); } catch { return null; }
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return null;
  const from = Number(u.port || (u.protocol === "https:" ? 443 : 80));
  for (let port = from; port < from + 40; port++) if (!(await inUse(port))) { u.port = String(port); return { port, url: u.toString().replace(/\/$/, url.endsWith("/") ? "/" : "") }; }
  return null;
}

let last: PlayNow = { source: null, dir: null, entries: [] };
/** the Playground as it stands now (what the room last worked out: refreshPlayground updates it) */
export const playgroundNow = () => last;
/** work it out again: the list, and what each needs; `onChange` when it's different */
export async function refreshPlayground(source: string | undefined, dir: string | null, onChange: () => void) {
  const src = source ?? PLAYGROUND_DEFAULT;
  let next: PlayNow;
  if (src === "none") next = { source: null, dir, entries: [] };
  else {
    const d = dir && existsSync(dir) ? dir : null;
    const { entries, error } = await entriesOf(src);
    next = {
      source: src, dir: d, ...(error ? { error } : {}),
      entries: await Promise.all(entries.map(async (e) => {
        const needs: PlayNeedNow[] = await Promise.all(e.needs.map(async (n) => ({ ...n, ...(await checkNeed(n)) })));
        const path = d ? join(d, e.id, e.folder) : null;
        // (ready: nothing it needs is missing; a need not checked doesn't hold it back, it shows as not checked)
        return { ...e, needs, ready: needs.every((n) => n.ok !== false || n.optional), path, tried: false };   // (tried: the room knows, by its runs)
      })),
    };
  }
  if (JSON.stringify(next) !== JSON.stringify(last)) { last = next; onChange(); }
}
/** the folder the things tried go under: ~ expanded, absolute */
export const cloneDir = (d: string) => resolve(expand(d.trim() || "~/Wohn/playground"));
/** where one is cloned: its own folder under it */
export const gameDir = (base: string, id: string) => join(base, id);
