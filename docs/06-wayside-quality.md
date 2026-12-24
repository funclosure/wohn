# Wayside's quality: the figure, the room, and chat from a hub app (2026-12-13)

The person looked at the first real build and said: "this is like prototype,
no? where is the avatar like wayside... the scene... it's prototype to
me". They then asked: "figure and the system for customize, and the room we
can build here, but we really need to match the quality", and "the
chating experience, the on screen one, and for chat history, we actually
need to learn from [the hub app], and a full screen one".

Three jobs ran in parallel, each owning its own files. Wayside and
the hub app were only read. What follows comes from their reports, and I
checked the result myself afterwards.

## Your figure: Wayside's felt, ported to three r187

**What was ported** (`web/src/figure/`):
- `figure.js` (without the backpack), `felt-wool.js`, `felt-stitch.js`,
  `lid.js`, and the parts of `util.js` the figure needs.
- `protocol.ts`, holding the look constants and the `Fig` and `Lid`
  types. The server uses it too.

**Changes needed for r187:**
- Imports come from `three/addons`, textures are sRGB, and bump maps use
  linear copies.
- Sheen is set as `sheen` with `sheenColor` and `sheenRoughness`, and
  `specularIntensity` is 0.
- r128's bump chunk is put back. r187's bump is about 600 times weaker
  at desk distance.
- The fuzz shells use a hard alpha-test discard again.
- Every shader-chunk edit warns if the chunk it targets is missing.

**`web/src/scene/me.ts`:**
- You sit at Wayside's laptop, with its lid. Your hands type, and you
  have Wayside's quiet idle movements.
- The figure is always drawn at near detail: wool fibres, the fuzzy
  outline, real stitches and felted hair.
- Second person shows all of you. First person shows your hands and the
  laptop.

**`web/src/ui/looks.ts`:** Wayside's look picker. It covers skin, hair,
body, clothes, colour, extras, and the laptop lid with stickers. It
opens from the "You" chip or by tapping yourself. Your look is saved in
`~/.wohn/world.json` as `me.look`; `POST /api/room` accepts `look`.

**Short of Wayside:** in the same light, the wool comes out slightly
warmer and the hair darker.

## The room: Wayside's way of building it

**Files:**
- `room.ts` was rebuilt. Its layout is the same and the person's decisions
  are kept.
- New: `make.ts` (eased timber, Batch, glow textures), `surfaces.ts`
  (canvas plaster, plank floors, wood grain), `far.ts`, and
  `kitparts/lamps.ts`, `kitparts/plants.ts` and `kitparts/art.ts`.

**What changed:**
- **Walls and floors:** drawn plaster and plank floors, with beams,
  posts and skirting.
- **Windows:** deep windows with casings.
- **Door:** a panelled oak door.
- **Desk lamp:** a small paper lantern.
- **The living room:** a sofa with sheen, a floor lantern, Wayside's
  rubber plant and bookshelf.
- **The back wall:** the painting and the motto in Wayside's frames.
- **Furniture:** a grained desk with tapered legs, and a Windsor chair.
- **Outside:** the far view is Wayside's sky dome, a lake, trees and
  layered hills, with the snowy mountain ahead as the goal.

**Light:**
- Tone mapping is Neutral.
- Shadows use PCF with a radius, since r187 has no PCFSoftShadowMap.
- Lights are retuned for physical units.
- At night the room is warm and readable, not black: the lamps come up
  through dusk, with halos and a pool of light on the desk.

**Short of Wayside:**
- At night the front window is nearly black.
- The living-room glass catches the lamp as pale blue.
- A few faint lines show near the side windows.
- There is no ceiling light.

## Chat, learning from the hub app

**Server** (`server/transcript.ts`, ported from the hub app's
`hub/transcript.ts`):
- It reads transcripts backward in pages. A 1.3 GB transcript pages in
  about 20 ms.
- It gives a live tail from a byte offset.
- Tool calls come back as one line each.
- It covers notes, slash commands and messages from other sessions.
  Those messages were dropped before, because Claude Code marks them
  `isMeta`.
- It keeps the queue of lines waiting to be sent.
- When a session waits, `pending` holds what it's waiting on: an
  AskUserQuestion's questions, or the tool asking for permission.

**API:**
- `GET /api/said?key=&before=&limit=` returns a page of history.
- `GET /api/said?key=&from=` returns the live tail.
- `GET /api/picture` serves a picture.

**Page** (`web/src/ui/chat/`):
- A full-screen view with the hub app's sidebar of sessions, in this order:
  main, Needs you, Working, On the desk, In the tray.
- Markdown rendered by its own escape-first renderer. The hub app uses
  vendored libraries; Wohn adds no dependency.
- Long runs of tool calls fold into one line.
- Days and times, pictures with a viewer, and older pages loaded as you
  scroll up.
- "Working · 1m 04s" while a session works, and queued lines shown.
- The hub app's composer: Enter sends and Shift+Enter makes a new line.
  Pictures can be pasted or dropped, and drafts are kept per session.
- The session's window has the same chat. F or ⤢ switches to full
  screen; Esc closes.
- On a phone (560 px wide or less, FUN-301), its header takes two rows. The
  first holds its block, its name and close. The name is cut with … only when
  it must. "+ Project" shows whole; a project's name shortens with … first,
  and is never cut through a letter. The second holds the
  tabs and then stop, the tray and full screen. The open tab shows its word,
  the others only their icons. Close is 40 px, the other buttons 34 to 36.
  Full screen on a phone is the window alone, without the sessions list, so
  neither squeezes the other. There the slips (what's shown, what others ask)
  never cover the message box: they sit on one line just above it, the newest
  only, with "+3" to open the rest and "Fewer" to fold them again. A
  desk-sized window is as it was. Before, the
  tabs lay over the name and pushed close off the window's edge.

**The `/` talk:**
- It works as before: the main session by default; tap a block or type
  `@` to talk to another; Esc steps back.
- Your line rises over the bar, with its pictures.
- A card by the replying block shows three dots, then the reply's gist
  with "Read all". It moves aside so it doesn't cover other tags.
- The column on the right opens the full chat.

**Waiting sessions:** an amber card shows the question and how to
answer it: in the terminal for a background session, or in its Rex
pane for an interactive one.

**Short of the hub app:**
- No search, and no way to jump to a day.
- No way to stop a working session.
- Questions can't be answered from Wohn.

### A long line can't freeze the page (FUN-307, 2026-12-24)

Found in a code review: the pattern for a heading, `/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/`, took time growing with the
cube of a line's length on "# a", a long run of spaces and a word: 1,000 spaces 0.2 s, 2,000 1.4 s, 4,000 9.5 s,
8,000 over a minute. The page was frozen meanwhile, and again on every reload, since the message was still there; the
server's pages of a shown file use the same renderer.

A heading's opening marks are still a pattern; its end (spaces, closing marks, spaces) is trimmed in plain code. The
same headings come out (checked against the old pattern on every line of up to 9 characters of spaces, tabs, `#` and
letters: 2.4 million, none differ).

Timing every shape in `md.ts` at 100,000 characters found more of the kind, slower than the line's length though not
by its cube, each fixed too:

- A fence ("```", spaces, a "`") and a table's separator line ("- ", spaces, a word, in the short version of a
  message): 4 s each. Both are plain code now, with the same answers on 18.8 million short lines.
- Links and pictures ("[" or "[a](" many times): 2 to 4 s. A label or an address no longer runs over another bracket.
  An address in `<…>` ("<http://a" many times, 0.6 s) no longer runs over another "<".
- Bold, `__` and struck-through words never closed ("**a " many times): about 1 s. A run of backticks (100,000 of
  them, 13 s; found by Wohn, timing the module on its own). Both are found in one pass in plain code now, with the very
  same matches as the old patterns (19 million short lines of `*`, `_`, `~`, backticks, brackets and letters, none
  differ). A first try that kept the patterns, with the words inside unable to run over another pair, read "****a**"
  as mis-nested tags; that's gone.
- Quotes and lists nest 16 deep at most; deeper, their lines are words. 100,000 ">" on one line overflowed the stack
  (the message didn't show at all), and 3,000 list items each indented one more took 18 s.

Each of these now takes a few ms. Every doc here, the READMEs and the test fixtures (1,327 texts) render the same as
before, in full, as a gist and inline. In Wohn's check of the first version, 7,624 real messages from the sessions on
one machine did too, all but one, which reads better now. `test/long-lines.test.ts`: each shape at 100,000 characters, and that headings,
fences, tables, bold, links and nesting read as before.

## Not verified by anyone

- **A real GPU:** every check used SwiftShader, so frame rate is
  untested.
- **Real clicks:** tapping yourself, the "You" chip, and dragging
  blocks afterwards.
- **The phone.**
- **Interactive sessions:** sending to one through its socket.

## On the way

- **A test wrote into the person's real room data.** One of the figure
  job's tests saved a test look into `~/.wohn/world.json`. It was
  reset to the default at once; the desk places were untouched.
- **The main session is running.** `wohn-main` runs in `~/.wohn/main`
  now that the folder is trusted.
