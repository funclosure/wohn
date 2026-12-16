# Direction: what the person means by Wohn (2026-12-12)

The person's corrections and their picture of the project, collected
while they explain it in the pane. Newest last.

## What matters

- **Spatial thinking, felt at a glance.** What to take from Wayside is
  the space itself: you can think spatially about the sessions and feel
  the vibe of what's going on without reading. It is not about particular
  Wayside features such as the view-switch button, the record card or
  the felt figures.

- **Claude has full control too.** The space must be fully usable by
  Claude, not only by the person. Claude can already use Rex to open a new
  session or split a pane; Wohn should give Claude the same: full control
  of the space, and an easy way to inspect it. The person called this
  "one more important idea".

- **A world we build together.** The cursor is the person's hand, maybe
  with a simple visual of a hand. The person and Claude build the world
  together.
  Rex's Claude sessions live in this world, but it isn't only for them.
  As in Wayside, the app gets more tools over time that help the person
  think. So Wohn is a shared space with sessions in it, not a session
  viewer.

- **Start with a real desk top, in 3D.** An actual desk top is a good
  size to start thinking in. Tools are objects on it whose look makes
  their use clear (their affordance), as things do in Wayside. You
  should know what an object does and how to use it from what it is.

- **The world in depth: near, middle, far.** It is the person's
  workspace, with a desk, and most things sit on our desk top.
  - **Near, the desk top:** what they are working on.
  - **Middle, the surroundings:** things they put up to speak to
    themselves, such as a painting hung somewhere or a motto.
  - **Far, the horizon:** the goal, the destination, where they want to
    go: a mountain, the sea, a place. How to build it is for later.
- **Not limited to an office.** The desk can be anywhere.
- **Time you can feel.** As in Wayside, pick a timezone and feel its time
  of day. Keep a few presets to switch between quickly: if a colleague
  is in another timezone, switching is a fast way to feel whether it is
  day or night for them.

## Decided

- **3D, not 2.5D.** The person, 2026-12-12: "no 2.5D, go with 3D".
- **Start simple: a room with a view.** The desk is in a room, and you
  look outside to the mountain far off in the scene. Whether the place
  and the far goal become separate choices is for later ("in the future
  we can see how it goes").
- **Timezones change the light only.** Learn from how Wayside does it
  first. Switching a preset changes the light (time of day); nothing on
  the desk moves.
- **Sessions: Claude Code at the core, Rex optional.** The person chose
  this on 2026-12-12. The world is generic and holds things of many kinds; a
  session is one kind. Session-things reach real sessions through a few
  verbs (list, state, send, replies, start, inspect), backed by two
  backends: Claude Code's own (`claude agents --json`, the messaging
  socket, transcripts, `claude --bg`; no channel, see `02-plan.md`),
  which any stranger has, and Rex, which adds starting sessions, splitting
  panes and capturing screens where it's installed. No other agents yet.
- **Stack: Vite + TypeScript + current three.js for the page, Bun for the
  local server.** Port Wayside's sun model and drag-to-look as code, not
  as a shared package. The person, 2026-12-12.
- **Look: Wayside's family.** Procedural geometry, oak and felt, calm and
  airy, a big window with daylight. The person, 2026-12-12.
- **Mac / laptop first.** Built for the Mac mainly. The phone is
  secondary and can later get a subset of the features. The person,
  2026-12-12.
- **Placement: tray and drawer.** New sessions wait in a tray at the
  desk's edge until the person or Claude places them; ended sessions go
  into a drawer, resumable later. The person, 2026-12-12.
- **Status light: prototype it first.** The proposal (dim when idle,
  brighter while working, amber when it needs you, no motion) needs a
  prototype: "I need to eyeball it". The person, 2026-12-12.
- **Order of work: verify, then prototype.** Check posting to a
  session's socket and the waiting state first, then a throwaway room in
  `prototype/` with status lights to eyeball. The person, 2026-12-12.
- **Wohn is the framework; the room is the user's.** Wohn designs the
  interaction and the framework. The interior and all of the setup of
  each room belong to the user. Prototype 01 hard-codes one room only to
  have something to look at. The person, 2026-12-12, after seeing
  prototype 01 ("a good starting point").
- **Avatars from Wayside, and a behind-me view.** Bring Wayside's avatar
  system over, and support a viewpoint from behind the person as well as
  their own eyes.
- **Windows on three sides,** not only the front.
- **Session objects get a screen.** The person likes the small rounded felt
  blocks ("cute and nice looking"). One side should be a screen that
  shows what the session runs (Claude only, so far) or the project's
  icon. The screen is "like the cutout that shows the screen": a window
  cut into the felt, with the screen showing through.
- **Only the person has an avatar, for now.** They sit in front of the desk.
  Claude sessions stay as objects on the desk ("for now").
- **Behind the person: a wall with a door, and the door is open.** Windows
  are on the other three sides. Asked where the painting and motto go,
  they answered "A wall with door behind me, and the door is opened, this
  is important".
  What it means: the feeling of openness, not a function. "It can be
  closed time to time, but it's for the openness." Sessions arriving and
  leaving through it is optional, "but might be good, ha".
- **The door leads to a living room, not outside.** The person had
  misunderstood the question at first; the door opens onto another room
  of the home.
- **Two camera modes: first person and second person.** "Behind me is
  just second-person pov." Dragging turns without a limit; no extra
  views such as a door view. The side windows can be smaller.
- **Status lives on a button, not on the screen.** The screen shows only
  the project icon or Claude, never status: "the icon can be different
  color, the meaning of color coding should be mixed". The status is a
  small diffused button on top of the device, and tapping it brings the
  session to the front. The person, 2026-12-12.
- **One action per block; other interactions live in its window.** The
  button and the screen did different things, which the person questioned:
  "why, can we make it one, and can have other window to control if we
  want other interaction". A tap anywhere on a block opens that
  session's window. Other ways in are tabs in that window.
- **`/` to talk, as in Wayside, but to Claude.** Learn from Wayside's
  `/` chatting. In Wohn you don't chat with other people: by default
  you chat with the main Claude session, and you can pick the target
  session, after which you chat with that one. The person, 2026-12-12.
- **A main session, shown as a companion.** The person asked whether there
  will be a main session. If there is, it should be visualized too:
  "either also a cube, but another more prominent and companion way".
  Which session: Wohn's own. Wohn starts and keeps one Claude session in
  its own terminal, with the tools to arrange the room and open other
  sessions. The person: "as I imagine it's how the user start the first
  session and open wohn".
  How it looks: start with a bigger, softer block, and keep it flexible,
  so the user can change it (a small felt creature, for example).
  The person, 2026-12-12: "I think we should make it flexible for the user
  to change, to start with, can be bigger softer block".
- **New sessions always start as background sessions.** They start from
  Wohn, or with `claude --bg` anywhere, so Wohn gets the full terminal,
  typing as you, and pictures. Rex can still show any of them with
  `claude attach <id>`. Existing interactive sessions (23 of 24 on
  12-12) get less: their state, their transcript, and messages through
  their socket, until they end. The person, 2026-12-12: "Background,
  always".
  Tapping one of those interactive sessions opens its window, with its
  transcript and a line whose messages go through its socket ("Message
  + read"). The two kinds must look different at a glance: the person, "can
  user differentiate the two way visually". How is still open.
- **The desk starts bare; things are added gradually.** Only the lamp
  and the session blocks are on it. The person, 2026-12-12: "you also
  don't need to put the random items on desktop, we can add gradually".

## Ruled out or toned down

- **Ink / 水墨 look:** not a direction to tie Wohn to.
- **Status as theatrics:** an earlier idea of a spinning top that spins
  while a session works and wobbles when it needs you is "a bit too
  much" and "definitely not what I'm thinking". Drop it. Status
  should be quieter than that.
- **From the naming round:** no App Store app (an open repo
  instead), no Chinese name for now, no "brain" in the name.

## The real build must match Wayside's quality (2026-12-12)

The first real build carried over the prototype's 3D unchanged. The person:
"this is like prototype, no? where is the avatar like wayside... and...
the scene... it's prototype to me". Then: "figure and the system for
customize, and the room we can build here, but we really need to match
the quality, I'm not quite feel not meeting my expectation".

- **Port Wayside's felt figure and the system for customizing it.** The
  wool, the stitches, the hair, and picking your look.
- **The room is built in Wohn,** at Wayside's level of quality: no plain
  boxes or flat materials.
- **Chatting learns from an earlier hub app, with a full-screen view.**
  The person: "and the chating experience, the on screen one, and for
  chat history, we actually need to learn from [the hub app], and a full
  screen one". This
  covers both the `/` talk in the scene and a session's history, which
  also gets a full-screen view.


## A clean screen, as Wayside's (2026-12-13)

The person marked the hint bar, the view chips, the city and door card, the talk bar and the chat
column on a screenshot, then said, word for word: "we dont need these UI, we can keep the UI
clean, maybe keep the [/ talk · C a coffee · ? keys] talk, keys, and yes, maybe I can make my
own coffee(backlog) / the top left should be my own settings as well [Wayside's name menu]
something like this / and for chatting, should be on the top of each of us like you have now,
we dont need the duplicate chat on the side, and I need a hotkey for open the chat full
screen". On the talk bar: "this is too heavy, should be similar to how wayside have it ... or
the larger version if needed, can have our option".

- **The screen:** only your menu (top left) and "/ talk · ? keys" (bottom). The keys are on `?`.
- **Your menu**, as Wayside's:
  - your still, which opens the look picker;
  - View, Light (the city) and the Door switch;
  - Claude (with Start when it's off);
  - the tray;
  - the keys.
- **Chat over each of you:**
  - replies show over each block;
  - `/` types into your own tag over your head, with Wayside's picture and ⤢ buttons;
  - ⤢ (or ⇧↵) opens the longer card, which sends with ⌘↵;
  - what you said rises over your head;
  - there's no column on the side.
- **F** opens the full-screen chat, with whom you're talking to.
- **Coffee:** C, a coffee, is in the backlog (FUN-152).
