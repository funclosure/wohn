// Dressing the room (FUN-176): the design (../design.ts) put on the scene part by part, and where each part's mark
// sits, as Wayside's dressing does (its ideation 79: "every part of the shop that can change wears a small mark"; the
// mark sits at the first of a few spots that is in view and not behind something else).
import * as THREE from "three";
import { scene, camera } from "./kit.ts";
import * as room from "./room.ts";
import { TOP, CZ, SEAT } from "./room.ts";
import { setClockKind, CLOCK_AT } from "./clock.ts";
import { setSofa, SOFA_MARKS } from "./sofa.ts";
import { deskLampIs } from "./blocks.ts";
import { lookOf, DEFAULT_LOOK, type Design, type Slot } from "../design.ts";

// the room is built as the Study: a part is done again only when it differs from what's there
let cur: Design = lookOf(DEFAULT_LOOK);
setSofa(cur.sofa);                                        // (the sofa is built here, not in room.ts: as the Study has it)
export const dressNow = () => cur;
export function dressRoom(d: Design) {
  if (d.wood !== cur.wood) room.setWood(d.wood);
  if (d.walls !== cur.walls) room.setWalls(d.walls);
  if (d.floor !== cur.floor) room.setFloor(d.floor);
  if (d.desk !== cur.desk) room.setDesk(d.desk);
  if (d.chair !== cur.chair) room.setChair(d.chair);
  if (d.lamp !== cur.lamp || d.floorlamp !== cur.floorlamp || d.glow !== cur.glow) room.setLamp(d.lamp, d.floorlamp, d.glow);
  deskLampIs(d.lamp);                                      // (a block set down keeps clear of it: FUN-195)
  if (d.view !== cur.view) room.setView(d.view);
  if (d.plant !== cur.plant) room.setPlant(d.plant);
  if (d.art !== cur.art) room.setArt(d.art);
  if (d.plate !== cur.plate) room.setPlate(d.plate);
  if (d.clock !== cur.clock) setClockKind(d.clock);
  if (d.sofa !== cur.sofa) setSofa(d.sofa);
  cur = { ...d };
}

// ---------- the marks: for each part, a few spots on it, the first one in view taken ----------
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** the parts that wear a mark (its light is in the lamp's card) */
export type Marked = Exclude<Slot, "glow">;
const SPOTS: Record<Marked, () => THREE.Vector3[]> = {
  wood: () => [V(0.5, 1.2, -1.2), V(-0.5, 1.2, -1.2), V(0, 2.39, -1.16), V(0, 2.64, -0.45), V(1.7, 0.06, 2.6), V(-1.0, 0.06, 2.6), V(0.18, 1.2, -1.2)],
  walls: () => [V(-2.42, 0.62, -0.25), V(-1.3, 0.55, -1.17), V(1.3, 0.55, -1.17), V(-1.2, 2.45, -1.17), V(-2.42, 2.3, 0.9), V(1.4, 0.75, 2.6), V(-1.1, 0.8, 2.6), V(0.3, 0.86, -1.17), V(-0.35, 0.86, -1.17)],
  floor: () => [V(-1.2, 0.01, -0.55), V(1.2, 0.01, -0.55), V(0.95, 0.01, 0.15), V(-1.0, 0.01, 0.25), V(0.2, 0.01, 1.3), V(0.6, 0.01, 1.9), V(-0.8, 0.01, 1.7), V(-0.6, 0.01, 0.55), V(0.62, 0.01, 0.55)],
  desk: () => [V(-0.78, TOP + 0.003, -0.22), V(0.79, TOP + 0.003, -0.22), V(0, TOP - 0.03, -0.15), V(-0.42, TOP + 0.003, -0.32), V(0.42, TOP + 0.003, -0.32)],
  chair: () => [V(0.13, SEAT + 0.47, CZ + 0.2), V(-0.2, SEAT + 0.02, CZ - 0.2), V(0.2, SEAT - 0.2, CZ - 0.2)],
  lamp: () => [room.lampMark()],
  floorlamp: () => [room.floorLampMark(), room.floorLampMark().setY(0.7)],
  view: () => [V(-0.2, 1.08, -1.25), V(0.95, 1.08, -1.25), V(-0.95, 1.55, -1.25), V(-2.5, 1.5, -0.4), V(2.5, 1.5, -0.4)],
  plant: () => [room.PLANT_AT.clone().add(V(0, 0.07, 0.08)), room.PLANT_AT.clone().add(V(0, 0.2, 0))],
  art: () => [room.PAINTING_AT.clone().add(V(0, 0, -0.03)), room.PAINTING_AT.clone().add(V(0.25, -0.2, -0.03))],
  plate: () => [room.PLATE_AT.clone().add(V(0, 0, -0.02))],
  clock: () => [CLOCK_AT.clone().add(V(-0.05, -0.12, 0))],
  sofa: SOFA_MARKS,
};
export const MARKED = Object.keys(SPOTS) as Marked[];

const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), p = new THREE.Vector3();
/** whether nothing solid stands between the camera and this point (glass, glows and what's faded don't count); `inside`:
 *  how far into its own part a mark may sit (a plant's leaves round its pot) */
const INSIDE: Partial<Record<Marked, number>> = { plant: 0.3, lamp: 0.1, floorlamp: 0.25, sofa: 0.2 };
function clear(at: THREE.Vector3, inside = 0.1) {
  dir.subVectors(at, camera.position);
  const d = dir.length();
  ray.set(camera.position, dir.normalize()); ray.far = d; ray.camera = camera;
  for (const h of hits()) {
    if (h.distance < 0.35) continue;   // your own head, in first person: the camera is inside it
    if (h.distance > d - inside) return true;
    if (!shows(h.object)) continue;
    return false;
  }
  return true;
}
/** what the ray meets in the room, nearest first (not the far; one odd mesh never stops the rest: a throw is skipped) */
function hits() {
  const out: THREE.Intersection[] = [];
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || o === room.farGroup || o instanceof THREE.Light) return;
    try { o.raycast(ray, out); } catch {}
    for (const c of o.children) walk(c);
  };
  for (const o of scene.children) walk(o);
  return out.sort((a, b) => a.distance - b.distance);
}
function shows(o: THREE.Object3D): boolean {
  if (o instanceof THREE.Sprite) return false;
  for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return false;
  const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  const one = Array.isArray(m) ? m[0] : m;
  return !(one && one.transparent && (one.opacity < 0.5 || !one.depthWrite));
}
/** a box on the page a mark may not sit under (the looks along the foot) */
export type Box = { left: number; top: number; right: number; bottom: number };
let avoid: Box | null = null;
const onScreen = (v: THREE.Vector3) => {
  p.copy(v).project(camera);
  if (!(p.z < 1 && Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.9)) return false;
  if (!avoid) return true;
  const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight;
  return !(x > avoid.left - 14 && x < avoid.right + 14 && y > avoid.top - 14 && y < avoid.bottom + 14);
};

/** where each mark is on screen now: the first spot in view, or none. `look`: test what's in the way (slower) */
const chosen = new Map<Marked, THREE.Vector3 | null>();
export function marks(look: boolean, under: Box | null = null): { slot: Marked; x: number; y: number }[] {
  avoid = under;
  const out: { slot: Marked; x: number; y: number }[] = [];
  for (const s of MARKED) {
    let at = chosen.get(s);
    if (look || at === undefined) { at = SPOTS[s]().find((v) => onScreen(v) && clear(v, INSIDE[s])) ?? null; chosen.set(s, at); }
    if (!at || !onScreen(at)) continue;
    p.copy(at).project(camera);
    out.push({ slot: s, x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight });
  }
  return out;
}
