// The whiteboard's drawing (FUN-161, from Wayside's app/src/ink-draw.ts): what is on the board as this page knows it,
// and the one way a line and a note are drawn, the same up close and on the board in the room (the server draws the
// same for the picture Claude reads, as SVG: server/ink.ts).
//
// A line is drawn as a marker draws: even width, round ends, a curve through the midpoints, a touch see-through, with a
// fainter second pass a little off the first, so its edges aren't quite even (the person, on Wayside's: "hand-written board
// for sure, it's a fun, raw, whiteboard"). The eraser is a line of its own that takes ink away where it passes, on a
// layer of ink over the board's white, so it never rubs out the board. Notes sit over the ink, pinned paper.
import {
  INK_ERASER, MARKER_ALPHA, MARKER_EDGE, NOTE_COLOURS, NOTE_FONT, NOTE_INK, NOTE_LINE, NOTE_PAD, NOTE_SIZE,
  inkColour, noteLayout, readMark, textW, wobble, type NoteMark, type TextMark,
} from "./ink-model.ts";

/** a line to draw: its pen, its points on the board (x, y, …) */
export type Drawn = { c: number; w: number; abs: number[] };
/** a finished line, as this page keeps it */
export type Line = Drawn & { id: string; k: "ink"; p: number[]; by?: string; g?: string; d?: string };
export type Kept = Line | NoteMark | TextMark;
/** what's drawn on the ink layer, in order: lines and words (the eraser rubs out both) */
export type Inked = Line | TextMark;

/** One line, on a canvas already scaled to the board: a dot for one point, a curve through the midpoints for more. */
export function drawLine(ctx: CanvasRenderingContext2D, m: Drawn) {
  const n = m.abs.length >> 1;
  if (n < 1) return;
  const p = m.abs, rub = m.c === INK_ERASER;
  const ink = rub ? "#000" : inkColour(m.c);
  const off = wobble(p, m.w);
  const q = (k: number, edge: boolean) => (edge ? off(k) : p[k]);
  const trace = (edge = false) => {
    ctx.beginPath();
    if (n === 1) { ctx.arc(q(0, edge), q(1, edge), m.w / 2, 0, Math.PI * 2); return; }
    ctx.moveTo(q(0, edge), q(1, edge));
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(q(i * 2, edge), q(i * 2 + 1, edge), (q(i * 2, edge) + q(i * 2 + 2, edge)) / 2, (q(i * 2 + 1, edge) + q(i * 2 + 3, edge)) / 2);
    ctx.lineTo(q((n - 1) * 2, edge), q((n - 1) * 2 + 1, edge));
  };
  const paint = () => (n === 1 ? ctx.fill() : ctx.stroke());
  ctx.save();
  ctx.globalCompositeOperation = rub ? "destination-out" : "source-over";
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.lineWidth = m.w; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.globalAlpha = rub ? 1 : MARKER_ALPHA;
  trace(); paint();
  if (!rub) {
    ctx.globalAlpha = MARKER_EDGE;
    ctx.lineWidth = m.w * 0.78;
    ctx.translate(m.w * 0.1, m.w * 0.07);
    trace(true); paint();
  }
  ctx.restore();
}

/** Words in a marker's hand (FUN-168): the note's handwriting font, in the pen's colour, a touch see-through. `upTo`
 *  (0..1): how much of them is written yet, left to right, line by line, as they draw in. */
export function drawText(ctx: CanvasRenderingContext2D, t: TextMark, upTo = 1) {
  const lines = t.text.split("\n");
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = MARKER_ALPHA;
  ctx.fillStyle = inkColour(t.c);
  ctx.font = `${t.s}px ${NOTE_FONT}`;
  ctx.textBaseline = "top"; ctx.textAlign = "left";
  const total = lines.reduce((a, l) => a + Math.max(1, textW(l, t.s)), 0);
  let left = upTo * total;
  lines.forEach((l, i) => {
    if (left <= 0) return;
    const w = Math.max(1, textW(l, t.s)), y = t.y + i * t.s * 1.15;
    ctx.save();
    if (left < w) { ctx.beginPath(); ctx.rect(t.x - 10, y - t.s, left + 10, t.s * 3); ctx.clip(); }
    ctx.fillText(l, t.x, y);
    ctx.restore();
    left -= w;
  });
  ctx.restore();
}
/** one mark of the ink layer, a line or words; `upTo` how much of it, as it draws in */
export function drawInked(ctx: CanvasRenderingContext2D, m: Inked, upTo = 1) {
  if (m.k === "text") return drawText(ctx, m, upTo);
  if (upTo >= 1) return drawLine(ctx, m);
  const n = Math.max(1, Math.ceil((m.abs.length / 2) * upTo));
  drawLine(ctx, { c: m.c, w: m.w, abs: m.abs.slice(0, n * 2) });
}

/** a note's tilt, a degree or two, made from its id (the same everywhere) */
export function noteTilt(id: string) {
  let h = 0;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return ((((h >>> 0) % 1000) / 1000) - 0.5) * 0.05;
}
/** a note, on a canvas scaled to the board: paper with a soft shadow under it, its words, who pinned it if not you */
export function drawNote(ctx: CanvasRenderingContext2D, n: NoteMark, lifted = false) {
  const S = NOTE_SIZE, h = S / 2;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(noteTilt(n.id));
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  // the shadow: under the paper, a little more at its foot (its top is stuck down, its foot curls a touch)
  ctx.shadowColor = lifted ? "rgba(40,30,15,0.38)" : "rgba(40,30,15,0.26)";
  ctx.shadowBlur = lifted ? 40 : 16;
  ctx.shadowOffsetY = lifted ? 18 : 7;
  ctx.fillStyle = NOTE_COLOURS[n.c] ?? NOTE_COLOURS[0];
  ctx.fillRect(-h, -h, S, S);
  ctx.shadowColor = "transparent";
  // the sticky strip at its top, a shade deeper
  ctx.fillStyle = "rgba(120,90,20,0.07)";
  ctx.fillRect(-h, -h, S, 52);
  const { size, lines } = noteLayout(n.text);
  ctx.fillStyle = NOTE_INK;
  ctx.font = `${size}px ${NOTE_FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const room = S - NOTE_PAD * 2;
  lines.forEach((l, i) => ctx.fillText(l, -h + NOTE_PAD, -h + NOTE_PAD + size * 0.92 + i * size * NOTE_LINE, room));
  if (n.by && n.by !== "you") {
    ctx.font = `24px ${NOTE_FONT}`;
    ctx.fillStyle = "rgba(42,38,32,0.55)";
    ctx.textAlign = "right";
    ctx.fillText(`— ${n.by}`, h - NOTE_PAD + 6, h - 20, room);
  }
  ctx.restore();
}

/** What is on the whiteboard, as this page knows it, kept up by the server's messages and by your own pen. */
export class InkStore {
  marks: Kept[] = [];
  wipe: { until: number } | null = null;
  heard = false;
  /** goes up when lines are taken off (a layer draws its ink again); changed goes up on anything */
  ver = 0;
  changed = 0;
  private listeners: (() => void)[] = [];
  onChange(f: () => void) { this.listeners.push(f); }
  bump(all = false) { this.changed++; if (all) this.ver++; for (const f of this.listeners) f(); }

  private read(x: unknown): Kept | null {
    const r = readMark(x);
    if (!r) return null;
    if (r.k === "note" || r.k === "text") return r;
    return { id: r.id, k: "ink", c: r.c, w: r.w, p: r.p, abs: r.abs, ...(r.by ? { by: r.by } : {}), ...(r.g ? { g: r.g } : {}), ...(r.d ? { d: r.d } : {}) };
  }
  /** a message from the server (server/ink.ts): the whole board, or one change to it */
  message(m: any) {
    switch (m?.t) {
      case "all":
        this.drawIn.length = 0; this.drawing = null;
        this.marks = (Array.isArray(m.marks) ? m.marks : []).map((x: unknown) => this.read(x)).filter((x: Kept | null): x is Kept => !!x);
        this.wipe = m.wipe && typeof m.wipe.until === "number" ? m.wipe : null;
        this.heard = true;
        return this.bump(true);
      case "add": return void (typeof m.draw === "number" ? this.addDrawn(m.mark, m.draw) : this.add(m.mark));
      case "remove": return this.remove(m.id);
      case "move": return this.move(m.id, m.x, m.y);
      case "edit": return this.edit(m.id, m.text, m.c);
      case "wipe":
        this.marks = []; this.wipe = typeof m.until === "number" ? { until: m.until } : null;
        this.drawIn.length = 0; this.drawing = null;
        return this.bump(true);
    }
  }
  /** a mark, added at the end (once: the server says your own back to you) */
  add(raw: unknown): Kept | null {
    const k = this.read(raw);
    if (!k || this.marks.some((x) => x.id === k.id)) return null;
    this.marks.push(k);
    this.bump();
    return k;
  }
  remove(id: string) {
    // (one still drawing in: it doesn't come)
    const q = this.drawIn.findIndex((x) => x.k.id === id);
    if (q >= 0) { this.drawIn.splice(q, 1); this.bump(); return; }
    if (this.drawing?.k.id === id) { this.drawing = null; this.bump(); this.nextIn(); return; }
    const i = this.marks.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [m] = this.marks.splice(i, 1);
    this.bump(m.k !== "note");
  }

  // ---------- drawn by Claude (FUN-168): each line comes in as it's written, one after another ----------
  /** the mark being written now, and how far (0..1) */
  drawing: { k: Inked; t0: number; ms: number } | null = null;
  private drawIn: { k: Inked; ms: number }[] = [];
  private arrived: ((g: string, ids: string[]) => void)[] = [];
  /** told when someone else's drawing starts to come in: its group and its marks (Undo can take it back) */
  onDrawn(f: (g: string, ids: string[]) => void) { this.arrived.push(f); }
  private groupIn: { g: string; ids: string[] } | null = null;
  addDrawn(raw: unknown, ms: number) {
    const k = this.read(raw);
    if (!k || k.k === "note" || this.marks.some((x) => x.id === k.id)) { if (k?.k === "note") this.add(raw); return; }
    this.drawIn.push({ k, ms: Math.max(80, Math.min(3000, ms)) });
    // (the group's marks come one after another: gathered, then told once they've all been sent, a moment later)
    const g = k.g ?? k.id;
    if (this.groupIn?.g === g) this.groupIn.ids.push(k.id);
    else { this.groupIn = { g, ids: [k.id] }; const grp = this.groupIn; setTimeout(() => { for (const f of this.arrived) f(grp.g, grp.ids); if (this.groupIn === grp) this.groupIn = null; }, 250); }
    if (!this.drawing) this.nextIn();
  }
  private nextIn() {
    const n = this.drawIn.shift();
    if (!n) { this.drawing = null; return; }
    this.drawing = { k: n.k, t0: performance.now(), ms: n.ms };
    this.stepIn();
  }
  private stepIn = () => {
    const d = this.drawing;
    if (!d) return;
    if (performance.now() - d.t0 >= d.ms) {
      this.drawing = null;
      if (!this.marks.some((x) => x.id === d.k.id)) this.marks.push(d.k);
      this.bump();
      this.nextIn();
      return;
    }
    this.bump();
    setTimeout(this.stepIn, 33);
  };
  /** marks still to come or coming (for Undo: there, if any of them is) */
  has(id: string) { return this.marks.some((x) => x.id === id) || this.drawing?.k.id === id || this.drawIn.some((x) => x.k.id === id); }
  move(id: string, x: number, y: number) {
    const n = this.note(id);
    if (!n || !Number.isFinite(x) || !Number.isFinite(y)) return;
    n.x = x; n.y = y;
    this.marks.splice(this.marks.indexOf(n), 1); this.marks.push(n);   // (moved: on top of the others)
    this.bump();
  }
  /** a note's words or paper changed (FUN-167): yours up close, or anyone's */
  edit(id: string, text: unknown, c: unknown) {
    const n = this.note(id);
    if (!n) return;
    if (typeof text === "string" && text) n.text = text;
    if (Number.isInteger(c) && (c as number) >= 0 && (c as number) < NOTE_COLOURS.length) n.c = c as number;
    this.bump();
  }
  note(id: string) { const n = this.marks.find((x) => x.id === id); return n?.k === "note" ? n : null; }
  get lines() { return this.marks.filter((x): x is Line => x.k === "ink"); }
  get inked() { return this.marks.filter((x): x is Inked => x.k !== "note"); }
  get notes() { return this.marks.filter((x): x is NoteMark => x.k === "note"); }
  empty() { return !this.marks.length; }
}
export const inkStore = new InkStore();

/**
 * The board drawn on a canvas, for one place it shows: up close, or the board in the room. Its white (if asked), then
 * the ink on a layer of its own (so the eraser never rubs out the white), the finished lines kept drawn (baked), new ones
 * added as they finish; then a line being drawn, then the notes, over everything (one being moved, where it is now).
 */
export class InkLayer {
  private baked = document.createElement("canvas");
  private rub = document.createElement("canvas");
  private bakedVer = -1;
  private bakedN = 0;
  scale = 1;
  constructor(readonly view: HTMLCanvasElement, private white: string | null = null) {}
  size(w: number, h: number, scale: number) {
    this.view.width = this.baked.width = Math.max(1, Math.round(w));
    this.view.height = this.baked.height = Math.max(1, Math.round(h));
    this.scale = scale;
    this.bakedVer = -1;
  }
  private ctxOf(c: HTMLCanvasElement) {
    const x = c.getContext("2d")!;
    x.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    return x;
  }
  draw(s: InkStore, live: Drawn | null = null, moving: { id: string; x: number; y: number } | null = null) {
    const lines = s.inked;
    if (this.bakedVer !== s.ver || this.bakedN > lines.length) {
      this.ctxOf(this.baked).clearRect(-1e4, -1e4, 2e4, 2e4);
      this.bakedN = 0; this.bakedVer = s.ver;
    }
    if (this.bakedN < lines.length) {
      const bx = this.ctxOf(this.baked);
      for (let i = this.bakedN; i < lines.length; i++) drawInked(bx, lines[i]);
      this.bakedN = lines.length;
    }
    const vx = this.view.getContext("2d")!;
    vx.setTransform(1, 0, 0, 1, 0, 0);
    vx.globalCompositeOperation = "source-over"; vx.globalAlpha = 1;
    vx.clearRect(0, 0, this.view.width, this.view.height);
    if (this.white) { vx.fillStyle = this.white; vx.fillRect(0, 0, this.view.width, this.view.height); }
    if (live && live.c === INK_ERASER) {
      // (the eraser being drawn: rubbed out of a copy of the ink, so the white stays)
      const t = this.rub;
      if (t.width !== this.view.width || t.height !== this.view.height) { t.width = this.view.width; t.height = this.view.height; }
      const tx = t.getContext("2d")!;
      tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = "source-over"; tx.clearRect(0, 0, t.width, t.height);
      tx.drawImage(this.baked, 0, 0);
      tx.setTransform(this.scale, 0, 0, this.scale, 0, 0); drawLine(tx, live);
      vx.drawImage(t, 0, 0);
    } else {
      vx.drawImage(this.baked, 0, 0);
      vx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      if (live) drawLine(vx, live);
    }
    // what Claude is writing now, as far as it has got
    if (s.drawing) { vx.setTransform(this.scale, 0, 0, this.scale, 0, 0); drawInked(vx, s.drawing.k, Math.min(1, (performance.now() - s.drawing.t0) / s.drawing.ms)); }
    vx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    let lifted: NoteMark | null = null;
    for (const n of s.notes) {
      if (moving && n.id === moving.id) { lifted = { ...n, x: moving.x, y: moving.y }; continue; }
      drawNote(vx, n);
    }
    if (lifted) drawNote(vx, lifted, true);
  }
}
