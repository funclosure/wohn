// What you see: the page tells the server where your camera is and what is in view, so Wohn's main session can know
// what you're looking at (`wohn view`), and renders a picture of your view when asked (`wohn see`). Coordinates are the
// room's, the ones `wohn place` uses: metres, x across (− left, + right), y up, z toward you (the front window is −z).
import { overlayImage } from "./ui/snap-dom.ts";
import * as THREE from "three";
import { camera, renderer, scene } from "./scene/kit.ts";
import { frameOn } from "./parts/own.ts";
import { deskG, chairG } from "./scene/room.ts";
import { blocks, BH } from "./scene/blocks.ts";
import { TOP, DZ, ZB, ZF, RW } from "./scene/room.ts";
import { view, viewTurn } from "./scene/views.ts";
import { looksOpen } from "./ui/looks.ts";
import { windowShows } from "./ui/window.ts";
import { talkingTo } from "./ui/talk.ts";
import { tell, onAsk } from "./api.ts";
import { state, sessionOf } from "./ui/common.ts";
import { WHITEBOARD_POINTS } from "./scene/whiteboard.ts";
import { inkOpen } from "./ui/ink.ts";
import { pageBuild } from "./ui/reload.ts";

// the room's things, each by a point or two on it (in view if any point is)
const THINGS: [string, [number, number, number][]][] = [
  ["desk", [[0, TOP, DZ], [-0.7, TOP, DZ], [0.7, TOP, DZ]]],
  ["your keyboard", [[0, TOP + 0.03, DZ + 0.26]]],
  ["desk lamp", [[-0.68, TOP + 0.2, DZ - 0.23]]],
  ["the kanban board (left of the front window)", [[-1.935, 1.55, ZF], [-1.935, 1.05, ZF], [-1.935, 2.05, ZF]]],
  ["tray", [[0.6, TOP, DZ - 0.25]]],
  ["the whiteboard on its stand (right of the desk)", WHITEBOARD_POINTS],
  ["front window (the meadow, the lake, the mountain)", [[0, 1.0, ZF], [-1.2, 1.0, ZF], [1.2, 1.0, ZF], [0, 1.9, ZF], [-1.2, 1.9, ZF], [1.2, 1.9, ZF]]],
  ["left window", [[-RW / 2, 1.5, -0.25]]],
  ["right window", [[RW / 2, 1.5, -0.25]]],
  ["chair", [[0, 0.6, 0.3]]],
  ["you", [[0, 1.0, 0.18]]],
  ["door to the living room", [[1.0, 1.1, ZB]]],
  ["painting", [[-0.45, 1.55, ZB]]],
  ["motto", [[-1.6, 1.5, ZB]]],
  ["living room (sofa, lantern, bookshelf)", [[1.0, 0.6, ZB + 3.6], [2.6, 0.8, ZB + 3.8]]],
];

const v = new THREE.Vector3(), dir = new THREE.Vector3();
const r2 = (n: number) => Math.round(n * 100) / 100;
/** where p falls on screen (0..1 from the left and top), or null if it is behind or outside the view */
function onScreen(p: THREE.Vector3) {
  v.copy(p).project(camera);
  if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return { x: r2((v.x + 1) / 2), y: r2((1 - v.y) / 2) };
}

// what lies flat under each block, besides its own footprint (FUN-215: a dark slab under a block after a drag): every
// see-through mesh lying low on the desk, within a block's reach, looked for every 2 s, not every time
let underAt = 0, under = new Map<string, string[]>();
const r4 = (n: number) => Math.round(n * 10000) / 10000;
function lookUnder() {
  if (performance.now() - underAt < 2000) return;
  underAt = performance.now();
  under = new Map();
  const flat: THREE.Mesh[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return;
    const m = o.material as THREE.Material;
    if (!m.transparent && !(o.geometry instanceof THREE.PlaneGeometry)) return;
    flat.push(o);
  });
  const w = new THREE.Vector3();
  for (const b of blocks.values()) {
    const near: string[] = [];
    for (const o of flat) {
      if (o === b.foot) continue;
      o.getWorldPosition(w);
      if (Math.abs(w.y - TOP) > 0.03 || Math.hypot(w.x - b.at.x, w.z - b.at.z) > 0.12) continue;
      let mine = false; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q === b.group) mine = true;
      if (mine) continue;
      const m = o.material as THREE.MeshBasicMaterial;
      near.push(`${o.name || o.type}${o.parent === scene ? "" : " in " + (o.parent?.name || o.parent?.type)} at ${r4(w.x)},${r4(w.y)},${r4(w.z)} opacity ${r4(m.opacity)}${m.map ? "" : " no map"}`);
    }
    if (near.length) under.set(b.s.key, near);
  }
}
/** how a block's footprint is, and what else is flat under it (FUN-215) */
function footOf(b: (typeof blocks extends Map<string, infer B> ? B : never)) {
  const f = b.foot, m = f.material as THREE.MeshBasicMaterial;
  return {
    y: r4(b.group.position.y), lift: r4(b.lift), lifted: b.lifted, dragging: b.dragging, scale: r4(b.group.scale.x),
    foot: { y: r4(f.position.y), scale: [r4(f.scale.x), r4(f.scale.y), r4(f.scale.z)], rot: [r4(f.rotation.x), r4(f.rotation.y), r4(f.rotation.z)], opacity: r4(m.opacity), map: !!m.map, visible: f.visible, own: f.parent === b.group },
    ...(under.get(b.s.key) ? { under: under.get(b.s.key) } : {}),
  };
}
export function sight() {
  camera.getWorldDirection(dir);
  lookUnder();
  const sessions = [...blocks.values()].map((b) => {
    const p = b.at.clone(); p.y += BH / 2;
    const at = onScreen(p);
    return at && { name: b.s.name, key: b.s.key, main: b.s.main, status: b.s.status, x: r2(b.s.place?.x ?? b.at.x), z: r2(b.s.place?.z ?? b.at.z), screen: at, off: Math.hypot(at.x - 0.5, at.y - 0.5), dist: r2(p.distanceTo(camera.position)), base: footOf(b) };
  }).filter((s): s is NonNullable<typeof s> => !!s).sort((a, b) => a.off - b.off);
  const things = THINGS.filter(([, pts]) => pts.some((q) => onScreen(v.set(...q)))).map(([n]) => n);
  const tray = state.room?.sessions.filter((s) => !s.place) ?? [];
  const w = windowShows(), t = talkingTo();
  const t2 = viewTurn();
  return {
    mode: view,                                       // "first" (through your eyes) or "second" (behind you)
    picker: looksOpen(),                              // the look picker is open (how you look)
    window: w && { session: sessionOf(w.key)?.name ?? w.key, tab: w.tab, full: w.full },   // a session's window, over the room
    talking: t && (sessionOf(t)?.name ?? t),          // the / talk bar is open, talking to this session
    whiteboard: inkOpen(),                            // the whiteboard is up close, over the room (wohn ink reads it)
    facing: sessions[0] && sessions[0].off < 0.25 ? sessions[0].name : null,   // the block nearest the middle of the view
    sessions: sessions.map(({ off, ...s }) => s),     // the blocks in the frame, nearest the middle first (one may be behind your head)
    tray: things.includes("tray") ? { count: tray.length, waiting: tray.filter((s) => s.status === "waiting").length } : null,
    things,
    camera: {
      at: { x: r2(camera.position.x), y: r2(camera.position.y), z: r2(camera.position.z) },
      toward: { x: r2(dir.x), y: r2(dir.y), z: r2(dir.z) },
      fov: Math.round(camera.fov), aspect: r2(camera.aspect),
      yaw: r2(t2.yaw), pitch: r2(t2.pitch), zoom: r2(t2.zoom),
    },
    screen: { w: innerWidth, h: innerHeight },
  };
}

// told when it changes (at most 4 times a second), and every 10 s anyway, with when you last did something here, so
// the server can tell which of your open pages is the one you're at
let lastInput = Date.now(), lastSent = "", lastAt = 0, next = 0;
for (const ev of ["pointerdown", "keydown", "wheel", "pointermove"]) addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true });
document.addEventListener("visibilitychange", () => { next = 0; });
export function stepSight(now: number) {
  if (now < next) return;
  next = now + 250;
  const s = sight(), text = JSON.stringify(s);
  if (text === lastSent && now - lastAt < 10_000) return;
  lastSent = text; lastAt = now;
  tell({ type: "view", view: s, active: lastInput, hidden: document.hidden, build: pageBuild(), headless: new URLSearchParams(location.search).has("headless") });
}

// a picture of the view, asked for by the server: taken just after the next render, while the frame is still drawn
let want: string[] = [], wantPart: { id: string; part: string }[] = [], wantUi: string[] = [];
onAsk((m) => {
  // (wohn page's headless page, asked to close: another opened, or none used it for a while. Its Chrome, with no other
  // tab, quits with it: FUN-300. Only a headless page; a person's never)
  if (m.type === "close" && new URLSearchParams(location.search).has("headless")) { console.info("wohn: closing this headless page:", m.why); window.close(); return; }
  if (m.type === "see" && typeof m.id === "string") (typeof m.part === "string" ? wantPart.push({ id: m.id, part: m.part }) : m.ui ? wantUi.push(m.id) : want.push(m.id)); });
// (with what's over the room: its name tags, bars, cards, drawn from the page's HTML as a snap draws them (FUN-188), so
// a picture is what the person sees, not the room alone: wohn see --ui, FUN-229)
async function seeUi(ids: string[], frame: HTMLCanvasElement) {
  const view = sight();
  const over = await overlayImage([renderer.domElement], frame.width / innerWidth).catch(() => null);
  if (over) frame.getContext("2d")!.drawImage(over, 0, 0, frame.width, frame.height);
  const data = frame.toDataURL("image/png");
  for (const id of ids) fetch("/api/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, data, view: { ...view, ui: over ? "drawn" : "this browser wouldn't draw the page's HTML: the room only" } }) }).catch(() => {});
}
// a frame for a snap (FUN-188), the same way: the canvas, just after the next render
let grabs: ((c: HTMLCanvasElement) => void)[] = [];
export const grabFrame = () => new Promise<HTMLCanvasElement>((done) => grabs.push(done));
export function afterRender() {
  if (grabs.length) {
    const c = document.createElement("canvas"), src = renderer.domElement;
    c.width = src.width; c.height = src.height; c.getContext("2d")!.drawImage(src, 0, 0);
    const gs = grabs; grabs = [];
    for (const g of gs) g(c);
  }
  // a part, framed close by a camera of its own for one frame (FUN-210: wohn see <part>), then the view as it was
  for (const { id, part } of wantPart.splice(0)) {
    const f = frameOn(part);
    let data = "", error = "";
    if (f) {
      // (what stands between it and the camera, near the camera: you, the desk, the chair, the blocks, put out of the
      // shot for this one frame, unless it's what's being framed)
      const near = [scene.getObjectByName("me"), deskG, chairG, ...[...blocks.values()].map((b) => b.group)].filter((x): x is THREE.Object3D => !!x);
      const far = f.cam.position.distanceTo(f.mid), out: THREE.Object3D[] = [], w = new THREE.Vector3();
      const related = (a: THREE.Object3D, b: THREE.Object3D) => { for (let q: THREE.Object3D | null = a; q; q = q.parent) if (q === b) return true; for (let q: THREE.Object3D | null = b; q; q = q.parent) if (q === a) return true; return false; };
      for (const x of near) if (x.visible && !related(x, f.o) && x.getWorldPosition(w).distanceTo(f.cam.position) < far - 0.25) { x.visible = false; out.push(x); }
      renderer.render(scene, f.cam); data = renderer.domElement.toDataURL("image/png");
      for (const x of out) x.visible = true;
      renderer.render(scene, camera);
    }
    else error = `there's nothing called "${part}" in the room to frame: a part (wohn parts), or board, whiteboard, shelf, door, window, front-window, left-window, right-window`;
    fetch("/api/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, data, view: { part, ...(error ? { error } : {}) } }) }).catch(() => {});
  }
  if (wantUi.length) {
    const c = document.createElement("canvas"), src = renderer.domElement;
    c.width = src.width; c.height = src.height; c.getContext("2d")!.drawImage(src, 0, 0);
    void seeUi(wantUi.splice(0), c);
  }
  if (!want.length) return;
  const ids = want; want = [];
  const data = renderer.domElement.toDataURL("image/png");
  for (const id of ids) fetch("/api/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, data, view: sight() }) }).catch(() => {});
}
