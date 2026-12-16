// Claude draws on the whiteboard (FUN-168, 12-13: "can you also draw on the board?"). `wohn draw` names a
// shape: an arrow or a line (from a note to a note, or between points), a box or a circle (round notes, or where you
// say), an underline under a note, words in a marker's hand, or a freehand path. This makes it the strokes a hand would
// make: a little bowed, a little uneven, the ends overshooting, a box's corner not quite closed. In Claude's own marker
// (clay) unless another is asked for. Each shape is a drawing of its own (a group, `g`), with what it is in words (`d`),
// so `wohn ink` can say what Claude drew and a page's Undo, or `wohn undraw`, takes the whole of it back.
// The wobble comes from the group's id, so the same drawing always comes out the same.

import {
  INK_CLAUDE, INK_COLOURS, INK_NAMES, INK_STROKE, INK_WIDTHS, INK_W, INK_H, NOTE_SIZE, TEXT_MAX, TEXT_MIN,
  encodePoints, inkX, inkY, newInkId, simplify, textW, type InkMark, type Mark, type NoteMark, type TextMark,
} from "../web/src/ink-model.ts";

export type Pt = [number, number];
/** a point, or a note (by its id): where a line starts or ends, what a box goes round */
export type Spot = Pt | string;
export interface Shape {
  shape: "arrow" | "line" | "box" | "circle" | "underline" | "text" | "path";
  from?: Spot; to?: Spot;                 // arrow, line
  around?: string[];                      // box, circle: round these notes
  at?: Pt; corner?: Pt; r?: number;       // box: at and corner (opposite corners); circle: at (its middle) and r
  note?: string;                          // underline
  text?: string; size?: number;           // text, at `at` (its top left)
  points?: Pt[];                          // path
  colour?: string; thick?: boolean;
}
export type Made = { marks: (InkMark | TextMark)[]; ms: number[]; d: string; g: string };

// ---------- a little randomness, the same for the same drawing ----------
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
type R = () => number;
const jit = (R: R, a: number) => (R() - 0.5) * 2 * a;

/** a hand's straight line from a to b: bowed a little, uneven, its end running on a touch */
function handLine(a: Pt, b: Pt, R: R): number[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const run = R() * Math.min(10, len * 0.04);
  const bow = jit(R, Math.min(26, len * 0.025));
  const n = Math.max(2, Math.ceil(len / 28));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), along = t * (len + run), off = bow * Math.sin(Math.PI * t) + (i && i < n - 1 ? jit(R, 1.6) : 0);
    out.push(a[0] + ux * along + nx * off, a[1] + uy * along + ny * off);
  }
  return out;
}
/** joined segments, one stroke (each corner kept once) */
function polyline(pts: Pt[], R: R): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = handLine(pts[i], pts[i + 1], R);
    out.push(...(i ? seg.slice(2) : seg));
  }
  return out;
}
/** a hand's ellipse: started anywhere, going round a little more than once, a touch wider as it goes */
function handEllipse(cx: number, cy: number, rx: number, ry: number, R: R): number[] {
  const a0 = R() * Math.PI * 2, turn = Math.PI * 2 + 0.3 + R() * 0.25, ph = R() * 6;
  const n = Math.max(16, Math.ceil(((rx + ry) * Math.PI) / 26));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + turn * t, k = 1 + 0.025 * Math.sin(a * 2 + ph) + 0.05 * t;
    out.push(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
  }
  return out;
}

/** an arc from beside a to beside b, out on the side with more board (for notes next to each other) */
function curveRound(a: Pt, b: Pt, aNote: boolean, bNote: boolean, R: R): number[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const room = (sx: number, sy: number) => Math.min(sx > 0 ? INK_W - mid[0] : sx < 0 ? mid[0] : 1e9, sy > 0 ? INK_H - mid[1] : sy < 0 ? mid[1] : 1e9);
  if (room(-nx, -ny) > room(nx, ny)) { nx = -nx; ny = -ny; }
  const out = H + 40, pa: Pt = aNote ? [a[0] + nx * out, a[1] + ny * out] : a, pb: Pt = bNote ? [b[0] + nx * (out + 6), b[1] + ny * (out + 6)] : b;
  const c: Pt = [mid[0] + nx * (out + Math.min(220, len * 0.35)), mid[1] + ny * (out + Math.min(220, len * 0.35))];
  const n = Math.max(8, Math.ceil(len / 30)), pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    pts.push(s * s * pa[0] + 2 * s * t * c[0] + t * t * pb[0] + (i && i < n ? jit(R, 1.5) : 0), s * s * pa[1] + 2 * s * t * c[1] + t * t * pb[1] + (i && i < n ? jit(R, 1.5) : 0));
  }
  return pts;
}

// ---------- where things are ----------
const H = NOTE_SIZE / 2;
/** a note's middle, or a point */
function where(s: Spot, notes: Map<string, NoteMark>): Pt | null {
  if (typeof s === "string") { const n = notes.get(s); return n ? [n.x, n.y] : null; }
  return Array.isArray(s) && s.length === 2 && s.every(Number.isFinite) ? [s[0], s[1]] : null;
}
/** where a line from a note's middle toward `to` leaves the note (and a little gap) */
function edgeOf(c: Pt, to: Pt): Pt {
  const dx = to[0] - c[0], dy = to[1] - c[1], m = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  const k = (H + 28) / m;
  return [c[0] + dx * k, c[1] + dy * k];
}
function boxOf(ids: string[], notes: Map<string, NoteMark>): [number, number, number, number] | null {
  const ns = ids.map((id) => notes.get(id)).filter((n): n is NoteMark => !!n);
  if (!ns.length || ns.length !== ids.length) return null;
  return [Math.min(...ns.map((n) => n.x - H)), Math.min(...ns.map((n) => n.y - H)), Math.max(...ns.map((n) => n.x + H)), Math.max(...ns.map((n) => n.y + H))];
}
const short = (s: string) => (s.length > 28 ? s.slice(0, 27) + "…" : s);
const nameOf = (s: Spot, notes: Map<string, NoteMark>) => (typeof s === "string" ? `note ${s} ("${short(notes.get(s)?.text ?? "")}")` : `${Math.round(s[0])},${Math.round(s[1])}`);

/** a pen by its name: one of the four markers, or Claude's own (clay, the default) */
export function penOf(name: unknown): number | null {
  if (name === undefined || name === null || name === "") return INK_CLAUDE;
  const n = String(name).toLowerCase();
  if (n === "clay" || n === "claude" || n === "orange") return INK_CLAUDE;
  const i = (INK_NAMES as readonly string[]).indexOf(n);
  return i >= 0 && i < INK_COLOURS.length ? i : null;
}

/** a shape as given, made plain: points may come as [x, y] or "x,y", the words as text or words, a note's id where a
 *  point goes (so the JSON form reads like the command line) */
function plain(raw: any): Shape {
  const pt = (v: unknown): unknown => {
    if (typeof v === "string") { const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v); return m ? [Number(m[1]), Number(m[2])] : v; }
    if (v && typeof v === "object" && !Array.isArray(v) && Number.isFinite((v as any).x) && Number.isFinite((v as any).y)) return [(v as any).x, (v as any).y];
    return v;
  };
  const sh = { ...(raw ?? {}) };
  for (const k of ["from", "to", "at", "corner"]) if (k in sh) sh[k] = pt(sh[k]);
  if (Array.isArray(sh.points)) sh.points = sh.points.map(pt);
  if (sh.text === undefined && typeof sh.words === "string") sh.text = sh.words;
  if (typeof sh.around === "string") sh.around = [sh.around];
  if (sh.r === undefined && Number.isFinite(sh.radius)) sh.r = sh.radius;
  if (sh.colour === undefined && sh.color !== undefined) sh.colour = sh.color;
  return sh as Shape;
}

/** one shape, as the marks that draw it and how long each takes to write in; or what's wrong with it */
export function makeShape(raw: Shape, notes: Map<string, NoteMark>, by: string): Made | { error: string } {
  const sh = plain(raw);
  const g = newInkId(), R = rng(g);
  const c = penOf(sh.colour);
  if (c === null) return { error: `a colour of clay (Claude's, the default), ${INK_NAMES.join(", ")}` };
  const w = INK_WIDTHS[sh.thick ? 1 : 0];
  const strokes: number[][] = [];
  let d = "";
  const noteMissing = (ids: (Spot | undefined)[]) => ids.find((s) => typeof s === "string" && !notes.has(s)) as string | undefined;
  switch (sh.shape) {
    case "arrow": case "line": {
      if (!sh.from || !sh.to) return { error: `${sh.shape}: from and to (a note's id, or x,y)` };
      const miss = noteMissing([sh.from, sh.to]);
      if (miss) return { error: `no note ${miss} on the board` };
      let a = where(sh.from, notes), b = where(sh.to, notes);
      if (!a || !b) return { error: `${sh.shape}: from and to (a note's id, or x,y)` };
      const a0 = a, b0 = b;
      if (typeof sh.from === "string") a = edgeOf(a0, b0);
      if (typeof sh.to === "string") b = edgeOf(b0, a0);
      // notes too close for a line between them (their edges meet, or cross): round the outside of them instead
      const ux = b0[0] - a0[0], uy = b0[1] - a0[1];
      const short = (b[0] - a[0]) * ux + (b[1] - a[1]) * uy < 110 * Math.hypot(ux, uy);
      const shaft = short && (typeof sh.from === "string" || typeof sh.to === "string") ? curveRound(a0, b0, typeof sh.from === "string", typeof sh.to === "string", R) : handLine(a, b, R);
      strokes.push(shaft);
      if (sh.shape === "arrow") {
        const n = shaft.length, tip: Pt = [shaft[n - 2], shaft[n - 1]];
        const k = Math.max(0, n - 8), ang = Math.atan2(tip[1] - shaft[k + 1], tip[0] - shaft[k]);
        const L = (sh.thick ? 78 : 58) * (0.9 + R() * 0.2);
        for (const side of [-1, 1]) {
          const a2 = ang + Math.PI + side * (0.42 + jit(R, 0.06));
          strokes.push(handLine([tip[0] + jit(R, 3), tip[1] + jit(R, 3)], [tip[0] + Math.cos(a2) * L, tip[1] + Math.sin(a2) * L], R));
        }
      }
      d = `${sh.shape} from ${nameOf(sh.from, notes)} to ${nameOf(sh.to, notes)}`;
      break;
    }
    case "box": {
      let b: [number, number, number, number] | null = null;
      if (sh.around?.length) {
        const miss = noteMissing(sh.around);
        if (miss) return { error: `no note ${miss} on the board` };
        b = boxOf(sh.around, notes);
        if (b) b = [b[0] - 50, b[1] - 50, b[2] + 50, b[3] + 50];
        d = `box round ${sh.around.length === 1 ? nameOf(sh.around[0], notes) : `${sh.around.length} notes (${sh.around.join(", ")})`}`;
      } else if (sh.at && sh.corner) {
        b = [Math.min(sh.at[0], sh.corner[0]), Math.min(sh.at[1], sh.corner[1]), Math.max(sh.at[0], sh.corner[0]), Math.max(sh.at[1], sh.corner[1])];
        d = `box from ${b[0]},${b[1]} to ${b[2]},${b[3]}`;
      }
      if (!b) return { error: "box: round notes (their ids), or two corners (x,y x,y)" };
      const [x0, y0, x1, y1] = b, J = () => jit(R, 7);
      strokes.push(polyline([[x0 + J(), y0 + J()], [x1 + J(), y0 + J()], [x1 + J(), y1 + J()], [x0 + J(), y1 + J()], [x0 + J(), y0 + 18 + J()]], R));
      break;
    }
    case "circle": {
      let cx = 0, cy = 0, rx = 0, ry = 0;
      if (sh.around?.length) {
        const miss = noteMissing(sh.around);
        if (miss) return { error: `no note ${miss} on the board` };
        const b = boxOf(sh.around, notes)!;
        cx = (b[0] + b[2]) / 2; cy = (b[1] + b[3]) / 2; rx = ((b[2] - b[0]) / 2) * 1.32; ry = ((b[3] - b[1]) / 2) * 1.32;
        d = `circle round ${sh.around.length === 1 ? nameOf(sh.around[0], notes) : `${sh.around.length} notes (${sh.around.join(", ")})`}`;
      } else if (sh.at && Number.isFinite(sh.r) && sh.r! > 4) {
        [cx, cy] = sh.at; rx = ry = sh.r!;
        d = `circle at ${Math.round(cx)},${Math.round(cy)}, radius ${Math.round(sh.r!)}`;
      } else return { error: "circle: round notes (their ids), or a middle and a radius (x,y r)" };
      strokes.push(handEllipse(cx, cy, rx, ry, R));
      break;
    }
    case "underline": {
      const n = sh.note ? notes.get(sh.note) : undefined;
      if (!n) return { error: `underline: a note's id${sh.note ? ` (no note ${sh.note})` : ""}` };
      strokes.push(handLine([n.x - H + 20, n.y + H + 30], [n.x + H - 20, n.y + H + 36], R));
      d = `underline under ${nameOf(n.id, notes)}`;
      break;
    }
    case "path": {
      const pts = (sh.points ?? []).filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
      if (pts.length < 2) return { error: "path: two points or more (x,y x,y …)" };
      if (pts.length > INK_STROKE) return { error: `path: ${INK_STROKE} points at most` };
      // (between the points given, a hand's lines: corners stay corners; a dense path stays as it is)
      strokes.push(pts.length > 40 ? pts.flat() : polyline(pts as Pt[], R));
      d = `path of ${pts.length} points from ${Math.round(pts[0][0])},${Math.round(pts[0][1])}`;
      break;
    }
    case "text": {
      const words = typeof sh.text === "string" ? sh.text.replace(/\\n/g, "\n").trim() : "";
      if (!words || !Array.isArray(sh.at)) return { error: `text: where (at: [x, y] or "x,y", its top left) and the words (text)${!words ? ": no words given" : ": no at given"}` };
      const s = Math.round(Math.min(TEXT_MAX, Math.max(TEXT_MIN, Number(sh.size) || 90)));
      const t: TextMark = { id: newInkId(), k: "text", x: inkX(sh.at[0]), y: inkY(sh.at[1]), s, c, text: words.slice(0, 240), by, g, d: "" };
      t.d = d = `words "${short(words.replace(/\n/g, " "))}" at ${t.x},${t.y}`;
      const width = Math.max(...words.split("\n").map((l) => textW(l, s)));
      if (t.x + width > INK_W + 40) d += ` (runs off the right edge: it's about ${Math.round(width)} wide)`;
      return { marks: [t], ms: [Math.min(2600, Math.max(350, words.length * 70))], d, g };
    }
    default: return { error: `a shape: arrow, line, box, circle, underline, text, path` };
  }
  const marks: InkMark[] = [], ms: number[] = [];
  for (const s of strokes) {
    const abs: number[] = [];
    for (let i = 0; i + 1 < s.length; i += 2) abs.push(inkX(s[i]), inkY(s[i + 1]));
    const p = encodePoints(simplify(abs));
    if (p.length < 2) continue;
    let len = 0;
    for (let i = 2; i + 1 < abs.length; i += 2) len += Math.hypot(abs[i] - abs[i - 2], abs[i + 1] - abs[i - 1]);
    marks.push({ id: newInkId(), k: "ink", c, w, p, by, g, d });
    ms.push(Math.min(1400, Math.max(140, len * 0.45)));
  }
  return { marks, ms, d, g };
}

/** what's on the board that a drawing can point at */
export const notesOf = (marks: Mark[]) => new Map(marks.filter((m): m is NoteMark => m.k === "note").map((n) => [n.id, n]));
export const boardSize = { w: INK_W, h: INK_H };
