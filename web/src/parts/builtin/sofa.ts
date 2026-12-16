// Wohn's built-in sofa, a part on the kit (FUN-210): the room builds it from this file, and `wohn own sofa` copies it
// into the room's folder to be changed. A felt sofa along the back wall: a soft base and back, plump cushions, an arm
// at each end on short turned legs; a pillow at its left end (your head, lying down) and a throw over the right arm.
import type { Kit } from "../kit.ts";

export const kit = 1;
/** its colours (the room's dressing picks them; a copy keeps the ones it had) */
/** where you sit: its seat cushion's top (metres up). Change it with the cushions, and you sit and lie on it there */
export const seat = { height: 0.505 };
export const look = { cover: 0x7d8f86, cushion: 0x879a90, sheen: 0xc9d6cf, pillow: 0xe8dcc4, throw: 0xc98f5a };

export default function sofa(k: Kit, o: typeof look = look) {
  const W = 2.0, D = 0.82;                              // its length and depth (metres)
  const cloth = k.fabric(o.cover, o.sheen), cushion = k.fabric(o.cushion, o.sheen), pillow = k.fabric(o.pillow, 0xffffff), thr = k.fabric(o.throw, 0xf0c79a);
  k.box(W, 0.24, D, cloth, [0, 0.26, 0], { round: 0.06 });                          // the base
  k.box(W, 0.52, 0.2, cloth, [0, 0.56, 0.31], { round: 0.08 }).rotation.x = -0.08;    // the back
  for (const x of [-(W / 2 - 0.07), W / 2 - 0.07]) k.box(0.2, 0.44, D + 0.02, cloth, [x, 0.35, 0], { round: 0.08 });   // the arms
  for (const x of [-0.42, 0.42]) {
    k.box(0.82, 0.13, 0.64, cushion, [x, 0.44, -0.06], { round: 0.055 });           // a seat cushion
    k.box(0.8, 0.4, 0.15, cushion, [x, 0.68, 0.18], { round: 0.07 }).rotation.x = -0.18;   // a back cushion
  }
  const p = k.box(0.16, 0.3, 0.4, pillow, [-(W / 2 - 0.24), 0.6, -0.04], { round: 0.07 });
  p.rotation.set(0, 0.1, -0.32); p.name = "pillow";     // (the room lays it down under your head as you lie down)
  k.box(0.21, 0.05, D + 0.04, thr, [W / 2 - 0.08, 0.585, -0.02], { round: 0.022 }).rotation.z = 0.06;   // the throw, over the arm
  k.box(0.04, 0.3, D + 0.04, thr, [W / 2 + 0.035, 0.44, -0.02], { round: 0.018 });                    // and down its side
  const legs = k.woodDark();
  for (const [x, z] of [[-(W / 2 - 0.08), -0.33], [W / 2 - 0.08, -0.33], [-(W / 2 - 0.08), 0.33], [W / 2 - 0.08, 0.33]]) k.rod([x, 0, z], [x, 0.15, z], 0.018, legs, { r1: 0.024 });
}
