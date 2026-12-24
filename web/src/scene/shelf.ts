// The shelf on the left wall (FUN-189), between the side window and the back corner, where the wall was bare: floor to
// about head height, in the room's wood (it wears what "The wood" dresses the room in), five rows, and on them a plate
// for each app or project the person is building: a rounded slab on its edge, the shape of a Mac mini standing up, its icon
// and its name on the face. Point at one for its name; a tap opens its card (ui/shelf.ts). Which ones:
// ~/.wohn/shelf.json, `wohn shelf` (server/shelf.ts).
// The apps and projects stand spine out on the second row from the top (FUN-205). The books are their own (FUN-192: "the book shelf no need to be filled up, I will put the books I want to add"): only
// the ones they put up (server/books.ts), each its spine in its cover's colour with its title down it. Pointed at, it
// slides out and turns to show its cover; a tap opens its card (ui/books.ts). Empty rows stay empty.
import { placed } from "../interior.ts";
import * as THREE from "three";
import { scene } from "./kit.ts";
import { Mt, put, rb } from "./make.ts";
import { RW, T, timber, timberDark } from "./room.ts";
import { pickables, colourOfName } from "./blocks.ts";
import { blockers } from "./views.ts";
import type { ShelfItem, Book } from "../api.ts";

const SHW = 1.5, SHH = 1.9, SHD = 0.32, SHZ = SHD / 2 + 0.01;
const ROWS = [0.075, 0.455, 0.835, 1.215, 1.595];       // where each row's books stand
const AT_Z = placed.shelfZ;                   // its middle, along the wall (where the interior puts it: FUN-211)
const g = new THREE.Group();
export const shelfGroup = g;                             // (what a part of the person's own mustn't stand in: FUN-211)
g.position.set(-RW / 2 + T / 2, 0, AT_Z); g.rotation.y = Math.PI / 2;   // (its front toward the room, +x)
scene.add(g);
blockers.push(new THREE.Box3(new THREE.Vector3(-RW / 2 - 0.2, 0, AT_Z - SHW / 2 - 0.03), new THREE.Vector3(-RW / 2 + T / 2 + SHD + 0.03, SHH + 0.04, AT_Z + SHW / 2 + 0.03)));

// ---------- the case: two sides, a top, a plinth, the back, the shelves; in the room's wood ----------
// (the wood is pickable too: a tap on the shelf itself, its boards or an empty row, opens it up close: FUN-200)
const wood = (m: THREE.Mesh) => { m.userData.shelfCase = true; pickables.push(m); return m; };
wood(put(g, rb(SHW + 0.04, 0.03, SHD + 0.02, 0.008), timber, 0, SHH + 0.015, SHZ));
wood(put(g, rb(SHW, 0.07, SHD - 0.02, 0.006), timberDark, 0, 0.035, SHZ - 0.01));
for (const s of [-1, 1]) wood(put(g, rb(0.03, SHH, SHD, 0.008), timber, s * (SHW / 2 - 0.015), SHH / 2, SHZ));
wood(put(g, new THREE.BoxGeometry(SHW - 0.04, SHH - 0.07, 0.012), timberDark, 0, SHH / 2 + 0.035, 0.016)).castShadow = false;
for (const y of ROWS.slice(1)) wood(put(g, rb(SHW - 0.05, 0.022, SHD - 0.02, 0.005), timber, 0, y - 0.011, SHZ + 0.005));

// ---------- what's on it: the plates, and their books; done again when either list changes ----------
// ---------- the plates are slates of pale wood (FUN-214; the person: "lets make it wooden block/slate"): its grain up its
// height on every side, the icon inlaid in its face, its name burned in; a few woods, one each by its id ----------
const WOODS = [
  { ground: "#dcbf93", dark: "120,78,40", light: "245,225,190" },   // maple
  { ground: "#e3cca5", dark: "130,95,55", light: "250,236,206" },   // birch
  { ground: "#cfae82", dark: "110,70,36", light: "240,214,172" },   // ash
  { ground: "#d6b48a", dark: "118,74,38", light: "246,222,184" },   // beech
];
const woodOf = (id: string) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return { ...WOODS[h % WOODS.length], seed: h }; };
type Wood = ReturnType<typeof woodOf>;
/** grain up the canvas (along its height), as the slate stands */
function grain(x: CanvasRenderingContext2D, w: number, h: number, wd: Wood, n = 60) {
  x.fillStyle = wd.ground; x.fillRect(0, 0, w, h);
  let r = wd.seed || 1; const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const x0 = rnd() * w, a = 0.05 + rnd() * 0.14;
    x.strokeStyle = rnd() < 0.6 ? `rgba(${wd.dark},${a})` : `rgba(${wd.light},${a + 0.05})`;
    x.lineWidth = (0.6 + rnd() * 2.2) * (w / 256);
    x.beginPath();
    for (let y = -10; y <= h + 10; y += 12) { const xx = x0 + Math.sin(y * 0.011 + i * 1.7) * (2 + rnd() * 3) * (w / 256); if (y === -10) x.moveTo(xx, y); else x.lineTo(xx, y); }
    x.stroke();
  }
}
/** its other sides: the same wood, plain */
function sideOf(wd: Wood) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  grain(c.getContext("2d")!, 64, 256, wd, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0 });
}
/** a name burned into the wood: dark brown, a little scorched at its edges */
function burn(x: CanvasRenderingContext2D, t: string, px: number, py: number) {
  x.save(); x.fillStyle = "rgba(62,34,16,0.9)"; x.shadowColor = "rgba(110,55,20,0.55)"; x.shadowBlur = 5; x.fillText(t, px, py); x.restore();
}
/** where an icon is inlaid: a dark edge cut round it, a light one inside */
function inlayEdge(x: CanvasRenderingContext2D, path: () => void, wpx: number) {
  x.save(); path(); x.strokeStyle = "rgba(70,40,18,0.6)"; x.lineWidth = wpx; x.stroke(); x.restore();
  x.save(); path(); x.clip(); path(); x.strokeStyle = "rgba(255,240,215,0.35)"; x.lineWidth = wpx * 0.6; x.stroke(); x.restore();
}
const on = new THREE.Group(); g.add(on);
let sig = "";
interface Plate { id: string; face: THREE.MeshStandardMaterial; spine: THREE.MeshStandardMaterial; side: THREE.MeshStandardMaterial; mesh: THREE.Mesh; home: THREE.Vector3; out: number; w: number; d: number; take: number; turn: number }
const plates: Plate[] = [];
interface Shelved { id: string; mesh: THREE.Mesh; mats: THREE.MeshStandardMaterial[]; home: THREE.Vector3; out: number; w: number; d: number; take: number; turn: number }
const books: Shelved[] = [];

function clear() {
  gen++;
  for (const p of plates) { const i = pickables.indexOf(p.mesh); if (i >= 0) pickables.splice(i, 1); for (const m of [p.face, p.spine, p.side]) { m.map?.dispose(); m.dispose(); } }
  plates.length = 0;
  for (const b of books) { const i = pickables.indexOf(b.mesh); if (i >= 0) pickables.splice(i, 1); for (const m of new Set([...b.mats, ...(b.mesh.material as THREE.MeshStandardMaterial[])])) { if (m === pagesM) continue; m.map?.dispose(); m.dispose(); } }
  books.length = 0;
  on.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.own) (o as THREE.Mesh).geometry.dispose(); });
  on.clear();
}

/** a plate's face: its icon in the middle, rounded as an app's is, its name under it (or its initial, in the colour its
 *  block would have, when it has no icon) */
function faceOf(it: ShelfItem): THREE.MeshStandardMaterial {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const x = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0 });
  const S = 290, X0 = (512 - S) / 2, Y0 = 48, R = 64, wd = woodOf(it.id);
  const round = () => { x.beginPath(); x.roundRect(X0, Y0, S, S, R); };
  const draw = (img: HTMLImageElement | null) => {
    grain(x, 512, 512, wd, 70);
    x.save(); round(); x.clip();
    if (img) { x.fillStyle = "#fff"; x.fillRect(X0, Y0, S, S); x.drawImage(img, X0, Y0, S, S); }
    else {
      x.fillStyle = "#" + new THREE.Color(colourOfName(it.folder.split("/").filter(Boolean).pop() ?? it.name)).getHexString(); x.fillRect(X0, Y0, S, S);
      x.fillStyle = "rgba(255,255,255,0.94)"; x.font = `600 ${S * 0.56}px ui-rounded, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText([...it.name][0]?.toUpperCase() ?? "?", 256, Y0 + S / 2 + 6);
    }
    x.restore();
    inlayEdge(x, round, 7);
    x.textAlign = "center"; x.textBaseline = "alphabetic";
    let fs = 58; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`;
    while (x.measureText(it.name).width > 450 && fs > 28) { fs -= 2; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`; }
    burn(x, it.name, 256, 440);
    tex.needsUpdate = true;
  };
  draw(null);
  if (it.icon) {
    const img = new Image();
    img.onload = () => draw(img);
    img.src = `/api/shelf/icon?id=${encodeURIComponent(it.id)}&v=${encodeURIComponent(it.folder)}`;
  }
  return m;
}

let lastItems: ShelfItem[] = [], lastBooks: Book[] = [], lastPlay: PlayPlate[] = [];
/** a thing to try from the room's Playground (FUN-262): a plate of its own, lighter until it's been tried */
export type PlayPlate = ShelfItem & { tried: boolean };
/** the lists from the room: plates and books put up again when either changes */
export function setShelf(items: ShelfItem[] | undefined, bookList: Book[] | undefined = lastBooks, playList: PlayPlate[] | undefined = lastPlay) {
  const list = items ?? [], bl = bookList ?? [], pl = playList ?? [];
  const s = JSON.stringify([list.map((i) => [i.id, i.name, i.icon]), bl.map((b) => [b.id, b.title, b.cover ?? 0]), pl.map((i) => [i.id, i.name, i.tried])]);
  if (s === sig) return;
  sig = s; lastItems = list; lastBooks = bl; lastPlay = pl;
  clear();
  // the apps and projects (FUN-205; the person: "lets move the projects to the second top layer, and making it sit like
  // books"): all on the second row from the top, side by side, each a thin plate on its edge, its spine to the room;
  // past what fits, on the row under it; a bookend after the last
  const L = -SHW / 2 + 0.045, R = SHW / 2 - 0.045;
  const free: [number, number, number][] = [];            // [row, from, to]: where books can stand
  const projRows = new Set<number>();
  let k0 = 0;
  for (const row of PLATE_ROWS) {
    if (k0 >= list.length) break;
    projRows.add(row);
    let x = L + 0.01, edge = x;
    while (k0 < list.length && x + PT <= R - BE_W - 0.01) { putPlate(list[k0], x + PT / 2, ROWS[row]); edge = x + PT; x += PT + 0.006; k0++; }
    putBookend(edge, ROWS[row]);                          // (touching the last one)
  }
  // the Playground (FUN-262): its things to try on a row of their own, the second from the bottom, labelled on its edge
  if (pl.length) {
    projRows.add(PLAY_ROW);
    let x = L + 0.01, edge = x;
    for (const it of pl) { if (x + PT > R - BE_W - 0.01) break; putPlate(it, x + PT / 2, ROWS[PLAY_ROW], !it.tried); edge = x + PT; x += PT + 0.006; }
    putBookend(edge, ROWS[PLAY_ROW]);
    putRowLabel("Playground", L + 0.01, ROWS[PLAY_ROW]);
  }
  ROWS.forEach((_, row) => { if (!projRows.has(row)) free.push([row, L, R]); });
  // his books: eye height first, then the rows round it, left to right in the room each row has
  const order = [2, 1, 0, 3, 4];
  free.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]) || a[1] - b[1]);
  let k = 0;
  for (const [row, a, b] of free) {
    const y0 = ROWS[row], room = (row < ROWS.length - 1 ? ROWS[row + 1] - 0.022 : SHH) - y0 - 0.02;
    let x = a;
    while (k < bl.length) {
      const bk = bl[k], h = hashOf(bk.id);
      const w = 0.03 + (h % 17) / 1000, bh = Math.min(room - 0.01, 0.22 + ((h >> 5) % 6) / 100), bd = 0.15 + ((h >> 9) % 4) / 100;
      if (x + w > b) break;
      putBook(bk, x + w / 2, y0, w, bh, bd);
      x += w + 0.003; k++;
    }
    if (k >= bl.length) break;
  }
}
const hashOf = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pagesM = Mt(0xf1ead8, { roughness: 0.9 });
/** a book's page edges (FUN-214; the person: "book having wrong side color for the pages"): cream, fine lines along them,
 *  set in a little from its boards, which show as a thin band of its own colour at each side. On its top, bottom and
 *  fore-edge, whose u runs across its thickness, so one drawing serves all three */
function pageEdges(board: THREE.Color, x: CanvasRenderingContext2D, w: number, h: number) {
  const b = Math.max(2, Math.round(w * 0.07)), hex = "#" + board.getHexString();
  x.fillStyle = "#efe6d1"; x.fillRect(0, 0, w, h);
  let r = 7; const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = b; i < w - b; i += 1 + Math.floor(rnd() * 2)) { x.fillStyle = rnd() < 0.5 ? `rgba(120,100,70,${0.06 + rnd() * 0.12})` : `rgba(255,255,250,${0.2 + rnd() * 0.3})`; x.fillRect(i, 0, 1, h); }
  // (the pages set in: a soft shade where they meet the boards)
  for (const [x0, dir] of [[b, 1], [w - b, -1]] as const) {
    const gr = x.createLinearGradient(x0, 0, x0 + dir * b * 1.6, 0); gr.addColorStop(0, "rgba(60,45,25,0.35)"); gr.addColorStop(1, "rgba(60,45,25,0)");
    x.fillStyle = gr; x.fillRect(Math.min(x0, x0 + dir * b * 1.6), 0, b * 1.6, h);
  }
  x.fillStyle = hex; x.fillRect(0, 0, b, h); x.fillRect(w - b, 0, b, h);
}
/** one book: its spine toward the room (+z) with its title down it, its cover on its side (+x), shown when it turns */
function putBook(bk: Book, x: number, y0: number, w: number, h: number, d: number) {
  const spineC = document.createElement("canvas"); spineC.width = 96; spineC.height = 640;
  const spine = new THREE.CanvasTexture(spineC); spine.colorSpace = THREE.SRGBColorSpace; spine.anisotropy = 4;
  const coverC = document.createElement("canvas"); coverC.width = 512; coverC.height = 768;   // (twice: held up close, it reads: FUN-214)
  const cover = new THREE.CanvasTexture(coverC); cover.colorSpace = THREE.SRGBColorSpace; cover.anisotropy = 4;
  const spineM = new THREE.MeshStandardMaterial({ map: spine, roughness: 0.7 }), coverM = new THREE.MeshStandardMaterial({ map: cover, roughness: 0.6 });
  const backM = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  // its back cover, for when it's taken out and turned (FUN-214): its colour, its title and author, your line on it
  const backC = document.createElement("canvas"); backC.width = 512; backC.height = 768;
  const backT = new THREE.CanvasTexture(backC); backT.colorSpace = THREE.SRGBColorSpace; backT.anisotropy = 4;
  const backCoverM = new THREE.MeshStandardMaterial({ map: backT, roughness: 0.7 });
  const edgeC = document.createElement("canvas"); edgeC.width = 128; edgeC.height = 64;
  const edgeT = new THREE.CanvasTexture(edgeC); edgeT.colorSpace = THREE.SRGBColorSpace;
  const edgeM = new THREE.MeshStandardMaterial({ map: edgeT, roughness: 0.88 });
  const paint = (img: HTMLImageElement | null) => {
    const col = img ? averageOf(img) : new THREE.Color(colourOfName(bk.title)).multiplyScalar(0.8);
    const css = "#" + col.getHexString(), light = col.r * 0.3 + col.g * 0.59 + col.b * 0.11 > 0.55;
    // the spine: its colour, its title (and who wrote it) down it, as a spine reads
    const sx = spineC.getContext("2d")!;
    sx.fillStyle = css; sx.fillRect(0, 0, 96, 640);
    sx.fillStyle = light ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.14)"; sx.fillRect(0, 34, 96, 4); sx.fillRect(0, 602, 96, 4);
    sx.save(); sx.translate(48, 320); sx.rotate(Math.PI / 2);
    sx.fillStyle = light ? "#231f1a" : "#f6f1e7"; sx.textAlign = "center"; sx.textBaseline = "middle";
    // (in the middle both ways, FUN-203; a long one smaller, then in two lines, then cut short)
    let fs = 40; const t = bk.title; sx.font = `600 ${fs}px Georgia, "Songti TC", serif`;
    while (sx.measureText(t).width > 520 && fs > 24) { fs -= 2; sx.font = `600 ${fs}px Georgia, "Songti TC", serif`; }
    let lines = [t];
    if (sx.measureText(t).width > 540) {
      const sp = [...t.matchAll(/\s/g)].map((m) => m.index!).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))[0];
      if (sp !== undefined) lines = [t.slice(0, sp), t.slice(sp + 1)];
      fs = 30; sx.font = `600 ${fs}px Georgia, "Songti TC", serif`;
      while (lines.some((l) => sx.measureText(l).width > 540) && fs > 20) { fs -= 2; sx.font = `600 ${fs}px Georgia, "Songti TC", serif`; }
      lines = lines.map((l) => (sx.measureText(l).width > 560 ? l.slice(0, 24) + "…" : l));
    }
    lines.forEach((l, i) => sx.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.1));
    sx.restore(); spine.needsUpdate = true;
    // its cover: the picture, or its colour with its title on it
    const cx = coverC.getContext("2d")!; cx.setTransform(2, 0, 0, 2, 0, 0);
    if (img) cx.drawImage(img, 0, 0, 256, 384);
    else {
      cx.fillStyle = css; cx.fillRect(0, 0, 256, 384);
      cx.fillStyle = light ? "#231f1a" : "#f6f1e7"; cx.textAlign = "center"; cx.font = `600 26px Georgia, "Songti TC", serif`;
      wrap(cx, bk.title, 128, 120, 220, 32);
      cx.font = `400 18px Georgia, serif`; cx.fillText(bk.author, 128, 330);
    }
    cover.needsUpdate = true;
    backM.color.copy(col);
    pageEdges(col, edgeC.getContext("2d")!, edgeC.width, edgeC.height); edgeT.needsUpdate = true;
    const bx = backC.getContext("2d")!; bx.setTransform(2, 0, 0, 2, 0, 0); const ink = light ? "#231f1a" : "#f6f1e7";
    bx.fillStyle = css; bx.fillRect(0, 0, 256, 384);
    bx.fillStyle = light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.07)"; bx.fillRect(14, 14, 228, 356);
    bx.fillStyle = ink; bx.textAlign = "center";
    bx.font = `600 19px Georgia, "Songti TC", serif`; wrap(bx, bk.title, 128, 52, 210, 23);
    if (bk.author) { bx.font = `italic 400 15px Georgia, serif`; bx.fillText(bk.author, 128, 128); }
    if (bk.line) { bx.font = `400 15px Georgia, "Songti TC", serif`; bx.globalAlpha = 0.92; wrap(bx, `“${bk.line}”`, 128, 176, 200, 21); bx.globalAlpha = 1; }
    if (bk.isbn) { bx.font = `400 11px ui-monospace, Menlo, monospace`; bx.globalAlpha = 0.75; bx.fillText(`ISBN ${bk.isbn}`, 128, 352); bx.globalAlpha = 1; }
    backT.needsUpdate = true;
  };
  paint(null);
  if (bk.cover) { const img = new Image(); img.onload = () => paint(img); img.src = `/api/cover/${bk.cover}`; }
  // (a box's faces: +x, -x, +y, -y, +z, -z)
  const mats = [coverM, backCoverM, edgeM, edgeM, spineM, edgeM];   // (top, bottom and fore-edge: its pages)
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  const home = new THREE.Vector3(x, y0 + h / 2 + 0.001, SHZ + SHD / 2 - d / 2 - 0.02);
  mesh.position.copy(home);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = bk.id !== held;
  mesh.userData.book = bk.id; mesh.userData.own = true;
  on.add(mesh); pickables.push(mesh);
  books.push({ id: bk.id, mesh, mats: [coverM, backM, spineM], home, out: 0, w, d, take: 0, turn: 0 });
}
// ---------- an app or project, spine out (FUN-205) ----------
// A thin plate, Mac-mini-like, on its edge: its narrow side to the room in its own colour, a small icon at the top and
// its name down it (in the middle, as the books' are, FUN-203); its face, the icon and the name, on its side (+x), shown
// when it turns, as a book shows its cover
const PT = 0.045, PH = 0.21, PDP = 0.2;                  // its thickness (the spine), height, depth
const BE_W = 0.03;                                       // the bookend
const PLATE_ROWS = [3, 2];                               // the second row from the top; then the one under it
const PLAY_ROW = 1;                                      // the Playground's: the second from the bottom (FUN-262)
/** a row's name, painted small on the front edge of its board, as a label on a drawer */
function putRowLabel(text: string, x: number, y0: number) {
  const W = 512, H = 64, c = document.createElement("canvas"); c.width = W; c.height = H;
  const cx = c.getContext("2d")!;
  cx.font = "600 40px system-ui, -apple-system, sans-serif"; cx.textBaseline = "middle";
  const tw = Math.min(W - 20, cx.measureText(text).width + 28);
  cx.fillStyle = "rgba(246, 239, 226, 0.92)"; cx.beginPath(); cx.roundRect(0, 6, tw, H - 12, 10); cx.fill();
  cx.fillStyle = "#5a4630"; cx.fillText(text, 14, H / 2 + 1);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const w = 0.2, h = w * H / W;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7 }));
  m.position.set(x + w / 2, y0 - 0.012, SHZ + SHD / 2 + 0.002);
  m.userData.own = true; m.castShadow = false;
  on.add(m);
}
const bookendM = Mt(0xc9a466, { roughness: 0.42, metalness: 0.3 });          // (brass)
function putBookend(x: number, y0: number) {
  const z = SHZ + SHD / 2 - 0.02 - 0.06;
  const up = put(on, rb(0.005, 0.13, 0.1, 0.002, 1), bookendM, x + 0.0028, y0 + 0.065, z);
  const foot = put(on, rb(0.08, 0.004, 0.1, 0.0015, 1), bookendM, x + 0.0405, y0 + 0.002, z);
  for (const m of [up, foot]) { m.userData.own = true; m.castShadow = false; }
}
function spineOf(it: ShelfItem): THREE.MeshStandardMaterial {
  const W = 128, H = 600;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0 });
  const wd = woodOf(it.id);
  const draw = (img: HTMLImageElement | null) => {
    grain(x, W, H, wd, 30);
    // the icon, small, at the top, inlaid (rounded as an app's is); or its initial on its colour
    const S = 100, X0 = (W - S) / 2, Y0 = 16;            // (as wide as the spine lets it be, to read at its size)
    const round = () => { x.beginPath(); x.roundRect(X0, Y0, S, S, 22); };
    x.save(); round(); x.clip();
    if (img) { x.fillStyle = "#fff"; x.fillRect(X0, Y0, S, S); x.drawImage(img, X0, Y0, S, S); }
    else { x.fillStyle = "#" + new THREE.Color(colourOfName(it.folder.split("/").filter(Boolean).pop() ?? it.name)).getHexString(); x.fillRect(X0, Y0, S, S); x.fillStyle = "#f6f1e7"; x.font = `600 56px ui-rounded, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText([...it.name][0]?.toUpperCase() ?? "?", W / 2, Y0 + S / 2 + 3); }
    x.restore();
    inlayEdge(x, round, 5);
    // its name down it, in the middle of what's left, across and along; a long one smaller, then in two lines
    x.save(); x.translate(W / 2, (Y0 + S + H) / 2 + 4); x.rotate(Math.PI / 2);
    x.textAlign = "center"; x.textBaseline = "middle";      // (burned in)
    const room = H - (Y0 + S) - 40, t = it.name;
    let fs = 48; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`;
    while (x.measureText(t).width > room && fs > 28) { fs -= 2; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`; }
    let lines = [t];
    if (x.measureText(t).width > room) {
      const sp = [...t.matchAll(/\s/g)].map((mm) => mm.index!).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))[0];
      if (sp !== undefined) lines = [t.slice(0, sp), t.slice(sp + 1)];
      fs = 36; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`;
      while (lines.some((l) => x.measureText(l).width > room) && fs > 22) { fs -= 2; x.font = `600 ${fs}px system-ui, -apple-system, sans-serif`; }
    }
    lines.forEach((l, i) => burn(x, l, 0, (i - (lines.length - 1) / 2) * fs * 1.1));
    x.restore();
    tex.needsUpdate = true;
  };
  draw(null);
  if (it.icon) { const img = new Image(); img.onload = () => draw(img); img.src = `/api/shelf/icon?id=${encodeURIComponent(it.id)}&v=${encodeURIComponent(it.folder)}`; }
  return m;
}
function putPlate(it: ShelfItem, x: number, y0: number, light = false) {
  const face = faceOf(it), spine = spineOf(it), side = sideOf(woodOf(it.id));
  // (one from the Playground not tried yet: lighter, a little see-through, not yet yours: FUN-262)
  if (light) for (const m of [face, spine, side]) { m.transparent = true; m.opacity = 0.62; m.emissive = new THREE.Color(0xf3e6cc); m.emissiveIntensity = 0.22; }
  // (a box's faces: +x, -x, +y, -y, +z, -z): its face on its side, its spine to the room
  // (its face, its cover, on both its sides)
  // (its cover on both broad sides, always: a gap in the row, as when its neighbour is taken out, shows one, FUN-214)
  const mesh = new THREE.Mesh(rb(PT, PH, PDP, 0.006, 3), [face, face, side, side, spine, side]);
  const home = new THREE.Vector3(x, y0 + PH / 2 + 0.002, SHZ + SHD / 2 - PDP / 2 - 0.02);
  mesh.position.copy(home);
  mesh.castShadow = false; mesh.receiveShadow = true;    // (no shadow of its own: FUN-200)
  mesh.userData.shelf = it.id; mesh.userData.own = true;
  on.add(mesh); pickables.push(mesh);
  plates.push({ id: it.id, face, spine, side, mesh, home, out: 0, w: PT, d: PDP, take: 0, turn: 0 });
}
function wrap(cx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(/(\s+)/); let line = "", yy = y, n = 0;
  for (const wd of [...words, " "]) {
    if (cx.measureText(line + wd).width > max && line.trim()) { cx.fillText(line.trim(), x, yy); yy += lh; line = ""; if (++n >= 5) return; }
    line += wd;
  }
  if (line.trim()) cx.fillText(line.trim(), x, yy);
}
/** a cover's colour, for its spine: its pixels averaged (a little darker, as cloth is) */
function averageOf(img: HTMLImageElement): THREE.Color {
  const c = document.createElement("canvas"); c.width = c.height = 12;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 12, 12);
  let r = 0, g2 = 0, b = 0;
  try { const d = x.getImageData(0, 0, 12, 12).data; for (let i = 0; i < d.length; i += 4) { r += d[i]; g2 += d[i + 1]; b += d[i + 2]; } } catch { return new THREE.Color(0x7a4a3a); }
  const n = (d: number) => (d / 144 / 255) * 0.88;
  return new THREE.Color().setRGB(n(r), n(g2), n(b), THREE.SRGBColorSpace);
}

// pointed at: a book (or an app's plate, FUN-205) slides out and turns its cover (its face) to the room; let go, it
// goes back
let pointed: string | null = null, pointedPlate: string | null = null;
export function pointAtBook(id: string | null) { pointed = id; }
export function pointAtPlate(id: string | null) { pointedPlate = id; }
export function stepShelf(dt: number) {
  for (const b of [...books, ...plates]) {
    // taken out (FUN-214): toward you, turned to face you, larger; put back, the way it came
    const mine = taken && taken.id === b.id && taken.plate === "spine" in b;
    const tw = mine ? 1 : 0, rw = mine && taken!.back ? 1 : 0;
    if (b.take !== tw || b.turn !== rw || (mine && b.take < 1)) {
      b.take += (tw - b.take) * Math.min(1, dt * 7); if (Math.abs(b.take - tw) < 0.002) b.take = tw;
      b.turn += (rw - b.turn) * Math.min(1, dt * 6); if (Math.abs(b.turn - rw) < 0.002) b.turn = rw;
      if (b.take > 0 || tw) {
        const e = b.take * b.take * (3 - 2 * b.take), hold = HELD_AT;
        // (out of the row first, then over to where it's held, so it doesn't go through its neighbours)
        const outZ = b.home.z + Math.min(1, e * 2.2) * (b.d * 0.6 + 0.05), k2 = Math.max(0, (e - 0.3) / 0.7);
        b.mesh.position.set(b.home.x + (hold.x - b.home.x) * k2, b.home.y + (hold.y - b.home.y) * k2, outZ + (hold.z - outZ) * k2);
        b.mesh.rotation.y = -e * (Math.PI / 2) - b.turn * Math.PI;      // (its cover, its face; then round to its back)
        b.mesh.rotation.x = Math.sin(b.turn * Math.PI) * 0.06;
        b.mesh.scale.setScalar(1 + (("spine" in b ? 1.75 : 1.6) - 1) * e);
        b.out = 0;
        continue;
      }
      // (home again: as it stood)
      b.turn = 0; b.mesh.scale.setScalar(1); b.mesh.rotation.set(0, 0, 0); b.mesh.position.copy(b.home);
    }
    // (the one taken out is held, not pointed at: pointing at it as it's held had slid it back toward the row, still
    // large and unturned, through the board, FUN-214; the person: "there is a weird middle state")
    if (mine) continue;
    const want = b.id === ("spine" in b ? pointedPlate : pointed) ? 1 : 0;
    if (Math.abs(b.out - want) < 0.001) {
      // (neither held nor pointed at: as it stands in the row, whatever came before, FUN-214)
      if (!want && b.take === 0 && (b.mesh.scale.x !== 1 || b.mesh.rotation.y !== 0 || !b.mesh.position.equals(b.home))) {
        b.out = 0; b.turn = 0; b.mesh.scale.setScalar(1); b.mesh.rotation.set(0, 0, 0); b.mesh.position.copy(b.home);
      }
      continue;
    }
    b.out += (want - b.out) * Math.min(1, dt * 9);
    if (Math.abs(b.out - want) < 0.002) b.out = want;
    const e = b.out * b.out * (3 - 2 * b.out);
    // (turned, it is as wide as it was deep: toward the middle, so the end of a row doesn't go into the side)
    b.mesh.position.set(b.home.x + Math.sign(-b.home.x || 1) * e * Math.max(0, b.d / 2 - b.w / 2), b.home.y + e * 0.01, b.home.z + e * (b.d * 0.55 + 0.06));
    b.mesh.rotation.set(0, -e * (Math.PI / 2), 0); b.mesh.scale.setScalar(1);
  }
}
// ---------- taken out and turned to face you (FUN-214; the person: "book and project should take out and flip") ----------
// One thing at a time: a book shows its cover, then (another tap) its back; a plate its face. It's held in front of the
// shelf, a little left of its middle, at a size to read, while the camera comes close (views.ts lookAtShelf).
const HELD_AT = new THREE.Vector3(-0.14, 1.05, SHZ + SHD / 2 + 0.3);
let taken: { id: string; plate: boolean; back: boolean } | null = null;
/** what's taken out, if anything */
export const takenOut = () => taken;
/** take one out (a book or a plate), turn it round (back: true), or put it back (null) */
export function takeOut(t: { id: string; plate: boolean; back?: boolean } | null) {
  taken = t ? { id: t.id, plate: t.plate, back: !!t.back && !t.plate } : null;
  if (t) { pointed = null; pointedPlate = null; }
}
const tmp = new THREE.Vector3();
/** where to look from, up close: the shelf's middle at eye height, or what's taken out (with room on its right for its
 *  card); the way the shelf faces, as a camera yaw */
export function shelfLook(out: THREE.Vector3): { at: THREE.Vector3; face: number; d: number; w: number } {
  g.updateWorldMatrix(true, false);
  if (taken) g.localToWorld(out.copy(HELD_AT).add(tmp.set(0.2, 0.02, 0)));
  else g.localToWorld(out.set(0, 0.98, SHZ + SHD / 2 + 0.05));
  return { at: out, face: g.rotation.y, d: taken ? 0.95 : 1.5, w: taken ? 0.75 : SHW + 0.2 };   // (w: what must be seen across)   // (its front, local +z, faces the room)
}
/** a plate, by its id, for its card's place on the screen */
export const plateOf = (id: string) => plates.find((p) => p.id === id)?.mesh ?? null;
/** a book, by its id, for its card's place on the screen */
export const bookOf = (id: string) => books.find((b) => b.id === id)?.mesh ?? null;

// ---------- a book taken down to read (FUN-202) ----------
// While you hold one, its place on the shelf is empty; in your hands it is the same book (its cover, its back, its
// spine), made of two halves on a hinge at the spine, so it can be opened: shut to carry, open to read. Its pages have
// lines of print on them.
/** where you stand to reach the shelf: a step out from its front */
export const SHELF_FRONT_X = -RW / 2 + T / 2 + SHD + 0.01;
let held: string | null = null, gen = 0;
const pageM = (() => {
  const c = document.createElement("canvas"); c.width = 128; c.height = 192;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f3ecdb"; x.fillRect(0, 0, 128, 192);
  x.fillStyle = "rgba(60,50,40,0.28)";
  for (let y = 18; y < 176; y += 7) { const w = y > 168 || (y - 18) % 49 === 42 ? 40 + ((y * 7) % 40) : 96; x.fillRect(16, y, w, 2.2); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
})();
/** a book in your hands: in its own frame the spine runs up y at the origin, the halves go out along +z from it and
 *  turn apart about the spine (the right half toward +x, its outside the cover) */
export interface Held { id: string; gen: number; g: THREE.Group; halves: [THREE.Group, THREE.Group]; w: number; h: number; d: number }
let heldObj: Held | null = null;
/** take a book down (its place goes empty), or put it back (null) */
export function holdBook(id: string | null) {
  held = id;
  for (const b of books) b.mesh.visible = b.id !== held;
}
/** the book you hold, as a thing to hold (made again if the shelf was) */
export function heldBook(): Held | null {
  if (heldObj && (heldObj.id !== held || heldObj.gen !== gen)) {
    heldObj.g.removeFromParent();
    heldObj.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    heldObj = null;
  }
  if (!held || heldObj) return heldObj;
  const b = books.find((v) => v.id === held);
  if (!b) return null;
  const [coverM, backM, spineM] = b.mats, mesh = b.mesh.geometry as THREE.BoxGeometry;
  const { width: w, height: h, depth: d } = mesh.parameters, t = w / 2;
  const g = new THREE.Group(), halves: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); g.add(piv); halves.push(piv);
    // (a box's faces: +x, -x, +y, -y, +z, -z): outside the cover (right) or its back (left); inside a page
    const out = s > 0 ? coverM : backM, edge = pagesM as THREE.MeshStandardMaterial;
    const mats = s > 0 ? [out, pageM, edge, edge, edge, spineM] : [pageM, out, edge, edge, edge, spineM];
    const half = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), mats);
    half.position.set((s * t) / 2, 0, d / 2); half.castShadow = true;
    piv.add(half);
  }
  heldObj = { id: held, gen, g, halves: halves as [THREE.Group, THREE.Group], w, h, d };
  return heldObj;
}
/** where a book stands on the shelf, in the room (null: no such book) */
export function bookHome(id: string, v: THREE.Vector3): THREE.Vector3 | null {
  const b = books.find((x) => x.id === id);
  if (!b) return null;
  on.updateWorldMatrix(true, false);
  return on.localToWorld(v.copy(b.home));
}
