// Sessions as felt blocks on the desk, and the tray of those not placed yet.
//
// - A block is felt with a cutout in its front, the screen showing through. On it, a thick ring in the block's colour and a
//   small amber dot above it (FUN-227; the person picked it on a /try/ page: "how about the think ring with dot on top" …
//   "thats it!!"). The ring is its body, flat and solid with a soft shadow; the dot does the acting, amber in every
//   colour, as the room's mark: idle, it rests on top, breathing; busy, it orbits the ring with a faint trail; waiting
//   on you, it glows and hops, the screen's edges amber; asleep, it sinks into the ring's middle and all dims, a z by
//   it; just finished, it pops up once with a small ring of light and settles. Held still with reduced motion. A mark
//   set in its card takes the screen instead. The main session has them too, at its size (it had a spark till 12-15). The project's icon is on the tag.
//   (Its icon was on the screen for a while, then the screen showed the state round it; the busy band read as a glitch.)
// - The status is the diffused button on top, readable from the chair (FUN-184; the person, 12-13: "the state of the
//   session is not that clear yet"; busy and idle had both looked like a plain cream disc): unlit and a shade greyer
//   when idle; lit gold and breathing slowly while busy; amber and blinking when it waits for you, which a session can
//   also say of itself (`wohn doing --waiting`). With reduced motion asked for, it holds still.
// - What it says it's doing (`wohn doing`, FUN-181) is a short line over its name tag.
// - A session that is still an interactive one in a Rex pane (Wohn can message it and read it, not hold it) is paler
//   felt, with a cord off the desk, as if plugged in somewhere else (the person: "Both").
// - The main session, Wohn's own, is a bigger, softer block by your right hand.
import * as THREE from "three";
import { scene, camera, box, canvasTex, felt } from "./kit.ts";
import { TOP, CZ, DZ } from "./room.ts";
import { messaged, type Session, type Status } from "../api.ts";
import { colorOf } from "./look.ts";
import { projIcon, saysProject, projSig } from "../ui/projicon.ts";
import { settle, blockR, type Disc } from "../desk.ts";
import { behindMe, behindMyHead } from "./me.ts";

export const BW = 0.13, BH = 0.1, BD = 0.11;
const SW = 0.088, SH = 0.06, BR = 0.02;
export { colourOfName } from "./look.ts";
// ---------- the screen (drawn at twice its old size, so a mark is crisp up close) ----------
const SCR_W = 512, SCR_H = 352;
/** what the screen shows, drawn again only when that changes */
function paintScreen(b: Block) {
  const s = b.s;
  // (the room's agent too has the ring and the dot, its spark gone: the person, "the screen of yours also should be our
  // circle-dot"; a mark set in its card still takes the screen)
  const mark = s.look?.mark ? s.look.mark : undefined;
  const sl = s.statusline && s.statusline.level !== "ok" ? s.statusline : null;
  const key = [mark ?? "", colorOf(s), s.status === "asleep", sl ? `${sl.level}${Math.round(sl.pct / 5)}` : ""].join("|");
  if (key === b.scrKey) return;
  b.scrKey = key;
  const g = b.scrCanvas.getContext("2d")!, w = SCR_W, h = SCR_H, cx = w / 2, cy = h / 2 - 4;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
  if (mark === null) {      // a spark for the room's agent: a stand-in glyph, not Anthropic's logo
    g.save(); g.translate(cx, h / 2); g.fillStyle = "#c96442";
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.ellipse(0, -68, 14, 60, 0, 0, 7); g.fill(); }
    g.restore();
  } else if (mark) {
    g.fillStyle = "#" + new THREE.Color(colorOf(s)).getHexString(); g.textAlign = "center"; g.textBaseline = "middle";
    // (a letter or two, or an emoji: as big as fits, FUN-218)
    g.font = `600 ${[...mark].length > 1 ? 168 : 220}px -apple-system, "Apple Color Emoji", "Hiragino Sans", "Helvetica Neue", sans-serif`;
    g.fillText(mark, cx, h / 2 + 12);
  }
  // (with no mark, the screen is the ring and the dot: meshes over it, made in ringDot)
  if (s.status === "asleep") {
    // (asleep: a small z, up in its corner; the screen itself dims, in stepBlocks)
    g.fillStyle = "rgba(70, 64, 58, 0.55)"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = '600 46px -apple-system, "Helvetica Neue", sans-serif'; g.fillText("z", w * 0.74, h * 0.3);
    g.font = '600 32px -apple-system, "Helvetica Neue", sans-serif'; g.fillText("z", w * 0.7, h * 0.38);
  }
  // (its context filling up, by the person's status line: a thin gauge along the screen's foot, amber from half, red
  // near full; nothing while there's room, FUN-219)
  if (sl) {
    const c = sl.level === "red" ? "#d0402f" : "#d89a2a", x0 = 36, x1 = w - 36, y = h - 40;
    g.fillStyle = "rgba(40, 30, 20, 0.12)"; g.beginPath(); g.roundRect(x0, y, x1 - x0, 18, 9); g.fill();
    g.fillStyle = c; g.beginPath(); g.roundRect(x0, y, Math.max(18, (x1 - x0) * Math.min(1, sl.pct / 100)), 18, 9); g.fill();
  }
  b.scrTex.needsUpdate = true;
}
// ---------- the ring and the dot (FUN-227): flat shapes just over the screen, crisp at any distance, moved each frame ----------
// Laid out as on the /try/ page, in its 240 × 164 screen units, to plane units: P(x, y) is where a point of that screen is.
const PX = SW / 240, P = (x: number, y: number) => new THREE.Vector2((x - 120) * PX, (82 - y) * PX);
const RD = { R: 32.5, TH: 17, cx: 120, cy: 92.5, top: 38.5, dot: 8.5, orbit: 54, shadowY: 140 };
const SCR_LIGHT = new THREE.Color(0xfff6ea).multiplyScalar(0.6);   // (as the screen's own white shows: so the ring reads as drawn on it)
const DOT_C = new THREE.Color(0xe49a2c), CREAM = new THREE.Color(0xf4eee4);
const glowTex = canvasTex(64, 64, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const TRAIL = 16, TRAIL_ARC = 1.3, DONE_MS = 1600;
interface RingDot { root: THREE.Group; ring: THREE.Mesh; shade: THREE.Mesh; dot: THREE.Mesh; glow: THREE.Mesh; orbit: THREE.Group; trail: THREE.Mesh[]; light: THREE.Mesh }
function ringDot(g: THREE.Group): RingDot {
  const root = new THREE.Group(); root.position.set(0, BH / 2 + 0.004, BD / 2 + 0.0047); g.add(root);
  let order = 3;
  const flat = (geo: THREE.BufferGeometry, opacity = 1, map?: THREE.Texture) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, map }));
    m.renderOrder = order++; return m;
  };
  const c = P(RD.cx, RD.cy);
  const shade = flat(new THREE.CircleGeometry(1, 40), 0.1); shade.scale.set(41.5 * PX, 5.2 * PX, 1);
  const sp = P(RD.cx, RD.shadowY); shade.position.set(sp.x, sp.y, 0); (shade.material as THREE.MeshBasicMaterial).color.set(0x281c12);
  const ring = flat(new THREE.RingGeometry((RD.R - RD.TH / 2) * PX, (RD.R + RD.TH / 2) * PX, 72)); ring.position.set(c.x, c.y, 0.00002);
  const orbit = new THREE.Group(); orbit.position.set(c.x, c.y, 0.00004);
  const trail: THREE.Mesh[] = [];
  for (let i = 0; i < TRAIL; i++) {
    const m = flat(new THREE.RingGeometry((RD.orbit - 2.6) * PX, (RD.orbit + 2.6) * PX, 4, 1, (i * TRAIL_ARC) / TRAIL, TRAIL_ARC / TRAIL + 0.01), 0.35 * (1 - i / TRAIL));
    (m.material as THREE.MeshBasicMaterial).color.copy(DOT_C).multiply(SCR_LIGHT); orbit.add(m); trail.push(m);
  }
  const glow = flat(new THREE.PlaneGeometry(1, 1), 0, glowTex); glow.position.z = 0.00006;
  (glow.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.69, 0.27);
  const dot = flat(new THREE.CircleGeometry(RD.dot * PX, 32)); dot.position.z = 0.00008;
  (dot.material as THREE.MeshBasicMaterial).color.copy(DOT_C).multiply(SCR_LIGHT);
  const light = flat(new THREE.RingGeometry(0.88, 1, 48), 0); light.position.z = 0.0001;
  (light.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.69, 0.27);
  root.add(shade, ring, orbit, glow, dot, light);
  return { root, ring, shade, dot, glow, orbit, trail, light };
}
const wave = (t: number, p: number) => Math.sin((2 * Math.PI * t) / p);
const easeIO = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
/** where the ring and the dot are this frame, by its state (the /try/ page's, the same numbers) */
function stepRingDot(b: Block, st: Status, t: number, dim: number) {
  const r = b.rd, s = b.s;
  r.root.visible = !s.look?.mark;
  if (!r.root.visible) return;
  const hold = still.matches, asleep = s.status === "asleep";
  // the ring: the block's colour, as if drawn on the screen; asleep, paler, and it dims with the screen
  const rm = r.ring.material as THREE.MeshBasicMaterial;
  rm.color.set(colorOf(s)); if (asleep) rm.color.lerp(CREAM, 0.38);
  rm.color.multiply(SCR_LIGHT).multiplyScalar(dim);
  (r.dot.material as THREE.MeshBasicMaterial).color.copy(DOT_C).multiply(SCR_LIGHT).multiplyScalar(dim);
  const dm = r.dot.material as THREE.MeshBasicMaterial, gm = r.glow.material as THREE.MeshBasicMaterial, lm = r.light.material as THREE.MeshBasicMaterial;
  let x = RD.cx, y = RD.top, sc = 1, op = 1, glow = 0, light = 0, lightR = 0, lightY = RD.top;
  r.orbit.visible = st === "busy";
  const since = b.doneAt ? performance.now() - b.doneAt : Infinity;
  if (since < DONE_MS + 600 && st === "idle") {
    // just finished: it pops up once, a small ring of light spreading from it, and settles on top
    const p = hold ? 0.16 : (since / DONE_MS) * 0.5;
    const up = p < 0.16 ? Math.sin((Math.PI / 2) * (p / 0.16)) : p < 0.42 ? 1 - easeIO((p - 0.16) / 0.26) : 0;
    y = RD.top - 28.6 * (hold ? 1 : up); glow = up * 0.6;
    if (hold || (p > 0.12 && p < 0.5)) { const q = hold ? 0.45 : (p - 0.12) / 0.38; light = 0.8 * (1 - q); lightR = (10.4 + 20.8 * q); lightY = RD.top - 28.6 * (hold ? 1 : Math.max(up, 0.3)); }
  } else if (st === "busy") {
    const a = (hold ? 0 : (t / 2.4) * 2 * Math.PI) - Math.PI / 2;
    r.orbit.rotation.z = -a;
    x = RD.cx + RD.orbit * Math.cos(a); y = RD.cy + RD.orbit * Math.sin(a);
    for (const m of r.trail) (m.material as THREE.MeshBasicMaterial).color.copy(DOT_C).multiply(SCR_LIGHT).multiplyScalar(dim);
  } else if (st === "waiting") {
    const h = hold ? 0.5 : Math.abs(Math.sin((Math.PI * t) / 1.5));
    y = RD.top - 11.7 * h; sc = 1 + 0.14 * h; glow = hold ? 0.8 : 0.55 + 0.45 * h;
  } else if (asleep) {
    y = RD.cy + (hold ? 0 : 1 * wave(t, 4.2)); sc = 0.85; op = 0.55;
  } else {
    sc = 1 + (hold ? 0 : 0.06 * wave(t, 4.2)); op = hold ? 1 : 0.88 + 0.12 * (0.5 + 0.5 * wave(t, 4.2));
  }
  const at = P(x, y);
  r.dot.position.x = at.x; r.dot.position.y = at.y; r.dot.scale.setScalar(sc); dm.opacity = op;
  r.glow.visible = glow > 0.01; gm.opacity = 0.55 * glow;
  r.glow.position.x = at.x; r.glow.position.y = at.y; r.glow.scale.setScalar(RD.dot * 8 * sc * PX);
  r.light.visible = light > 0.01; lm.opacity = light;
  const lp = P(RD.cx, lightY); r.light.position.x = lp.x; r.light.position.y = lp.y; r.light.scale.setScalar(lightR * PX);
}
// waiting: an amber glow at the screen's edges, clear in the middle
const edgeTex = canvasTex(128, 88, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const d = Math.min(i + 0.5, w - i - 0.5, j + 0.5, h - j - 0.5) / (h * 0.34);
    img.data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - d) ** 1.6)], (j * w + i) * 4);
  }
  g.putImageData(img, 0, 0);
});
const diffuse = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, "#ffffff"); r.addColorStop(0.55, "#d8d8d8"); r.addColorStop(1, "#6a6a6a");
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
// Where a block meets the desk, a soft dark footprint (the person, 12-13: the main block looked as if it floated). The
// sun's shadow can't give it: its normalBias pushes the shadow off the contact, and the main block's soft, rounded
// bottom leaves a gap of light under its edge. The texture fades from a rounded rect the block's size outwards.
const FOOT = { w: BW * 1.3, d: BD * 1.36 };
const footTex = canvasTex(128, 128, (g, w, h) => {
  const img = g.createImageData(w, h);
  const hx = (BW / 2) / FOOT.w * w, hz = (BD / 2) / FOOT.d * h, r = 0.25 * Math.min(hx, hz), fade = Math.min(w / 2 - hx, h / 2 - hz);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const qx = Math.max(Math.abs(i + 0.5 - w / 2) - (hx - r), 0), qz = Math.max(Math.abs(j + 0.5 - h / 2) - (hz - r), 0);
    const d = Math.hypot(qx, qz) - r;                      // distance outside the block's footprint, in pixels
    const t = Math.min(1, Math.max(0, d / fade));
    // (solid under the block, and a shorter fade: FUN-215)
    const a = d < 0 ? 1 : (1 - t) * (1 - t);   // darkest at the rim, fading out
    img.data.set([0, 0, 0, Math.round(255 * a)], (j * w + i) * 4);
  }
  g.putImageData(img, 0, 0);
});
footTex.colorSpace = THREE.NoColorSpace;
const footGeo = new THREE.PlaneGeometry(FOOT.w, FOOT.d).rotateX(-Math.PI / 2);
const cordMat = new THREE.MeshStandardMaterial({ color: 0x3b3632, roughness: 1 });
const WARM = new THREE.Color(0xffb84a), AMBER = new THREE.Color(0xff6a10);
const WANT: Record<Status, [number, THREE.Color]> = { idle: [0, WARM], busy: [0.75, WARM], waiting: [1, AMBER], asleep: [0, WARM] };
// asleep (FUN-206): its felt a shade greyer, its button unlit, a small z by its name; waking, the button pulses
const SLEEP = new THREE.Color(0x9a948b);
// unlit, the button is a quiet grey-cream; lit, its own colour goes dark so the light's colour carries (a cream base
// under a gold light read as peach by day)
const BTN_LIT = new THREE.Color(0x5e5852), BTN_OFF = new THREE.Color(0xcdc6ba);
const still = matchMedia("(prefers-reduced-motion: reduce)");
/** busy, waiting or idle, as the block shows it: a session that says it waits on you (FUN-181) waits */
// (waiting on you: as it says with `wohn doing --waiting`, or while a question it asked with `wohn ask` is open and it
// isn't working on something meanwhile)
export const stateOf = (s: Session): Status => ((s.doing?.waiting || (s.posed?.length && s.status !== "busy")) && s.status !== "waiting" ? "waiting" : s.status);

export interface Block {
  s: Session;
  group: THREE.Group; body: THREE.Mesh; btn: THREE.Mesh; scr: THREE.Mesh; glow: THREE.PointLight; cord: THREE.Mesh | null;
  tag: HTMLDivElement; nm: HTMLSpanElement; said: HTMLDivElement; doing: HTMLDivElement;
  /** its project (FUN-225): the icon before its name, the project's name under it when its own doesn't say it */
  pjIc: HTMLElement; proj: HTMLDivElement; projShown: string;
  /** its screen (FUN-227): the canvas it's drawn on, what's drawn, the waiting glow over it, and
   *  how it was last seen (to know it just finished) */
  scrCanvas: HTMLCanvasElement; scrTex: THREE.CanvasTexture; scrKey: string; edge: THREE.Mesh;
  stShown: Status; doneAt: number; rd: RingDot;
  at: THREE.Vector3; want: THREE.Vector3; level: number; hue: THREE.Color; press: number;
  dragging: boolean; kindShown: string;
  /** picked up (FUN-195): lifted, how far up it is (0 to 1), its footprint on the desk, where it was before */
  lifted: boolean; lift: number; foot: THREE.Mesh; from: THREE.Vector3;
  /** going to the tray from a window's button (FUN-229): how far along (0 to 1), from where, and what to call once there */
  leaving?: { k: number; from: THREE.Vector3; done: () => void; fs?: number };
  /** new, at the tray's edge (FUN-279): its slot there; when it came in (this page's clock) and whether it hops in;
   *  the soft glow under it; the outline of the spot suggested for it on the desk */
  markLeft?: { mark: THREE.Group; t0: number; k: number; ghost: boolean };
  arr?: { slot: THREE.Vector3; t0: number; hop: boolean; fade: boolean; old: boolean; halo: THREE.Mesh; mark: THREE.Group; aura: THREE.Sprite; suggest: THREE.Vector3; light?: number; said?: string; on?: number; quiet?: boolean; breath?: number; markK?: number; room?: THREE.Vector3; agent?: boolean; checks?: number };
  /** put on the desk from there: its flight (0 to 1) and setting down, then "<name> is here" for a moment */
  landing?: { k: number; from: THREE.Vector3; fromScale: number; to: THREE.Vector3; down: number };
  hereUntil?: number; here?: HTMLDivElement;
}
export const blocks = new Map<string, Block>();
/** a message on its way to a session, said over its name in place of what it's doing (FUN-293): set by the page */
export const sendingNotes = new Map<string, string>();
export function paintSendingNotes() {
  drawTrayTag();
  for (const [key, b] of blocks) {
    const t = sendingNotes.get(key) ?? b.s.doing?.text ?? "";
    if (b.doing.textContent !== t) b.doing.textContent = t;
    b.tag.classList.toggle("has-doing", !!b.s.doing || sendingNotes.has(key));
    b.tag.classList.toggle("sending", sendingNotes.has(key));
  }
}
/** what a tap on a block's tag, and a pointer over it, do: set by main.ts, as for the block itself */
export const tagHooks: { tap: (b: Block, x: number, y: number) => void; point: (b: Block | null, x: number, y: number) => void } = { tap: () => {}, point: () => {} };
export const pickables: THREE.Object3D[] = [];
const tagsEl = document.getElementById("tags")!;

function build(s: Session): Block {
  const g = new THREE.Group(); scene.add(g);
  const body = box(BW, BH, BD, felt(colorOf(s)), 0, BH / 2, 0, s.main ? 0.04 : 0.025, g);
  const foot = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({
    map: footTex, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  foot.position.y = 0.0006; foot.renderOrder = 1; g.add(foot);
  box(SW + 0.012, SH + 0.012, 0.02, felt(0x1e1c1a), 0, BH / 2 + 0.004, BD / 2 - 0.006, 0.006, g);
  const scrTex = canvasTex(SCR_W, SCR_H, () => {}), scrCanvas = scrTex.image as HTMLCanvasElement;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.35, emissive: 0xfff6ea, emissiveMap: scrTex, emissiveIntensity: 0.6 }));
  scr.position.set(0, BH / 2 + 0.004, BD / 2 + 0.0045); g.add(scr);
  const over = (map: THREE.Texture, color: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({
      map, color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    }));
    m.position.set(0, BH / 2 + 0.004, BD / 2 + 0.0049); m.visible = false; m.renderOrder = 2; g.add(m);
    return m;
  };
  const edge = over(edgeTex, 0xff8a2a);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(BR + 0.005, BR + 0.006, 0.004, 40), felt(0x2a2724));
  ring.position.set(0, BH + 0.0005, -0.012); ring.receiveShadow = true; g.add(ring);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(BR, BR, 0.006, 40),
    new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.95, emissive: 0xfff0d8, emissiveMap: diffuse, emissiveIntensity: 0 }));
  btn.position.set(0, BH + 0.004, -0.012); btn.castShadow = true; g.add(btn);
  const glow = new THREE.PointLight(0xffe2b0, 0, 0.35, 2); glow.position.set(0, BH + 0.03, -0.012); g.add(glow);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.06; g.add(hit); pickables.push(hit);
  if (s.main) g.scale.setScalar(1.6);
  const tag = document.createElement("div"); tag.className = "tag of-block" + (s.main ? " main" : "");
  const nm = document.createElement("span"); nm.className = "nm";
  const said = document.createElement("div"); said.className = "said";
  const doing = document.createElement("div"); doing.className = "doing";
  // (its project's icon by its name: FUN-227: "maybe put the project back to the name is good")
  const pjIc = document.createElement("span"), proj = document.createElement("div"); proj.className = "proj";
  tag.append(said, doing, pjIc, nm, proj); tagsEl.append(tag);
  const b: Block = {
    s, group: g, body, btn, scr, glow, cord: null, tag, nm, said, doing, pjIc, proj, projShown: "",
    scrCanvas, scrTex, scrKey: "", edge, stShown: stateOf(s), doneAt: 0, rd: ringDot(g),
    at: new THREE.Vector3(), want: new THREE.Vector3(), level: 0, hue: WARM.clone(), press: 0, dragging: false, kindShown: "",
    lifted: false, lift: 0, foot, from: new THREE.Vector3(),
  };
  hit.userData.block = b;
  // (its tag: a tap on it is a tap on the block, a pointer over it the block's card; main.ts says what they do. A press
  // doesn't take the focus, so typing to another goes on to this one as a tap on its block does)
  tag.addEventListener("mousedown", (e) => e.preventDefault());
  tag.addEventListener("click", (e) => { e.stopPropagation(); tagHooks.tap(b, e.clientX, e.clientY); });
  tag.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") tagHooks.point(b, e.clientX, e.clientY); });
  tag.addEventListener("pointerleave", () => tagHooks.point(null, 0, 0));
  return b;
}
function drop(b: Block) {
  scene.remove(b.group);
  if (b.cord) { scene.remove(b.cord); b.cord.geometry.dispose(); }
  b.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  b.scrTex.dispose();
  const i = pickables.findIndex((p) => p.userData.block === b);
  if (i >= 0) pickables.splice(i, 1);
  b.tag.remove();
}

// The cord: out of the block's back, round its side (so it shows past it), lazily across the desk, over the back edge.
function cordFor(b: Block) {
  const g = b.group; g.updateMatrixWorld(true);
  const at = (x: number, y: number, z: number) => g.localToWorld(new THREE.Vector3(x, y, z));
  const side = g.position.x > 0.15 ? 1 : -1, edge = DZ - 0.4;
  const a = at(0, 0.014, -BD / 2 + 0.002), p1 = at(0, 0.0045, -BD / 2 - 0.03), c = at(side * 0.09, 0.0045, -BD / 2 - 0.045);
  const ex = c.x + side * 0.1;
  const pts = [a, p1, c,
    new THREE.Vector3((c.x + ex) / 2 + side * 0.03, TOP + 0.0045, (c.z + edge) / 2 + 0.02),
    new THREE.Vector3(ex, TOP + 0.0045, edge + 0.015),
    new THREE.Vector3(ex, TOP - 0.01, edge - 0.012),
    new THREE.Vector3(ex + 0.01, TOP - 0.2, edge - 0.03),
    new THREE.Vector3(ex + 0.02, 0.006, edge - 0.08),
    new THREE.Vector3(ex + 0.03, 0.006, edge - 0.3)];
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.3), 120, 0.0035, 8), cordMat);
  m.castShadow = true; scene.add(m);
  return m;
}
function setCord(b: Block, on: boolean) {
  if (b.cord) { scene.remove(b.cord); b.cord.geometry.dispose(); b.cord = null; }
  if (on) b.cord = cordFor(b);
}
function faceChair(b: Block) { b.group.lookAt(b.group.position.x, TOP, b.group.position.z + 1); b.group.lookAt(0, TOP, CZ); }

// ---------- the tray: sessions not on the desk yet ----------
const TRAY = { x: 0.6, z: DZ - 0.25, w: 0.34, d: 0.22 };
const trayMat = new THREE.MeshStandardMaterial({ color: 0xa98057, roughness: 0.7, emissive: 0xffc070, emissiveIntensity: 0 });
box(TRAY.w, 0.02, TRAY.d, trayMat, TRAY.x, TOP + 0.01, TRAY.z, 0.006);
const trayHit = new THREE.Mesh(new THREE.BoxGeometry(TRAY.w + 0.04, 0.12, TRAY.d + 0.04), new THREE.MeshBasicMaterial({ visible: false }));
trayHit.position.set(TRAY.x, TOP + 0.05, TRAY.z); trayHit.userData.tray = true; scene.add(trayHit); pickables.push(trayHit);
const trayMinis: THREE.Mesh[] = [];
for (let i = 0; i < 8; i++) {
  const m = box(0.05, 0.03, 0.05, felt(0xb9b3a8), TRAY.x - 0.12 + (i % 4) * 0.08, TOP + 0.036, TRAY.z - 0.05 + Math.floor(i / 4) * 0.09, 0.01);
  m.visible = false; trayMinis.push(m);
}
export const trayTag = document.createElement("div");
trayTag.className = "tag tray"; tagsEl.append(trayTag);
export function inTray(p: THREE.Vector3) { return Math.abs(p.x - TRAY.x) < TRAY.w / 2 + 0.03 && Math.abs(p.z - TRAY.z) < TRAY.d / 2 + 0.03; }

// ---------- keeping the blocks in step with the room ----------
export function sync(sessions: Session[]) {
  // (new ones at the tray's edge, oldest first, up to six: blocks of their own, small, for the person to place: FUN-279)
  const arriving = sessions.filter((s) => s.arriving && !s.place).sort((a, b) => a.arriving!.at - b.arriving!.at).slice(0, ARR.max);
  const onDesk = sessions.filter((s) => s.place || arriving.includes(s));
  const keep = new Set(onDesk.map((s) => s.key));
  for (const [k, b] of blocks) if (!keep.has(k)) { dropArr(b); drop(b); blocks.delete(k); }
  for (const s of onDesk) {
    let b = blocks.get(s.key);
    const fresh = !b;
    if (!b) { b = build(s); blocks.set(s.key, b); }
    if (!s.place) arrivalOf(b, s, arriving.indexOf(s), fresh);
    else if (b.arr) { const to = new THREE.Vector3(s.place.x, TOP, s.place.z); if (!b.landing && !b.dragging) landOn(b, to); dropArr(b); }
    const was = b.stShown, now = stateOf(s);
    // (just finished: busy, now idle; its dot pops up once, FUN-227)
    if (!fresh && was === "busy" && now === "idle") b.doneAt = performance.now();
    else if (now !== "idle") b.doneAt = 0;
    b.stShown = now;
    b.s = s;
    paintScreen(b);
    if (s.place && !b.leaving && !b.landing) b.want.set(s.place.x, TOP, s.place.z);   // (on its way to the tray: not called back mid-flight)
    if (s.place && b.landing) b.landing.to.set(s.place.x, TOP, s.place.z);              // (landing: where the room says, if another window moved it)
    if (fresh && !s.place) { faceChair(b); b.level = WANT[stateOf(s)][0]; b.hue.copy(WANT[stateOf(s)][1]); }
    else if (fresh) { b.at.copy(b.want); b.group.position.copy(b.at); faceChair(b); b.level = WANT[stateOf(s)][0]; b.hue.copy(WANT[stateOf(s)][1]); }
    b.nm.textContent = s.name;
    const ps = projSig(s.project) + "|" + s.name + "|" + (s.parent?.name ?? "");
    if (b.projShown !== ps) {
      b.projShown = ps;
      const ic = s.project ? projIcon(s.project) : document.createElement("span"); b.pjIc.replaceWith(ic); b.pjIc = ic;
      // (shrunk to a chip where it would meet a nearer one: its project's icon, or its first letter: FUN-229)
      b.tag.classList.toggle("has-ic", !!s.project);
      b.tag.dataset.i = [...s.name][0]?.toUpperCase() ?? "·";
      // (its second line, with ⌥ held: its project, and who started it, FUN-229: "from Wohn")
      b.proj.textContent = [s.project && !saysProject(s.name, s.project) ? s.project.name : "", s.parent ? `from ${s.parent.name}` : ""].filter(Boolean).join(" · ");
    }
    b.tag.classList.toggle("waiting", stateOf(s) === "waiting" || !!s.posed?.length);
    b.tag.classList.toggle("arriving", !s.place);
    b.tag.classList.toggle("asleep", s.status === "asleep");
    b.doing.textContent = sendingNotes.get(s.key) ?? s.doing?.text ?? "";
    b.tag.classList.toggle("has-doing", !!s.doing || sendingNotes.has(s.key));
    b.tag.classList.toggle("sending", sendingNotes.has(s.key));
    const kind = s.can.say + (s.main ? ":main" : "") + (s.status === "asleep" ? ":asleep" : "") + JSON.stringify(s.look ?? {})
      + (s.statusline && s.statusline.level !== "ok" ? `|${s.statusline.level}${Math.round(s.statusline.pct / 5)}` : "");
    if (b.kindShown !== kind || fresh) {
      b.kindShown = kind;
      const pale = messaged(s);
      (b.body.material as THREE.MeshStandardMaterial).color.set(colorOf(s));
      if (pale) (b.body.material as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(0xf1ebe2), 0.5);
      if (s.status === "asleep") (b.body.material as THREE.MeshStandardMaterial).color.lerp(SLEEP, 0.45);
      setCord(b, pale);
    }
  }
  // the tray: a few small felt blocks for what waits in it, and a tag with how many
  const tray = sessions.filter((s) => !s.place);
  const waiting = tray.filter((s) => s.status === "waiting" || !!s.posed?.length).length;
  tray.filter((s) => !arriving.includes(s)).slice(0, trayMinis.length).forEach((s, i) => {
    const m = trayMinis[i]; m.visible = true;
    (m.material as THREE.MeshStandardMaterial).color.set(colorOf(s));
    if (messaged(s)) (m.material as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(0xf1ebe2), 0.5);
    const needs = s.status === "waiting" || !!s.posed?.length;
    (m.material as THREE.MeshStandardMaterial).emissive.set(needs ? 0xff8a1a : 0x000000);
    (m.material as THREE.MeshStandardMaterial).emissiveIntensity = needs ? 0.5 : 0;
  });
  for (let i = tray.length - arriving.length; i < trayMinis.length; i++) if (i >= 0) trayMinis[i].visible = false;
  trayNow = { tray, waiting };
  drawTrayTag();
}
let trayNow: { tray: Session[]; waiting: number } = { tray: [], waiting: 0 };
function drawTrayTag() {
  const { tray, waiting } = trayNow;
  // (a message on its way to one in the tray: over the tray's name, as over a block's, FUN-293)
  const going = tray.find((s) => sendingNotes.has(s.key));
  const doing = going ? `<span class="doing">${esc(going.name)} · ${esc(sendingNotes.get(going.key)!)}</span>` : "";
  // ("Tray", a dot when something in it waits on you; how many, with ⌥: FUN-229)
  const html = `${doing}<span class="nm">Tray</span>${tray.length ? `<span class="more"> · ${tray.length}${waiting ? ` · ${waiting} waiting` : ""}</span>` : ""}`;
  if (trayTag.innerHTML !== html) trayTag.innerHTML = html;
  trayTag.classList.toggle("waiting", waiting > 0);
  trayTag.classList.toggle("dim", !tray.length);
  trayTag.classList.toggle("has-doing", !!going); trayTag.classList.toggle("sending", !!going);
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// (to the tray: up off the desk and down onto the tray in one arc, shrinking to a mini's size, so when the room takes it
// off the desk the tray's own mini is there in its place; by frames, a long one counted short, so a stall doesn't jump)
const LEAVE_S = 0.62, MINI = 0.05 / BW, TRAY_TOP = TOP + 0.021;
function stepLeave(b: Block, dt: number) {
  const L = b.leaving!;
  L.k = still.matches ? 1 : Math.min(1, L.k + Math.min(dt, 1 / 30) / LEAVE_S);
  const e = L.k < 0.5 ? 2 * L.k * L.k : 1 - (-2 * L.k + 2) ** 2 / 2;       // (ease in and out)
  b.group.position.set(L.from.x + (TRAY.x - L.from.x) * e, L.from.y + (TRAY_TOP - L.from.y) * e + 0.07 * Math.sin(Math.PI * e), L.from.z + (TRAY.z - L.from.z) * e);
  const fs = L.fs ?? 1;
  b.group.scale.setScalar(fs + (MINI - fs) * e);
  b.foot.visible = e < 0.15;
  if (L.k >= 1 && L.done) { const d = L.done; L.done = () => {}; d(); }
}
export function stepBlocks(dt: number) {
  const t = performance.now() / 1000;
  shownArr = theArrival();
  for (const b of blocks.values()) {
    if (b.arr) stepMark(b, dt);
    if (b.leaving) { stepLeave(b, dt); continue; }
    if (b.landing) stepLanding(b, dt);
    else if (b.arr && !b.dragging) stepArrival(b, t);
    else if (b.arr && b.dragging) stepCarried(b, dt);
    if (b.hereUntil && performance.now() > b.hereUntil) { b.hereUntil = 0; b.tag.classList.remove("is-here"); }
    const st = stateOf(b.s);
    let [lv, col] = WANT[st];
    // busy breathes (in and out over 3 s); waiting blinks (on, then nearly off, every 1.2 s)
    if (!still.matches) {
      if (st === "busy") lv *= 0.45 + 0.55 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 3));
      else if (st === "waiting") lv *= (t % 1.2) < 0.65 ? 1 : 0.12;
    }
    if (b.s.asleep?.waking) lv = still.matches ? 0.4 : 0.55 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 1.1));
    const k = Math.min(1, dt * (st === "waiting" ? 14 : 4));
    b.level += (lv - b.level) * k; b.hue.lerp(col, Math.min(1, dt * 4));
    const bm = b.btn.material as THREE.MeshStandardMaterial;
    bm.emissive.copy(b.hue); bm.emissiveIntensity = b.level * 2.1;
    bm.color.lerpColors(BTN_OFF, BTN_LIT, Math.min(1, b.level * 2.5));
    b.glow.color.copy(b.hue); b.glow.intensity = b.level * 0.1;
    if (b.arr?.light && !b.dragging) { b.glow.color.lerp(ARRIVE_C, 0.8); b.glow.distance = 0.5; b.glow.intensity = Math.max(b.glow.intensity, b.arr.light); }
    b.press = Math.max(0, b.press - dt * 5);
    b.btn.position.y = BH + 0.004 - 0.003 * Math.sin(Math.min(1, b.press) * Math.PI);
    b.tag.classList.toggle("dim", st === "idle" || st === "asleep");
    // the screen says the state (FUN-227): dimmer asleep; an amber glow at its edges,
    // breathing, while it waits on you; the ring and the dot, by its state
    const sm = b.scr.material as THREE.MeshStandardMaterial, asleep = b.s.status === "asleep";
    sm.emissiveIntensity += ((asleep ? 0.3 : 0.6) - sm.emissiveIntensity) * Math.min(1, dt * 3);
    const em = b.edge.material as THREE.MeshBasicMaterial;
    const edgeTo = st === "waiting" ? (still.matches ? 0.55 : 0.35 + 0.4 * (0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 2.6))) : 0;
    em.opacity += (edgeTo - em.opacity) * Math.min(1, dt * 3);
    b.edge.visible = em.opacity > 0.003;
    stepRingDot(b, st, t, sm.emissiveIntensity / 0.6);
    // picked up: up off the desk a little, its footprint left on the desk, wider and fainter the higher it goes
    const lk = still.matches ? 1 : Math.min(1, dt * 12);
    const lift = b.lift + ((b.lifted ? 1 : 0) - b.lift) * lk;
    if (Math.abs(lift - b.lift) > 1e-4 || (lift > 0 && lift < 1e-3)) {
      b.lift = lift < 1e-3 ? 0 : lift;
      const sc = b.s.main ? 1.6 : 1;
      if (!b.landing && !b.arr) b.group.position.y = b.at.y + LIFT * b.lift;   // (landing, or at the tray's edge: they move it themselves)
      b.foot.position.y = 0.0006 - (LIFT * b.lift) / sc;
      b.foot.scale.setScalar(1 + 0.45 * b.lift);
      (b.foot.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - 0.35 * b.lift);
    }
    // moving to where it belongs (set by you, by Claude, or by another window)
    if (!b.dragging && !b.arr && !b.landing && b.at.distanceToSquared(b.want) > 1e-8) {
      b.at.lerp(b.want, Math.min(1, dt * 6));
      if (b.at.distanceToSquared(b.want) < 1e-6) { b.at.copy(b.want); if (b.cord) setCord(b, true); }
      else if (b.cord) b.cord.visible = false;
      b.group.position.copy(b.at); b.group.position.y += LIFT * b.lift; faceChair(b);
    }
  }
  landMark.visible = !!held && !overTray;
  const tm = trayMat.emissiveIntensity, tw = held && overTray ? 0.35 : 0;
  if (tm !== tw) trayMat.emissiveIntensity = tm + (tw - tm) * Math.min(1, dt * 12);
  stepPuffs(dt); stepMarksLeft(dt);
}

// ---------- picking a block up (FUN-195): a long press lifts it, it follows you, and it lands clear ----------
const LIFT = 0.05;
/** where a block goes (one lifted, about to land; one new, its spot: FUN-279): a line of small warm stitches round its
 *  exact footprint, as the seams on your jacket, sewn into the desk */
const stitchTex = canvasTex(256, 256, (g, w, h) => {
  const ix = w * (1 - BW / FOOT.w) / 2, iz = h * (1 - BD / FOOT.d) / 2, r = 0.025 / FOOT.w * w;
  const seam = () => { g.beginPath(); g.roundRect(ix, iz, w - 2 * ix, h - 2 * iz, r); g.stroke(); };
  g.lineCap = "round"; g.setLineDash([10, 9]);
  g.strokeStyle = "rgba(60,30,8,0.5)"; g.lineWidth = 7.5; g.save(); g.translate(1, 2.2); seam(); g.restore();   // (its little shadow)
  g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 6; seam();
});
const STITCH_C = new THREE.Color(0xff9d40);
const landMark = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({ map: stitchTex, color: STITCH_C, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
landMark.renderOrder = 1; landMark.visible = false; scene.add(landMark);
let held: Block | null = null, overTray = false;
const land = new THREE.Vector3();
/** the desk lamp's kind, for the landing to keep clear of it (set by the dressing) */
let lampKind = "paper";
export function deskLampIs(kind: string) { lampKind = kind; }
export const lampNow = () => lampKind;
/** what else a block keeps clear of on the desk: the spike of notes (scene/spike.ts, FUN-228) */
export const keepClear: Disc[] = [];
/** a finger's width kept between blocks set down side by side (FUN-279: one dropped beside another stood touching it) */
const GAP = 0.022;
function others(b: Block | null): Disc[] {
  return [...[...blocks.values()].filter((o) => o !== b && !o.arr).map((o) => ({ x: o.want.x, z: o.want.z, r: blockR(!!o.s.main) + GAP })), ...keepClear];
}
/** pick it up: off the desk, following you from now on */
export function liftBlock(b: Block) {
  held = b; b.lifted = true; b.dragging = true; b.from.copy(b.want); overTray = false;
  if (b.cord) b.cord.visible = false;
  dragTo(b, b.at.clone());
}
/** it follows you; where it would land shows (nudged clear of the others, the lamp, the keyboard), or the tray lights */
export function dragTo(b: Block, p: THREE.Vector3) {
  b.dragging = true; b.at.copy(p); b.group.position.copy(p); b.group.position.y += LIFT * b.lift; faceChair(b);
  if (b.cord) b.cord.visible = false;
  overTray = inTray(p);
  const s = settle({ x: p.x, z: p.z }, blockR(!!b.s.main), others(b), lampKind);
  land.set(s.x, TOP, s.z);
  landMark.position.set(s.x, TOP + 0.0008, s.z); landMark.rotation.y = b.group.rotation.y;
  landMark.scale.setScalar(b.s.main ? 1.6 : 1);
}
/** set it down: on the tray, or where its mark was (it glides there); null if nothing was held */
export function setDown(b: Block): "tray" | THREE.Vector3 {
  const tray = overTray;
  held = null; overTray = false; b.lifted = false; b.dragging = false;
  if (tray) return "tray";
  b.want.copy(land);
  // (one new from the tray's edge: it flies the last bit and sets down with weight, FUN-279)
  if (b.arr) { placing.add(b.s.key); landOn(b, land); dropArr(b); }
  return land.clone();
}
/** off to the tray, from a window's button (FUN-229): up off the desk, gliding to the tray, as one carried there;
 *  done once it's there (the room then takes it off the desk) */
export function flyToTray(key: string): Promise<void> {
  const b = blocks.get(key);
  if (!b || b.leaving) return Promise.resolve();
  if (b.cord) b.cord.visible = false;
  const fs = b.group.scale.x;
  if (b.arr) { placing.add(key); dropArr(b); }             // (one new, left in the tray: FUN-279)
  return new Promise((done) => { b.leaving = { k: 0, from: b.group.position.clone(), done, fs }; });
}
/** it didn't go (the room said no): back where it was */
export function stayOnDesk(key: string) {
  const b = blocks.get(key);
  if (!b?.leaving) return;
  b.leaving = undefined; b.group.scale.setScalar(b.s.main ? 1.6 : 1); b.foot.visible = true;
  b.at.copy(b.group.position);                            // (and it glides back from where it is)
}
/** put it back where it was (Esc while holding it) */
export function putBack(b: Block) {
  held = null; overTray = false; b.lifted = false; b.dragging = false; b.want.copy(b.from);
}
export const holding = () => held;
/** a spot near p clear of the blocks, the lamp and the keyboard, for a session brought from the tray's list */
export function clearSpot(p: THREE.Vector3) { return settle({ x: p.x, z: p.z }, blockR(false), others(null), lampKind); }

const v3 = new THREE.Vector3();
// Where each tag goes (placeTags, below): over its block, the nearer first.
type Spot = { el: HTMLElement; x: number; y: number; z: number; w: number; h: number; dx: number; dy: number };
const project = (p: THREE.Vector3) => { p.project(camera); return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, z: p.z }; };
function spotOf(el: HTMLElement, p: THREE.Vector3): Spot | null {
  const q = p.clone().project(camera);
  if (!(q.z < 1 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1)) { el.style.display = "none"; return null; }
  el.style.display = "";
  const s = project(p);
  return { el, x: s.x, y: s.y, z: s.z, w: el.offsetWidth, h: el.offsetHeight, dx: 0, dy: 0 };
}
/** where a block's body is on the screen, as a box a tag must keep off (its el: the block's own tag) */
const bx = new THREE.Box3(), bk = new THREE.Box3(), corner = new THREE.Vector3();
function bodyBox(b: Block): Spot | null {
  bx.setFromObject(b.body); bx.union(bk.setFromObject(b.btn));          // (its knob too)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z);
    const q = project(corner);
    if (q.z >= 1) return null;
    x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
  }
  return { el: b.tag, x: (x0 + x1) / 2, y: y1, z: 9, w: x1 - x0, h: y1 - y0, dx: 0, dy: 0 };
}
const meets = (a: Spot, c: Spot) =>
  !(a.y - a.h >= c.y + 1 || c.y - c.h >= a.y + 1) && Math.abs(a.x - c.x) < (a.w + c.w) / 2 + 3;
// (whose blocks are behind your head: looked at a few times a second, not every frame)
let behindAt = 0;
const behindNow = new WeakMap<HTMLElement, boolean>();
const mid = new THREE.Vector3();
/** the block the pointer is on (ui/now.ts): its tag shows whole, over the rest */
export const tagFocus: { block: Block | null } = { block: null };
/** the tags over the blocks and the tray (FUN-229; the person, of tags moved about by a solver: "have you fixed?"). Simple
 *  rules: a tag sits straight over its block as it shows on the screen (its foot 6 px over the block and its knob,
 *  centred), always; where two would meet, the nearer block keeps its tag, the farther one's shrinks to its icon, and if
 *  even that meets, it isn't shown. Holding ⌥, or the pointer on a block, shows them whole. Behind your head: none. */
export function placeTags() {
  const spots: (Spot & { b?: Block })[] = [];
  const look = performance.now() - behindAt > 250;
  if (look) behindAt = performance.now();
  const rich = document.body.classList.contains("rich");
  const pointed = focusedArr(), first = pointed ?? firstInLine(), arriving = !!firstInLine();   // (pointed at: its name, in the first's place)
  for (const b of blocks.values()) {
    // (of the new ones at the tray's edge, only the first in line, or the one pointed at, says its name: FUN-279)
    if (b.arr && !b.dragging && b !== first) { b.tag.style.display = "none"; continue; }
    mid.set(0, BH * 0.55, 0); b.group.localToWorld(mid);
    if (look) behindNow.set(b.tag, behindMe(mid));
    const box = behindNow.get(b.tag) ? null : bodyBox(b);
    if (!box || box.x < -box.w || box.x > innerWidth + box.w || box.y - box.h > innerHeight) { b.tag.style.display = "none"; continue; }
    b.tag.style.display = "";
    // (its foot over what shows at the top: the highest point on the screen of the block's body and its knob, as drawn,
    // not the corners of a box round them, which ride well above the block when the camera is near)
    let top = Infinity;
    for (const m of [b.body, b.btn]) {
      const pos = (m.geometry as THREE.BufferGeometry).attributes.position;
      for (let i = 0; i < pos.count; i += 2) { corner.fromBufferAttribute(pos, i); m.localToWorld(corner); top = Math.min(top, project(corner).y); }
    }
    v3.set(0, BH, 0); b.group.localToWorld(v3); const at = project(v3);
    spots.push({ el: b.tag, x: at.x, y: top - 6, z: at.z, w: 0, h: 0, dx: 0, dy: 0, b });
  }
  // (the tray's own tag stands aside while something waits at its edge: it would sit on the new one)
  if (arriving) trayTag.style.display = "none";
  else { v3.set(TRAY.x, TOP + 0.06, TRAY.z); const s = spotOf(trayTag, v3); if (s) spots.push(s); }
  // (nearest first; held upright, the ones waiting on you, then the ones at work, keep their names first when there's
  // no room for all: FUN-327)
  const upright = innerWidth < innerHeight;
  const rank = (a: Spot & { b?: Block }) => !upright || !a.b ? 2 : a.b.s.status === "waiting" ? 0 : a.b.s.status === "busy" ? 1 : 2;
  spots.sort((a, c) => rank(a) - rank(c) || a.z - c.z);
  // your own tag (and what's around it), while you type in it, is there first
  const placed: Spot[] = [];
  for (const sel of ["#say.open", ".t-me.on .t-open", ".t-me.on .t-pic", ".t-me.on .t-long", ".t-me.on .t-above"]) {
    const m = document.querySelector<HTMLElement>(sel);
    const r = m?.getBoundingClientRect();
    if (m && r && r.width && getComputedStyle(m).display !== "none") placed.push({ el: m, x: r.left + r.width / 2, y: r.bottom, z: -1, w: r.width, h: r.height, dx: 0, dy: 0 });
  }
  spots.forEach((a, i) => {
    const whole = rich || (!!a.b && (tagFocus.block === a.b || !!a.b.arr));
    a.el.classList.remove("chip");
    a.el.style.left = a.x + "px"; a.el.style.top = a.y + "px";
    a.el.style.zIndex = String(whole && a.b && tagFocus.block === a.b ? 999 : 500 - i);
    a.w = a.el.offsetWidth; a.h = a.el.offsetHeight;
    // (upright, a name stays whole inside the screen: one at the edge ran off it, "de prototype page brief": FUN-327)
    const inside = () => { if (upright) { a.x = Math.min(Math.max(a.x, a.w / 2 + 6), innerWidth - a.w / 2 - 6); a.el.style.left = a.x + "px"; } };
    inside();
    if (whole || !placed.some((c) => meets(a, c))) { placed.push(a); return; }
    if (a.b) {                                             // (the farther one: its icon only)
      a.el.classList.add("chip"); a.w = a.el.offsetWidth; a.h = a.el.offsetHeight; inside();
      if (!placed.some((c) => meets(a, c))) { placed.push(a); return; }
    }
    a.el.style.display = "none";
  });
}

// ---------- arriving (FUN-279): a new session hops onto the tray's edge, glowing softly, for you to put on the desk ----------
// The person (12-18): "when we adding new session on the table, how to always ask user to put it, so that they have the
// connection of there is a new session and where is it". It comes down onto the tray's front edge with a small hop and a
// bounce, a soft warm glow under it, and stays a little lifted, breathing; the spot the room suggests shows as a faint
// outline on the desk, in its colour. Tapped (or Put it there), it flies there in an arc and sets down with weight: a
// squash, a rebound, a ring of dust, and "<name> is here" over it for a few seconds. One that came while no page was
// open is just there, glowing more quietly, as one that has waited half a minute does. Reduced motion: no hop, a fade.
const ARR = { s: 0.72, max: 6, hopS: 0.95, quietS: 30, lift: 0.03 };
const slotOf = (i: number) => new THREE.Vector3(TRAY.x + ((i % 3) - 1) * 0.108, TRAY_TOP, TRAY.z + TRAY.d / 2 - 0.05 - Math.floor(i / 3) * 0.095);
const haloGeo = new THREE.PlaneGeometry(0.26, 0.26).rotateX(-Math.PI / 2);
const ARRIVE_C = new THREE.Color(0xffb04a);
/** what the page does when one comes in (a chime, a word for a screen reader) and when it's set down */
export const arrivalHooks: { came: (s: Session) => void; landed: (s: Session) => void } = { came: () => {}, landed: () => {} };
/** the keys being put on the desk (or left in the tray) by this page: not drawn as arriving again meanwhile */
const placing = new Set<string>();
const yawTo = (x: number, z: number) => Math.atan2(-x, CZ - z);

function arrivalOf(b: Block, s: Session, i: number, fresh: boolean) {
  if (placing.has(s.key)) return;
  const slot = slotOf(i), sg = new THREE.Vector3(s.arriving!.suggest.x, TOP, s.arriving!.suggest.z);
  if (!b.arr) {
    // (one that came while the page was closed is there already, quietly; a recent one hops in)
    const recent = Date.now() - s.arriving!.at < 20_000;
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: ARRIVE_C, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.renderOrder = 1; scene.add(halo);
    // (its spot: the block's own ghost, standing there at its size and turned as it will land, faint, in its colour,
    // with its soft shadow under it, and its footprint stitched into the desk)
    const mark = new THREE.Group(); scene.add(mark);
    const stitch = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({ map: stitchTex, color: STITCH_C, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, toneMapped: false }));
    const shade = new THREE.Mesh(footGeo, new THREE.MeshBasicMaterial({ map: footTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    stitch.renderOrder = 2; shade.renderOrder = 1; mark.add(shade, stitch);
    const ghostMat = new THREE.MeshStandardMaterial({ color: colorOf(s), roughness: 1, transparent: true, opacity: 0, depthWrite: false });
    for (const m of [b.body, b.btn]) { const gm = new THREE.Mesh(m.geometry, ghostMat); gm.position.copy(m.position); gm.quaternion.copy(m.quaternion); gm.userData.ghost = true; gm.renderOrder = 3; mark.add(gm); }
    // (a warm glow round the block itself, as if it brought its own light)
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: ARRIVE_C, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    aura.scale.setScalar(0.24); aura.renderOrder = 2; scene.add(aura);
    b.arr = { slot: slot.clone(), t0: performance.now(), hop: fresh && recent && !still.matches, fade: fresh && recent && still.matches, old: !recent || !fresh, halo, mark, aura, suggest: sg.clone() };
    b.group.scale.setScalar(ARR.s);
    b.at.copy(slot); b.want.copy(slot);
    if (b.arr.fade) fadeTo(b, 0);
    if (fresh && recent) arrivalHooks.came(s);
  }
  b.arr.slot.copy(slot);
  // (the room's spot, unless the person can't see it from where they sit, behind their own head: then the nearest free
  // one they can. Worked out again only when the room's changes, so it doesn't wander as the view turns)
  const said = `${sg.x},${sg.z}`;
  if (b.arr.said !== said) { b.arr.said = said; b.arr.room = sg.clone(); b.arr.agent = s.arriving!.by === "agent"; b.arr.suggest.copy(b.arr.agent ? sg : seenSpot(b, sg)); }
  const at = b.arr.suggest;
  b.arr.mark.position.set(at.x, TOP + 0.0004, at.z); b.arr.mark.rotation.set(0, yawTo(at.x, at.z), 0);
  if (!b.dragging) b.want.copy(slot);
}
const seenV = new THREE.Vector3(), camV = new THREE.Vector3(), seenRay = new THREE.Raycaster();
/** whether a spot on the desk is out of sight from where the person looks: behind their own head, or behind a block */
function outOfSight(x: number, z: number): boolean {
  camera.getWorldPosition(camV);
  const bodies = [...blocks.values()].filter((o) => !o.arr && !o.landing).map((o) => o.body);
  const covered = (px: number, pz: number, h: number) => {
    seenV.set(px, TOP + h, pz);
    if (behindMe(seenV) || behindMyHead(seenV, 1.1)) return true;
    seenRay.set(camV, seenV.clone().sub(camV).normalize()); seenRay.far = seenV.distanceTo(camV) - 0.01;
    return seenRay.intersectObjects(bodies, true).length > 0;
  };
  // (its middle, and the outline's four corners: hidden if any is, as by the room's agent's big block in front of it)
  if (covered(x, z, 0.004) || covered(x, z, 0.03)) return true;
  const hx = FOOT.w * 0.6, hz = FOOT.d * 0.6;
  let n = 0;
  for (const [dx, dz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) if (covered(x + dx, z + dz, 0.004) && ++n >= 1) return true;
  return false;
}
function seenSpot(b: Block, sg: THREE.Vector3): THREE.Vector3 {
  const hidden = outOfSight;
  if (!hidden(sg.x, sg.z)) return sg.clone();
  // (the other new ones' spots kept clear by their whole outline, a little larger than a block)
  const taken = [...others(b), ...[...blocks.values()].filter((o) => o !== b && o.arr?.said).map((o) => ({ x: o.arr!.suggest.x, z: o.arr!.suggest.z, r: blockR(false) * 1.5 }))];
  let best: THREE.Vector3 | null = null, bestD = Infinity;
  for (const z of [-0.84, -0.68, -0.5, -0.36]) for (const x of [-0.72, -0.6, -0.45, -0.25, -0.05, 0.15, 0.35, 0.55, 0.7]) {
    if (x > 0.3 && z > -0.42) continue;                      // (the room's agent's corner, by your right hand: as the room's own)
    const p = settle({ x, z }, blockR(false), taken, lampKind);
    if ((p.x > 0.3 && p.z > -0.42) || hidden(p.x, p.z)) continue;
    // (near the room's spot, in the middle rows, big enough to see; one the desk had to push far is less good)
    const d = Math.hypot(p.x - sg.x, p.z - sg.z) + 0.6 * Math.abs(p.z + 0.55) + 2 * Math.hypot(p.x - x, p.z - z);
    if (d < bestD) { bestD = d; best = new THREE.Vector3(p.x, TOP, p.z); }
  }
  return best ?? sg.clone();
}
function dropArr(b: Block) {
  if (!b.arr) return;
  for (const m of [b.arr.halo, b.arr.aura]) { scene.remove(m); (m.material as THREE.Material).dispose(); }
  // (its spot stays while it flies there, then fades: from when it sets down, or at once if it went elsewhere)
  const at = b.arr.suggest, going = b.landing ? b.landing.to : null;
  const intoIt = !!going && Math.hypot(going.x - at.x, going.z - at.z) < 0.01;
  const m = { mark: b.arr.mark, t0: intoIt && !still.matches ? Infinity : performance.now(), k: b.arr.mark.visible ? 1 : 0, ghost: !intoIt };
  if (!b.arr.mark.visible) m.k = 0;
  marksLeft.push(m); if (intoIt) b.markLeft = m;
  b.foot.position.y = 0.0006; b.glow.distance = 0.35;
  if (b.arr.fade) fadeTo(b, 1);
  b.arr = undefined;
  b.tag.classList.remove("arriving");
}
/** see-through by k (reduced motion's arrival: a plain fade); at 1, as it was */
function fadeTo(b: Block, k: number) {
  b.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o === b.foot) return;
    const m = o.material as THREE.Material & { opacity: number };
    const was = (m.userData.was ??= { t: m.transparent, o: m.opacity }) as { t: boolean; o: number };
    if (k >= 1) { m.transparent = was.t; m.opacity = was.o; delete m.userData.was; }
    else { m.transparent = true; m.opacity = was.o * k; }
    m.needsUpdate = true;
  });
}
function stepArrival(b: Block, t: number) {
  const A = b.arr!, age = (performance.now() - A.t0) / 1000;
  b.at.lerp(A.slot, 0.12);
  // (its spot looked at again now and then: one that's come to be hidden, behind you as you're drawn or the view turns,
  // goes to the nearest one in sight; one in sight stays put)
  if (!A.agent && A.room && (A.checks = (A.checks ?? 0) + 1) % 30 === 0 && outOfSight(A.suggest.x, A.suggest.z)) {
    A.suggest.copy(seenSpot(b, A.room));
    A.mark.position.set(A.suggest.x, TOP + 0.0004, A.suggest.z); A.mark.rotation.set(0, yawTo(A.suggest.x, A.suggest.z), 0);
  }                                // (sliding along when one before it is placed)
  // the hop: down from above the tray's back, a small bounce, a squash where it touches
  let y = 0, z = 0, sq = 0;
  if (A.hop && age < ARR.hopS) {
    if (age < 0.4) { const k = age / 0.4; y = 0.15 * (1 - k * k); z = -0.07 * (1 - k); }
    else if (age < 0.64) { const k = (age - 0.4) / 0.24; y = 0.022 * Math.sin(Math.PI * k); sq = k < 0.3 ? 1 - k / 0.3 : 0; }
    else { const k = (age - 0.64) / (ARR.hopS - 0.64); sq = k < 0.35 ? 0.4 * (1 - k / 0.35) : 0; }
  }
  // then it lifts a little, and breathes there; quieter once it has waited a while
  const quiet = A.old || age > ARR.quietS, on = A.hop ? Math.min(1, Math.max(0, (age - 0.6) / 0.7)) : A.fade ? Math.min(1, age / 0.6) : 1;
  const ease = on * on * (3 - 2 * on), breath = still.matches ? 0.5 : 0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 2.8);
  const lift = ease * ((quiet ? 0.6 : 1) * ARR.lift + (still.matches ? 0 : (quiet ? 0.0015 : 0.004) * (breath * 2 - 1)));
  b.group.position.set(b.at.x, b.at.y + y + lift, b.at.z + z);
  b.foot.position.y = 0.0006 - (y + lift) / ARR.s;                 // (its shadow stays on the tray, under it)
  b.group.scale.set(ARR.s * (1 + 0.09 * sq), ARR.s * (1 - 0.16 * sq), ARR.s * (1 + 0.09 * sq));
  faceChair(b);
  b.foot.visible = true;
  if (A.fade) { const k = Math.min(1, age / 0.6); fadeTo(b, k); if (k >= 1) A.fade = false; }
  const hm = A.halo.material as THREE.MeshBasicMaterial;
  hm.opacity = (A.hop ? Math.min(1, age / 0.5) : on) * (quiet ? 0.2 + 0.06 * breath : 0.42 + 0.24 * breath);
  A.halo.visible = true; A.halo.position.set(b.at.x, TRAY_TOP + 0.0009, b.at.z); A.halo.scale.setScalar(0.94 + 0.1 * breath);
  const am = A.aura.material as THREE.SpriteMaterial, glowIn = A.hop ? Math.min(1, age / 0.5) : on;
  am.opacity = glowIn * (quiet ? 0.22 + 0.06 * breath : 0.4 + 0.2 * breath);
  A.aura.position.set(b.group.position.x, b.group.position.y + BH * ARR.s * 0.5, b.group.position.z); A.aura.visible = true;
  A.aura.scale.setScalar(0.22 + 0.03 * breath);
  A.light = glowIn * (quiet ? 0.08 : 0.16 + 0.06 * breath);      // (its own light, warm: set after its state's, in stepBlocks)
  A.on = on; A.quiet = quiet; A.breath = breath;
}
/** its outline on the desk: only the one arrival's at a time (held, pointed at, chosen, or the first in line), so it's
 *  plain whose it is; it comes and goes softly */
function stepMark(b: Block, dt: number) {
  const A = b.arr!, want = b === shownArr ? 1 : 0;
  A.markK = still.matches ? want : (A.markK ?? 0) + (want - (A.markK ?? 0)) * Math.min(1, dt * 7);
  const on = b.dragging ? 1 : A.on ?? 0, k = A.markK * on;
  // (it breathes, very slowly)
  const slow = still.matches ? 0.5 : 0.5 - 0.5 * Math.cos((performance.now() / 1000) * 2 * Math.PI / 5.5);
  markLook(A.mark, k, slow, true);
  A.mark.visible = k > 0.005;
}
function markLook(mark: THREE.Group, k: number, slow: number, ghost: boolean) {
  const [shade, stitch, ...ghosts] = mark.children as THREE.Mesh[];
  (stitch.material as THREE.MeshBasicMaterial).opacity = k * (0.85 + 0.15 * slow);
  (shade.material as THREE.MeshBasicMaterial).opacity = k * (0.13 + 0.03 * slow);
  for (const g of ghosts) { g.visible = ghost; (g.material as THREE.Material).opacity = k * (0.15 + 0.05 * slow); }
}
/** spots whose block has come (or gone elsewhere): the ghost goes, the stitches fade, and they're done */
const marksLeft: { mark: THREE.Group; t0: number; k: number; ghost: boolean }[] = [];
function stepMarksLeft(dt: number) {
  for (let i = marksLeft.length - 1; i >= 0; i--) {
    const m = marksLeft[i], now = performance.now();
    if (now < m.t0) continue;
    m.k = still.matches ? 0 : Math.max(0, m.k - dt / 0.7);
    markLook(m.mark, m.k, 0.5, false);
    if (m.k > 0) continue;
    scene.remove(m.mark);
    const mats = new Set<THREE.Material>(); m.mark.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) mats.add(x.material as THREE.Material); });
    for (const x of mats) x.dispose();
    marksLeft.splice(i, 1);
  }
}
/** the arrival pointed at: its block (main.ts) or its slip, hovered or focused (ui/arrivals.ts) */
export const arrFocus: { block: string | null; slip: string | null } = { block: null, slip: null };
let shownArr: Block | null = null;
function firstInLine(): Block | null {
  let first: Block | null = null, firstAt = Infinity;
  for (const b of blocks.values()) if (b.arr && (b.s.arriving?.at ?? 0) < firstAt) { firstAt = b.s.arriving?.at ?? 0; first = b; }
  return first;
}
const focusedArr = () => {
  for (const k of [arrFocus.slip, arrFocus.block, tagFocus.block?.s.key]) { const f = k ? blocks.get(k) : undefined; if (f?.arr) return f; }
  return null;
};
function theArrival(): Block | null {
  for (const b of blocks.values()) if (b.arr && b.dragging) return b;
  return focusedArr() ?? firstInLine();
}
/** held, from the tray's edge: full size over the desk, small again over the tray */
function stepCarried(b: Block, dt: number) {
  const want = overTray ? ARR.s : 1, sc = b.group.scale.x + (want - b.group.scale.x) * Math.min(1, dt * 10);
  b.group.scale.setScalar(sc); b.arr!.halo.visible = false; b.arr!.aura.visible = false;
}
/** off the tray's edge to `to`, in an arc, growing to its size; then set down with weight */
function landOn(b: Block, to: THREE.Vector3) {
  b.landing = { k: still.matches ? 1 : 0, from: b.group.position.clone(), fromScale: b.group.scale.x, to: to.clone(), down: still.matches ? 1 : 0 };
  b.want.copy(to); b.at.copy(b.group.position);
  if (still.matches) setDownAt(b);
}
function stepLanding(b: Block, dt: number) {
  const L = b.landing!;
  if (L.k < 1) {
    L.k = Math.min(1, L.k + Math.min(dt, 1 / 30) / 0.62);
    const e = L.k < 0.5 ? 2 * L.k * L.k : 1 - (-2 * L.k + 2) ** 2 / 2, grow = 1 - (1 - L.k) ** 3;
    const arc = 0.1 * Math.sin(Math.PI * e) * Math.min(1, b.group.position.distanceTo(L.to) * 6 + 0.3);
    b.group.position.set(L.from.x + (L.to.x - L.from.x) * e, L.from.y + (L.to.y - L.from.y) * e + arc, L.from.z + (L.to.z - L.from.z) * e);
    b.group.scale.setScalar(L.fromScale + (1 - L.fromScale) * grow);
    b.foot.visible = e > 0.8;
    faceChair(b);
    if (L.k >= 1) setDownAt(b);
    return;
  }
  // set down: a squash, a small rebound, still (a damped bounce, a third of a second)
  L.down = Math.min(1, L.down + dt / 0.36);
  const sq = 0.13 * Math.exp(-4.5 * L.down) * Math.cos(L.down * Math.PI * 2.3) * (1 - L.down);
  b.group.position.copy(L.to);
  b.group.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
  if (L.down >= 1) { b.landing = undefined; b.group.scale.setScalar(1); b.at.copy(L.to); b.want.copy(L.to); b.group.position.copy(L.to); faceChair(b); }
}
/** the moment it touches the desk: a ring of dust, its name, a word for a screen reader */
function setDownAt(b: Block) {
  const L = b.landing!;
  if (b.markLeft) { b.markLeft.t0 = performance.now(); b.markLeft = undefined; }   // (in its ghost: the stitches fade)
  b.group.position.copy(L.to); b.foot.visible = true; faceChair(b);
  placing.delete(b.s.key);
  if (!still.matches) puff(L.to);
  if (!b.here) { b.here = document.createElement("div"); b.here.className = "here-line"; b.tag.prepend(b.here); }
  b.here.textContent = `${b.s.name} is here`;
  b.tag.classList.add("is-here"); b.hereUntil = performance.now() + 4200;
  arrivalHooks.landed(b.s);
}
// (the dust: a soft ring on the desk, widening and fading)
const dustTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, w * 0.18, w / 2, w / 2, w / 2);
  r.addColorStop(0, "rgba(255,246,228,0)"); r.addColorStop(0.55, "rgba(255,246,228,0.55)"); r.addColorStop(1, "rgba(255,246,228,0)");
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const dustGeo = new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2);
const puffs: { m: THREE.Mesh; k: number }[] = [];
function puff(p: THREE.Vector3) {
  const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ map: dustTex, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.position.set(p.x, TOP + 0.001, p.z); m.renderOrder = 1; scene.add(m);
  puffs.push({ m, k: 0 });
}
export function stepPuffs(dt: number) {
  for (const f of [...puffs]) {
    f.k = Math.min(1, f.k + dt / 0.55);
    f.m.scale.setScalar(0.7 + 0.75 * (1 - (1 - f.k) ** 2));
    (f.m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - f.k) ** 1.5;
    if (f.k >= 1) { scene.remove(f.m); (f.m.material as THREE.Material).dispose(); puffs.splice(puffs.indexOf(f), 1); }
  }
}
/** put a new one on the desk at the spot suggested for it (a tap, Put it there, Enter): it flies there; where, for the
 *  room; null if it isn't one waiting here */
export function putArrival(key: string): { x: number; z: number } | null {
  const b = blocks.get(key);
  if (!b?.arr || b.landing) return null;
  const to = b.arr.suggest.clone();
  placing.add(key); landOn(b, to); dropArr(b);
  return { x: to.x, z: to.z };
}
/** the room said no: it goes back to waiting at the tray's edge (the next room it's sent draws it so) */
export function notPlaced(key: string) {
  placing.delete(key);
  const b = blocks.get(key);
  if (!b) return;
  b.landing = undefined; b.leaving = undefined; b.tag.classList.remove("is-here");
}
export const isArriving = (b: Block) => !!b.arr;
