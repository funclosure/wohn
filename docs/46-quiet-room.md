# 46 · A quieter room (FUN-229, first round, 2026-12-15)

The person asked for a long UI refinement session. Wohn audited their screenshot (`~/.wohn/pictures/1797309326117-0.png`,
the audit is a comment on FUN-229), and they answered the first three points.

1. **Replies shown twice** (the bubble over the block, and the side chat card): "hmm, need to think about it, maybe
   removing the side chat, or default collapse?" The side chat now starts folded to a pill: the block of whom you
   talk to, its name, and "n new" when replies came while it was folded. A tap opens the card; − folds it again; it
   stays as they left it (localStorage `wohn.sideChat.open`). The bubble is where a reply shows. To compare with the
   card as it was, set `FOLDS = false` in `ui/history.ts`; removing it entirely stays an option.
2. **Clutter around their head**: "maybe we should just show some minimal info, and show more rich info when user
   pressing `option` key". By default the talk bar is whom you talk to, in strong text (no "<your name> →", no Tab hint,
   no picture and ⤢ buttons), and a block's tag is its name on one line (its project icon kept, from FUN-227; the
   waiting dot kept). Holding ⌥ shows the rest (`body.rich`, `ui/rich.ts`): your name and the arrow, the Tab hint,
   the two buttons, a tag's project line, what it says it's doing and its z, the tray's count, the side chat's status
   line, and the numbers ⌥1–9 already showed. Kept without ⌥ because they matter: the hint when the session is
   asking something or the talk is aimed at a topic, a picture button with a picture in it, ⤢ with a draft in it.
   ⌥ also types characters (⌥e é): in a text field only a bare ⌥ held 180 ms shows the layer, and any key with it, or
   a composition, puts it away.
3. **Tags**: "yes, can try". Each tag sits just over its block (lower than before). Nearest first, a tag that would
   meet a nearer one, or the talk bar and what's around it, tries a step up, then to either side, then two steps
   up; with no room it isn't shown. A block behind the avatar's head or body (a ray from the camera, a few times a
   second) shows no tag. (`scene/blocks.ts` placeTags, `scene/me.ts` behindMe.)

Not done in this round: the bubble covering the whiteboard, the styles (four kinds of pill and card), the camera.

## Follow-ups the same day

- **Tab, with its hint gone** ("how to user how that tab opens"): a faint ⇥ keycap in the talk bar's right end. A tap
  does what Tab does; on a hover or with ⌥ it reads "⇥ open"; for 2 s after you turn to another (a block tapped, @,
  a topic) it reads "Tab ⇥ to open". Kept for Wohn too: Tab opens its window as well.
- **The side chat's header** ("here is weir"): the − and × have their own corner; the name has its line; the project
  shows as its icon (its name with ⌥); how the session is goes under the name, with the status line under ⌥.
- **What you pasted**: Claude Code wraps it in `<pasted_content id=…>` (with a backslash when typed). The chat and the
  side chat show a quiet PASTED chip and the start of it in italics, never the tags (`ui/chat/paste.ts`).
- **The keys card** ("hey... I cannot read"): solid paper, fitted to the window and scrolling inside; while it, ⌘K or
  your menu is open, the tags, bubbles, side chat, slips and the talk bar's hints are hidden under it. Its lines name
  the main session ("talk: to Wohn"), and a first line says what holding ⌥ does.
- **Tags, again** ("the tag are quite misalignment whe I'm pressing option key", then "alignment just very weird"): a
  tag is placed on the screen, not from a point in the room: each frame its block and knob are projected to a box, and
  the tag's foot goes 6 px over the box, centred on it, at any distance. Other blocks' boxes are kept clear as well as
  other tags. A tag that meets something first lets its project line go (with ⌥), then moves the least that clears it
  (up before aside), with a thin line back to its block; near the screen's top it slides down only as far as it must;
  off a side, just inside it. A block counts as behind your head by its middle, ⌥ or not. Checked close, middle and far.
- **The small block** ("here also"): the ring centred and filling its screen, the dot on top of it, on whole pixels
  of a 20×16 screen; a pale felt (Wohn's cream) draws its ring a deeper shade; beside a name, the body is centred on
  the text (the knob left out), with a lighter screen edge when small.
- **Tags, simpler** (the person, after the solver moved tags about: "have you fixed?"): no solver. A tag sits straight
  over its block as it shows (6 px over the block and its knob, centred), always. Where two would meet, the nearer
  block keeps its tag and the farther one's shrinks to a chip (its project's icon, or its first letter); if even that
  meets, it isn't shown. Holding ⌥, or the pointer on a block, shows them whole. A block behind your head: no tag.
- **Testing at someone's camera**: `?cam=x,y,z,dx,dy,dz,fov` pins the camera to the values `wohn view --json` gives
  (camera.at, camera.toward, camera.fov).
- **The 6 px, measured** (the person: "why it's not aligned......"): a box round the block (`Box3.setFromObject`) rides well
  above the block when the camera is near, so the tag's foot now goes 6 px over the highest point on the screen of
  the block's body and knob as drawn (their vertices). Measured with a script at their camera (`?cam=` from `wohn view
  --json`, 1374×691 at 2×) and a closer one: every tag 6 px over its block, 0 px off its centre, with ⌥ or not.
- **`wohn see --ui`**: a picture of the person's view with what's over the room (name tags, bars, cards), drawn from the
  page's HTML the way a snap is (`ui/snap-dom.ts`), so a check is of what they see, not a test page. Its view says
  `ui: "drawn"`, or why only the room came out. It needed one fix to snap-dom: a NUL in a `data-` attribute made the
  whole SVG invalid XML, so the browser drew nothing over the room (snaps had the same fault). `wohn view --json`'s
  `page` now has `build` and `current`, so a page that hasn't reloaded shows.
- **A project's icon centred on its text** (the person's point, from a zoomed picture: a project's "S" hung low).
  An icon with no picture is its first letter in an `inline-grid` box, which lines up by that letter's baseline, so
  the old −2 px offset left it 3.5 px lower than a picture icon. Now `vertical-align: middle` for every `.pj-ic`
  (tags, topic rows, the talk bar), no offset: letter and picture both sit with their middle on the text's, measured
  0 px apart. Where the icon is in a flex row (the side chat's crumb, cards), `align-items: center` already did it.
- **The talk bar docks at the foot of the screen** (the person: "make this on the bottom in this condition", the camera
  close behind them, the bar pushed to the top edge and their line said over it cut off). Over your head only while the
  top of it all (the bar and the lines said over it) is more than 10% of the screen's height from the top; else it
  docks at the foot of the screen, in the middle, where "/ talk ? keys" is (hidden while you type), and comes back
  over your head once that top is past 16%. It glides between the two (0.34 s). 10%, not 15%: at their usual camera
  the bar alone sits at 14%, well on screen, and docking there would have moved it for nothing.
- **Back to the tray from a window** (the person: "we need to have a way to put session back to tray from here"): an icon
  button by ⤡ in a session's window (its words with ⌥ held); the window closes and the block lifts and glides onto the
  tray, then leaves the desk. A tray session's window offers "Put on the desk" there instead. The same button on a
  row of the full-screen list, on hover. Not on the main session.
- **Esc a layer at a time** (the person: "in some case, ESC cannot cancel selection"): out of typing first (what you typed
  and whom to kept), then whom to back to the main session (what you typed still kept), also when the bar is open but
  the focus has left it.
- **One "a panel is open"** (the person: "we got some overlapping issues here"): ui/panels.ts looks each frame whether a
  panel shows (the keys, ⌘K, your menu, the tray's list, a shelf card, a project's card, or anything with the class
  w-panel) and sets body.panel-open; the name tags, bubbles, side chat, slips, talk bar and hints step aside, and every
  panel is solid paper. A new panel needs only the class.
- **The keys card in groups** (the person: "can we have better grouping"): Talk, Sessions, Look, The room; a short line
  each, a quieter second only where it needs one; the caps in a fixed column so every line's words start at one edge;
  two columns of groups on a wide window, so it fits without scrolling.
- **A shelf card's session rows** inside the card's padding, a long name ending in … before its button, which says
  "To the desk".
- **The tray is a scope of ⌘K** (the person: "can we search as well … should we actually just use ⌘K into the tray state,
  and no need to dedicated tray window?"). The tray's own panel is gone. A tap on the tray, its tag, or the menu's
  "The tray" opens ⌘K with a "Tray" chip in the field ("Search the tray…"): only what's in the tray, the last busy
  first (the server gives a tray session `active`, its transcript's last write), no topics. Typing filters; ⌫ on an
  empty field drops the chip; "tray " or "in:tray" typed in plain ⌘K enters it. ↵ opens, ⇧↵ or "To the desk" brings it
  to the desk; a row dragged onto the desk lands where it's dropped (the list fades while you drag). Each row's dot is
  its block's colour, ringed while it waits on you.
- **Who started whom** (the person: "can we have a better sense of which is sub sessions?"). What can be known, checked on
  the machine (2026-12-15): `wohn new` from inside a session knows its caller (CLAUDE_CODE_SESSION_ID in the caller's
  shell), so the server records the child's parent once the child shows. Nothing else carries it: Claude Code's
  daemon gives a `claude --bg` child a pre-started spare process (env and ppid are the daemon's; the job's state.json
  has `children: null`, at most an `originCwd`), and a Rex pane's claude has the pane's zsh as parent and only REX_*
  in its env; Rex's session.list has an id and a label. `wohn parent <child> <parent|--none>` sets one by hand.
  Kept in state.json `parents`, by line (name and project folder; the room's agent's is its own), so a wake under a
  new key keeps it. Shown quietly: in the session list and ⌘K (nothing typed) a child sits under its parent, a step
  in with a thin line, past four the first three and "N more"; a window's head reads "Wohn › my-app"; with ⌥ held
  a tag's second line says "from Wohn". Nothing joins blocks on the desk.
