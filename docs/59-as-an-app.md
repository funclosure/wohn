# Wohn as an app (FUN-310, 2026-12-24)

The person: "can we install wohn as PWA on mac?" Safari's Add to Dock and Chrome's Install already worked on any page,
but Wohn didn't say it was an app: no manifest, no large icon, no theme colour. Asked for `/manifest.json` or
`/icon-512.png`, the server answered with the page itself, as it did for any address it didn't know.

## What it has now

- **A manifest,** `web/public/manifest.webmanifest`, sent as `application/manifest+json`: Wohn, id, start and scope
  `/`, standalone, its background and theme the loading cover's day paper (`#efe6d6`), so the app opens on the same
  colour the loading look (docs/58) starts from.
- **Icons:** `icon-192.png` and `icon-512.png`, the mark (`brand/wohn-mark.svg`) on the home-screen icon's cream
  (`#F6EEDD`) to the edges, as the system rounds the corners; and `icon-maskable-512.png`, the mark smaller (0.44 of
  the side) so it stays inside the circle a mask keeps. Drawn once in a headless page from the SVG; the 180 px
  `apple-touch-icon.png` stays as it was.
- **The window's bar in the room's light:** the theme colour is the room's paper, `#efe6d6` by day, `#1f1b17` at night,
  set by the loading script from its guess and then by the room as its light changes, not by the system's dark mode.
  The page's own background is the same paper (it was a pale blue), which is what shows round the room on a phone.
- **Links to other sites** open in the browser, not in the app's window (only when it runs as an app).
- **Nothing under the window's buttons:** the app's window keeps its title bar (no window-controls overlay). On a phone
  the page isn't drawn under the notch or the home bar (no `viewport-fit=cover`), and the edges show the room's paper.
- **No service worker:** the room needs its server; a copy kept offline would only show a room that isn't there.
- **A file that isn't there is missing** (404), not the page: an address with a file's ending (`.png`, `.json`,
  `.webmanifest`, `.js`…) that isn't in the build. Any other address is still the page.

The README says how to install it.

## Checked

The manifest and the three icons, locally and over the tailnet: types, sizes, the manifest as Chrome reads it
(`Page.getAppManifest`, no errors) and its installability (`Page.getInstallabilityErrors`, none). The page as an app
(display-mode standalone) at 1440 and 390, by day and by night: the theme colour follows the room's light, the
loading look shows first, a link to another site opens outside (and in a browser tab, the same link still opens in
the tab). This Chrome doesn't emulate `display-mode`, so the test page was told it was an app by a stand-in
`matchMedia`. `test/as-an-app.test.ts` keeps the manifest, the icons' sizes and the server's answers.
