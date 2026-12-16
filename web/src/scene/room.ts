// The room: three walls of windows, a back wall with a door to the living room, a painting and a motto (the middle),
// the desk, the chair, the lamp, you, and outside, the far: the meadow, the lake, the hills and the mountain (the goal),
// the sky and the light. Made as Wayside makes its shop (app/src/scene/shop.js and kit/): plaster and boards drawn on
// canvases, timber with its edges eased, paper lamps that glow by evening with a halo and a pool of light, and the
// sun of the chosen city. Coordinates: metres; x across, y up, z toward you (the front window is at -z).
import { interior, placed } from "../interior.ts";
import * as THREE from "three";
import { scene, renderer } from "./kit.ts";
import { Mt, put, rb, rod, turned, drawTex, glowTex, halo, flatGlow, Batch, seeded, lerp, clamp, TAU } from "./make.ts";
import { WALLS, TONES, plasterMat, floorMat as boardsMat, drawGrain, grainMat, floorTex, FLOOR_ROUGH, type FloorKind } from "./surfaces.ts";
import { paperLantern, standingLamp, deskLamp as makeDeskLamp, type Lantern, type LampKind, type DeskLampKind } from "./kitparts/lamps.ts";
import { rubberPlant, cornerPlant, type PlantKind } from "./kitparts/plants.ts";
import { framed, drawMotto, artTex, type ArtKind } from "./kitparts/art.ts";
import { makeKit } from "../parts/kit.ts";
import buildChair from "../parts/builtin/chair.ts";
import buildPainting from "../parts/builtin/painting.ts";
import buildDesk from "../parts/builtin/desk.ts";
import { WORDMARK, drawWordmark, DAY, NIGHT } from "../logo.ts";
import { WOODS, GLOWS, isTone, type Glow, type Tone } from "../design.ts";
import { buildFar } from "./far.ts";
import { seeThrough } from "./occlude.ts";
import type { SkyLight } from "./sun.ts";

// width, height, front and back wall z, wall thickness: the person's interior (FUN-211: web/src/interior.ts), else the built-in
export const RW = interior.width, RH = interior.height, ZF = -1.25, ZB = interior.back, T = 0.14;
const WY0 = 0.85, WY1 = 2.35;                                    // window sill and head
export const DESK_Y = 0.74, DZ = -0.55, TOP = DESK_Y + 0.0225;   // the desk top's height and middle
export const CZ = 0.22, SEAT = 0.46;                             // the chair

// ---------- what the room is made of ----------
const TONE = TONES.oak;
/** the room's wood, as "The wood" dresses it (the shelf on the left wall wears it too: ./shelf.ts) */
export const timber = Mt(TONE.c, { roughness: 0.72 }), timberDark = Mt(TONE.dark, { roughness: 0.75 });
const wallM = plasterMat(WALLS.plaster), livingWallM = plasterMat(WALLS.butter);
const ceilM = Mt(WALLS.plaster.ceil, { roughness: 0.95 });
const PLASTER_PER = 3.2, FLOOR_PER = 2.9;
const boards = boardsMat("pale", 1);
const brass = Mt(0xb3915a, { roughness: 0.45, metalness: 0.6 });

/** a box whose UVs come from where its faces are in the room (u along the face, v up it, both over `per` metres), so
 *  plaster and boards run on unbroken from one piece of wall to the next */
function worldBox(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material | THREE.Material[], per: number, parent: THREE.Object3D = scene) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const px = P.getX(i) + x, py = P.getY(i) + y, pz = P.getZ(i) + z;
    if (Math.abs(N.getX(i)) > 0.5) uv.setXY(i, pz / per, py / per);
    else if (Math.abs(N.getZ(i)) > 0.5) uv.setXY(i, px / per, py / per);
    else uv.setXY(i, px / per, pz / per);
  }
  return put(parent, g, m, x, y, z);
}
const wall = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = wallM) => worldBox(w, h, d, x, y, z, m, PLASTER_PER);

// ---------- the window bars' light on the floor and walls ----------
// The bars cast no shadow (the desk and the blocks would wear their bands), so the floor, the walls and the rug find
// them themselves: from each point a ray toward the sun, and where it passes through a bar, less of the sun. Where something else shades the floor
// there is no sun left to take away, so nothing goes twice as dark.
const BARS_MAX = 8;
const bars: THREE.Box3[] = [];
const barU = {
  barC: { value: Array.from({ length: BARS_MAX }, () => new THREE.Vector3()) },     // a bar's middle,
  barH: { value: Array.from({ length: BARS_MAX }, () => new THREE.Vector3()) },     // its half size,
  barN: { value: Array.from({ length: BARS_MAX }, () => new THREE.Vector3()) },     // and its window's normal axis
  barCount: { value: 0 }, sunTo: { value: new THREE.Vector3(0, 1, 0) },
};
// a bar's shade at a point: the ray toward the sun crosses the bar's depth (taken at eight places through it, so a slant
// sun gives one broad band, not its two faces' lines); how far outside the bar's outline it passes, over a soft edge that widens with the distance (the sun is not a point)
const BAR_GLSL = /* glsl */ `
uniform vec3 barC[${BARS_MAX}]; uniform vec3 barH[${BARS_MAX}]; uniform vec3 barN[${BARS_MAX}]; uniform int barCount;
uniform vec3 sunTo; varying vec3 vBarW;
float barFace(vec3 o, vec3 d, vec3 c, vec3 h, vec3 n, float side) {
  float dn = dot(d, n);
  if (abs(dn) < 1e-4) return 0.0;
  float t = (dot(c + side * h * n, n) - dot(o, n)) / dn;
  if (t <= 0.0) return 0.0;
  vec3 q = abs(o + t * d - c) - h;
  q = mix(q, vec3(-1e3), n);                                  // the depth axis doesn't count
  float sd = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
  float w = max(t * 0.006, 0.002);
  return 1.0 - smoothstep(-w, w, sd);
}
float barLight() {
  vec3 d = normalize(sunTo);
  float lit = 1.0;
  for (int k = 0; k < ${BARS_MAX}; k++) {
    if (k >= barCount) break;
    float s = 0.0;
    for (int j = 0; j < 8; j++) s = max(s, barFace(vBarW, d, barC[k], barH[k], barN[k], -1.0 + float(j) * (2.0 / 7.0)));
    lit *= 1.0 - s;
  }
  return lit;
}`;
function barLit<M extends THREE.Material>(m: M): M {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    Object.assign(sh.uniforms, barU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vBarW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvBarW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    // the sun is the first directional light: three puts the ones that cast shadows first, and only it does
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + BAR_GLSL)
      .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace(
        "getDirectionalLightInfo( directionalLight, directLight );",
        "getDirectionalLightInfo( directionalLight, directLight );\n\t\t#if UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= barLight();\n\t\t#endif"));
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|bars";
  return m;
}
barLit(wallM); barLit(livingWallM); barLit(boards);

// ---------- floor, ceiling, walls ----------
worldBox(RW + T, 0.06, ZB - ZF + T, 0, -0.03, (ZF + ZB) / 2, boards, FLOOR_PER).castShadow = false;
worldBox(RW + T, 0.12, ZB - ZF + T, 0, RH + 0.06, (ZF + ZB) / 2, [ceilM, ceilM, ceilM, wallM, ceilM, ceilM], PLASTER_PER);
function wallX(z: number, a0: number, a1: number, y0: number, y1: number) {
  const L = -RW / 2 - T / 2, R = RW / 2 + T / 2;
  wall(a0 - L, RH, T, (L + a0) / 2, RH / 2, z);
  wall(R - a1, RH, T, (a1 + R) / 2, RH / 2, z);
  if (y0 > 0) wall(a1 - a0, y0, T, (a0 + a1) / 2, y0 / 2, z);
  wall(a1 - a0, RH - y1, T, (a0 + a1) / 2, (RH + y1) / 2, z);
}
function wallZ(x: number, a0: number, a1: number, y0: number, y1: number) {
  wall(T, RH, a0 - ZF, x, RH / 2, (ZF + a0) / 2);
  wall(T, RH, ZB - a1, x, RH / 2, (a1 + ZB) / 2);
  wall(T, y0, a1 - a0, x, y0 / 2, (a0 + a1) / 2);
  wall(T, RH - y1, a1 - a0, x, (RH + y1) / 2, (a0 + a1) / 2);
}

// ---------- the timber: beams across under the ceiling, posts in the corners, a skirting round the floor ----------
const BEAM_H = 0.17;
for (const z of [-0.45, 0.75, 1.95]) put(scene, rb(RW, BEAM_H, 0.15, 0.014), timber, 0, RH - BEAM_H / 2, z).castShadow = false;
for (const x of [-(RW / 2 - T / 2 - 0.07), RW / 2 - T / 2 - 0.07]) put(scene, rb(0.14, 0.14, ZB - ZF, 0.012), timber, x, RH - 0.07, (ZF + ZB) / 2).castShadow = false;
// (the posts, and the door below, fade when they stand between the camera and you: occlude.ts, FUN-173)
for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) seeThrough(put(scene, rb(0.16, RH, 0.16, 0.014), timber, x * (RW / 2 - T / 2 - 0.08), RH / 2, z < 0 ? ZF + T / 2 + 0.08 : ZB - T / 2 - 0.08));
function skirt(x0: number, x1: number, z: number, alongZ = false) {
  const L = Math.abs(x1 - x0);
  if (L < 0.02) return;
  const o = put(scene, rb(alongZ ? 0.022 : L, 0.08, alongZ ? L : 0.022, 0.006), timberDark, alongZ ? z : (x0 + x1) / 2, 0.04, alongZ ? (x0 + x1) / 2 : z);
  o.castShadow = false;
}
skirt(-RW / 2, RW / 2, ZF + T / 2 + 0.011);
skirt(-RW / 2, 0.55 - 0.07, ZB - T / 2 - 0.011); skirt(1.45 + 0.07, RW / 2, ZB - T / 2 - 0.011);
skirt(ZF, ZB, -RW / 2 + T / 2 + 0.011, true); skirt(ZF, ZB, RW / 2 - T / 2 - 0.011, true);

// ---------- windows: deep oak frames, a broad sill inside, glass you can just see ----------
const glassM = new THREE.MeshStandardMaterial({ color: 0xe6eef0, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.05, depthWrite: false });
const panes: THREE.Mesh[] = [];
/** a window in a wall: its opening runs a0..a1 along the wall and y0..y1 up it; sd is +1 if the room is on the
 *  wall's + side; alongZ for the side walls. mull: uprights at these places; tr: a transom at this height */
function windowIn(c: number, a0: number, a1: number, y0: number, y1: number, sd: number, alongZ: boolean, mull: number[], tr?: number): THREE.Group {
  const g = new THREE.Group(); scene.add(g);
  const W = a1 - a0, H = y1 - y0, mid = (a0 + a1) / 2;
  // everything is made as if the wall ran along x with the room at +z, then turned into place
  if (alongZ) { g.position.set(c, 0, mid); g.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; } else { g.position.set(mid, 0, c); g.rotation.y = sd > 0 ? 0 : Math.PI; }
  const J = 0.05, D = T + 0.02;
  put(g, rb(J, H + 2 * J, D, 0.01), timber, -W / 2 + J / 2, (y0 + y1) / 2, 0);                 // the jambs, the head
  put(g, rb(J, H + 2 * J, D, 0.01), timber, W / 2 - J / 2, (y0 + y1) / 2, 0);
  put(g, rb(W, J, D, 0.01), timber, 0, y1 - J / 2, 0);
  // the sill: broad and deep inside, a lip under it, an apron below
  put(g, rb(W + 0.16, 0.045, T / 2 + 0.2, 0.012), timber, 0, y0 + 0.0225, 0.1 - 0.02);
  put(g, rb(W + 0.06, 0.07, 0.02, 0.006), timberDark, 0, y0 - 0.05, T / 2 + 0.01);
  // a casing round it on the room's face
  for (const x of [-W / 2 - 0.035, W / 2 + 0.035]) put(g, rb(0.07, H + 0.07, 0.022, 0.008), timber, x, (y0 + y1) / 2 + 0.035, T / 2 + 0.011).castShadow = false;
  put(g, rb(W + 0.14, 0.07, 0.022, 0.008), timber, 0, y1 + 0.035, T / 2 + 0.011).castShadow = false;
  // the uprights and the transom, set back in the wall, where the glass is
  // (they cast no shadow: in the sun their long straight bands crossed the desk and cut the blocks' shadows in two,
  // FUN-215. The opening's own edges still throw the patch of light, and the floor and walls draw the bars in it
  // themselves: barLit below)
  const bs = mull.map((x) => put(g, rb(0.045, H, 0.07, 0.01), timber, x - mid, (y0 + y1) / 2, -0.01));
  if (tr) bs.push(put(g, rb(W, 0.045, 0.07, 0.01), timber, 0, tr, -0.01));
  g.updateMatrixWorld(true);
  for (const b of bs) { b.castShadow = false; if (bars.length < BARS_MAX) { const k = new THREE.Box3().setFromObject(b), i = bars.length; k.getCenter(barU.barC.value[i]); k.getSize(barU.barH.value[i]).multiplyScalar(0.5); barU.barN.value[i].set(alongZ ? 1 : 0, 0, alongZ ? 0 : 1); bars.push(k); } }
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * J, H - J), glassM);
  pane.position.set(0, (y0 + y1) / 2 - 0.005, -0.012); pane.renderOrder = 2; g.add(pane); panes.push(pane);
  return g;
}
// (a window the interior leaves out is wall: FUN-211)
/** the room's windows, by which wall (for wohn see: FUN-212) */
export const windowsOf: Partial<Record<"front" | "left" | "right", THREE.Group>> = {};
if (interior.windows.front) { wallX(ZF, -1.5, 1.5, WY0, WY1); windowsOf.front = windowIn(ZF, -1.5, 1.5, WY0, WY1, 1, false, [-0.5, 0.5], 2.02); }   // front: wide, toward the mountain
else wall(RW + T, RH, T, 0, RH / 2, ZF);
const SZ0 = -0.75, SZ1 = 0.25, SY0 = 1.0, SY1 = 2.05;                                                  // the sides: smaller, beside the desk
if (interior.windows.left) { wallZ(-RW / 2, SZ0, SZ1, SY0, SY1); windowsOf.left = windowIn(-RW / 2, SZ0, SZ1, SY0, SY1, 1, true, [(SZ0 + SZ1) / 2]); }
else wall(T, RH, ZB - ZF, -RW / 2, RH / 2, (ZF + ZB) / 2);
if (interior.windows.right) { wallZ(RW / 2, SZ0, SZ1, SY0, SY1); windowsOf.right = windowIn(RW / 2, SZ0, SZ1, SY0, SY1, -1, true, [(SZ0 + SZ1) / 2]); }
else wall(T, RH, ZB - ZF, RW / 2, RH / 2, (ZF + ZB) / 2);

// ---------- the back wall, behind you, with a door: open for the feeling of openness, closed from time to time ----------
const DX0 = placed.door - 0.45, DX1 = placed.door + 0.45, DH = 2.1;   // (where the interior puts it)
wallX(ZB, DX0, DX1, 0, DH);
{
  const W = DX1 - DX0, J = 0.045;
  for (const x of [DX0 + J / 2, DX1 - J / 2]) put(scene, rb(J, DH, T + 0.02, 0.008), timber, x, DH / 2, ZB);
  put(scene, rb(W, J, T + 0.02, 0.008), timber, (DX0 + DX1) / 2, DH - J / 2, ZB);
  // the casing, both faces
  for (const sd of [-1, 1]) {
    const z = ZB + sd * (T / 2 + 0.011);
    for (const x of [DX0 - 0.035, DX1 + 0.035]) put(scene, rb(0.07, DH + 0.07, 0.022, 0.008), timber, x, (DH + 0.07) / 2, z).castShadow = false;
    put(scene, rb(W + 0.14, 0.07, 0.022, 0.008), timber, (DX0 + DX1) / 2, DH + 0.035, z).castShadow = false;
  }
  put(scene, rb(W - 2 * J, 0.016, T + 0.04, 0.006), timberDark, (DX0 + DX1) / 2, 0.008, ZB).castShadow = false;   // the threshold
}
const doorM = grainMat(TONE, { rotated: true, rough: 0.7 }), panelM = grainMat(TONE, { rotated: true, rough: 0.72, light: 0.94 });
const doorBrass = brass.clone();                         // (its own: pointed at, the door warms, and only the door)
export const doorPivot = new THREE.Group(); doorPivot.position.set(DX1 - 0.047, 0, ZB + 0.045); scene.add(doorPivot); seeThrough(doorPivot);
{
  // a frame-and-panel door: stiles and rails of oak, two panels a little sunk, a brass knob on a round rose
  const W = DX1 - DX0 - 0.094, H = DH - 0.05, t = 0.042, cx = -W / 2, S = 0.11;
  for (const x of [cx - W / 2 + S / 2, cx + W / 2 - S / 2]) put(doorPivot, rb(S, H, t, 0.008), doorM, x, H / 2 + 0.008, 0);
  for (const [y, h] of [[0.008 + 0.11, 0.22], [0.008 + 0.98, 0.14], [0.008 + H - 0.07, 0.14]] as const) put(doorPivot, rb(W - 2 * S + 0.01, h, t, 0.008), doorM, cx, y, 0);
  for (const [y0, y1] of [[0.008 + 0.22, 0.008 + 0.91], [0.008 + 1.05, 0.008 + H - 0.14]] as const) {
    put(doorPivot, rb(W - 2 * S + 0.02, y1 - y0 + 0.02, t * 0.55, 0.012), panelM, cx, (y0 + y1) / 2, 0);
  }
  for (const sd of [-1, 1]) {
    const z = sd * (t / 2 + 0.006);
    const rose = put(doorPivot, new THREE.CylinderGeometry(0.026, 0.026, 0.008, 20), doorBrass, cx - W / 2 + 0.065, 1.0, z); rose.rotation.x = Math.PI / 2;
    const neck = put(doorPivot, new THREE.CylinderGeometry(0.008, 0.008, 0.04, 10), doorBrass, cx - W / 2 + 0.065, 1.0, z + sd * 0.02); neck.rotation.x = Math.PI / 2;
    put(doorPivot, new THREE.SphereGeometry(0.024, 20, 14), doorBrass, cx - W / 2 + 0.065, 1.0, z + sd * 0.045);
  }
  // hinges
  for (const y of [0.25, DH - 0.3]) put(doorPivot, new THREE.CylinderGeometry(0.008, 0.008, 0.09, 10), doorBrass, 0.002, y, 0.022);
}
let doorWant = 1, doorAngle = 1;
export function setDoor(open: boolean, now = false) { doorWant = open ? 1 : 0; if (now) doorAngle = doorWant; }
export const doorOpen = () => doorWant === 1;
/** the door's parts, for a click (FUN-199): main.ts makes them pickable */
export const doorParts: THREE.Object3D[] = [];
doorPivot.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.userData.door = true; doorParts.push(o); } });
/** pointed at: a soft warmth on its wood, so it says it can be clicked (its materials may be occlude.ts's copies by now) */
export function lightDoor(on: boolean) {
  doorPivot.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x.emissive) x.emissive.setHex(on ? 0x4a3418 : 0x000000);
  });
}

// ---------- through the door: the living room ----------
const lowTopM = Mt(0xffffff, { map: drawTex(1024, 256, drawGrain(TONE)), roughness: 0.6 });   // its low table's top, in the desk's wood
const LZ0 = ZB, LZ1 = ZB + 4.2, LX0 = -1.2, LX1 = 3.6;
const living: { lamp: Lantern; at: THREE.Vector3 } = {
  lamp: paperLantern(1, 0xffc985, { dayGlow: 0.05, nightGlow: 0.75 }),
  at: new THREE.Vector3(2.62, 0, LZ1 - 0.42),
};
{
  const lw = (w: number, h: number, d: number, x: number, y: number, z: number) => wall(w, h, d, x, y, z, livingWallM);
  worldBox(LX1 - LX0, 0.06, LZ1 - LZ0, (LX0 + LX1) / 2, -0.03, (LZ0 + LZ1) / 2, boards, FLOOR_PER).castShadow = false;
  worldBox(LX1 - LX0 + T, 0.12, LZ1 - LZ0 + T, (LX0 + LX1) / 2, RH + 0.06, (LZ0 + LZ1) / 2, [ceilM, ceilM, ceilM, livingWallM, ceilM, ceilM], PLASTER_PER);
  lw(T, RH, LZ1 - LZ0, LX0, RH / 2, (LZ0 + LZ1) / 2);
  lw(T, RH, LZ1 - LZ0, LX1, RH / 2, (LZ0 + LZ1) / 2);
  // its far wall, with a window over the sofa's left end
  const WX0 = LX0 + 1.6, WX1 = LX0 + 3.2;
  lw(WX0 - LX0 + T / 2, RH, T, (LX0 - T / 2 + WX0) / 2, RH / 2, LZ1);
  lw(LX1 + T / 2 - WX1, RH, T, (WX1 + LX1 + T / 2) / 2, RH / 2, LZ1);
  lw(WX1 - WX0, 0.9, T, (WX0 + WX1) / 2, 0.45, LZ1); lw(WX1 - WX0, RH - 2.1, T, (WX0 + WX1) / 2, (RH + 2.1) / 2, LZ1);
  windowIn(LZ1, WX0, WX1, 0.9, 2.1, -1, false, [(WX0 + WX1) / 2]);
  for (const z of [LZ0 + 1.3, LZ0 + 2.9]) put(scene, rb(LX1 - LX0, BEAM_H, 0.15, 0.014), timber, (LX0 + LX1) / 2, RH - BEAM_H / 2, z).castShadow = false;
  const sk = (x0: number, x1: number, z: number, alongZ = false) => put(scene, rb(alongZ ? 0.022 : x1 - x0, 0.08, alongZ ? x1 - x0 : 0.022, 0.006), timberDark, alongZ ? z : (x0 + x1) / 2, 0.04, alongZ ? (x0 + x1) / 2 : z).castShadow = false;
  sk(LX0, LX1, LZ1 - T / 2 - 0.011); sk(LZ0 + T / 2, LZ1, LX0 + T / 2 + 0.011, true); sk(LZ0 + T / 2, LZ1, LX1 - T / 2 - 0.011, true);

  // the rug: wool, woven in bands, a border round it, under the low table
  const rugTex = drawTex(512, 352, (c, w, h) => {
    c.fillStyle = "#d9ccb4"; c.fillRect(0, 0, w, h);
    const r = seeded(51);
    c.strokeStyle = "#a9553b"; c.lineWidth = 10; c.strokeRect(22, 22, w - 44, h - 44);
    c.strokeStyle = "#6f7d6a"; c.lineWidth = 4; c.strokeRect(42, 42, w - 84, h - 84);
    for (let x = 70; x < w - 70; x += 46) { c.fillStyle = "rgba(169,85,59,.55)"; c.beginPath(); c.moveTo(x, h / 2 - 18); c.lineTo(x + 14, h / 2); c.lineTo(x, h / 2 + 18); c.lineTo(x - 14, h / 2); c.fill(); }
    for (let i = 0; i < 16000; i++) { const v = r(); c.fillStyle = v < 0.5 ? "rgba(120,96,70,.08)" : "rgba(255,248,232,.1)"; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
  });
  put(scene, rb(2.3, 0.012, 1.58, 0.005), barLit(Mt(0xffffff, { map: rugTex, roughness: 1 })), 1.0, 0.006, LZ0 + 2.2).castShadow = false;

  // the sofa: a soft fabric with a sheen, on short turned legs, its cushions plump
  const SOFA = 0x7d8f86;
  const cloth = new THREE.MeshPhysicalMaterial({ color: SOFA, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color(0xc9d6cf), sheenRoughness: 0.55 });
  const cushion = new THREE.MeshPhysicalMaterial({ color: 0x879a90, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color(0xd2ddd6), sheenRoughness: 0.55 });
  const SX = 1.0, SZc = LZ1 - 0.5;
  put(scene, rb(2.0, 0.24, 0.82, 0.06, 4), cloth, SX, 0.26, SZc);
  put(scene, rb(2.0, 0.52, 0.2, 0.08, 4), cloth, SX, 0.56, SZc + 0.31).rotation.x = -0.08;
  for (const x of [SX - 0.93, SX + 0.93]) put(scene, rb(0.2, 0.44, 0.84, 0.08, 4), cloth, x, 0.35, SZc);
  for (const x of [SX - 0.42, SX + 0.42]) {
    put(scene, rb(0.82, 0.13, 0.64, 0.055, 4), cushion, x, 0.44, SZc - 0.06);
    put(scene, rb(0.8, 0.4, 0.15, 0.07, 4), cushion, x, 0.68, SZc + 0.18).rotation.x = -0.18;
  }
  const throwM = new THREE.MeshPhysicalMaterial({ color: 0xc98f5a, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(0xf0c79a), sheenRoughness: 0.6 });
  put(scene, rb(0.36, 0.3, 0.12, 0.05, 4), throwM, SX + 0.68, 0.64, SZc + 0.06).rotation.set(-0.3, -0.25, 0.12);
  for (const [x, z] of [[SX - 0.92, SZc - 0.33], [SX + 0.92, SZc - 0.33], [SX - 0.92, SZc + 0.33], [SX + 0.92, SZc + 0.33]]) rod(scene, new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 0.15, z), 0.018, 0.024, timberDark);

  // the low table: an oak top with its grain, eased all round, on four tapered legs
  const topM = [timber, timber, lowTopM, timber, timber, timber];
  put(scene, rb(0.92, 0.04, 0.52, 0.014), timber, 1.0, 0.36, LZ0 + 2.1).material = topM;
  for (const [x, z] of [[0.6, LZ0 + 1.9], [1.4, LZ0 + 1.9], [0.6, LZ0 + 2.3], [1.4, LZ0 + 2.3]]) rod(scene, new THREE.Vector3(x + (x < 1 ? -0.02 : 0.02), 0, z + (z < LZ0 + 2.1 ? -0.02 : 0.02)), new THREE.Vector3(x, 0.34, z), 0.014, 0.02, timberDark);
  // a book and a cup on it
  put(scene, rb(0.17, 0.028, 0.23, 0.004), Mt(0x3f5a6b, { roughness: 0.8 }), 0.82, 0.394, LZ0 + 2.05).rotation.y = 0.25;
  put(scene, turned([[0, 0], [0.03, 0], [0.034, 0.006], [0.042, 0.05], [0.044, 0.075], [0.04, 0.075], [0.037, 0.012], [0, 0.012]], 20), Mt(0xe9e2d4, { roughness: 0.45 }), 1.25, 0.38, LZ0 + 2.18);

  // the floor lantern by the sofa's right end
  living.lamp.g.position.copy(living.at); scene.add(living.lamp.g);
  // a rubber plant in the far left corner
  scene.add(rubberPlant(LX0 + T / 2 + 0.55, LZ1 - T / 2 - 0.5, seeded(4242), 1));

  // a bookshelf against the right wall, as Wayside's by its back doorway: oak, three shelves, books in muted cloth
  const sh = new THREE.Group(); sh.position.set(LX1 - T / 2, 0, LZ0 + 1.75); sh.rotation.y = -Math.PI / 2; scene.add(sh);
  const SHW = 1.0, SHH = 1.62, SHD = 0.3, SHZ = SHD / 2 + 0.01, B = Batch();
  const tm = Mt(0xffffff, { roughness: 0.72, vertexColors: true });
  B.add(rb(SHW + 0.04, 0.03, SHD + 0.02), tm, 0, SHH + 0.015, SHZ, null, null, TONE.c);
  B.add(rb(SHW, 0.06, SHD), tm, 0, 0.03, SHZ, null, null, TONE.dark);
  for (const s of [-1, 1]) B.add(rb(0.03, SHH, SHD), tm, s * (SHW / 2 - 0.015), SHH / 2, SHZ, null, null, TONE.c);
  B.add(new THREE.BoxGeometry(SHW - 0.04, SHH - 0.06, 0.012), tm, 0, SHH / 2 + 0.03, 0.016, null, null, TONE.dark);
  const SHELF_Y = [0.06, 0.45, 0.84, 1.23];
  SHELF_Y.slice(1).forEach((y) => B.add(rb(SHW - 0.05, 0.022, SHD - 0.02), tm, 0, y - 0.011, SHZ + 0.005, null, null, TONE.c));
  const BOOKS = [0x7a4a3a, 0x3f5a6b, 0xc9b38f, 0x5b6b4f, 0x8c3f3a, 0xe3d8c3, 0x2f3a4a, 0xb07a3e, 0x6e5a7a, 0xd9c7a0, 0x9a8f7a, 0x44553f];
  const bookM = Mt(0xffffff, { roughness: 0.82, vertexColors: true }), rbk = seeded(91);
  SHELF_Y.forEach((y0, row) => {
    let x = -SHW / 2 + 0.045;
    const end = SHW / 2 - 0.045, room = (row < 3 ? SHELF_Y[row + 1] - 0.022 : SHH) - y0 - 0.02;
    if (row === 3) { // the top shelf: a small pot and a few books lying
      B.add(turned([[0, 0], [0.06, 0], [0.07, 0.09], [0.066, 0.1], [0, 0.1]], 20), bookM, 0.28, y0, SHZ, null, null, 0xb8683f);
      B.add(new THREE.SphereGeometry(0.07, 12, 8), bookM, 0.28, y0 + 0.14, SHZ, null, [1, 0.8, 1], 0x5f7f4f);
    }
    while (x < end - 0.03 && !(row === 3 && x > 0.12)) {
      if (rbk() < 0.1 && end - x > 0.22) {
        let ph = 0;
        for (let k = 0, nk = 2 + Math.floor(rbk() * 3); k < nk; k++) {
          const lw2 = 0.17 + rbk() * 0.06, lh = 0.028 + rbk() * 0.02;
          B.add(new THREE.BoxGeometry(lw2, lh, 0.15 + rbk() * 0.05), bookM, x + 0.11 + (rbk() - 0.5) * 0.02, y0 + ph + lh / 2, SHZ + 0.02, [0, (rbk() - 0.5) * 0.2, 0], null, BOOKS[Math.floor(rbk() * BOOKS.length)]);
          ph += lh;
        }
        x += 0.25; continue;
      }
      if (rbk() < 0.08) { x += 0.04 + rbk() * 0.06; continue; }
      const bw = 0.022 + rbk() * 0.026, bh = Math.min(room, (0.62 + rbk() * 0.36) * room);
      let lean = 0;
      if (rbk() < 0.07) lean = -(0.12 + rbk() * 0.14);
      B.add(new THREE.BoxGeometry(bw, bh, 0.15 + rbk() * 0.06), bookM, x + bw / 2 + (lean ? bh * 0.06 : 0), y0 + (bh / 2) * Math.cos(lean), SHZ + 0.02 + (rbk() - 0.5) * 0.02, [0, 0, lean], null, BOOKS[Math.floor(rbk() * BOOKS.length)]);
      x += bw + 0.002 + (lean ? bh * 0.12 : 0);
    }
  });
  B.flush(sh, { cast: true });
  // a picture over the sofa, small: Wayside's sun print
  const sunTex = drawTex(256, 320, (c, w, h) => {
    c.fillStyle = "#efe9dd"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#c2643e"; c.beginPath(); c.arc(w / 2, 142, 74, 0, TAU); c.fill();
    c.fillStyle = "#56616e"; c.fillRect(34, 192, w - 68, 38); c.fillStyle = "#c9a06a"; c.fillRect(34, 240, w - 68, 10);
  });
  const pic = framed(0.42, 0.52, sunTex); pic.g.position.set(SX + 0.62, 1.42, LZ1 - T / 2); pic.g.rotation.y = Math.PI; scene.add(pic.g);
}

// ---------- the middle: a painting and a motto on the back wall, either side of the door ----------
// (built from its part on the kit, FUN-210: web/src/parts/builtin/painting.ts; the print the dressing picks goes in it)
const painting = (() => {
  const g = new THREE.Group();
  buildPainting(makeKit(g), { art: "hills", frame: 0x2a2a2a });
  const print = (g.getObjectByName("print") as THREE.Mesh).material as THREE.MeshStandardMaterial;
  return { g, print };
})();
export const paintingGroup = () => painting.g;
painting.g.position.set(placed.painting, 1.55, ZB - T / 2); painting.g.rotation.y = Math.PI; scene.add(painting.g);
const motto = framed(0.52, 0.34, null, { frame: TONE.dark, mat: 0.045 });
export const mottoGroup = () => motto.g;
motto.g.position.set(placed.motto, 1.5, ZB - T / 2);   // (clear of the door: interior.ts layout) motto.g.rotation.y = Math.PI; scene.add(motto.g);
let mottoText = "";
export function setMotto(text: string) {
  if (text === mottoText) return;
  mottoText = text;
  motto.print.map?.dispose();
  motto.print.map = drawTex(768, 360, drawMotto(text));
  motto.print.needsUpdate = true;
}

// ---------- the name by the door: a small enamel plate, "wohn" with its dot (FUN-170) ----------
// Where a house has its name, on the wall beside the door, at eye height. Cream enamel on a thin oak back; the letters
// printed on it, the dot a bead of its own that glows a little: the block's button, a light left on.
const PLATE_AT = new THREE.Vector3(placed.plate, 1.43, ZB - T / 2);   // (beside the door, wherever it is)
const PW = 0.24, PH = 0.1, FW = PW - 0.014, FH = PH - 0.014, PLATE_K = 900 / FW;
const plateM = Mt(0xf6eedd, { roughness: 0.32 }), plateFaceM = Mt(0xffffff, { roughness: 0.3 });
export const plateG = new THREE.Group();
/** the plate's face: its ground and the wordmark's ink (the kit's plates: cream, ink, brass, burnt wood) */
export function drawPlate(kind: string, tone: Tone | null = null) {
  const mH = 0.043, mW = (mH * WORDMARK.w) / WORDMARK.h;
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    const k = w / FW;
    if (kind === "wood" && tone) { drawGrain(tone)(c, w, h); c.fillStyle = "rgba(40,24,14,.12)"; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = kind === "ink" ? "#2f3d55" : kind === "brass" ? "#c4a46a" : "#F6EEDD"; c.fillRect(0, 0, w, h); }
    if (kind === "brass") { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "rgba(255,240,200,.35)"); gr.addColorStop(0.5, "rgba(255,240,200,0)"); gr.addColorStop(1, "rgba(90,60,20,.2)"); c.fillStyle = gr; c.fillRect(0, 0, w, h); }
    const ink = kind === "ink" ? NIGHT : kind === "brass" ? { ink: "#3a2a14", dot: DAY.dot } : kind === "wood" ? { ink: "#2a180e", dot: DAY.dot } : DAY;
    drawWordmark(c, (w - mW * k) / 2, (h - mH * k) / 2, mH * k, ink, false);
  };
}
{
  const g = plateG; g.position.copy(PLATE_AT); g.rotation.y = Math.PI; scene.add(g);
  put(g, rb(PW, PH, 0.01, 0.006), timberDark, 0, 0, 0.005);
  const mH = 0.043, mW = (mH * WORDMARK.w) / WORDMARK.h;
  plateFaceM.map = drawTex(900, Math.round(FH * PLATE_K), drawPlate("cream"));
  const plate = put(g, rb(FW, FH, 0.004, 0.004), plateM, 0, 0, 0.011);
  plate.castShadow = false;
  const print = new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.002, FH - 0.002), plateFaceM);
  print.position.set(0, 0, 0.0132); g.add(print);
  const dr = (WORDMARK.dot.r / WORDMARK.h) * mH;
  const dx = -mW / 2 + (WORDMARK.dot.x / WORDMARK.w) * mW, dy = mH / 2 - (WORDMARK.dot.y / WORDMARK.h) * mH;
  const bead = new THREE.Mesh(new THREE.SphereGeometry(dr, 16, 10), Mt(0xf2a93b, { emissive: 0xffb54a, emissiveIntensity: 0.9, roughness: 0.4 }));
  bead.scale.z = 0.45; bead.position.set(dx, dy, 0.0134); g.add(bead);
}

// ---------- the desk: an oak top with its grain, eased edges, aprons, four tapered legs ----------
const deskTopM = Mt(0xffffff, { roughness: 0.58 }), deskSideM = Mt(TONE.side, { roughness: 0.7 }), deskLegM = Mt(TONE.leg, { roughness: 0.66 });
function deskGrain(tone: Tone) {
  const grain = drawTex(1024, 256, drawGrain(tone), true);
  grain.repeat.set(1 / 2.2, 1 / 0.9); grain.offset.set(0.5, 0.5);
  return grain;
}
// (built from its part on the kit, FUN-210: web/src/parts/builtin/desk.ts, with the dressing's own materials)
export const deskG = new THREE.Group(); deskG.position.z = DZ; scene.add(deskG);
deskTopM.map = deskGrain(TONE);
buildDesk(makeKit(deskG), { top: deskTopM, side: deskSideM, legs: deskLegM });

const chairSeatM = Mt(TONE.seat, { roughness: 0.6 }), chairLegM = Mt(TONE.leg, { roughness: 0.66 });
/** the chair, whole: it slides back as you get up and in as you sit down (FUN-201; me.ts) */
export const chairG = new THREE.Group(); scene.add(chairG);
// ---------- the chair: built from its part on the kit (FUN-210, web/src/parts/builtin/chair.ts), with the dressing's own
// materials, so a redress still recolours it; `wohn own chair` copies that file into the room's folder ----------
/** the chair itself, where it stands in its sliding group (a part can stand in for it: FUN-210) */
export const chairAt = new THREE.Group(); chairAt.position.z = CZ; chairG.add(chairAt);
buildChair(makeKit(chairAt), { seat: chairSeatM, legs: chairLegM });

// ---------- the lamp on the desk: a small paper lantern on three wire feet ----------
const DESK_LAMP_AT = new THREE.Vector3(-0.68, TOP, DZ - 0.23);
let deskLamp = paperLantern(0.36, 0xffc985, { stem: 0.27, dayGlow: 0.05, nightGlow: 0.85 });
/** the built-ins a part in the room's folder can stand in for (FUN-209: scene/own.ts) */
export const deskLampGroup = () => deskLamp.g;
deskLamp.g.position.copy(DESK_LAMP_AT); scene.add(deskLamp.g);

// (you: me.ts, Wayside's felt figure at its laptop)

// ---------- the far ----------
const far = buildFar(scene);

// ---------- light: follows the sun of the chosen city; by evening the lamps (Wayside's shop.js, retuned for r187) ----------
// three r187's lights are physical: a directional or hemisphere light of intensity π lights a white face as r128's
// legacy light of 1 did, and a point light falls off by distance^decay. Wayside's numbers are multiplied through
// and then set by eye, as the colour pipeline is linear now (shade lifts, so the fill is lower than π times).
const hemi = new THREE.HemisphereLight(0xfff6ea, 0xc9b49a, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d6, 3);
// its shadow fitted to this room (FUN-215: across 12 m at 2048 it was a blur pushed 2 cm off each block's base by its
// bias, so the blocks floated, the main one in a smear): the room round the sun's target, finer, and barely biased
const SUN_D = 14;   // how far off the sun stands from its target
const SUN_R = Math.max(RW / 2, ZB - 1.2, 1.2 - ZF) + 0.5;
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0001; sun.shadow.normalBias = 0.002; sun.shadow.radius = 2.5; sun.shadow.blurSamples = 12;
// (its depth only as deep as the room, so the bias is a millimetre or two: over 40 m it was 1.6 cm, and the low sun
// stretched that into a lit gap between a block and its shadow)
Object.assign(sun.shadow.camera, { left: -SUN_R, right: SUN_R, top: SUN_R, bottom: -SUN_R, near: SUN_D - 2 * SUN_R, far: SUN_D + 2 * SUN_R });
scene.add(sun, sun.target); sun.target.position.set(0, TOP, 1.2);
// by night a faint cool light from the sky, no shadows; and a soft fill from the front, as Wayside's
const moon = new THREE.DirectionalLight(0x7d8cc0, 0); moon.position.set(-6, 9, -8); scene.add(moon);
const fill = new THREE.DirectionalLight(0xf6efe4, 0.5); fill.position.set(1.5, 3, -6); scene.add(fill);

// the desk lamp's light, its halo, and its pool on the desk
let GLOW: Glow = GLOWS.warm;
const lampAt = deskLamp.g.position.clone().add(deskLamp.center);
const lampLight = new THREE.PointLight(GLOW.light, 0, 6, 1.25);
lampLight.position.copy(lampAt); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024); lampLight.shadow.radius = 3; lampLight.shadow.bias = -0.002; lampLight.shadow.camera.near = 0.09;
scene.add(lampLight);
const lampHalo = halo(glowTex(GLOW.halo), 0.75); lampHalo.position.copy(lampAt); scene.add(lampHalo);
const deskPool = flatGlow(glowTex(GLOW.pool), 0.62, 0); deskPool.position.set(lampAt.x + 0.18, TOP + 0.002, lampAt.z + 0.12); scene.add(deskPool);
// a faint warm fill for the whole room in the evening, so no corner falls into the cool night light; and the lamps'
// light coming back off the walls behind you, low
const roomFill = new THREE.PointLight(GLOW.fill, 0, 9, 1.2); roomFill.position.set(-0.4, 2.5, 0.2); scene.add(roomFill);
const backFill = new THREE.PointLight(GLOW.back, 0, 6, 1.3); backFill.position.set(0, 1.45, 1.9); scene.add(backFill);
// the living room: its floor lantern, the halo round it, and a warm fill there, so the doorway glows
let livingAt = living.at.clone().add(living.lamp.center);
const livingLight = new THREE.PointLight(GLOW.light, 0, 7, 1.3); livingLight.position.copy(livingAt); livingLight.castShadow = true; livingLight.shadow.mapSize.set(512, 512); livingLight.shadow.radius = 3; livingLight.shadow.bias = -0.003; scene.add(livingLight);
const livingHalo = halo(glowTex(GLOW.halo), 1.3); livingHalo.position.copy(livingAt); scene.add(livingHalo);
const livingFill = new THREE.PointLight(GLOW.fill, 0, 7, 1.2); livingFill.position.set(1.0, 2.3, ZB + 2.0); scene.add(livingFill);
// the floor lamp beside the desk (FUN-185), when there is one: its own light (no shadows: the desk lamp's has them) and halo
const FLOOR_LAMP_AT = new THREE.Vector3(-1.3, 0, DZ - 0.33);
let floorLamp: Lantern | null = null;
export const floorLampGroup = () => floorLamp?.g ?? null;
const floorLampAt = new THREE.Vector3();
const floorLight = new THREE.PointLight(GLOW.light, 0, 5, 1.4); scene.add(floorLight);
const floorHalo = halo(glowTex(GLOW.halo), 1.0); floorHalo.visible = false; scene.add(floorHalo);
let deskLampOn = true;

let L: SkyLight | null = null;
const tint = (c: THREE.Color, a: number, b: number, t: number) => c.setHex(a).lerp(new THREE.Color(b), t);
export function applySky(t: SkyLight, ease: number) {
  if (!L || !ease) L = { sun: t.sun, night: t.night, glow: t.glow, dir: t.dir.clone() };
  else {
    const k = Math.min(1, ease);
    L.sun += (t.sun - L.sun) * k; L.night += (t.night - L.night) * k; L.glow += (t.glow - L.glow) * k; L.dir.lerp(t.dir, k).normalize();
  }
  const { sun: s, night: n, glow: gl, dir: d } = L;
  far.apply(L);
  tint(hemi.color, 0xfff6ea, 0xffe2c8, gl * 0.5); hemi.color.lerp(new THREE.Color(0x4e5272), n);
  tint(hemi.groundColor, 0xc9b49a, 0x3a2d23, n);
  hemi.intensity = lerp(1.55, 1.0, n);
  // low, the sun is weaker and warmer; high, it lights no brighter than a mid-afternoon (Wayside: or the cream burns out)
  tint(sun.color, 0xfff0d6, 0xffae70, gl);
  sun.intensity = 3.6 * s * (1 - 0.45 * gl) * Math.min(1, 0.6 / Math.max(d.y, 0.05)); sun.visible = s > 0.002;
  sun.position.copy(d).multiplyScalar(SUN_D).add(sun.target.position);
  barU.sunTo.value.copy(d); barU.barCount.value = sun.visible ? bars.length : 0;
  moon.intensity = 0.35 * n;
  fill.intensity = lerp(0.7, 0.12, n);
  // the lamps come up through the dusk, as the sky goes
  const lamp = clamp((n - 0.05) / 0.6, 0, 1);
  const dl = deskLampOn ? lamp : 0;
  lampLight.intensity = 1.3 * dl; lampHalo.material.opacity = 0.22 * dl; deskPool.material.opacity = 0.26 * dl;
  deskLamp.set(lamp); living.lamp.set(lamp);
  if (floorLamp) { floorLamp.set(lamp); floorLight.intensity = 1.5 * lamp; floorHalo.material.opacity = 0.18 * lamp; }
  livingLight.intensity = 2.2 * lamp; livingHalo.material.opacity = 0.14 * lamp; livingFill.intensity = 0.9 * lamp;
  roomFill.intensity = 1.7 * lamp; backFill.intensity = 1.1 * lamp;
  // the glass shows a little more once it is dark outside, as glass does
  glassM.opacity = lerp(0.05, 0.14, n); tint(glassM.color, 0xe6eef0, 0x9aa4b4, n);
  renderer.toneMappingExposure = 1.0;
}

/** the door's swing, and the far's own slow movement (the lake), each frame */
export function stepDoor(dt: number) {
  doorAngle += (doorWant - doorAngle) * Math.min(1, dt * 2.5);
  doorPivot.rotation.y = -doorAngle * 1.75;
  far.step(dt);
}

// the room's inside, for the camera: it never backs through a wall, nor up into the beams
export const ROOM = { x0: -RW / 2 + 0.12, x1: RW / 2 - 0.12, z0: ZF + 0.12, z1: ZB - 0.12, y0: 0.15, y1: RH - BEAM_H - 0.08 };

// ---------- dressing (FUN-176): each part of the kit done again on what is there, as Wayside's shop dresses ----------
// A colour or a drawing is done again on the material every piece of that part shares (the timber, the walls, the floor,
// the desk, the chair, the plate); a part with a shape of its own is made again (the lamps, the plant). The Study is the
// room as it was built above, so a room in the Study is never touched. ./dressing.ts calls these from the design.
const swapMap = (m: THREE.MeshStandardMaterial, t: THREE.Texture | null) => {
  const old = m.map; m.map = t; if (old && old !== t) old.dispose(); m.needsUpdate = true;
};
export function setWood(id: keyof typeof WOODS) {
  const w = WOODS[id];
  timber.color.setHex(w.c); timberDark.color.setHex(w.dark);
  // the door: the wood's grain, or a flat coat of paint
  const opts = [[doorM, { rotated: true, rough: 0.7 }], [panelM, { rotated: true, rough: 0.72, light: 0.94 }]] as const;
  for (const [m, o] of opts) {
    if (isTone(id)) { const fresh = grainMat(TONES[id], o); swapMap(m, fresh.map); m.color.copy(fresh.color); fresh.dispose(); }
    else { swapMap(m, null); m.color.setHex(w.c).multiplyScalar("light" in o ? o.light : 1); }
  }
}
export function setWalls(id: keyof typeof WALLS) {
  const fresh = plasterMat(WALLS[id]); swapMap(wallM, fresh.map); fresh.dispose();
  ceilM.color.setHex(WALLS[id].ceil);
}
export function setFloor(kind: FloorKind) {
  swapMap(boards, floorTex(kind, 1)); boards.roughness = FLOOR_ROUGH[kind] ?? 0.7;
}
export function setDesk(id: keyof typeof TONES) {
  const t = TONES[id];
  swapMap(deskTopM, deskGrain(t)); deskSideM.color.setHex(t.side); deskLegM.color.setHex(t.leg);
  swapMap(lowTopM, drawTex(1024, 256, drawGrain(t)));
  plateTone = t; if (plateKind === "wood") setPlate("wood", true);
}
export function setChair(id: keyof typeof TONES) {
  const t = TONES[id]; chairSeatM.color.setHex(t.seat); chairLegM.color.setHex(t.leg);
}
let lampKind: DeskLampKind | "none" = "paper", floorKind: LampKind | "none" = "none";
/** the lamps (FUN-185): one for the desk, or none; one for the floor beside it, or none; and the light they share. The
 *  living room's lamp by the sofa is the floor lamp's kind, or paper when there's none */
export function setLamp(kind: DeskLampKind | "none", floor: LampKind | "none", glow: keyof typeof GLOWS) {
  const g = GLOWS[glow], newGlow = g !== GLOW;
  GLOW = g;
  if (kind !== lampKind || newGlow) {
    scene.remove(deskLamp.g); deskLamp.dispose?.();
    deskLamp = makeDeskLamp(kind === "none" ? "paper" : kind, g.shade);
    deskLamp.g.position.copy(DESK_LAMP_AT);
    // a lamp with an arm reaches over the desk, toward where you sit
    if (kind === "task") deskLamp.g.rotation.y = -Math.atan2(CZ - 0.2 - DESK_LAMP_AT.z, 0 - DESK_LAMP_AT.x);
    deskLamp.g.visible = kind !== "none"; deskLampOn = kind !== "none";
    scene.add(deskLamp.g); deskLamp.g.updateMatrixWorld(true);
    lampKind = kind;
    lampAt.copy(deskLamp.center); deskLamp.g.localToWorld(lampAt);
    lampLight.position.copy(lampAt); lampHalo.position.copy(lampAt);
    lampLight.castShadow = deskLampOn; lampHalo.visible = deskLampOn; deskPool.visible = deskLampOn;
    deskPool.position.set(lampAt.x + (kind === "task" ? 0.08 : 0.18), TOP + 0.002, lampAt.z + 0.12);
  }
  if (floor !== floorKind || newGlow) {
    if (floorLamp) { scene.remove(floorLamp.g); floorLamp.dispose?.(); floorLamp = null; }
    if (floor !== "none") {
      floorLamp = standingLamp(floor, 1, g.shade, { dayGlow: 0.05, nightGlow: 0.75 });
      floorLamp.g.position.copy(FLOOR_LAMP_AT);   // (the enamel one's foot is out to the left, its shade toward the desk)
      scene.add(floorLamp.g); floorLamp.g.updateMatrixWorld(true);
      floorLampAt.copy(floorLamp.center); floorLamp.g.localToWorld(floorLampAt);
      floorLight.position.copy(floorLampAt); floorHalo.position.copy(floorLampAt);
    }
    floorLight.visible = floorHalo.visible = floor !== "none";
    scene.remove(living.lamp.g); living.lamp.dispose?.();
    const lk = floor === "none" ? "paper" : floor;
    living.lamp = standingLamp(lk, 1, g.shade, { dayGlow: 0.05, nightGlow: 0.75 });
    living.lamp.g.position.copy(living.at); scene.add(living.lamp.g);
    livingAt = living.at.clone().add(living.lamp.center);
    livingLight.position.copy(livingAt); livingHalo.position.copy(livingAt);
    floorKind = floor;
  }
  if (newGlow) {
    lampLight.color.setHex(g.light); livingLight.color.setHex(g.light); floorLight.color.setHex(g.light);
    roomFill.color.setHex(g.fill); livingFill.color.setHex(g.fill); backFill.color.setHex(g.back);
    for (const [m, rgb] of [[lampHalo.material, g.halo], [livingHalo.material, g.halo], [floorHalo.material, g.halo], [deskPool.material, g.pool]] as const) {
      const old = m.map; m.map = glowTex(rgb); old?.dispose(); m.needsUpdate = true;
    }
  }
}
/** where the desk lamp's light is, for its mark */
export const lampMark = () => lampAt.clone().add(new THREE.Vector3(0, 0.12, 0));
/** where the floor lamp is (or would stand), for its mark */
export const floorLampMark = () => floorLamp ? floorLampAt.clone().add(new THREE.Vector3(0, 0.1, 0)) : FLOOR_LAMP_AT.clone().setY(1.05);

// the plant: a small one on the front window's broad sill, left of the desk, where you see it from your chair (Wayside's
// corner plants, made small: their pot on the sill, their back to the glass)
export const PLANT_AT = new THREE.Vector3(-1.12, WY0 + 0.045, ZF + 0.1);
export const plantG = new THREE.Group(); plantG.position.copy(PLANT_AT); plantG.scale.setScalar(0.4); scene.add(plantG);
export function setPlant(kind: PlantKind | "none") {
  for (const c of [...plantG.children]) { plantG.remove(c); c.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
  if (kind !== "none") plantG.add(cornerPlant(kind, 0, 0, seeded(7731), -1));
}
export function setArt(kind: ArtKind | "none") {
  painting.g.visible = kind !== "none";
  if (kind !== "none") { const old = painting.print.map; painting.print.map = artTex(kind); old?.dispose(); painting.print.needsUpdate = true; }
}
export const PAINTING_AT = painting.g.position;
let plateKind = "cream", plateTone: Tone = TONE;
export function setPlate(kind: string, again = false) {
  if (kind === plateKind && !again) return;
  plateKind = kind;
  plateM.color.setHex(kind === "ink" ? 0x2f3d55 : kind === "brass" ? 0xc4a46a : kind === "wood" ? plateTone.c : 0xf6eedd);
  plateM.metalness = kind === "brass" ? 0.55 : 0; plateM.roughness = kind === "brass" ? 0.38 : kind === "wood" ? 0.7 : 0.32;
  swapMap(plateFaceM, drawTex(900, Math.round(FH * PLATE_K), drawPlate(kind, plateTone)));
  plateFaceM.metalness = kind === "brass" ? 0.45 : 0; plateFaceM.roughness = plateM.roughness;
}
export { PLATE_AT };
export const setView = (season: string) => far.season(season);
/** the far, for what a mark's line of sight may skip */
export const farGroup = far.group;
