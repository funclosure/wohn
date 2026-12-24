// Replies in the room: a small card over the block that answered, as Wayside's speech over a figure, but made to read.
// It shows the gist of the reply (Markdown rendered, code and tables left out), with "Read all" when there is more; a
// tap opens the session's full chat. While the session works on what you said, the card shows three soft dots.
//
// Where it sits: above its block's name tag if that's clear; if it would cover another block's tag (or the talk bar,
// or the column on the right), it moves aside: above-left, above-right, higher, or beside the tag, whichever covers
// least, and a thin line ties it back to its tag. It keeps its place unless another is clearly better, so it doesn't
// jump about while the view turns.
import { blocks } from "../../scene/blocks.ts";
import { el } from "../common.ts";
import { gist } from "./md.ts";
import { drawBars } from "../statusline.ts";

const layer = el("div", "bb-layer");
const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
lines.classList.add("bb-lines");
layer.append(lines);
document.body.append(layer);

interface Bubble { key: string; el: HTMLElement; body: HTMLElement; dots: HTMLElement; more: HTMLButtonElement; line: SVGGElement;
  pos: { x: number; y: number } | null; hide?: ReturnType<typeof setTimeout>; hover: boolean; text: string; working: boolean; ms: number;
  gistMore?: boolean; cut?: boolean }
const all = new Map<string, Bubble>();
let onOpen: (key: string) => void = () => {};
export function onBubbleOpen(f: (key: string) => void) { onOpen = f; }

function get(key: string): Bubble {
  let b = all.get(key);
  if (b) return b;
  const node = el("div", "bb"), body = el("div", "bb-body"), dots = el("div", "bb-dots"), more = el("button", "bb-more");
  dots.innerHTML = "<i></i><i></i><i></i>";
  readAll(more);
  node.append(body, dots, more);
  // the tie back to its tag: a cream line over a soft dark one, so it reads by day and by night, and a dot at the tag
  const line = document.createElementNS("http://www.w3.org/2000/svg", "g");
  line.innerHTML = `<line class="under"/><line class="over"/><circle r="2.2"/>`;
  lines.append(line);
  layer.append(node);
  b = { key, el: node, body, dots, more, line, pos: null, hover: false, text: "", working: false, ms: 0 };
  const me = b;
  node.onclick = () => onOpen(key);
  node.onmouseenter = () => { me.hover = true; clearTimeout(me.hide); };
  node.onmouseleave = () => { me.hover = false; if (!me.working && me.text) later(me); };
  all.set(key, b);
  requestAnimationFrame(() => node.classList.add("in"));
  loop();
  return b;
}
function later(b: Bubble) {
  clearTimeout(b.hide);
  b.hide = setTimeout(() => drop(b), b.ms);
}
function drop(b: Bubble) {
  if (b.hover) return;
  b.el.classList.remove("in");
  b.line.remove();
  setTimeout(() => { if (all.get(b.key) === b && !b.el.classList.contains("in")) { b.el.remove(); all.delete(b.key); } }, 400);
}
function draw(b: Bubble) {
  b.el.classList.toggle("working", b.working);
  b.el.classList.toggle("has-text", !!b.text);
  if (!b.el.classList.contains("in")) requestAnimationFrame(() => b.el.classList.add("in"));
}

/** It's working on what you said: dots, until it answers or goes quiet. */
export function bubbleWorking(key: string, on: boolean) {
  const b = on ? get(key) : all.get(key);
  if (!b) return;
  b.working = on;
  if (on) clearTimeout(b.hide);
  else if (!b.text) { drop(b); return; }
  else later(b);
  draw(b);
}
/** A reply: its gist. Long ones say so, and a tap reads the rest in the full chat. */
export function bubbleSay(key: string, text: string) {
  const b = get(key);
  const g = gist(text, 240);
  b.text = text;
  b.body.innerHTML = g.html;
  drawBars(b.body);
  b.gistMore = g.more; b.more.hidden = !g.more && !b.cut; readAll(b.more);
  b.el.classList.remove("note");
  b.ms = Math.min(60000, 20000 + text.length * 50);          // time to read it; hovering holds it
  if (!b.working) later(b); else clearTimeout(b.hide);
  draw(b);
}
/** It waits for you: the question, in the bubble, and it stays until the session moves on. */
export function bubbleNote(key: string, text: string) {
  const b = get(key);
  b.text = text; b.body.textContent = text; b.more.hidden = false; b.more.textContent = "Open";
  b.el.classList.add("note");
  b.working = false; clearTimeout(b.hide);
  draw(b);
}
export function bubbleClear(key: string) { const b = all.get(key); if (b) { b.hover = false; b.text = ""; b.working = false; drop(b); } }

// ---------- where each one sits ----------
type R = { l: number; t: number; r: number; b: number };
const overlap = (a: R, b: R) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const rectOf = (e: Element, pad = 0): R | null => {
  const r = e.getBoundingClientRect();
  return r.width ? { l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad } : null;
};
let running = false, columnNeed = 0;
/** how tall the replies over your lines are, in the column on a narrow screen while you talk (0 otherwise): your tag
 *  goes to the foot of the screen when they won't fit over your head (talk.ts, FUN-322) */
export const replyHeight = () => columnNeed;
function loop() {
  if (running) return;
  running = true;
  const frame = () => {
    if (!all.size) { running = false; return; }
    layout();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function layout() {
  const tags: { key: string; r: R }[] = [];
  for (const [key, blk] of blocks) {
    if (blk.tag.style.display === "none") continue;
    const r = rectOf(blk.tag, 4);
    if (r) tags.push({ key, r });
  }
  const fixed: R[] = [];
  for (const sel of [".t-me.on", "#say.open", ".t-long-card:not([hidden])", "#menu.open", "#meBtn", "#history:not([hidden])"]) { const n = document.querySelector(sel); const r = n && rectOf(n, 6); if (r) fixed.push(r); }
  const placed: R[] = [];
  // (above a phone's keyboard: the last reply is seen over it, FUN-322)
  const W = innerWidth, H = visualViewport ? visualViewport.offsetTop + visualViewport.height : innerHeight;
  // a narrow screen while you talk: one column over your head, the reply, under it your lines, under them your tag,
  // none over another (they're each near the screen's width: side by side they lay over each other, FUN-322). Short of
  // height (the keyboard up), your older lines go first, then the reply is cut to the room left, with Read all
  const me = W <= 560 ? document.querySelector<HTMLElement>(".t-me.on") : null;
  const saidEl = document.querySelector<HTMLElement>(".t-said");
  let colTop = 0, ceiling = 8;
  if (me) {
    const parts = [me.querySelector(".t-tag"), me.querySelector(".t-above")].map((e) => (e && (e as HTMLElement).offsetHeight ? rectOf(e) : null)).filter((r): r is R => !!r);
    colTop = parts.length ? Math.min(...parts.map((r) => r.t)) : H - 60;
    const shown = [...all.values()].filter((b) => tags.some((t) => t.key === b.key));
    // (each one's whole height, cut or not: measured cut, it would seem to fit and come uncut again, frame by frame)
    const whole = (b: Bubble) => b.el.offsetHeight - b.body.offsetHeight + b.body.scrollHeight;
    // (its ceiling: under your name's button at the top, if that's there, else the screen's top)
    const you = document.getElementById("meBtn"), youR = you && you.offsetHeight ? rectOf(you) : null;
    ceiling = Math.max(8 + (visualViewport?.offsetTop ?? 0), youR ? youR.b + 6 : 0);
    const need = shown.reduce((n, b) => n + whole(b) + 6, 0), room = colTop - 6 - ceiling;
    columnNeed = need;
    if (need > room && saidEl && saidEl.querySelectorAll(".tm").length > 1) saidEl.classList.add("squeeze");
    else if (need + 60 < room) saidEl?.classList.remove("squeeze");
    // (still too tall: each reply cut to its share of the room, Read all shown)
    const share = shown.length ? room / shown.length - 6 : room;
    for (const b of shown) {
      const extra = b.el.offsetHeight - b.body.offsetHeight, fit = Math.max(40, Math.floor(share - extra));
      const cut = need > room && b.body.scrollHeight > fit;
      if (cut !== !!b.cut) { b.cut = cut; b.body.style.maxHeight = cut ? `${fit}px` : ""; b.body.style.overflow = cut ? "hidden" : ""; b.more.hidden = !cut && !b.gistMore; }
      else if (cut) b.body.style.maxHeight = `${fit}px`;
    }
  } else {
    columnNeed = 0;
    saidEl?.classList.remove("squeeze");
    for (const b of all.values()) if (b.cut) { b.cut = false; b.body.style.maxHeight = ""; b.body.style.overflow = ""; b.more.hidden = !b.gistMore; }
  }
  for (const b of all.values()) {
    const own = tags.find((t) => t.key === b.key);
    if (!own) { b.el.style.visibility = "hidden"; b.line.setAttribute("visibility", "hidden"); continue; }
    b.el.style.visibility = "";
    const w = b.el.offsetWidth, h = b.el.offsetHeight;
    const cx = (own.r.l + own.r.r) / 2, top = own.r.t;
    const cands = [
      { x: cx - w / 2, y: top - h - 6 },
      { x: cx - w + 28, y: top - h - 6 },
      { x: cx - 28, y: top - h - 6 },
      { x: cx - w / 2, y: top - h - 46 },
      { x: own.r.l - w - 10, y: own.r.b - h },
      { x: own.r.r + 10, y: own.r.b - h },
      { x: cx - w - 30, y: top - h - 40 },
      { x: cx + 30, y: top - h - 40 },
    ];
    let best = cands[0], bestScore = Infinity;
    if (me) {
      // (in the column: straight over what's under it, newest nearest your lines)
      const y = colTop - 6 - h - placed.reduce((n, r) => n + (r.b - r.t) + 6, 0);
      best = { x: Math.min(Math.max(12, W / 2 - w / 2), W - w - 12), y: Math.max(ceiling, y) };
      bestScore = -Infinity;
    }
    if (!me) cands.forEach((c, i) => {
      const x = Math.min(Math.max(8, c.x), W - w - 8), y = Math.min(Math.max(8, c.y), H - h - 8);
      const r = { l: x, t: y, r: x + w, b: y + h };
      let score = i * 400 + Math.abs(x - c.x) * 20 + Math.abs(y - c.y) * 20;
      for (const t of tags) score += overlap(r, t.r) * (t.key === b.key ? 30 : 12);
      for (const f of fixed) score += overlap(r, f) * 8;
      for (const p of placed) score += overlap(r, p) * 10;
      if (b.pos && Math.hypot(b.pos.x - x, b.pos.y - y) < 4) score -= 900;     // stay put unless clearly better
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    });
    // ease toward the new place, so a move reads as a move
    const p = b.pos ? { x: b.pos.x + (best.x - b.pos.x) * 0.35, y: b.pos.y + (best.y - b.pos.y) * 0.35 } : best;
    b.pos = p;
    b.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    placed.push({ l: p.x, t: p.y, r: p.x + w, b: p.y + h });
    // the tie back to its tag, when it isn't right above it
    const ax = cx, ay = top + 2;
    const bx = Math.min(Math.max(ax, p.x + 12), p.x + w - 12), by = ay < p.y ? p.y : Math.min(p.y + h, ay);
    const far = Math.hypot(bx - ax, by - ay) > 14;
    b.line.setAttribute("visibility", far ? "visible" : "hidden");
    for (const l of b.line.querySelectorAll("line")) {
      l.setAttribute("x1", String(ax)); l.setAttribute("y1", String(ay)); l.setAttribute("x2", String(bx)); l.setAttribute("y2", String(by));
    }
    const c = b.line.querySelector("circle")!;
    c.setAttribute("cx", String(ax)); c.setAttribute("cy", String(ay));
  }
}

// "Read all", with its key: F in the room, Tab while you type in your tag (style: body.talking picks which shows)
function readAll(b: HTMLElement) {
  b.innerHTML = 'Read all <kbd class="bb-k k-room">F</kbd><kbd class="bb-k k-talk">Tab</kbd>';
  b.title = "The full conversation (F, or Tab while you type)";
}
