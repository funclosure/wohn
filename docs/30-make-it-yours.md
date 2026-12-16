# 30 · Make it yours: a built-in copied into the room's folder (FUN-210, stage 3 of FUN-179)

Any piece of the room's furniture or objects can be made the person's own. From then on, their copy in
`~/.wohn/parts/` is what the room shows, and they (or the main session) can change it however they like.

- **`wohn own <part>`** copies a built-in into `parts/<part>.ts` and commits it ("Made yours: the sofa"). The main
  session does this the first time it's asked to change a built-in thing. The pieces:
  - **Written out as kit parts:** the sofa, the chair, the desk and the painting. The room itself builds these from
    `web/src/parts/builtin/<name>.ts`, so the copy is exactly the code the room was running, with the colours the room
    was dressed in written into its `look`. It can be changed line by line: "make it leather and a bit longer" is
    the `look` colours and the `W` of the sofa.
  - **The rest** (the desk lamp, the floor lamp, the plant, the motto, the clock, the name plate) are copied as a part
    that starts from the built-in as it's dressed: `k.builtin("desk-lamp")`, with `k.paint` to recolour, `k.size` to
    resize, or replaced by the person's own build. Their full source can be written out later, one at a time, without
    changing how owning them works.
- **`wohn unown <part>`** removes the copy and goes back to the built-in ("Back to the built-in: the sofa"). One edit
  can be taken back with `wohn undo`, as with any change.
- **When Wohn moves on:** a built-in written out as a kit part is kept as it was copied, in `parts/.builtin/<name>.ts`.
  When Wohn's own changes in an update, `wohn parts` says "Wohn's built-in has changed since you made it yours", and
  `wohn parts --diff <part>` shows what changed. The person's copy stays as it is.
- **Not yet ownable:** the bookshelf, the door, the windows and the living room through the door. They meet the
  working parts of the room (the shelf's rows, the door) at anchors, which is FUN-211. Neither is the keyboard, the
  boards or the blocks: they're the room's affordances, which stay in the repo.

Found and fixed along the way:
- The room now builds the sofa, chair, desk and painting from the kit parts. It looks as before (checked side by
  side).
- The sofa no longer hands the room's shared woods back for disposal when it's dressed anew.
- A built-in the dressing has put away (a painting with no print, a clock style not hung) stays away when a part that
  stood in for it goes.
- A part edited right after being made yours is "edited", not "added": the commit naming goes by what git keeps.
- The part checker no longer refuses `top`, `parent` or `self` as names.

Code: `web/src/parts/builtin/` (sofa, chair, desk, painting; `looks.ts`: the colours each takes as the room is dressed,
and the list of ownable pieces), `web/src/parts/builtins.ts` (where each built-in is in the room; `copyOf` for
`k.builtin`), `web/src/parts/kit.ts` (`builtin`, `paint`, `size`, `art`, `plane`, `mesh`, `fabric` with a sheen),
`server/parts.ts` (`own`, `unown`, `ownedState`, `builtinDiff`), `bin/wohn` (`own`, `unown`, `parts --diff`).
