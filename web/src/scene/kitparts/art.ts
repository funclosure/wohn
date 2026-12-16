// Framed pictures as Wayside's kit makes them (app/src/scene/kit/art.js and the frames in shop.js): a print on paper,
// bold forms in a few muted colours, wide margins, in a thin dark frame. The painting is Wayside's "hills" (ridges in
// blues and greys, mist in each valley, a small warm moon): the far goal again, as a picture. The motto is a print of
// its own, in a hand, as Wayside's menu card is lettered.
import * as THREE from "three";
import { Mt, put, rb, drawTex, seeded, lerp, TAU } from "../make.ts";

type G = CanvasRenderingContext2D;
const PAPER_BACK = "#e9e3d6";
function disc(g: G, x: number, y: number, r: number, c: string) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function inWindow(g: G, x0: number, y0: number, x1: number, y1: number, draw: () => void) { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); draw(); g.restore(); }
function under(g: G, x0: number, x1: number, y1: number, f: (x: number) => number, c: string) {
  g.fillStyle = c; g.beginPath(); g.moveTo(x0, y1);
  for (let x = x0; x < x1; x += 2) g.lineTo(x, f(x));
  g.lineTo(x1, f(x1)); g.lineTo(x1, y1); g.closePath(); g.fill();
}
function tri(t: number) { t -= Math.floor(t); return 1 - 2 * Math.abs(t - 0.5); }
/** n ridges in the window x0, y0 to x1, y1: the first with its foot at top, each next one step lower and darker */
function ridges(g: G, x0: number, y0: number, x1: number, y1: number, n: number, top: number, step: number, seed: number, mx: number, my: number, k: number) {
  const rng = seeded(seed), tones = ["#bcc6cc", "#9aa9b4", "#788b9b", "#586b7d", "#3d4b5a"];
  inWindow(g, x0, y0, x1, y1, () => {
    g.fillStyle = "#dee1dd"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    disc(g, mx, my, 13 * k, "#dcab8f");
    for (let i = 0; i < n; i++) {
      const base = top + i * step, amp = lerp(52, 20, i / (n - 1)) * k, l1 = (130 + rng() * 60) * k, l2 = (52 + rng() * 26) * k, p1 = rng(), p2 = rng();
      under(g, x0, x1, y1, (x) => base - amp * (0.7 * tri(x / l1 + p1) + 0.3 * tri(x / l2 + p2)), tones[i + tones.length - n]);
      if (i < n - 1) {
        const gr = g.createLinearGradient(0, base - amp * 0.45, 0, base + step * 0.9);
        gr.addColorStop(0, "rgba(230,230,224,0)"); gr.addColorStop(1, "rgba(230,230,224,.72)");
        g.fillStyle = gr; g.fillRect(x0, base - amp * 0.45, x1 - x0, y1);
      }
    }
  });
}
/** Wayside's hills, the back wall's wide print (drawn there at 320 by 210; here at twice that) */
export function drawHills(g: G, w: number, h: number) {
  const k = w / 320;
  g.fillStyle = PAPER_BACK; g.fillRect(0, 0, w, h);
  ridges(g, 24 * k, 22 * k, w - 24 * k, h - 22 * k, 4, 96 * k, 24 * k, 12, 262 * k, 50 * k, k);
  paperGrain(g, w, h);
}
/** a little tooth in the paper, so a print is paper and not a screen */
function paperGrain(g: G, w: number, h: number) {
  const r = seeded(17);
  for (let i = 0; i < (w * h) / 60; i++) { const v = 120 + Math.floor(r() * 80); g.fillStyle = `rgba(${v},${v - 6},${v - 14},${0.03 + r() * 0.04})`; g.fillRect(r() * w, r() * h, 1, 1); }
}
/** the motto, lettered by hand on cream paper, a short clay rule under it */
export function drawMotto(text: string) {
  return (g: G, w: number, h: number) => {
    g.fillStyle = "#f3eee4"; g.fillRect(0, 0, w, h);
    paperGrain(g, w, h);
    const lines = text.split("\n").slice(0, 3);
    g.fillStyle = "#3a2a1e"; g.textAlign = "center"; g.textBaseline = "middle";
    const step = h * 0.24, top = h / 2 - ((lines.length - 1) * step) / 2 - h * 0.05;
    for (const [i, l] of lines.entries()) {
      let f = h * 0.21;
      g.font = `600 ${f}px Caveat, "Bradley Hand", "Segoe Print", cursive`;
      const mw = g.measureText(l).width;
      if (mw > w * 0.84) { f *= (w * 0.84) / mw; g.font = `600 ${f}px Caveat, "Bradley Hand", "Segoe Print", cursive`; }
      g.fillText(l, w / 2, top + i * step);
    }
    g.fillStyle = "#ad5a3b"; g.fillRect(w / 2 - w * 0.06, top + (lines.length - 1) * step + h * 0.17, w * 0.12, Math.max(2, h * 0.012));
  };
}

export interface Framed { g: THREE.Group; print: THREE.MeshStandardMaterial }
/** a picture in a thin frame of eased timber, w by h outside, its face toward +z; a white mat round the print */
export function framed(w: number, h: number, tex: THREE.Texture | null, opts: { frame?: number; bar?: number; mat?: number } = {}): Framed {
  const g = new THREE.Group(), bar = opts.bar ?? 0.03, D = 0.03, mat = opts.mat ?? 0.05;
  const fm = Mt(opts.frame ?? 0x2a2a2a, { roughness: 0.6 });
  put(g, rb(w, bar, D, 0.006), fm, 0, h / 2 - bar / 2, D / 2);
  put(g, rb(w, bar, D, 0.006), fm, 0, -h / 2 + bar / 2, D / 2);
  put(g, rb(bar, h - 2 * bar + 0.002, D, 0.006), fm, -w / 2 + bar / 2, 0, D / 2);
  put(g, rb(bar, h - 2 * bar + 0.002, D, 0.006), fm, w / 2 - bar / 2, 0, D / 2);
  const back = put(g, new THREE.BoxGeometry(w - 2 * bar + 0.004, h - 2 * bar + 0.004, 0.008), Mt(0xf1ede5, { roughness: 0.92 }), 0, 0, 0.012);
  back.castShadow = false;
  const print = Mt(0xffffff, { map: tex, roughness: 0.9 });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * bar - 2 * mat, h - 2 * bar - 2 * mat), print);
  pm.position.z = 0.0165; pm.receiveShadow = true; g.add(pm);
  return { g, print };
}
export const hillsTex = () => drawTex(640, 420, drawHills);

// ---------- the other prints (Wayside's kit/art.js, its back wall's wide ones: 320 by 210, drawn here at twice) ----------
// A paper ground, two to four muted colours, bold forms, wide margins, no words: seen small, across the room.
const INK = "#34302e", OCHRE = "#c9a06a", SLATE = "#56616e", CLAY_BACK = "#ad5a3b", PAPER_CUPS = "#f3eee4";
/** shapes (Wayside's timber hall): a circle beside a block */
function shapes(g: G, w: number, h: number) {
  g.fillStyle = PAPER_BACK; g.fillRect(0, 0, w, h);
  disc(g, w * 0.35, h * 0.55, 50, "#8fa27a");
  g.fillStyle = OCHRE; g.fillRect(w * 0.55, h * 0.3, 70, 90);
}
/** sun: an ochre sun over three lines of hills */
function sun(g: G, w: number, h: number) {
  g.fillStyle = PAPER_BACK; g.fillRect(0, 0, w, h);
  inWindow(g, 24, 22, w - 24, h - 22, () => {
    disc(g, 198, 90, 46, OCHRE);
    under(g, 0, w, h, (x) => 116 + 10 * Math.sin(x / 46 + 1.2), "#d6a58a");
    under(g, 0, w, h, (x) => 139 + 9 * Math.sin(x / 60 + 3.3), CLAY_BACK);
    under(g, 0, w, h, (x) => 164 + 6 * Math.sin(x / 38 + 0.4), SLATE);
  });
}
/** lines: seven lines in ink flowing side by side, one of them in clay */
function lines(g: G, w: number, h: number) {
  g.fillStyle = PAPER_BACK; g.fillRect(0, 0, w, h);
  g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = i === 4 ? CLAY_BACK : INK;
    g.beginPath();
    for (let x = 30; x <= w - 30; x += 4) { const y = 45 + i * 20 + 11 * Math.sin(x / 42 + i * 0.38); if (x === 30) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }
}
/** cups: a potter's poster, a cup in each of six glazes, each on a tile of another */
const GLAZE = { cream: "#e9e2d4", sage: "#9ba59a", dark: "#3f3a36", sand: "#c9b38f", blue: "#7d8ea0", clay: "#b86e4b" };
type Glaze = keyof typeof GLAZE;
/** a cup from the side standing on y = by about x = cx: a tumbler, a mug, a bowl on its foot, a cup on a saucer, a
 *  tall beaker, a round cup on a foot */
function cup(g: G, cx: number, by: number, form: number, c: string) {
  g.fillStyle = c; g.strokeStyle = c; g.lineCap = "butt";
  const body = (wt: number, wb: number, hh: number, r: number, y: number) => {
    g.beginPath(); g.moveTo(cx - wt / 2, y - hh); g.lineTo(cx + wt / 2, y - hh); g.lineTo(cx + wb / 2, y - r); g.quadraticCurveTo(cx + wb / 2, y, cx + wb / 2 - r, y);
    g.lineTo(cx - wb / 2 + r, y); g.quadraticCurveTo(cx - wb / 2, y, cx - wb / 2, y - r); g.closePath(); g.fill();
  };
  const ear = (x: number, y: number, r: number, lw: number) => { g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, Math.PI / 2); g.stroke(); };
  if (form === 0) body(42, 30, 44, 8, by);
  else if (form === 1) { body(38, 36, 40, 7, by); ear(cx + 18, by - 21, 10, 6); }
  else if (form === 2) {
    g.beginPath(); g.moveTo(cx - 30, by - 30); g.lineTo(cx + 30, by - 30); g.bezierCurveTo(cx + 30, by - 12, cx + 18, by - 5, cx + 10, by - 5); g.lineTo(cx + 10, by); g.lineTo(cx - 10, by);
    g.lineTo(cx - 10, by - 5); g.bezierCurveTo(cx - 18, by - 5, cx - 30, by - 12, cx - 30, by - 30); g.fill();
  } else if (form === 3) { body(32, 22, 25, 8, by - 7); ear(cx + 14, by - 21, 6, 4.5); g.fillRect(cx - 27, by - 5, 54, 5); }
  else if (form === 4) body(30, 25, 46, 6, by);
  else {
    g.beginPath(); g.moveTo(cx - 20, by - 42); g.lineTo(cx + 20, by - 42); g.bezierCurveTo(cx + 27, by - 20, cx + 21, by - 4, cx + 11, by - 4); g.lineTo(cx + 11, by); g.lineTo(cx - 11, by);
    g.lineTo(cx - 11, by - 4); g.bezierCurveTo(cx - 21, by - 4, cx - 27, by - 20, cx - 20, by - 42); g.fill();
  }
}
function cups(g: G, w: number, h: number) {
  g.fillStyle = PAPER_CUPS; g.fillRect(0, 0, w, h);
  const set: [Glaze, Glaze, number][] = [["dark", "sand", 5], ["cream", "clay", 3], ["blue", "cream", 0], ["clay", "sage", 2], ["sage", "dark", 4], ["sand", "blue", 1]];
  const cols = 3, tw = 83, th = 76, gap = 9.5, x0 = 26, y0 = 24;
  set.forEach(([c, t, form], i) => {
    const x = x0 + (i % cols) * (tw + gap), y = y0 + Math.floor(i / cols) * (th + gap);
    g.fillStyle = GLAZE[t]; g.fillRect(x, y, tw, th);
    g.save(); g.translate(x + tw / 2, y + th - 13); g.scale(1.1, 1.1); cup(g, 0, 0, form, GLAZE[c]); g.restore();
  });
}
/** leaf: one large leaf of ginkgo in olive greens, on its stalk */
const OLIVE = "#7f8a55", OLIVE_DARK = "#5f6f47", TWIG = "#5d5a3e";
function leaf(g: G, w: number, h: number) {
  g.fillStyle = PAPER_BACK; g.fillRect(0, 0, w, h);
  const R = 98, A = 1.22;
  const edge = (th: number) => R * (1 - 0.3 * Math.exp(-Math.pow(th / 0.075, 2)) + 0.03 * Math.sin(th * 9 + 1));
  g.save(); g.translate(w * 0.5, 152); g.rotate(-0.2);
  g.strokeStyle = TWIG; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(0, -4); g.quadraticCurveTo(2, 22, 14, 40); g.stroke();
  // the fan in two halves either side of its notch, the left in the darker green
  for (const sd of [-1, 1]) {
    g.fillStyle = sd < 0 ? OLIVE_DARK : OLIVE; g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(sd * Math.sin(A * 0.35) * R * 0.5, -Math.cos(A * 0.35) * R * 0.5, sd * Math.sin(A) * edge(sd * A), -Math.cos(A) * edge(sd * A));
    for (let th = A; th >= -0.001; th -= 0.02) g.lineTo(sd * Math.sin(th) * edge(sd * th), -Math.cos(th) * edge(sd * th));
    g.closePath(); g.fill();
  }
  g.restore();
}

export type ArtKind = "hills" | "shapes" | "sun" | "lines" | "cups" | "leaf";
const WIDE: Record<Exclude<ArtKind, "hills">, (g: G, w: number, h: number) => void> = { shapes, sun, lines, cups, leaf };
/** a print's drawing, for a canvas of any size in the back wall's proportion (320 by 210; 640 by 420 in the room) */
export function drawArt(kind: ArtKind): (g: G, w: number, h: number) => void {
  if (kind === "hills" || !WIDE[kind]) return drawHills;
  const draw = WIDE[kind];
  return (g, w, h) => {
    g.save(); g.scale(w / 320, h / 210); draw(g, 320, 210); g.restore();
    paperGrain(g, w, h);
  };
}
/** a print as a texture, as the painting on the back wall takes it */
export const artTex = (kind: ArtKind) => drawTex(640, 420, drawArt(kind));
