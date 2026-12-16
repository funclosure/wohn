// An app or project on the shelf (FUN-189): pointed at, its name by the pointer; tapped, a small card by it: its icon,
// what it is, its folder, its sessions (each opened, or brought from the tray to the desk), or a new one started there.
import "./shelf.css";
import { el, state, toast } from "./common.ts";
import { api, type Session, type ShelfItem, type Status } from "../api.ts";
import { colourOfName } from "../scene/blocks.ts";
import { openSession } from "./window.ts";
import { usable, shortSite, siteLink } from "./sites.ts";
import { goingOn } from "./topics.ts";

const tip = el("div", "shelf-tip"); tip.hidden = true;
const card = el("div", "shelf-card"); card.hidden = true;
card.setAttribute("role", "dialog");
document.body.append(tip, card);

const itemOf = (id: string | null | undefined) => (state.room?.shelf ?? []).find((x) => x.id === id) ?? null;
const home = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");
const inFolder = (s: Session, f: string) => s.cwd === f || s.cwd.startsWith(f + "/");
const WORD: Record<Status, string> = { busy: "working", waiting: "waiting for you", idle: "idle", asleep: "asleep" };

/** the name by the pointer, or none */
export function pointAtShelf(id: string | null, x = 0, y = 0) {
  const it = itemOf(id);
  if (!it || !card.hidden) { tip.hidden = true; return; }
  tip.textContent = it.name;
  tip.hidden = false;
  tip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 16)}px)`;
}

let open: string | null = null, at = { x: 0, y: 0 };
export const shelfOpen = () => !card.hidden;
let offAsk: string | null = null;
export function closeShelf() { card.hidden = true; open = null; offAsk = null; }
export function openShelf(id: string, x: number, y: number) {
  tip.hidden = true;
  open = id; at = { x, y };
  renderShelf();
}
/** the room changed: its sessions, or the list */
export function renderShelf() {
  if (!open) return;
  const it = itemOf(open);
  if (!it) { closeShelf(); return; }
  draw(it);
  card.hidden = false;
  // by where you tapped, kept on the screen
  const w = card.offsetWidth, h = card.offsetHeight;
  const left = Math.max(10, Math.min(innerWidth - w - 10, at.x + 16)), top = Math.max(10, Math.min(innerHeight - h - 10, at.y - h / 2));
  card.style.left = left + "px"; card.style.top = top + "px";
}

function iconOf(it: ShelfItem) {
  const d = el("div", "shelf-icon");
  if (it.icon) { const im = el("img"); im.alt = ""; im.src = `/api/shelf/icon?id=${encodeURIComponent(it.id)}`; d.append(im); }
  else {
    d.style.background = "#" + colourOfName(it.folder.split("/").filter(Boolean).pop() ?? it.name).toString(16).padStart(6, "0");
    d.textContent = [...it.name][0]?.toUpperCase() ?? "?";
  }
  return d;
}
/** a session as a project's card lists it: its state, its name (opens it), and where it is (or Bring to the desk) */
export function sessionRow(s: Session, close: () => void): HTMLElement {
  const r = el("div", "shelf-row");
  const dot = el("span", "shelf-dot " + s.status); dot.title = WORD[s.status];
  const nm = el("button", "shelf-name", s.main ? `${s.name} (the room's agent)` : s.name); nm.type = "button"; nm.title = "Open it";
  nm.onclick = () => { close(); openSession(s); };
  r.append(dot, nm);
  if (!s.place) {
    const b = el("button", "shelf-btn", "To the desk"); b.type = "button"; b.title = "Bring it to the desk";
    b.onclick = async () => { b.disabled = true; try { await api.place(s.key, "anywhere"); toast(`${s.name} is on the desk`); } catch (e) { toast(String((e as Error).message)); b.disabled = false; } };
    r.append(b);
  } else r.append(el("span", "shelf-where", "on the desk"));
  return r;
}
function draw(it: ShelfItem) {
  card.setAttribute("aria-label", it.name);
  const head = el("div", "shelf-head"), names = el("div", "shelf-names");
  names.append(el("b", "", it.name), el("span", "shelf-folder", home(it.folder)));
  const x = el("button", "shelf-x"); x.type = "button"; x.title = "Close (Esc)"; x.setAttribute("aria-label", "Close");
  x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  x.onclick = () => closeShelf();
  head.append(iconOf(it), names, x);
  const parts: HTMLElement[] = [head];
  if (it.about) parts.push(el("p", "shelf-about", it.about));
  // where it's hosted (FUN-222): "Open the site", in a new tab; more than one, by their ports
  const sites = usable(it.sites);
  if (sites.length) {
    const r = el("div", "shelf-sites");
    for (const u of sites) r.append(siteLink(u, sites.length > 1 ? `Open ${shortSite(u)} ↗` : "Open the site ↗", "shelf-btn shelf-site"));
    parts.push(r);
  }
  const ss = (state.room?.sessions ?? []).filter((s) => inFolder(s, it.folder));
  // (its topics, each with its session under it, then the sessions with no topic: FUN-228, the person's "B")
  const topics = goingOn(it.name, ss, (s) => sessionRow(s, closeShelf), closeShelf);
  if (topics) parts.push(...topics);
  else {
    parts.push(el("div", "shelf-sub", ss.length ? (ss.length === 1 ? "Its session" : `Its sessions · ${ss.length}`) : "No session in it now"));
    if (ss.length) {
      const list = el("div", "shelf-list");
      for (const s of ss) list.append(sessionRow(s, closeShelf));
      parts.push(list);
    }
  }
  // a new one there, in the background, on the desk
  const start = el("button", "shelf-btn shelf-new", ss.length ? "Start another here" : "Start a session here"); start.type = "button";
  start.onclick = async () => {
    const base = (it.folder.split("/").filter(Boolean).pop() ?? it.name).replace(/[^\w.-]+/g, "-").slice(0, 30) || "project";
    const taken = new Set((state.room?.sessions ?? []).map((s) => s.name));
    let name = base; for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    start.disabled = true; start.textContent = "Starting…";
    try {
      const r = await api.start(name, it.folder);
      toast(r.trust ? `${it.name}'s folder isn't trusted yet: answer the slip` : `${name} started, on the desk`);
    } catch (e) { toast(`Couldn't start it: ${(e as Error).message}`); }
    start.disabled = false; start.textContent = ss.length ? "Start another here" : "Start a session here";
  };
  // off the shelf (FUN-192): its folder stays as it is; asked twice
  const off = el("button", "shelf-btn shelf-off" + (offAsk === it.id ? " danger" : ""), offAsk === it.id ? "Yes, take it down" : "Take it down"); off.type = "button";
  off.onclick = async () => {
    if (offAsk !== it.id) { offAsk = it.id; draw(it); return; }
    off.disabled = true;
    try { await api.shelfRemove(it.id); toast(`${it.name} is off the shelf (its folder stays)`); closeShelf(); }
    catch (e) { toast(`Couldn't: ${(e as Error).message}`); off.disabled = false; }
  };
  const row = el("div", "shelf-acts"); row.append(start, off);
  parts.push(row);
  card.replaceChildren(...parts);
}

addEventListener("pointerdown", (e) => { if (!card.hidden && !card.contains(e.target as Node)) closeShelf(); }, true);
