# Dressing the room (2026-12-13, FUN-176)

The person, after seeing how Wayside's owner dresses the shop: "I want some
flexibiliy like that". The model is Wayside's (its ideation 78, 79, 129
and 130): the kit as named choices, ready-made looks, and dressing done in
the room itself rather than in a settings panel.

## What it is

- **The kit** (`web/src/design.ts`, part 1, commit edd43ce): twelve parts,
  each with a few named choices. The wood (trim, sill, door, frames), walls,
  floor, desk, chair, lamp, its light, the view's season, a plant, the
  picture, the name plate and the clock. Seven looks dress all of them at
  once: Study, Morning, Garden, Clay, Cabin, Blue hour, Studio.
  **Study is the room as it was**, so nothing changes until you dress it.
- **Kept** in `~/.wohn/world.json` (`dress`), cleaned on load: an unknown
  choice falls back to the Study's.
- **In the room** (part 2): `D`, or "Dress the room" in your menu. Every
  part wears a small white mark. Point at one and it names itself. Click
  it, and a card beside it shows the choices, each drawn as the thing itself
  by the code that draws it in the room: grain, plaster, floor, the print,
  the plate, and the lamps and plants rendered small. The lamp's card has
  its light under it. The looks run along the foot as small pictures of
  the room in their colours. A pick shows at once and is kept: it's one
  person's room, so there's no "try, then put it up" step. Esc closes the
  card, then dressing.
- **From a terminal or Claude:** `wohn dress` lists every part with the
  current choice starred; `wohn dress look cabin` or `wohn dress walls
  sage floor terrazzo`. The main session's brief has the line, and it's
  told the room is the person's: change it when they ask.

## How it's done

- `scene/room.ts` has a setter per part. A part is rebuilt only when it
  changes (`scene/dressing.ts`, `dressRoom`), so the Study costs nothing.
- `scene/far.ts`: the seasons recolour the far land's merged meshes from
  their kept colours (autumn crowns, spring blossom, winter snow; the snow
  is kept off pure white, which burned out under the tone mapping).
- `scene/clock.ts`: a round wall clock beside the flip clock, or neither.
- Marks: each part has a few spots, and the first that is on screen, not
  under the looks bar, and not behind something solid is used (a raycast
  every 12 frames that ignores the far land, glass, glows, and your own
  head in first person). On a phone, the floor's mark only appears once you
  turn: from the chair the desk and you cover it.
- Picking ignores hidden objects, so a plant or clock you removed can't be
  clicked.

## Checked

Each look and the cards for the lamp, the walls, the picture and the name
plate were screenshotted on a test server (port 5190) and a separate
build, in third person, first person facing the back wall, and at phone
size. The Study was compared with the previous build: it looks the same.
(The page isn't pixel-stable from one load to the next, so a pixel diff
can't prove this.)

## Desk lamps and floor lamps (FUN-185)

The person, dressing the room: "are these supposed to be on the floor? or table",
then "can be both, some of the current options looks like floor lamps,
should have some options for desk". The tall lamps (Opal glass, Enamel,
Rattan, Bare bulb) were floor lamps shrunk onto the desk.

- **The desk lamp** (`lamp`): Paper (the Akari, as it was), a Task lamp (a
  small green enamel lamp, its arm reaching over the desk toward you), a
  Mushroom (an opal glass dome on a slim stem), or None.
- **The floor lamp** (`floorlamp`): None (as it was), Paper, Opal glass,
  Enamel, Rattan, Bare bulb, at full height, on the floor left of the
  desk, back toward the window. It has its own light and halo (no
  shadows). The living room's lamp by the sofa is the same kind, or paper
  when there's none.
- **The light** is shared by both; each lamp's card has it.
- The cards draw a desk lamp on a bit of the desk's wood, and a floor lamp
  on a patch of the room's floor.
- A room dressed before this keeps its tall lamp, now on the floor, and gets
  the paper lamp back on the desk (`cleanDesign`).
- Looks: Study paper / none (unchanged); Morning task / opal; Garden paper /
  rattan; Clay paper / none; Cabin mushroom / bulb; Blue hour mushroom /
  opal; Studio task / enamel.
