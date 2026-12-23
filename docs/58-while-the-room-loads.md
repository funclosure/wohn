# While the room loads, it looks like the room (FUN-304, 2026-12-23)

The person: "anyway to make the loading state looks better?" What they saw: a pale blue page (the page's fixed
background, whatever the hour) with one empty white pill at the top left (their name's button, before it has a name),
for about two seconds. Nothing at all was painted until the room was built.

Two looks were drawn from their room: **A**, the room as they last saw it, blurred, and the real one comes into focus
over it; **B**, Wohn's mark on warm paper, dark at night. They picked **A**, with B only the first time on a device,
when there's no picture yet.

## What it does

- **The first paint comes before any of the room's code.** A small style and script inline in `index.html` put a
  cover over the page at once. The room's code comes in by `web/src/boot.ts`, which lets a frame of the cover through to
  the screen first: building the room keeps the page busy for a second or two.
- **In the right light.** Whether the room was dark is noted on the device for each ten minutes of the day (as the page
  showed it, the room's own sky setting included). The cover takes this ten minutes' note; else the last one; else the
  clock (dark from 19 to 7).
- **A:** the room's picture, by day or by night, blurred: a room out of focus, not a small picture made big, so the
  blur grows with the window (2.2vw, at least 16 px; twice that for "far"). It lies exactly over the real room, drawn
  at the window's own size, so nothing moves as it sharpens (first drawn larger, the room seemed to shrink as it came
  into focus); the same picture, larger and softer, behind it fills the edges the blur leaves. `web/src/ui/still.ts` keeps it: 64 px
  across (40 across a portrait window), a JPEG at quality 0.85, about 2 KB in localStorage, only on that device; no text can be read in it. It is taken only while the camera is
  where the page landed (so the blurred room is framed as the real one will be), four seconds after the room is drawn,
  then every minute, and as the page is put away. From another view (an address with `?view=` or `?yaw=`) or a window of
  quite another shape, it's blurred more: a soft room is better than a wrong one. A headless page keeps none.
- **B,** the first time on a device: warm paper, or dark at night.
- **The mark** comes in only if the wait goes past a second: small over the picture, larger on paper, its dot slowly
  breathing.
- **No empty pill:** the cover is over everything until the room is drawn, the name, the keys and the slips included.
- **In its own light when it lifts:** the room's first data (its city, its sky) sets the light at once, not eased in,
  and the cards' colours don't ease while the cover is up; later changes ease as before.
- **The room comes in** once its data has come and a frame with it is drawn: the cover fades over 0.4 s, keeping its
  light till it's gone. Only opacity is animated, as the page is still busy then. With reduced motion, it just goes.
- **Slow or failed:** after 8 s it says "The room is taking a while to build." with Reload. If a file doesn't load, or
  the code breaks before the room is drawn: "The room couldn't start: …" with Reload. If the server doesn't answer, its
  note is said there too.

## Sent smaller, and kept

The server sends the page's files gzipped (compressed once per file and build, kept in memory): main.js is 1.66 MB, 0.49
MB sent. Files with a hash in their name (`assets/main-Dthx8JyM.js`) are kept by the browser for good
(`immutable`); `index.html` and the icons are asked again each time, so a new build is seen at once. The build's id is
still the entry script's name (`assets/index-….js`, now the small boot script, whose name changes with main's).

## What the two seconds are

One load profiled (scratch room, 1280×800, the Mac busy; ready after 2.2 s):

| | ms |
| - | -: |
| the figure's wool textures (`figure/felt-wool.js`, `makeTextures`: three 512² canvases of 10,000 fibres, then a normal map worked out pixel by pixel) | ~860 |
| the first frame: the shaders compiled (`onFirstUse`, `getUniforms`) | ~400 |
| the land outside the window (`buildFar`: trees, clumps) | ~200 |
| the room's own textures (`drawTex`, plaster, speckle) | ~200 |

The wool textures are drawn from fixed seeds, so they are the same on every load: they could be kept by the browser
after the first time, or made once when the page is built, saving most of that 0.86 s each time. Not done here: it's
a change to how the figure is made, proposed as its own step.

## Checked

In a scratch room, by day and by night, a first visit and again: filmed from the compositor's frames (Chrome's
screencast), so the first second shows even while the page is busy. The kept picture shows by 80 to 150 ms; the mark
at a second; the room at 1.9 to 2.1 s, faded in. Also: main.js refused (the failure and Reload), held back 10 s (the
8 s note, then the room), and reduced motion (no fade).
