// Where on the desk a block may stand (FUN-195; the person, 12-13, their block half under the task lamp and against another:
// "when draggy, can we have long press to pick it up, then drag"). What a block is set down clear of: the other blocks,
// the desk lamp (its base, and a task lamp's shade where its arm reaches out over the desk), your keyboard and hands.
// Shared by the page (a block you lift lands clear: web/src/scene/blocks.ts) and the server (a free spot for a block put
// on the desk with no place: server/world.ts freeSpot). In the room's coordinates (web/src/scene/room.ts): x across, z
// away from you, the desk's top from x −0.78 to 0.78 and z −0.92 to −0.2.

export const DESK = { x0: -0.78, x1: 0.78, z0: -0.92, z1: -0.2 };
export type Spot = { x: number; z: number };
export type Disc = Spot & { r: number };

/** how far a block reaches from its middle, as a disc: the main one is drawn 1.6 times the size */
export const blockR = (main: boolean) => (main ? 0.12 : 0.075);

/** the desk lamp's base (room.ts DESK_LAMP_AT), and where a task lamp's arm aims: toward you (room.ts setLamp) */
const LAMP = { x: -0.68, z: -0.78 }, AIM = { x: 0, z: 0.02 };
/** what the desk lamp covers, for its kind (design.ts LAMPS): a disc for its base; a task lamp's shade, out along its arm */
export function lampDiscs(kind: string): Disc[] {
  if (kind === "none") return [];
  if (kind !== "task") return [{ ...LAMP, r: kind === "paper" ? 0.12 : 0.1 }];
  const a = Math.atan2(AIM.z - LAMP.z, AIM.x - LAMP.x), at = (d: number, r: number): Disc => ({ x: LAMP.x + Math.cos(a) * d, z: LAMP.z + Math.sin(a) * d, r });
  return [{ ...LAMP, r: 0.08 }, at(0.12, 0.05), at(0.24, 0.1)];
}
/** your keyboard and your hands on it (me.ts, keyboard.ts): a patch in front of you */
const KEYS = { x0: -0.21, x1: 0.21, z0: -0.4, z1: DESK.z1 };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** a spot for a block of reach r, near where it's wanted, clear of the others, the lamp and the keyboard: pushed out of
 *  each in turn, a few times round, and kept on the desk */
export function settle(p: Spot, r: number, others: Disc[], lamp: string): Spot {
  let x = clamp(p.x, DESK.x0, DESK.x1), z = clamp(p.z, DESK.z0, DESK.z1);
  const discs = [...others, ...lampDiscs(lamp)];
  for (let i = 0; i < 16; i++) {
    let moved = false;
    for (const d of discs) {
      let dx = x - d.x, dz = z - d.z, n = Math.hypot(dx, dz);
      const need = d.r + r;
      if (n >= need - 1e-4) continue;
      if (n < 1e-6) { dx = x <= 0 ? 1 : -1; dz = 0; n = 1; }         // right on it: toward the desk's middle
      x = d.x + (dx / n) * need; z = d.z + (dz / n) * need; moved = true;
    }
    // the keyboard: out of its patch the shortest way, but never toward you (off the desk's edge)
    const kx = clamp(x, KEYS.x0, KEYS.x1), kz = clamp(z, KEYS.z0, KEYS.z1), kn = Math.hypot(x - kx, z - kz);
    if (kn < r) {
      const left = x - (KEYS.x0 - r), right = KEYS.x1 + r - x, back = z - (KEYS.z0 - r);
      const m = Math.min(left, right, back);
      if (m === back) z = KEYS.z0 - r; else if (m === left) x = KEYS.x0 - r; else x = KEYS.x1 + r;
      moved = true;
    }
    x = clamp(x, DESK.x0, DESK.x1); z = clamp(z, DESK.z0, DESK.z1);
    if (!moved) break;
  }
  return { x: Math.round(x * 1000) / 1000, z: Math.round(z * 1000) / 1000 };
}
/** whether a block of reach r at p stands clear of everything (the server's free spot uses it) */
export function clear(p: Spot, r: number, others: Disc[], lamp: string) {
  const s = settle(p, r, others, lamp);
  return Math.hypot(s.x - p.x, s.z - p.z) < 1e-3;
}
