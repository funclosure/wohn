# 31 · The room itself is interior: its shape, windows and anchors (FUN-211, stage 4 of FUN-179)

The room's size, its windows, and where its working things stand are the person's too. They live in `room.json`
under `"interior"`, and anything left out is the built-in room's. The person's principle: the repo keeps the affordances
(moving and looking, blocks, talk, chat, slips, the board and whiteboard as working things), and the person's folder
holds the interior.

## What can change

```json
"interior": {
  "width": 4, "height": 2.8, "back": 3.4,
  "windows": { "front": true, "left": false, "right": true },
  "anchors": { "board": { "x": -1.6 }, "whiteboard": { "x": 1.1, "z": -0.6, "turn": -0.5 }, "shelf": { "z": 1.35 }, "door": { "x": 0.3 } }
}
```

- **Size:** across from 3.6 to 7 m, floor to ceiling from 2.4 to 3.4 m, and the back wall 2.2 to 4.5 m behind the
  chair. The desk stays where it is: the blocks, the chair and your seat are measured from it. The front wall stays
  a step in front of it.
- **Windows:** front, left, right. One left out is wall.
- **Anchors**, where the room's working things stand:
  - the kanban board on the front wall (its x);
  - the whiteboard on its stand (x, z and its turn);
  - the bookshelf on the left wall (its z);
  - the door in the back wall (its x). The name plate goes beside it.

  Each is kept to what the room can hold, and a missing one is the built-in's. The motto and the sofa stay inside a
  narrower room.
- **Seats:** a sofa of the person's own can say how high its seat is: `export const seat = { height: 0.5 }`. The
  figure sits and lies on it there. The built-in sofa's part says it too.

## How it's changed

- `wohn room shape [width W] [height H] [back Z] [windows front,left,right|none]`.
- `wohn room anchor board <x> | whiteboard <x> <z> [turn] | shelf <z> | door <x>`.
- Or edit `room.json` by hand (the main session can). The server reads it again a moment after it's saved, keeps
  each value to what the room can hold (writing that back), commits it ("The room: 4 m across…; Windows: no left
  window; Moved: the door"), and the open pages reload. A page reloads when the room's shape changes because the
  room is built once, from `/api/interior.js`, which it reads before anything else. It waits while you're typing.
- `wohn undo` takes a change back, as with everything else in the room's folder.

## Clear of each other (after wohn-main's test)

The interior says where the person wants things. The layout (`layout()` in `web/src/interior.ts`) works out where
they stand, each with a footprint, clear of the others. Each thing that had to move comes with a plain note, which
`wohn room shape|anchor` prints (and the room's data carries as `interiorNotes`). The person's own values stay as they
wrote them.

- **The sofa** slides away from the doorway, a step clear of it either side. With no room either side, it says so.
- **The bookshelf** steps forward from the sofa's end when they'd meet in a short or narrow room.
- **The board** keeps beside the front window. With no room there, it says so.
- **The whiteboard** goes to the nearest free spot, clear of the desk and tray, your chair, the sofa, the shelf and the
  doorway.
- **On the back wall,** the name plate goes beside the door, and the painting and the motto slide along the wall away
  from the doorway.
- **A part of the person's own** that overlaps the desk, the chair, the sofa, the bookshelf, the whiteboard, the board
  or another of their parts is said to in `wohn parts` ("overlaps the desk"). It isn't stopped.
- **Folded commits:** a change folded into the one before is named whole ("Moved: the whiteboard, the door"), from
  before the first.

## Not yet

- **Furniture against a wall:** furniture placed against a wall in the built-in room (the floor lamp, the plant on
  the front sill) doesn't move with a wall that moves. In a narrow room, or with no front window, they can stand
  oddly. A part of the person's own can put them anywhere (`at`).
- **The shelf** can only be on the left wall: walking to it to fetch a book (FUN-202) knows that wall.
- **The desk** isn't an anchor that moves.
- **The chair's seat height** doesn't follow a chair of the person's own.
- **The living room** through the door, and the far view, stay as they are.

Code: `web/src/interior.ts` (the shape, cleaned; shared with the server), `web/index.html` (`/api/interior.js` before
the room is built), `web/src/scene/room.ts` (size, windows, the door and plate), `kanban.ts`, `whiteboard.ts`,
`shelf.ts`, `sofa.ts` (`sofaSeat`), `me.ts`; `server/world.ts` (`interior` in room.json, `reloadRoom` for hand edits,
`whatChanged`), `server/home.ts` (room.json watched), `bin/wohn` (`room shape`, `room anchor`).
