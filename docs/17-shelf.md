# A shelf of what you're building (2026-12-13, FUN-189)

The person boxed the bare stretch of the left wall, between the side window and
the back corner: "I need to shelf, but having books, but also, I want to put
something that representing the Apps I'm building, and some Projects". Their
answers, one at a time:

- What stands for one: "a plate? like the shape of an mac mini standing
  vertically". So each is a rounded square slab on its edge, 21 cm, in
  aluminium, with its icon and its name on the face.
- Which ones: "You pick". So they're a list in `~/.wohn/shelf.json`,
  started with Wohn, Wayside and a few of the person's own projects. `wohn shelf add <folder> [--name] [--about]` and `wohn shelf rm
  <name>` change it, and it holds up to 12.

## What's there

- A shelf 1.5 m wide and 1.9 m high, five rows, in the room's wood. It uses
  the room's own timber materials, so it follows "The wood" when dressing.
- Books fill each row, as on the living room's shelf. The plates stand among
  them, at eye height first (rows 3 and 4 from the floor), then lower.
- Each plate's icon is found in its own folder:
  - Icon Composer's `.icon`: its fill and SVG layers, composed.
  - Or an `AppIcon.appiconset` PNG.
  - Or a web app's `icon-512.png`, `apple-touch-icon`, `icon.svg` or
    `favicon.svg`. Examples, tests, probes and maskable icons count less.
  - With none, it's the name's initial on the colour that folder's desk
    block would have.
- What it is: the first paragraph of its CLAUDE.md, README.md or
  docs/brief.md, unless the list says otherwise.
- Pointing at a plate shows its name. A tap opens a small card: the icon,
  the name, the folder, what it is, and its sessions (those whose folder is
  in it). Each session opens with a tap; one in the tray has "Bring to the
  desk". "Start a session here" (or "Start another here") starts a
  background session in the folder, on the desk, as `wohn new` does.
- The view stops in front of the shelf, as it does at a wall
  (`views.ts` blockers).

Code: `server/shelf.ts` (the list, icons, about), `/api/shelf`,
`/api/shelf/icon`; `web/src/scene/shelf.ts` (the shelf, books, plates);
`web/src/ui/shelf.ts` (the tip and the card); `bin/wohn shelf`.
