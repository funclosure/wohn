// The room itself, as the person has it (FUN-211, stage 4 of FUN-179): its size, which windows it has, and where the
// room's working things stand (anchors: the board, the whiteboard, the shelf, the door). It lives in room.json under
// "interior"; anything left out is the built-in room's. Shared by the server (which cleans it) and the page (which
// reads it before it builds the room: /api/interior.js sets it, so a change takes a reload).
//
// The desk stays where it is: it's what the blocks, the chair and your seat are measured from. The front wall stays a
// step in front of it. The rest moves round them.
export interface Interior {
  width: number;                      // the room across (metres): 3.6 to 7
  height: number;                     // floor to ceiling: 2.4 to 3.4
  back: number;                       // how far behind your chair the back wall is (its z): 2.2 to 4.5
  windows: { front: boolean; left: boolean; right: boolean };
  anchors: {
    board: { x: number };                              // the kanban, on the front wall, left of the window (its middle's x)
    whiteboard: { x: number; z: number; turn: number };   // the whiteboard on its stand (turn in radians)
    shelf: { z: number };                              // the bookshelf, on the left wall (its middle's z)
    door: { x: number };                               // the door in the back wall (its middle's x)
  };
}
export const BUILT_IN: Interior = {
  width: 5, height: 2.8, back: 2.7,
  windows: { front: true, left: true, right: true },
  anchors: { board: { x: -1.935 }, whiteboard: { x: 1.52, z: -0.72, turn: -0.7 }, shelf: { z: 1.35 }, door: { x: 1.0 } },
};
const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
/** an interior as given (any of it, or none), made whole and kept to what the room can hold */
export function cleanInterior(raw: unknown): Interior {
  const r = (raw && typeof raw === "object" ? raw : {}) as any, B = BUILT_IN;
  const width = num(r.width, B.width, 3.6, 7), height = num(r.height, B.height, 2.4, 3.4), back = num(r.back, B.back, 2.2, 4.5);
  const w = (r.windows ?? {}) as any, a = (r.anchors ?? {}) as any;
  const half = width / 2;
  return {
    width, height, back,
    windows: { front: w.front !== false, left: w.left !== false, right: w.right !== false },
    anchors: {
      board: { x: num(a.board?.x, Math.max(B.anchors.board.x, -half + 0.4), -half + 0.4, -1.55) },
      whiteboard: { x: num(a.whiteboard?.x, Math.min(B.anchors.whiteboard.x, half - 0.5), -half + 0.5, half - 0.5), z: num(a.whiteboard?.z, B.anchors.whiteboard.z, -0.9, back - 0.6), turn: num(a.whiteboard?.turn, B.anchors.whiteboard.turn, -Math.PI, Math.PI) },
      shelf: { z: num(a.shelf?.z, Math.min(B.anchors.shelf.z, back - 1.35), 0.15, back - 0.85) },
      door: { x: num(a.door?.x, Math.min(B.anchors.door.x, half - 0.6), Math.max(-0.7, -half + 0.6), Math.min(3.1, half - 0.6)) },
    },
  };
}
/** the interior this page was given, before the room was built (the built-in, when it wasn't) */
export const interior: Interior = cleanInterior((globalThis as any).__WOHN_INTERIOR);

// ---------- where things end up (FUN-211, after wohn-main's test): each with a footprint, kept clear of the others ----------
// The interior says where the person wants things; the layout is where they stand, clear of each other: the sofa slides
// away from the doorway, the shelf steps forward from the sofa, the pictures slide along the back wall away from the door,
// the whiteboard goes to the nearest free spot, the board keeps beside the front window. Each move comes with a note.
export interface Layout {
  door: number; sofaX: number; shelfZ: number; whiteboard: { x: number; z: number; turn: number }; board: number;
  painting: number; motto: number; plate: number; notes: string[];
}
const DESK = { x0: -0.85, x1: 0.85, z0: -0.95, z1: -0.15 }, CHAIR = { x0: -0.35, x1: 0.35, z0: -0.15, z1: 0.75 };
const T = 0.14, SOFA_W = 2.0, SOFA_D = 0.82;
const over = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;
const r2 = (n: number) => Math.round(n * 100) / 100;
export function layout(i: Interior): Layout {
  const notes: string[] = [], half = i.width / 2, ZB = i.back, a = i.anchors;
  const door = a.door.x;
  // the sofa, against the back wall: clear of the doorway (and a step either side of it)
  const sofaZ0 = ZB - T / 2 - 0.44 - SOFA_D / 2, sofaZ1 = ZB - T / 2;
  const sofaMin = -half + T / 2 + SOFA_W / 2 + 0.03, sofaMax = half - T / 2 - SOFA_W / 2 - 0.03;
  let sofaX = Math.max(-0.85, sofaMin);
  const blocksDoor = (x: number) => over(x - SOFA_W / 2, x + SOFA_W / 2, door - 0.6, door + 0.6);
  if (blocksDoor(sofaX)) {
    const left = door - 0.6 - SOFA_W / 2, right = door + 0.6 + SOFA_W / 2;
    const fits = [left, right].filter((x) => x >= sofaMin && x <= sofaMax).sort((p, q) => Math.abs(p - sofaX) - Math.abs(q - sofaX));
    if (fits.length) { sofaX = fits[0]; notes.push(`The sofa slid ${fits[0] < door ? "left" : "right"} to x ${r2(sofaX)}, clear of the door.`); }
    else notes.push("There's no room for the sofa beside the door: it stands across the doorway.");
  }
  // the shelf, on the left wall: clear of the sofa's end
  const shelfFront = -half + T / 2 + 0.34;
  let shelfZ = a.shelf.z;
  if (over(shelfZ - 0.77, shelfZ + 0.77, sofaZ0, sofaZ1) && sofaX - SOFA_W / 2 < shelfFront + 0.05) {
    const z = sofaZ0 - 0.05 - 0.77;
    if (z >= 0.15) { if (Math.abs(z - shelfZ) > 0.01) notes.push(`The bookshelf stepped forward to z ${r2(z)}, clear of the sofa.`); shelfZ = Math.min(shelfZ, z); }
    else notes.push("The bookshelf and the sofa overlap: the room is too short for both along the left wall.");
  }
  // the board, on the front wall beside its window
  let board = a.board.x;
  if (i.windows.front && board + 0.31 > -1.53) {
    const want = -1.53 - 0.31;
    if (want >= -half + T / 2 + 0.33) { board = want; notes.push(`The board stays beside the front window, at x ${r2(board)}.`); }
    else notes.push("There's no room for the board beside the front window: it overlaps it (a narrower window, or a wider room, would make room).");
  }
  // the whiteboard on its stand (about a metre round): clear of the desk, your chair, the sofa, the shelf and the doorway
  // (its stand may stand near a wall; it keeps a wider berth from the desk and its tray)
  const R = 0.55, W = 0.42, inRoom = (x: number, z: number) => x > -half + W && x < half - W && z > -1.25 + W && z < ZB - W;
  const clear = (x: number, z: number) => inRoom(x, z)
    && !(over(x - R, x + R, DESK.x0, DESK.x1) && over(z - R, z + R, DESK.z0, DESK.z1))
    && !(over(x - R, x + R, CHAIR.x0, CHAIR.x1) && over(z - R, z + R, CHAIR.z0, CHAIR.z1))
    && !(over(x - R, x + R, sofaX - SOFA_W / 2, sofaX + SOFA_W / 2) && over(z - R, z + R, sofaZ0, sofaZ1))
    && !(x - R < shelfFront && over(z - R, z + R, shelfZ - 0.77, shelfZ + 0.77))
    && !(over(x - R, x + R, door - 0.5, door + 0.5) && z + R > ZB - 0.9);
  const wb = { ...a.whiteboard };
  if (!clear(wb.x, wb.z)) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let x = -half + W; x <= half - W; x += 0.05) for (let z = -1.25 + W; z <= ZB - W; z += 0.05) {
      if (!clear(x, z)) continue;
      const d = Math.hypot(x - wb.x, z - wb.z);
      if (d < bd) { bd = d; best = [x, z]; }
    }
    if (best) { notes.push(`The whiteboard can't stand at ${r2(wb.x)}, ${r2(wb.z)} (it would hit something): it's at ${r2(best[0])}, ${r2(best[1])}.`); wb.x = r2(best[0]); wb.z = r2(best[1]); }
    else notes.push("There's no free spot for the whiteboard in this room: it stands where it was asked.");
  }
  // on the back wall, either side of the door: the name plate beside it, the painting and the motto clear of the doorway
  const wallL = -half + T / 2 + 0.05, wallR = half - T / 2 - 0.05, doorL = door - 0.5, doorR = door + 0.5;
  let plate = doorL - 0.25; if (plate - 0.1 < wallL) plate = doorR + 0.25;
  const pieces: [number, number][] = [[doorL - 0.05, doorR + 0.05], [plate - 0.12, plate + 0.12]];
  const slide = (want: number, hw: number, name: string): number => {
    const clearOf = (x: number) => x - hw >= wallL && x + hw <= wallR && pieces.every(([p0, p1]) => !over(x - hw, x + hw, p0 - 0.06, p1 + 0.06));
    let x = want;
    if (!clearOf(x)) {
      const tries: number[] = [];
      for (let d = 0.05; d < i.width; d += 0.05) tries.push(want - d, want + d);
      const found = tries.find(clearOf);
      if (found !== undefined) { x = r2(found); notes.push(`The ${name} slid along the back wall to x ${x}, clear of the door.`); }
      else notes.push(`There's no room for the ${name} on the back wall beside the door.`);
    }
    pieces.push([x - hw, x + hw]);
    return x;
  };
  const painting = slide(-0.45, 0.42, "painting");
  const motto = slide(Math.max(-1.6, -half + 0.42), 0.26, "motto");
  return { door, sofaX, shelfZ, whiteboard: wb, board, painting, motto, plate, notes };
}
/** where things stand in this page's room */
export const placed: Layout = layout(interior);
