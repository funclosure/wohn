// The whiteboard on its stand (FUN-161; the person, 12-13, in the room: "and like the whiteboard in wayside, I want the
// larger standing whiteboard in the room that I can brainstorm things"): a white board, 1.2 m by 0.8, on an oak easel on
// the floor right of the desk, turned toward your chair, with its markers and eraser on the ledge under it. Its face is
// what's drawn on it (ink-draw.ts, the same as up close). A tap on it (or W) lifts the board off the easel and brings it
// to you, then opens it up close (ui/ink.ts); put away, it goes back onto the easel. As Wayside's table board comes
// onto the table before it opens (the person, on Wayside's: "animate it to the table first, then show the window").
import { placed } from "../interior.ts";
import * as THREE from "three";
import { seeThrough } from "./occlude.ts";
import { scene, camera } from "./kit.ts";
import { Mt, put, rb, rod, ease } from "./make.ts";
import { TONES } from "./surfaces.ts";
import { pickables } from "./blocks.ts";
import { INK_COLOURS, INK_W } from "../ink-model.ts";
import { InkLayer, inkStore } from "../ink-draw.ts";

/** the board's face (3:2, as the board's own units), its frame, how far it leans back, and its middle's height */
export const BW = 1.2, BH = 0.8;
const FR = 0.035, TILT = 0.1, CY = 1.07, BZ = 0.06;
/** where it stands: on the floor right of the desk, past its right end, turned toward your chair */
const X = placed.whiteboard.x, Z = placed.whiteboard.z, YAW = placed.whiteboard.turn;   // (FUN-211)

const timber = Mt(TONES.oak.c, { roughness: 0.7 }), timberDark = Mt(TONES.oak.dark, { roughness: 0.72 });
const stand = new THREE.Group(); stand.name = "whiteboard stand";
export const whiteboardStand = stand;                     // (FUN-211)
stand.position.set(X, 0, Z); stand.rotation.y = YAW; scene.add(stand); seeThrough(stand);

// ---------- the easel: two front legs splayed a little, a back leg, a brace, the ledge the board stands on ----------
const TOPY = CY + BH / 2 + 0.2;
for (const sd of [-1, 1]) {
  rod(stand, new THREE.Vector3(sd * 0.5, 0, 0.13), new THREE.Vector3(sd * 0.4, TOPY, -0.1), 0.019, 0.015, timber, 10);
  put(stand, new THREE.SphereGeometry(0.02, 10, 8), timberDark, sd * 0.5, 0.012, 0.13);            // its foot
}
rod(stand, new THREE.Vector3(0, TOPY - 0.02, -0.12), new THREE.Vector3(0, 0, -0.55), 0.015, 0.019, timber, 10);   // the back leg
put(stand, rb(0.86, 0.05, 0.035, 0.008), timber, 0, TOPY - 0.02, -0.1);                           // across the top
put(stand, rb(0.98, 0.035, 0.025, 0.006), timber, 0, 0.42, 0.065);                               // the brace
// the ledge: a shallow oak tray with a lip, on two pegs into the legs
const LY = CY - (BH / 2 + FR) * Math.cos(TILT) - 0.016, LZ = BZ + (BH / 2 + FR) * Math.sin(TILT) + 0.03;
put(stand, rb(BW + 0.16, 0.024, 0.1, 0.006), timber, 0, LY, LZ);
put(stand, rb(BW + 0.16, 0.03, 0.014, 0.005), timberDark, 0, LY + 0.022, LZ + 0.046);
// the markers on it (one of each colour, lying along it) and the eraser
INK_COLOURS.forEach((c, i) => {
  const g = new THREE.Group(); g.position.set(-0.4 + i * 0.075, LY + 0.022, LZ + 0.004); g.rotation.set(0, (i - 1.5) * 0.09, Math.PI / 2); stand.add(g);
  put(g, new THREE.CylinderGeometry(0.0095, 0.0095, 0.1, 12), Mt(0xf2efe8, { roughness: 0.5 }), 0, -0.01, 0);
  put(g, new THREE.CylinderGeometry(0.0105, 0.0105, 0.04, 12), Mt(c, { roughness: 0.45 }), 0, 0.055, 0);   // its cap, its colour
})
put(stand, rb(0.12, 0.028, 0.05, 0.008), Mt(0x5b5f66, { roughness: 1 }), 0.3, LY + 0.026, LZ);
put(stand, rb(0.12, 0.022, 0.05, 0.006), timber, 0.3, LY + 0.05, LZ);

// ---------- the board: its face (drawn), a pale back, an oak frame round it ----------
const PX = 1536, PY = PX * (BH / BW);
const faceCanvas = document.createElement("canvas");
const layer = new InkLayer(faceCanvas, "#f7f6f2");
layer.size(PX, PY, PX / INK_W);
layer.draw(inkStore);
const tex = new THREE.CanvasTexture(faceCanvas);
tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
const board = new THREE.Group(); board.name = "whiteboard"; scene.add(board);
seeThrough(board, () => boardAt() === "easel");      // (never the board you're drawing on, up close)
const face = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0 }));
face.position.z = 0.009; face.receiveShadow = true; face.userData.whiteboard = true;
board.add(face); pickables.push(face);
put(board, new THREE.BoxGeometry(BW, BH, 0.014), Mt(0xd9d4ca, { roughness: 0.8 }), 0, 0, 0);
for (const [x, y, w, h] of [[0, BH / 2 + FR / 2, BW + FR * 2, FR], [0, -BH / 2 - FR / 2, BW + FR * 2, FR], [-BW / 2 - FR / 2, 0, FR, BH], [BW / 2 + FR / 2, 0, FR, BH]]) {
  const f = put(board, rb(w, h, 0.03, 0.008), timber, x, y, 0.004);
  f.userData.whiteboard = true; pickables.push(f);
}
// its place on the easel, in the room
const local = new THREE.Object3D(); local.position.set(0, CY, BZ); local.rotation.x = -TILT; stand.add(local);
stand.updateMatrixWorld(true);
const restAt = new THREE.Vector3(), restQ = new THREE.Quaternion();
local.getWorldPosition(restAt); local.getWorldQuaternion(restQ);
stand.remove(local);
board.position.copy(restAt); board.quaternion.copy(restQ);

/** points on it, for what you see (sight.ts): its middle and its corners */
export const WHITEBOARD_POINTS: [number, number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => {
  const p = new THREE.Vector3(a * BW * 0.45, b * BH * 0.45, 0).applyQuaternion(restQ).add(restAt);
  return [p.x, p.y, p.z];
});

// ---------- the fly: off the easel and in front of you, at the size it opens up close; and back ----------
let k = 0, want = 0, frac = 0.7;
const FLY_S = 0.55;
/** bring it to you (open: frac, how much of the screen's width the board takes up close) or put it back */
export function flyBoard(open: boolean, screenFrac = frac) { want = open ? 1 : 0; frac = screenFrac; }
/** where it is: on its easel, in front of you, or on its way */
export const boardAt = () => (k === 0 ? "easel" : k === 1 ? "you" : "moving");
const front = new THREE.Vector3(), frontQ = new THREE.Quaternion(), fwd = new THREE.Vector3();
let drawnAt = -1, drawnVer = -1, texAt = 0;
export function stepWhiteboard(dt: number, now = performance.now()) {
  // its face, when the board changed (no more than about 15 times a second)
  if ((drawnAt !== inkStore.changed || drawnVer !== inkStore.ver) && now - texAt > 66) {
    texAt = now; drawnAt = inkStore.changed; drawnVer = inkStore.ver;
    layer.draw(inkStore);
    tex.needsUpdate = true;
  }
  if (k === want && k === 0) return;
  k = want > k ? Math.min(want, k + dt / FLY_S) : Math.max(want, k - dt / FLY_S);
  // in front of the camera, as far as makes its face take up frac of the screen's width, facing you
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
  const d = BW / (2 * frac * tanH);
  camera.getWorldDirection(fwd);
  front.copy(camera.position).addScaledVector(fwd, d);
  frontQ.copy(camera.quaternion);
  const e = ease(k);
  board.position.lerpVectors(restAt, front, e);
  board.position.y += Math.sin(Math.PI * e) * 0.12;                 // (lifted a little on its way, over the desk's end)
  board.quaternion.slerpQuaternions(restQ, frontQ, e);
}
