// What you pasted, as Claude Code marks it in your message: <pasted_content id="a3eb">…</pasted_content> (the closing
// tag may be cut off with the rest). Shown as a quiet "pasted" chip and a quote of it, never the tags (FUN-229; the person,
// of their message in the side chat: "here is weir").
import { el } from "../common.ts";

export interface Part { text: string; pasted?: true }
// (typed into Claude Code rather than pasted, a tag comes with a backslash in it: <\pasted_content>)
const PASTE = /(?:^|\n)?(?:>\s*)?<\\?pasted_content\b[^>]*>([\s\S]*?)(?:<\\?\/pasted_content>|$)/g;
/** your words and what you pasted, in order */
export function pasteParts(text: string): Part[] {
  if (!/<\\?pasted_content/.test(text)) return [{ text }];
  const out: Part[] = [];
  let at = 0;
  for (const m of text.matchAll(PASTE)) {
    const before = text.slice(at, m.index).trim();
    if (before) out.push({ text: before });
    const p = m[1].trim();
    if (p) out.push({ text: p, pasted: true });
    at = m.index! + m[0].length;
  }
  const rest = text.slice(at).replace(/<\\?\/pasted_content>/g, "").trim();
  if (rest) out.push({ text: rest });
  return out;
}
/** a pasted part: the chip, then the start of it, quoted (max characters of it) */
export function pastedEl(text: string, max: number, cls = "pasted"): HTMLElement {
  const q = el("span", cls);
  const t = text.replace(/\s+/g, " ");
  q.append(el("span", "pasted-chip", "pasted"), el("span", "pasted-q", t.length > max ? t.slice(0, max - 1) + "…" : t));
  return q;
}
