# Into a session quickly: ⌥ numbers and ⌘K (2026-12-13, FUN-197)

The person: "I want to have a way to quickly enter the session, like pressing ⌘, and seeing ⌘ 1 ⌘ 2 ⌘ 3 on each them,
but let me know if there are better interaction". Browsers keep ⌘1–⌘9 for their tabs, so they chose: hold ⌥ and a
number, plus ⌘K.

- **Hold ⌥:** each block on the desk that you can see gets a small dark number on its tag, 1 to 9, left to right on the
  screen. ⌥ and that number opens its conversation; let go of ⌥ and the numbers go. The digit is read from the key's
  place (`event.code`, Digit1…), since ⌥ and a digit type a symbol on a Mac. It works while you aren't typing.
- **⌘K** (Ctrl+K elsewhere), even while typing: every session, desk and tray, with how it is (needs you, working,
  idle) and where it is. A few letters find one, in its name or its folder, or as letters in order (`wb` finds
  wohn-builder). ↑↓ choose, Enter opens it, Shift+Enter or "To the desk" brings a tray one to the desk as it opens. Esc
  or a click outside closes it. Ones that need you come first.
- Both are under ?.

Checked on a test room with three sessions: ⌥ showed 1 and 2 on the two desk blocks, ⌥2 opened the second; ⌘K listed
all three, "bra" found bravo-site, Shift+Enter opened it and put it on the desk; ⌘K worked over the open terminal;
Esc closed only the list.

Code: `web/src/ui/jump.ts`, `jump.css`; the keys in `web/src/main.ts`.

## Tickets on the board, too (FUN-295, 2026-12-23)

Agreed with the person as the best way into their tickets from the room. As you type, ⌘K also finds the board's tickets,
under the sessions, in a group "On the board": each with its id, its title and its column, in the board's colours.

- **What finds one:** its number ("293", "#293") or its id ("FUN-293", any case); the exact number before numbers it
  begins ("29" shows 29, then 293). Or a few of its words, two letters or more, all in its title; a title that begins
  with them comes first. Not its id's letters: "fun" would find every ticket.
- **Which:** only the cards the board has; those not done before the done ones, the newest first; six at most.
- **↵** opens its card over the room, as a tap on the board does (Esc steps back to the board, then to the room).
  **⌘↵** opens it in its tracker, in a new tab; with no address, its card. The foot says so when a ticket is chosen.
- **Sessions stay first,** and nothing typed shows no tickets, so nothing done before is slower or moved.

Code: `web/src/findcards.ts` (the matching, `test/find-cards.test.ts`), `web/src/ui/jump.ts`, `openCard` in
`web/src/ui/board.ts`.
