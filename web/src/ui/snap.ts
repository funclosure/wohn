// Snap and mark (FUN-188, 12-13: "improve my current flow of taking a screenshot and annotate and copy and send
// to you"). P (or "Snap and mark" in your menu) takes a picture of just what you see, the room and everything over it;
// it opens over the room with the whiteboard's marker: free hand, a box, a ring, an arrow, words; three colours, red
// first; Undo. Attach (or Enter) puts it with your words, as a pasted picture is (the person, 12-13: "we don't need to
// support typing here, it attach as the image for me here"): in the open chat's line, or in your talk bar, to whom it
// was taken for; you write and send there, and snap again for another. Esc (or ×) throws it away.
import "./snap.css";
import { el, sessionOf, toast } from "./common.ts";
import { renderer } from "../scene/kit.ts";
import { grabFrame } from "../sight.ts";
import { overlayImage } from "./snap-dom.ts";
import { drawLine, drawText } from "../ink-draw.ts";
import { chatShown, chat } from "./window.ts";
import { talkTarget, setTarget, dropPictures } from "./talk.ts";
import type { TextMark } from "../ink-model.ts";

type Tool = "pen" | "box" | "ring" | "arrow" | "words";
type Stroke = { c: number; w: number; abs: number[] };
type Mark = { strokes: Stroke[] } | { text: TextMark };
const COLOURS: [number, string][] = [[1, "Red"], [2, "Blue"], [0, "Black"]];   // (the whiteboard's markers: ink-model.ts)
const TOOLS: [Tool, string, string, string][] = [
  ["pen", "Free hand", "1", `<path d="M3.5 14.5c2.2-4.6 4.4-6.9 6.2-6.9 2.3 0-.4 5.4 1.9 5.4 1.5 0 2.8-1.9 4.9-5"/>`],
  ["box", "Box", "2", `<rect x="3.5" y="5" width="13" height="10" rx="1"/>`],
  ["ring", "Circle", "3", `<ellipse cx="10" cy="10" rx="6.8" ry="5.3"/>`],
  ["arrow", "Arrow", "4", `<path d="M4 16 15.5 4.5M9.5 4.5h6v6"/>`],
  ["words", "Words", "5", `<path d="M5 5.5h10M10 5.5v10"/>`],
];
const svg = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;

// ---------- the card ----------
const layer = el("div", "snap"); layer.hidden = true;
layer.setAttribute("role", "dialog"); layer.setAttribute("aria-label", "Snap and mark");
const head = el("div", "snap-head");
const toEl = el("span", "snap-to");
const xB = el("button", "snap-x"); xB.type = "button"; xB.title = "Throw it away (Esc)"; xB.setAttribute("aria-label", "Throw it away");
xB.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
const tray = el("div", "snap-tray"); tray.setAttribute("role", "toolbar"); tray.setAttribute("aria-label", "Marker");
const toolBs = new Map<Tool, HTMLButtonElement>(), colourBs = new Map<number, HTMLButtonElement>();
for (const [t, name, key, d] of TOOLS) {
  const b = el("button", "snap-tool"); b.type = "button"; b.innerHTML = svg(d); b.title = `${name} (${key})`; b.setAttribute("aria-label", name);
  b.onclick = () => pickTool(t); toolBs.set(t, b); tray.append(b);
}
tray.append(el("span", "snap-sep"));
for (const [c, name] of COLOURS) {
  const b = el("button", "snap-c"); b.type = "button"; b.title = name; b.setAttribute("aria-label", name);
  b.style.setProperty("--ink", ["#23262b", "#c2413a", "#2c5fae"][c]); b.append(el("i"));
  b.onclick = () => pickColour(c); colourBs.set(c, b); tray.append(b);
}
tray.append(el("span", "snap-sep"));
const undoB = el("button", "snap-textbtn", "Undo"); undoB.type = "button"; undoB.title = "Undo (⌘Z)"; undoB.onclick = () => undo();
tray.append(undoB);
const attachB = el("button", "snap-attach", "Attach"); attachB.type = "button"; attachB.title = "Put it with your words (Enter)";
attachB.onclick = () => attach();
head.append(el("b", "", "Snap and mark"), tray, attachB, xB);
// (on a touch screen Undo goes beside Attach, under the tools, and × to the title's line: FUN-336)
if (matchMedia("(hover: none) and (pointer: coarse)").matches) { undoB.previousElementSibling?.remove(); head.insertBefore(undoB, attachB); }

const stage = el("div", "snap-stage");
const pic = el("canvas", "snap-pic"), ink = el("canvas", "snap-ink");
ink.setAttribute("role", "img"); ink.setAttribute("aria-label", "Your snap: draw on it");
const wordsIn = el("input", "snap-words"); wordsIn.type = "text"; wordsIn.hidden = true; wordsIn.placeholder = "Words…"; wordsIn.maxLength = 120;
stage.append(pic, ink, wordsIn);

// (no key names on a touch screen: FUN-336)
const foot = el("div", "snap-foot", matchMedia("(hover: none) and (pointer: coarse)").matches
  ? "Draw on it, then Attach: it goes with what you write next · × throws it away"
  : "Draw on it, then Attach (or Enter): it goes with what you write next · Esc throws it away");
const card = el("div", "snap-card");
card.append(head, stage, foot);
layer.append(card);
document.body.append(layer);
xB.onclick = () => closeSnap();

// ---------- state ----------
let tool: Tool = "pen", colour = 1, marks: Mark[] = [], drawing: Stroke[] | null = null, from: [number, number] | null = null;
let W = 0, H = 0, PEN = 10, busy = false;
const ctx = ink.getContext("2d")!;
function pickTool(t: Tool) {
  tool = t;
  for (const [k, b] of toolBs) b.setAttribute("aria-pressed", String(k === t));
  layer.classList.toggle("wording", t === "words");
}
function pickColour(c: number) {
  colour = c;
  for (const [k, b] of colourBs) b.setAttribute("aria-pressed", String(k === c));
  if (!wordsIn.hidden) wordsIn.style.color = ["#23262b", "#c2413a", "#2c5fae"][c];
}
pickTool("pen"); pickColour(1);
export const snapOpen = () => !layer.hidden;

// ---------- taking it ----------
/** take a picture of what you see, and open it to mark */
export async function snap() {
  if (busy || snapOpen()) return;
  busy = true;
  const target = chatShown() ? chat.key : talkTarget();
  try {
    const scale = renderer.domElement.width / innerWidth;
    // the page first (as it is this moment), then the room's next frame under it
    const [over, frame] = await Promise.all([overlayImage([renderer.domElement], scale).catch(() => null), grabFrame()]);
    W = frame.width; H = frame.height;
    pic.width = ink.width = W; pic.height = ink.height = H;
    const g = pic.getContext("2d")!;
    g.drawImage(frame, 0, 0);
    if (over) g.drawImage(over, 0, 0, W, H);
    else toast("Only the room came out: this browser won't picture what's over it");
    PEN = Math.max(6, Math.round(W / 260));
    marks = []; drawing = null; draw();
    snapTarget = target;
    const s = sessionOf(target);
    toEl.textContent = s ? "→ " + s.name : "No one to send it to";
    head.querySelector("b")!.after(toEl);
    hideWords();
    layer.hidden = false;
    fit(); requestAnimationFrame(fit);   // (again, measured, once it has a size: FUN-336)
    setTimeout(() => attachB.focus(), 0);
  } finally { busy = false; }
}
let snapTarget: string | null = null;

// the picture as large as the screen allows, its own shape
function fit() {
  if (!W) return;
  // (what's around the picture, as it is: a phone's head is taller, its buttons a finger's size: FUN-336)
  const around = stage.offsetHeight ? card.offsetHeight - stage.offsetHeight : 126;
  const maxW = innerWidth - 48, maxH = innerHeight - around - 24;
  const k = Math.min(maxW / W, maxH / H);
  stage.style.width = Math.round(W * k) + "px"; stage.style.height = Math.round(H * k) + "px";
}
addEventListener("resize", () => { if (snapOpen()) fit(); });

export function closeSnap() {
  layer.hidden = true; hideWords(); marks = []; drawing = null;
  pic.width = ink.width = 1;   // (let the big picture go)
}

// ---------- marking ----------
function draw() {
  ctx.clearRect(0, 0, W, H);
  for (const m of marks) {
    if ("text" in m) drawText(ctx, m.text);
    else for (const s of m.strokes) drawLine(ctx, s);
  }
  if (drawing) for (const s of drawing) drawLine(ctx, s);
  undoB.disabled = !marks.length;
}
const at = (e: PointerEvent): [number, number] => {
  const r = ink.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
};
/** points along a straight line, close enough that the marker's curve keeps to it */
function along(out: number[], x0: number, y0: number, x1: number, y1: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (PEN * 0.8)));
  for (let i = out.length ? 1 : 0; i <= n; i++) out.push(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
  return out;
}
function shape(t: Tool, [x0, y0]: [number, number], [x1, y1]: [number, number]): Stroke[] {
  const st = (abs: number[]) => ({ c: colour, w: PEN, abs });
  if (t === "box") {
    const p: number[] = [];
    along(p, x0, y0, x1, y0); along(p, x1, y0, x1, y1); along(p, x1, y1, x0, y1); along(p, x0, y1, x0, y0);
    return [st(p)];
  }
  if (t === "ring") {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2, p: number[] = [];
    const n = Math.max(24, Math.ceil((Math.PI * (rx + ry)) / (PEN * 0.8)));
    for (let i = 0; i <= n + 2; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; p.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); }
    return [st(p)];
  }
  // an arrow: its line, and its head at the end you let go
  const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0), hl = Math.min(len * 0.45, PEN * 3.2);
  const h1 = [x1 - hl * Math.cos(a - 0.5), y1 - hl * Math.sin(a - 0.5)], h2 = [x1 - hl * Math.cos(a + 0.5), y1 - hl * Math.sin(a + 0.5)];
  const head: number[] = []; along(head, h1[0], h1[1], x1, y1); along(head, x1, y1, h2[0], h2[1]);
  return [st(along([], x0, y0, x1, y1)), st(head)];
}
ink.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  if (!wordsIn.hidden) { commitWords(); if (tool === "words") return; }
  const p = at(e);
  if (tool === "words") { openWords(p); return; }
  ink.setPointerCapture(e.pointerId);
  from = p;
  drawing = [{ c: colour, w: PEN, abs: [...p] }];
  draw();
});
ink.addEventListener("pointermove", (e) => {
  if (!drawing || !from) return;
  const p = at(e);
  if (tool === "pen") {
    const s = drawing[0].abs, lx = s[s.length - 2], ly = s[s.length - 1];
    if (Math.hypot(p[0] - lx, p[1] - ly) < PEN * 0.35) return;
    s.push(lx + (p[0] - lx) * 0.6, ly + (p[1] - ly) * 0.6);
  } else drawing = shape(tool, from, p);
  draw();
});
const finish = () => {
  if (!drawing) return;
  const small = tool !== "pen" && drawing[0].abs.length <= 2;
  if (!small) marks.push({ strokes: drawing });
  drawing = null; from = null;
  draw();
};
ink.addEventListener("pointerup", finish);
ink.addEventListener("pointercancel", finish);
function undo() {
  if (!wordsIn.hidden) { hideWords(); return; }
  marks.pop(); draw();
}

// words: typed where you tap, in the marker's hand
let wordsAt: [number, number] = [0, 0];
const wordSize = () => Math.max(28, Math.round(W / 42));
function openWords(p: [number, number]) {
  wordsAt = p;
  const r = ink.getBoundingClientRect(), k = r.width / W;
  wordsIn.style.left = p[0] * k + "px"; wordsIn.style.top = p[1] * k + "px";
  wordsIn.style.fontSize = wordSize() * k + "px";
  wordsIn.style.color = ["#23262b", "#c2413a", "#2c5fae"][colour];
  wordsIn.value = ""; wordsIn.hidden = false;
  wordsIn.focus();
}
function hideWords() { wordsIn.hidden = true; wordsIn.value = ""; }
function commitWords() {
  const t = wordsIn.value.trim();
  if (t) marks.push({ text: { id: "snap", k: "text", x: wordsAt[0], y: wordsAt[1], s: wordSize(), c: colour, text: t } });
  hideWords(); draw();
}
wordsIn.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); commitWords(); attachB.focus(); }
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hideWords(); attachB.focus(); }
});

// ---------- its keys, while it's open (main.ts hands them over) ----------
export function snapKey(e: KeyboardEvent) {
  if (document.activeElement === wordsIn) return;          // (its own keys: Enter puts the words down, Esc drops them)
  if (e.key === "Escape") { e.preventDefault(); closeSnap(); return; }
  if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); attach(); return; }
  if ((e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = TOOLS.find(([, , k]) => k === e.key);
  if (t) { e.preventDefault(); pickTool(t[0]); }
}

// ---------- attaching it: with your words, where you write them ----------
async function attach() {
  if (!wordsIn.hidden) commitWords();
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const g = out.getContext("2d")!; g.drawImage(pic, 0, 0); g.drawImage(ink, 0, 0);
  const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/png"));
  if (!blob) { toast("Couldn't make the picture"); return; }
  const file = new File([blob], `snap-${Date.now()}.png`, { type: "image/png" });
  const forChat = chatShown() && chat.key === snapTarget;
  closeSnap();
  if (!forChat && snapTarget && sessionOf(snapTarget)) setTarget(snapTarget);
  dropPictures([file]);
  if (forChat) chat.focus();
}
