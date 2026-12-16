# 29 · Writing a part (FUN-209, stage 2 of FUN-179)

A part is one thing in the room, written as a small file in the room's folder: `~/.wohn/parts/<name>.ts`. It's
built from the kit, so it keeps working as Wohn changes. Save it and the open room rebuilds just it, within about a
second. This page is for the person and for the main session, which reads it before writing or changing a part.

## The file

```ts
// ~/.wohn/parts/stool.ts: a small stool, a round seat on three legs
export const kit = 1;                       // the kit it's written for
export const at = { x: 1.6, z: 1.4 };       // where it stands (metres); y and turn (radians) too, if you like

export default function (k) {               // k is the kit: everything a part builds with
  const wood = k.wood();
  k.cylinder(0.17, 0.035, wood, [0, 0.45, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.rod([Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.cos(a) * 0.09, 0.44, Math.sin(a) * 0.09], 0.014, wood);
  }
}
```

- **The name:** small letters, digits and dashes.
- **Standing in for a built-in:** a part named after a built-in stands in for it, and the built-in is hidden while it
  stands. The built-ins are `sofa`, `chair`, `desk`, `painting`, `desk-lamp`, `floor-lamp`, `plant`, `motto`, `clock`
  and `name-plate`. `wohn own <name>` starts you off with a copy (docs/30-make-it-yours.md). Such a part goes where the built-in stood
  unless its `at` says otherwise. Any other name is a new thing.
- **Where things are:** metres, x across the room (− left, + right as you face the front window), y up, z toward the
  back wall. The room is 5 m wide; the front wall is at z −1.25, the back wall at z 2.7; the desk top is at y 0.76.
  The part's (0, 0, 0) is the point it stands on.
- **Types:** they're optional (`import type { Kit } from "wohn/kit"` is allowed). A part imports nothing else.

## The kit (version 1)

Every shape goes into the part (or into `{ in: group }`), and casts and takes shadows. `at` is its middle, `[x, y, z]`.

- **Materials:**
  - `k.felt(colour)`, `k.fabric(colour, sheen?)` (upholstery, with a sheen), `k.wood()` (the room's wood as it's dressed) or
    `k.wood(colour)`, `k.woodDark()`;
  - `k.plaster(colour)`, `k.paper(colour)`, `k.brass()`, `k.metal(colour)`, `k.glass()`;
  - `k.glow(colour)` (lit from inside, for a shade).

  Colours are numbers like `0xa0573a`.
- **Shapes:**
  - `k.box(w, h, d, m, at, { round })`;
  - `k.cylinder(r, h, m, at, { top, sides })` (standing up; `top` for a taper);
  - `k.sphere(r, m, at)`;
  - `k.rod(from, to, r, m, { r1 })`;
  - `k.group(at)`.
- **Helpers:**
  - `k.legs(w, d, h, m, { r, inset })`: four legs under a w × d top at height h;
  - `k.cushion(w, h, d, m, at)`;
  - `k.frame(w, h, m, at, { border, depth, inside })`: a frame for the wall;
  - `k.light(colour, strength, at, { reach })` (strength 0 to 3);
  - `k.turn(obj, radians)`, `k.size(obj, n | [x, y, z])`, `k.paint(obj, colour, which?)` (recolour all of it, or the
    pieces whose name has `which` in it);
  - `k.builtin(name)`: a copy of a built-in as the room is dressed now, to start from;
  - `k.plane(w, h, m, at)`, `k.mesh(geometry, m, at)` (a shape made with `k.THREE`), `k.art(name)` (one of the room's
    prints, as a material).
- **Escape hatch:** `k.THREE` is three.js itself, for what the kit doesn't have yet. It's outside the kit's promise
  to stay the same.

Within a version the kit only grows: nothing is taken away or changed. A part that says `kit = 2` on a Wohn with kit 1
is skipped, with a line saying so.

## When it goes wrong

- **What can break it:** a part that reads wrong, throws, or runs on and on (each loop is counted, and past two
  million turns it stops) doesn't build.
- **What happens then:** it's skipped. The built-in stands in (or, for a new thing, nothing), a small "!" shows where
  it would be, and pointing at it says why.
- **`wohn parts`** lists every part: built, or broken and why, and what it stands in for. Run it after changing a part.
- **Can only draw:** a part may not reach the network, files, storage or the page. `fetch`, `WebSocket`, `document`,
  `localStorage`, `eval` and their like are refused, with a line naming which. This guards against mistakes in your
  own files; it isn't a sandbox for code from strangers.
- **Kept in git:** each saved change is a commit ("Part: stool edited", stage 1), so `wohn undo` takes it back.

Code: `web/src/parts/kit.ts` (the kit), `web/src/parts/own.ts` (building parts in the room), `server/parts.ts`
(reading, checking and serving them, and how each went).
