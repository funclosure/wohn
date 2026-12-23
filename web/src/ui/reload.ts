// "New version · Reload" (FUN-166, 12-13: "how to have you to remind me that I can refresh").
// The room says which build of the page is out (server/build.ts); this page knows the one it runs (its own script's
// name). When they differ, a slip at the bottom left, over the asks and links: what's new since this page's build (the
// tickets that went out), and Reload. A slip and not a reload by itself, so it never cuts in while you type. It stays
// until you reload. Reload keeps your view: first or second person, where you face, the window that's open.

import { api } from "../api.ts";
import { el, state } from "./common.ts";
import { host } from "./asks.ts";
import { windowShows } from "./window.ts";
import { view, viewTurn } from "../scene/views.ts";
import { versionBell } from "../sound/bell.ts";
import { anyDraft, keepDrafts } from "./chat/composer.ts";
import { anyOut } from "./chat/outbox.ts";

/** this page's build: its script's name (none when Vite serves the page: no reload slips then) */
export const pageBuild = () => mine;
const mine = /\/assets\/(index-[\w-]+\.js)/.exec(document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.src ?? "")?.[1] ?? null;
const demo = new URLSearchParams(location.search).get("reload") === "demo";   // (?reload=demo: the slip, for screenshots)

let slip: HTMLElement | null = null, newsFor = "";

// (a new build out: a page with no one at it (wohn page's, or one in a hidden tab, or idle for three minutes and
// nothing open over the room) reloads itself, so it isn't left building the room with old code: FUN-210). Not while
// something is written and not sent in a session's box (FUN-278): the slip waits for the person then)
const headless = new URLSearchParams(location.search).has("headless");
let used = Date.now();
for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, () => { used = Date.now(); }, { passive: true, capture: true });
setInterval(() => {
  const out = state.room?.build;
  if (!out || !mine || out === mine || demo) return;
  const quiet = Date.now() - used > 180_000 && !document.body.classList.contains("talking") && !document.querySelector("#win.open, .t-long-card:not([hidden])");
  if ((headless || document.hidden || quiet) && !anyDraft() && !anyOut()) reload();
}, 5000);

export function renderReload() {
  const out = demo ? "index-demo.js" : state.room?.build ?? null;
  if (!out || (!demo && (!mine || out === mine))) return;
  if (!slip) { slip = make(); versionBell(); }
  if (newsFor !== out) { newsFor = out; void news(); }
}

function make(): HTMLElement {
  const node = el("div", "ask shown reload");
  node.setAttribute("role", "listitem");
  node.style.order = "-200";                           // over the links and the asks
  const row = el("div", "ask-row shown-row");
  const go = el("button", "go", "Reload");
  go.type = "button";
  go.title = "Reload Wohn, keeping your view";
  go.onclick = reload;
  row.append(el("span", "shown-src s-wohn", "Wohn"), el("b", "shown-title", "New version"), el("span", "ask-what reload-what", ""), go);
  node.append(row, el("div", "reload-news"));
  host.append(node);
  host.hidden = false;
  requestAnimationFrame(() => node.classList.add("in"));
  return node;
}

async function news() {
  if (!slip) return;
  const list = demo
    ? [{ id: "FUN-166", text: "A \"New version · Reload\" slip when the room's code changes" }, { id: "FUN-165", text: "A bell when a session needs you, as Wayside's order bell" }]
    : (await api.news(mine!).catch(() => null))?.news ?? [];
  const what = slip.querySelector(".reload-what")!, box = slip.querySelector(".reload-news")!;
  const ids = [...new Set(list.map((x) => x.id).filter(Boolean))] as string[];
  what.textContent = ids.length ? ids.slice(0, 3).join(", ") + (ids.length > 3 ? ` +${ids.length - 3}` : "") : "";
  box.replaceChildren(...list.slice(0, 4).map((x) => {
    const l = el("div", "reload-line");
    if (x.id) l.append(el("b", "", x.id));
    l.append(document.createTextNode(x.text));
    return l;
  }));
}

// ---------- reloading, keeping your view ----------
const KEEP = ["view", "yaw", "pitch", "zoom", "open", "tab", "full", "resumed"];
export function reload() {
  keepDrafts();                                        // (what's written and not sent comes back with the page: FUN-278)
  const q = new URLSearchParams(location.search);
  for (const k of KEEP) q.delete(k);
  const t = viewTurn(), w = windowShows();
  q.set("view", view);
  q.set("yaw", t.yaw.toFixed(3)); q.set("pitch", t.pitch.toFixed(3)); q.set("zoom", t.zoom.toFixed(3));
  if (w) { q.set("open", w.key); q.set("tab", w.tab); if (w.full) q.set("full", "1"); }
  q.set("resumed", "1");
  location.replace(`${location.pathname}?${q}${location.hash}`);
}
// back from a reload: once the page has read them, take the view's numbers out of the address again, so a later reload
// of your own starts fresh
if (new URLSearchParams(location.search).get("resumed")) {
  setTimeout(() => {
    const q = new URLSearchParams(location.search);
    for (const k of KEEP) q.delete(k);
    const s = q.toString();
    history.replaceState(history.state, "", `${location.pathname}${s ? "?" + s : ""}${location.hash}`);
  }, 6000);
}
