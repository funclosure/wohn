# On a phone (FUN-146, 2026-12-24)

The person tried Wohn on his iPhone (402 × 812, from the home screen) and asked for a long round on phones. The room's
agent went through the room at iPhone size and filed what it found, one ticket each, in this order: FUN-319, 321, 322,
320, 326, 327, 323, 324, 325. Each section here is one of them. Throughout: nothing changes for a mouse and keyboard.

## Two fingers zoom the room, not the page (FUN-319)

"When I'm using two fingers, it's zooming the window not the scene": his picture showed the whole page shrunk to three
quarters, bare paper round it. The room's canvas had no `touch-action` and no pinch of its own (only the wheel came
nearer), so iOS zoomed the page; nothing kept the page from going smaller than the screen either.

- **The room:** two fingers apart bring it nearer, together take it farther, as the wheel does, with its ends and the
  give at them (`pinchStart`, `pinchBy`, `pinchEnd` in scene/views.ts); up close to the shelf, nearer to the shelf, as
  the wheel is there. A second finger makes it a pinch: never a tap, never a pick-up; from two fingers to one, the one
  left looks round from where it is, with no jump. A block in hand stays in hand: another finger then does nothing.
  - It comes nearer toward the room's own middle, as the wheel does, not toward the point between the fingers: the
    camera keeps its orbit round you (FUN-220), and toward the fingers would take it off that orbit. If that's wanted,
    it's a change of the camera, for its own ticket.
- **The page never zooms,** wherever the fingers start: the viewport (`maximum-scale=1, user-scalable=no`, so a page
  zoomed already is back to its size on a reload), `touch-action: pan-x pan-y` on the page and `none` on the room, and,
  as iOS Safari zooms past both, its gesture events and any touch of more than one finger stopped (web/src/ui/nozoom.ts).
  One finger still scrolls what scrolls; a quick second tap doesn't zoom (touch-action).
- **A picture opened large** has its own pinch now (chat/viewer.ts): two fingers bring it nearer (up to 5 times), one
  finger moves it round while it's near, a tap puts it back; the end of a pinch isn't a tap.
- The whiteboard, a block's pick-up and the globe have their own `touch-action: none` and pointer handling, as before.

**Checked**, with touch sent through CDP at 402 × 812 (Chrome, mobile, touch), the page as it was and as it is now; the
page's own scale (`visualViewport.scale`):

| two fingers | before | now |
|---|---|---|
| apart on the room | 1.94 | 1.00, the room nearer |
| together on the room | 1.00 | 1.00, the room farther |
| apart, one lifted first, the other moved | 1.21 | 1.00, the view turned, no window opened |
| on a name tag | 1.21 | 1.00, no window opened |
| on the talk pill | 5.00 | 1.00 |
| on an open window | 4.35 | 1.00 |
| on a picture opened large | 1.27 (the page) | 1.00; the picture itself 2.5 |

In Safari on a simulated iPhone 17 (iOS 27.2), driven by a UI test (XCUITest's pinch): apart on the room, the room came
nearer and the page kept its size. Together, Safari's own pinch to its tabs took it, before the page could; that's
Safari's, at a page's normal size the old page couldn't go smaller either, and an app from the home screen has no tabs.
Adding it to the home screen worked (its sheet: "Open as Web App"); the pinch inside the app opened from there wasn't
driven: the test couldn't reach the web app's own process, and that's still to see on the phone.
