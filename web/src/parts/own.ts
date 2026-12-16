// The person's own parts in the open room (FUN-209): each file in parts/ in the room's folder, built from the kit
// (parts/kit.ts) and put where it says it stands. Saving one rebuilds just it, a moment later (the room's poll sees its
// new time). A part named after a built-in (sofa, chair, painting, desk-lamp) stands in for it: the built-in is hidden,
// and the part goes where the built-in stood unless it says otherwise.
//
// A part that won't build (it reads wrong, it's refused, it throws, it runs on and on) is skipped: the built-in stands
// in (or, for a new thing, nothing), a quiet mark shows where it would be, and what went wrong goes to the server
// (`wohn parts`), for the main session to read.
import * as THREE from "three";
import { scene, camera } from "../scene/kit.ts";
import { ROOM } from "../scene/room.ts";
import { makeKit, KIT_VERSION } from "./kit.ts";
import { BUILTIN, copyOf } from "./builtins.ts";
import { deskG, chairAt, doorPivot, windowsOf } from "../scene/room.ts";
import { shelfGroup } from "../scene/shelf.ts";
import { whiteboardStand } from "../scene/whiteboard.ts";
import { boardGroup } from "../scene/kanban.ts";
import { sofaSeat, sofaGroup } from "../scene/sofa.ts";
import { pageBuild } from "../ui/reload.ts";

interface Here { v: number; obj: THREE.Object3D | null; error: string | null; mark: HTMLElement | null; at: THREE.Vector3; overlaps?: string[] }
const here = new Map<string, Here>();
const tags = document.getElementById("tags") ?? document.body;

/** the room's list of parts changed (a part saved, added, taken away): build what's new */
export function syncParts(list: { name: string; v: number }[] | undefined) {
  const want = new Map((list ?? []).map((p) => [p.name, p.v]));
  for (const [name, h] of here) if (!want.has(name)) { drop(h); here.delete(name); }
  for (const [name, v] of want) if (here.get(name)?.v !== v) void build(name, v);
}
function drop(h: Here) {
  if (h.obj?.name === "part:sofa") sofaSeat.height = 0.505;
  if (h.obj) { scene.remove(h.obj); h.obj.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
  h.mark?.remove();
}
async function build(name: string, v: number) {
  const before = here.get(name);
  const h: Here = { v, obj: null, error: null, mark: null, at: new THREE.Vector3() };
  const stand = BUILTIN[name];
  try {
    const r = await fetch(`/api/parts/${name}.js?v=${v}`);
    const js = await r.text();
    if (!r.ok) throw new Error(js);
    const url = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
    let mod: any;
    try { mod = await import(/* @vite-ignore */ url); } finally { URL.revokeObjectURL(url); }
    if (typeof mod.default !== "function") throw new Error("it has no build (export default function (k) { … })");
    if (Number(mod.kit) > KIT_VERSION) throw new Error(`it's written for kit ${mod.kit}; this Wohn has kit ${KIT_VERSION}`);
    const root = new THREE.Group(); root.name = `part:${name}`;
    const out = mod.default(makeKit(root, { builtin: copyOf }));
    if (out instanceof THREE.Object3D && out !== root && !out.parent) root.add(out);
    // where it stands: its own `at`, else where the built-in it stands in for stands, else the middle of the room
    const at = mod.at ?? {}, b = stand?.obj();
    if (b) { b.updateWorldMatrix(true, false); root.position.setFromMatrixPosition(b.matrixWorld); root.rotation.y = b.rotation.y; }
    if (Number.isFinite(at.x)) root.position.x = at.x;
    if (Number.isFinite(at.y)) root.position.y = at.y;
    if (Number.isFinite(at.z)) root.position.z = at.z;
    if (Number.isFinite(at.turn)) root.rotation.y = at.turn;
    h.obj = root; h.at.copy(root.position); root.updateWorldMatrix(true, true);
    h.overlaps = overlapsOf(name, root);
    // (a sofa of your own may say how high its seat is, so you sit and lie on it: FUN-211)
    if (name === "sofa") sofaSeat.height = Number.isFinite(mod.seat?.height) ? Math.min(0.9, Math.max(0.2, mod.seat.height)) : 0.505;
    scene.add(root);
  } catch (e) {
    h.error = String((e as Error)?.message ?? e).slice(0, 400);
    const b = stand?.obj();
    if (b) { b.updateWorldMatrix(true, false); h.at.setFromMatrixPosition(b.matrixWorld); } else h.at.set(0, 1, 1);
    h.mark = document.createElement("div");
    h.mark.className = "part-mark"; h.mark.textContent = "!";
    h.mark.title = `${name}.ts didn't build, so ${stand ? stand.label + " as it was stands in" : "it isn't in the room"}: ${h.error}`;
    tags.append(h.mark);
  }
  if (here.get(name) !== before) { drop(h); return; }     // (saved again meanwhile: that build wins)
  if (before) drop(before);
  here.set(name, h);
  void fetch("/api/parts/state", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, v, build: pageBuild(), ok: !h.error, ...(h.overlaps?.length ? { overlaps: h.overlaps } : {}), ...(h.error ? { error: h.error } : {}), ...(stand ? { standsIn: stand.label } : {}) }) }).catch(() => {});
}
const hidden = new Map<THREE.Object3D, boolean>();      // a built-in a part stands in for → whether it showed before
// each frame: a built-in hidden while a part of its name stands in (a redress may have put it back), and the marks
// where they belong on the screen
const v = new THREE.Vector3();
export function stepParts() {
  for (const [name, s] of Object.entries(BUILTIN)) {
    const h = here.get(name), o = s.obj();
    if (!o) continue;
    if (h && h.obj) { if (!hidden.has(o)) hidden.set(o, o.visible); o.visible = false; }
    else if (hidden.has(o)) { o.visible = hidden.get(o)!; hidden.delete(o); }   // (as it was: the dressing may have put it away)
  }
  for (const h of here.values()) {
    if (!h.mark) continue;
    v.copy(h.at).setY(h.at.y + 0.6).project(camera);
    const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    h.mark.style.display = on ? "" : "none";
    if (on) h.mark.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -50%)`;
  }
}

const shows = (o: THREE.Object3D) => { for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return false; return true; };
// ---------- a part framed close (FUN-210: `wohn see sofa`): a camera of its own, from the room's side of it ----------
const box = new THREE.Box3(), mid = new THREE.Vector3(), size = new THREE.Vector3();
export function frameOn(name: string): { cam: THREE.PerspectiveCamera; mid: THREE.Vector3; o: THREE.Object3D } | null {
  const h = here.get(name), o = h?.obj ?? BUILTIN[name]?.obj() ?? WORKING[name]?.() ?? null;
  if (!o) return null;
  const was = o.visible; o.visible = true;
  box.setFromObject(o); o.visible = was;
  if (box.isEmpty()) return null;
  box.getCenter(mid); box.getSize(size);
  const r = Math.max(0.25, size.length() / 2);
  const cam = new THREE.PerspectiveCamera(40, camera.aspect, 0.03, 60);
  // as far back as it takes to fill the frame, a little above; from the side that sees it clear (nothing in the way, and
  // inside the room), the one nearest the room's middle when several do
  const dist = r / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.15;
  const toMiddle = new THREE.Vector3(0, 0, 0.6).sub(mid).setY(0).normalize();
  // (a working thing is looked at from the side it faces: the board's cards, the whiteboard's face, a window from inside)
  const faces = !h && WORKING[name] ? o.getWorldDirection(new THREE.Vector3()).setY(0).normalize() : null;
  let best: { pos: THREE.Vector3; score: number; k: number } | null = null;
  const ray = new THREE.Raycaster(), p = new THREE.Vector3(), d = new THREE.Vector3();
  const targets = [mid.clone(), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.Vector3(mid.x + x * size.x * 0.35, mid.y + size.y * 0.15, mid.z + z * size.z * 0.35))];
  ray.camera = camera;                                   // (sprites in the room need one to be hit)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    // (too far for the room: as far as the room goes that way, and the lens wider to match)
    let k = dist;
    const inside = (t: number) => { p.copy(mid).addScaledVector(dir, t); p.y = Math.min(ROOM.y1 - 0.1, mid.y + Math.min(r * 0.9, t * 0.35)); /* (close in: not steeply above it) */ return p.x > ROOM.x0 && p.x < ROOM.x1 && p.z > ROOM.z0 && p.z < ROOM.z1; };
    while (k > r * 0.6 && !inside(k)) k *= 0.9;
    if (!inside(k)) continue;
    // (how clear: lines of sight to its middle and its corners, each whether the first thing it meets is the part itself;
    // a hidden thing, or one in a hidden group (the built-in a part stands in for), isn't in the way)
    let clear = 0;
    for (const t of targets) {
      ray.set(p, d.copy(t).sub(p).normalize());
      const hit = ray.intersectObject(scene, true).find((x) => (x.object as THREE.Mesh).isMesh && shows(x.object));
      for (let q: THREE.Object3D | null = hit?.object ?? null; q; q = q.parent) if (q === o) { clear++; break; }
    }
    const score = clear * 3 + dir.dot(toMiddle) + 2 * k / dist + (faces ? 3 * dir.dot(faces) : 0);   // (room to step back counts: close in, the lens bends)
    if (!best || score > best.score) best = { pos: p.clone(), score, k };
  }
  cam.position.copy(best?.pos ?? mid.clone().add(new THREE.Vector3(0, r * 0.6, dist)));
  if (best && best.k < dist) { cam.fov = Math.min(95, THREE.MathUtils.radToDeg(2 * Math.atan((r * 1.15) / best.k))); cam.updateProjectionMatrix(); }
  cam.lookAt(mid);
  cam.updateMatrixWorld();
  return { cam, mid: mid.clone(), o };
}

// ---------- what a part of the person's own runs into (FUN-211): the room's things it overlaps, said, not stopped ----------
const THINGS: [string, () => THREE.Object3D | null][] = [
  ["the desk", () => deskG], ["the chair", () => chairAt], ["the sofa", () => sofaGroup], ["the bookshelf", () => shelfGroup],
  ["the whiteboard", () => whiteboardStand], ["the board", () => boardGroup],
];
const bA = new THREE.Box3(), bB = new THREE.Box3();
function overlapsOf(name: string, root: THREE.Object3D): string[] {
  bA.setFromObject(root).expandByScalar(-0.02);
  if (bA.isEmpty()) return [];
  const out: string[] = [];
  for (const [label, get] of THINGS) {
    const o = get();
    if (!o || BUILTIN[name]?.obj() === o || !o.visible) continue;      // (not the built-in it stands in for)
    bB.setFromObject(o).expandByScalar(-0.02);
    if (!bB.isEmpty() && bA.intersectsBox(bB)) out.push(label);
  }
  for (const [other, h] of here) if (other !== name && h.obj && bB.setFromObject(h.obj).expandByScalar(-0.02) && bA.intersectsBox(bB)) out.push(`your ${other}`);
  return out;
}

// ---------- the room's working things, to be framed too (wohn see board: FUN-212) ----------
// not parts (they do things: the board's cards, the whiteboard's ink, the shelf's books, the door, the view), but
// there to be looked at like any
export const WORKING: Record<string, () => THREE.Object3D | null> = {
  board: () => boardGroup, whiteboard: () => whiteboardStand, shelf: () => shelfGroup, door: () => doorPivot,
  window: () => windowsOf.front ?? windowsOf.left ?? windowsOf.right ?? null,
  "front-window": () => windowsOf.front ?? null, "left-window": () => windowsOf.left ?? null, "right-window": () => windowsOf.right ?? null,
};
