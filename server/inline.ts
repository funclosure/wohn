// Pictures inline in the chat (FUN-256), for every agent. A tool step that read, viewed or wrote a picture (`file`, set
// by each agent's translator: Claude Code's Read and Write, Codex's View image, Pi's read and write) shows it under its
// line; a picture named in a reply (a path alone on its line, in backticks, or as ![](path)) shows under the reply.
// /api/picture?path= serves only the pictures met here: an image type, a file that's there, and for a reply's path,
// one under the session's folder or the room's pictures. Nothing else on the disk can be asked for by its path.
// FUN-275: also the folders agents save to (their temp folders: Claude Code's /tmp/claude-<uid>/…/scratchpad, a
// background job's ~/.claude/jobs/<id>/tmp, $TMPDIR, Codex's and Pi's), with symlinks resolved first and only files of
// the person's own there; and any picture a tool step of the same conversation read or wrote. A picture from outside
// the room is kept (pictures/kept/), so it still shows once its temp folder is cleaned; one that's gone says so.
import { statSync, realpathSync, existsSync, mkdirSync, copyFileSync, readdirSync, unlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import { WOHN_HOME, getWorld } from "./world.ts";
import { IMAGE_FILE, type Said, type ShownCard } from "./agents/claude/transcript.ts";

const MAX_BYTES = 40 * 1024 * 1024, KEEP = 4000, PER_REPLY = 6;
const allowed = new Set<string>();                     // (the newest last; the oldest go past KEEP)

/** a path as the agent wrote it → an absolute one: ~ is the home folder, a relative path is from the session's folder */
export function fullPath(p: string, cwd: string): string {
  const t = p.trim().replace(/^~(?=\/|$)/, homedir());
  return isAbsolute(t) ? resolve(t) : resolve(cwd, t);
}
const isPicture = (p: string) => {
  if (!IMAGE_FILE.test(p)) return false;
  try { const st = statSync(p); return st.isFile() && st.size > 0 && st.size <= MAX_BYTES; } catch { return false; }
};
const under = (p: string, dir: string) => { const d = resolve(dir); return p === d || p.startsWith(d.endsWith("/") ? d : d + "/"); };
const real = (p: string) => { try { return realpathSync(p); } catch { return null; } };

// ---------- the agents' temp folders (FUN-275) ----------
const UID = process.getuid?.() ?? -1;
/** whether a picture (its real path) is in a folder agents save to, and the person's own */
export function inTempFolder(p: string): boolean {
  const roots = [real(tmpdir()), real(process.env.TMPDIR ?? ""), ...["/tmp", "/private/tmp"].map(real)].filter((x): x is string => !!x);
  const home = real(homedir()) ?? homedir();
  const ok =
    // (Claude Code's /tmp/claude-<uid>/…, Codex's and Pi's folders of their own in /tmp)
    roots.some((r) => under(p, r) && (r === real(tmpdir()) || r === real(process.env.TMPDIR ?? "") || /^(claude|codex|pi)[-_.]/i.test(p.slice(r.length + 1).split("/")[0] ?? ""))) ||
    // (a background job's own folder: ~/.claude/jobs/<id>/tmp)
    /^\.claude\/jobs\/[^/]+\/tmp\//.test(p.startsWith(home + "/") ? p.slice(home.length + 1) : "");
  if (!ok) return false;
  try { return UID < 0 || statSync(p).uid === UID; } catch { return false; }
}

// ---------- what a conversation's own tool steps read or wrote (FUN-275), by session ----------
const touched = new Map<string, Set<string>>();
function touch(key: string, p: string) {
  let t = touched.get(key);
  if (!t) { t = new Set(); touched.set(key, t); if (touched.size > 300) touched.delete(touched.keys().next().value!); }
  t.add(p); if (t.size > 2000) t.delete(t.values().next().value!);
}

// ---------- kept copies (FUN-275): pictures/kept/<hash of its path>.<ext>, 400 MB at most, the oldest go first ----------
// (WOHN_KEPT: another folder for them, for tests, so a test never writes into a real room)
const keptDir = () => process.env.WOHN_KEPT || `${WOHN_HOME}/pictures/kept`, KEPT_MAX = 400 * 1024 * 1024;
export const keptOf = (p: string) => `${keptDir()}/${createHash("sha1").update(p).digest("hex").slice(0, 20)}${extname(p).toLowerCase()}`;
let keptChecked = 0;
function keep(p: string) {
  const k = keptOf(p), KEPT = keptDir();
  try {
    const st = statSync(p), ks = existsSync(k) ? statSync(k) : null;
    if (ks && ks.mtimeMs >= st.mtimeMs && ks.size === st.size) return;
    mkdirSync(KEPT, { recursive: true });
    copyFileSync(p, k);
  } catch { return; }
  if (Date.now() - keptChecked < 60_000) return;
  keptChecked = Date.now();
  try {
    const all = readdirSync(KEPT).map((n) => { const f = `${KEPT}/${n}`, s = statSync(f); return { f, size: s.size, at: s.mtimeMs }; }).sort((a, b) => a.at - b.at);
    let total = all.reduce((n, x) => n + x.size, 0);
    for (const x of all) { if (total <= KEPT_MAX) break; try { unlinkSync(x.f); total -= x.size; } catch {} }
  } catch {}
}
/** the picture to serve for a path met in a conversation: itself (its real file), while it's there; else its kept copy */
const servable = (p: string) => { const r = real(p); return r && isPicture(r) ? r : isPicture(keptOf(p)) ? keptOf(p) : null; };
function allow(p: string) {
  allowed.delete(p); allowed.add(p);
  if (allowed.size > KEEP) allowed.delete(allowed.values().next().value!);
}
const urlOf = (key: string, p: string) => `/api/picture?key=${encodeURIComponent(key)}&path=${encodeURIComponent(p)}`;

/** the pictures a reply names, as written: ![](path), `path`, or a path alone on its line (a list's mark allowed) */
export function namedIn(text: string): string[] {
  const out: string[] = [];
  const take = (s: string | undefined) => { const t = s?.trim().replace(/^<|>$/g, ""); if (t && IMAGE_FILE.test(t) && !/^[a-z][\w+.-]*:\/\//i.test(t)) out.push(t); };
  for (const m of text.matchAll(/!\[[^\]\n]*\]\(([^)\n]+)\)/g)) take(m[1]);
  for (const m of text.matchAll(/`([^`\n]+)`/g)) take(m[1]);
  for (const line of text.split("\n")) {
    const m = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?([~./]?[^\s`*()[\]][^`*()[\]]*?\.(?:png|jpe?g|gif|webp))\s*$/i.exec(line);
    if (m) take(m[1]);
  }
  return [...new Set(out)];
}

/** a read of a session's conversation, with its pictures made URLs the page can load (and allowed for /api/picture) */
export function withPictures<T extends { items: Said[] }>(read: T, s: { key: string; cwd: string }): T {
  const used = new Set<string>();         // (two calls side by side, written at once: each its own slip)
  // (what this read's tool steps touched, first: a reply may name a picture a step before it wrote)
  for (const it of read.items) if (it.who === "tool" && it.file) { const p = fullPath(it.file, s.cwd); touch(s.key, p); const r = real(p); if (r) touch(s.key, r); }
  const own = touched.get(s.key);
  for (const it of read.items) {
    if (it.who === "tool" && it.shows) { const c = cardsOf(it, s.key, used); if (c.length) it.cards = c; delete it.shows; }
    if (it.who === "tool" && it.file) {
      const p = fullPath(it.file, s.cwd);
      const r = real(p);
      if (r && isPicture(r)) { allow(p); it.pics = [urlOf(s.key, p)]; if (inTempFolder(r)) keep(p); }
      else if (!r && isPicture(keptOf(p))) { allow(p); it.pics = [urlOf(s.key, p)]; }   // (gone from its temp folder: the copy)
      delete it.file;
    } else if (it.who === "agent" && /\.(png|jpe?g|gif|webp)/i.test(it.text)) {
      const shown: string[] = [], gone: string[] = [];
      for (const x of namedIn(it.text)) {
        if (shown.length >= PER_REPLY) break;
        const p = fullPath(x, s.cwd), r = real(p);
        // (a path that's there: by where it really is, symlinks followed; one that's gone: its kept copy, if it was shown)
        const ok = r ? (under(r, real(s.cwd) ?? s.cwd) || under(r, real(`${WOHN_HOME}/pictures`) ?? `${WOHN_HOME}/pictures`) || inTempFolder(r) || !!own?.has(p) || !!own?.has(r)) && isPicture(r)
          : isPicture(keptOf(p));
        // (kept by the path it was named by, so its copy is found by that path once it's gone)
        if (ok) { shown.push(p); if (r && !under(r, real(s.cwd) ?? s.cwd) && !under(r, real(`${WOHN_HOME}/pictures`) ?? `${WOHN_HOME}/pictures`)) keep(p); }
        else if (!r) gone.push(x);
      }
      if (shown.length) { shown.forEach(allow); it.pics = [...(it.pics ?? []), ...shown.map((p) => urlOf(s.key, p))]; }
      if (gone.length) it.gone = gone.slice(0, PER_REPLY);
    }
  }
  return read;
}

/** a picture met in a conversation, for /api/picture?path= (null for any other path) */
export const pictureAt = (p: string | null) => { const f = p && allowed.has(p) ? servable(p) : null; return f ? Bun.file(f) : null; };

/** the slips a `wohn show` step made (FUN-260): this session's, in the room's log, from just before the step was written
 *  (its time is when the agent wrote the call; the slip comes as it runs) and within ten minutes, the first n of them.
 *  A later step in the same session is written after the earlier one's slips were made, so each finds its own. */
export function cardsOf(it: Said, key: string, used = new Set<string>()): ShownCard[] {
  const t = it.at ? Date.parse(it.at) : NaN;
  if (!Number.isFinite(t) || !it.shows) return [];
  return (getWorld().shownLog ?? []).filter((x) => x.by === key && x.at >= t - 3000 && x.at <= t + 600_000 && !used.has(x.id))
    .sort((a, b) => a.at - b.at).slice(0, it.shows).filter((x) => used.add(x.id))
    .map(({ id, url, title, from, at, file }) => ({ id, url, title, from, at, ...(file ? { download: `${url}?download` } : {}) }));
}
