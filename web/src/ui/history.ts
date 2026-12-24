// The last few things said, at the bottom right, as Wayside's events (its .events, the runs of who said what; FUN-158;
// the person, 12-13: "I think I still would like to have wayside cafe bottom right compact chat history compoennt, so that I
// still can check some short history and click on images or something").
//
// It follows whom your talk goes to (your tag's "→ name"; the main session unless you picked another): a run per
// speaker, the name small and bold on its own line (yours in amber), what was said under it the card's whole width
// (FUN-191: "should the name be on top of the message, then the message no need the large padding on the
// leading"), Claude's as a short gist. Pictures show small, and a click opens them large. A click on a line opens the
// full chat there; F does the same from anywhere. At the foot, it keeps up as things are said; scrolled up to read
// back, it stays where you are, and "↓ New messages" takes you down when there are. Hidden while the full chat is
// open, or the longer card for `/` (it has the same corner).
// What you send shows at once (FUN-194: "the message I sent here is not showong on the side direction, seems
// with a delay"): faded while it goes, solid once the session has it, "Not sent · Try again" if it didn't get there. The
// transcript's own copy takes its place when it comes, so it never shows twice.
import { splitRefs } from "./mention.ts";
import "./history.css";
import { el, sessionOf, state, mainKey } from "./common.ts";
import { said, type Item } from "./chat/data.ts";
import { gist, plainLine } from "./chat/md.ts";
import { listenBtn } from "./listen.ts";
import { pasteParts, pastedEl } from "./chat/paste.ts";
import { openViewer } from "./chat/viewer.ts";
import { openSession, windowShows } from "./window.ts";
import { talkTarget, talking, openFullChat } from "./talk.ts";
import { miniBlock, drawMini } from "./miniblock.ts";
import { statusLineEl, drawBars } from "./statusline.ts";
import { projChip, projSig } from "./project.ts";

const box = el("div", "history");
box.id = "history";
box.hidden = true;
const list = el("div", "h-list");
list.setAttribute("role", "log");
list.setAttribute("aria-label", "What was said");
const newB = el("button", "h-new", "↓ New messages"); newB.type = "button"; newB.hidden = true;
newB.onclick = (e) => { e.stopPropagation(); toFoot(); };
// (whom you're talking to, at its top: its block, small, its name and how it is; the room's agent unless your talk turned
// to another. FUN-218: "we can have the selected target, and you as default showing here, so that I know who
// I'm talking to")
// (its block in its colour beside two lines: its name and how it is, then its status line, FUN-219)
// ---------- folded (FUN-229, on replies shown twice, in the bubble and here: "maybe removing the side chat,
// or default collapse?"): it starts as a small pill, whom you talk to and how many new; the bubble over the block is
// where a reply shows. A tap on the pill opens the card, − folds it again, and it stays as you left it. FOLDS false
// puts the card back as it was, to compare. ----------
const FOLDS = true, OPEN_KEY = "wohn.sideChat.open";
let folded = FOLDS && localStorage.getItem(OPEN_KEY) !== "1";
const count = el("span", "h-count"); count.hidden = true;
function fold(v: boolean) {
  folded = FOLDS && v;
  try { if (folded) localStorage.removeItem(OPEN_KEY); else localStorage.setItem(OPEN_KEY, "1"); } catch {}
  seenN = items.length;
  box.classList.toggle("folded", folded);
  head.title = folded ? "Open the chat here" : "Open the whole conversation (F)";
  drawCount();
  if (!folded) { stick = true; draw(true); }
}
let seenN = 0;
function drawCount() {
  if (!folded) seenN = items.length;
  const n = items.slice(seenN).filter((x) => x.who === "agent" || x.who === "peer").length;
  count.textContent = n ? `${n} new` : "";
  count.hidden = !n;
}
const head = el("button", "h-head"), headMb = miniBlock(null, "m"), headName = el("b", "h-head-name"), headState = el("span", "h-head-state");
const headTop = el("span", "h-head-top"), headSl = el("span", "h-head-sl"), headText = el("span", "h-head-text");
head.type = "button"; head.title = "Open the whole conversation (F)";
let headProj: HTMLElement = el("span");
// (the name has its line, the project as its icon unless ⌥ is held; how it is, and the status line with ⌥, under it;
// the buttons their own corner: FUN-229: "here is weir", the − printed over "working", the name cut short)
const headSub = el("span", "h-head-sub");
headTop.append(headProj, headName, count); headSub.append(headState, headSl); headText.append(headTop, headSub); head.append(headMb, headText);
// (typing, it opens as Tab does, and closing it brings you back to your tag: FUN-221; a line in it does the same)
head.onclick = (e) => {
  e.stopPropagation();
  if (folded) { fold(false); return; }
  if (talking) { openFullChat(true); return; }
  const s = sessionOf(key); if (s) openSession(s, { full: true, tab: "conversation" });
};
// a press on the card while you type keeps the focus in your tag: it took it before, your tag closed, and whom you talk
// to went back to Wohn (FUN-221: "somehow tapping here shows Wohn")
box.addEventListener("mousedown", (e) => { if (talking) e.preventDefault(); });
let headSig = "";
// ---------- quiet a while, it fades (as the bubbles do: FUN-218); something new, a hover, turning the talk bar, or
// opening it to type brings it back ----------
const QUIET_MS = 45_000;
let lastNew = Date.now(), restKey: string | null = null, hovered = false;
box.addEventListener("pointerenter", () => { hovered = true; wake(); });
box.addEventListener("pointerleave", () => { hovered = false; lastNew = Date.now(); });
function wake() { lastNew = Date.now(); shut = false; box.classList.remove("resting"); }
function rest() {
  if (key !== restKey || talking || hovered) { restKey = key; wake(); return; }
  box.classList.toggle("resting", Date.now() - lastNew > QUIET_MS);
}
const STATE = { busy: "working", waiting: "needs you", idle: "", asleep: "asleep" } as const;
function drawHead() {
  const s = sessionOf(key);
  const sig = s ? `${s.key}|${s.name}|${s.status}|${projSig(s.project)}|${JSON.stringify(s.look ?? {})}|${JSON.stringify(s.statusline ?? null)}` : "";
  if (sig === headSig) return;
  headSig = sig;
  headSl.replaceChildren(statusLineEl(s?.statusline));
  headSl.hidden = !s?.statusline;
  drawMini(headMb, s);
  headName.textContent = s?.name ?? "";
  // ("Project › session", FUN-225; a tap on the project its shelf card, not the window)
  const pj = s?.project ? projChip(s.project) : el("span");
  headProj.replaceWith(pj); headProj = pj;
  headState.textContent = s ? (s.asleep?.waking ? "waking…" : STATE[s.status] ?? "") : "";
  headState.hidden = !headState.textContent;
  headSub.classList.toggle("empty", !headState.textContent && !s?.statusline);
}
// (a quiet ×: put it away, until something new is said, you turn to another, or you open / again: FUN-221: "why
// I cannot cancel the selection")
const closeB = el("button", "h-close", "×"); closeB.type = "button"; closeB.title = "Put it away (Esc)";
closeB.onclick = (e) => { e.stopPropagation(); shutHistory(); };
let shut = false;
/** put the card away (the × on it, or Esc with nothing else open); true if it was showing */
export function shutHistory(): boolean { const was = !box.hidden && !box.classList.contains("resting"); shut = true; box.hidden = true; return was; }
const foldB = el("button", "h-fold", "−"); foldB.type = "button"; foldB.title = "Fold it to a pill";
foldB.onclick = (e) => { e.stopPropagation(); fold(true); };
foldB.hidden = !FOLDS;
const btns = el("span", "h-btns"); btns.append(foldB, closeB);
box.append(btns, head, list, newB);
box.classList.toggle("folded", folded);
if (folded) head.title = "Open the chat here";
document.body.append(box);
// at the foot (or not): kept as you scroll, since a hidden card can't say where it was
let stick = true;
function toFoot() { list.scrollTop = list.scrollHeight; stick = true; newB.hidden = true; fade(); }

const KEEP = 14;
let key: string | null = null, items: Item[] = [], next = 0, loading = 0;

// ---------- what you sent, until the transcript has it ----------
interface Out { id: number; key: string; text: string; pics: string[]; state: "sending" | "sent" | "failed" | "held"; at: number; retry?: () => void }
let outs: Out[] = [], outId = 0;
const norm = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();
/** the talk bar sent this: show it now, faded; returns its handle */
export function sending(k: string, text: string, pics: string[] = []): number {
  const o: Out = { id: ++outId, key: k, text, pics, state: "sending", at: Date.now() };
  outs.push(o);
  if (k === key) draw(true);
  return o.id;
}
/** held for a session that's asleep: it goes in once it's woken (FUN-206) */
export function heldOut(id: number) {
  const o = outs.find((x) => x.id === id);
  if (!o) return;
  o.state = "held"; o.at = Date.now();
  if (o.key === key) draw();
}
/** it reached the session (or didn't: then Try again does `retry`, and this one goes) */
export function sendingDone(id: number, ok: boolean, retry?: () => void) {
  const o = outs.find((x) => x.id === id);
  if (!o) return;
  o.state = ok ? "sent" : "failed"; o.retry = retry; o.at = Date.now();
  if (o.key === key) draw();
}
/** the transcript's copy came: it replaces the one shown (by its words; a picture alone, by being a picture) */
function settle(fresh: Item[]) {
  for (const x of fresh) {
    if (x.who !== "you") continue;
    const t = norm(x.text);
    const i = outs.findIndex((o) => o.key === key && o.state !== "failed" &&
      (o.text.trim() ? t.includes(norm(o.text).slice(0, 60)) : !!x.pics?.length));
    if (i >= 0) outs.splice(i, 1);
  }
  // one the transcript never shows (it went another way): solid a while, then gone
  outs = outs.filter((o) => (o.state !== "sent" && o.state !== "held") || Date.now() - o.at < (o.state === "held" ? 15 : 5) * 60e3);
}

/** the room changed (whom you talk to, or someone said something): follow it */
export function stepHistory() {
  // (it shows whom you talk to while you type; out of it, the main session's, always: a draft kept for another keeps
  // its own "→ name" for your next /, but the card no longer stays on it, looking chosen: FUN-221)
  const k = talking ? talkTarget() : mainKey();
  if (k !== key) {
    // (woken, a session has a new key: what you sent it, and wait on, goes with it: FUN-206)
    const was = k ? state.room?.sessions.find((s) => s.key === k)?.was : undefined;
    if (was) for (const o of outs) if (was.includes(o.key)) o.key = k!;
    key = k; items = []; next = 0; seenN = 0; stick = true; void load();
  }
  drawHead();
  rest();
  closeB.hidden = talking;                                // (typing, the card is whom you talk to: it stays)
  const away = !!windowShows()?.full || !!document.querySelector(".t-long-card:not([hidden])");
  const hide = shut || !key || !(items.length || outs.some((o) => o.key === key)) || away;
  if (hide !== box.hidden) { box.hidden = hide; if (!hide && stick) toFoot(); }
}

async function load() {
  const k = key, n = ++loading;
  if (!k) { draw(); return; }
  const p = await said.page(k, null, 24).catch(() => null);
  if (n !== loading || !p) return;
  items = p.items; next = p.next; seenN = items.length;
  settle(items);
  draw(true);
  wake();
}
// what's new, every few seconds while the page is in front of you
setInterval(async () => {
  if (!key || document.hidden) return;
  // (nothing read yet: a session just started or resumed has no transcript for a moment, so look again, rather than
  // wait on an offset that never comes: FUN-206, the main session's replies missing after its resume)
  if (!next) { void load(); return; }
  const k = key, n = loading;
  const t = await said.tail(k, next).catch(() => null);
  if (!t || k !== key || n !== loading) return;
  if (t.restart) { void load(); return; }
  next = t.next;
  if (t.items.length) { items = items.concat(t.items); settle(t.items); draw(); wake(); drawCount(); if (!stick && !folded) newB.hidden = false; }
}, 2500);

const name = (who: Item["who"], from?: string) => {
  if (who === "you") return state.room?.me?.name ?? "You";
  if (who === "peer") return from ?? "a session";
  const s = sessionOf(key);
  return s?.name ?? "Claude";
};

function draw(foot = false) {
  if (foot) stick = true;
  const mineOut = outs.filter((o) => o.key === key);
  const shown: (Item & { out?: Out })[] = [
    ...items.filter((x) => (x.who === "you" || x.who === "agent" || x.who === "peer") && (x.text.trim() || x.pics?.length)),
    ...mineOut.map((o) => ({ who: "you" as const, text: o.text, pics: o.pics, out: o })),
  ].slice(-KEEP);
  list.replaceChildren();
  let run: HTMLElement | null = null, last = "";
  for (const x of shown) {
    const who = x.who + ":" + (x.from ?? "");
    if (!run || who !== last) {
      run = el("div", `h-run${x.who === "you" ? " mine" : ""}`);
      run.append(el("span", "h-by", name(x.who, x.from)));
      list.append(run);
      last = who;
    }
    const line = el("div", "h-ev");
    const tx = el("span", "h-tx");
    if (x.who === "agent") { tx.innerHTML = gist(x.text, 150).html; drawBars(tx); }
    else {
      // (what you pasted: a quiet chip and its start, not its tags: FUN-229)
      let left = 150;
      for (const p of pasteParts(splitRefs(x.text).text)) {     // (without the block for what you named: FUN-251)
        if (left <= 0) break;
        if (p.pasted) { tx.append(pastedEl(p.text, Math.min(left, 70), "pasted h-paste")); left -= 70; }
        // (its words without their marks, on one line, so a cut never leaves half a pair: FUN-148)
        else { const t = plainLine(p.text); tx.append(t.length > left ? t.slice(0, left - 1).replace(/\s+\S*$/, "") + "…" : t, " "); left -= t.length; }
      }
    }
    line.append(tx);
    if (x.who === "agent" && x.text.trim()) { const said = x.text; line.append(listenBtn(() => said, "h-listen", true)); }   // (FUN-333)
    if (x.pics?.length) {
      const pics = el("span", "h-pics");
      x.pics.slice(0, 4).forEach((u, i) => {
        const b = el("button", "h-pic");
        b.type = "button"; b.title = "Open the picture";
        const im = el("img"); im.src = u; im.alt = ""; im.loading = "lazy";
        b.append(im);
        b.onclick = (e) => { e.stopPropagation(); openViewer(x.pics!, i); };
        pics.append(b);
      });
      line.append(pics);
    }
    const o = x.out;
    if (o) {
      line.classList.add(o.state);
      if (o.state === "sending") line.title = "Sending…";
      if (o.state === "held") { line.title = "It's asleep: this goes in once it wakes"; line.append(el("span", "h-held", " · waits for it to wake")); }
      if (o.state === "failed") {
        const f = el("span", "h-fail", "Not sent · ");
        const again = el("button", "h-again", "Try again");
        again.type = "button";
        again.onclick = (e) => { e.stopPropagation(); outs = outs.filter((y) => y !== o); draw(); o.retry?.(); };
        f.append(again);
        line.append(f);
      }
    }
    line.onclick = () => { if (talking) { openFullChat(true); return; } const s = sessionOf(key); if (s) openSession(s, { full: true }); };
    run.append(line);
  }
  stepHistory();                                         // (shown first: a hidden card can't be scrolled)
  if (stick) toFoot();
  fade();
}
// more above, scrolled out of view: the top edge fades rather than cuts a line
function fade() { list.classList.toggle("more-above", list.scrollTop > 4); }
list.addEventListener("scroll", () => {
  stick = list.scrollHeight - list.scrollTop - list.clientHeight < 12;
  if (stick) newB.hidden = true;
  fade();
}, { passive: true });
// a picture that loads, a line that wraps anew: still at the foot, if it was
new ResizeObserver(() => { if (stick && !box.hidden) list.scrollTop = list.scrollHeight; }).observe(list);
