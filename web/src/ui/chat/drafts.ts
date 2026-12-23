// What's written and not sent yet, per session (FUN-278): its words, pictures and videos. They follow the session when
// its key changes (woken, carried on on another model, renamed: the room lists its earlier keys as `was`), and are
// kept across a reload of the page. No imports, so a test can use it as it is.

export interface Draft<P, V> { text: string; pics: P[]; vids: V[] }
const some = (d: Draft<unknown, unknown> | undefined): d is Draft<unknown, unknown> => !!d && (!!d.text.trim() || d.pics.length > 0 || d.vids.length > 0);

export class Drafts<P, V> {
  private m = new Map<string, Draft<P, V>>();
  /** the draft for `key`; one an earlier key of the same session left, if it has none of its own (newest first) */
  take(key: string, was: readonly string[] = []): Draft<P, V> {
    const own = this.m.get(key);
    if (some(own)) return own;
    for (const k of was) {
      const d = this.m.get(k);
      if (k !== key && some(d)) { this.m.delete(k); this.m.set(key, d); return d; }
    }
    const d = own ?? { text: "", pics: [], vids: [] };
    this.m.set(key, d);
    return d;
  }
  /** sent: its draft is empty again */
  clear(key: string): Draft<P, V> { const d = { text: "", pics: [], vids: [] }; this.m.set(key, d); return d; }
  /** whether anything is written and not sent, anywhere */
  any(): boolean { return [...this.m.values()].some(some); }
  /** what's kept across a reload: the drafts with something in them, each as `keep` makes it (null: not kept) */
  out(keep: (d: Draft<P, V>) => Draft<P, V> | null): Record<string, Draft<P, V>> {
    const o: Record<string, Draft<P, V>> = {};
    for (const [k, d] of this.m) if (some(d)) { const x = keep(d); if (x) o[k] = x; }
    return o;
  }
  /** each draft, by its key */
  each(f: (key: string, d: Draft<P, V>) => void) { for (const [k, d] of this.m) f(k, d); }
  /** back from a reload */
  in(o: Record<string, Draft<P, V>> | null | undefined) {
    for (const [k, d] of Object.entries(o ?? {})) if (d && typeof d.text === "string") this.m.set(k, { text: d.text, pics: Array.isArray(d.pics) ? d.pics : [], vids: Array.isArray(d.vids) ? d.vids : [] });
  }
}
