// Wohn's built-in painting, a part on the kit (FUN-210): the room builds it from this file, and `wohn own painting`
// copies it into the room's folder to be changed. A print in a thin dark frame, on the wall behind you; which print, the
// room's dressing picks (hills, shapes, sun, lines, cups, leaf). Its (0, 0, 0) is its middle; it faces +z.
import type { Kit } from "../kit.ts";

export const kit = 1;
/** which print, and the frame's colour (a copy keeps the ones it had) */
export const look = { art: "hills", frame: 0x2a2a2a };

export default function painting(k: Kit, o: typeof look = look) {
  const w = 0.84, h = 0.6, bar = 0.03, D = 0.03, mat = 0.05;   // its size, the frame's bars, the paper's margin
  const fm = k.wood(o.frame);
  k.box(w, bar, D, fm, [0, h / 2 - bar / 2, D / 2], { round: 0.006 });
  k.box(w, bar, D, fm, [0, -h / 2 + bar / 2, D / 2], { round: 0.006 });
  k.box(bar, h - 2 * bar + 0.002, D, fm, [-w / 2 + bar / 2, 0, D / 2], { round: 0.006 });
  k.box(bar, h - 2 * bar + 0.002, D, fm, [w / 2 - bar / 2, 0, D / 2], { round: 0.006 });
  k.box(w - 2 * bar + 0.004, h - 2 * bar + 0.004, 0.008, k.paper(0xf1ede5), [0, 0, 0.012]);   // the backing
  k.plane(w - 2 * bar - 2 * mat, h - 2 * bar - 2 * mat, k.art(o.art), [0, 0, 0.0165]).name = "print";
}
