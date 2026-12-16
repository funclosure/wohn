# Dark cards at night (2026-12-13, FUN-196)

The person, at a conversation window at night: "can we have dark mode for the conversation UI", and asked when, "with the
room's night".

- **When the room is at night** (the moon button, or the city's evening), every card over the room turns a warm dark:
  the conversation window and its composer, the chat and its history, the talk bar, the slips, your menu, the keys,
  ⌘K, the shelf's cards, the dressing card, Snap and mark's frame, the tags over the blocks. The Terminal tab was dark
  already. By day they're as before.
- **The palette** is the room's own: a deep brown-grey paper (`#2a241e`, the chat's `#241f1a`), cream ink (`#eee4d2`),
  the lamp's amber a little brighter so it still carries. Code blocks go darker than the paper, and your own bubbles a
  warm oat-brown.
- **It fades** with the room's light, over about a second, not at once (the colours are registered with `@property`,
  so they move like any other value; reduced motion switches at once).
- Things that are objects keep their colours: the paper notes on the cork board, the whiteboard and the pens in Snap and
  mark, book covers and project icons, red "danger" buttons, and the dark scrims behind a card.

How: two colours carry every card, `--ink-c` and `--paper-c` (`web/src/style.css`), with the chat's `--w-*` (in
`web/src/ui/chat/chat.css`); at night `html.night` gives them their dark values, and `main.ts` puts the class on as the
room's night passes halfway. The cards' fixed colours were moved onto them (as `color-mix` of the two, so each keeps its
strength). Checked at 22:00 and 12:00 on a test room: the conversation, ⌘K, the keys, the shelf, the menu, the talk bar.
