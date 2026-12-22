// The whiteboard on its stand (FUN-161): what's on it, kept until it's wiped, in ~/.wohn/ink.json (a file of its own:
// it can grow, and world.json is written whole on every change). Pages draw on it (a finished line at a time) and move
// or take off notes; Claude reads it (`wohn ink`: as words and a rough map, or a full-size picture) and pins notes on it
// (`wohn note`). Every change goes to every open page on /api/ink/events.
//
//   WS   /api/ink/events          the whole board ({t: "all", marks, wipe}), then each change: add, remove, move, wipe
//   GET  /api/ink                 {marks, wipe, at}: the marks as kept (web/src/ink-model.ts Mark)
//   GET  /api/ink/text            {text}: what `wohn ink` prints
//   GET  /api/ink/picture         {path}: the board as a PNG, 3000 × 2000, in ~/.wohn/pictures (SVG made here, then sips)
//   POST /api/ink/add {mark}      a line (or a note) to put on; its id made by the page
//   POST /api/ink/note {text, x?, y?, colour?, session?, by?}   pin a note; without x y, a free spot → {id, x, y, colour}
//   POST /api/ink/move {id, x, y} move a note
//   POST /api/ink/edit {id, text?, c? | colour?}   change a note's words or paper (FUN-167)
//   POST /api/ink/remove {id}     take a mark off (Undo, a note's ×, `wohn unnote`)
//   POST /api/ink/wipe {undo?}    wipe it clean; {undo: true} puts it all back, within INK_UNDO_MS
import { mkdirSync } from "node:fs";
import { rename, unlink } from "node:fs/promises";
import { WOHN_HOME, getWorld } from "./world.ts";
import { readJson, writeSafeAsync } from "./store.ts";
import { makeShape, notesOf, type Shape } from "./draw.ts";
import {
  INK_W, INK_H, INK_MARKS, INK_POINTS, INK_UNDO_MS, INK_COLOURS, INK_NAMES, INK_ERASER, MARKER_ALPHA, MARKER_EDGE,
  NOTE_SIZE, NOTE_PAD, NOTE_COLOURS, NOTE_NAMES, NOTE_FONT, NOTE_INK, NOTE_LINE, NOTE_MAX,
  inkColour, inkName, textW, type TextMark,
  readMark, newInkId, noteX, noteY, noteLayout, decodePoints, wobble, cleanText, type Mark, type NoteMark, type InkMark,
} from "../web/src/ink-model.ts";

const FILE = `${WOHN_HOME}/ink.json`;
let marks: Mark[] = [];
let wiped: { marks: Mark[]; until: number } | null = null;
let at = 0;
let send: (m: object) => void = () => {};
/** how a change reaches the pages (main.ts publishes it on the ink topic) */
export function onInkChange(f: (m: object) => void) { send = f; }

export async function loadInk() {
  // (one that can't be read is moved aside and told before anything is drawn over it: FUN-278, store.ts)
  const r = readJson(FILE);
  if (!r.ok) return;
  const j = r.value;
  marks = (Array.isArray(j?.marks) ? j.marks : []).map(keep).filter((m: Mark | null): m is Mark => !!m);
  at = Number(j?.at) || 0;
}
/** a mark as kept: checked, without what a page works out from it */
function keep(raw: unknown): Mark | null {
  const r = readMark(raw);
  if (!r) return null;
  if (r.k === "note" || r.k === "text") return r;
  const { abs: _abs, ...m } = r;
  return m;
}
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving = Promise.resolve();
function changed(m: object) {
  at = Date.now();
  send(m);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saving = saving.then(async () => {
      await writeSafeAsync(FILE, JSON.stringify({ version: 1, at, marks }) + "\n");
    }).catch((e) => console.error("wohn: couldn't save the whiteboard:", e));
  }, 300);
}
export const inkAll = () => ({ t: "all", marks, wipe: wiped && wiped.until > Date.now() ? { until: wiped.until } : null, at });

const points = () => marks.reduce((a, m) => a + (m.k === "ink" ? m.p.length / 2 : 0), 0);
/** a mark put on; `draw`: how long it takes to write in on a page that has the board open (Claude's, FUN-168) */
function add(raw: unknown, draw?: number): { mark: Mark } | { error: string; status?: number } {
  const m = keep(raw);
  if (!m) return { error: "not a mark: {id, k: 'ink', c, w, p} or {id, k: 'note', x, y, text}" };
  const had = marks.find((x) => x.id === m.id);
  if (had) return { mark: had };
  if (marks.length >= INK_MARKS || (m.k === "ink" && points() + m.p.length / 2 > INK_POINTS)) return { error: "the whiteboard is full: wipe it first", status: 409 };
  if (m.k === "note" && marks.filter((x) => x.k === "note").length >= NOTE_MAX) return { error: `the whiteboard has ${NOTE_MAX} notes already`, status: 409 };
  m.at = Date.now();
  marks.push(m);
  changed({ t: "add", mark: m, ...(draw ? { draw: Math.round(draw) } : {}) });
  return { mark: m };
}

/** a free spot for a note: the first place on a loose grid, left to right, top to bottom, clear of the other notes */
function freeSpot(): { x: number; y: number } {
  const notes = marks.filter((m): m is NoteMark => m.k === "note");
  const step = NOTE_SIZE + 60;
  for (let y = NOTE_SIZE / 2 + 60; y <= INK_H - NOTE_SIZE / 2; y += step)
    for (let x = NOTE_SIZE / 2 + 60; x <= INK_W - NOTE_SIZE / 2; x += step)
      if (notes.every((n) => Math.abs(n.x - x) > NOTE_SIZE * 0.9 || Math.abs(n.y - y) > NOTE_SIZE * 0.9)) return { x, y };
  return { x: INK_W / 2 + (notes.length % 7) * 30, y: INK_H / 2 + (notes.length % 5) * 30 };
}

/** the ink routes; null: not one of them */
export async function inkRoute(req: Request, url: URL, who: (session: unknown) => string | null): Promise<Response | null> {
  const p = url.pathname;
  const body = async (): Promise<any> => { try { return await req.json(); } catch { return {}; } };
  const bad = (error: string, status = 400) => Response.json({ error }, { status });
  if (p === "/api/ink" && req.method === "GET") return Response.json(inkAll());
  if (p === "/api/ink/text") return Response.json({ text: describe() });
  if (p === "/api/ink/picture") {
    // (where to write it, `out`: only in a POST's body, FUN-277; a GET writes it into the room's pictures)
    if (req.method !== "POST" && url.searchParams.has("out")) return bad("out goes in a POST: {out}", 405);
    const out = req.method === "POST" ? (await body())?.out : null;
    const r = await picture(typeof out === "string" ? out : null);
    return Response.json(r, { status: "error" in r ? 500 : 200 });
  }
  if (req.method !== "POST") return p.startsWith("/api/ink/") || p === "/api/ink" ? bad("not found", 404) : null;
  if (p === "/api/ink/add") {
    const b = await body(), r = add(b.mark);
    return "error" in r ? bad(r.error, r.status) : Response.json({ ok: true, id: r.mark.id });
  }
  if (p === "/api/ink/note") {
    const b = await body();
    if (typeof b.text !== "string" || !b.text.trim()) return bad("what the note says: {text, x?, y?, colour?}");
    const name = typeof b.colour === "string" ? b.colour.toLowerCase() : "";
    const c = name ? (NOTE_NAMES as readonly string[]).indexOf(name) : Number.isInteger(b.c) ? b.c : 0;
    if (c < 0) return bad(`a colour of ${NOTE_NAMES.join(", ")}`);
    const spot = Number.isFinite(b.x) && Number.isFinite(b.y) ? { x: b.x, y: b.y } : freeSpot();
    const by = (typeof b.by === "string" && b.by.trim()) || who(b.session) || "Claude";
    const r = add({ id: newInkId(), k: "note", x: spot.x, y: spot.y, text: b.text, c, by });
    if ("error" in r) return bad(r.error, r.status);
    const n = r.mark as NoteMark;
    return Response.json({ ok: true, id: n.id, x: n.x, y: n.y, colour: NOTE_NAMES[n.c] });
  }
  if (p === "/api/ink/move") {
    const b = await body(), n = marks.find((m): m is NoteMark => m.id === b.id && m.k === "note");
    if (!n) return bad("no such note", 404);
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return bad("where: {id, x, y}");
    n.x = noteX(b.x); n.y = noteY(b.y);
    marks.splice(marks.indexOf(n), 1); marks.push(n);              // (moved: on top of the others)
    changed({ t: "move", id: n.id, x: n.x, y: n.y });
    return Response.json({ ok: true, x: n.x, y: n.y });
  }
  // a note's words or paper changed (FUN-167): {id, text?, c? | colour?}
  if (p === "/api/ink/edit") {
    const b = await body(), n = marks.find((m): m is NoteMark => m.id === b.id && m.k === "note");
    if (!n) return bad("no such note", 404);
    const text = typeof b.text === "string" ? cleanText(b.text) : null;
    if (b.text !== undefined && !text) return bad("what the note says: {id, text}");
    const name = typeof b.colour === "string" ? b.colour.toLowerCase() : "";
    const c = name ? (NOTE_NAMES as readonly string[]).indexOf(name) : Number.isInteger(b.c) ? b.c : n.c;
    if (c < 0 || c >= NOTE_NAMES.length) return bad(`a colour of ${NOTE_NAMES.join(", ")}`);
    if (text) n.text = text;
    n.c = c;
    changed({ t: "edit", id: n.id, text: n.text, c: n.c });
    return Response.json({ ok: true });
  }
  // Claude draws (FUN-168): {shapes: [Shape…], session?, by?} → each shape a drawing of its own, written in on open pages
  if (p === "/api/ink/draw") {
    const b = await body();
    const shapes: Shape[] = Array.isArray(b.shapes) ? b.shapes : b.shape ? [b] : [];
    if (!shapes.length || shapes.length > 40) return bad("what to draw: {shapes: [{shape: 'arrow', from, to}, …]} (40 at most)");
    const by = (typeof b.by === "string" && b.by.trim()) || who(b.session) || "Claude";
    const notes = notesOf(marks);
    const made = shapes.map((sh) => makeShape(sh, notes, by));
    const wrong = made.findIndex((m) => "error" in m);
    if (wrong >= 0) return bad(`shape ${wrong + 1}: ${(made[wrong] as { error: string }).error}`);
    const out: { g: string; d: string; marks: number }[] = [];
    for (const m of made) {
      if ("error" in m) continue;
      for (let i = 0; i < m.marks.length; i++) { const r = add(m.marks[i], m.ms[i]); if ("error" in r) return bad(r.error, r.status); }
      out.push({ g: m.g, d: m.d, marks: m.marks.length });
    }
    return Response.json({ ok: true, drawn: out });
  }
  if (p === "/api/ink/remove") {
    const b = await body();
    // a whole drawing, by its group (wohn undraw; a page's Undo of one of Claude's); "last": the latest drawing
    if (typeof b.g === "string") {
      const drawn = marks.filter((m): m is InkMark | TextMark => m.k !== "note" && !!m.g);
      const g = b.g === "last" ? drawn[drawn.length - 1]?.g : b.g;
      const gone = drawn.filter((m) => m.g === g);
      if (!gone.length) return bad("no such drawing", 404);
      marks = marks.filter((m) => !gone.includes(m as InkMark | TextMark));
      for (const m of gone) changed({ t: "remove", id: m.id });
      return Response.json({ ok: true, g, marks: gone.length, d: gone[0].d ?? null });
    }
    const i = marks.findIndex((m) => m.id === b.id);
    if (i < 0) return bad("no such mark", 404);
    marks.splice(i, 1);
    changed({ t: "remove", id: b.id });
    return Response.json({ ok: true });
  }
  if (p === "/api/ink/wipe") {
    const b = await body();
    if (b.undo) {
      if (!wiped || wiped.until < Date.now()) return bad("too late to undo the wipe", 409);
      marks = [...wiped.marks, ...marks];
      wiped = null;
      changed(inkAll());
      return Response.json({ ok: true, marks: marks.length });
    }
    if (!marks.length) return Response.json({ ok: true, marks: 0 });
    wiped = { marks, until: Date.now() + INK_UNDO_MS };
    marks = [];
    changed({ t: "wipe", until: wiped.until });
    return Response.json({ ok: true, until: wiped.until });
  }
  return p.startsWith("/api/ink") ? bad("not found", 404) : null;
}

// ---------- in words, for Claude: `wohn ink` ----------
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return !t ? "never" : m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
export function describe(): string {
  const notes = marks.filter((m): m is NoteMark => m.k === "note");
  const lines = marks.filter((m): m is InkMark => m.k === "ink");
  const words = marks.filter((m): m is TextMark => m.k === "text");
  // who: a page signs with your name ("you" on older lines), Claude's with "Claude" or the session's name
  const me = getWorld().me?.name?.trim() || "the person";
  const whoOf = (by?: string) => (!by || by === "you" ? me : by);
  const out: string[] = [];
  out.push(`The whiteboard on its stand, right of the desk: ${INK_W} × ${INK_H} (x from the left, y from the top). Last changed ${ago(at)}.`);
  if (!marks.length) { out.push("It's empty."); return out.join("\n"); }
  out.push("");
  out.push(notes.length ? `Notes (${notes.length}), top to bottom:` : "No notes.");
  for (const n of [...notes].sort((a, b) => a.y - b.y || a.x - b.x))
    out.push(`  ${n.id}  ${NOTE_NAMES[n.c].padEnd(6)} at ${String(n.x).padStart(4)} ${String(n.y).padStart(4)}  by ${whoOf(n.by)}: ${JSON.stringify(n.text)}`);
  if (words.length) {
    out.push("");
    out.push(`Words written on the board (${words.length}):`);
    for (const t of words) out.push(`  ${t.id}  ${inkName(t.c).padEnd(6)} at ${String(t.x).padStart(4)} ${String(t.y).padStart(4)}, size ${t.s}, about ${Math.round(Math.max(...t.text.split("\n").map((l) => textW(l, t.s))))} wide  by ${whoOf(t.by)}: ${JSON.stringify(t.text)}${t.g ? `  (drawing ${t.g})` : ""}`);
  }
  const ink = lines.filter((l) => l.c !== INK_ERASER), rubs = lines.length - ink.length;
  out.push("");
  if (!ink.length) out.push(`No ink${rubs ? ` (${rubs} eraser strokes, over nothing left)` : ""}.`);
  // (old boards: the lines without a pen of Claude's)
  else {
    // by whom, then in what colours
    const authors = [...new Set(ink.map((l) => whoOf(l.by)))];
    const by = authors.map((a) => {
      const mine = ink.filter((l) => whoOf(l.by) === a), cs = [...new Set(mine.map((l) => l.c))];
      return `${mine.length} by ${a} (${cs.map((c) => `${mine.filter((l) => l.c === c).length} ${inkName(c)}`).join(", ")})`;
    });
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of ink) { const a = decodePoints(l.p); for (let i = 0; i < a.length; i += 2) { box[0] = Math.min(box[0], a[i]); box[1] = Math.min(box[1], a[i + 1]); box[2] = Math.max(box[2], a[i]); box[3] = Math.max(box[3], a[i + 1]); } }
    out.push(`Ink: ${ink.length} lines: ${by.join("; ")}${rubs ? `; ${rubs} eraser strokes` : ""}. Drawn over x ${box[0]}–${box[2]}, y ${box[1]}–${box[3]}.`);
    // the drawings made with wohn draw, by their group: what each is (wohn undraw <g> takes one back)
    const groups = new Map<string, { d: string; by: string; n: number }>();
    for (const m of [...ink, ...words]) if (m.g) { const x = groups.get(m.g); if (x) x.n++; else groups.set(m.g, { d: m.d ?? "a drawing", by: whoOf(m.by), n: 1 }); }
    if (groups.size) {
      out.push(`Drawings (wohn draw), oldest first:`);
      for (const [g, x] of groups) out.push(`  ${g}  by ${x.by}: ${x.d}${x.n > 1 ? ` (${x.n} strokes)` : ""}`);
    }
    out.push("Handwriting and drawings are only in the picture: wohn ink --png");
  }
  // a rough map: # ink, + a little ink, letters the notes (in the order above)
  const C = 60, R = 20, grid: number[][] = Array.from({ length: R }, () => Array(C).fill(0));
  for (const l of ink) {
    const a = decodePoints(l.p);
    for (let i = 0; i < a.length; i += 2) {
      // (each segment walked, so a long straight stroke marks every cell it crosses)
      const x0 = i ? a[i - 2] : a[i], y0 = i ? a[i - 1] : a[i + 1], steps = Math.max(1, Math.ceil(Math.hypot(a[i] - x0, a[i + 1] - y0) / 25));
      for (let s = 1; s <= steps; s++) {
        const cx = Math.floor(((x0 + ((a[i] - x0) * s) / steps) / INK_W) * C), cy = Math.floor(((y0 + ((a[i + 1] - y0) * s) / steps) / INK_H) * R);
        if (cx >= 0 && cx < C && cy >= 0 && cy < R) grid[cy][cx]++;
      }
    }
  }
  const rows: string[][] = grid.map((r) => r.map((v) => (v > 3 ? "#" : v ? "+" : " ")));
  // words: their box, as ~
  for (const t of words) {
    const w = Math.max(...t.text.split("\n").map((l) => textW(l, t.s))), h = t.text.split("\n").length * t.s * 1.15;
    for (let y = Math.max(0, Math.floor((t.y / INK_H) * R)); y <= Math.min(R - 1, Math.floor(((t.y + h) / INK_H) * R)); y++)
      for (let x = Math.max(0, Math.floor((t.x / INK_W) * C)); x <= Math.min(C - 1, Math.floor(((t.x + w) / INK_W) * C)); x++) rows[y][x] = "~";
  }
  const sorted = [...notes].sort((a, b) => a.y - b.y || a.x - b.x);
  sorted.forEach((n, i) => {
    const ch = i < 26 ? String.fromCharCode(65 + i) : "*";
    const x0 = Math.floor(((n.x - NOTE_SIZE / 2) / INK_W) * C), x1 = Math.floor(((n.x + NOTE_SIZE / 2) / INK_W) * C);
    const y0 = Math.floor(((n.y - NOTE_SIZE / 2) / INK_H) * R), y1 = Math.floor(((n.y + NOTE_SIZE / 2) / INK_H) * R);
    for (let y = Math.max(0, y0); y < Math.min(R, y1); y++) for (let x = Math.max(0, x0); x < Math.min(C, x1); x++) rows[y][x] = y === y0 && x === x0 ? ch : ".";
  });
  out.push("");
  out.push(`A rough map (# ink, + a little ink${words.length ? ", ~ words" : ""}${notes.length ? ", a note: its letter at its top left, then dots" : ""}):`);
  out.push("  +" + "-".repeat(C) + "+");
  for (const r of rows) out.push("  |" + r.join("") + "|");
  out.push("  +" + "-".repeat(C) + "+");
  if (notes.length) out.push("  " + sorted.slice(0, 26).map((n, i) => `${String.fromCharCode(65 + i)} ${n.id}`).join(", "));
  return out.join("\n");
}

// ---------- as a picture, for Claude to read: SVG, drawn as the page draws it (web/src/ink-draw.ts), then a PNG ----------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function pathOf(abs: number[], q: (k: number) => number) {
  const n = abs.length >> 1;
  if (n === 1) return null;
  let d = `M${q(0)} ${q(1)}`;
  for (let i = 1; i < n - 1; i++) d += `Q${q(i * 2)} ${q(i * 2 + 1)} ${(q(i * 2) + q(i * 2 + 2)) / 2} ${(q(i * 2 + 1) + q(i * 2 + 3)) / 2}`;
  return d + `L${q((n - 1) * 2)} ${q((n - 1) * 2 + 1)}`;
}
function lineSvg(l: InkMark, rub: boolean) {
  const a = decodePoints(l.p), off = wobble(a, l.w), plain = (k: number) => a[k];
  const one = (q: (k: number) => number, w: number, op: number, colour: string, dx = 0, dy = 0) => {
    const d = pathOf(a, q), t = dx || dy ? ` transform="translate(${dx} ${dy})"` : "";
    return d ? `<path d="${d}" stroke="${colour}" stroke-width="${w}" ${op < 1 ? `stroke-opacity="${op}" ` : ""}fill="none"${t}/>`
      : `<circle cx="${q(0)}" cy="${q(1)}" r="${w / 2}" fill="${colour}" ${op < 1 ? `fill-opacity="${op}"` : ""}${t}/>`;
  };
  if (rub) return one(plain, l.w, 1, "#000");
  const c = inkColour(l.c);
  return one(plain, l.w, MARKER_ALPHA, c) + one(off, l.w * 0.78, MARKER_EDGE, c, l.w * 0.1, l.w * 0.07);
}
/** words in a marker's hand (FUN-168), as the page writes them: top left at x, y */
function textSvg(t: TextMark) {
  return `<g font-family='${NOTE_FONT.replace(/'/g, "")}' font-size="${t.s}" fill="${inkColour(t.c)}" fill-opacity="${MARKER_ALPHA}">` +
    t.text.split("\n").map((l, i) => `<text x="${t.x}" y="${Math.round(t.y + t.s * 0.82 + i * t.s * 1.15)}">${esc(l)}</text>`).join("") + "</g>";
}
function noteSvg(n: NoteMark) {
  const S = NOTE_SIZE, h = S / 2, { size, lines } = noteLayout(n.text);
  let tilt = 0; { let k = 0; for (const ch of n.id) k = (Math.imul(k, 31) + ch.charCodeAt(0)) | 0; tilt = ((((k >>> 0) % 1000) / 1000) - 0.5) * 0.05; }
  const words = lines.map((l, i) => `<text x="${-h + NOTE_PAD}" y="${-h + NOTE_PAD + size * 0.92 + i * size * NOTE_LINE}" font-size="${size}">${esc(l)}</text>`).join("");
  const byline = n.by && n.by !== "you" ? `<text x="${h - NOTE_PAD + 6}" y="${h - 20}" font-size="24" text-anchor="end" fill-opacity="0.55">— ${esc(n.by)}</text>` : "";
  return `<g transform="translate(${n.x} ${n.y}) rotate(${(tilt * 180) / Math.PI})">` +
    `<rect x="${-h + 2}" y="${-h + 8}" width="${S}" height="${S}" fill="#281e0f" fill-opacity="0.18"/>` +
    `<rect x="${-h}" y="${-h}" width="${S}" height="${S}" fill="${NOTE_COLOURS[n.c] ?? NOTE_COLOURS[0]}"/>` +
    `<rect x="${-h}" y="${-h}" width="${S}" height="52" fill="#785a14" fill-opacity="0.07"/>` +
    `<g font-family='${NOTE_FONT.replace(/'/g, "")}' fill="${NOTE_INK}">${words}${byline}</g></g>`;
}
export function svg(): string {
  const M = 200;
  let ink = "", defs = "", k = 0;
  // the ink in order (lines and words); each run of eraser strokes masks everything drawn before it
  const lines = marks.filter((m): m is InkMark | TextMark => m.k !== "note");
  const isRub = (m: InkMark | TextMark) => m.k === "ink" && m.c === INK_ERASER;
  for (let i = 0; i < lines.length;) {
    const m = lines[i];
    if (!isRub(m)) { ink += m.k === "text" ? textSvg(m) : lineSvg(m, false); i++; continue; }
    let rub = "";
    while (i < lines.length && isRub(lines[i])) rub += lineSvg(lines[i++] as InkMark, true);
    const id = `rub${k++}`;
    defs += `<mask id="${id}" maskUnits="userSpaceOnUse" x="${-M}" y="${-M}" width="${INK_W + 2 * M}" height="${INK_H + 2 * M}"><rect x="${-M}" y="${-M}" width="${INK_W + 2 * M}" height="${INK_H + 2 * M}" fill="#fff"/><g stroke-linecap="round" stroke-linejoin="round">${rub}</g></mask>`;
    ink = `<g mask="url(#${id})">${ink}</g>`;
  }
  const notes = marks.filter((m): m is NoteMark => m.k === "note").map(noteSvg).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${INK_W}" height="${INK_H}" viewBox="0 0 ${INK_W} ${INK_H}"><defs>${defs}</defs>` +
    `<rect width="${INK_W}" height="${INK_H}" fill="#f7f6f2"/><g stroke-linecap="round" stroke-linejoin="round">${ink}</g>${notes}</svg>\n`;
}
async function picture(out: string | null): Promise<{ path: string; note?: string } | { error: string }> {
  const dir = `${WOHN_HOME}/pictures`;
  mkdirSync(dir, { recursive: true });
  const base = `${dir}/whiteboard-${Date.now()}`;
  await Bun.write(`${base}.svg`, svg());
  const png = out && out.endsWith(".png") ? out : `${base}.png`;
  try {
    const p = Bun.spawn(["sips", "-s", "format", "png", `${base}.svg`, "--out", png], { stdout: "ignore", stderr: "pipe" });
    const code = await p.exited;
    if (code !== 0 || !(await Bun.file(png).exists())) throw new Error(await new Response(p.stderr).text());
    await unlink(`${base}.svg`).catch(() => {});
    return { path: png };
  } catch (e) {
    // (no sips, off a Mac: the SVG is still the board, for anything that reads SVG)
    return { path: `${base}.svg`, note: `made an SVG only: sips couldn't turn it into a PNG (${String(e).slice(0, 200).trim()})` };
  }
}
