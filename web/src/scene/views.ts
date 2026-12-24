// The two views, first person and second person, on Wayside's camera (world.js placeCamera): the camera sits at
// target + h·d, h = (sin yaw·cos el, sin el, cos yaw·cos el), looking at the target. Dragging turns all the way round
// (yaw − dx·0.006, pitch + dy·0.003); past the tilt's ends the view gives a little and springs back; no coasting.
import * as THREE from "three";
import { camera } from "./kit.ts";
import { SEAT, CZ, ROOM, TOP, DZ } from "./room.ts";
import { EYE, showMe, headTop, onSeat } from "./me.ts";
import { SIT_AT, LIE_AT } from "./sofa.ts";

/** what stands in the room that the view mustn't back into (the shelf, FUN-189): it stops in front of them, as at a wall */
export const blockers: THREE.Box3[] = [];
const camRay = new THREE.Ray(), camHit = new THREE.Vector3(), camDir = new THREE.Vector3();

export type ViewName = "first" | "second";
const VIEWS: Record<ViewName, { label: string; target: THREE.Vector3; dist: number; el: number; fov: number; el0: number; el1: number; all: boolean }> = {
  first: { label: "First person", target: EYE, dist: 0.02, el: 0.32, fov: 62, el0: -0.75, el1: 1.0, all: false },
  second: { label: "Second person", target: new THREE.Vector3(0, SEAT + 0.55, CZ - 0.12), dist: 1.6, el: 0.62, fov: 50, el0: -0.3, el1: 1.25, all: true },
};
// on the sofa (FUN-193) the second person can't stand behind you as at the desk: the back wall is half a metre away.
// It goes up by the wall instead and looks down over your shoulder, wider, you at the bottom of the picture and the desk
// and its blocks across the room above you
const AT_DESK = { target: VIEWS.second.target.clone(), el: VIEWS.second.el, dist: VIEWS.second.dist, fov: VIEWS.second.fov };
const SITTING = { target: new THREE.Vector3(SIT_AT.x, 0.76, 1.25), el: 0.74, dist: 1.8, fov: 62 };
const LYING = { target: new THREE.Vector3(LIE_AT.x - 0.3, 0.56, 1.2), el: 0.66, dist: 1.75, fov: 64 };
onSeat((s) => {
  const to = s === "desk" ? AT_DESK : s === "sit" ? SITTING : LYING, V = VIEWS.second;
  V.target.copy(to.target); V.el = to.el; V.dist = to.dist; V.fov = to.fov;
  if (view === "second") setPitch(0);
});
export const viewLabels = Object.entries(VIEWS).map(([k, v]) => [k as ViewName, v.label] as const);

export let view: ViewName = "second";
const S = { pitchRaw: 0, zoomRaw: 1, yaw: 0, yawT: 0, yawV: 0, pitch: 0, pitchT: 0, pitchV: 0, zoom: 1, zoomT: 1, zoomV: 0, wallK: 1, lift: 0 };
const tgt = VIEWS[view].target.clone();
let dist = VIEWS[view].dist, fov = VIEWS[view].fov;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function band(v: number, a: number, b: number, give: number) {
  if (v < a) return a - give * (1 - 1 / (((a - v) * 0.55) / give + 1));
  if (v > b) return b + give * (1 - 1 / (((v - b) * 0.55) / give + 1));
  return v;
}
const PITCH_GIVE = 0.08, ZOOM_GIVE = 0.16, ZOOM_MIN = 0.5, ZOOM_MAX = 2.2;
const pitchEnds = (): [number, number] => { const V = VIEWS[view]; return [V.el0 - V.el, V.el1 - V.el]; };
function setPitch(raw: number) { const e = pitchEnds(); S.pitchRaw = raw; S.pitchT = band(raw, e[0], e[1], PITCH_GIVE); }
function setZoom(raw: number) { S.zoomRaw = raw; S.zoomT = Math.exp(band(Math.log(Math.max(raw, 1e-3)), Math.log(ZOOM_MIN), Math.log(ZOOM_MAX), ZOOM_GIVE)); }
function spring(x: number, v: number, to: number, dt: number, k: number): [number, number] {
  const c = 2 * 0.74 * Math.sqrt(k), n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let i = 0; i < n; i++) { v += (k * (to - x) - c * v) * h; x += v * h; }
  return [x, v];
}

/** the view's turn, for what you see (sight.ts): yaw 0 faces the front window, pitch 0 is the view's resting tilt */
export const viewTurn = () => ({ yaw: S.yaw, pitch: S.pitch, zoom: S.zoom });
/** what the camera looks at now (FUN-173 keeps it in sight) */
export const viewAim = () => look;

export function setView(v: ViewName) {
  if (v === view) return;
  view = v; setPitch(0); setZoom(1); showMe(VIEWS[v].all);
}
export function startView(v: ViewName, yaw = 0, zoom = 1, pitch = 0) {
  view = v; S.yaw = S.yawT = yaw; showMe(VIEWS[v].all);
  tgt.copy(VIEWS[v].target); dist = VIEWS[v].dist; fov = VIEWS[v].fov;   // (there at once, not eased in from second person)
  // (for screenshots: ?zoom= closer or further than the wheel goes, ?pitch= up or down)
  S.zoom = S.zoomT = S.zoomRaw = zoom; S.pitch = S.pitchT = S.pitchRaw = pitch;
}

// ---------- facing you, while "How you look" is open (FUN-169; the person: "if there is no preview here, should zoom to
// the angle for seeing the avatar better") ----------
// The camera comes round in front of you, a little turned (as Wayside's door shows its figure), level with your chest,
// and the picture slides right so you stand clear of the panel at the top left; on Done it goes back to where it was.
// A drag turns round you meanwhile. Eased in and out (M.k), as the angles go: never through your head.
const M = { on: false, k: 0, yaw: Math.PI - 0.55, yawT: Math.PI - 0.55, el: 0.12, elT: 0.12, clear: 0 };
const meAt = new THREE.Vector3(), mTgt = new THREE.Vector3(), look = new THREE.Vector3();
export function lookAtMe(on: boolean, clearPx = 0) {
  if (on && !M.on) { M.yaw = M.yawT = Math.PI - 0.55; M.el = M.elT = 0.12; }
  M.on = on; M.clear = clearPx;
  showMe(on || VIEWS[view].all);
}
const smooth = (k: number) => k * k * (3 - 2 * k);
const angleTo = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------- up close to the shelf (FUN-214; the person: "I need to have a camera angle that either free or go closer to
// shelf") ----------
// The camera comes to stand in front of the shelf, the spines readable, looking at it square on (or at what you took
// out of it, held in front of it); as "How you look" does, eased in and out. Meanwhile a drag looks round a little and
// the wheel comes closer or goes back: free, about the shelf. Where to look comes from the shelf (scene/shelf.ts).
const C = { on: false, k: 0, yaw: 0, yawT: 0, el: 0.05, elT: 0.05, d: 1.2, dT: 1.2, at: new THREE.Vector3(), atT: new THREE.Vector3(), face: Math.PI / 2, w: 0 };
// (upright, FUN-324: at the shelf's distance a phone held upright saw a strip 0.6 m across, only its boards; there the
// view is wider and stands back as far as what must be seen across needs: the whole shelf, or what you hold)
const SHELF_FOV = 44, SHELF_FOV_UP = 66;
const shelfFov = () => camera.aspect < 0.9 ? SHELF_FOV_UP : SHELF_FOV;
const shelfFit = (d: number) => {
  if (!C.w || camera.aspect >= 0.9) return d;
  const across = Math.tan(THREE.MathUtils.degToRad(SHELF_FOV_UP) / 2) * Math.max(0.3, camera.aspect);
  return Math.min(2.9, Math.max(d, C.w / 2 / across));
};
/** go up close to the shelf (at: what to look at; face: the way it faces, the camera's yaw; d: how far) or come away */
export function lookAtShelf(on: boolean, at?: THREE.Vector3, face = Math.PI / 2, d = 1.2, w = 0) {
  if (on && at) {
    if (!C.on && C.k === 0) C.at.copy(at);
    C.atT.copy(at); C.face = face; C.w = w; C.dT = shelfFit(d);
    if (!C.on) { C.yawT = face; C.elT = 0.05; }
  }
  C.on = on;
}
export const shelfView = () => C.on;

// a drag of the view
let from: { yaw: number; pitch: number } | null = null;
export function turnStart() { from = M.on ? { yaw: M.yawT, pitch: M.elT } : C.on ? { yaw: C.yawT, pitch: C.elT } : { yaw: S.yawT, pitch: S.pitchRaw }; }
export function turnBy(dx: number, dy: number) {
  if (!from) return;
  if (M.on) { M.yawT = from.yaw - dx * 0.006; M.elT = clamp(from.pitch + dy * 0.003, -0.25, 0.9); return; }
  // (at the shelf: round it a little, never round behind it)
  // (a soft stop at its ends, as the tilt has: it gives a little, then springs back when you let go, FUN-220)
  if (C.on) { C.yawT = C.face + band(from.yaw - dx * 0.004 - C.face, -SHELF_TURN, SHELF_TURN, 0.12); C.elT = band(from.pitch + dy * 0.003, -0.35, 0.65, 0.06); return; }
  S.yawT = from.yaw - dx * 0.006; setPitch(from.pitch + dy * 0.003);
}
export function turnEnd() {
  from = null;
  if (C.on) { C.yawT = clamp(C.yawT, C.face - SHELF_TURN, C.face + SHELF_TURN); C.elT = clamp(C.elT, -0.35, 0.65); return; }
  if (!M.on) setPitch(clamp(S.pitchRaw, ...pitchEnds()));
}
const SHELF_TURN = 0.75;

let zoomLet: ReturnType<typeof setTimeout> | undefined;
export function wheel(e: WheelEvent) {
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;       // a trackpad's pinch comes as the wheel with Ctrl
  if (C.on) { C.dT = clamp(C.dT * Math.exp(clamp(dy, -60, 60) * (e.ctrlKey ? 0.01 : 0.0015)), 0.45, Math.max(2.2, shelfFit(0))); return; }
  if (view !== "second") return;
  setZoom(S.zoomRaw * Math.exp(clamp(dy, -60, 60) * (e.ctrlKey ? 0.01 : 0.0015)));
  clearTimeout(zoomLet);
  zoomLet = setTimeout(() => setZoom(clamp(S.zoomRaw, ZOOM_MIN, ZOOM_MAX)), 160);
}

// two fingers on the room (FUN-319: "When I'm using two fingers, it's zooming the window not the scene"): apart, nearer;
// together, farther; as the wheel does, with its ends and the give at them. (Toward the room's own middle, as the wheel:
// the camera keeps its orbit round you, FUN-220.) `scale`: how far apart the fingers are now, to when they came down
let pinchFrom: { zoom: number; d: number } | null = null;
export function pinchStart() { pinchFrom = { zoom: S.zoomRaw, d: C.dT }; }
export function pinchBy(scale: number) {
  if (!pinchFrom || !(scale > 0)) return;
  if (C.on) { C.dT = clamp(pinchFrom.d / scale, 0.45, Math.max(2.2, shelfFit(0))); return; }
  if (view !== "second") return;
  setZoom(pinchFrom.zoom / scale);
}
export function pinchEnd() {
  pinchFrom = null;
  if (!C.on && view === "second") setZoom(clamp(S.zoomRaw, ZOOM_MIN, ZOOM_MAX));
}

// ---------- held upright (FUN-327) ----------
// A screen taller than wide sees a narrow slice of what a wide one sees: at the desk's own framing a phone showed mostly
// window and floor, the desk a strip, blocks at its sides cut and you in its middle. Upright, the second person frames
// the desk instead: it looks at the middle of what's on it, from higher and further back, a wider view (only ~42°
// across, upright), at the distance that fits the blocks furthest out, so all of them are in the picture and you're low
// in it. It eases over as the phone turns.
let deskXs: number[] = [], atDesk = true, up = 0;
const _t = new THREE.Vector3();
/** where the blocks on the desk stand, across it (x), for the upright framing */
export function setDeskBlocks(xs: number[]) { deskXs = xs; }
onSeat((s) => { atDesk = s === "desk"; });
const UP = { target: new THREE.Vector3(), fov: 72, el: 1.0 };
function upright(): { target: THREE.Vector3; dist: number; fov: number; el: number } {
  const lo = Math.min(-0.35, ...deskXs) - 0.16, hi = Math.max(0.35, ...deskXs) + 0.16;
  const half = (hi - lo) / 2, across = Math.tan(THREE.MathUtils.degToRad(UP.fov) / 2) * Math.max(0.3, camera.aspect);
  UP.target.set((lo + hi) / 2 * 0.6, TOP + 0.08, DZ + 0.12);
  return { target: UP.target, dist: Math.min(2.8, Math.max(1.4, half / across + 0.2)), fov: UP.fov, el: UP.el };
}

// (for screenshots: ?cam=x,y,z,tx,ty,tz holds the camera there, looking at that)
const fixed = (() => { const v = new URLSearchParams(location.search).get("cam")?.split(",").map(Number); return v?.length === 6 && v.every(Number.isFinite) ? v : null; })();
export function placeCamera(dt: number) {
  if (fixed) { camera.position.set(fixed[0], fixed[1], fixed[2]); camera.fov = 40; camera.updateProjectionMatrix(); camera.lookAt(fixed[3], fixed[4], fixed[5]); look.set(fixed[3], fixed[4], fixed[5]); return; }
  const V = VIEWS[view], k = Math.min(1, dt * 4);
  // (upright at the desk, the desk's framing, eased in as the phone turns: FUN-327)
  up += ((view === "second" && atDesk && camera.aspect < 0.9 ? 1 : 0) - up) * Math.min(1, dt * 3);
  const U = up > 0.001 ? upright() : null;
  if (U) {
    tgt.lerp(_t.copy(V.target).lerp(U.target, up), k);
    dist += (V.dist + (U.dist - V.dist) * up - dist) * k; fov += (V.fov + (U.fov - V.fov) * up - fov) * k;
  } else { tgt.lerp(V.target, k); dist += (V.dist - dist) * k; fov += (V.fov - fov) * k; }
  [S.yaw, S.yawV] = spring(S.yaw, S.yawV, S.yawT, dt, 110);
  [S.pitch, S.pitchV] = spring(S.pitch, S.pitchV, S.pitchT, dt, 110);
  [S.zoom, S.zoomV] = spring(S.zoom, S.zoomV, S.zoomT, dt, 170);
  let el = clamp((U ? V.el + (U.el - V.el) * up : V.el) + S.pitch, -1.45, 1.45), yaw = S.yaw;
  let d = dist * (view === "second" ? S.zoom : 1);
  // facing you: blended in by angle, distance and aim, so the way round goes about you, not through you
  M.k = clamp(M.k + (M.on ? dt : -dt) * 1.4, 0, 1);
  M.yaw += (M.yawT - M.yaw) * Math.min(1, dt * 8); M.el += (M.elT - M.el) * Math.min(1, dt * 8);
  const mk = smooth(M.k);
  look.copy(tgt);
  if (mk > 0) {
    headTop(meAt); mTgt.set(meAt.x, meAt.y - 0.27, meAt.z);
    const my = angleTo(yaw, M.yaw);
    yaw += (my - yaw) * mk; el += (M.el - el) * mk; d += (1.3 - d) * mk;
    look.lerp(mTgt, mk);
  }
  // up close to the shelf: blended in the same way
  C.k = clamp(C.k + (C.on ? dt : -dt) * 1.6, 0, 1);
  const ck = smooth(C.k), ek = Math.min(1, dt * 6);
  C.yaw += (C.yawT - C.yaw) * ek; C.el += (C.elT - C.el) * ek; C.d += (C.dT - C.d) * ek; C.at.lerp(C.atT, ek);
  if (ck > 0) {
    yaw += (angleTo(yaw, C.yaw) - yaw) * ck; el += (C.el - el) * ck; d += (C.d - d) * ck;
    look.lerp(C.at, ck);
  }
  // second person keeps a real orbit round you (FUN-220; the person: "second person shouldn't be like first person"): where a
  // wall or the shelf leaves too little room behind you to stand back, it goes up instead, looking down over you (as the
  // sofa's view does), not in toward your head, which turned it into a head's turn. Only what's left after that comes in
  if (d > 0.3) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    let room = Infinity;
    if (sy < 0) room = Math.min(room, (look.x - ROOM.x0) / -sy);
    if (sy > 0) room = Math.min(room, (ROOM.x1 - look.x) / sy);
    if (cy < 0) room = Math.min(room, (look.z - ROOM.z0) / -cy);
    if (cy > 0) room = Math.min(room, (ROOM.z1 - look.z) / cy);
    camRay.set(look, camDir.set(sy, 0, cy));
    for (const b of blockers) if (!b.containsPoint(look) && camRay.intersectBox(b, camHit)) room = Math.min(room, camHit.distanceTo(look));
    room = Math.max(0.05, room - 0.12);
    // (up only as far as the ceiling lets it stand further off: past where wall and ceiling meet, going up costs more)
    const best = Math.atan2(Math.max(0.05, ROOM.y1 - look.y - 0.05), room);
    const need = d * Math.cos(el) > room ? Math.min(Math.acos(clamp(room / d, Math.cos(1.3), 1)), Math.max(el, best)) - el : 0;
    S.lift += (Math.max(0, need) - S.lift) * Math.min(1, dt * (need > S.lift ? 9 : 3));
  } else S.lift += (0 - S.lift) * Math.min(1, dt * 6);
  el = Math.min(1.3, el + S.lift);
  const hx = Math.sin(yaw) * Math.cos(el), hy = Math.sin(el), hz = Math.cos(yaw) * Math.cos(el);
  // never back through a wall or the ceiling: stop at them, drawn in quickly, let out slowly
  let dc = d;
  if (hx < 0) dc = Math.min(dc, (look.x - ROOM.x0) / -hx);
  if (hx > 0) dc = Math.min(dc, (ROOM.x1 - look.x) / hx);
  if (hz < 0) dc = Math.min(dc, (look.z - ROOM.z0) / -hz);
  if (hz > 0) dc = Math.min(dc, (ROOM.z1 - look.z) / hz);
  if (hy > 0) dc = Math.min(dc, (ROOM.y1 - look.y) / hy);
  if (hy < 0) dc = Math.min(dc, (look.y - ROOM.y0) / -hy);
  camRay.set(look, camDir.set(hx, hy, hz));
  for (const b of blockers) if (!b.containsPoint(look) && camRay.intersectBox(b, camHit)) dc = Math.min(dc, Math.max(0, camHit.distanceTo(look) - 0.08));
  dc = Math.max(dc, Math.min(d, 0.15));
  const wk = d > 0 ? dc / d : 1;
  S.wallK += (wk - S.wallK) * Math.min(1, dt * (wk < S.wallK ? 10 : 3));
  d *= Math.min(1, S.wallK);
  camera.position.set(look.x + hx * d, look.y + hy * d, look.z + hz * d);
  camera.fov = fov + (40 - fov) * mk + (shelfFov() - fov) * ck * (1 - mk);
  // (the picture slid right by half the panel's width, so you stand in the middle of what's left)
  const W = innerWidth, H = innerHeight, sx = Math.round((M.clear / 2) * mk);
  if (sx > 0 && W > 0) camera.setViewOffset(W, H, -sx, 0, W, H); else if (camera.view) camera.clearViewOffset();
  camera.updateProjectionMatrix(); camera.lookAt(look);
}
