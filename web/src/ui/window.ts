// A session's window: one tap on its block opens it (the person, 12-12: "can we make it one, and can have other window to
// control if we want other interaction"). Two tabs: Conversation, the chat (ui/chat/), and Terminal, the live
// `claude attach` (background sessions only). F, or the button beside the tabs, takes it full screen, with the sessions
// down the left as in an earlier hub app's desktop layout (the main session first, then those waiting for you, then those working,
// then the rest), so you can go from one conversation to the next; F again goes back to the window over the room, and
// Esc closes it. URL switches for screenshots: ?open=<session>&full=1&tab=conversation|terminal.
import { wakeIfAsleep } from "./wake.ts";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import type { Session } from "../api.ts";
import { $, el, needsYou, sessionOf, state, typingInField } from "./common.ts";
import { Chat } from "./chat/chat.ts";
import { ICON } from "./chat/icons.ts";
import { viewerOpen } from "./chat/viewer.ts";
import { miniBlock, drawMini } from "./miniblock.ts";
import { statusLineEl } from "./statusline.ts";
import { modelInHead } from "./model.ts";
import { usable, siteLink } from "./sites.ts";
import { projChip, projSig, projectMenu } from "./project.ts";
import { toggleLookCard, refreshLookCard, closeLookCard } from "./lookcard.ts";
import { api, paneName, typedIn, messaged } from "../api.ts";
import { flyToTray, stayOnDesk } from "../scene/blocks.ts";
import { askInPlace } from "./askinplace.ts";
import { topicStrip, topicHooks } from "./topics.ts";
import { nest, unfold, type Nested } from "./family.ts";
import { onOut, noteFor } from "./chat/outbox.ts";

type Tab = "conversation" | "terminal" | "play";
const q = new URLSearchParams(location.search);
const win = $("#win");
win.classList.add("w");
win.replaceChildren();

// ---------- the frame ----------
const side = el("aside", "w-side"), main = el("section", "w-main");
const sideHead = el("div", "w-side-head"), find = el("input", "w-find"), list = el("div", "w-list");
find.placeholder = "Find a session"; find.spellcheck = false;
const findIcon = el("span", "w-find-icon"); findIcon.innerHTML = ICON.search;
sideHead.append(el("div", "w-side-title", "Sessions"), el("div", "w-find-box"));
sideHead.lastElementChild!.append(findIcon, find);
side.append(sideHead, list);

// (its block, small, as it sits on the desk: a tap changes its look; a tap on its name renames it, FUN-218)
const head = el("header", "w-head"), dot = miniBlock(null, "m", "button"), title = el("div", "w-title");
dot.title = "Its block: change its colour and screen";
dot.onclick = () => { const s = current ? sessionOf(current) : null; if (s) toggleLookCard(s, dot); };
const nameEl = el("b", "w-name"), subEl = el("div", "w-sub");
// ("Project › session": its project first, a tap on it its shelf card, FUN-225)
const nameRow = el("div", "w-name-row");
let projEl: HTMLElement = el("span"), projShown = "";
// (and who started it, FUN-229: "Wohn › my-app"; a tap on it opens that one)
const parentEl = el("span", "pj-chip w-parent"); parentEl.hidden = true;
parentEl.setAttribute("role", "button");
parentEl.addEventListener("mousedown", (e) => e.preventDefault());
parentEl.addEventListener("click", (e) => { e.stopPropagation(); const p = current ? sessionOf(current)?.parent : null; const ps = p?.key ? sessionOf(p.key) : null; if (ps) openSession(ps); });
// (come here from another thread's notice in the sidebar, FUN-264: back to where you were, by this, ⌥← or Esc)
const backEl = el("button", "pj-chip w-back"); backEl.type = "button"; backEl.hidden = true;
backEl.addEventListener("mousedown", (e) => e.preventDefault());
backEl.onclick = (e) => { e.stopPropagation(); threadBack(); };
nameRow.append(backEl, projEl, parentEl, nameEl);
title.append(nameRow, subEl);
const tabsEl = el("div", "w-tabs");
const fullB = el("button", "ib w-fullb"), closeB = el("button", "ib w-close");
// back to the tray, or onto the desk for one in the tray (the person: "we need to have a way to put session back to tray
// from here"); the main session has none. Its icon only; its words with ⌥ held (FUN-229)
const trayB = el("button", "ib w-trayb");
trayB.onclick = () => { const s = current ? sessionOf(current) : null; if (s) askMove(s, trayB); };
closeB.innerHTML = ICON.close; closeB.title = "Close (Esc)"; closeB.ariaLabel = "Close";
// stopped, for one that can be (one Wohn started), asked first in its place as going back to the tray is (FUN-244)
const stopB = el("button", "ib w-stopb");
stopB.innerHTML = ICON.stop + `<span class="ib-lbl">Stop</span>`; stopB.title = "Stop it";
stopB.onclick = () => {
  const s = current ? sessionOf(current) : null;
  // (its window closes, as it would going to the tray: open, an asleep session wakes, FUN-206; its block sleeps on the desk)
  if (s) askInPlace(stopB, "Stop it?", () => {
    api.stop(s.key).then(() => { if (current === s.key) closeWindow(); }, (e) => subNote(String((e as Error).message ?? e)));
  });
};
// (on a phone, full screen, the sessions down the side behind a button at the head's far left: FUN-334)
const sideB = el("button", "ib w-sideb");
sideB.innerHTML = ICON.side + `<i class="side-wait"></i>`; sideB.title = "Sessions"; sideB.ariaLabel = "Sessions";
sideB.onclick = () => openSheet();
head.append(sideB, dot, title, tabsEl, stopB, trayB, fullB, closeB);
const body = el("div", "w-body"), termBox = el("div", "w-term"), screen = el("div", "screen"), chatBox = el("div", "w-chat");
termBox.append(screen);
// (its project's program, or a shell, in a terminal the server keeps: FUN-241)
const playBox = el("div", "w-term w-play"), pscreen = el("div", "screen"), phint = el("div", "w-play-hint");
playBox.append(pscreen, phint);
body.append(chatBox, termBox, playBox);
// (its topic, under its head: FUN-228, the person's "B", a first pass)
const strip = el("div", "tp-strip"); strip.hidden = true;
main.append(head, strip, body);
win.append(side, main);

export const chat = new Chat();
// (a row's move button: its own, not the row's open; one listener on the list, as its rows are made anew)
list.addEventListener("click", (e) => {
  const m = (e.target as HTMLElement).closest<HTMLElement>(".w-row-move");
  if (!m) return;
  e.stopPropagation(); e.preventDefault();
  const s = sessionOf(m.dataset.key ?? null);
  if (s) askMove(s, m);
}, true);
/** to the tray, asked first in the button's place; onto the desk, straight away */
function askMove(s: Session, at: HTMLElement) {
  if (!s.place) { moveIt(s); return; }
  askInPlace(at, "Back to the tray?", () => moveIt(s));
}
/** to the tray (closing its window, gliding there as one carried), or onto the desk where there's room */
async function moveIt(s: Session) {
  try {
    if (s.place) {
      const going = flyToTray(s.key);
      if (current === s.key) closeWindow();
      await going;
      try { await api.place(s.key, "tray"); } catch (e) { stayOnDesk(s.key); throw e; }
    } else await api.place(s.key, "anywhere");
  } catch (e) { subNote(String((e as Error).message ?? e)); }
}
chatBox.append(chat.el);
chat.onTerminal = () => showTab("terminal");
chat.onEscape = () => { if (!threadBack()) closeWindow(); };   // (come from another thread: back there first, FUN-264)

let current: string | null = null, tab: Tab = "conversation", full = false;
let firstOpen = true;
// (not one that's asleep: attaching would bring its old self back beside the one being woken, FUN-206)
const canTerm = (s: Session | null) => !!s && s.can.terminal && s.status !== "asleep";
const pref = (): Tab | null => { try { return localStorage.getItem("wohn:tab") as Tab | null; } catch { return null; } };

export const windowOpen = () => current !== null;
export const chatShown = () => current !== null && tab === "conversation";
export const isFull = () => full;
/** what the window shows, for what you see (sight.ts) */
export const windowShows = () => (current ? { key: current, tab, full } : null);
// (opened from your tag with Tab, it goes back there when it closes: FUN-221: "when I enter with tab, and ESC
// out, I want to see the typing mode")
let back: (() => void) | null = null;
export function openSession(s: Session, o: { full?: boolean; tab?: Tab; back?: () => void; from?: string } = {}) {
  back = o.back ?? null;
  cameFrom = o.from ?? null;
  wakeIfAsleep(s.key);                                   // (asleep: opening it wakes it, FUN-206)
  // (on a touch screen every way in is a tap's: full screen, on its conversation, no keyboard, whether from a block, a
  // row of the list, a topic, a slip's name or a link: FUN-321, FUN-326)
  if (coarse()) { o.full ??= true; o.tab ??= "conversation"; }
  if (firstOpen) {
    firstOpen = false;
    if (q.get("full")) o.full = true;
    const t = q.get("tab");
    if (t === "conversation" || t === "terminal" || t === "play") o.tab = t;
  }
  if (current !== s.key) { closeTerm(); closePlay(); chat.pause(); }
  current = s.key;
  win.classList.add("open");
  if (o.full !== undefined) setFull(o.full);
  showTab(o.tab ?? (canTerm(s) ? pref() ?? "terminal" : "conversation"), false);
  refreshWindow();
  intoLine();
  changed();
}
// ---------- one thread to another (FUN-264): a notice in the full-screen sidebar takes you to its thread ----------
let cameFrom: string | null = null;
/** the window's place changed (opened, closed, full screen or not, another tab): the slips find their places (ui/asks.ts) */
const changed = () => { dispatchEvent(new Event("wohn:window")); renderBack(); };
function renderBack() {
  const s = cameFrom && current && full ? sessionOf(cameFrom) : null;
  backEl.hidden = !s;
  if (s) { backEl.textContent = `← ${s.name}`; backEl.title = `Back to ${s.name} (⌥← or Esc)`; }
}
/** to another session's thread, full screen, on its conversation, with the way back to this one */
export function goToThread(s: Session) {
  const from = current, keepBack = back;
  openSession(s, { full: true, tab: "conversation", ...(keepBack ? { back: keepBack } : {}), ...(from && from !== s.key ? { from } : {}) });
}
/** back to the thread you came from; false when there's none */
export function threadBack(): boolean {
  const s = cameFrom ? sessionOf(cameFrom) : null;
  if (!s || !current || !full) return false;
  const keepBack = back;
  openSession(s, { full: true, tab: "conversation", ...(keepBack ? { back: keepBack } : {}) });
  return true;
}
// (FUN-261: "when I enter the full conversation view with tab, the input field is not focused": a window opened on its
// conversation puts the caret in the message box, ready to type; Esc there still closes it. Not on a touch screen,
// where it would bring the keyboard up over the conversation each time.)
const coarse = () => matchMedia("(pointer: coarse)").matches;
function intoLine() {
  if (tab !== "conversation" || coarse()) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (current && tab === "conversation") chat.focus(); }));
}
export function closeWindow() {
  // (the keyboard goes with it: the caret out of the message box, FUN-321)
  if (win.contains(document.activeElement)) (document.activeElement as HTMLElement | null)?.blur?.();
  closeLookCard();
  closeTerm(); closePlay(); chat.pause();
  closeSheet();
  current = null; setFull(false); cameFrom = null;
  win.classList.remove("open");
  changed();
  const b = back; back = null; b?.();
}
closeB.onclick = closeWindow;
fullB.onclick = () => setFull(!full);

function setFull(on: boolean) {
  if (on === full) return;
  full = on;
  win.classList.toggle("full", on);
  win.classList.remove("swap"); void win.offsetWidth; win.classList.add("swap");
  fullB.innerHTML = on ? ICON.collapse : ICON.expand;
  fullB.title = on ? "Back to the room (F)" : "Full screen (F)";
  queueMicrotask(changed);
  if (on) { find.value = ""; renderSide(); }
}
fullB.innerHTML = ICON.expand; fullB.title = "Full screen (F)";

// the room changed: the head, the tabs, the sessions down the side, and a session that has ended
export function refreshWindow() {
  paintSideWait();
  if (sheetOpen && !current) renderSide();
  if (!current) return;
  // (woken, a session has a new key: the window stays with it, and goes to its terminal if that's where you were)
  if (!sessionOf(current)) {
    const now = state.room?.sessions.find((x) => x.was?.includes(current!));
    if (now) {
      current = now.key;
      if (canTerm(now) && pref() !== "conversation") showTab("terminal", false);
      else if (tab === "conversation") chat.follow(current);    // (its conversation, the field you type in and what you sent go with it)
    }
  }
  const s = sessionOf(current);
  if (!renamingName) { nameEl.textContent = s ? s.name : "(ended)"; nameEl.title = s ? (s.can.rename ? "Rename it" : s.name) : ""; }
  nameEl.classList.toggle("editable", !!s?.can.rename);
  trayB.hidden = !s || s.main;
  stopB.hidden = !s || s.main || !s.can.stop || s.status === "asleep";
  if (s && !s.main && trayB.dataset.on !== (s.place ? "desk" : "tray")) {
    trayB.dataset.on = s.place ? "desk" : "tray";
    trayB.innerHTML = (s.place ? ICON.tray : ICON.desk) + `<span class="ib-lbl">${s.place ? "Back to the tray" : "To the desk"}</span>`;
    trayB.title = s.place ? "Back to the tray" : "To the desk";
  }
  // (its project; a tap sets or corrects it, FUN-274: the room's guess from its work shows as such; none: "+ Project")
  const pjSig = `${s?.key}|${projSig(s?.project)}|${s?.project?.from ?? ""}|${s?.projectNone ? 1 : 0}|${s?.main ? 1 : 0}`;
  if (pjSig !== projShown) {
    projShown = pjSig;
    const tap = (c: HTMLElement) => { const now = current ? sessionOf(current) : null; if (now) projectMenu(now, c); };
    let n: HTMLElement = el("span");
    if (s?.project) n = s.main ? projChip(s.project) : projChip(s.project, tap);
    else if (s && !s.main) {
      n = el("span", "pj-chip pj-set", "+ Project"); n.setAttribute("role", "button"); n.title = "Its project: set it";
      n.addEventListener("mousedown", (e) => e.preventDefault());
      n.addEventListener("click", (e) => { e.stopPropagation(); tap(n); });
    }
    projEl.replaceWith(n); projEl = n;
  }
  const par = s?.parent;
  parentEl.hidden = !par;
  if (par && parentEl.dataset.sig !== par.name + "|" + (par.key ?? "")) {
    parentEl.dataset.sig = par.name + "|" + (par.key ?? "");
    parentEl.replaceChildren(el("span", "pj-name", par.name), el("span", "pj-sep", "›"));
    parentEl.title = par.key ? `Started by ${par.name}: open it` : `Started by ${par.name} (not running)`;
    parentEl.classList.toggle("gone", !par.key);
  }
  drawMini(dot, s);
  refreshLookCard();
  // (its status line first, the person's own: FUN-219; then its folder by its last name, the whole path on hover, left
  // out when the branch already says it, as a worktree's does)
  const bits: string[] = [];
  const home = s ? s.cwd.replace(/^\/Users\/[^/]+/, "~") : "", last = home.split("/").filter(Boolean).pop() ?? home;
  if (s) {
    // (left out when the branch says it, or its project is that folder: FUN-225)
    const projDir = s.project?.folder.replace(/^\/Users\/[^/]+/, "~");
    // (working elsewhere than where it started, its project from its work or set: its project's folder, FUN-274)
    const elsewhere = !!s.project?.from && !!projDir && home !== projDir && !home.startsWith(projDir + "/");
    if (elsewhere) bits.push(projDir!.split("/").pop()!);
    else if (!s.statusline?.branch?.endsWith(last) && projDir !== home) bits.push(last);
    // (another agent than Claude Code says which: "Codex", or "Codex · in a terminal" where Wohn only reads it)
    const other = s.agent !== "claude" ? s.agentName : null;
    bits.push(s.main ? (other ? `the room's agent · ${other}` : "the room's agent") : typedIn(s) ? other ?? "background" : other ? `${other} · in ${paneName(s)}` : `in ${paneName(s)}`);
    if (s.status === "asleep") bits.push(s.asleep?.why === "switching" ? `switching to ${s.asleep.to ?? "another model"}…` : s.asleep?.waking ? "waking…" : "asleep");
    if (needsYou(s)) bits.push("needs you" + (s.waitingFor ? `: ${s.waitingFor}` : s.posed?.length ? `: ${s.posed[0].text}` : ""));
    else if (s.status === "busy") bits.push("working");
  }
  subEl.replaceChildren();
  const slEl = s?.statusline ? statusLineEl(s.statusline) : null;
  if (slEl) subEl.append(slEl, " · ");
  // (its model: in the status line, or a chip of its own; tappable where it can be switched from here, FUN-265)
  if (s) subEl.append(...modelInHead(s, slEl));
  // (what it hosts, a tap away, in a new tab, before what may be cut off at the end: FUN-222)
  for (const u of usable(s?.sites)) subEl.append(siteLink(u), " · ");
  subEl.append(bits.join(" · "));
  const pd = s?.project?.folder.replace(/^\/Users\/[^/]+/, "~");
  subEl.title = s?.project?.from && pd && home !== pd && !home.startsWith(pd + "/") ? `started in ${home}, working in ${s.project.name} (${pd})` : home;
  if (note && note.until > Date.now()) subEl.append(el("span", "w-name-note", " · " + note.t));
  win.classList.toggle("waiting", !!s && needsYou(s));
  topicStrip(s, strip);
  renderTabs();
  if (tab === "terminal" && !canTerm(s)) showTab("conversation", false);
  if (tab === "conversation") chat.refresh();
  if (full) renderSide();
}
function renderTabs() {
  const s = sessionOf(current);
  tabsEl.replaceChildren(...(["conversation", "terminal", "play"] as Tab[]).map((k) => {
    const b = el("button", "w-tab" + (k === tab ? " on" : "") + (k === "play" && !s?.run ? " quiet" : ""));
    if (k === "play") {
      // (Play when its project has a run command, `wohn run`; else, quieter, a shell in its folder)
      b.innerHTML = (s?.run ? ICON.play : ICON.shell) + `<span>${s?.run ? "Play" : "Shell"}</span>`;
      b.title = s?.run ? `Play: ${s.run}` : "A shell in its folder";
      b.onclick = () => showTab("play");
      return b;
    }
    b.innerHTML = (k === "terminal" ? ICON.terminal : ICON.chat) + `<span>${k === "terminal" ? "Terminal" : "Conversation"}</span>`;
    if (k === "terminal" && !canTerm(s)) {
      b.disabled = true;
      b.title = s && messaged(s) ? `It runs in ${paneName(s)}: Wohn can only message it and read it` : s?.status === "asleep" ? "Asleep: it's waking" : "Not running";
    }
    b.onclick = () => showTab(k);
    if (!b.disabled) b.title = `${k === "terminal" ? "Terminal" : "Conversation"} · Ctrl+\` switches`;
    return b;
  }));
}
function showTab(k: Tab, remember = true) {
  const s = sessionOf(current);
  if (k === "terminal" && !canTerm(s)) k = "conversation";
  if (k === "play" && !s) k = "conversation";
  if (remember && canTerm(s) && k !== "play") try { localStorage.setItem("wohn:tab", k); } catch {}
  if (k !== "conversation" && tab === "conversation") chat.keepPlace();   // (before it's hidden: hidden, it reads 0)
  tab = k; renderTabs(); queueMicrotask(changed);
  win.classList.toggle("on-term", k === "terminal");
  win.classList.toggle("on-play", k === "play");
  if (k === "play") { chat.pause(); const mode = s!.run ? "run" : "shell"; if (!P || P.key !== s!.key || P.mode !== mode) openPlay(s!, mode); else { P.fit.fit(); P.term.focus(); } return; }
  // (each side keeps its place, FUN-226: the conversation where you were reading, the terminal still attached, as it was,
  // until the window closes or turns to another session)
  if (k === "terminal") { chat.pause(); if (!T || T.key !== s!.key) openTerm(s!); else { T.fit.fit(); T.term.focus(); } }
  else {
    if (T && T.key !== current) closeTerm();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (current) chat.open(current);
    requestAnimationFrame(() => chat.backToPlace());
  }
}
/** Ctrl+\` (FUN-226: "how to create a way to toggle the mode with hotkey"): the open window turns between its
 *  conversation and its terminal, from wherever you are in it: the message box, or the terminal (its shell never gets it) */
export const isTabKey = (e: KeyboardEvent) => e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.code === "Backquote" || e.key === "\`");
/** the open window to its conversation (from its terminal or Play), as for a topic talked about there (FUN-266) */
export function switchToChat() { if (current && tab !== "conversation") showTab("conversation"); }
export function switchTab(): boolean {
  if (!current) return false;
  const s = sessionOf(current);
  if (tab === "conversation" && !canTerm(s)) { subNote(s && messaged(s) ? `It runs in ${paneName(s)}: no terminal here` : "No terminal for it now"); return true; }
  showTab(tab === "terminal" ? "conversation" : "terminal");
  if (tab === "conversation") chat.focus();
  return true;
}
addEventListener("keydown", (e) => { if (isTabKey(e) && current && !playFocused()) { e.preventDefault(); e.stopPropagation(); switchTab(); } }, true);

// ---------- the sessions down the side (full screen) ----------
const RANK = { waiting: 1, busy: 2, idle: 3, asleep: 4 } as const;
let sideSig = "";
function renderSide() {
  const f = find.value.trim().toLowerCase();
  const all = (state.room?.sessions ?? [])
    .filter((s) => !f || s.name.toLowerCase().includes(f) || s.cwd.toLowerCase().includes(f))
    .sort((a, b) => Number(b.main) - Number(a.main) || RANK[a.status] - RANK[b.status] || Number(!!b.place) - Number(!!a.place) || a.name.localeCompare(b.name));
  // (a session started by another goes under it, a step in, wherever that one is: FUN-229; the groups go by the first)
  // (one asleep too, where it lies: it wasn't listed at all, so it couldn't be woken from here, FUN-316)
  const groupOf = (s: Session) => s.main ? "" : needsYou(s) ? "Needs you" : s.status === "busy" ? "Working"
    : s.status === "idle" || s.status === "asleep" ? (s.place ? "On the desk" : "In the tray") : null;
  const chunks: Nested[][] = [];
  for (const n of nest(all, state.room?.sessions ?? [])) { if (n.depth === 0) chunks.push([n]); else chunks[chunks.length - 1]?.push(n); }
  const groups: [string, Nested[]][] = ["", "Needs you", "Working", "On the desk", "In the tray"]
    .map((label) => [label, chunks.filter((c) => "s" in c[0] && groupOf(c[0].s) === label).flat()]);
  const out: HTMLElement[] = [];
  for (const [label, ns] of groups) {
    if (!ns.length) continue;
    if (label) out.push(el("div", "w-group", label));
    for (const n of ns) {
      if (!("s" in n)) {
        const m = el("button", "w-row w-more", `${n.more} more`); m.style.setProperty("--d", String(n.depth));
        m.onclick = () => { unfold(n.of); sideSig = ""; renderSide(); };
        out.push(m); continue;
      }
      const s = n.s;
      const r = el("button", "w-row " + s.status + (s.key === current ? " on" : "") + (s.main ? " main" : "") + (n.depth ? " kid" : ""));
      if (n.depth) r.style.setProperty("--d", String(n.depth));
      r.dataset.key = s.key;
      const top = el("div", "w-row-top");
      top.append(el("span", "w-dot " + s.status), el("span", "w-row-name", s.name));
      if (messaged(s)) { const k = el("span", "w-kind", s.host ?? "Terminal"); k.title = `Runs in ${paneName(s)}: message + read`; top.append(k); }
      const folder = s.cwd.replace(/^\/Users\/[^/]+/, "~").split("/").slice(-2).join("/");
      const sub = needsYou(s) ? `needs you${s.waitingFor ? ": " + s.waitingFor : s.posed?.length ? ": " + s.posed[0].text : ""}` : s.status === "busy" ? "working" : folder;
      const subLine = el("div", "w-row-sub", sub);
      subLine.dataset.base = sub;
      subLine.title = s.cwd;                              // (its path on its own line only: FUN-222)
      r.append(top, subLine);
      // (back to the tray, or onto the desk, on the row as the pointer is on it)
      if (!s.main) {
        const m = el("span", "w-row-move"); m.setAttribute("role", "button");
        m.innerHTML = s.place ? ICON.tray : ICON.desk; m.title = s.place ? "Back to the tray" : "To the desk";
        m.dataset.key = s.key;
        top.append(m);
      }
      r.onclick = () => {
        // (from the panel on a phone: to its conversation, full screen, and the panel goes; FUN-334)
        if (sheetOpen) { closeSheet(); if (s.key !== current) openSession(s, { full: true, tab: "conversation" }); return; }
        openSession(s, { tab: tab === "terminal" && canTerm(s) ? "terminal" : "conversation" });
      };
      out.push(r);
    }
  }
  if (!out.length) out.push(el("div", "w-empty", f ? "No session by that name." : "No sessions running."));
  // (made again only when something in it changed: rows replaced under the pointer every few seconds left a row's
  // tooltip, "wayside-55 /Users/…/wayside", hanging over the window's head as if it were its own, FUN-222)
  const sig = out.map((x) => x.outerHTML).join("");
  if (sig === sideSig) return;
  sideSig = sig;
  const sc = list.scrollTop;
  list.replaceChildren(...out);
  list.scrollTop = sc;
  paintSending();
}
/** a row whose session has a message on its way says so, in place of its second line (FUN-293) */
function paintSending() {
  for (const r of list.querySelectorAll<HTMLElement>(".w-row[data-key]")) {
    const sub = r.querySelector<HTMLElement>(".w-row-sub"), note = noteFor(r.dataset.key!);
    if (!sub) continue;
    const t = note ?? sub.dataset.base ?? "";
    if (sub.textContent !== t) sub.textContent = t;
    sub.classList.toggle("sending", !!note);
  }
}
onOut(paintSending);
find.addEventListener("input", renderSide);
find.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { const first = list.querySelector<HTMLButtonElement>(".w-row"); first?.click(); }
  if (e.key === "Escape") { e.preventDefault(); if (find.value) { find.value = ""; renderSide(); } else find.blur(); }
});
// ---------- on a phone, the sessions down the side as a panel over it all (FUN-334) ----------
// The person, on his iPhone: "Of the conversations I need an entry for the side panel". Full screen on a phone the list
// isn't beside the conversation (no room, FUN-301); a button at the head's far left, and a round one at the room's
// bottom left across from the light's, bring it in from the left over what's there, 86% wide, the rest dimmed. A tap
// on a session goes to its conversation and it goes; a tap on the dimmed part, a swipe to the left or Esc closes it.
// It is the list itself, moved into the panel while it's open and back into the window after.
const narrow = matchMedia("(max-width: 560px)");
const sheet = el("div", "side-sheet"), scrim = el("div", "side-scrim");
sheet.hidden = true; sheet.append(scrim);
sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "Sessions");
const roomCorner = el("div", "side-corner"), roomB = el("button", "round side-room");
roomB.type = "button"; roomB.innerHTML = ICON.side + `<i class="side-wait"></i>`; roomB.title = "Sessions"; roomB.ariaLabel = "Sessions";
roomB.onclick = () => openSheet();
roomCorner.append(roomB);
document.body.append(sheet, roomCorner);
let sheetOpen = false;
/** the list moved into the panel and shown, still out of sight (opened, or brought in by a drag) */
function showSheet() {
  find.value = ""; sheet.append(side); sheet.hidden = false;
  sideSig = ""; renderSide();
  list.querySelector(".w-row.on")?.scrollIntoView({ block: "nearest" });
}
function openSheet() {
  if (sheetOpen) return;
  sheetOpen = true;
  showSheet();
  void sheet.offsetWidth; sheet.classList.add("in");
}
function closeSheet() {
  if (!sheetOpen) return;
  sheetOpen = false;
  if (side.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  sheet.classList.remove("in");
  setTimeout(() => { if (!sheetOpen) { sheet.hidden = true; win.prepend(side); } }, 230);
}
scrim.onclick = closeSheet;
// ---------- dragged in and out under the finger (FUN-374) ----------
// The person: "Can we actually support drag to show the menu". In a full-screen conversation on a touch screen a drag
// to the right, from anywhere in it (Safari's left edge is its own "back"), brings the panel in under the finger, the
// shade darkening with it; let go past a third of its width, or with a flick, and it opens, else it slides back. A
// drag to the left on the panel or the shade takes it out the same way. A touch is the page's until it has gone 10 px:
// sideways, clearly more than up or down, it's the panel's from then on; otherwise it scrolls as ever. It's never the
// panel's from the message box or the voice's line, with a picture open, with text selected or after a long press (a
// selection), with two fingers, or where what's under it can still scroll that way (a wide code block or table).
// The button stays. With less movement asked for it doesn't follow, it opens or shuts.
type Drag = { x: number; y: number; at: number; mode: "open" | "close"; on: boolean; w: number; p: number; v: { x: number; t: number }[] };
let drag: Drag | null = null, quietUntil = 0;
const DECIDE = 10, LONG_PRESS_MS = 450;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const selecting = () => { const s = getSelection(); return !!s && !s.isCollapsed && !!s.toString().trim(); };
/** something under the finger that can still scroll sideways the way it's going: it's that's */
function scrollsThatWay(t: EventTarget | null, right: boolean): boolean {
  for (let n = t instanceof Element ? t : null; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth <= n.clientWidth + 1) continue;
    const ox = getComputedStyle(n).overflowX;
    if (ox !== "auto" && ox !== "scroll") continue;
    if (right ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
  }
  return false;
}
const notHere = (t: EventTarget | null) => t instanceof Element && !!t.closest("textarea, input, select, [contenteditable=true], .c-compose, .vstop, #say");
/** where the panel stands: p px of its width in (0 out, w all in) */
function placePanel(p: number, w: number) {
  side.style.transform = `translateX(${Math.round(p - w)}px)`;
  scrim.style.opacity = String(Math.max(0, Math.min(1, p / w)));
}
/** let go: to open or to shut, gliding from where it stands */
function settle(open: boolean) {
  sheet.classList.remove("dragging");
  void sheet.offsetWidth;
  side.style.transform = ""; scrim.style.opacity = "";
  if (open) {
    sheetOpen = true; sheet.classList.add("in");
    // (the keyboard goes down as it opens)
    if (document.activeElement instanceof HTMLElement && !side.contains(document.activeElement)) document.activeElement.blur();
  } else {
    sheetOpen = true;                              // (closeSheet's own way out: the list back in the window after)
    sheet.classList.add("in"); closeSheet();
  }
}
function startDrag(e: TouchEvent, mode: "open" | "close") {
  const t = e.touches[0];
  drag = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, at: performance.now(), mode, on: false, w: 0, p: 0, v: [{ x: t.clientX, t: performance.now() }] } : null;
  if (drag && (selecting() || notHere(e.target))) drag = null;
}
function moveDrag(e: TouchEvent) {
  if (!drag) return;
  const t = e.touches[0];
  if (e.touches.length !== 1 || !t) { if (drag.on) settle(drag.mode === "close"); drag = null; return; }
  const dx = t.clientX - drag.x, dy = t.clientY - drag.y;
  // (where the finger was, from the touch's start: a quick flick is over in two or three moves, FUN-374)
  drag.v.push({ x: t.clientX, t: performance.now() }); if (drag.v.length > 8) drag.v.shift();
  if (!drag.on) {
    if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return;
    const way = drag.mode === "open" ? dx > 0 : dx < 0;
    if (!way || Math.abs(dx) < 1.5 * Math.abs(dy) || performance.now() - drag.at > LONG_PRESS_MS || selecting() || scrollsThatWay(e.target, dx > 0)) { drag = null; return; }
    drag.on = true;
    if (drag.mode === "open") showSheet();
    sheet.classList.add("dragging");
    drag.w = side.getBoundingClientRect().width || Math.min(innerWidth * 0.86, 380);
    drag.x = t.clientX;                            // (it follows from here: no jump by the 10 px it took to tell)
  }
  e.preventDefault();
  const d = t.clientX - drag.x;
  drag.p = drag.mode === "open" ? Math.max(0, Math.min(drag.w, d)) : Math.max(0, Math.min(drag.w, drag.w + d));
  if (!still.matches) placePanel(drag.p, drag.w);
}
function endDrag() {
  const d = drag; drag = null;
  if (!d?.on) return;
  // (a flick: the last tenth of a second's speed, in px per ms; to the right is +)
  const b = d.v[d.v.length - 1], a = d.v.find((x) => b && b.t - x.t <= 100) ?? d.v[0];
  const speed = a && b && b.t - a.t > 0 ? (b.x - a.x) / (b.t - a.t) : 0;
  // (past a third of the way: in from the left to open, out from the right to shut)
  const open = speed > 0.4 ? true : speed < -0.4 ? false : d.mode === "open" ? d.p > d.w / 3 : d.p > (d.w * 2) / 3;
  settle(open);
  // (the finger let go over the list or the shade: no click from it)
  quietUntil = performance.now() + 450;
}
document.addEventListener("click", (e) => { if (performance.now() < quietUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
win.addEventListener("touchstart", (e) => {
  if (sheetOpen || !full || tab !== "conversation" || !coarse() || !narrow.matches || viewerOpen()) { drag = null; return; }
  startDrag(e, "open");
}, { passive: true });
win.addEventListener("touchmove", moveDrag, { passive: false });
win.addEventListener("touchend", endDrag);
win.addEventListener("touchcancel", () => { if (drag?.on) settle(false); drag = null; });
sheet.addEventListener("touchstart", (e) => { if (sheetOpen) startDrag(e, "close"); }, { passive: true });
sheet.addEventListener("touchmove", moveDrag, { passive: false });
sheet.addEventListener("touchend", endDrag);
sheet.addEventListener("touchcancel", () => { if (drag?.on) settle(true); drag = null; });
addEventListener("keydown", (e) => { if (sheetOpen && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeSheet(); } }, true);
narrow.addEventListener("change", () => { if (!narrow.matches) closeSheet(); });
/** the buttons' dot: another session waits on you */
function paintSideWait() {
  const w = (state.room?.sessions ?? []).some((s) => s.key !== current && needsYou(s));
  sideB.classList.toggle("wait", w); roomB.classList.toggle("wait", w);
}

function step(by: number) {
  const rows = [...list.querySelectorAll<HTMLElement>(".w-row")];
  const i = rows.findIndex((r) => r.dataset.key === current);
  const next = rows[(i + by + rows.length) % rows.length];
  next?.click(); next?.scrollIntoView({ block: "nearest" });
}

// keys: F full screen and back; Enter (or /) into the line; in full screen, Option+↑/↓ (or [ and ]) to the session
// above or below. Opened on its conversation, the window puts the caret in the line (FUN-261), so F, [ and ] are
// free once you've left it (a click outside it); Option+↑/↓ works from anywhere.
addEventListener("keydown", (e) => {
  if (!windowOpen() || viewerOpen() || e.metaKey || e.ctrlKey) return;
  if (full && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); step(e.key === "ArrowUp" ? -1 : 1); return; }
  if (full && e.altKey && e.key === "ArrowLeft" && cameFrom && !typingInField()) { e.preventDefault(); threadBack(); return; }
  if (typingInField() || e.altKey) return;
  if (e.key === "f" || e.key === "F" || e.code === "KeyF") { e.preventDefault(); setFull(!full); intoLine(); }   // (e.code: with 注音 on, F types ㄑ)
  // (not from a button or a link that has the keyboard, as a slip's: Enter is theirs, FUN-289)
  else if (e.key === "Enter" && tab === "conversation" && !(e.target as Element | null)?.closest?.("button, a[href], summary, [role=button]")) { e.preventDefault(); chat.focus(); }
  else if (full && (e.key === "[" || e.key === "]")) { e.preventDefault(); step(e.key === "[" ? -1 : 1); }
});

// ---------- the terminal ----------
let T: { key: string; term: Terminal; fit: FitAddon; ws: WebSocket; ro: ResizeObserver } | null = null;
function openTerm(s: Session) {
  closeTerm();
  const term = new Terminal({
    fontFamily: 'Menlo, "SF Mono", monospace', fontSize: 13, lineHeight: 1.12, cursorBlink: true,
    theme: { background: "#221f1c", foreground: "#efe7da", cursor: "#e8b04a", selectionBackground: "#5a4a38" },
  });
  const fit = new FitAddon(); term.loadAddon(fit);
  term.open(screen); fit.fit(); term.focus();
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/pty?key=${s.key}&cols=${term.cols}&rows=${term.rows}`);
  ws.binaryType = "arraybuffer";
  ws.onmessage = (e) => term.write(new Uint8Array(e.data));
  ws.onclose = (e) => term.write(`\r\n\x1b[2m[${e.reason || "closed"}]\x1b[0m\r\n`);
  const enc = new TextEncoder();
  const send = (b: Uint8Array | string) => ws.readyState === 1 && ws.send(b as string | ArrayBufferView<ArrayBuffer>);
  // Shift+Enter: a new line, as Option+Enter (ESC then \r), which Claude Code takes as a new line
  term.attachCustomKeyEventHandler((e) => {
    if (isTabKey(e)) { e.preventDefault(); return false; }          // (Ctrl+\`: the window's, not the shell's: FUN-226)
    if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.type === "keydown") send(enc.encode("\x1b\r"));
      e.preventDefault(); return false;
    }
    return true;
  });
  term.onData((d) => send(enc.encode(d)));
  term.onBinary((d) => send(Uint8Array.from(d, (c) => c.charCodeAt(0))));
  term.onResize(() => send(JSON.stringify({ cols: term.cols, rows: term.rows })));
  const ro = new ResizeObserver(() => { if (screen.clientWidth) fit.fit(); });
  ro.observe(screen);
  T = { key: s.key, term, fit, ws, ro };
}
function closeTerm() {
  if (!T) return;
  T.ro.disconnect();
  try { T.ws.close(); } catch {}
  T.term.dispose(); T = null;
  screen.replaceChildren();
}

// ---------- playing (FUN-241): its project's program, or a shell, in a terminal the server keeps ----------
// While it has the focus every key is the program's, Esc and Ctrl+\` too (Neovim lives on Esc), and none of the room's
// fires: ⌃⇧\` or a click outside leaves it. Closing the tab, or the window, leaves it running on the server five minutes.
let P: { key: string; mode: "run" | "shell"; term: Terminal; fit: FitAddon; ws: WebSocket; ro: ResizeObserver; ended: number | null } | null = null;
export const playFocused = () => !!P && playBox.contains(document.activeElement);
const isLeave = (e: KeyboardEvent) => e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey && e.code === "Backquote";
function playHint() {
  if (!P) return;
  const restart = el("button", "w-play-act", P.ended !== null ? "Run again" : "Restart");
  restart.onclick = (e) => { e.stopPropagation(); restartPlay(); };
  const what = P.mode === "run" ? "Playing" : "Shell";
  if (P.ended !== null) phint.replaceChildren(el("span", "", `It ended${P.ended ? ` (exit ${P.ended})` : ""} · `), restart);
  else if (playFocused()) phint.replaceChildren(el("span", "", `${what} · every key goes to it · ⌃⇧\` or a click outside to leave`));
  else phint.replaceChildren(el("span", "", "Click it to play · "), restart);
  playBox.classList.toggle("focused", playFocused());
}
function openPlay(s: Session, mode: "run" | "shell") {
  closePlay();
  const term = new Terminal({
    fontFamily: 'Menlo, "SF Mono", monospace', fontSize: 13, lineHeight: 1.12, cursorBlink: true,
    theme: { background: "#221f1c", foreground: "#efe7da", cursor: "#e8b04a", selectionBackground: "#5a4a38" },
  });
  const fit = new FitAddon(); term.loadAddon(fit);
  // (its hint line filled first, so the size measured is the one it keeps: a row too many hid the last, FUN-241)
  phint.replaceChildren(el("span", "", "Starting…"));
  term.open(pscreen); fit.fit();
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/play?key=${encodeURIComponent(s.key)}&mode=${mode}&cols=${term.cols}&rows=${term.rows}`);
  ws.binaryType = "arraybuffer";
  // (and its size said again once the line is open: one measured before then wasn't heard)
  ws.onopen = () => { fit.fit(); ws.send(JSON.stringify({ cols: term.cols, rows: term.rows })); };
  const me = { key: s.key, mode, term, fit, ws, ro: null as unknown as ResizeObserver, ended: null as number | null };
  ws.onmessage = (e) => {
    if (typeof e.data !== "string") { term.write(new Uint8Array(e.data)); return; }
    try {
      const m = JSON.parse(e.data);
      if (m.type === "hello" && m.fresh) { term.reset(); me.ended = null; playHint(); }
      if (m.type === "exit") { me.ended = Number(m.code) || 0; term.write(`\r\n\x1b[2m[ended]\x1b[0m\r\n`); playHint(); }
    } catch {}
  };
  ws.onclose = (e) => { if (me.ended === null) { me.ended = 0; term.write(`\r\n\x1b[2m[${e.reason || "closed"}]\x1b[0m\r\n`); } if (P === me) playHint(); };
  const enc = new TextEncoder();
  const send = (b: Uint8Array | string) => me.ws.readyState === 1 && me.ws.send(b as string | ArrayBufferView<ArrayBuffer>);
  term.attachCustomKeyEventHandler((e) => {
    if (isLeave(e)) { if (e.type === "keydown") { term.blur(); playHint(); } e.preventDefault(); return false; }
    return true;                                           // (all else is the program's: Esc, Ctrl+\`, letters)
  });
  // (and nothing of the room's hears it: its keys listen further up)
  const ta = term.textarea!;
  for (const t of ["keydown", "keyup", "keypress"]) ta.addEventListener(t, (e) => e.stopPropagation());
  ta.addEventListener("focus", playHint); ta.addEventListener("blur", playHint);
  term.onData((d) => send(enc.encode(d)));
  term.onBinary((d) => send(Uint8Array.from(d, (c) => c.charCodeAt(0))));
  term.onResize(() => send(JSON.stringify({ cols: term.cols, rows: term.rows })));
  me.ro = new ResizeObserver(() => { if (pscreen.clientWidth) fit.fit(); });
  me.ro.observe(pscreen);
  P = me;
  term.focus(); playHint();
}
function restartPlay() {
  if (!P) return;
  if (P.ws.readyState === 1) { P.ws.send(JSON.stringify({ type: "restart" })); P.term.focus(); return; }
  const s = sessionOf(P.key); if (s) openPlay(s, P.mode);
}
function closePlay() {
  if (!P) return;
  P.ro.disconnect();
  try { P.ws.close(); } catch {}
  P.term.dispose(); P = null;
  pscreen.replaceChildren(); phint.replaceChildren();
}

// ---------- its name, changed in place (FUN-218): Enter keeps it, Esc puts it back; the session carries on under it
// once its turn is over (the room's agent as FUN-217 does), the same conversation ----------
let renamingName = false, fitC: CanvasRenderingContext2D | null = null;
const fitCtx = () => (fitC ??= document.createElement("canvas").getContext("2d")!);
nameEl.addEventListener("click", () => {
  const s = current ? sessionOf(current) : null;
  if (!s || !s.can.rename || renamingName) return;
  renamingName = true;
  const inp = el("input", "w-name-in"); inp.value = s.name; inp.maxLength = 40; inp.spellcheck = false;
  nameEl.classList.add("renaming");
  nameEl.replaceChildren(inp);
  // (as wide as what's in it, and a little room to type)
  const fit = () => { const c = fitCtx(); c.font = getComputedStyle(inp).font; inp.style.width = `${Math.ceil(c.measureText(inp.value || " ").width) + 14}px`; };
  inp.addEventListener("input", fit); fit();
  inp.focus(); inp.select();
  const was = s.name, key = s.key;
  let done = false;
  const finish = async (keep: boolean) => {
    if (done) return; done = true;
    const v = inp.value.replace(/\s+/g, " ").trim();
    renamingName = false;
    nameEl.classList.remove("renaming");
    nameEl.textContent = keep && v ? v : was;
    if (keep && v && v !== was) {
      try { const r = await api.rename(key, v); if (r.later) subNote(`It carries on as ${v} once its turn is over`); }
      catch (e) { nameEl.textContent = was; subNote(String((e as Error).message ?? e)); }
    }
    refreshWindow();
  };
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") void finish(true); if (e.key === "Escape") { e.preventDefault(); void finish(false); } };
  inp.onblur = () => void finish(true);
});
/** a short word under its name for a while (why a rename didn't go, or when it will) */
let note: { t: string; until: number } | null = null;
function subNote(t: string) { note = { t, until: Date.now() + 8000 }; refreshWindow(); setTimeout(refreshWindow, 8100); }
// a topic's "Open" (the spike's card, ⌘K): its session's window, the topic over it
topicHooks.open = (s) => openSession(s, { tab: "conversation" });
