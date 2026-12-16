# Prototypes (throwaway, in `prototype/`)

Run them with `bun prototype/serve.ts`, which serves `http://localhost:5180`.
From another machine, first run `ssh -N -L 5180:localhost:5180 <host>`. three.js
0.187 comes from a CDN, so nothing is installed.

## 01: the room and the status lights (`01-room.html`, 2026-12-12)

One window on the front. An oak desk with three felt session blocks and
a tray. A painting and a motto on the front wall. The light follows a
city's sun (Wayside's `sun.ts`), with presets and a scrub slider. Three
status styles: a small light, only when needed, and light on the desk.

The person: "this is a good starting point!!" They liked the felt blocks
("cute and nice looking"). It led to the changes in 02.

## 02: three windows, an open door, you at the desk (2026-12-12, now replaced by 03)

- Windows on the front, left and right walls. Behind you, a wall with an
  open door (Open / Closed), with the painting and motto beside it.
- You, as a stand-in for Wayside's felt figure: head, body and two
  hands floating apart, no face, in Wayside's owner colours. The real
  one ports `wayside/app/src/scene/figure.js`. Only you have an avatar;
  sessions stay as blocks.
- Views: My eyes, Behind me, The door. V steps through them.
- Each session block has a cutout with a screen showing through. It
  shows the project's icon (a monogram for now) or Claude (a stand-in
  spark, not Anthropic's logo).
- Status shown on: Screen only, Screen + bulb, or Bulb only. The person
  asked to compare them ("maybe only screen is good").

To eyeball: which status option, whether amber reads in daylight, and
the view from behind.

URL switches for screenshots: `?view=eyes|behind|door`, `?h=-4` (shift
the day by hours), `?style=screen|both|bulb`, `?face=project|claude`,
`?door=closed`.

The person on 02: "behind me is just second-person pov". The dragging was
wrong, and the drag angle shouldn't be limited. Only two modes are
needed, first and second person. The side windows can be smaller. The
door should lead to a living room, not outside.

## 03: first and second person, a living room (`index.html`, 2026-12-12)

- **The camera follows Wayside's** (`world.js` placeCamera and
  `main.ts` drag).
  - The camera sits at target + h·d, looking at the target.
  - Dragging sets yaw − dx·0.006 and pitch + dy·0.003. The turn has no
    limit. Tilt is kept sane. (The first version also spun on after a
    release; that was removed, see below.)
  - It never backs through a wall. The scroll wheel zooms in second
    person.
- **First person:** the target is your eyes; you see your hands on the
  desk.
- **Second person:** the camera orbits around you. V switches modes.
- **Smaller side windows,** beside the desk.
- **Through the door, a living room:** a felt sofa, a rug, a low table,
  a floor lamp, a plant, a bookshelf, and a window of its own.

URL switches: `?view=first|second`, `?yaw=3.0` (start turned round),
plus `h`, `style`, `face` and `door` as before.

Then, from the person: "reduce it, and it bounce like wayside camera setup".
- **Less coasting.** It starts at half the release speed, at most
  4 rad/s (was 12), and dies away faster: e^(−3.2t), was e^(−1.7t).
- **Wayside's band at the edges.** Past the tilt limit, or the zoom
  limit in second person, the view gives a little, ever more slowly.
  On release it springs back, with the slight bounce of a spring just
  under critical damping (`band` and `spring`, as in Wayside's
  `world.js`). The turn has no edge, so it has nothing to bounce on.

Then, from the person: "it felt quite different still, compare to wayside".
The cause: Wayside's scene camera doesn't coast at all. The
spin-on-release came from its avatar preview in the menu
(`world.js` ~1637), not from the camera. Now matched to `main.ts`:
- Dragging only starts once the pointer has moved 5 px.
- There's no coasting. The view follows the finger through a spring
  (k 110, damping 0.74) and stops when the finger stops.
- Past the tilt and zoom ends, the band gives and springs back.
- Wheel: dy is clamped to ±60. ×0.0015, or ×0.01 for a trackpad pinch
  (which arrives as the wheel with Ctrl). It springs back 160 ms after
  the wheel stops.

## 03, status: a button on top (2026-12-12)

The person's choice: the screen shows no status, because icons come in
their own colours and colour coding there would mix meanings. The status
is a small diffused button on top: "a defussed button, that I can tap on
to bring the session to the front".

- **The screen** always shows the project icon or Claude, at a steady
  brightness.
- **The button** is a frosted disc set in a dark ring on top, lit from
  inside, brightest in the middle and soft to the rim. It is dim when
  idle, warm when working, and amber when the session needs you. There
  is no motion.
- **Two things to tap:**
  - The block opens the panel, to talk.
  - The button presses down a little and brings the session to the
    front. That is a mock for now, shown as a note at the top.

## 03, a live terminal (2026-12-12)

The person asked whether the terminal can be fully functional, and said
"lets try".

- **The live block.** A fourth block, `wohn-term`, is a real background
  session, started with `claude --bg -n wohn-term`. Its button light
  follows its real state: the page asks the server every 2 s, and the
  server runs `claude agents --json` (busy → working, waiting, idle).
- **Tapping its button** opens a live terminal over the desk.
  - The page side is xterm.js 5.5 from a CDN.
  - The server side is `prototype/serve.ts`, which runs
    `claude attach <id>` inside `Bun.Terminal`. That is Bun 1.4's
    built-in terminal, so there is no node-pty and no extra package.
  - A WebSocket at `/pty?id=` carries the bytes both ways and resizes.
    It accepts only an 8-hex id of a background session that exists.
- **Checked from a script:**
  - The attach shows the session's real screen.
  - Characters typed through it arrive as real typing, not as a peer
    message. "Reply with just: typed ok" went in, the session went
    busy, and it answered "typed ok".
  - Closing the socket detaches. The session stays alive and idle.
- **The limit:** this only works for sessions Wohn can attach to, which
  are background sessions (`claude --bg`) or sessions Wohn starts itself
  in its own terminal. A session already running in a Rex pane can be
  mirrored (capture plus keys, as a hub app does) or brought forward in
  Rex (`rex focus`), but not attached. A session in a plain terminal
  can't be reached this way at all.

Clean up when done: `claude stop <id>` and `claude rm <id>` for
`wohn-term`.

**Tried by the person in their browser (2026-12-12).** They opened the live
terminal and typed a prompt themselves ("hello, use AskUserQuestion to ask
some question to me"). The session's question dialog appeared in the
terminal inside Wohn, with tabs, options and the ↑/↓ and enter hints,
the same as in a real terminal.
The person confirmed that both the image and the AskUserQuestion
interaction work through the live terminal: "nice, image and
AskUserQuestion interaction both works".

**Shift+Enter.** At first it submitted instead of breaking the line,
because xterm.js sends a plain `\r` for Enter and for Shift+Enter alike.
The person found that Option+Enter worked, and that Rex handles Shift+Enter.
The fix: Wohn catches Shift+Enter and sends what Option+Enter sends (ESC
then `\r`). The person tested it in `wohn-term`, which reported back that
Shift+Enter and Option+Enter both add a new line, and that multi-line
messages arrive with their line breaks, empty lines included.

## 03, one action per block (2026-12-12)

The button opened the terminal and the body opened a chat panel. The person:
"you're now making these two act differently, why, can we make it one,
and can have other window to control if we want other interaction".

- **A tap anywhere on a block** (screen, body or button) opens the
  session's window. The button keeps only its light, plus a small press
  when tapped.
- **The window has tabs.**
  - Terminal: the live `claude attach`. It is the default for a live
    session and disabled for mocks.
  - Conversation: the chat view. It is a mock for now; the real one
    reads the transcript and sends to the socket.
  - More tabs can come later for other ways in.
- **Closing the window** detaches the terminal. The old separate chat
  panel is gone.

## 03, the main session and `/` talking (2026-12-12)

The person asked that talking work as Wayside's `/` chatting does, but to
Claude. By default you talk to the main session, and you can pick a
target. The main session is Wohn's own and should be shown, starting as
a bigger, softer block whose look the user can change.

- **The main block.** It is 1.6× the size of the others, rounder,
  oat-coloured felt, at your right hand. Its screen always shows Claude,
  its tag is bold, and its button carries the status. For now the test
  session `wohn-term` stands in for Wohn's own session.
- **`/` to talk** (Wayside's `openSay`, ideation 50).
  - A line opens at the bottom with a "to Claude" chip.
  - Enter says the line and keeps the box open. Enter on an empty line,
    or Esc, ends talking; Esc drops what wasn't said.
  - Tapping the scene ends talking and says what was typed.
  - Tapping a block while talking makes it the target, and its tag gets
    a ring. Typing `@` offers the sessions (Tab picks the first). The
    chip also cycles through them.
- **Your lines** stack over the box, at most three, and fade after 12 s.
  **Replies** stack over the target block's name and fade after 15 s.
  **Everything** also goes down the right, at most five entries; a tap
  on one opens that session's window.
- **How it reaches a live session.** `POST /say` types the line in
  through a short `claude attach`, then lets go. So it arrives as the
  user's own words, not as a peer message. Checked: the transcript's
  user record is the plain text. `GET /tail` reads the assistant text
  added to the transcript after that point, polled every 1.5 s until the
  session goes back to idle. Checked end to end: a line asking for
  "heard" came back as "heard". The mock blocks answer with a mock line.
- **For screenshots:** `?say=text&to=name`.

## 03, picking who you talk to, made plain (2026-12-12)

The person tried it in the `wohn-term` pane and found picking a target
confusing: "tapping on the label is not cancelling the To selection, and
ESC is cancel the input box … please try the natural way to interact".
`wohn-term` passed this on with a proposal. What changed:

- **The chip names who you're talking to.** For the main session it
  reads "to Claude". For anyone else it reads "to wayside-55 ×", and
  tapping it goes back to the main session. It no longer cycles.
- **Picking another** works as before: tap its block while talking, or
  type `@` and pick from the list. Tab or Enter takes the first.
- **Backspace on an empty line** goes back to the main session, as
  deleting a mention would.
- **Esc steps back one thing at a time:** it closes the `@` list, then
  goes back to the main session, then closes the line.
- **Drafts are kept.** Text you typed and didn't send stays for the
  next time you press `/`.
- **The placeholder says where you are**, for example "Say something
  to wayside-55… (Esc: back to Claude)".
- **The tag ring** shows only on a target other than the main session.

Left out of `wohn-term`'s proposal: a list that opens when you tap the
chip. A tap on a block or `@` already picks a session, and the person's
words were that tapping the label should cancel the target.

## 03, pictures in the talk bar (2026-12-12)

The person, from `wohn-term`: "we need to support sharing image from here
as well".

- **Adding a picture.** Paste one into the line, or drop it anywhere on
  the page; a drop opens the line if it was closed. PNG, JPEG, GIF and
  WebP are accepted, up to six at a time.
- **Before sending,** each picture shows as a thumbnail between the
  "to …" chip and the line, with an × to remove it.
- **Sending.** Pictures go with the next line you send. Enter on a line
  that has only pictures sends them alone. On screen your line shows a
  ▣ for each picture.
- **How it reaches a live session.** The server saves each picture to
  `$TMPDIR/wohn-images/`, then pastes its path into the prompt as a
  bracketed paste, as a file dragged into the terminal would be. Claude
  Code takes that pasted path as an attached image.
  - Checked: a 32 px red square sent to `wohn-term` arrived as
    `[Image #3]` with the image attached, and the reply was "Red".
- **Not handled yet:** the saved files are never cleaned up.
- **For screenshots:** `?pic=1` puts a test picture in the line, and
  `?say=-` opens the line without sending anything.

## 03, the talk bar is a sketch; to redo in the real build (2026-12-12)

The person, with a screenshot of a picture sent to Claude and its long reply:
"for image sending for sure it's a bit just simple prototyping, we need
to work on it later". What the screenshot shows, to fix then:

- **A sent picture** shows only as ▣ in your line. You never see the
  picture itself after sending.
- **A long reply** sits over the block as a big strip. It covers the
  other blocks' tags, and it shows raw Markdown (`**`).
- **The column on the right** cuts replies off mid-line, with no way to
  read the rest.
- **The tags** float in a band well above their blocks, so they are hard
  to match to them. `wohn-term` noticed this too.

The prototype showed that the path works end to end: paste a picture,
save it, paste its path into the session, get the reply back. What it
shows on screen is still to be designed.

## 03, sessions running in Rex look different (2026-12-12)

The person decided that new sessions always start in the background. The
interactive sessions already running in Rex panes get "Message + read",
and they asked that the two kinds look different. Of four looks, they picked
two to compare: a cord off the desk, and a paler felt.

- **In the prototype,** `wohn` and `wayside-55` stand in for sessions
  running in Rex. A third mock session and Claude are held fully by Wohn.
- **The cord** is thin and dark felt. It leaves the block's back,
  curls round its side so you can see it past the block, crosses the
  desk loosely, and drops over the back edge to the floor, as if
  plugged in somewhere else.
- **The paler felt** is the block's own colour mixed halfway to cream.
- **The status button** is the same on both kinds, since this is about
  the kind of session, not its state.
- **In the window,** the Terminal tab is greyed out on these sessions,
  with "Running in a Rex pane: Wohn can only message it and read it".
- **Switching looks:** a "Running in Rex" group in the panel offers
  Cord, Paler felt, Both and None. As a URL switch:
  `?elsewhere=cord|pale|both|none`.
