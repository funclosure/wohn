# 26 · Your menu in two groups, You and The room (FUN-204)

The person, 2026-12-13, at their menu: "here can be much better, please, learn from wayside cafe". It had grown to fifteen
rows of the same weight, ran off a phone's screen, mixed actions with switches, and put key badges in two places.

As Wayside did (its ideation 118), three ways were mocked in the real menu (screenshots not kept; the mocks
stay on the local branch `mock/fun-204-menu`):

- **A, you then lines:** round tiles for the things you do, then the switches and a few lines.
- **B, two quiet groups, You and The room.**
- **C, a compact panel:** a grid of tiles and a row of round toggles.

The person picked **B**: "B is okay, but the View, we can make it a toggle, no need to be segment control".

## Built

- **At the top:** the wordmark and a ⋯ holding the rare things: the room's motto and Keys (?). Then you, as before
  (your still, your name, where you are).
- **You:** First person (a switch: on is first person, off second, V), Read a book (R), Snap and mark (P), Zen: just
  the room (⌘.), Key clicks, Bell.
- **The room:** Dress the room (D), The shelf (B), Door open, Claude (its state, Start when it's off), The tray (its
  count, ›).
- Each line has a small drawn picture. Every key is the same quiet letter at the far right; switches sit just before
  where a key would be.
- It is 522 px tall, so it fits a 375×667 phone with nothing to scroll. On a short screen (760 px or less), the slips
  at the bottom left (New version, sessions that need you) step aside while the menu is open, so its last lines aren't
  under them.
- By night it takes FUN-196's dark cards.

Code: `web/src/ui/menu.ts` (`line`, `sw`, the ⋯ card), the `.m-*` rules in `web/src/style.css`.
