// Nothing between the camera and you (FUN-173; the person, 12-13, in second person: "the camera would covered by walls and
// door, can be improve that"). The walls already stop the camera (views.ts draws it in before one); what's left are the
// things that stand in the room: the door swung open into it, the whiteboard on its easel, the posts in the corners.
// Each frame, lines go from the camera to your head, your chest and what the view looks at; a thing one of them
// passes through fades to a ghost of itself, and comes back when the line is clear. Its materials are its own copies
// (made the first time it fades), so nothing else in the room fades with it.
import * as THREE from "three";
import { camera } from "./kit.ts";

interface Fader { o: THREE.Object3D; when: () => boolean; k: number; mats: { m: THREE.Material; opacity: number; transparent: boolean; depthWrite: boolean }[] | null }
const faders: Fader[] = [];
/** o may fade when it stands between the camera and you; when: only while this holds */
export function seeThrough(o: THREE.Object3D, when: () => boolean = () => true) { faders.push({ o, when, k: 1, mats: null }); return o; }

function own(f: Fader) {
  const copies = new Map<THREE.Material, THREE.Material>();
  const mine = (m: THREE.Material) => { let c = copies.get(m); if (!c) { c = m.clone(); copies.set(m, c); } return c; };
  f.o.traverse((x) => {
    const mesh = x as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(mine) : mine(mesh.material);
  });
  f.mats = [...copies.values()].map((m) => ({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }));
}
function apply(f: Fader) {
  if (!f.mats) own(f);
  const ghost = f.k < 0.995;
  f.o.userData.faded = f.k < 0.5;                        // (a ghost isn't there to click: main.ts's hitAt looks past it)
  for (const s of f.mats!) {
    if (s.m.transparent !== (ghost || s.transparent)) { s.m.transparent = ghost || s.transparent; s.m.needsUpdate = true; }
    s.m.opacity = s.opacity * f.k;
    s.m.depthWrite = ghost ? false : s.depthWrite;
  }
}

const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), hits: THREE.Intersection[] = [];
const GHOST = 0.16;
/** on: second person (in first person the camera is your eye, with nothing between); to: the points to keep in sight */
export function stepOcclusion(dt: number, on: boolean, to: THREE.Vector3[]) {
  for (const f of faders) {
    let block = false;
    if (on && f.when()) {
      for (const p of to) {
        dir.subVectors(p, camera.position); const far = dir.length();
        if (far < 1e-3) continue;
        ray.set(camera.position, dir.multiplyScalar(1 / far)); ray.far = far - 0.05;
        hits.length = 0; ray.intersectObject(f.o, true, hits);
        if (hits.length) { block = true; break; }
      }
    }
    const want = block ? GHOST : 1;
    if (Math.abs(f.k - want) < 0.002 && (f.k === 1 || !f.mats || want !== 1)) { if (f.k !== want && f.mats) { f.k = want; apply(f); } continue; }
    f.k += (want - f.k) * Math.min(1, dt * (block ? 9 : 4));
    if (Math.abs(f.k - want) < 0.003) f.k = want;
    apply(f);
  }
}
