// An app or project on the shelf (FUN-189): pointed at, its name by the pointer; tapped, a small card by it: its icon,
// what it is, its folder, its sessions (each opened, or brought from the tray to the desk), or a new one started there.
import "./shelf.css";
import { el, state, toast } from "./common.ts";
import { api, type Session, type ShelfItem, type Status, type PlayEntry } from "../api.ts";
import { colourOfName } from "../scene/blocks.ts";
import { openSession } from "./window.ts";
import { usable, shortSite, siteLink } from "./sites.ts";
import { goingOn } from "./topics.ts";

const tip = el("div", "shelf-tip"); tip.hidden = true;
const card = el("div", "shelf-card"); card.hidden = true;
card.setAttribute("role", "dialog");
document.body.append(tip, card);

// (a plate from the Playground's row is "play:<its id>": FUN-262)
const playOf = (id: string | null | undefined) => (id?.startsWith("play:") ? (state.room?.playground?.entries ?? []).find((e) => "play:" + e.id === id) ?? null : null);
const itemOf = (id: string | null | undefined): ShelfItem | null => {
  const p = playOf(id);
  if (p) return { id: "play:" + p.id, name: p.name, folder: p.path ?? p.id, about: p.about, icon: false };
  return (state.room?.shelf ?? []).find((x) => x.id === id) ?? null;
};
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
  playWhenThere();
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
  const pe = playOf(it.id);
  if (pe) { drawPlay(it, pe); return; }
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
  // a new one there, in the background: it arrives at the tray's edge for the person to place (FUN-279)
  const start = el("button", "shelf-btn shelf-new", ss.length ? "Start another here" : "Start a session here"); start.type = "button";
  start.onclick = async () => {
    const base = (it.folder.split("/").filter(Boolean).pop() ?? it.name).replace(/[^\w.-]+/g, "-").slice(0, 30) || "project";
    const taken = new Set((state.room?.sessions ?? []).map((s) => s.name));
    let name = base; for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    start.disabled = true; start.textContent = "Starting…";
    try {
      const r = await api.start(name, it.folder);
      toast(r.trust ? `${it.name}'s folder isn't trusted yet: answer the slip` : r.where === "on the desk" ? `${name} started, on the desk` : `${name} started: it's waiting at the tray`);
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

// ---------- a thing to try, from the room's Playground (FUN-262) ----------
// Its card: what it is, what it needs (each checked on this Mac: ✓, or ✗ with how to get it; Wohn installs nothing),
// and Try. Try copies that one's repo to this Mac, in a folder of its own under ~/Wohn/playground (where, asked the first
// time); then its session comes onto the desk and its window opens on Play. A page also gets a slip, to open it once
// it's running.
let asking: string | null = null;                       // (the one whose Try is asking for the folder)
let waitingFor: { path: string; at: number } | null = null;
/** after Try: its session, once it's in the room, opened on Play */
function playWhenThere() {
  if (!waitingFor) return;
  if (Date.now() - waitingFor.at > 15 * 60_000) { waitingFor = null; return; }
  const s = (state.room?.sessions ?? []).find((x) => x.cwd === waitingFor!.path && x.status !== "asleep");
  if (!s) return;
  waitingFor = null;
  void import("./atshelf.ts").then((m) => m.goShelf(false));
  openSession(s, { tab: "play" });
}
function drawPlay(it: ShelfItem, e: PlayEntry) {
  card.setAttribute("aria-label", e.name);
  const head = el("div", "shelf-head"), names = el("div", "shelf-names");
  names.append(el("b", "", e.name), el("span", "shelf-folder", "From the Playground"));
  const x = el("button", "shelf-x"); x.type = "button"; x.title = "Close (Esc)"; x.setAttribute("aria-label", "Close");
  x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  x.onclick = () => closeShelf();
  head.append(iconOf(it), names, x);
  const parts: HTMLElement[] = [head];
  if (e.about) parts.push(el("p", "shelf-about", e.about));
  parts.push(el("div", "shelf-sub", e.kind === "web" ? "It needs · it runs as a page" : "It needs · it runs in a terminal"));
  const needs = el("ul", "pg-needs");
  for (const n of e.needs) {
    // (✓ found; ✗ missing; ? not checked: a tool Wohn doesn't know how to check, FUN-277; · optional and missing)
    const li = el("li", "pg-need " + (n.ok ? "ok" : n.ok === null ? "unk" : n.optional ? "opt" : "no"));
    li.append(el("span", "pg-mark", n.ok ? "✓" : n.ok === null ? "?" : n.optional ? "·" : "✗"),
      el("span", "pg-what", n.what + (n.ok && n.found ? ` (${n.found})` : n.ok === null ? " (not checked)" : "")));
    if (!n.ok && n.how) li.append(el("span", "pg-how", n.how));
    needs.append(li);
  }
  if (e.needs.length) parts.push(needs);
  // (what Try will run, in its own folder, shown before it's pressed: FUN-277)
  if (!e.path || !(state.room?.sessions ?? []).some((q) => q.cwd === e.path)) {
    const runs = el("div", "pg-runs"); runs.append(el("span", "", "Try copies it and runs "), el("code", "", e.run));
    parts.push(runs);
  }
  const s = e.path ? (state.room?.sessions ?? []).find((q) => q.cwd === e.path) : null;
  const acts = el("div", "shelf-acts");
  if (s) {
    const b = el("button", "shelf-btn shelf-new", "Open it"); b.type = "button";
    b.onclick = () => { closeShelf(); void import("./atshelf.ts").then((m) => m.goShelf(false)); openSession(s, { tab: "play" }); };
    acts.append(b);
  } else {
    const pg = state.room?.playground;
    const tryB = el("button", "shelf-btn shelf-new pg-try", "Try"); tryB.type = "button";
    tryB.disabled = !e.ready;
    tryB.title = e.ready ? `Copies ${e.repo} and runs: ${e.run}` : "It needs what's marked ✗ first";
    const dirIn = el("input", "pg-dir"); dirIn.value = "~/Wohn/playground"; dirIn.spellcheck = false;
    if (!pg?.dir && asking === e.id) {
      parts.push(el("div", "shelf-sub", "What you try is copied to this Mac, each in a folder of its own, under:"));
      const row = el("div", "pg-dir-row"); row.append(dirIn); parts.push(row);
      dirIn.onkeydown = (k) => { k.stopPropagation(); if (k.key === "Enter") go(); if (k.key === "Escape") { asking = null; draw(it); } };
      requestAnimationFrame(() => { dirIn.focus(); dirIn.select(); });
    }
    const go = async () => {
      if (!pg?.dir && asking !== e.id) { asking = e.id; draw(it); return; }
      tryB.disabled = true; tryB.textContent = e.path ? "Starting…" : "Copying it…";
      const r = await fetch("/api/playground/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: e.id, ...(!pg?.dir ? { dir: dirIn.value } : {}) }) })
        .then((x) => x.json()).catch((err) => ({ error: String(err) }));
      asking = null;
      if (r.missing) { toast(`${e.name} needs: ${r.missing.map((m: { what: string }) => m.what).join(", ")}`); draw(it); return; }
      if (!r.ok) { toast(`Couldn't try it: ${r.error ?? r.out ?? "it didn't start"}`); draw(it); return; }
      if (r.pulled) toast(`${e.name}: its copy was ${r.pulled}`);
      closeShelf();
      if (r.trust) toast(`First, trust ${e.name}'s folder: the question is in the room`);
      else toast(`${e.name}: its session is coming onto the desk${r.url ? "; its page opens from a slip" : ""}`);
      waitingFor = { path: r.path, at: Date.now() };
      playWhenThere();
    };
    tryB.onclick = go;
    acts.append(tryB);
  }
  parts.push(acts);
  card.replaceChildren(...parts);
}
