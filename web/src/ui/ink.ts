// The whiteboard up close (FUN-161, 12-13: "I want the larger standing whiteboard in the room that I can
// brainstorm things"), from Wayside's app/src/ink.ts, for one person: a tap on the board on its stand (or W) brings it to
// you, then it opens here, in the middle over the dimmed room, 3:2, as large as the screen allows. Four markers in two
// widths, an eraser that rubs out what it passes over, Undo (your last line, or a note you moved or took off), Wipe
// (with a few seconds to undo it). Notes Claude pins (`wohn note`) sit over the ink: drag one to move it, × takes it off.
// Your own notes (FUN-167, 12-13: "amazing, how can I also add the notes"): the Note tool (N), a paper, a tap where
// it goes, then type; Enter pins it, signed with your name. A double tap on any note changes its words or its paper.
// Kept until wiped, on the server (server/ink.ts, ~/.wohn/ink.json); the board in the room shows the same.
//
// One pointer draws; nothing scrolls or zooms. Points are smoothed a little as they come, kept no closer than
// INK_STEP, and the finished line, simplified, goes to the server.
import "./ink.css";
import { el, state, toast } from "./common.ts";
import {
  INK_COLOURS, INK_ERASER, INK_ERASER_W, INK_H, INK_MARKS, INK_NAMES, INK_STEP, INK_STROKE, INK_UNDO_SHOW_MS, INK_W,
  INK_WIDTHS, NOTE_COLOURS, NOTE_FONT, NOTE_NAMES, NOTE_SIZE, cleanText, encodePoints, inkX, inkY, newInkId, noteX, noteY, simplify, type Mark, type NoteMark,
} from "../ink-model.ts";
import { InkLayer, inkStore, noteTilt, type Drawn } from "../ink-draw.ts";
import { flyBoard, boardAt } from "../scene/whiteboard.ts";

const PEN_KEY = "wohn:ink-pen";
const SMOOTH = 0.55;

// ---------- the server: the whole board when this page connects, then each change ----------
function connect() {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ink/events`);
  ws.onmessage = (e) => { try { inkStore.message(JSON.parse(e.data)); } catch {} };
  ws.onclose = () => setTimeout(connect, 1500);
}
connect();
async function post(path: string, body: object): Promise<any> {
  const r = await fetch(`/api/ink/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
}

// ---------- the card ----------
const svg = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
const scrim = el("div", "ink-scrim"); scrim.hidden = true;
const card = el("div", "ink-card"); card.hidden = true;
card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "The whiteboard");
const head = el("div", "ink-head");
const x = el("button", "ink-x"); x.type = "button"; x.title = "Put it back (Esc)"; x.setAttribute("aria-label", "Put it back");
x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
head.append(el("b", "", "The whiteboard"), el("span", "ink-sub", "kept until wiped · Claude reads it, and can pin notes"), x);
const boardEl = el("div", "ink-board");
const canvas = el("canvas", "ink-canvas");
canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "The whiteboard: draw on it");
const notesEl = el("div", "ink-notes");
const sayEl = el("p", "ink-say"); sayEl.hidden = true;
const wipedEl = el("div", "ink-wiped"); wipedEl.hidden = true;
const unwipe = el("button", "ink-textbtn", "Undo"); unwipe.type = "button";
wipedEl.append(el("span", "", "Wiped"), el("span", "", "·"), unwipe);
// (what two fingers bring nearer on a phone, FUN-325: the drawing, its notes and the note being written, together)
const viewEl = el("div", "ink-view");
viewEl.append(canvas, notesEl);
boardEl.append(viewEl, sayEl, wipedEl);

const tray = el("div", "ink-tray"); tray.setAttribute("role", "toolbar"); tray.setAttribute("aria-label", "Markers");
const pens = el("div", "ink-group"); pens.setAttribute("role", "radiogroup"); pens.setAttribute("aria-label", "Markers");
const tools: HTMLButtonElement[] = [];
for (let c = 0; c <= INK_ERASER; c++) {
  const b = el("button", c === INK_ERASER ? "ink-c ink-rub" : "ink-c"); b.type = "button";
  b.setAttribute("role", "radio");
  const name = c === INK_ERASER ? "Eraser" : INK_NAMES[c][0].toUpperCase() + INK_NAMES[c].slice(1);
  b.title = `${name} (${c === INK_ERASER ? "E" : c + 1})`; b.setAttribute("aria-label", name);
  if (c === INK_ERASER) b.innerHTML = svg(`<path d="M8 16.5h8.5"/><path d="M3.8 12.2l7.6-7.6a1.5 1.5 0 0 1 2.1 0l2.9 2.9a1.5 1.5 0 0 1 0 2.1l-6.9 6.9H7.9z"/><path d="M7.4 8.6l4 4"/>`);
  else { b.style.setProperty("--ink", INK_COLOURS[c]); b.append(el("i")); }
  b.onclick = () => { tool = c; noting = false; keepPen(); renderTray(); };
  tools.push(b); pens.append(b);
}
const widthsEl = el("div", "ink-group ink-widths"); widthsEl.setAttribute("role", "radiogroup"); widthsEl.setAttribute("aria-label", "Thick");
const widths = [0, 1].map((w) => {
  const b = el("button", "ink-w"); b.type = "button"; b.dataset.w = String(w); b.setAttribute("role", "radio");
  b.title = w ? "Thick" : "Thin"; b.setAttribute("aria-label", b.title); b.append(el("i"));
  b.onclick = () => { wide = w; noting = false; if (tool === INK_ERASER) tool = lastMarker; keepPen(); renderTray(); };
  widthsEl.append(b);
  return b;
});
// (on a narrow screen, FUN-325: one button for the two widths, a tap goes to the other)
const wTog = el("button", "ink-w ink-wtog"); wTog.type = "button"; wTog.append(el("i"));
wTog.onclick = () => { wide = wide ? 0 : 1; noting = false; if (tool === INK_ERASER) tool = lastMarker; keepPen(); renderTray(); };
widthsEl.append(wTog);
// the Note tool (FUN-167), and its papers while it's the one in hand
const notesGroup = el("div", "ink-group ink-notetool");
const noteBtn = el("button", "ink-c ink-pad"); noteBtn.type = "button"; noteBtn.setAttribute("role", "radio");
noteBtn.title = "A sticky note (N): tap where it goes, then type"; noteBtn.setAttribute("aria-label", "Sticky note");
noteBtn.innerHTML = svg(`<path d="M4.5 4.5h11v7.5l-3.5 3.5h-7.5z"/><path d="M15.5 12h-3.5v3.5"/>`);
noteBtn.onclick = () => { noting = !noting; renderTray(); };
const papersEl = el("div", "ink-group ink-papers"); papersEl.setAttribute("role", "radiogroup"); papersEl.setAttribute("aria-label", "Paper");
const papers = NOTE_COLOURS.map((col, c) => {
  const b = el("button", "ink-c ink-paper"); b.type = "button"; b.setAttribute("role", "radio");
  b.title = NOTE_NAMES[c][0].toUpperCase() + NOTE_NAMES[c].slice(1); b.setAttribute("aria-label", b.title);
  b.style.setProperty("--ink", col); b.append(el("i"));
  b.onclick = () => { paper = c; if (editing) { editing.c = c; drawEditor(); } else noting = true; keepPen(); renderTray(); };
  papersEl.append(b);
  return b;
});
notesGroup.append(noteBtn, papersEl);
const undoBtn = el("button", "ink-tool"); undoBtn.type = "button"; undoBtn.title = "Undo (⌘Z)"; undoBtn.setAttribute("aria-label", "Undo");
undoBtn.innerHTML = svg(`<path d="M7.5 4.5L4 8l3.5 3.5"/><path d="M4.5 8h7.2a4.2 4.2 0 0 1 0 8.4H9"/>`);
const wipeBtn = el("button", "ink-textbtn", "Wipe"); wipeBtn.type = "button"; wipeBtn.title = "Wipe it clean (you can undo it for a few seconds)";
const ends = el("div", "ink-ends");
ends.append(undoBtn, wipeBtn);
tray.append(pens, widthsEl, notesGroup, el("span", "ink-gap"), ends);
// (upright on a narrow screen, FUN-325: Undo and Wipe go up into the head, so the tools fit one row)
const narrowInk = matchMedia("(max-width: 620px) and (orientation: portrait)");
const placeEnds = () => { if (narrowInk.matches) head.insertBefore(ends, x); else tray.append(ends); };
narrowInk.addEventListener("change", placeEnds); placeEnds();
card.append(head, boardEl, tray);
document.body.append(scrim, card);

// ---------- the pen: a marker (0..3) or the eraser, and a width; kept in this browser ----------
let tool = 0, wide = 0, paper = 0, noting = false;
/** the note being written (FUN-167): a new one (id null) or one already up, where, its paper, and what it was */
let editing: { id: string | null; x: number; y: number; c: number; was?: { text: string; c: number } } | null = null;
try {
  const v = JSON.parse(localStorage.getItem(PEN_KEY) || "null");
  if (v && Number.isInteger(v.p) && v.p >= 0 && v.p < NOTE_COLOURS.length) paper = v.p;
  if (v && Number.isInteger(v.c) && v.c >= 0 && v.c <= INK_ERASER) tool = v.c;
  if (v && (v.w === 0 || v.w === 1)) wide = v.w;
} catch {}
let lastMarker = tool === INK_ERASER ? 0 : tool;
const keepPen = () => { try { localStorage.setItem(PEN_KEY, JSON.stringify({ c: tool, w: wide, p: paper })); } catch {} };
const penW = () => (tool === INK_ERASER ? INK_ERASER_W : INK_WIDTHS[wide]);
function renderTray() {
  if (tool !== INK_ERASER) lastMarker = tool;
  tools.forEach((b, c) => b.setAttribute("aria-checked", String(!noting && c === tool)));
  noteBtn.setAttribute("aria-checked", String(noting));
  papers.forEach((b, c) => b.setAttribute("aria-checked", String(c === (editing?.c ?? paper))));
  card.classList.toggle("noting", noting || !!editing);
  widths.forEach((b, w) => { b.setAttribute("aria-checked", String(!noting && tool !== INK_ERASER && w === wide)); b.style.setProperty("--ink", INK_COLOURS[lastMarker]); });
  wTog.dataset.w = String(wide); wTog.style.setProperty("--ink", INK_COLOURS[lastMarker]);
  wTog.title = wide ? "Thick: a tap for thin" : "Thin: a tap for thick"; wTog.setAttribute("aria-label", wTog.title);
  wTog.setAttribute("aria-pressed", String(!noting && tool !== INK_ERASER));
  prune();
  undoBtn.disabled = !undos.length || !!pen;
  wipeBtn.disabled = inkStore.empty();
  card.classList.toggle("erasing", tool === INK_ERASER);
}

// ---------- drawn: up close whenever something changes, at most once a frame ----------
const layer = new InkLayer(canvas);
let raf = 0, open = false;
function kick() { if (open && !raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0;
  layer.draw(inkStore, pen?.line ?? null, moving);
  renderNotes();
}
inkStore.onChange(() => { kick(); if (open) renderTray(); });
/** the board's width up close, in CSS pixels (ink.css --bw says the same) */
const boardPx = () => (innerWidth <= 620 ? innerWidth - 48 : Math.min(innerWidth - 76, (innerHeight - 150) * 1.5, 1200));
function fit() {
  const r = boardEl.getBoundingClientRect();
  if (!r.width) return;
  // (brought nearer: as sharp as the zoom needs, up to ~8 million pixels)
  const dpr = Math.min(3, devicePixelRatio || 1), k = Math.min(dpr * zoom.s, Math.sqrt(8e6 / (r.width * r.width * INK_H / INK_W)));
  const w = Math.round(r.width * k), h = Math.round((r.width * k * INK_H) / INK_W);
  if (canvas.width !== w || canvas.height !== h) layer.size(w, h, w / INK_W);
  kick();
}
addEventListener("resize", () => { if (open) fit(); });

// ---------- drawing ----------
let pen: { pid: number; line: Drawn & { id: string }; sx: number; sy: number; lx: number; ly: number } | null = null;
function toBoard(e: { clientX: number; clientY: number }): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * INK_W, ((e.clientY - r.top) / r.height) * INK_H];
}
function begin(x: number, y: number, pid: number) {
  penAt = performance.now();
  pen = { pid, line: { id: newInkId(), c: tool, w: penW(), abs: [x, y] }, sx: x, sy: y, lx: x, ly: y };
  kick();
}
function finish() {
  if (!pen) return;
  const l = pen.line; pen = null;
  const mark = { id: l.id, k: "ink" as const, c: l.c, w: l.w, p: encodePoints(simplify(l.abs)), by: state.room?.me?.name?.trim() || "you" };
  if (inkStore.add(mark)) { undos.push({ t: "add", id: mark.id }); send("add", { mark }, () => inkStore.remove(mark.id)); }
  renderTray(); kick();
}
function feed(rx: number, ry: number, last = false) {
  if (!pen) return;
  if (last) { pen.sx = rx; pen.sy = ry; } else { pen.sx += (rx - pen.sx) * SMOOTH; pen.sy += (ry - pen.sy) * SMOOTH; }
  const x = inkX(pen.sx), y = inkY(pen.sy);
  if (Math.hypot(x - pen.lx, y - pen.ly) < (last ? 1 : INK_STEP)) return;
  // (a line is INK_STROKE points at most: another goes on from where it stops)
  if (pen.line.abs.length / 2 >= INK_STROKE) {
    const pid = pen.pid, from = [pen.lx, pen.ly], s = [pen.sx, pen.sy];
    finish(); begin(from[0], from[1], pid);
    pen!.sx = s[0]; pen!.sy = s[1];
  }
  pen!.line.abs.push(x, y); pen!.lx = x; pen!.ly = y;
  kick();
}
canvas.addEventListener("pointerdown", (e) => {
  if (!open || pen || e.button > 0) return;
  e.preventDefault();
  pick("");
  if (editing) { void commitEdit(); return; }             // (a tap away from the note you're writing: pin it)
  if (noting) { const [x, y] = toBoard(e); startEdit(null, x, y); return; }
  if (inkStore.marks.length >= INK_MARKS) return say("The whiteboard is full: wipe it first");
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  const [x, y] = toBoard(e);
  begin(inkX(x), inkY(y), e.pointerId);
  renderTray();
});
canvas.addEventListener("pointermove", (e) => {
  if (!pen || e.pointerId !== pen.pid) return;
  const all = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
  for (const c of all.length ? all : [e]) { const [x, y] = toBoard(c); feed(x, y); }
});
const lift = (e: PointerEvent) => {
  if (!pen || e.pointerId !== pen.pid) return;
  if (e.type === "pointerup") { const [x, y] = toBoard(e); feed(x, y, true); }
  finish();
};
canvas.addEventListener("pointerup", lift);
canvas.addEventListener("pointercancel", lift);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- two fingers bring it nearer (FUN-325) ----------
// On a touch screen a second finger down turns what the first began into a pinch: a line just begun is let go (one
// begun longer ago is kept), and while the two are down they zoom (1 to 4 times) and move the board about; nothing
// draws again until every finger is up. Zoomed out to 1, it sits as before. Closing the board puts it back to 1.
const zoom = { s: 1, x: 0, y: 0 };
const touches = new Map<number, { x: number; y: number }>();
let pinch: { d0: number; s0: number; mx: number; my: number; x0: number; y0: number } | null = null, pinched = false, penAt = 0;
function setZoom(s: number, x: number, y: number) {
  const r = boardEl.getBoundingClientRect();
  zoom.s = Math.min(4, Math.max(1, s));
  zoom.x = Math.min(0, Math.max(r.width * (1 - zoom.s), x)); zoom.y = Math.min(0, Math.max(r.height * (1 - zoom.s), y));
  if (zoom.s === 1) zoom.x = zoom.y = 0;
  viewEl.style.transform = zoom.s === 1 ? "" : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`;
  boardEl.classList.toggle("zoomed", zoom.s > 1);
}
const spread = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
boardEl.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinched && touches.size === 1) { pinched = false; }
  if (touches.size === 2 && !editing) {
    e.stopPropagation(); e.preventDefault();
    if (pen) { if (performance.now() - penAt < 300) { pen = null; kick(); } else finish(); }
    if (moving) { moving = null; kick(); }
    const r = boardEl.getBoundingClientRect(), p = spread();
    pinch = { d0: Math.max(20, p.d), s0: zoom.s, mx: p.mx - r.left, my: p.my - r.top, x0: zoom.x, y0: zoom.y }; pinched = true;
  } else if (touches.size > 2 || pinched) { e.stopPropagation(); e.preventDefault(); }
}, true);
boardEl.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "touch" || !touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinched) return;
  e.stopPropagation();
  if (!pinch || touches.size !== 2) return;
  const r = boardEl.getBoundingClientRect(), p = spread(), s = Math.min(4, Math.max(1, pinch.s0 * p.d / pinch.d0));
  // (the point of the board under the fingers' middle stays under it)
  const bx = (pinch.mx - pinch.x0) / pinch.s0, by = (pinch.my - pinch.y0) / pinch.s0;
  setZoom(s, p.mx - r.left - bx * s, p.my - r.top - by * s);
}, true);
const touchUp = (e: PointerEvent) => {
  if (e.pointerType !== "touch" || !touches.delete(e.pointerId)) return;
  if (pinch && touches.size < 2) { pinch = null; fit(); }
  if (!touches.size) pinched = false;
};
boardEl.addEventListener("pointerup", touchUp, true);
boardEl.addEventListener("pointercancel", touchUp, true);

// ---------- notes: drag to move, × to take off (both undoable) ----------
const handles = new Map<string, HTMLElement>();
let lastTap = { id: "", at: 0 };
// (on a touch screen a note shows its × once it's tapped, not all the time: FUN-325)
// (the tap that shows it isn't a tap on it: the click that follows lands where × now is, so it waits a moment)
let pickedAt = 0;
const pick = (id: string) => { pickedAt = performance.now(); for (const [k, h] of handles) h.classList.toggle("picked", k === id); };
let moving: { id: string; x: number; y: number } | null = null;
function renderNotes() {
  const seen = new Set<string>();
  for (const n of inkStore.notes) {
    seen.add(n.id);
    let h = handles.get(n.id);
    if (!h) { h = noteHandle(n.id); handles.set(n.id, h); notesEl.append(h); }
    const at = moving?.id === n.id ? moving : n;
    h.style.left = `${(at.x / INK_W) * 100}%`; h.style.top = `${(at.y / INK_H) * 100}%`;
    h.style.transform = `translate(-50%, -50%) rotate(${noteTilt(n.id)}rad)`;
    h.title = n.text;
  }
  for (const [id, h] of handles) if (!seen.has(id)) { h.remove(); handles.delete(id); }
  // (the one on top last, so it's the one a tap finds; put in order only when it isn't, as moving one loses its pointer)
  const want = inkStore.notes.map((n) => handles.get(n.id)!);
  if (want.some((h, i) => notesEl.children[i] !== h)) for (const h of want) notesEl.append(h);
}
function noteHandle(id: string) {
  const h = el("div", "ink-note");
  h.style.width = `${(NOTE_SIZE / INK_W) * 100}%`; h.style.height = `${(NOTE_SIZE / INK_H) * 100}%`;
  const rm = el("button", "ink-note-x"); rm.type = "button"; rm.title = "Take it off"; rm.setAttribute("aria-label", "Take this note off");
  rm.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  rm.onpointerdown = (e) => e.stopPropagation();
  rm.onclick = () => {
    if (performance.now() - pickedAt < 400) return;
    const n = inkStore.note(id);
    if (!n) return;
    const kept = { ...n };
    inkStore.remove(id); undos.push({ t: "remove", mark: kept });
    send("remove", { id }, () => inkStore.add(kept));
    renderTray();
  };
  h.append(rm);
  let grab: { pid: number; dx: number; dy: number; from: { x: number; y: number }; moved: boolean } | null = null;
  h.addEventListener("pointerdown", (e) => {
    const n = inkStore.note(id);
    if (!n || pen || e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    if (editing) { if (editing.id !== id) void commitEdit(); return; }
    const [bx, by] = toBoard(e);
    grab = { pid: e.pointerId, dx: n.x - bx, dy: n.y - by, from: { x: n.x, y: n.y }, moved: false };
    try { h.setPointerCapture(e.pointerId); } catch {}
    h.classList.add("held");
  });
  h.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.pid) return;
    const [bx, by] = toBoard(e);
    const nx = noteX(bx + grab.dx), ny = noteY(by + grab.dy);
    if (!grab.moved && Math.hypot(nx - grab.from.x, ny - grab.from.y) < 6) return;
    grab.moved = true;
    moving = { id, x: nx, y: ny };
    kick();
  });
  const drop = (e: PointerEvent) => {
    if (!grab || e.pointerId !== grab.pid) return;
    h.classList.remove("held");
    const g = grab; grab = null;
    if (!g.moved || !moving) {
      moving = null; kick();
      // a tap: with the Note tool in hand, or a second tap soon after the first, write on it
      const now = performance.now();
      if (noting || (lastTap.id === id && now - lastTap.at < 400)) { lastTap = { id: "", at: 0 }; editNote(id); }
      else { lastTap = { id, at: now }; pick(id); }
      return;
    }
    const to = moving; moving = null;
    inkStore.move(id, to.x, to.y);
    undos.push({ t: "move", id, x: g.from.x, y: g.from.y });
    send("move", { id, x: to.x, y: to.y }, () => inkStore.move(id, g.from.x, g.from.y));
    renderTray();
  };
  h.addEventListener("pointerup", drop);
  h.addEventListener("pointercancel", drop);
  return h;
}

// ---------- Undo: what you did here, last first; Wipe ----------
type Undo = { t: "add"; id: string } | { t: "move"; id: string; x: number; y: number } | { t: "remove"; mark: Mark }
  | { t: "edit"; id: string; text: string; c: number }
  | { t: "drawn"; g: string; ids: string[] };             // one of Claude's drawings, as it came in (FUN-168)
const undos: Undo[] = [];
// Claude's drawings go on your Undo too, so you can take one back as you would your own line
inkStore.onDrawn((g, ids) => { undos.push({ t: "drawn", g, ids }); if (open) renderTray(); });
/** (what can't be undone any more, because it's gone: off the top) */
function prune() {
  for (;;) {
    const u = undos[undos.length - 1];
    if (!u) return;
    const ok = u.t === "add" ? inkStore.marks.some((m) => m.id === u.id) : u.t === "move" || u.t === "edit" ? !!inkStore.note(u.id) : u.t === "drawn" ? u.ids.some((i) => inkStore.has(i)) : !inkStore.marks.some((m) => m.id === u.mark.id);
    if (ok) return;
    undos.pop();
  }
}
function undo() {
  prune();
  const u = undos.pop();
  if (!u || pen) return;
  if (u.t === "add") { inkStore.remove(u.id); send("remove", { id: u.id }); }
  else if (u.t === "drawn") { for (const i of u.ids) inkStore.remove(i); send("remove", { g: u.g }); }
  else if (u.t === "edit") { if (inkStore.note(u.id)) { inkStore.edit(u.id, u.text, u.c); send("edit", { id: u.id, text: u.text, c: u.c }); } }
  else if (u.t === "move") { const n = inkStore.note(u.id); if (n) { inkStore.move(u.id, u.x, u.y); send("move", { id: u.id, x: u.x, y: u.y }); } }
  else { inkStore.add(u.mark); send("add", { mark: u.mark }); }
  renderTray();
}
undoBtn.onclick = undo;
wipeBtn.onclick = async () => {
  if (inkStore.empty() || pen) return;
  try { await post("wipe", {}); undos.length = 0; showWiped(true); } catch (e) { say(String((e as Error).message)); }
};
unwipe.onclick = async () => {
  showWiped(false);
  try { await post("wipe", { undo: true }); } catch (e) { say(String((e as Error).message)); }
};
let wipedTimer: ReturnType<typeof setTimeout> | undefined;
function showWiped(on: boolean) {
  clearTimeout(wipedTimer);
  wipedEl.hidden = !on;
  if (on) wipedTimer = setTimeout(() => (wipedEl.hidden = true), INK_UNDO_SHOW_MS);
}
/** a change sent to the server; if it isn't taken, put it back as it was and say why */
function send(path: string, body: object, back?: () => void) {
  post(path, body).catch((e) => { back?.(); say(String((e as Error).message)); renderTray(); });
}
let sayTimer: ReturnType<typeof setTimeout> | undefined;
function say(text: string) {
  if (!open) return toast(text);
  clearTimeout(sayTimer);
  sayEl.textContent = text; sayEl.hidden = false;
  sayTimer = setTimeout(() => (sayEl.hidden = true), 3500);
}

// ---------- open, put back ----------
export const inkOpen = () => open || landing !== null;
let landing: ReturnType<typeof setInterval> | null = null;
/** brought to you from its stand, then opened here once it has come (at once if it is already in front of you) */
export function openInk() {
  if (open || landing) return;
  flyBoard(true, boardPx() / innerWidth);
  const by = performance.now() + 1500;
  landing = setInterval(() => {
    if (boardAt() !== "you" && performance.now() < by) return;
    clearInterval(landing!); landing = null;
    show();
  }, 30);
}
function show() {
  open = true;
  card.hidden = scrim.hidden = false;
  renderTray();
  fit();
  requestAnimationFrame(fit);
  kick();
}
export function closeInk() {
  if (landing) { clearInterval(landing); landing = null; }
  if (pen) finish();
  if (moving) { moving = null; }
  if (editing) void commitEdit();
  open = false;
  touches.clear(); pinch = null; pinched = false; setZoom(1, 0, 0);
  card.hidden = scrim.hidden = true;
  sayEl.hidden = true;
  if (card.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  flyBoard(false);
}
x.onclick = closeInk;
scrim.onclick = closeInk;
// while it's open: ⌘Z / Ctrl+Z undoes; 1–4 the markers, E the eraser (main.ts leaves the keys to it, and Esc puts it back)
addEventListener("keydown", (e) => {
  if (!open || editing) return;                        // (writing a note: its own keys, below)
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === "z" || e.code === "KeyZ")) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const n = /^Digit([1-4])$/.exec(e.code);
  if (n) { tool = Number(n[1]) - 1; keepPen(); renderTray(); return; }
  if (e.code === "KeyE") { tool = INK_ERASER; noting = false; keepPen(); renderTray(); }
  if (e.code === "KeyN") { noting = !noting; renderTray(); }
});

// ---------- writing a note (FUN-167): a new one where you tapped, or one already up ----------
const editWrap = el("div", "ink-edit"); editWrap.hidden = true;
const editText = el("textarea", "ink-edit-text") as HTMLTextAreaElement;
editText.setAttribute("aria-label", "What the note says"); editText.maxLength = 240; editText.spellcheck = false;
editText.style.fontFamily = NOTE_FONT;
const editHint = el("div", "ink-edit-hint", "Enter pins it · Shift+Enter a new line · Esc");
editWrap.append(editText, editHint);
editWrap.addEventListener("pointerdown", (e) => e.stopPropagation());
viewEl.append(editWrap);
function startEdit(id: string | null, x: number, y: number, text = "", c = paper) {
  editing = { id, x: noteX(x), y: noteY(y), c, ...(id ? { was: { text, c } } : {}) };
  editText.value = text;
  editWrap.hidden = false;                             // (shown first: its size comes from the board's)
  drawEditor();
  if (id) handles.get(id)?.classList.add("editing");
  renderTray();
  requestAnimationFrame(() => { editText.focus(); editText.setSelectionRange(editText.value.length, editText.value.length); });
}
function editNote(id: string) {
  const n = inkStore.note(id);
  if (n) startEdit(id, n.x, n.y, n.text, n.c);
}
function drawEditor() {
  if (!editing) return;
  editWrap.style.left = `${(editing.x / INK_W) * 100}%`; editWrap.style.top = `${(editing.y / INK_H) * 100}%`;
  editWrap.style.width = `${(NOTE_SIZE / INK_W) * 100}%`;
  editText.style.background = NOTE_COLOURS[editing.c];
  editText.style.fontSize = `${Math.max(13, ((editWrap.offsetWidth || 120) * 0.11))}px`;
}
function endEdit() {
  if (editing?.id) handles.get(editing.id)?.classList.remove("editing");
  editing = null;
  editWrap.hidden = true;
  if (card.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  renderTray();
}
/** pin what's written (a new note, signed with your name), or keep the change to one already up; nothing written: nothing */
async function commitEdit() {
  const e = editing;
  if (!e) return;
  const text = cleanText(editText.value);
  noting = false;                                      // (one note at a time: back to the marker)
  endEdit();
  if (!text) return;
  if (!e.id) {
    const by = state.room?.me?.name?.trim() || "you";
    const mark = { id: newInkId(), k: "note" as const, x: e.x, y: e.y, text, c: e.c, by };
    if (inkStore.add(mark)) { undos.push({ t: "add", id: mark.id }); send("add", { mark }, () => inkStore.remove(mark.id)); }
  } else if (e.was && (text !== e.was.text || e.c !== e.was.c)) {
    const was = e.was, id = e.id;
    inkStore.edit(id, text, e.c);
    undos.push({ t: "edit", id, text: was.text, c: was.c });
    send("edit", { id, text, c: e.c }, () => inkStore.edit(id, was.text, was.c));
  }
  renderTray(); kick();
}
editText.addEventListener("keydown", (e) => {
  e.stopPropagation();
  if (e.key === "Escape") { e.preventDefault(); endEdit(); return; }
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); void commitEdit(); }
});
addEventListener("resize", () => { if (editing) drawEditor(); });
/** (for checks) how it stands */
export const inkState = () => ({ open, noting, editing: editing?.id ?? (editing ? "new" : null), at: boardAt(), marks: inkStore.marks.length, notes: inkStore.notes.map((n: NoteMark) => n.id), undos: undos.length, tool, width: penW() });
