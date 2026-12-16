// The whiteboard (FUN-161; the person, 12-13, in the room: "and like the whiteboard in wayside, I want the larger standing
// whiteboard in the room that I can brainstorm things"). Called "ink" in the code (the board is the kanban on the
// wall), "the whiteboard" in words. Ported from Wayside's app/shared/ink.ts, without what only many people need (names
// by pens, rate limits, batches of a line in progress): a page sends a line once it is finished, and the server keeps it.
//
// What the page and the server both need, so both make the same of it: the board's size, the markers, how a line's
// points are kept, the one simplification of a finished line, and how a note's words are laid out.
//
// A mark has a kind, as Wayside's: 'ink' (a line) and, here, 'note' (a sticky note of words, pinned by Claude or by
// you). Others can come later (shapes, arrows, a picture): a page draws the kinds it knows and skips the rest.

/** the board, in its own units, the same on every screen: landscape, 3:2 */
export const INK_W = 3000;
export const INK_H = 2000;
/** how far past the board's edge a point may go (a line drawn off its edge, clamped there) */
export const INK_MARGIN = 40;

/** the four markers, in the order the tray shows them: black, red, blue, green (calm tones that read on white) */
export const INK_COLOURS = ["#23262b", "#c2413a", "#2c5fae", "#2f8656"] as const;
export const INK_NAMES = ["black", "red", "blue", "green"] as const;
/** the eraser, a line of its own that takes ink away where it passes */
export const INK_ERASER = 4;
/** Claude's own marker (FUN-168): a warm clay, so what Claude draws reads apart from your four */
export const INK_CLAUDE = 5;
export const CLAUDE_INK = "#c4623f";
/** a pen's colour and name: one of the four markers, or Claude's */
export const inkColour = (c: number) => (c === INK_CLAUDE ? CLAUDE_INK : INK_COLOURS[c] ?? INK_COLOURS[0]);
export const inkName = (c: number) => (c === INK_CLAUDE ? "clay" : c === INK_ERASER ? "eraser" : INK_NAMES[c] ?? "black");
/** a marker's two widths, and the eraser's */
export const INK_WIDTHS = [14, 30] as const;
export const INK_ERASER_W = 72;

/** points in one line, at most: a page starts a new one there, joined on where the last ended */
export const INK_STROKE = 1000;
/** a board holds this many marks at most, and this much of their points: then it says it is full */
export const INK_MARKS = 3000;
export const INK_POINTS = 400_000;
/** a wipe can be undone for this long; the page offers it a little less long */
export const INK_UNDO_MS = 15_000;
export const INK_UNDO_SHOW_MS = 10_000;
/** a page drops a point this close to the last one it kept (board units) */
export const INK_STEP = 3;
/** how far a finished line's points may move when it is simplified (board units) */
export const INK_EPSILON = 1;

// ---------- notes ----------
/** a sticky note: a square of paper, its middle at x, y */
export const NOTE_SIZE = 400;
export const NOTE_PAD = 34;
/** the papers: yellow, pink, blue, green */
export const NOTE_COLOURS = ["#f6df7c", "#f5bcc4", "#bcd8ee", "#c9e3b4"] as const;
export const NOTE_NAMES = ["yellow", "pink", "blue", "green"] as const;
export const NOTE_TEXT = 240;
export const NOTE_FONT = `"Marker Felt", "Noteworthy", "Chalkboard SE", "Comic Sans MS", cursive`;
export const NOTE_INK = "#2a2620";
/** notes on a board, at most */
export const NOTE_MAX = 200;

/** A line. c: one of INK_COLOURS, INK_ERASER or INK_CLAUDE; w: its width; p: its points, as kept (encodePoints); by: who
 *  drew it; g: the drawing it belongs to (Claude's `wohn draw`: an arrow is three lines); d: what that drawing is, in words */
export type InkMark = { id: string; k: "ink"; c: number; w: number; p: number[]; by?: string; at?: number; g?: string; d?: string };
/** Words written on the board in a marker's hand (FUN-168): x, y their top left; s their size; c a pen as a line's */
export type TextMark = { id: string; k: "text"; x: number; y: number; s: number; c: number; text: string; by?: string; at?: number; g?: string; d?: string };
/** A sticky note. x, y: its middle on the board; c: one of NOTE_COLOURS; by: who pinned it ("you", "Claude", a session) */
export type NoteMark = { id: string; k: "note"; x: number; y: number; text: string; c: number; by?: string; at?: number };
export type Mark = InkMark | NoteMark | TextMark;
/** words' sizes, smallest and largest (board units: a note's words are 40 to 70) */
export const TEXT_MIN = 36, TEXT_MAX = 260;

/** a mark's id, made by whoever makes the mark */
export const isInkId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{6,24}$/.test(s);
export function newInkId(): string {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_");
}

/** a colour and a width that go together: a marker and one of its widths, or the eraser and its own */
export function inkPenOk(c: unknown, w: unknown): boolean {
  if (c === INK_CLAUDE) return (INK_WIDTHS as readonly number[]).includes(w as number);
  if (typeof c !== "number" || !Number.isInteger(c) || c < 0 || c > INK_ERASER) return false;
  return c === INK_ERASER ? w === INK_ERASER_W : (INK_WIDTHS as readonly number[]).includes(w as number);
}

/** points (x, y, x, y, …: whole numbers on the board) as kept: the first point, then each as a step from the one before */
export function encodePoints(abs: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < abs.length; i += 2) {
    if (i === 0) out.push(abs[0], abs[1]);
    else out.push(abs[i] - abs[i - 2], abs[i + 1] - abs[i - 1]);
  }
  return out;
}
/** the points again, from how they were kept */
export function decodePoints(rel: readonly number[]): number[] {
  const out: number[] = [];
  let x = 0, y = 0;
  for (let i = 0; i + 1 < rel.length; i += 2) {
    x = i === 0 ? rel[0] : x + rel[i];
    y = i === 0 ? rel[1] : y + rel[i + 1];
    out.push(x, y);
  }
  return out;
}

const clampTo = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** a point kept on the board, or just past its edge */
export const inkX = (x: number) => clampTo(Math.round(x), -INK_MARGIN, INK_W + INK_MARGIN);
export const inkY = (y: number) => clampTo(Math.round(y), -INK_MARGIN, INK_H + INK_MARGIN);
/** a note's middle, kept so the whole note is on the board */
export const noteX = (x: number) => clampTo(Math.round(x), NOTE_SIZE / 2, INK_W - NOTE_SIZE / 2);
export const noteY = (y: number) => clampTo(Math.round(y), NOTE_SIZE / 2, INK_H - NOTE_SIZE / 2);

/** points as kept (encodePoints), checked (whole numbers, in pairs, max points at most) and decoded, each clamped */
export function cleanInkPoints(raw: unknown, max = INK_STROKE + 1): number[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length % 2 || raw.length > max * 2) return null;
  const lim = INK_W * 2;
  for (const v of raw) if (typeof v !== "number" || !Number.isInteger(v) || v < -lim || v > lim) return null;
  const abs = decodePoints(raw);
  for (let i = 0; i < abs.length; i += 2) { abs[i] = inkX(abs[i]); abs[i + 1] = inkY(abs[i + 1]); }
  return abs;
}

/**
 * A finished line, simplified (Ramer-Douglas-Peucker): points closer than epsilon to the line between those kept are
 * dropped; the first and the last are always kept.
 */
export function simplify(abs: readonly number[], epsilon = INK_EPSILON): number[] {
  const n = abs.length >> 1;
  if (n <= 2) return abs.slice(0, n * 2);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  const e2 = epsilon * epsilon;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = abs[a * 2], ay = abs[a * 2 + 1], dx = abs[b * 2] - ax, dy = abs[b * 2 + 1] - ay, len2 = dx * dx + dy * dy;
    let far = -1, farD = e2;
    for (let i = a + 1; i < b; i++) {
      const px = abs[i * 2] - ax, py = abs[i * 2 + 1] - ay;
      let d2: number;
      if (len2 === 0) d2 = px * px + py * py;
      else {
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
        const qx = px - t * dx, qy = py - t * dy;
        d2 = qx * qx + qy * qy;
      }
      if (d2 > farD) { farD = d2; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(abs[i * 2], abs[i * 2 + 1]);
  return out;
}

/** a note's words, as kept: line ends tidied, spaces run together, at most NOTE_TEXT letters; "" if nothing's left */
export const cleanText = (t: string) => t.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, NOTE_TEXT);
const byOf = (m: Record<string, unknown>) => (typeof m.by === "string" && m.by ? { by: m.by.slice(0, 40) } : {});
const gOf = (m: Record<string, unknown>) => ({ ...(isInkId(m.g) ? { g: m.g as string } : {}), ...(typeof m.d === "string" && m.d ? { d: m.d.slice(0, 120) } : {}) });
const atOf = (m: Record<string, unknown>) => (typeof m.at === "number" && Number.isFinite(m.at) ? { at: m.at } : {});

/** A mark as anyone sends or keeps it: one of the kinds known, well formed. null: skip it. Lines get `abs`, decoded. */
export function readMark(raw: unknown): (InkMark & { abs: number[] }) | NoteMark | TextMark | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (!isInkId(m.id)) return null;
  if (m.k === "ink") {
    if (!inkPenOk(m.c, m.w)) return null;
    const abs = cleanInkPoints(m.p);
    if (!abs) return null;
    return { id: m.id, k: "ink", c: m.c as number, w: m.w as number, p: m.p as number[], abs, ...byOf(m), ...atOf(m), ...gOf(m) };
  }
  if (m.k === "text") {
    if (typeof m.text !== "string" || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !inkPenOk(m.c, INK_WIDTHS[0])) return null;
    const text = cleanText(m.text);
    if (!text) return null;
    const s = Math.round(Math.min(TEXT_MAX, Math.max(TEXT_MIN, Number(m.s) || 90)));
    return { id: m.id, k: "text", x: inkX(m.x as number), y: inkY(m.y as number), s, c: m.c as number, text, ...byOf(m), ...atOf(m), ...gOf(m) };
  }
  if (m.k === "note") {
    if (typeof m.text !== "string" || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return null;
    const text = cleanText(m.text);
    if (!text) return null;
    const c = Number.isInteger(m.c) && (m.c as number) >= 0 && (m.c as number) < NOTE_COLOURS.length ? (m.c as number) : 0;
    return { id: m.id, k: "note", x: noteX(m.x as number), y: noteY(m.y as number), text, c, ...byOf(m), ...atOf(m) };
  }
  return null;
}

// ---------- a note's words: laid out the same everywhere (up close, in the room, in the picture Claude reads) ----------
// No measuring (the server can't): each letter's width is guessed from its kind, for Marker Felt, a narrow hand, with a
// little to spare; a page whose font runs wider squeezes a line to fit (fillText's maxWidth).
function charW(ch: string): number {
  const c = ch.codePointAt(0) ?? 0;
  if (c >= 0x2e80) return 1.0;                                   // CJK, kana, emoji: a full square
  if (" ".includes(ch)) return 0.26;
  if ("iljtfr.,;:'!|()[]".includes(ch)) return 0.25;
  if ("mw".includes(ch)) return 0.6;
  if ("MW".includes(ch)) return 0.72;
  if (ch >= "A" && ch <= "Z") return 0.52;
  if (ch >= "0" && ch <= "9") return 0.46;
  return 0.43;
}
export const textW = (s: string, size: number) => [...s].reduce((a, ch) => a + charW(ch), 0) * size * 1.06;
const SIZES = [64, 56, 50, 44, 39, 34, 30, 26];
export const NOTE_LINE = 1.16;
/** how a note's words sit on it: a size, and its lines (the last cut short with … if even the smallest won't hold it) */
export function noteLayout(text: string): { size: number; lines: string[] } {
  const room = NOTE_SIZE - NOTE_PAD * 2, tall = NOTE_SIZE - NOTE_PAD * 2 - 26;   // (26: the byline at its foot)
  let best: { size: number; lines: string[] } | null = null;
  for (const size of SIZES) {
    const lines = wrapText(text, room, size);
    best = { size, lines };
    if (lines.length * size * NOTE_LINE <= tall) return best;
  }
  const most = Math.max(1, Math.floor(tall / (best!.size * NOTE_LINE)));
  const lines = best!.lines.slice(0, most);
  let last = lines[most - 1] ?? "";
  while (last && textW(last + "…", best!.size) > room) last = last.slice(0, -1);
  lines[most - 1] = last.trimEnd() + "…";
  return { size: best!.size, lines };
}
function wrapText(text: string, max: number, size: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    // (words; a CJK run breaks between any two of its characters)
    for (const word of para.split(/(?<=\s)|(?=[\u2e80-\uffff])|(?<=[\u2e80-\uffff])/u)) {
      const t = line + word;
      if (textW(t.trimEnd(), size) <= max) { line = t; continue; }
      if (line.trim()) out.push(line.trimEnd());
      line = word.trimStart();
      while (textW(line, size) > max && line.length > 1) {          // a word longer than the note: broken
        let k = line.length - 1;
        while (k > 1 && textW(line.slice(0, k), size) > max) k--;
        out.push(line.slice(0, k));
        line = line.slice(k);
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** the curve a line is drawn with (Wayside's drawMark): the points of its second, fainter pass, each a little off */
export function wobble(abs: readonly number[], w: number): (k: number) => number {
  const wob = w * 0.24;
  return (k) => abs[k] + ((((Math.imul(k + 1, 2654435761) ^ Math.imul(abs[0] + 7, 40503) ^ abs[1]) >>> 0) % 1000) / 1000 - 0.5) * wob;
}
/** a marker's ink, a touch see-through; its uneven edge, fainter */
export const MARKER_ALPHA = 0.88;
export const MARKER_EDGE = 0.38;
