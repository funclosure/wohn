// The room's surfaces, drawn on canvases as Wayside draws its shop's (app/src/scene/kit/surfaces.js, and the colours
// from app/shared/design.ts): plaster with soft clouds and a fine grain, a floor of boards, and timber with streaks of
// grain. Each is a drawing; the texture repeats in metres, so a board or a fleck keeps its size on any wall.
import * as THREE from "three";
import { drawTex, seeded, Mt } from "./make.ts";

type G = CanvasRenderingContext2D;

/** a fine grain: n small flecks, each a grey from base to base + spread; dg and db lean it toward a hue */
function speckle(g: G, w: number, h: number, n: number, base: number, spread: number, alpha: number, seed: number, dg = -6, db = -16, size = 2.5) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) {
    const v = base + Math.floor(r() * spread);
    g.fillStyle = `rgba(${v},${v + dg},${v + db},${alpha * (0.5 + r() * 0.5)})`;
    g.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
  }
}
const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

// ---------- plaster (the kit's walls: ../design.ts WALLS) ----------
export { WALLS, TONES, type Wall, type Tone } from "../design.ts";
import type { Wall, Tone } from "../design.ts";

/** plaster: a ground, soft clouds a little darker and lighter, and a fine grain in the ground's own hue. Drawn so it
 *  meets itself at every edge (the clouds wrap round), as the walls here are tiled, not stretched as Wayside's are */
export function drawPlaster(wall: Wall) {
  return (g: G, w: number) => {
    g.fillStyle = wall.base; g.fillRect(0, 0, w, w);
    const r = seeded(31), k = w / 512;
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * w, rr = (30 + r() * 100) * k, c = r() < 0.5 ? wall.lo : wall.hi;
      for (let ox = -w; ox <= w; ox += w) for (let oy = -w; oy <= w; oy += w) {
        if (x + ox + rr < 0 || x + ox - rr > w || y + oy + rr < 0 || y + oy - rr > w) continue;
        const t = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
        t.addColorStop(0, `rgba(${c},.28)`); t.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = t; g.fillRect(0, 0, w, w);
      }
    }
    const b = rgb(parseInt(wall.base.slice(1), 16));
    speckle(g, w, w, 5000 * k * k, wall.speck[0], wall.speck[1], 0.18, 33, Math.round((b[1] - b[0]) * 0.45), Math.round((b[2] - b[0]) * 0.45), 2.5 * k);
  };
}
/** plaster for walls: a texture, tiled every `per` metres (boxes made with make.ts metreBox) */
export function plasterMat(wall: Wall) {
  const t = drawTex(1024, 1024, drawPlaster(wall), true);
  return Mt(0xffffff, { map: t, roughness: 0.96 });
}

// ---------- floors (the kit's floors: ../design.ts FLOORS; drawn as Wayside's kit/surfaces.js FLOOR draws them) ----------
// A floor's drawing is laid every FLOOR_SPAN metres (the room's boxes put their UVs in metres over that: room.ts
// FLOOR_PER), so each meets itself at all four edges, and its boards and tiles keep their real size: boards 24 cm wide,
// herringbone blocks 8.5 by 34 cm, tiles 29 cm, concrete slabs 1.45 m.
export const FLOOR_SPAN = 2.9;
const CIRCLE = Math.PI * 2;
type Planks = { v0: number; dv: number; kg: number; kb: number; gap: string; line: string };
/** boards in rows, their ends staggered: v0..v0+dv is how light a board is, kg and kb how warm (Wayside's planks).
 *  wrap: each row's boards run round the drawing, so a board cut at the right edge goes on at the left (no seam) */
export function planks(o: Planks, wrap = false) {
  if (wrap) return wrapped(o);
  // (as it always was: today's room, the Study, is drawn from these same numbers in this same order)
  return (g: G, w: number, h: number) => {
    const r = seeded(21), rows = 12, rh = h / rows, k = w / 512;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 200 * k;
      while (x < w) {
        const len = (200 + r() * 260) * k, v = o.v0 + Math.floor(r() * o.dv);
        board(g, o, x, i * rh, len, rh, k, v, r);
        x += len;
      }
      g.fillStyle = `rgba(${o.gap},.5)`; g.fillRect(0, i * rh, w, 1.5 * k);
    }
  };
}
function wrapped(o: Planks) {
  return (g: G, w: number, h: number) => {
    const r = seeded(21), rows = 12, rh = h / rows, k = w / 512;
    for (let i = 0; i < rows; i++) {
      // the row's boards, from a start just left of the drawing to a drawing further on, the last cut to fit
      const x0 = -r() * 200 * k, row: [number, number][] = [];
      let x = x0;
      while (x < x0 + w) { const len = (200 + r() * 260) * k; row.push([x, len]); x += len; }
      const last = row[row.length - 1]; last[1] = x0 + w - last[0];
      if (last[1] < 90 * k && row.length > 1) { row.pop(); row[row.length - 1][1] += last[1]; }
      row.forEach(([bx, len], j) => {
        // each board its own numbers, so the copy a drawing over is the same board
        const v = o.v0 + Math.floor(r() * o.dv), seed = 5000 + i * 97 + j;
        for (const ox of [0, w]) if (bx + ox < w && bx + ox + len > 0) board(g, o, bx + ox, i * rh, len, rh, k, v, seeded(seed));
      });
      g.fillStyle = `rgba(${o.gap},.5)`; g.fillRect(0, i * rh, w, 1.5 * k);
    }
  };
}
/** one board: its colour, a few long streaks of grain, a knot now and then, its end */
function board(g: G, o: Planks, x: number, y: number, len: number, rh: number, k: number, v: number, r: () => number) {
  g.fillStyle = `rgb(${v},${Math.floor(v * o.kg)},${Math.floor(v * o.kb)})`; g.fillRect(x, y, len, rh);
  for (let s = 0; s < 4; s++) {
    g.strokeStyle = `rgba(${o.line},${0.05 + r() * 0.08})`; g.lineWidth = (0.6 + r() * 1.4) * k;
    const yy = y + 3 * k + r() * (rh - 6 * k), ph = r() * 6;
    g.beginPath(); g.moveTo(x, yy); for (let xx = 0; xx <= len; xx += 16 * k) g.lineTo(x + xx, yy + Math.sin(xx * 0.01 / k + ph) * 1.6 * k); g.stroke();
  }
  if (r() < 0.18) { g.fillStyle = `rgba(${o.line},.16)`; g.beginPath(); g.ellipse(x + r() * len, y + rh * (0.3 + r() * 0.4), 5 * k, 2.4 * k, 0, 0, 7); g.fill(); }
  g.fillStyle = `rgba(${o.gap},.45)`; g.fillRect(x, y, 2 * k, rh);
}
/** the boards' numbers: planks (Wayside's timber hall), pale (the Study's), dark */
export const PLANKS = {
  planks: { v0: 168, dv: 26, kg: 0.83, kb: 0.66, gap: "70,46,28", line: "90,60,36" },
  pale: { v0: 186, dv: 18, kg: 0.92, kb: 0.79, gap: "132,114,92", line: "150,130,104" },
  dark: { v0: 96, dv: 22, kg: 0.8, kb: 0.64, gap: "30,20,12", line: "36,24,14" },
} satisfies Record<string, Planks>;

/** oak blocks four times as long as wide in herringbone (Wayside's): drawn square, one block along and the next across
 *  stepping down, then turned an eighth of a turn; 48 cells across, so it meets itself at every edge, a block 8.5 cm */
function herringbone(g: G, w: number, h: number) {
  const L = 4, n = 48, s = w / n, u = s * Math.SQRT2, px = 1 / u, r = seeded(211), tone: number[] = [];
  for (let i = 0; i < n * n; i++) tone.push(r());
  g.fillStyle = "#7b5c3f"; g.fillRect(0, 0, w, h);
  g.save(); g.transform(-s, s, s, s, 0, 0);
  for (let y = -L - 1; y <= n + 1; y++) for (let x = -n / 2 - L - 1; x <= n / 2 + 1; x++) {
    const k = (((x - y) % (2 * L)) + 2 * L) % (2 * L);
    if (k !== 0 && k !== 2 * L - 1) continue;
    // how light a block is goes by its place counted round the drawing's edges, so the two sides of a seam agree
    const along = k === 0, t = tone[((((y - x) % n) + n) % n) * n + ((((x + y) % n) + n) % n)], v = 163 + Math.floor(t * 16) + (along ? 4 : -4);
    const bw = along ? L : 1, bh = along ? 1 : L;
    g.fillStyle = `rgb(${v},${Math.floor(v * 0.81)},${Math.floor(v * 0.61)})`; g.fillRect(x + px * 0.6, y + px * 0.6, bw - px * 1.2, bh - px * 1.2);
    g.fillStyle = "rgba(92,62,36,.13)";
    for (let q = 0; q < 2; q++) { const f = 0.2 + ((t * (7 + q * 6)) % 1) * 0.6; if (along) g.fillRect(x + px * 2, y + f, bw - px * 4, px); else g.fillRect(x + f, y + px * 2, px, bh - px * 4); }
  }
  g.restore();
}
/** chips of stone drawn round the drawing's edges, so a chip cut at one edge goes on at the other */
function chips(g: G, w: number, h: number, n: number, big: number, seed: number, colours: string[], small: [number, number], large: [number, number], alpha: number) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = i < big ? large[0] + r() * large[1] : small[0] + r() * small[1], a = r() * CIRCLE, m = 4 + Math.floor(r() * 3);
    g.fillStyle = colours[Math.floor(r() * colours.length)]; g.globalAlpha = alpha + r() * (1 - alpha);
    for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) {
      if (x + ox < -s * 2 || x + ox > w + s * 2 || y + oy < -s * 2 || y + oy > h + s * 2) continue;
      g.beginPath();
      for (let q = 0; q < m; q++) { const b = a + (q / m) * CIRCLE, d = s * (0.6 + ((q * 7 + i) % 5) * 0.1); g.lineTo(x + ox + Math.cos(b) * d, y + oy + Math.sin(b) * d); }
      g.closePath(); g.fill();
    }
  }
  g.globalAlpha = 1;
}
/** terrazzo: a pale ground with chips of stone set in it, most the size of a fingernail, a few of a thumb (to 4 cm) */
function terrazzo(g: G, w: number, h: number) {
  const k = w / 1024 * 1.06 * 2;   // Wayside's chips are drawn at 333 px a metre; here 353 at 1024
  g.fillStyle = "#bab3a5"; g.fillRect(0, 0, w, h);
  chips(g, w, h, Math.round(5300 * (w / 1024) ** 2), Math.round(530 * (w / 1024) ** 2), 212, ["#ac9d87", "#959c8d", "#b48b75", "#7c8482", "#e2dccf", "#bfa884", "#8a7a6b", "#d8d0bf"], [1.5 * k / 2, 2.5 * k / 2], [4 * k / 2, 3.4 * k / 2], 0.7);
}
/** square tiles of 29 cm, ten across, two colours turn about, a fine joint between */
function checker(a: number, b: number) {
  return (g: G, w: number, h: number) => {
    const n = 10, s = w / n, r = seeded(214), k = w / 512;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = (i + j) % 2 ? a : b, d = Math.floor(r() * 8) - 4;
      g.fillStyle = `rgb(${((c >> 16) & 255) + d},${((c >> 8) & 255) + d},${(c & 255) + d})`; g.fillRect(i * s, j * s, s, s);
    }
    // the joints: one along the top and the left of each tile, so the drawing's edges have one each, and meet
    g.fillStyle = "rgba(96,90,80,.4)";
    for (let q = 0; q < n; q++) { g.fillRect(q * s, 0, 1.5 * k, h); g.fillRect(0, q * s, w, 1.5 * k); }
  };
}
/** fired clay tiles of 29 cm, a sandy joint: no two quite the same red, each a little lighter where it was worn */
function clayTiles(g: G, w: number, h: number) {
  g.fillStyle = "#b3a188"; g.fillRect(0, 0, w, h);
  const r = seeded(216), n = 10, s = w / n, k = w / 512, e = 1.25 * k;
  // (the joint is on each tile's top and left only, so a tile at the right edge meets the left edge's joint)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = r(), R = 152 + Math.floor(v * 22), Gc = 94 + Math.floor(v * 16), B = 72 + Math.floor(r() * 12);
    g.fillStyle = `rgb(${R},${Gc},${B})`; g.fillRect(i * s + 2 * e, j * s + 2 * e, s - 2 * e, s - 2 * e);
    const t = g.createRadialGradient(i * s + s * (0.3 + r() * 0.4), j * s + s * (0.3 + r() * 0.4), 0, i * s + s / 2, j * s + s / 2, s * 0.7);
    t.addColorStop(0, "rgba(236,196,160,.1)"); t.addColorStop(1, "rgba(96,50,32,.1)"); g.fillStyle = t; g.fillRect(i * s + 2 * e, j * s + 2 * e, s - 2 * e, s - 2 * e);
  }
}
/** a poured floor, ground smooth: a warm grey with slow clouds in it (wrapped round the edges), slabs of 1.45 m */
function concrete(g: G, w: number, h: number) {
  const k = w / 512;
  g.fillStyle = "#a9a69f"; g.fillRect(0, 0, w, h);
  const r = seeded(218);
  for (let i = 0; i < 30; i++) {
    const x = r() * w, y = r() * h, rr = (80 + r() * 200) * k, c = r() < 0.5 ? "132,128,122" : "192,189,181";
    for (let ox = -w; ox <= w; ox += w) for (let oy = -h; oy <= h; oy += h) {
      if (x + ox + rr < 0 || x + ox - rr > w || y + oy + rr < 0 || y + oy - rr > h) continue;
      const t = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      t.addColorStop(0, `rgba(${c},.16)`); t.addColorStop(1, `rgba(${c},0)`); g.fillStyle = t; g.fillRect(0, 0, w, h);
    }
  }
  speckle(g, w, h, 2600 * k * k, 140, 60, 0.08, 219, -2, -7, 2.5 * k);
  g.fillStyle = "rgba(88,85,80,.3)";
  for (const q of [0, 0.5]) { g.fillRect(0, q * h, w, 1.5 * k); g.fillRect(q * w, 0, 1.5 * k, h); }
}

export type FloorKind = "pale" | "planks" | "dark" | "herringbone" | "terrazzo" | "checker" | "clay" | "concrete";
const DRAW: Record<FloorKind, (g: G, w: number, h: number) => void> = {
  pale: planks(PLANKS.pale), planks: planks(PLANKS.planks), dark: planks(PLANKS.dark, true),
  herringbone, terrazzo, checker: checker(0xc2baa9, 0x767068), clay: clayTiles, concrete,
};
/** how a floor takes the light: oiled boards, a waxed block floor, polished stone, glazed and fired tiles, ground concrete */
export const FLOOR_ROUGH: Record<FloorKind, number> = { pale: 0.7, planks: 0.7, dark: 0.7, herringbone: 0.62, terrazzo: 0.45, checker: 0.5, clay: 0.82, concrete: 0.75 };
/** a floor's drawing, made to be laid every FLOOR_SPAN metres */
export function drawFloor(kind: FloorKind) { return DRAW[kind] ?? DRAW.pale; }
/** a floor's drawing as a texture, 1024 square, repeating every `per` (in the box's UV units) */
export function floorTex(kind: FloorKind, per = FLOOR_SPAN) {
  const t = drawTex(1024, 1024, drawFloor(kind), true);
  t.repeat.set(1 / per, 1 / per);
  return t;
}
/** a floor: its drawing, and its sheen */
export function floorMat(kind: FloorKind, per = FLOOR_SPAN) {
  return Mt(0xffffff, { map: floorTex(kind, per), roughness: FLOOR_ROUGH[kind] ?? 0.7 });
}

// ---------- timber (the kit's woods: ../design.ts TONES) ----------
/** a top's grain: a ground with streaks along it (Wayside's long table) */
export function drawGrain(tone: Tone) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = tone.grain; g.fillRect(0, 0, w, h);
    const r = seeded(3);
    for (let i = 0; i < 170; i++) {
      const y = r() * h, a = 0.05 + r() * 0.16;
      g.strokeStyle = r() < 0.55 ? `rgba(${tone.streakDark},${a})` : `rgba(${tone.streakLight},${a})`;
      g.lineWidth = 0.6 + r() * 2.4;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 24) g.lineTo(x, y + Math.sin(x * 0.006 + i) * (2 + r() * 6));
      g.stroke();
    }
  };
}
/** timber with a grain along it, for posts, frames, the door: finer than a top's, tiled every metre (u along the
 *  piece's length, as metreBox lays it on a box that is longest in x; a box standing up wants rotated: true) */
export function grainMat(tone: Tone, opts: { light?: number; rough?: number; rotated?: boolean } = {}) {
  const t = drawTex(512, 512, (g, w, h) => {
    g.fillStyle = tone.grain; g.fillRect(0, 0, w, h);
    const r = seeded(5);
    for (let i = 0; i < 120; i++) {
      const y = r() * h, a = 0.04 + r() * 0.12;
      g.strokeStyle = r() < 0.55 ? `rgba(${tone.streakDark},${a})` : `rgba(${tone.streakLight},${a})`;
      g.lineWidth = 0.5 + r() * 1.6;
      g.beginPath();
      for (let x = -w; x <= 2 * w; x += 16) { const yy = y + Math.sin(x * 0.0123 + i) * (1.5 + r() * 3); if (x === -w) g.moveTo(x, yy); else g.lineTo(x, yy); }
      g.stroke();
      // the same streak again a drawing lower and higher, so the drawing meets itself top and bottom
      g.save(); g.translate(0, y < h / 2 ? h : -h); g.stroke(); g.restore();
    }
  }, true);
  if (opts.rotated) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
  return Mt(new THREE.Color(1, 1, 1).multiplyScalar(opts.light ?? 1), { map: t, roughness: opts.rough ?? 0.66 });
}
