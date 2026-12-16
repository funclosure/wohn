// Who started whom (FUN-229: "can we have a better sense of which is sub sessions?"). A session started by
// another (`wohn new` from inside it, or `wohn parent`) carries `parent`; the lists put it under that one, a step in,
// and past three a parent's children fold to "N more" until opened. On the desk nothing joins them: the ⌥ line on a
// tag says "from Wohn", and a window's head "Wohn › my-app".
import type { Session } from "../api.ts";

/** its parent, when that one is in `all` (and following parents never comes back round to it) */
export function parentIn(s: Session, all: Session[]): Session | null {
  const by = new Map(all.map((x) => [x.key, x]));
  const up = (x: Session) => (x.parent?.key ? by.get(x.parent.key) ?? null : null);
  const p = up(s), seen = new Set([s.key]);
  for (let q = p; q; q = up(q)) { if (seen.has(q.key)) return null; seen.add(q.key); }
  return p;
}

export type Nested = { s: Session; depth: number } | { more: number; of: string; depth: number };
const FOLD = 3;
const opened = new Set<string>();
/** show all of a parent's children */
export function unfold(key: string) { opened.add(key); }
/** `list` as given (sorted as wanted), each child after its parent and a step in, when its parent is in the list too;
 *  more than four children: the first three, then how many more */
export function nest(list: Session[], all: Session[] = list): Nested[] {
  const there = new Set(list.map((s) => s.key)), kids = new Map<string, Session[]>(), roots: Session[] = [];
  for (const s of list) {
    const p = parentIn(s, all);
    if (p && there.has(p.key)) { if (!kids.has(p.key)) kids.set(p.key, []); kids.get(p.key)!.push(s); }
    else roots.push(s);
  }
  const out: Nested[] = [];
  const walk = (s: Session, depth: number) => {
    out.push({ s, depth });
    const ks = kids.get(s.key) ?? [];
    const shown = opened.has(s.key) || ks.length <= FOLD + 1 ? ks : ks.slice(0, FOLD);
    for (const k of shown) walk(k, depth + 1);
    if (shown.length < ks.length) out.push({ more: ks.length - shown.length, of: s.key, depth: depth + 1 });
  };
  for (const r of roots) walk(r, 0);
  return out;
}
