// A session's status line, as the person's own statusLine command printed it for it (FUN-219; server/statusline.ts):
// its words in their colours. A run of block characters (█ ░ ▓ ▒) is drawn as a bar of cells, since not every font
// has them; the command's " | " between parts reads as the room's " · ".
import type { StatusLine } from "../api.ts";
import { el } from "./common.ts";
import "./statusline.css";

const BAR = /[█▓▒░]{3,}/g;
export function statusLineEl(sl: StatusLine | undefined | null, cls = "") {
  const box = el("span", "sl " + cls);
  if (!sl) return box;
  box.title = sl.segs.map((s) => s.t).join("") + (sl.own ? "  (Wohn's own: there's no statusLine command)" : "");
  box.dataset.level = sl.level;
  for (const s of sl.segs) {
    if (/^\s*\|\s*$/.test(s.t)) { box.append(el("span", "sl-sep", " · ")); continue; }
    let at = 0;
    for (const m of s.t.matchAll(BAR)) {
      if (m.index! > at) box.append(part(s.t.slice(at, m.index), s));
      box.append(bar(m[0], s.c));
      at = m.index! + m[0].length;
    }
    if (at < s.t.length) box.append(part(s.t.slice(at), s));
  }
  return box;
}
function part(t: string, s: StatusLine["segs"][number]) {
  const p = el("span", s.b ? "sl-b" : "", t);
  if (s.c) p.style.color = s.c;
  return p;
}
function bar(cells: string, c?: string) {
  const b = el("span", "sl-bar");
  b.setAttribute("aria-hidden", "true");
  if (c) b.style.setProperty("--c", c);
  for (const ch of cells) b.append(el("i", ch === "░" ? "" : ch === "█" ? "on" : "half"));
  return b;
}
/** in text already shown (a bubble, the chat card): runs of block characters drawn as bars, so they never show as boxes
 *  in a font without them */
export function drawBars(root: HTMLElement) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hits: Text[] = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/[█▓▒░]{3,}/.test(n.nodeValue ?? "")) hits.push(n as Text);
  for (const t of hits) {
    const s = t.nodeValue!, out: (string | HTMLElement)[] = [];
    let at = 0;
    for (const m of s.matchAll(BAR)) { out.push(s.slice(at, m.index)); out.push(bar(m[0])); at = m.index! + m[0].length; }
    out.push(s.slice(at));
    t.replaceWith(...out.filter((x) => x !== ""));
  }
}
