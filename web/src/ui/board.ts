// The kanban up close (FUN-159): a tap on the board on the wall (scene/kanban.ts) brings it up over the room, large
// enough to read. Esc, or a tap outside it, puts it back.
// A tap on a card opens it larger over the board (FUN-171, 12-13: "when I click, I don't want to open the Linear
// link directly, instead, I want to see the card larger, and able to reference the card to chat with you and another
// button to open the link"): its id, column and title, what it says (its agent notes folded), then Talk about this (the
// card goes by your tag, and its id and title with what you say: ui/talk.ts) and Open in Linear. Esc steps back one.
// Its header says where the cards are from and opens it (FUN-294: "should have the entry point to open the web"):
// "from <tracker> · 4 min ago" and "Open <tracker> ↗"; O does the same while it's up, and T brings it up from anywhere.
// The name and the address come with the cards, so none is named here.
import { boardFrom, type Setup } from "../setup.ts";
import "./board.css";
import { el, state } from "./common.ts";
import { COLUMNS, columns } from "../scene/kanban.ts";
import { markdown } from "./chat/md.ts";
import { talkAbout } from "./talk.ts";
import type { Card } from "../api.ts";

const card = el("div", "board-card");
card.id = "boardCard";
card.setAttribute("role", "dialog");
card.setAttribute("aria-label", "The board");
card.hidden = true;
const head = el("div", "b-head"), title = el("b", "", "The board"), when = el("span", "b-when"), x = el("button", "b-x", "×");
const go = el("a", "b-open") as HTMLAnchorElement;
go.target = "_blank"; go.rel = "noopener"; go.hidden = true;
x.type = "button"; x.title = "Close (Esc)";
x.onclick = () => closeBoard(true);
head.append(title, when, go, x);
const cols = el("div", "b-cols");
// (on a narrow screen, FUN-323: one column at a time, as wide as the screen, its name and count among the four on top
// to tap; a swipe goes to the next. It opens on In Progress, or the first that has cards)
const tabs = el("div", "b-tabs");
tabs.setAttribute("role", "tablist");
const narrow = matchMedia("(max-width: 560px)");
let shown = -1, drawn = "";
function showCol(i: number, smooth = true) {
  shown = i;
  const col = cols.children[i] as HTMLElement | undefined;
  if (col) cols.scrollTo({ left: col.offsetLeft - cols.offsetLeft, behavior: smooth ? "smooth" : "auto" });
  paintTabs();
}
function paintTabs() { [...tabs.children].forEach((t, i) => { t.classList.toggle("on", i === shown); t.setAttribute("aria-selected", String(i === shown)); }); }
let scrollT = 0;
cols.addEventListener("scroll", () => {
  if (!narrow.matches) return;
  clearTimeout(scrollT);
  scrollT = window.setTimeout(() => { const w = cols.clientWidth; if (w) { shown = Math.round(cols.scrollLeft / w); paintTabs(); } }, 80);
}, { passive: true });
card.append(head, tabs, cols);
const scrim = el("div", "board-scrim");
scrim.hidden = true;
scrim.onclick = () => closeBoard(true);
document.body.append(scrim, card);

export const boardOpen = () => !card.hidden;
export function openBoard() {
  const was = card.hidden;
  card.hidden = scrim.hidden = false; renderBoard();
  if (was && narrow.matches) {
    const by = columns(state.room?.board?.cards ?? []), ip = COLUMNS.indexOf("In Progress");
    showCol(by[ip]?.length ? ip : Math.max(0, by.findIndex((c) => c.length)), false);
  }
}
/** one card up close over the board, as a tap on it there does (FUN-295: ⌘K finds it) */
export function openCard(c: Card) { openBoard(); showCard(c); }
/** where the board's cards are from, by name (FUN-295: "⌘↵ opens it in …") */
export const trackerName = () => whereFrom().name;
/** O, with the board up: where its cards are from, in a new tab (false: it has no address) */
export function openTracker(): boolean {
  const u = whereFrom().url;
  if (!u) return false;
  window.open(u, "_blank", "noopener");
  return true;
}
/** Esc: the card up close first, then the board; all: both */
export function closeBoard(all = false) {
  if (openId && !all) { showCard(null); return; }
  showCard(null); card.hidden = scrim.hidden = true;
}

// ---------- one card, larger, over the board ----------
const big = el("div", "b-big"), paper = el("div", "b-paper");
big.hidden = true; big.append(paper);
big.onclick = (e) => { if (e.target === big) showCard(null); };
card.append(big);
let openId: string | null = null;
export const colOf = (c: Card) => COLUMNS.find((_, i) => columns([c])[i].length) ?? c.status;
const cls = (name: string) => `b-${name.replace(/\s/g, "").toLowerCase()}`;
/** Linear's own tags in a description, as words: <issue … label="FUN-165" href="…"/> its label, a link; others, their label */
function linearTags(s: string) {
  return s.replace(/<([a-z][\w-]*)\b([^<>]*?)\/?>(?:<\/\1>)?/gi, (all, tag: string, attrs: string) => {
    const at = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(attrs)?.[1];
    if (!/^(issue|user|project|document|linear-[\w-]+)$/i.test(tag)) return all;
    const label = at("label") ?? at("date") ?? "", href = at("href");
    return label && href && /^https?:/.test(href) ? `[${label}](${href})` : label;
  });
}
/** a description as Linear has it, its folded parts (">>> Agent notes" … ">>>", or +++) apart */
function parts(desc: string): { main: string; folds: { title: string; body: string }[] } {
  desc = linearTags(desc);
  const main: string[] = [], folds: { title: string; body: string }[] = [];
  let fold: { title: string; body: string[] } | null = null;
  for (const line of desc.replace(/\r\n?/g, "\n").split("\n")) {
    const m = /^(>>>|\+\+\+)\s*(.*)$/.exec(line.trim());
    if (m && !fold && m[2]) { fold = { title: m[2].replace(/^#+\s*/, ""), body: [] }; continue; }
    if (m && fold && !m[2]) { folds.push({ title: fold.title, body: fold.body.join("\n") }); fold = null; continue; }
    (fold ? fold.body : main).push(line);
  }
  if (fold) folds.push({ title: fold.title, body: fold.body.join("\n") });
  return { main: main.join("\n").trim(), folds };
}
function showCard(c: Card | null) {
  openId = c?.id ?? null;
  big.hidden = !c;
  card.classList.toggle("has-big", !!c);
  if (!c) return;
  const col = colOf(c);
  const top = el("div", "b-p-top"), id = el("span", "b-p-id", c.id), st = el("span", `b-p-st ${cls(col)}`, c.status), close = el("button", "b-x", "×");
  close.type = "button"; close.title = "Back to the board (Esc)"; close.onclick = () => showCard(null);
  top.append(id, st, close);
  const t = el("h2", "b-p-t", c.title), body = el("div", "b-p-body md");
  const { main, folds } = parts(c.desc ?? "");
  body.innerHTML = main ? markdown(main) : "";
  if (!main) body.append(el("p", "b-p-none", "No description on this card yet."));
  for (const f of folds) {
    const d = el("details", "b-p-fold"), s = el("summary", "", f.title), inner = el("div", "md");
    inner.innerHTML = markdown(f.body); d.append(s, inner); body.append(d);
  }
  const foot = el("div", "b-p-foot"), talk = el("button", "b-p-talk", "Talk about this"), link = el("a", "b-p-link", whereFrom().name === "the main session" ? "Open ↗" : `Open in ${whereFrom().name} ↗`);   // (where the room's setup says the board is from: FUN-212)
  talk.type = "button";
  talk.onclick = () => { closeBoard(true); talkAbout({ id: c.id, title: c.title, url: c.url || undefined }); };
  if (c.url) { link.href = c.url; link.target = "_blank"; link.rel = "noopener"; } else link.hidden = true;
  foot.append(talk, link);
  paper.className = `b-paper ${cls(col)}`;
  paper.replaceChildren(top, t, body, foot);
  talk.focus({ preventScroll: true });
}

/** where the board's cards are from, and its page: as posted with them, or as the room's setup and the cards' links say */
const whereFrom = () => boardFrom(state.room?.setup as Setup | undefined, state.room?.board);

export function renderBoard() {
  if (card.hidden) return;
  const b = state.room?.board;
  const from = whereFrom();
  when.textContent = from.file ? `from ${from.name}` : b ? `from ${from.name} · ${ago(b.at)}` : "no cards yet: the main session pins them";
  go.hidden = !from.url;
  if (from.url) { go.href = from.url; go.textContent = `Open ${from.name} ↗`; go.title = `${from.url} (O)`; }
  const by = columns(b?.cards ?? []);
  // (the columns as they are when the cards haven't changed, so a room update can't undo a swipe still sliding in;
  // else the column shown is taken from where the scroll is before they're made again: FUN-323)
  const sig = JSON.stringify(by.map((c) => c.map((x) => [x.id, x.title, x.status])));
  if (sig === drawn && cols.children.length) { if (openId) { const c = b?.cards.find((x) => x.id === openId); showCard(c ?? null); } return; }
  drawn = sig;
  if (narrow.matches && cols.clientWidth && cols.children.length) shown = Math.round(cols.scrollLeft / cols.clientWidth);
  cols.replaceChildren(...COLUMNS.map((name, i) => {
    const col = el("div", "b-col");
    col.append(el("div", "b-col-h", `${name}${by[i].length ? ` · ${by[i].length}` : ""}`));
    for (const c of by[i]) {
      const a = el("button", `b-c ${cls(name)}`);
      a.type = "button"; a.title = "Open this card";
      a.onclick = () => showCard(c);
      a.append(el("span", "b-id", c.id), el("span", "b-t", c.title));
      col.append(a);
    }
    return col;
  }));
  tabs.replaceChildren(...COLUMNS.map((name, i) => {
    const t = el("button", "b-tab");
    t.type = "button"; t.setAttribute("role", "tab");
    t.append(el("span", "", name), el("span", "b-tab-n", String(by[i].length)));
    t.onclick = () => showCol(i);
    return t;
  }));
  if (narrow.matches && shown >= 0) { const col = cols.children[shown] as HTMLElement | undefined; if (col) cols.scrollLeft = col.offsetLeft - cols.offsetLeft; }
  paintTabs();
  // (the card up close, kept up to date as the board changes)
  if (openId) { const c = b?.cards.find((x) => x.id === openId); if (c) showCard(c); else showCard(null); }
}
function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
