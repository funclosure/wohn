// What a session shows you (FUN-157, 12-13: "just like the permission can shows on bttom left, can we give you
// the tool for presenting something, links or something, also stacking on the bottom left, like, Linear link, or YouTube
// link, or a page"). Claude runs `wohn show <link or file> [title]`; a slip comes up in the stack at the bottom left
// (ui/asks.ts), above the asks: where it's from (Linear, YouTube, GitHub, Claude, a file, a site), its title, who sent
// it, and Open. Open takes it to a new tab and the slip goes; × puts it away unopened. It stays until one or the other
// (the room keeps the last twelve). A file's slip has ↓, Download. The same slip shows as a card in the chat of the
// session that showed it (ui/shown-card.ts, FUN-260).
//
// URL switch for screenshots: ?shown=demo shows three made-up ones.
import "./shown.css";
import { api, type Shown } from "../api.ts";
import { el, state } from "./common.ts";
import { host } from "./asks.ts";
import { showBell } from "../sound/bell.ts";
import { renderReload } from "./reload.ts";
import { sourceOf, downloadLink } from "./shown-card.ts";

const slips = new Map<string, HTMLElement>();
const demo = new URLSearchParams(location.search).get("shown") === "demo";
const DEMO: Shown[] = [
  { id: "d1", url: "https://example.com/issues/157", title: "FUN-157 Claude shows you things: links and pages as slips", from: "Claude", at: Date.now() - 60_000 },
  { id: "d2", url: "https://www.youtube.com/watch?v=jfKfPfyJRdk", title: "lofi hip hop radio, beats to relax/study to", from: "Claude", at: Date.now() - 30_000 },
  { id: "d3", url: "/api/shown/file?id=d3", title: "view-1797092660039.png", from: "wohn-builder", at: Date.now() },
];

export function renderShown() {
  const list = demo ? DEMO : state.room?.shown ?? [];
  const keep = new Set(list.map((x) => x.id));
  for (const [id, node] of slips) if (!keep.has(id)) { slips.delete(id); go(node); }
  list.forEach((x, i) => {
    let node = slips.get(x.id);
    if (!node) { node = make(x); slips.set(x.id, node); if (primed && !demo) showBell(x.from || "Claude"); }   // one soft note (FUN-165)
    node.style.order = String(-100 + i);                 // above the asks, the newest nearest them
  });
  host.hidden = !host.querySelector(".ask:not([hidden])");
  if (state.room) primed = true;
  renderReload();
}
let primed = false;

function make(x: Shown): HTMLElement {
  const node = el("div", "ask shown");
  node.setAttribute("role", "listitem");
  const src = sourceOf(x.url);
  const row = el("div", "ask-row shown-row");
  const kind = el("span", `shown-src s-${src.tone}`, src.name);
  const title = el("b", "shown-title", x.title);
  title.title = x.title;
  const from = el("span", "ask-what shown-from", x.from);
  const open = el("a", "go", "Open");
  open.href = x.url; open.target = "_blank"; open.rel = "noopener";
  open.onclick = () => { if (!demo) setTimeout(() => done(x.id, node), 300); };
  const put = el("button", "shown-x", "×");
  put.type = "button"; put.title = "Put it away"; put.ariaLabel = "Put it away";
  put.onclick = () => done(x.id, node);
  row.append(kind, title, from, open);
  // (a file: Download too, which leaves the slip up; it stays reachable after the slip goes anyway: FUN-259)
  if (x.url.startsWith("/api/shown/file/")) { const d = downloadLink(x.url, "shown-dl"); d.textContent = "↓"; d.ariaLabel = d.title; row.append(d); }
  row.append(put);
  node.append(row);
  host.append(node);
  requestAnimationFrame(() => node.classList.add("in"));
  return node;
}
function done(id: string, node: HTMLElement) {
  go(node); slips.delete(id);
  if (!demo) api.shownDone(id).catch(() => {});
}
function go(node: HTMLElement) {
  node.classList.add("going");
  setTimeout(() => { node.remove(); host.hidden = !host.querySelector(".ask:not([hidden])"); }, 380);
}
