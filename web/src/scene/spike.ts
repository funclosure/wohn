// The spike of notes on the desk (FUN-228; the person, on /try/topics/, picked "a spike of notes on the desk" for the one
// place that gathers what waits on them): a walnut foot and a steel spike, a note stuck on it for each open topic that
// waits on you (ui/topics.ts), so how much waits shows from across the room. Tapped, a card lists them (main.ts).
// It stands in the first of a few spots round the desk's edge that's clear of the blocks, the lamp, the keyboard and
// the tray, and keeps it while it stays clear; a block set down keeps clear of it (blocks.ts keepClear).
import * as THREE from "three";
import { scene } from "./kit.ts";
import { TOP, DZ } from "./room.ts";
import { blocks, pickables, keepClear, lampNow } from "./blocks.ts";
import { clear, settle, blockR, type Disc, type Spot } from "../desk.ts";

const R = 0.055;                                          // how much of the desk it takes
// (front first, just past the keyboard, where you see it from the chair and no block stands in front of it; then out
// along the front edge, then the sides, then the back)
const SPOTS: Spot[] = [{ x: 0.33, z: -0.27 }, { x: -0.33, z: -0.27 }, { x: 0.47, z: -0.27 }, { x: -0.47, z: -0.27 }, { x: 0.62, z: -0.28 },
  { x: -0.62, z: -0.28 }, { x: 0.7, z: -0.5 }, { x: -0.7, z: -0.55 }, { x: 0.2, z: -0.86 }, { x: -0.2, z: -0.86 }];
// (the tray: back right, blocks.ts TRAY; not a block's disc, so kept out here)
const TRAY = { x0: 0.6 - 0.17 - R, x1: 0.6 + 0.17 + R, z0: DZ - 0.25 - 0.11 - R, z1: DZ - 0.25 + 0.11 + R };
const inTray = (p: Spot) => p.x > TRAY.x0 && p.x < TRAY.x1 && p.z > TRAY.z0 && p.z < TRAY.z1;

const group = new THREE.Group(); group.name = "spike";
const walnut = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 0.6 });
const steel = new THREE.MeshStandardMaterial({ color: 0xa7a39c, roughness: 0.35, metalness: 0.7 });
const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.029, 0.012, 32), walnut);
foot.position.y = 0.006; foot.castShadow = true; foot.receiveShadow = true;
const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0018, 0.105, 10), steel);
rod.position.y = 0.012 + 0.0525; rod.castShadow = true;
group.add(foot, rod);
const PAPER = [0xf3df7a, 0xf6e9be, 0xf2d3a6, 0xece4cc];
const noteGeo = new THREE.BoxGeometry(0.056, 0.0012, 0.044);
const notes: THREE.Mesh[] = [];
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(noteGeo, new THREE.MeshStandardMaterial({ color: PAPER[i % PAPER.length], roughness: 0.95 }));
  // (stuck through a little off its middle, each turned its own way, a little askew)
  const g = new THREE.Group();
  m.position.set(0.006 * Math.sin(i * 2.1), 0, 0.008 * Math.cos(i * 1.7));
  g.add(m);
  g.position.y = 0.018 + i * 0.0085;
  g.rotation.set(0.06 * Math.sin(i * 3.3), i * 0.9 + 0.3, 0.07 * Math.cos(i * 2.6));
  m.castShadow = true; m.receiveShadow = true;
  g.visible = false;
  group.add(g);
  notes.push(m);
}
const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 12), new THREE.MeshBasicMaterial({ visible: false }));
hit.position.y = 0.065; hit.userData.spike = true;
group.add(hit);
pickables.push(hit);
group.scale.setScalar(1.35);                              // (seen from the chair, across the desk)
group.position.set(SPOTS[0].x, TOP, SPOTS[0].z);
scene.add(group);

let at: Spot | null = null, held = false;
const discsNow = (): Disc[] => [...blocks.values()].map((b) => ({ x: b.want.x, z: b.want.z, r: blockR(!!b.s.main) }));
/** the room changed: how many notes, and where it stands: where you put it (room.json, settled clear of the blocks),
 *  else where it was while that's still clear, else the first clear spot */
export function syncSpike(waiting: number, put?: Spot) {
  notes.forEach((m, i) => { m.parent!.visible = i < Math.min(8, waiting); });
  if (held) return;
  const discs = discsNow();
  const ok = (p: Spot) => !inTray(p) && clear(p, R, discs, lampNow());
  if (put) at = settle(put, R, discs, lampNow());
  else if (!at || !ok(at)) at = SPOTS.find(ok) ?? SPOTS[0];
  group.position.set(at.x, TOP, at.z);
  keepClear.length = 0; keepClear.push({ ...at, r: R });
}
// ---------- moved by hand (the person: "can I move it around?"): held, it follows you over the desk; let go, it stays ----------
export const spikeHeld = () => held;
export function liftSpike() { held = true; group.position.y = TOP + 0.03; }
export function dragSpike(p: Spot) { if (held) group.position.set(p.x, TOP + 0.03, p.z); }
/** let go: where it lands, clear of the blocks, the lamp and the keyboard (and kept: main.ts saves it) */
export function dropSpike(): Spot {
  held = false;
  at = settle({ x: group.position.x, z: group.position.z }, R, discsNow(), lampNow());
  group.position.set(at.x, TOP, at.z);
  keepClear.length = 0; keepClear.push({ ...at, r: R });
  return at;
}
export function putSpikeBack() { held = false; if (at) group.position.set(at.x, TOP, at.z); }
/** where it is on the screen (for `wohn view` and tests): x, y in pixels, or null off screen */
import { camera } from "./kit.ts";
export function spikeOnScreen(): { x: number; y: number } | null {
  const v = new THREE.Vector3(0, 0.06, 0); group.localToWorld(v); v.project(camera);
  if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}
