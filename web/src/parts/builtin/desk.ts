// Wohn's built-in desk, a part on the kit (FUN-210): the room builds it from this file, and `wohn own desk` copies it into
// the room's folder to be changed. An oak top with eased edges, an apron at its back and sides, four tapered legs.
// Its (0, 0, 0) is the middle of the floor under it; you sit at its +z side. (The sessions' blocks stand on its top:
// keep the top where it is, about 1.7 × 0.8 m at 0.76 m up, until the room can be told where a desk top is.)
import type { Kit } from "../kit.ts";

export const kit = 1;
/** its colours: the top, its edge, the legs and aprons (the room's dressing picks them; a copy keeps the ones it had) */
export const look: { top: number | object; side: number | object; legs: number | object } = { top: 0xc89f72, side: 0xb88f62, legs: 0xa98057 };

export default function desk(k: Kit, o: typeof look = look) {
  const T = k.THREE, W = 1.7, D = 0.8, R = 0.04, TH = 0.045, TOP = 0.7625;
  const m = (x: number | object) => (typeof x === "number" ? k.wood(x) : (x as any));
  const topM = m(o.top), sideM = m(o.side), legM = m(o.legs);
  // the top: a rounded rectangle, its edges eased
  const s = new T.Shape();
  s.moveTo(-W / 2 + R, -D / 2); s.lineTo(W / 2 - R, -D / 2); s.absarc(W / 2 - R, -D / 2 + R, R, -Math.PI / 2, 0, false);
  s.lineTo(W / 2, D / 2 - R); s.absarc(W / 2 - R, D / 2 - R, R, 0, Math.PI / 2, false);
  s.lineTo(-W / 2 + R, D / 2); s.absarc(-W / 2 + R, D / 2 - R, R, Math.PI / 2, Math.PI, false);
  s.lineTo(-W / 2, -D / 2 + R); s.absarc(-W / 2 + R, -D / 2 + R, R, Math.PI, Math.PI * 1.5, false);
  const bev = 0.008;
  const geo = new T.ExtrudeGeometry(s, { depth: TH - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: 0.009, bevelSegments: 3, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  const top = k.mesh(geo, topM, [0, TOP - TH + bev, 0]);
  (top as any).material = [topM, sideM];                 // (its face, and its edge)
  top.name = "top";
  // the legs, tapering to the floor and a little splayed, and the aprons between them
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const lx = x * (W / 2 - 0.09), lz = z * (D / 2 - 0.08);
    k.rod([lx + x * 0.025, 0, lz + z * 0.02], [lx, TOP - TH, lz], 0.017, legM, { r1: 0.026 });
  }
  k.box(W - 0.22, 0.09, 0.022, legM, [0, TOP - TH - 0.045, -D / 2 + 0.085], { round: 0.008 });
  for (const x of [-1, 1]) k.box(0.022, 0.09, D - 0.2, legM, [x * (W / 2 - 0.09), TOP - TH - 0.045, 0], { round: 0.008 });
}
