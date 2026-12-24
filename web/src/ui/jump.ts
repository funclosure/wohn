// Into a session quickly (FUN-197). The person: "a way to quickly enter the session, like pressing ⌘, and seeing ⌘ 1 ⌘ 2
// ⌘ 3 on each them". Browsers keep ⌘1–⌘9 for their tabs, so:
// - Hold ⌥: each block on the desk shows a number, 1, 2, 3… left to right as you see them; ⌥ and its number opens
//   that session. The digit is read from the key's place (e.code), since ⌥ and a digit type a symbol on a Mac.
// - ⌘K: every session, on the desk and in the tray, with how it is; type a few letters, ↑↓, ↵ opens it; ⇧↵ (or
//   "To the desk") brings a tray one to the desk as it opens.
// - The tray is a scope of it (FUN-229: "should we actually just use ⌘K into the tray state, and no need to
//   dedicated tray window?"): a tap on the tray, or its tag, opens ⌘K with a "Tray" chip in the field; only what's in
//   the tray, the last busy first, no topics. "tray " or "in:tray" typed enters it; ⌫ on an empty field leaves it.
//   A row dragged onto the desk lands where it's dropped (main.ts).
// - The board's tickets (FUN-295): a ticket's number ("293", "FUN-293") or a few of its words finds it, under the
//   sessions, with its column. ↵ opens its card over the room, as a tap on the board does; ⌘↵ opens it in its tracker.
import { api, type Session, type Topic, type PlayEntry } from "../api.ts";
import { sortedTopics, sessionOfTopic, whoChip, projectOfTopic, topicHooks, closeTopicB, setTopicState } from "./topics.ts";
import { projIcon } from "./projicon.ts";
import { blocks, type Block } from "../scene/blocks.ts";
import { el, needsYou, state, toast } from "./common.ts";
import { openSession } from "./window.ts";
import { colorOf } from "../scene/look.ts";
import { nest, unfold } from "./family.ts";
import { findCards } from "../findcards.ts";
import { openCard, colOf, trackerName } from "./board.ts";
import type { Card } from "../api.ts";
import "./jump.css";

// ---------- ⌥: a number on each block ----------
let numbered: Block[] = [];
const badges: HTMLElement[] = [];
export function showNumbers(on: boolean) {
  for (const b of badges) b.remove();
  badges.length = 0; numbered = [];
  if (!on) return;
  // the blocks on the desk you can see, by where their tags are on the screen, left to right
  numbered = [...blocks.values()]
    .filter((b) => b.s.place && b.tag.style.display !== "none")
    .map((b) => ({ b, r: b.tag.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight)
    .sort((a, c) => (a.r.left + a.r.right) - (c.r.left + c.r.right))
    .slice(0, 9).map(({ b }) => b);
  numbered.forEach((b, i) => { const n = el("span", "jump-n", String(i + 1)); b.tag.prepend(n); badges.push(n); });
}
export const numbersOn = () => badges.length > 0;
/** ⌥ and a digit: that block's session; false when there's no such number */
export function jumpTo(n: number): boolean {
  const b = numbered[n - 1];
  if (!b) return false;
  showNumbers(false);
  openSession(b.s);
  return true;
}
addEventListener("blur", () => showNumbers(false));

// ---------- ⌘K: every session, to find one ----------
const pal = el("div", "jump"); pal.hidden = true;
pal.setAttribute("role", "dialog"); pal.setAttribute("aria-label", "Go to a session");
const input = el("input", "jump-q"); input.type = "text"; input.spellcheck = false;
input.setAttribute("autocomplete", "off");
const chip = el("span", "jump-scope", "Tray"); chip.hidden = true; chip.title = "Only the tray · ⌫ for everything";
const field = el("div", "jump-field"); field.append(chip, input);
export const DRAG_TYPE = "application/x-wohn-session";
let scope: "tray" | null = null;
function setScope(to: "tray" | null) {
  scope = to; chip.hidden = !to;
  input.placeholder = to ? "Search the tray…" : "Go to a session…";
  pal.setAttribute("aria-label", to ? "The tray" : "Go to a session");
}
const rows = el("div", "jump-rows"); rows.setAttribute("role", "listbox");
const foot = el("div", "jump-foot");
pal.append(field, rows, foot);
document.body.append(pal);

// (its open topics too, above the sessions, those waiting on you first: FUN-228: "⌘K … it's interesting entry
// point". ↵ on one opens its session's window, the topic over it; Talk aims your talk bar at it)
type Item = { s: Session; t?: undefined; more?: undefined; c?: undefined; depth?: number } | { t: Topic; s?: undefined; more?: undefined; c?: undefined }
  | { more: number; of: string; depth: number; s?: undefined; t?: undefined; c?: undefined }
  | { c: Topic; s?: undefined; t?: undefined; more?: undefined }
  | { p: PlayEntry; s?: undefined; t?: undefined; more?: undefined; c?: undefined }
  | { k: Card; s?: undefined; t?: undefined; more?: undefined; c?: undefined };          // (a ticket on the board: FUN-295)   // (a thing to try, from the Playground: FUN-262)
// (closed topics, FUN-252: found as you type, under Closed, and opened again; fetched each time ⌘K opens)
let closed: Topic[] = [];
const fetchClosed = () => api.allTopics().then((r) => { closed = r.topics.filter((t) => t.state === "done"); if (jumpOpen()) draw(); }, () => {});
type SItem = Extract<Item, { s: Session }>;
let sel = 0, shown: Item[] = [];
export const jumpOpen = () => !pal.hidden && !pal.classList.contains("closing");
let closing = 0;
/** the tray: ⌘K with only what's in it (or, open on the tray already, shut) */
export function openTray() { if (jumpOpen() && scope === "tray") toggleJump(false); else toggleJump(true, "tray"); }
export function toggleJump(open = !jumpOpen(), to: "tray" | null = null) {
  clearTimeout(closing); pal.classList.remove("closing");
  if (!open) {
    input.blur();
    // (it goes as it came, quicker: FUN-197)
    if (!pal.hidden) { pal.classList.add("closing"); closing = window.setTimeout(() => { pal.hidden = true; pal.classList.remove("closing"); }, 110); }
    return;
  }
  pal.hidden = false; pal.classList.remove("dragging");
  setScope(to); input.value = ""; sel = 0; draw(); void fetchClosed();
  requestAnimationFrame(() => focusQ());
}
/** the room changed: its list */
export function renderJump() {
  if (pal.hidden) return;
  draw();
  // (a topic closed or opened again meanwhile: the closed ones afresh)
  const ids = (state.room?.topics ?? []).map((t) => t.id).join(" ");
  if (ids !== openIds) { openIds = ids; void fetchClosed(); }
}
let openIds = "";

const ORDER = { waiting: 0, busy: 1, idle: 2, asleep: 3 } as const;
const home = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");
/** a folder as ⌘K shows and matches it: up to its project's root, a worktree named after it (FUN-229: ".claude/worktrees/…"
 *  is noise; "aud" found ".claude") */
function folder(cwd: string) {
  const m = /^(.*?)\/\.claude\/worktrees\/([^/]+)/.exec(cwd);
  return m ? { root: home(m[1]), shown: `${home(m[1])} · worktree ${m[2]}` } : { root: home(cwd), shown: home(cwd) };
}
/** q's letters in order in a */
function inOrder(a: string, q: string) { let i = 0; for (const c of a) if (c === q[i]) i++; return i === q.length; }
/** a few letters find it (FUN-229, tighter): in its name or its folder first, then its words' first letters (ds finds
 *  docs-site, wb wohn-builder); letters anywhere in its name, in order, only when nothing else is found
 *  (draw drops those below 1 then) */
function score(s: Session, q: string): number {
  if (!q) return 1;
  const name = s.name.toLowerCase(), all = `${name} ${folder(s.cwd).root.toLowerCase()}`;
  if (name.startsWith(q)) return 4;
  if (name.includes(q)) return 3;
  if (all.includes(q)) return 2;
  const initials = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w[0]).join("");
  if (inOrder(initials, q)) return 1;
  return inOrder(name, q) ? 0.5 : 0;
}
function topicScore(t: Topic, q: string) {
  if (!q) return 1;
  const a = t.title.toLowerCase(), all = `${a} ${t.project.toLowerCase()} ${(t.session ?? "").toLowerCase()}`;
  return a.startsWith(q) ? 4 : a.includes(q) ? 3 : all.includes(q) ? 2 : 0;
}
// (on a touch screen the search gets the caret only when it's tapped: as the list opens it would bring the keyboard up
// over half of it, FUN-326)
function focusQ() { if (!matchMedia("(pointer: coarse)").matches) input.focus(); }
// (on a touch screen a row's own buttons are behind one "…": the row itself opens, its name gets the width, and Close,
// which ends a topic, isn't a finger's width from Talk: FUN-326)
const coarse = () => matchMedia("(pointer: coarse)").matches;
function withActs(r: HTMLElement, acts: HTMLElement[]) {
  if (!coarse()) { r.append(...acts); return; }
  const dots = el("button", "jump-dots", "…"); dots.type = "button"; dots.ariaLabel = "More"; dots.title = "More";
  const box = el("div", "jump-acts"); box.append(...acts);
  dots.onclick = (e) => { e.stopPropagation(); r.classList.toggle("acts-open"); };
  box.onclick = (e) => e.stopPropagation();
  r.append(dots, box);
}
function topicRowEl(t: Topic, i: number) {
  const r = el("div", "jump-row jump-topic" + (i === sel ? " on" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
  const words = el("span", "jump-words");
  words.append(el("b", "", t.title), el("span", "jump-cwd", [t.project, t.next].filter(Boolean).join(" · ")));
  const talk = el("button", "jump-up", "Talk"); talk.type = "button"; talk.title = "Aim your talk bar at it";
  talk.onclick = (e) => { e.stopPropagation(); toggleJump(false); topicHooks.aim(t); };
  const close = closeTopicB(t, "jump-up jump-close", "Close", () => focusQ());
  r.append(projIcon(projectOfTopic(t), "pj-ic jump-ic"), words, whoChip(t));
  withActs(r, [talk, close]);
  r.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
  r.onclick = () => goTopic(t);
  return r;
}
/** a closed one: its project and when it closed; a tap, ↵ or Reopen opens it again */
function closedRowEl(t: Topic, i: number) {
  const r = el("div", "jump-row jump-topic jump-closed" + (i === sel ? " on" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
  const words = el("span", "jump-words");
  words.append(el("b", "", t.title), el("span", "jump-cwd", [t.project, `closed ${t.updated.replace("T", " ")}`].filter(Boolean).join(" · ")));
  const re = el("button", "jump-up", "Reopen"); re.type = "button"; re.title = "Open it again: back in the lists";
  re.onclick = (e) => { e.stopPropagation(); void reopen(t); };
  r.append(projIcon(projectOfTopic(t), "pj-ic jump-ic"), words, re);
  r.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
  r.onclick = () => void reopen(t);
  return r;
}
async function reopen(t: Topic) { await setTopicState(t, "open"); await fetchClosed(); focusQ(); }
function goTopic(t: Topic) {
  toggleJump(false);
  const s = sessionOfTopic(t);
  if (s) topicHooks.open(s); else topicHooks.aim(t);     // (with no session: talk about it, to the room's agent)
}
function draw() {
  const q = input.value.trim().toLowerCase(), tray = scope === "tray";
  const ts: Item[] = tray ? [] : sortedTopics().map((t) => ({ t, k: topicScore(t, q) })).filter((x) => x.k > 0).sort((a, b) => (q ? b.k - a.k : 0)).map((x) => ({ t: x.t }));
  const found = (state.room?.sessions ?? []).filter((s) => !tray || !s.place).map((s) => ({ s, k: score(s, q) }));
  const least = found.some((x) => x.k >= 1) || ts.length ? 1 : 0.5;     // (letters scattered only when nothing else is found)
  const ss: Item[] = found
    .filter((x) => x.k >= least)
    .sort(tray
      ? (a, b) => b.k - a.k || (b.s.active ?? 0) - (a.s.active ?? 0) || a.s.name.localeCompare(b.s.name)     // (the tray: the last busy first)
      : (a, b) => b.k - a.k || ORDER[a.s.status] - ORDER[b.s.status] || Number(!a.s.place) - Number(!b.s.place) || a.s.name.localeCompare(b.s.name))
    .map((x) => ({ s: x.s }));
  // (with nothing typed, a session started by another under it, a step in: FUN-229)
  const nested: Item[] = !q && !tray ? nest(ss.map((x) => x.s!), state.room?.sessions ?? []) : ss;
  const cs: Item[] = q && !tray ? closed.map((t) => ({ t, k: topicScore(t, q) })).filter((x) => x.k > 0).sort((a, b) => b.k - a.k).slice(0, 8).map((x) => ({ c: x.t })) : [];
  // (the Playground's things not tried yet, after the rest: found as you type, all of them when nothing is: FUN-262)
  const ps: Item[] = tray ? [] : (state.room?.playground?.entries ?? []).filter((e) => !e.tried)
    .filter((e) => !q || `${e.name} ${e.about} ${e.id}`.toLowerCase().includes(q)).slice(0, 6).map((p) => ({ p }));
  // (the board's tickets, under the sessions, only as you type: FUN-295)
  const ks: Item[] = q && !tray ? findCards(state.room?.board?.cards ?? [], q).map((k) => ({ k })) : [];
  shown = [...ts, ...nested, ...ks, ...cs, ...ps];
  sel = Math.max(0, Math.min(sel, shown.length - 1));
  if (!shown.length) {
    rows.replaceChildren(el("div", "jump-none", tray ? (q ? `Nothing in the tray called "${input.value.trim()}".` : "Nothing in the tray: every session is on the desk.")
      : q ? `No session, topic or ticket called "${input.value.trim()}".` : "No sessions."));
    footFor(); return;
  }
  const out: HTMLElement[] = [];
  if (ts.length) out.push(el("div", "jump-grp", "Topics"));
  ts.forEach((x, i) => out.push(topicRowEl(x.t!, i)));
  if (ts.length && ss.length) out.push(el("div", "jump-grp", "Sessions"));
  out.push(...nested.map((it, j) => { const i = ts.length + j;
    if (it.more) {
      const m = el("div", "jump-row jump-more kid" + (i === sel ? " on" : ""), `${it.more} more`); m.style.setProperty("--d", String(it.depth));
      m.setAttribute("role", "option");
      m.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
      m.onclick = () => { unfold(it.of); draw(); focusQ(); };
      return m;
    }
    const s = it.s!, depth = (it as SItem).depth ?? 0;
    const r = el("div", "jump-row" + (i === sel ? " on" : "") + (depth ? " kid" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
    if (depth) r.style.setProperty("--d", String(depth));
    // (its block's colour, ringed in the lamp's while it waits on you)
    const dot = el("span", "jump-dot " + (needsYou(s) ? "waiting" : s.status)); dot.style.background = "#" + colorOf(s).toString(16).padStart(6, "0");
    const words = el("span", "jump-words");
    // (not under the one that started it: who that was, after its folder)
    words.append(el("b", "", s.name + (s.main ? " · the room's agent" : "")), el("span", "jump-cwd", folder(s.cwd).shown + (s.parent && !depth ? ` · from ${s.parent.name}` : "")));
    const st = el("span", "jump-st " + (needsYou(s) ? "waiting" : s.status), needsYou(s) ? "needs you" : s.status === "busy" ? "working" : "idle");
    const where = el("span", "jump-where", s.place ? "desk" : "tray");
    r.append(dot, words, st);
    if (!tray) r.append(where);
    if (!s.place) {
      const up = el("button", "jump-up", "To the desk"); up.type = "button";
      up.onclick = (e) => { e.stopPropagation(); go(s, true); };
      withActs(r, [up]);
    }
    r.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
    r.onclick = () => go(s, false);
    // (one in the tray dragged onto the desk lands there: the list fades so the desk shows, and goes once it's dropped)
    if (!s.place) {
      r.draggable = true;
      r.ondragstart = (e) => { e.dataTransfer!.setData(DRAG_TYPE, s.key); e.dataTransfer!.effectAllowed = "move"; requestAnimationFrame(() => pal.classList.add("dragging")); };
      r.ondragend = (e) => { pal.classList.remove("dragging"); if (e.dataTransfer?.dropEffect !== "none") toggleJump(false); };
    }
    return r;
  }));
  if (ks.length) out.push(el("div", "jump-grp", "On the board"));
  ks.forEach((x, j) => out.push(cardRowEl((x as { k: Card }).k, ts.length + nested.length + j)));
  if (cs.length) out.push(el("div", "jump-grp", "Closed"));
  cs.forEach((x, j) => out.push(closedRowEl(x.c!, ts.length + nested.length + ks.length + j)));
  if (ps.length) out.push(el("div", "jump-grp", "Playground · things to try"));
  ps.forEach((x, j) => out.push(playRowEl((x as { p: PlayEntry }).p, ts.length + nested.length + ks.length + cs.length + j)));
  rows.replaceChildren(...out);
  footFor();
}
/** a ticket on the board (FUN-295): its id, its title, its column; a tap or ↵ opens its card over the room */
function cardRowEl(c: Card, i: number) {
  const r = el("div", "jump-row jump-card" + (i === sel ? " on" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
  const words = el("span", "jump-words"), title = el("b", "");
  title.append(el("span", "jump-card-id", c.id), " ", c.title);
  words.append(title);
  const col = colOf(c);
  r.append(el("span", "jump-dot jump-card-dot"), words, el("span", `jump-st jump-col b-${col.replace(/\s/g, "").toLowerCase()}`, col));
  r.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
  r.onclick = (e) => { if ((e.metaKey || e.ctrlKey) && c.url) goTracker(c); else goCard(c); };
  return r;
}
function goCard(c: Card) { toggleJump(false); openCard(c); }
function goTracker(c: Card) { if (!c.url) return; toggleJump(false); window.open(c.url, "_blank", "noopener"); }
/** the foot says what ↵ does for the row chosen: a ticket's, or a session's */
const FOOT = "↑↓ to choose · ↵ opens · ⇧↵ to the desk · Esc closes";
function footFor() {
  const it = shown[sel];
  const k = it && "k" in it ? it.k : undefined;
  const name = trackerName(), where = name === "the main session" ? "its page" : name;
  foot.textContent = k ? `↑↓ to choose · ↵ opens its card${k.url ? ` · ⌘↵ opens it in ${where}` : ""} · Esc closes` : FOOT;
}
/** a thing to try (FUN-262): its name and what it is; a tap or ↵ takes it off the shelf's Playground row, its card by it */
function playRowEl(p: PlayEntry, i: number) {
  const r = el("div", "jump-row jump-play" + (i === sel ? " on" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
  const words = el("span", "jump-words");
  words.append(el("b", "", p.name), el("span", "jump-cwd", p.about));
  r.append(el("span", "jump-dot jump-play-dot"), words, el("span", "jump-st", p.ready ? "Try" : "needs more"));
  r.onmouseenter = () => { if (sel !== i) { sel = i; mark(); } };
  r.onclick = () => goPlay(p);
  return r;
}
function goPlay(p: PlayEntry) {
  toggleJump(false);
  void import("./atshelf.ts").then((m) => m.tapOnShelf("plate", "play:" + p.id));
}
function mark() {
  const rs = [...rows.querySelectorAll<HTMLElement>(".jump-row")];
  rs.forEach((r, i) => { r.classList.toggle("on", i === sel); r.setAttribute("aria-selected", String(i === sel)); });
  rs[sel]?.scrollIntoView({ block: "nearest" });
  footFor();
}
async function go(s: Session, toDesk: boolean) {
  toggleJump(false);
  if (toDesk && !s.place) { try { await api.place(s.key, "anywhere"); } catch (err) { toast(String(err)); } }
  openSession(s);
}
input.oninput = () => {
  // ("tray " or "in:tray" typed: into the tray's scope, the words after it kept)
  const m = !scope && /^(?:in:tray\b\s*|tray\s+)/i.exec(input.value);
  if (m) { setScope("tray"); input.value = input.value.slice(m[0].length); }
  sel = 0; draw();
};
input.onkeydown = (e) => {
  // (⌘↵ on a ticket: it in its tracker, FUN-295)
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.isComposing) {
    const it = shown[sel];
    if (it && "k" in it && it.k) { e.preventDefault(); if (it.k.url) goTracker(it.k); else goCard(it.k); }
    return;
  }
  if (e.metaKey || e.ctrlKey) return;                     // (⌘K again: main.ts closes it)
  if (e.key === "Backspace" && scope && !input.value && input.selectionStart === 0) { e.preventDefault(); setScope(null); sel = 0; draw(); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (shown.length) { sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; mark(); }
  } else if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    const it = shown[sel]; if (it && "k" in it && it.k) goCard(it.k); else if (it && "p" in it && it.p) goPlay(it.p); else if (it?.t) goTopic(it.t); else if (it?.c) void reopen(it.c); else if (it?.s) go(it.s, e.shiftKey); else if (it?.more) { unfold(it.of); draw(); }
  } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); toggleJump(false); }
};
// a click outside it puts it away
addEventListener("pointerdown", (e) => { if (!pal.hidden && !pal.contains(e.target as Node)) toggleJump(false); }, true);
