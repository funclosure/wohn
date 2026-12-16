# Snap and mark (2026-12-13, FUN-188)

The person: "I want to find a way to improve my current flow of taking a
screenshot and annotate and copy and send to you". They picked "Snap and
mark" over pointing at things. Until now: a screenshot outside the room, red
boxes drawn in another app, copy, then paste into the talk bar.

## What it does

- **P**, or "Snap and mark" in your menu (E), takes a picture of what you
  see: the room and everything over it (name tags, slips, the chat window,
  bubbles, cards), at the screen's own resolution.
- It opens over the room with the whiteboard's marker. The tools are free
  hand, box, circle, arrow and words (keys 1–5). The colours are red (the
  default), blue and black. Undo is ⌘Z.
- **Attach** (or Enter) puts the marked picture where you write, as a
  pasted picture: in the open chat's line, or in your talk bar, pointed at
  the session it was taken for. You write and send there, and it's kept in
  `~/.wohn/pictures` as pasted pictures are. Snap again to add another.
  Esc or × throws it away.
- At first the card had its own line and Send. The person, 12-13: "we don't
  need to support typing here, it attach as the image for me here". So the
  card now only marks, and the writing happens where it always does.
- P was free. S, D, E, Z and C were not to be used.

## How the picture is made

No new dependency. The 3D frame is read from the canvas just after the
next render (`sight.ts` grabFrame), as `wohn see` does. The HTML over it
is drawn by `ui/snap-dom.ts`:

- The page is cloned, and each element gets its computed style written on
  it. Only the properties that differ from that tag's defaults are written;
  the defaults are measured in a hidden iframe.
- `::before` and `::after` get rules of their own.
- Canvases and pictures become data URLs.
- A scrolled box (a chat's transcript) has its children moved up by as much
  as it's scrolled.
- The result is drawn as an SVG `<foreignObject>`, then laid over the frame.

Checked in Chromium and WebKit (Safari's engine), with the room, slips,
bubbles, the history and an open chat window. A snap opens in about half a
second. Safari draws a foreignObject's HTML one pixel to the pixel whatever
the SVG's viewBox says, so the HTML is scaled by CSS instead. Neither
browser blocks reading the picture back. If one ever did, the snap would
still open with the room only, and a toast would say so.

What doesn't come through: frosted-glass blur (backdrop-filter isn't drawn
into an image).

Code: `web/src/ui/snap.ts`, `snap.css`, `snap-dom.ts`. The key is in
`main.ts`, the menu row in `menu.ts`, and attaching goes through `talk.ts`
dropPictures, as a dropped file does.
