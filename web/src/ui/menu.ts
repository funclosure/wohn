// Your menu, top left, as Wayside's (its name button and the card under it): you (a still of your figure; tap it to
// change how you look), then two quiet groups (FUN-204, B): You (the view, reading, snapping, zen, your keyboard's
// clicks, the bell) and The room (dressing it, the shelf, the door, Claude, the tray); rare things under ⋯. The rest of the screen stays clear: at the bottom,
// only "/ talk · ? keys" (the person, 12-13: "we dont need these UI, we can keep the UI clean").
import { clicksOn, setClicks } from "../sound/clicks.ts";
import { bellOn, setBell } from "../sound/bell.ts";
import { $, el, needsYou, state } from "./common.ts";
import { KEYS_DEFAULT, keyFor, type KeyAction, type Setup } from "../setup.ts";
import { api, type Room } from "../api.ts";
import { view, setView } from "../scene/views.ts";
import { stillOfMe } from "../scene/me.ts";
import { toggleLooks, looksOpen } from "./looks.ts";
import { openTray, toggleJump } from "./jump.ts";
import { wordmarkSvg, DAY } from "../logo.ts";
import { toggleDress } from "./dress.ts";
import { toggleZen } from "./zen.ts";
import { snap } from "./snap.ts";
import { goShelf } from "./atshelf.ts";
import { toggleReadPick } from "./read.ts";
import { toggleMicTest, canTryMic } from "./mictest.ts";
import { canListen } from "./listen.ts";
import { readAloudOn, setReadAloud } from "./voice.ts";

const btn = $("#meBtn"), card = $("#menu");
export const menuOpen = () => card.classList.contains("open");
export function toggleMenu(open = !menuOpen()) {
  card.classList.toggle("open", open);
  btn.classList.toggle("on", open);
  if (open) { if (looksOpen()) toggleLooks(false); stillWanted = true; render(); }
  else moreCard.hidden = true;
}
btn.onclick = (e) => { e.stopPropagation(); toggleMenu(); };
// a tap anywhere else closes it
addEventListener("pointerdown", (e) => {
  if (menuOpen() && !card.contains(e.target as Node) && !btn.contains(e.target as Node)) toggleMenu(false);
}, true);

// ---------- the parts ----------
const title = el("div", "m-title"), motto = el("div", "m-motto");
title.innerHTML = wordmarkSvg(DAY, "Wohn");      // its wordmark (FUN-170)
const you = el("div", "m-you");
const tile = el("button", "m-tile"), img = el("img"), badge = el("span", "m-badge");
// Wayside's small shirt at the tile's corner (its .me-edit)
badge.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 3.5 3.6 5.6l1.5 3 1.4-.7V16h7V7.9l1.4.7 1.5-3-3.9-2.1a2.5 2.5 0 0 1-5 0Z" /></svg>';
tile.title = "How you look"; tile.append(img, badge);
tile.onclick = () => { toggleMenu(false); toggleLooks(true); if (view !== "second") { setView("second"); } };
const who = el("div", "m-who"), nm = el("b"), sub = el("div", "m-sub");
who.append(el("span", "m-dot"), nm);
const whoCol = el("div", "m-whocol"); whoCol.append(who, sub);
you.append(tile, whoCol);

// ---------- B: two quiet groups, You and The room (FUN-204; the person picked it from three mocked: "B is okay, but the
// View, we can make it a toggle, no need to be segment control") ----------
// Each line: a small picture, its name, and on the right its switch, its value, or its key; every key the same quiet
// letter at the far right. At the top the wordmark and a ⋯ for the rare things (the keys, the room's motto).
const ICON: Record<string, string> = {
  view: '<path d="M2 10s3-5.4 8-5.4 8 5.4 8 5.4-3 5.4-8 5.4S2 10 2 10zM10 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6"/>',
  read: '<path d="M10 6.2C8 4.8 5.6 4.5 3 4.8v10.4c2.6-.3 5 0 7 1.4 2-1.4 4.4-1.7 7-1.4V4.8c-2.6-.3-5 0-7 1.4zM10 6.2v10.4"/>',
  snap: '<path d="M3 7h3l1.5-2h5L14 7h3v9H3zM10 9a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5"/>',
  zen: '<path d="M16.4 9.2A6.5 6.5 0 1 1 11.6 3.7"/>',
  clicks: '<path d="M3.5 8h3l4-3v10l-4-3h-3zM13.5 7.3a3.6 3.6 0 0 1 0 5.4M15.6 5.4a6.4 6.4 0 0 1 0 9.2"/>',
  bell: '<path d="M5 13.8V9a5 5 0 0 1 10 0v4.8l1.5 1.5h-13zM8.4 17.2a1.7 1.7 0 0 0 3.2 0"/>',
  dress: '<path d="M10 6.2a1.9 1.9 0 1 1 1.9-1.9c0 1-.9 1.3-1.9 2.2L2.8 13.6h14.4L10 6.5"/>',
  shelf: '<path d="M4 4.5v11M7.2 4.5v11M10.4 5.6l3.2 9.9M3 16h14"/>',
  door: '<path d="M5 17V3h9v14M3 17h14M11.3 10.2h.4"/>',
  claude: '<path d="M10 3v14M3 10h14M5 5l10 10M15 5 5 15"/>',
  tray: '<path d="M3 11l2-6h10l2 6v5H3zM3 11h4l1 2h4l1-2h4"/>',
  more: '<path d="M5 10h.01M10 10h.01M15 10h.01" stroke-width="2.6"/>',
  mic: '<rect x="7.5" y="2.5" width="5" height="9" rx="2.5"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5"/>',
};
const ico = (k: string) => { const i = el("span", "m-ico"); i.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${ICON[k]}</svg>`; return i; };
/** a line: its picture and name; then on the right what it has (a switch, a value), and its key */
const line = (k: string, label: string, right: HTMLElement[] = [], key = "", go?: () => void) => {
  const r = el(go ? "button" : "div", "m-row" + (go ? " m-link" : ""));
  if (go) { (r as HTMLButtonElement).type = "button"; r.onclick = go; }
  r.append(ico(k), el("span", "m-label", label), el("span", "m-sp"), ...right);
  if (key) { const kb = el("kbd", "m-key", key); const act = BY_LETTER[key.toLowerCase()]; if (act) kb.dataset.action = act; r.append(kb); }
  return r;
};
// (a key the person has made their own shows as theirs: FUN-212)
const BY_LETTER = Object.fromEntries(Object.entries(KEYS_DEFAULT).map(([a, k]) => [k, a])) as Record<string, KeyAction>;
const theirKey = (letter: string) => { const a = BY_LETTER[letter.toLowerCase()]; return a ? keyFor(state.room?.setup as Setup | undefined, a).toUpperCase() : letter; };
const sw = (flip: () => void) => { const b = el("button", "m-switch"); b.type = "button"; b.onclick = (e) => { e.stopPropagation(); flip(); }; return b; };
const away = (f: () => void) => () => { toggleMenu(false); f(); };
const viewSw = sw(() => { setView(view === "first" ? "second" : "first"); render(); });
const doorSw = sw(() => { const open = state.room?.room.door !== "closed"; api.room({ door: open ? "closed" : "open" }).catch(() => {}); });
// your keyboard's clicks (FUN-151) and a bell when a session needs you (FUN-165): on unless you turn them off
const clickSw = sw(() => { setClicks(!clicksOn()); render(); });
const bellSw = sw(() => { setBell(!bellOn()); render(); });
// (voice mode reads replies aloud; this turns it off: FUN-333)
const readSw = sw(() => { setReadAloud(!readAloudOn()); render(); });
const mainVal = el("span", "m-val"), mainBtn = el("button", "m-btn", "Start");
mainBtn.onclick = async () => { mainBtn.disabled = true; mainBtn.textContent = "Starting…"; try { await api.startMain(); } catch {} mainBtn.disabled = false; mainBtn.textContent = "Start"; };
const trayVal = el("span", "m-val");

// the top: the wordmark, and ⋯ (the room's motto, the keys)
const top = el("div", "m-top"), more = el("button", "m-more"), moreCard = el("div", "m-morecard");
more.type = "button"; more.title = "More"; more.setAttribute("aria-label", "More"); more.append(ico("more"));
more.onclick = (e) => { e.stopPropagation(); moreCard.hidden = !moreCard.hidden; };
moreCard.hidden = true;
const keysLine = el("button", "m-moreline m-keysline"); keysLine.type = "button";
keysLine.append(el("span", "", "Keys"), el("kbd", "m-key", "?")); keysLine.onclick = away(() => toggleKeys(true));
moreCard.append(motto, keysLine);
top.append(title, el("span", "m-sp"), more);

card.append(top, moreCard, you,
  el("div", "m-group", "You"),
  line("view", "First person", [viewSw], "V"),
  line("read", "Read a book", [], "R", away(() => toggleReadPick(true))),          // (FUN-202)
  line("snap", "Snap and mark", [], "P", () => { toggleMenu(false); setTimeout(() => snap(), 320); }),   // (FUN-188; after the menu has gone)
  line("zen", "Zen: just the room", [], "⌘.", away(() => toggleZen(true))),        // (FUN-183)
  line("clicks", "Key clicks", [clickSw]),
  line("bell", "Bell", [bellSw]),
  Object.assign(line("clicks", "Read replies aloud", [readSw]), { className: "m-row m-readaloud" }),
  // (speaking to the room, its first step: try the microphone, where the room can hear, FUN-332)
  Object.assign(line("mic", "Try the microphone", [el("span", "m-chev", "›")], "", away(() => toggleMicTest(true))), { className: "m-row m-link m-mic" }),
  el("div", "m-group", "The room"),
  line("dress", "Dress the room", [], "D", away(() => toggleDress(true))),         // (FUN-176)
  line("shelf", "The shelf", [], "B", away(() => goShelf(true))),                 // (FUN-192; up close in the room: FUN-214)
  line("door", "Door open", [doorSw]),
  line("claude", "The room's agent", [mainVal, mainBtn]),      // (by its own name beside it: FUN-217)
  // (the list of sessions and topics, which only ⌘K opened: on a touch screen, its own row: FUN-326)
  Object.assign(line("tray", "Sessions and topics", [el("span", "m-chev", "›")], "", away(() => toggleJump(true))), { className: "m-row m-link m-touch-line" }),
  line("tray", "The tray", [trayVal, el("span", "m-chev", "›")], "", away(() => openTray())));

// ---------- filling it in ----------
export function render() {
  for (const kb of card.querySelectorAll<HTMLElement>("kbd.m-key[data-action]")) kb.textContent = keyFor(state.room?.setup as Setup | undefined, kb.dataset.action as KeyAction).toUpperCase();
  const r: Room | null = state.room;
  const name = r?.me?.name ?? "You";
  btn.replaceChildren(el("span", "", name), el("span", "m-caret", "▾"));
  if (!menuOpen()) return;
  motto.textContent = (r?.room.motto ?? "").replace(/\n/g, " ");
  nm.textContent = name;
  sub.textContent = "at your desk";
  viewSw.setAttribute("aria-pressed", String(view === "first")); viewSw.title = view === "first" ? "First person: through your own eyes" : "Second person: you in the room";
  const open = r?.room.door !== "closed";
  doorSw.setAttribute("aria-pressed", String(open)); doorSw.title = open ? "Close the door" : "Open the door";
  bellSw.setAttribute("aria-pressed", String(bellOn())); bellSw.title = bellOn() ? "A bell when a session needs you: on" : "A bell when a session needs you: off";
  clickSw.setAttribute("aria-pressed", String(clicksOn())); clickSw.title = clicksOn() ? "Your keyboard's clicks: on" : "Your keyboard's clicks: off";
  const m = r?.sessions.find((s) => s.main);
  mainVal.textContent = m ? `${r!.main.name} · ${m.status === "busy" ? "working" : needsYou(m) ? "needs you" : "idle"}` : `${r?.main.name ?? "Wohn"} · off`;
  mainBtn.hidden = !!m || !r?.main.off;
  const mic = card.querySelector<HTMLElement>(".m-mic"); if (mic) mic.hidden = !canTryMic();
  const ra = card.querySelector<HTMLElement>(".m-readaloud"); if (ra) ra.hidden = !canListen();
  readSw.setAttribute("aria-pressed", String(readAloudOn())); readSw.title = readAloudOn() ? "Replies to what you speak are read aloud: on" : "Replies to what you speak are read aloud: off";
  const tray = r?.sessions.filter((s) => !s.place) ?? [];
  const waiting = tray.filter(needsYou).length;
  trayVal.textContent = `${tray.length}${waiting ? ` · ${waiting} waiting` : ""}`;
}

// the still of you: taken just after a frame is drawn (main.ts calls stepMenu), when the menu opens or your look changes
let stillWanted = true;
export function stillAgain() { stillWanted = true; }
export function stepMenu() {
  if (!stillWanted || !menuOpen()) return;
  stillWanted = false;
  // (as Wayside's: two or three pixels to each of the tile's 56)
  const u = stillOfMe(Math.round(56 * Math.min(3, Math.max(2, devicePixelRatio || 1))));
  if (u) img.src = u;
}

// ---------- the keys: "?" ----------
const keys = $("#keys"), hint = $("#keyHint");
hint.replaceChildren();
for (const [k, what, go] of [["/", "talk", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }))], ["?", "keys", () => toggleKeys()]] as const) {
  const b = el("button", `kh kh-${what}`);
  b.append(el("kbd", "", k), el("span", "", what));
  b.onclick = go;
  hint.append(b);
}
// The keys, in groups (FUN-229: "this is better, but can we have better grouping"): a short line each, and a
// quieter second line only where it needs one. Its keys as caps (a letter as the person has set it); the main session
// by its name, not "Claude"
type KeyRow = [caps: string[], says: string, more?: string];
const KEY_GROUPS: [string, KeyRow[]][] = [
  ["Talk", [
    [["/"], "talk", "tap a block, or type @, for another"],
    [["Tab"], "open its window"],
    [["⇧↵"], "a longer message"],
    [["Esc"], "step back", "out of typing, then back to Claude, then what's open"],
    [["right ⌥"], "hold: speak, sent when you let go", "anywhere, in a window's box too · with a draft there, your words join it and wait · the reply is read aloud · where the room can hear"],
    [["Space"], "hold, in the room: the same"],
  ]],
  ["Sessions", [
    [["⌥"], "hold: more about everything", "the left one, where right ⌥ speaks"],
    [["⌥1–9"], "open a block", "hold ⌥: each block shows its number"],
    [["⌘K"], "find any session, or a ticket on the board", "tap the tray for just the tray · ⇧↵ to the desk · ⌘↵ a ticket in its tracker"],
    [["F"], "the chat, full screen"],
    [["⌃`"], "conversation / terminal", "in a session's window"],
  ]],
  ["Look", [
    [["V"], "first / second person"],
    [["⌘.", "Z"], "zen: just the room"],
    [["P"], "snap and mark", "draw on it (1–5), send it to Claude"],
    [["E"], "your menu"],
  ]],
  ["The room", [
    [["D"], "dress the room"],
    [["W"], "the whiteboard", "1–4 markers, E the eraser, ⌘Z undo"],
    [["B"], "the shelf: your books and projects"],
    [["T"], "the board up close", "O opens where its cards are from"],
    [["S"], "the sofa", "again to lie down, again back to the desk"],
    [["R"], "read a book", "Esc puts it back"],
  ]],
];
const mainName = () => state.room?.main?.name || "Claude";
function keyRow([caps, says, more]: KeyRow) {
  const r = el("div", "k-row"), kc = el("span", "k-caps"), w = el("span", "k-says");
  for (const c of caps) kc.append(el("kbd", "", c.length === 1 && /[a-z]/i.test(c) ? theirKey(c) : c));
  w.append(el("span", "", says.replace(/\bClaude\b/g, mainName())));
  if (more) w.append(el("span", "k-more", more.replace(/\bClaude\b/g, mainName())));
  r.append(kc, w);
  return r;
}
function drawKeys() {
  const cols = [el("div", "k-col"), el("div", "k-col")];
  KEY_GROUPS.forEach(([title, rows], i) => {
    const g = el("section", "k-group");
    g.append(el("div", "k-title", title), ...rows.map(keyRow));
    cols[i < 2 ? 0 : 1].append(g);
  });
  // ("? these keys" at the foot of the first column, its words where theirs are)
  const q = el("section", "k-group k-last"); q.append(keyRow([["?"], "these keys"])); cols[0].append(q);
  const grid = el("div", "k-grid"); grid.append(...cols);
  keys.replaceChildren(el("div", "k-head", "Keys"), grid, note);
}
const note = el("div", "k-note", "Drag the room to turn · hold a block (or the spike) to pick it up, then move it · tap a block to talk to it, Tab to open it · how you look: your menu (E)");
export const keysOpen = () => keys.classList.contains("open") && !keys.classList.contains("closing");
let keysClosing = 0;
export function toggleKeys(open = !keysOpen()) {
  clearTimeout(keysClosing); keys.classList.remove("closing");
  if (open) { drawKeys(); keys.classList.add("open"); return; }
  if (!keys.classList.contains("open")) return;
  keys.classList.add("closing");
  keysClosing = window.setTimeout(() => keys.classList.remove("open", "closing"), 110);
}
keys.onclick = () => toggleKeys(false);
