// The Playground (FUN-262): things to try, kept in a repo of their own (funclosure/wohn-playground unless the room's
// setup says another, or none: `wohn setup playground`). Wohn knows only where to look: what's in it, how each runs and
// what each needs come from the repo's playground.json. Nothing about any one of them lives here.
//
// In the room: a row of lighter plates on the shelf, each one's card with what it needs (checked on this Mac; Wohn
// installs nothing) and Try. Try clones the repo once (into ~/Wohn/playground, asked), sets the one tried to run in its
// session's Play tab, starts a session in its folder to keep the person company, and for a page, puts up a slip to open it.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

export const PLAYGROUND_DEFAULT = "funclosure/wohn-playground";
export interface PlayNeed { what: string; check?: string[]; min?: string; os?: string; how?: string; optional?: boolean }
export interface PlayEntry { id: string; name: string; about: string; folder: string; kind: "terminal" | "web"; run: string; url?: string; needs: PlayNeed[] }
export interface PlayNeedNow extends PlayNeed { ok: boolean | null; found?: string }   // (null: not checked yet)
export interface PlayNow {
  source: string | null;                // where it's read from; null: the room has none
  dir: string | null;                   // where it was cloned, once it was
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
export const cloneUrl = (s: string) => (/^[\w.-]+\/[\w.-]+$/.test(s) ? `https://github.com/${s}.git` : expand(s));

// ---------- the list ----------
function cleanEntries(raw: any): PlayEntry[] {
  const list: any[] = Array.isArray(raw?.entries) ? raw.entries : Array.isArray(raw) ? raw : [];
  const out: PlayEntry[] = [];
  for (const e of list) {
    const str = (v: unknown, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const id = str(e?.id, 40), folder = str(e?.folder, 120), run = str(e?.run, 300);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !folder || folder.includes("..") || isAbsolute(folder) || !run) continue;
    const kind = e?.kind === "web" ? "web" : "terminal";
    const url = str(e?.url, 300);
    const needs: PlayNeed[] = (Array.isArray(e?.needs) ? e.needs : []).slice(0, 8).flatMap((n: any) => {
      const what = str(n?.what, 120);
      if (!what) return [];
      const check = Array.isArray(n?.check) && n.check.length && n.check.every((a: unknown) => typeof a === "string") ? n.check.slice(0, 6) : undefined;
      return [{ what, ...(check ? { check } : {}), ...(str(n?.min, 20) ? { min: str(n.min, 20) } : {}), ...(str(n?.os, 20) ? { os: str(n.os, 20) } : {}),
        ...(str(n?.how, 200) ? { how: str(n.how, 200) } : {}), ...(n?.optional ? { optional: true } : {}) }];
    });
    if (!out.some((x) => x.id === id)) out.push({ id, name: str(e?.name, 60) || id, about: str(e?.about, 300), folder, kind, run, ...(kind === "web" && /^https?:\/\//.test(url) ? { url } : {}), needs });
  }
  return out.slice(0, 24);
}

let fetched: { source: string; at: number; entries: PlayEntry[] | null; error?: string } | null = null;
/** the list as it stands: from the clone, once there is one; else from where the room's setup points */
async function entriesOf(source: string, dir: string | null): Promise<{ entries: PlayEntry[]; error?: string }> {
  const fromFile = (f: string) => { try { return { entries: cleanEntries(JSON.parse(readFileSync(f, "utf8"))) }; } catch (e) { return { entries: [], error: `${f} doesn't read (${(e as Error).message})` }; } };
  if (dir && existsSync(join(dir, "playground.json"))) return fromFile(join(dir, "playground.json"));
  if (isFolder(source)) return existsSync(join(expand(source), "playground.json")) ? fromFile(join(expand(source), "playground.json")) : { entries: [], error: `no playground.json in ${source}` };
  // (on GitHub: its playground.json read from there, once an hour; it has to be public)
  if (fetched && fetched.source === source && Date.now() - fetched.at < 3_600_000) return { entries: fetched.entries ?? [], ...(fetched.error ? { error: fetched.error } : {}) };
  const m = /^([\w.-]+)\/([\w.-]+)$/.exec(source) ?? /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(source);
  if (!m) return { entries: [], error: "it can only be read once it's cloned (Try clones it)" };
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/playground.json`, { signal: AbortSignal.timeout(6000) });
    fetched = r.ok ? { source, at: Date.now(), entries: cleanEntries(await r.json()) }
      : { source, at: Date.now(), entries: null, error: r.status === 404 ? `${m[1]}/${m[2]} has no playground.json that can be read (is it public?)` : `GitHub said ${r.status}` };
  } catch (e) { fetched = { source, at: Date.now() - 3_000_000, entries: null, error: `couldn't reach GitHub (${(e as Error).message})` }; }
  return { entries: fetched.entries ?? [], ...(fetched.error ? { error: fetched.error } : {}) };
}

// ---------- what each needs, checked on this Mac (never installed) ----------
const checked = new Map<string, { at: number; ok: boolean; found?: string }>();
const versionOf = (s: string) => /(\d+)\.(\d+)(?:\.(\d+))?/.exec(s)?.slice(1).map((x) => Number(x ?? 0)) ?? null;
const atLeast = (have: number[], want: number[]) => { for (let i = 0; i < 3; i++) { const a = have[i] ?? 0, b = want[i] ?? 0; if (a !== b) return a > b; } return true; };
async function checkNeed(n: PlayNeed): Promise<{ ok: boolean; found?: string }> {
  if (n.os && n.os !== process.platform) return { ok: false };
  if (!n.check) return { ok: true };
  const key = JSON.stringify([n.check, n.min ?? ""]), c = checked.get(key);
  if (c && Date.now() - c.at < 600_000) return c;
  let r: { ok: boolean; found?: string };
  try {
    const p = Bun.spawn(n.check, { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
    const t = setTimeout(() => p.kill(), 5000);
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    const code = await p.exited; clearTimeout(t);
    const v = versionOf(out + "\n" + err), found = v ? v.join(".").replace(/\.0$/, "") : undefined;
    r = { ok: code === 0 && (!n.min || (!!v && atLeast(v, versionOf(n.min) ?? [0]))), ...(found ? { found } : {}) };
  } catch { r = { ok: false }; }
  checked.set(key, { at: Date.now(), ...r });
  return r;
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
    const { entries, error } = await entriesOf(src, d);
    next = {
      source: src, dir: d, ...(error ? { error } : {}),
      entries: await Promise.all(entries.map(async (e) => {
        const needs = await Promise.all(e.needs.map(async (n) => ({ ...n, ...(await checkNeed(n)) })));
        const path = d ? join(d, e.folder) : null;
        return { ...e, needs, ready: needs.every((n) => n.ok || n.optional), path, tried: false };   // (tried: the room knows, by its runs)
      })),
    };
  }
  if (JSON.stringify(next) !== JSON.stringify(last)) { last = next; onChange(); }
}
/** a folder for the clone: ~ expanded, absolute */
export const cloneDir = (d: string) => resolve(expand(d.trim() || "~/Wohn/playground"));
