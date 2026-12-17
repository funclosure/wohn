// Pictures inline in the chat (FUN-256), for every agent. A tool step that read, viewed or wrote a picture (`file`, set
// by each agent's translator: Claude Code's Read and Write, Codex's View image, Pi's read and write) shows it under its
// line; a picture named in a reply (a path alone on its line, in backticks, or as ![](path)) shows under the reply.
// /api/picture?path= serves only the pictures met here: an image type, a file that's there, and for a reply's path,
// one under the session's folder or the room's pictures. Nothing else on the disk can be asked for by its path.
import { statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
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
  for (const it of read.items) {
    if (it.who === "tool" && it.shows) { const c = cardsOf(it, s.key, used); if (c.length) it.cards = c; delete it.shows; }
    if (it.who === "tool" && it.file) {
      const p = fullPath(it.file, s.cwd);
      if (isPicture(p)) { allow(p); it.pics = [urlOf(s.key, p)]; }
      delete it.file;
    } else if (it.who === "agent" && /\.(png|jpe?g|gif|webp)/i.test(it.text)) {
      const ps = namedIn(it.text).map((x) => fullPath(x, s.cwd))
        .filter((p) => (under(p, s.cwd) || under(p, `${WOHN_HOME}/pictures`)) && isPicture(p)).slice(0, PER_REPLY);
      if (ps.length) { ps.forEach(allow); it.pics = [...(it.pics ?? []), ...ps.map((p) => urlOf(s.key, p))]; }
    }
  }
  return read;
}

/** a picture met in a conversation, for /api/picture?path= (null for any other path) */
export const pictureAt = (p: string | null) => (p && allowed.has(p) && isPicture(p) ? Bun.file(p) : null);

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
