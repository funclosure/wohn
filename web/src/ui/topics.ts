// Topics in the room (FUN-228, step 3; the person's picks on /try/topics/, 2026-12-15): the threads of work the room carries
// (~/.wohn/topics, server/topics.ts), shown where they picked:
// - a project's card (on the shelf, or one not on it): what's going on, each topic with its session under it, the
//   sessions with no topic after ("B: sessions under their topic");
// - a block's hover card: its topic, who it waits on, and what's next (now.ts; "B");
// - a session's window: a strip under its head with the topic, who it waits on, what's next, and its log ("B", "we
//   might need to adjust the UI": a first pass);
// - the spike of notes on the desk (scene/spike.ts), a note for each topic that waits on you; tapped, this card lists
//   them ("2");
// - ⌘K (jump.ts) and # in the talk bar (talk.ts), to pick one.
// A topic tapped anywhere aims the talk bar at it: what you say goes to its session (or the room's agent, for one with
// none), named, and a line lands in its log (server: /api/say with a topic).
import "./topics.css";
import { el, state, toast } from "./common.ts";
import { askInPlace } from "./askinplace.ts";
import { api, type Project, type Session, type Topic } from "../api.ts";
import { projIcon } from "./projicon.ts";

export const openTopics = (): Topic[] => state.room?.topics ?? [];
/** waiting on you first, then the newest change */
const order = (a: Topic, b: Topic) => Number(b.waiting === "you") - Number(a.waiting === "you") || b.updated.localeCompare(a.updated);
export const waitingOnYou = () => openTopics().filter((t) => t.waiting === "you").sort(order);
export const sortedTopics = () => [...openTopics()].sort(order);
export const topicOf = (id: string | null | undefined) => openTopics().find((t) => t.id === id) ?? null;
/** the session a topic is with, by its name (or the room's agent's own name for Wohn) */
export function sessionOfTopic(t: Topic): Session | null {
  if (!t.session) return null;
  const n = t.session.toLowerCase(), all = state.room?.sessions ?? [];
  return all.find((s) => s.name.toLowerCase() === n) ?? all.find((s) => s.was?.includes(t.session!)) ?? null;
}
/** a session's open topics (the one it's on first: waiting on you, then newest) */
export const topicsOfSession = (s: Session) => sortedTopics().filter((t) => sessionOfTopic(t)?.key === s.key);
const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
/** a topic's project as the room knows it: a session's (FUN-225), or a plate on the shelf; else its name alone */
export function projectOfTopic(t: Topic): Project {
  const q = flat(t.project);
  const p = (state.room?.sessions ?? []).map((s) => s.project).find((x) => x && flat(x.name) === q);
  if (p) return p;
  const it = (state.room?.shelf ?? []).find((x) => flat(x.name) === q || flat(x.id) === q);
  return it ? { name: it.name, folder: it.folder, shelf: it.id, icon: !!it.icon } : { name: t.project || "Topic", folder: t.project || "topic" };
}
/** "Docs Site" for "Docs Site Astro": the project, shorter, for the talk bar */
export const shortProject = (p: string) => p.replace(/\s+(Astro|App|Site|Web|iOS)$/i, "");

/** who it waits on: "waits on you", "my-app is on it", "Wohn is on it" */
export function whoChip(t: Topic): HTMLElement {
  const main = state.room?.main.name ?? "Wohn";
  const name = t.waiting === "you" ? "waits on you" : t.waiting === "session" ? `${t.session ?? "its session"} is on it` : `${main} is on it`;
  const c = el("span", `tp-who ${t.waiting}`, name.length > 26 ? name.slice(0, 25) + "…" : name);
  c.title = name;
  return c;
}

// ---------- closing one (FUN-252: "how to archive the topic"): asked first in its place, as going back to the
// tray is. It leaves the lists; its file and log stay in ~/.wohn/topics, the log saying you closed it; ⌘K finds it under
// Closed and opens it again ----------
export async function setTopicState(t: Topic, op: "done" | "open") {
  try {
    await api.topicState(t.id, op);
    toast(op === "done" ? `Closed: ${t.title} · ⌘K finds it under Closed` : `Open again: ${t.title}`);
  } catch (e) { toast(`Couldn't ${op === "done" ? "close" : "open"} it: ${(e as Error).message}`); }
}
export function closeTopicB(t: Topic, cls = "tp-closeb", label = "Close", after?: () => void): HTMLButtonElement {
  const b = el("button", cls, label) as HTMLButtonElement;
  b.type = "button"; b.title = "Close this topic: it leaves the lists, its log stays, and ⌘K finds it under Closed";
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = (e) => { e.stopPropagation(); askInPlace(b, "Close this topic?", () => void setTopicState(t, "done").then(after)); };
  return b;
}
/** a topic's row with Close at its end (the project card, the spike's card) */
const rowLine = (t: Topic, o: { icon?: boolean; then?: () => void } = {}) => {
  const l = el("div", "tp-line");
  l.append(topicRow(t, o), closeTopicB(t));
  return l;
};

// ---------- what a tap on a topic does: set by talk.ts and window.ts (they import this module) ----------
export const topicHooks: { aim: (t: Topic) => void; open: (s: Session) => void } = { aim: () => {}, open: () => {} };

/** a topic as a row: its title, who it waits on, what's next; a tap aims the talk bar at it */
export function topicRow(t: Topic, o: { icon?: boolean; then?: () => void } = {}): HTMLElement {
  const r = el("button", "tp-row");
  r.type = "button";
  const top = el("span", "tp-top");
  if (o.icon) top.append(projIcon(projectOfTopic(t), "pj-ic tp-ic"));
  top.append(el("b", "tp-title", t.title), whoChip(t));
  r.append(top);
  if (t.next) r.append(el("span", "tp-next", t.next));
  r.title = `Talk about ${t.title}${t.session ? ` (to ${t.session})` : ""}`;
  r.onmousedown = (e) => e.preventDefault();
  r.onclick = (e) => { e.stopPropagation(); o.then?.(); topicHooks.aim(t); };
  return r;
}

/** a project's card (shelf.ts, project.ts): its topics, each with its session under it, then its sessions with no
 *  topic; null when it has no open topic (the card lists its sessions as it did) */
export function goingOn(project: string, sessions: Session[], sessionRow: (s: Session) => HTMLElement, then?: () => void): HTMLElement[] | null {
  const q = flat(project);
  const ts = sortedTopics().filter((t) => flat(t.project) === q);
  if (!ts.length) return null;
  const used = new Set<string>(), list = el("div", "tp-list");
  for (const t of ts) {
    const g = el("div", "tp-group");
    g.append(rowLine(t, { then }));
    const s = sessionOfTopic(t);
    const under = el("div", "tp-under");
    if (s) { used.add(s.key); under.append(sessionRow(s)); }
    else under.append(el("span", "tp-none", t.session ? `${t.session} isn't running` : `no session: ${state.room?.main.name ?? "Wohn"} holds it`));
    g.append(under);
    list.append(g);
  }
  const out: HTMLElement[] = [el("div", "shelf-sub", "What's going on"), list];
  const loose = sessions.filter((s) => !used.has(s.key));
  if (loose.length) {
    const l = el("div", "shelf-list");
    for (const s of loose) l.append(sessionRow(s));
    out.push(el("div", "shelf-sub", "No topic"), l);
  }
  return out;
}

// ---------- the strip under a session's window head: its topic (window.ts) ----------
let logOpen: string | null = null;
const logs = new Map<string, string>();
export function topicStrip(s: Session | null, host: HTMLElement) {
  const t = s ? topicsOfSession(s)[0] : undefined;
  if (!t) { host.hidden = true; host.replaceChildren(); return; }
  const more = s ? topicsOfSession(s).length - 1 : 0;
  const row = el("div", "tp-strip-row");
  const title = el("button", "tp-strip-title", t.title);
  title.type = "button"; title.title = "Talk about it";
  title.onclick = () => topicHooks.aim(t);
  row.append(projIcon(projectOfTopic(t), "pj-ic tp-ic"), title, whoChip(t));
  if (t.next) { const n = el("span", "tp-next", t.next); n.title = t.next; row.append(n); }
  if (more > 0) row.append(el("span", "tp-more", `+${more} more`));
  const lb = el("button", "tp-logb", logOpen === t.id ? "Log ▴" : "Log ▾");
  lb.type = "button";
  lb.onclick = async () => {
    logOpen = logOpen === t.id ? null : t.id;
    if (logOpen) { try { logs.set(t.id, (await api.topic(t.id)).log); } catch {} }
    topicStrip(sessionOf2(s), host);
  };
  // (on a touch screen Close, which ends the topic, is at the end of its log, not beside Log at the window's edge: FUN-326)
  const touch = matchMedia("(pointer: coarse)").matches;
  row.append(lb); if (!touch) row.append(closeTopicB(t, "tp-logb tp-closeb"));
  const parts: HTMLElement[] = [row];
  if (logOpen === t.id) {
    const lines = (logs.get(t.id) ?? "").split("\n").filter(Boolean).slice(-12);
    const l = el("div", "tp-log");
    for (const x of lines) l.append(el("div", "", x.replace(/^- /, "")));
    if (!lines.length) l.append(el("div", "", "…"));
    if (touch) l.append(closeTopicB(t, "tp-logb tp-closeb tp-close-end", "Close this topic"));
    parts.push(l);
  }
  host.replaceChildren(...parts);
  host.hidden = false;
}
const sessionOf2 = (s: Session | null) => (s ? state.room?.sessions.find((x) => x.key === s.key) ?? s : null);

// ---------- the spike's card: what waits on you (scene/spike.ts) ----------
const card = el("div", "tp-card");
card.hidden = true;
card.setAttribute("role", "dialog");
card.setAttribute("aria-label", "Waiting on you");
document.body.append(card);
let cardAt = { x: 0, y: 0 };
export const spikeCardOpen = () => !card.hidden;
export function closeSpikeCard() { card.hidden = true; }
export function openSpikeCard(x: number, y: number) { cardAt = { x, y }; drawCard(); }
export function renderTopics() { if (!card.hidden) drawCard(); }
function drawCard() {
  const ws = waitingOnYou(), rest = sortedTopics().filter((t) => t.waiting !== "you");
  const head = el("div", "tp-card-head");
  head.append(el("b", "", ws.length ? `Waiting on you · ${ws.length}` : "Nothing waits on you"));
  const x = el("button", "shelf-x"); x.type = "button"; x.title = "Close (Esc)"; x.setAttribute("aria-label", "Close");
  x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  x.onclick = closeSpikeCard;
  head.append(x);
  const parts: HTMLElement[] = [head];
  const item = (t: Topic) => {
    const g = el("div", "tp-item");
    g.append(rowLine(t, { icon: true, then: closeSpikeCard }));
    const s = sessionOfTopic(t);
    if (s) {
      const o = el("button", "tp-open", `Open ${s.name} ›`);
      o.type = "button"; o.title = "Its window, with the topic over it";
      o.onclick = () => { closeSpikeCard(); topicHooks.open(s); };
      g.append(o);
    }
    return g;
  };
  for (const t of ws) parts.push(item(t));
  if (!ws.length) parts.push(el("p", "tp-quiet", rest.length ? "Every open topic is with a session or with the room's agent." : "No open topics. A session opens one with wohn topic new."));
  if (rest.length) {
    parts.push(el("div", "shelf-sub", "In the works"));
    for (const t of rest.slice(0, 6)) parts.push(item(t));
  }
  parts.push(el("div", "tp-hint", "Tap a topic to talk about it · # in your talk bar picks one too"));
  card.replaceChildren(...parts);
  card.hidden = false;
  const w = card.offsetWidth, h = card.offsetHeight;
  card.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, cardAt.x + 16))}px`;
  card.style.top = `${Math.max(10, Math.min(innerHeight - h - 10, cardAt.y - h / 2))}px`;
}
addEventListener("pointerdown", (e) => { if (!card.hidden && !card.contains(e.target as Node)) closeSpikeCard(); }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !card.hidden) { e.stopPropagation(); e.preventDefault(); closeSpikeCard(); } }, true);
