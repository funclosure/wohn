// What your sessions ask you, as Wayside's orders come to its owner (its #tickets, renderTickets; the person, 12-13: the ask
// should come to them "the way Wayside Cafe's orders come to its owner"). A slip each, stacked at the bottom left over
// the hint, the one waiting longest on top: **its name** · what it wants · a dark button. FUN-140: "Answer a waiting
// session from Wohn".
//
// - A permission prompt reads "Bash · git push"; a question reads as the question.
// - A background session: Answer opens the slip to the real choices, read from its screen (server/screen.ts), and a
//   click on one answers it there with its number, the one key Claude Code takes for it. A choice you type in ("Type
//   something else", "No, and tell Claude…") opens a line under it, and a question that takes several answers has
//   ticks and Submit (FUN-190, answering.ts). With the slip open, 1–9 pick (or tick) and Esc closes it.
// - A session in a Rex pane can't be typed into from here: Open brings up its window, which says to answer in its pane.
// - When the session stops waiting (answered here, in its terminal, or in its pane), its slip goes, as a served order's.
//
// - In a full-screen window (FUN-264): a question from the thread you're in is answered in it, at the foot of its
//   conversation, full width (its slip moved into the chat's dock: placeSlips); a dialog it waits on, the chat shows
//   itself, so its slip stands aside. A question from another session is one line in the sidebar: who, its first words,
//   Answer; a tap goes to that thread, with the way back. Each slip knows whose it is (data-owner: a session's key).
//
// URL switch for screenshots: ?asks=demo shows three made-up slips (one open), and answers nothing.
import { slipOnTop } from "./meant.ts";
import "./asks.css";
import { api, paneName, type Ask, type Dialog, type Posed, type Session } from "../api.ts";
import { el, sessionOf, state, toast, typingInField } from "./common.ts";
import { openSession, windowShows, goToThread } from "./window.ts";
import { askBell } from "../sound/bell.ts";
import { Pad, type Answer } from "./answering.ts";

/** the stack at the bottom left: the asks, and what sessions show you (ui/shown.ts) above them */
export const host = el("div", "asks");
host.id = "asks";
// (how tall the slips stand, for the full-screen sessions list to end above them: FUN-263)
new ResizeObserver(() => document.body.style.setProperty("--asks-h", `${host.hidden ? 0 : host.offsetHeight}px`)).observe(host);
host.setAttribute("role", "list");
host.setAttribute("aria-label", "Waiting for you");
host.hidden = true;
document.body.append(host);

interface Slip {
  key: string; el: HTMLElement; row: HTMLButtonElement; panel: HTMLElement;
  sig: string;                          // what it asks, as last drawn
  open: boolean; dialog: Dialog | null | undefined;   // undefined: not read yet
  reading: number;                      // which read of the screen is the latest (an older one that comes back late is dropped)
  busy: boolean;                        // answering
  pad: Pad;                             // its choices, and what's typed and ticked there
  since: number;
  posed?: { q: Posed; session: string };   // a question asked with `wohn ask` (its slip's key: "q:<id>"), not a dialog
}
const slips = new Map<string, Slip>();
const demo = new URLSearchParams(location.search).get("asks") === "demo";
const MAX = 6;

const nameOf = (s: Session) => s.name;
/** Wohn can answer it from the slip: a background session (attached), or one in a terminal's pane it found (FUN-162) */
const canType = (s: Session) => !!s.ask?.reach || s.can.terminal;
const inPane = (s: Session) => s.ask?.reach === "pane";
/** answered through its tool's own API (Codex): nothing is read off a screen, and there's no terminal to open */
const byProtocol = (s: Session) => s.ask?.reach === "protocol";
/** what it wants, in a few words: "Bash · git push", or the question */
function what(a: Ask | undefined): string {
  if (!a) return "needs you";
  if (a.kind === "permission" && a.tool) return `${a.tool} · ${a.detail || a.text.replace(new RegExp(`^${a.tool}:\\s*`), "")}`;
  return a.text;
}

// ---------- the room changed: a slip for each session that waits, in the order they began to ---------
let primed = false;
export function renderAsks() {
  const waiting = demo ? DEMO : (state.room?.sessions ?? []).filter((s) => s.status === "waiting");
  // (and what sessions ask with `wohn ask`, a slip each: they carry on meanwhile)
  const posed = demo ? [] : (state.room?.sessions ?? []).flatMap((s) => (s.posed ?? []).map((q) => ({ s, q })));
  const keep = new Set([...waiting.map((s) => s.key), ...posed.map((x) => "q:" + x.q.id)]);
  for (const [key, sl] of slips) if (!keep.has(key)) serve(sl);
  for (const s of waiting) {
    let sl = slips.get(s.key);
    if (!sl) { sl = make(s); slips.set(s.key, sl); if (primed && !demo) askBell(nameOf(s)); }   // a new one rings (FUN-165)
    draw(sl, s);
  }
  for (const { s, q } of posed) {
    const key = "q:" + q.id;
    let sl = slips.get(key);
    if (!sl) { sl = make(s, key); sl.since = q.at; slips.set(key, sl); if (primed) askBell(nameOf(s)); }
    sl.posed = { q, session: s.key };
    drawPosed(sl, s);
  }
  if (state.room) primed = true;                         // what waited when the page opened stays quiet
  // the oldest on top, the newest by the foot, as Wayside's; past MAX, a line says how many more
  const live = [...slips.values()].filter((x) => !x.el.classList.contains("going")).sort((a, b) => a.since - b.since);
  live.forEach((x, i) => { x.el.style.order = String(i); x.el.hidden = i >= MAX; });
  placeSlips();
  more.hidden = live.length <= MAX;
  more.textContent = `and ${live.length - MAX} more waiting · F for the full chat`;
  more.style.order = String(MAX);
  host.hidden = !host.querySelector(".ask:not([hidden]):not(.here)");
}
const more = el("div", "ask-more");
host.append(more);

function make(s: Session, key = s.key): Slip {
  const node = el("div", "ask");
  node.dataset.owner = s.key; node.dataset.kind = key.startsWith("q:") ? "posed" : "wait";
  node.setAttribute("role", "listitem");
  const row = el("button", "ask-row"), panel = el("div", "ask-panel");
  row.type = "button";
  panel.hidden = true;
  node.append(panel, row);
  host.append(node);
  const sl: Slip = { key, el: node, row, panel, sig: "", open: false, dialog: undefined, reading: 0, busy: false, since: Date.now(),
    pad: new Pad("ask-choice", (a, said) => (sl.posed ? pickPosed(sl, a, said) : pick(sl, a, said))) };
  row.onclick = () => go(sl);
  requestAnimationFrame(() => node.classList.add("in"));
  return sl;
}
/** who asks and what, in a slip's row: a long name shortens (whole on hover), and the words keep room beside it, or under
 *  it where it's narrow, so the button after them never leaves the card (FUN-269) */
export function rowWords(name: string, words: string): HTMLElement {
  const box = el("span", "ask-words"), who = el("b", "", name);
  who.title = name;
  box.append(who, el("span", "ask-what", words));
  return box;
}
function draw(sl: Slip, s: Session) {
  const sig = JSON.stringify([s.ask, s.can, s.id, s.name]);
  if (sig === sl.sig) return;
  const changed = sl.sig !== "";
  sl.sig = sig;
  const typeable = canType(s);
  const go = el("span", "go", typeable ? (sl.open ? "Close" : "Answer") : "Open");
  sl.row.replaceChildren(el("span", "ask-dot"), rowWords(nameOf(s), what(s.ask)), go);
  sl.row.title = typeable ? `${nameOf(s)} ${s.ask?.kind === "question" ? "asks you" : "asks to go ahead"}: open the slip to answer` : `${nameOf(s)} runs in ${paneName(s)}: open it, and answer there`;
  sl.row.setAttribute("aria-expanded", String(sl.open));
  // it asks something else now: what was read of its screen is old
  if (changed && sl.open) { sl.dialog = undefined; readScreen(sl); }
  if (sl.open) drawPanel(sl);
}
function serve(sl: Slip) {
  if (sl.el.classList.contains("going")) return;
  sl.el.classList.add("going");
  slips.delete(sl.key);
  setTimeout(() => { sl.el.remove(); host.hidden = !host.querySelector(".ask:not([hidden])"); }, 380);
}

// ---------- the button: open the slip (a background session), or its window (one in a terminal's pane) ----------
function go(sl: Slip) {
  if (sl.posed) { setOpen(sl, !sl.open); return; }
  const s = demo ? DEMO.find((x) => x.key === sl.key)! : sessionOf(sl.key);
  if (!s) return;
  if (!canType(s)) {
    if (!demo) openSession(s, { tab: "conversation" });
    toast(`${nameOf(s)} runs in ${paneName(s)}: answer it there`);
    return;
  }
  setOpen(sl, !sl.open);
}
function setOpen(sl: Slip, open: boolean) {
  if (open) for (const o of slips.values()) if (o !== sl && o.open) setOpen(o, false);   // one open at a time
  sl.open = open;
  sl.el.classList.toggle("open", open);
  sl.panel.hidden = !open;
  sl.sig = "";                                           // redraw the row (its button says Close)
  if (sl.posed) { const ps = sessionOf(sl.posed.session); if (ps) drawPosed(sl, ps); if (open) sl.pad.el.querySelector("button")?.focus({ preventScroll: true }); return; }
  const s = demo ? DEMO.find((x) => x.key === sl.key) : sessionOf(sl.key);
  if (s) draw(sl, s);
  if (open) { if (sl.dialog === undefined) readScreen(sl); drawPanel(sl); }
}
async function readScreen(sl: Slip) {
  const n = ++sl.reading;
  if (demo) { sl.dialog = DEMO_DIALOG; drawPanel(sl); return; }
  let d: Dialog | null = null;
  try { d = (await api.ask(sl.key)).dialog; } catch (e) { toast(String((e as Error).message)); }
  if (n !== sl.reading || !slips.has(sl.key)) return;
  sl.dialog = d;
  drawPanel(sl);
}

// ---------- the open slip: what it asks, its choices, and its terminal ----------
function drawPanel(sl: Slip) {
  const s = demo ? DEMO.find((x) => x.key === sl.key) : sessionOf(sl.key);
  if (!s || !sl.open) return;
  const a = s.ask, d = sl.dialog;
  const parts: HTMLElement[] = [];
  // a question in parts: which part this is (its screen's row of parts), and that part's own question
  if (d?.tabs) parts.push(el("div", "ask-parts", d.tabs));
  const head = el("div", "ask-q", d?.title && (a?.kind !== "question" || d.tabs) ? d.title : a?.kind === "permission" ? "Do you want to proceed?" : a?.text ?? "It needs you");
  parts.push(head);
  // the review at the end of a question in parts: what you picked, part by part
  if (d?.tabs && /^submit answers/i.test(d.choices[0]?.label ?? "")) for (const l of d.lines) parts.push(el("div", "ask-parts", l));
  if (a?.kind === "permission" && a.detail) { const c = el("code", "ask-detail", a.detail); c.title = a.detail; parts.push(c); }
  // the choices: from its screen; until that's read, a question's own options (numbered as its screen numbers them;
  // a multi-select's are ticked here, and sent once its screen is read)
  const choices = d?.choices ?? (d === undefined && a?.kind === "question" && (a.questions ?? 1) === 1
    ? (a.options ?? []).map((o, i) => ({ n: i + 1, label: o.label, description: o.description, typed: false })) : []);
  const multi = d ? d.multi : !!a?.multi;
  if (choices.length) parts.push(sl.pad.draw(choices, { multi, amend: !!d?.amend, busy: sl.busy || (multi && !d) }));
  if (d === undefined) parts.push(el("div", "ask-note", byProtocol(s) ? "Reading what it asks…" : "Reading its screen…"));
  else if (d === null && !choices.length) parts.push(el("div", "ask-note", byProtocol(s) ? "It can't be answered from here: answer it in its terminal." : "Its screen shows no question right now."));
  if (sl.busy) parts.push(el("div", "ask-note", "Answering…"));
  const foot = el("div", "ask-foot");
  const term = el("button", "ask-link", inPane(s) || byProtocol(s) ? "Open its chat" : "Open its terminal");
  term.type = "button";
  term.onclick = () => terminal(sl);
  const hint = el("span", "ask-keys", choices.length ? (multi ? "1–9 ticks · Esc closes" : "1–9 picks · Esc closes") : "Esc closes");
  foot.append(term, hint);
  parts.push(foot);
  sl.panel.replaceChildren(...parts);
}
function terminal(sl: Slip) {
  const s = sessionOf(sl.key);
  if (!s) return;
  setOpen(sl, false);
  if (inPane(s)) toast(`${nameOf(s)} runs in ${paneName(s)}: type there`);
  openSession(s, { tab: canType(s) && !inPane(s) && !byProtocol(s) ? "terminal" : "conversation" });
}
async function pick(sl: Slip, a: Answer, label: string) {
  if (sl.busy) return;
  if (demo) { toast(`(demo) would answer ${JSON.stringify(a)}`); return; }
  sl.busy = true; sl.el.classList.add("busy"); drawPanel(sl);
  try {
    const r = await api.answer(sl.key, a);
    // a question in parts: on to its next part (or the review of the answers), here in the same slip
    if (r.next) { sl.busy = false; sl.el.classList.remove("busy"); sl.dialog = r.next; drawPanel(sl); return; }
    sl.panel.replaceChildren(el("div", "ask-done", `✓ ${label}`));
    // the slip goes when the room says it no longer waits; if it still does a while later, it asks something new
    setTimeout(() => {
      if (!slips.has(sl.key)) return;
      sl.busy = false; sl.el.classList.remove("busy");
      sl.dialog = undefined; if (sl.open) readScreen(sl);
      drawPanel(sl);
    }, 5000);
  } catch (e) {
    sl.busy = false; sl.el.classList.remove("busy");
    toast(`Not answered: ${(e as Error).message}`);
    sl.dialog = undefined; readScreen(sl);
    drawPanel(sl);
  }
}

// ---------- a question asked with `wohn ask`: its options, a line to type in, and the answer goes as a line ----------
const TYPED = "Type something else";
function drawPosed(sl: Slip, s: Session) {
  const q = sl.posed!.q;
  const sig = JSON.stringify([q, s.name, sl.open, sl.busy]);
  if (sig === sl.sig) return;
  sl.sig = sig;
  sl.el.classList.add("posed");
  sl.row.replaceChildren(el("span", "ask-dot"), rowWords(nameOf(s), q.text), el("span", "go", sl.open ? "Close" : "Answer"));
  sl.row.title = `${nameOf(s)} asks you, and carries on meanwhile: open the slip to answer`;
  sl.row.setAttribute("aria-expanded", String(sl.open));
  if (!sl.open) return;
  const opts = q.options ?? [];
  // (its options, numbered, and a row to type in: with no options, only that row, open)
  const choices = [...opts.map((label, i) => ({ n: i + 1, label, typed: false })), { n: opts.length + 1, label: opts.length ? TYPED : "Type your answer", typed: true }];
  const foot = el("div", "ask-foot"), chat = el("button", "ask-link", "Open its chat");
  chat.type = "button";
  chat.onclick = () => { setOpen(sl, false); openSession(s, { full: true, tab: "conversation" }); };   // (full screen: the question at its thread's foot, FUN-264)
  foot.append(chat, el("span", "ask-keys", opts.length ? (q.multi ? "1–9 ticks · Esc closes" : "1–9 picks · Esc closes") : "Esc closes"));
  sl.panel.replaceChildren(el("div", "ask-q", q.text), sl.pad.draw(choices, { multi: !!q.multi, busy: sl.busy }),
    ...(sl.busy ? [el("div", "ask-note", "Sending…")] : [el("div", "ask-note", "It carries on meanwhile; your answer goes to it as a message.")]), foot);
  if (!opts.length && !sl.busy && !sl.pad.el.querySelector(".ap-input")) sl.pad.press(1);   // (the line, open, to type in)
}
async function pickPosed(sl: Slip, a: Answer, said: string) {
  if (sl.busy || !sl.posed) return;
  const q = sl.posed.q, opts = q.options ?? [];
  const isOpt = (n: number) => n >= 1 && n <= opts.length;
  const picks = "picks" in a ? a.picks.filter((p) => isOpt(p.n)).map((p) => opts[p.n - 1]) : isOpt(a.n) ? [opts[a.n - 1]] : [];
  const text = a.text?.trim() || undefined;
  if (!picks.length && !text) return;
  sl.busy = true; sl.el.classList.add("busy"); sl.sig = "";
  const s = sessionOf(sl.posed.session); if (s) drawPosed(sl, s);
  try {
    const r = await api.answerPosed(q.id, picks, text);
    sl.panel.replaceChildren(el("div", "ask-done", `✓ ${said}${r.how === "held" ? " · it goes in once it's woken" : ""}`));
  } catch (e) {
    sl.busy = false; sl.el.classList.remove("busy"); sl.sig = "";
    toast(`Not answered: ${(e as Error).message}`);
    const s2 = sessionOf(sl.posed.session); if (s2) drawPosed(sl, s2);
  }
}

// ---------- in a full-screen window: each question in its own thread (FUN-264) ----------
/** the slips to their places: the thread you're in has its questions at its foot (the chat's dock), the rest stand in
 *  the sidebar, one line each; out of full screen, all of them back at the bottom left, as they were */
export function placeSlips() {
  const ws = windowShows(), here = ws?.full && ws.tab === "conversation" ? ws.key : null;
  const dock = document.getElementById("chat-dock");
  const nodes = [...host.querySelectorAll<HTMLElement>(".ask[data-owner]"), ...(dock ? [...dock.querySelectorAll<HTMLElement>(".ask[data-owner]")] : [])];
  for (const node of nodes) {
    if (node.classList.contains("going")) continue;
    const mine = !!here && !!node.dataset.owner && node.dataset.owner === here;
    const sl = [...slips.values()].find((x) => x.el === node);
    // (a dialog it waits on: the chat shows it, with its choices, at the foot of the thread)
    node.classList.toggle("here", mine && node.dataset.kind === "wait");
    if (mine && node.dataset.kind !== "wait" && dock) {
      if (node.parentElement !== dock) dock.append(node);
      node.classList.add("inthread");
      if (sl && !sl.open) setOpen(sl, true);
    } else {
      if (node.parentElement !== host) host.append(node);
      if (node.classList.contains("inthread")) { node.classList.remove("inthread"); if (sl?.open) setOpen(sl, false); }
    }
  }
  host.hidden = !host.querySelector(".ask:not([hidden]):not(.here)");
}
addEventListener("wohn:window", () => placeSlips());

// ---------- full screen on a phone (FUN-301): never over the message box ----------
// No sessions list there to stand in, so the slips (what's shown, what others ask) would cover the box and the person
// couldn't type. There they sit on one line just above the box: the newest (nearest the foot) only, and "+3" to open
// the rest; "Fewer" folds them again.
const narrow = matchMedia("(max-width: 560px)");
const tuckB = el("button", "ask-tuck");
tuckB.type = "button";
tuckB.onclick = () => { host.classList.toggle("all"); tuck(); };
host.append(tuckB);
let footSeen: Element | null = null;
const footSize = new ResizeObserver(() => tuckSoon());
function tuck() {
  const full = !!document.querySelector("#win.w.open.full"), on = narrow.matches && full;
  const items = [...host.children].filter((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains("ask")
    && !n.hidden && !n.classList.contains("here") && !n.classList.contains("going"))
    .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0));
  const all = host.classList.contains("all"), folding = on && items.length > 1;
  items.forEach((n, i) => n.classList.toggle("tucked", folding && !all && i < items.length - 1));
  host.classList.toggle("tucking", on);
  host.classList.toggle("folded", folding && !all);
  if (tuckB.hidden !== !folding) tuckB.hidden = !folding;
  const label = all ? "Fewer" : `+${items.length - 1}`;
  if (tuckB.textContent !== label) { tuckB.textContent = label; tuckB.title = all ? "Fold them again" : `${items.length - 1} more`; }
  // (just above the box, however tall it grows)
  const foot = on ? document.querySelector("#win.w.open .c-foot") : null;
  if (foot !== footSeen) { if (footSeen) footSize.unobserve(footSeen); if (foot) footSize.observe(foot); footSeen = foot; }
  let bottom = foot ? `${Math.round(innerHeight - foot.getBoundingClientRect().top + 6)}px` : "", maxWidth = "";
  if (!on) ({ bottom, maxWidth } = clearOfChat());
  if (host.style.bottom !== bottom) host.style.bottom = bottom;
  if (host.style.maxWidth !== maxWidth) host.style.maxWidth = maxWidth;
  if (!on && all) host.classList.remove("all");
  slipsSeen.takeRecords();   // (what it wrote itself doesn't set it going again)
}
// ---------- the chat at the foot's right (FUN-336, Wohn's comment): the slips keep clear of it ----------
// Both sit on the foot's row, the slips from the left and the chat from the right; on a phone a slip ran over the chat's
// pill once it said "1 new". The slips stop 8 px short of it when that leaves them 280 px (with less, their titles are cut
// to a few letters); else, beside the folded pill, they stand 8 px above it (beside the open card, which goes up the
// screen, they stay as they were).
let chatSeen: HTMLElement | null = null;
function clearOfChat(): { bottom: string; maxWidth: string } {
  const none = { bottom: "", maxWidth: "" }, h = document.querySelector<HTMLElement>(".history");
  if (h && h !== chatSeen) { chatSeen = h; new ResizeObserver(tuckSoon).observe(h); new MutationObserver(tuckSoon).observe(h, { attributes: true, attributeFilter: ["hidden", "class"] }); }
  if (!h || h.hidden || host.hidden || h.classList.contains("resting") || getComputedStyle(h).visibility === "hidden") return none;
  const c = h.getBoundingClientRect();
  if (!c.width || c.bottom < innerHeight - 160) return none;          // (not at the foot)
  const a = host.getBoundingClientRect(), room = Math.floor(c.left - 8 - a.left);
  const widest = Math.max(0, ...[...host.children].map((n) => n instanceof HTMLElement && !n.hidden ? n.scrollWidth : 0));
  if (widest < room) return none;                                      // (capped, the widest is the room itself: kept)
  if (room >= 280) return { bottom: "", maxWidth: `${room}px` };
  return h.classList.contains("folded") ? { bottom: `${Math.round(innerHeight - c.top + 8)}px`, maxWidth: "" } : none;
}
// (once a frame at most; it writes only what changed, so what it writes doesn't set it going again)
let tuckAsked = false;
const tuckSoon = () => { if (tuckAsked) return; tuckAsked = true; requestAnimationFrame(() => { tuckAsked = false; tuck(); }); };
const slipsSeen = new MutationObserver(tuckSoon);
slipsSeen.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
narrow.addEventListener("change", tuckSoon);
addEventListener("resize", tuckSoon);
addEventListener("wohn:window", tuckSoon);
// a tap on another session's question in the full-screen sidebar: to its thread, where it's answered
host.addEventListener("click", (e) => {
  const ws = windowShows();
  if (!ws?.full) return;
  const node = (e.target as HTMLElement).closest<HTMLElement>(".ask[data-owner]");
  const owner = node?.dataset.owner;
  if (!owner || owner === ws.key) return;
  const s = sessionOf(owner);
  if (!s) return;
  e.preventDefault(); e.stopPropagation();
  goToThread(s);
}, true);

// with a slip open: its numbers pick, Esc closes it (before anything else Esc would close); only while it's seen and
// nothing is over it (FUN-278: a digit meant for the whiteboard, snap or zen never answers a question)
addEventListener("keydown", (e) => {
  const sl = [...slips.values()].find((x) => x.open);
  if (!sl || typingInField() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!slipOnTop(sl.panel)) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); setOpen(sl, false); return; }
  const m = /^Digit([1-9])$/.exec(e.code);
  if (!m) return;
  if (sl.pad.press(Number(m[1]))) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// ---------- ?asks=demo ----------
const fake = (name: string, kind: "background" | "interactive", ask: Ask, id: string | null): Session =>
  ({ key: "demo-" + name, id, pid: 0, name, cwd: "~", agent: "claude", agentName: "Claude Code", status: "waiting", main: false, place: null, ask,
     can: kind === "background" ? { read: true, say: "typed", answer: "screen", terminal: true, rename: true, wake: true, stop: true }
       : { read: true, say: "message", answer: "screen", terminal: false, rename: false, wake: false, stop: false } });
const DEMO: Session[] = demo ? [
  fake("my-app", "background", { kind: "permission", tool: "Bash", text: "Bash: git push origin main", detail: "git push origin main" }, "0000aaaa"),
  fake("sketch-b7", "interactive", { kind: "permission", tool: "Edit", text: "Edit: Sketch/Canvas.swift", detail: "Sketch/Canvas.swift" }, null),
  fake("wohn-term", "background", { kind: "question", text: "Tea or coffee?", options: [{ label: "Tea" }, { label: "Coffee" }], questions: 1 }, "0000bbbb"),
] : [];
const DEMO_DIALOG: Dialog = { title: "Do you want to proceed?", lines: [], multi: false, choices: [
  { n: 1, label: "Yes" }, { n: 2, label: "Yes, and don't ask again for git push commands in this project" }, { n: 3, label: "No" },
  { n: 4, label: "No, and tell Claude what to do differently", typed: true }] };
if (demo) {
  DEMO.forEach((s, i) => { const sl = make(s); sl.since = i; slips.set(s.key, sl); draw(sl, s); });
  renderAsks();
  setOpen(slips.get(DEMO[0].key)!, true);
}
