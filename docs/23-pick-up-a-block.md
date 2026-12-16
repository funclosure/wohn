# Pick up a block: hold, then move it (2026-12-13, FUN-195)

The person: "when draggy, can we have long press to pick it up, then drag". Their block sat half under the task lamp and
against another, and a drag that started on a block moved it at once, so moving one meant aiming at it exactly, and
turning the view from a block moved the block.

- **Hold a block** still for about half a second (mouse, trackpad or finger): it lifts off the desk, its shadow
  spreads, and it follows you. Let go to set it down.
- **A quick press** is still a tap: it opens the session. **A press that moves** before the half second turns the
  view, as a drag on the room does. Neither moves a block by accident.
- **Where it lands** shows while you hold it, as a dashed outline on the desk. The spot is nudged clear of the other
  blocks, the desk lamp (its base, and a task lamp's shade where its arm reaches over the desk) and your keyboard and
  hands. On release the block glides there.
- **Over the tray**, the tray warms; let go and the block goes back into the tray.
- **Esc** while holding puts it back where it was.
- On a phone, a long press no longer brings up the browser's menu or selects text.
- **The server too:** a block put on the desk with no place (`wohn place <name>`, a new background session) gets a
  free spot clear of the lamp's actual footprint, the task lamp's shade included (it used to land under it).

The footprints live in one shared file, `web/src/desk.ts` (`settle`, `lampDiscs`), used by the page and the server
(`server/world.ts freeSpot`).

Checked on a test room with the task lamp: a quick drag from a block turned the view and left the block; hold and move
lifted it, and dropped on another block it landed beside it; dropped on the tray it went to the tray; Esc put it back;
a tap still opened it; on a phone (touch), hold and move moved it, and a quick swipe didn't.

The shelf's plates (asked for "if it fits") don't move yet.

Code: `web/src/desk.ts`; `web/src/scene/blocks.ts` (liftBlock, dragTo, setDown, putBack); the hold in
`web/src/main.ts`.
