# Zen (2026-12-13, FUN-183)

The person: "`command + .` to enter zen mode", then, once the reading below was
put to them, "lets build zen".

- **⌘.** (Ctrl+. off a Mac) hides what's laid over the room by itself: your
  menu button, the name tags, the history at the bottom right, the sky
  button, the slips, the reply cards, the keys hint, the hover card,
  dressing. The 3D room stays. ⌘. again, or **Esc**, brings it all back.
- **Z** does the same, in case a browser keeps ⌘. for itself (Safari's
  menus have ⌘. as Stop). A headless test reaches the page with ⌘.; a real
  browser's menus can't be tested that way. Your menu also has the line
  "Zen: just the room".
- What you open yourself still opens: your menu (E), talking (/), a
  session, the board, the whiteboard.
- **What needs you still gets through:** the bell rings as ever, the
  block's button blinks amber on the desk (FUN-184), and a small mark at the
  bottom left says "N waiting for you" (waiting sessions plus trust
  questions). A click on it brings everything back.
- It's kept across reloads (localStorage `wohn.zen`), per browser.

Code: `web/src/ui/zen.ts`, `zen.css`; keys in `web/src/main.ts`.
