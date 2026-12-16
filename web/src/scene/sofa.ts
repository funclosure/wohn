// The sofa (FUN-193; the person, 12-13: "and I need to sofa that I can sit or lay down on"): along the back wall, behind
// you, between the doorway and the shelf, under the painting and the motto, facing the desk across the room. Made as the
// living room's is (room.ts): a soft fabric with a sheen, plump cushions, short turned legs; a pillow at its left end
// for your head when you lie down, a throw over the other arm. Its fabric is a part of the dressing (design.ts SOFAS),
// or none. A tap on it sits you there; another lays you down (me.ts setSeat).
import { placed } from "../interior.ts";
import * as THREE from "three";
import { scene } from "./kit.ts";
import { makeKit } from "../parts/kit.ts";
import buildSofa from "../parts/builtin/sofa.ts";
import { SOFA_FABRIC } from "../parts/builtin/looks.ts";
import { ZB, T, timber, timberDark } from "./room.ts";
import { pickables } from "./blocks.ts";
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
import { SOFAS, type Choice } from "../design.ts";

/** where it stands: its middle, along the back wall (x), and out from it (z); it faces -z, the desk */
/** where you sit on the sofa: its seat's height, from the sofa there (a sofa of the person's own may say: FUN-211) */
export const sofaSeat = { height: 0.505 };
export const SOFA = { x: placed.sofaX, z: ZB - T / 2 - 0.44, w: 2.0, d: 0.82, seat: 0.505 };   // (kept inside a narrower room: FUN-211)
const g = new THREE.Group(); g.position.set(SOFA.x, 0, SOFA.z); scene.add(g);
export const sofaGroup = g;                            // (a part in the room's folder can stand in for it: FUN-209)
/** what of it the view mustn't back into: the seat, low, and the back, tall; the view may stand over the cushions,
 *  looking down past you (main.ts puts them with views.ts's blockers: this file can't import views.ts, which needs
 *  me.ts, which needs this) */
export const SOFA_BOXES = [
  new THREE.Box3(new THREE.Vector3(SOFA.x - SOFA.w / 2, 0, SOFA.z - SOFA.d / 2), new THREE.Vector3(SOFA.x + SOFA.w / 2, 0.5, ZB)),
  new THREE.Box3(new THREE.Vector3(SOFA.x - SOFA.w / 2, 0, SOFA.z + 0.2), new THREE.Vector3(SOFA.x + SOFA.w / 2, 0.85, ZB)),
];
let kind: Choice<"sofa"> | "" = "";
const mats: THREE.Material[] = [];

/** the sofa in a fabric, at the origin facing -z (its back +z): for the room, and for the dressing card's picture. Built
 *  from its part on the kit (FUN-210: web/src/parts/builtin/sofa.ts), which `wohn own sofa` copies into the room's folder */
export function sofaModel(c: Exclude<Choice<"sofa">, "none">, own: THREE.Material[] = []): THREE.Group {
  const m = new THREE.Group();
  buildSofa(makeKit(m), { ...(SOFA_FABRIC[c] ?? SOFA_FABRIC.sage) });
  // (its own materials, to let go of when it's dressed anew; not the room's woods, which it shares)
  m.traverse((x) => { const mm = (x as THREE.Mesh).material; if (mm && !Array.isArray(mm) && mm !== timber && mm !== timberDark && !own.includes(mm)) own.push(mm); });
  m.userData.pillow = m.getObjectByName("pillow");
  return m;
}

/** dress it (FUN-176): a fabric, or none */
export function setSofa(c: Choice<"sofa">) {
  if (c !== "none" && !SOFA_FABRIC[c as keyof typeof SOFA_FABRIC]) c = "sage";             // (a server older than the sofa sends none: the Study's)
  if (c === kind) return;
  kind = c;
  for (const o of [...g.children]) {
    g.remove(o);
    o.traverse((x) => { const i = pickables.indexOf(x); if (i >= 0) pickables.splice(i, 1); if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).geometry.dispose(); });
  }
  for (const m of mats.splice(0)) m.dispose();
  SOFA_BOXES[0].max.y = c === "none" ? -1 : 0.5; SOFA_BOXES[1].max.y = c === "none" ? -1 : 0.85;
  if (c === "none") return;
  const m = sofaModel(c, mats);
  pillow = m.userData.pillow; pillowK = -1;
  m.traverse((x) => { if ((x as THREE.Mesh).isMesh) { x.userData.sofa = true; pickables.push(x); } });
  g.add(m);
}
// the pillow: propped against the arm; laid down under your head as you lie down (FUN-202)
let pillow: THREE.Mesh | null = null, pillowK = -1;
export function setPillow(k: number) {
  if (!pillow || Math.abs(k - pillowK) < 1e-4) return;
  pillowK = k;
  const e = k * k * (3 - 2 * k);
  pillow.position.set(lerp(-(SOFA.w / 2 - 0.24), -(SOFA.w / 2 - 0.36), e), lerp(0.6, 0.585, e), lerp(-0.04, -0.06, e));
  pillow.rotation.set(0, lerp(0.1, 0, e), lerp(-0.32, Math.PI / 2 - 0.22, e));
}
export const sofaThere = () => kind !== "" && kind !== "none";

// ---------- where you are on it, in the room ----------
/** sitting: on the right cushion, a little forward, facing the desk */
export const SIT_AT = new THREE.Vector3(SOFA.x + 0.42, 0, SOFA.z - 0.1);
/** lying: along it, your head on the pillow at its left end (-x… the figure's +x, as it faces -z) */
export const LIE_AT = new THREE.Vector3(SOFA.x, 0, SOFA.z - 0.08);
/** the mark for the dressing card */
export const SOFA_MARKS = () => [new THREE.Vector3(SOFA.x + 0.1, 0.62, SOFA.z - 0.1), new THREE.Vector3(SOFA.x - 0.5, 0.62, SOFA.z - 0.1), new THREE.Vector3(SOFA.x, 0.9, SOFA.z + 0.25)];
