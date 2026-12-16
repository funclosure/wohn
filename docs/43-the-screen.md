# What a session's screen shows (FUN-227)

2026-12-15. The person: "what should the screen of the session show". Wohn proposed this, and they said "lets try it". Before,
the screen showed only an initial, so wayside-55 and wohn-builder were both a W.

- **Its project's icon:** found as in FUN-225, and inlaid as the shelf's plates have theirs: square, rounded as an app's
  is, a hairline round it.
  - A mark set in the block's card still wins.
  - The main session keeps its spark.
  - With no icon, the initial shows as before.
  - Drawn at twice the old size (512×352), so it's crisp up close.
- **The tag** no longer carries the small icon, since the screen does. It keeps the name and, when the name doesn't say
  the project, the project's line.
- **The screen shows the state round the icon, slowly and faintly.** The icon keeps its own colours.
  - **Busy:** a soft band, a shade darker, drifting down the screen once every 4.5 s.
  - **Waiting on you:** an amber glow at the screen's edges, breathing every 2.6 s; the middle stays clear.
  - **Asleep:** the screen dims to half, with a small "z z" in its corner.
  - **Just finished** (busy, then idle): a calm green tick for 2.2 s, then the icon again.
  - **The context gauge** (FUN-219) stays along the screen's foot.
  - **The button on top** still says the state as before; the screen adds to it.
- **Reduced motion:** the band holds still near the top, and the glow holds steady.
- **Tray minis:** unchanged.

How it's drawn:
- The canvas is drawn again only when what it shows changes: its mark, icon, asleep, the gauge or the tick.
- The band and the glow are two thin planes over the screen. Only their offset and opacity move each frame, so no
  canvas is redrawn per frame.

## Busy's band taken out; the icon back by the name (same day)

The person, on the busy band: "for the working state, it's not a good one, we need to redesign it". The dark band read as
a glitch. Then: "maybe put the project back to the name is good, and the screen, we can design something more like a
character, but not a face".

- The band is gone. Busy shows on the button only, as before FUN-227.
- The project's icon is back on the tag, beside the name.
- The screen keeps the icon, the waiting glow, the z and the tick for now. A character for the screen comes next, tried
  first on a /try/ page.

## Four characters to try (same day)

The page is at https://<machine>.<tailnet>.ts.net:8444/try/, served from `~/.wohn/try/index.html`. A copy is kept in
`prototype/02-screen-characters.html`. Each concept is shown idle and in the four states, close up and at desk size,
with Day and Night, a block colour and reduced motion to switch:

- **Pebble:** one soft shape at the screen's foot.
  - busy: it rolls and bounces;
  - waiting: it stands tall and sways;
  - asleep: it flattens and breathes, with a z;
  - just finished: one hop.
- **Line:** one hand-drawn line.
  - busy: it scribbles;
  - waiting: it curls into a hook;
  - asleep: a slow, flat wave;
  - just finished: it draws a tick.
- **Dots:** three dots acting as one creature.
  - busy: they juggle;
  - waiting: they gather and pulse;
  - asleep: they settle;
  - just finished: they pop, then come back.
- **Sprout** (mine): a stem with a bud.
  - busy: it sways, its leaves opening and closing;
  - waiting: its bud lifts and leans toward you;
  - asleep: it droops;
  - just finished: the bud opens into a flower, then closes.

Every character is in the block's colour. Waiting keeps the amber at the screen's edges. Nothing has a face.

The person: "I like the line, but instead of a line, can that be a loop (or circle)". So **Loop** was added after Line, in
two kinds: pen-drawn (uneven, its stroke running on past where it began) and smooth (a clean circle).
- idle: a still ring;
- busy: the pen kind draws itself round and round, its trail fading; the smooth kind has a bright arc running round a
  faint ring;
- waiting: it stands up into a leaning teardrop, with the amber edges;
- asleep: it slumps into a flat ellipse breathing, with a z;
- just finished: it closes into a clean circle, fills with a cream tick, then relaxes back to its ring.

The person: "how about the think ring with dot on top", with Wohn's own mark in the picture: a thick ring and a small amber
dot above it. So **Ring + dot** was added after Loop. The ring is the body, in the block's colour. The dot does the
acting, and it stays amber in every block colour, as the room's mark.
- idle: the dot rests on top, breathing faintly;
- busy: the dot orbits the ring, a turn every 2.4 s, with a faint amber trail;
- waiting: the dot glows and hops gently, with the amber edges;
- asleep: the dot sinks into the ring's middle and everything dims, with a z;
- just finished: the dot pops up once, a small ring of light spreads from it, and it settles on top.

## Ring + dot, on the blocks (same day)

The person picked it: "thats it!! small nitpicking, the additional highlight line, looks a bit weird". The highlight is
off, leaving a flat, solid ring with its soft shadow. It now replaces the icon on the desk blocks' screens, in
`stepRingDot` in `scene/blocks.ts`.
- **How it's drawn:** the ring, its shadow, the dot, the dot's glow, the busy trail and the ring of light are flat
  meshes just over the screen. They're laid out in the /try/ page's own screen units, so its numbers carry over, and
  they're crisp at any distance with nothing redrawn per frame.
- **Colour:** the ring is the block's colour, as the screen's own white shows it. Asleep, it pales and dims with the
  screen. The dot is #e49a2c in every block colour.
- **States:** as on /try/. "Just finished" plays once, from busy to idle, over 1.6 s, and reduced motion holds each
  pose.
- **What stays:** a card's mark still takes the screen, and the main session keeps its spark. The waiting edges, the
  asleep z and the FUN-219 gauge stay. The tray minis are unchanged.
