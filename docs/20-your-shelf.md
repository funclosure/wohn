# Your shelf: your books and projects (2026-12-13, FUN-192)

The person, at the new shelf (FUN-189): "the book shelf no need to be filled up,
I will put the books I want to add, also the projects, so we need to have a
way to add it, for adding books, you migjt be able to check how wayside cafe
support it". The six project plates stay.

- **No filler.** The made-up books are gone. The shelf holds the plates and
  the books they put up; empty rows stay empty. Books stand at eye height
  first, then the rows round it, beside the plates.
- **A book, as in Wayside** (its ideation 77, 84, 93, 123): its ISBN first.
  Typed, it's looked up on Open Library through Wohn's server, and the
  title, who wrote it and that edition's cover fill in. What happened is said
  under the field: where to find an ISBN, "a digit may be off", looking,
  found, not known (the title and author open under it, the ISBN kept), no
  answer (Try again). No ISBN: typed in, the cover found by its title. A
  line on why and a link, if they like. The ISBN check (ten or thirteen
  digits, the check digit) is Wayside's, in `web/src/isbn.ts`.
- **Their books in the room:** each spine in its cover's colour (its pixels
  averaged), the title down it. Pointed at, it slides out and turns its
  cover to the room, and says its title. A tap opens its card: the cover,
  title, author, their line, More on Goodreads (that edition by its ISBN, else
  a search) and their link, and Take it down (asked twice).
- **Up close:** B, or "The shelf" in the E menu. Their books as drawn spines
  (pointed at, a spine turns to its cover), the apps and projects under
  them, and + for "A book" or "An app or project".
- **A project:** + lists the folders in `~/Workspace/Projects` not on the
  shelf yet (a filter on top), with a name made from the folder and the
  first lines of its CLAUDE.md or README; both can be changed before it goes
  up. A project's card now has Take it down (its folder stays as it is).
- **From a terminal:** `wohn shelf book` lists them; `wohn shelf book add
  <ISBN | title> [--author] [--line] [--link]`; `wohn shelf book rm <title>`.
- **Kept in `~/.wohn`:** `books.json`, and the covers in `covers/` after the
  first time. All that goes to Open Library is an ISBN, or a title and
  author.

Checked on a test room: Project Hail Mary by its ISBN (with hyphens), an
ISBN-10 for Introduction to Algorithms from the CLI, 被討厭的勇氣 by hand, a
digit off, an ISBN Open Library doesn't know put up with a typed title, a
project from the folders, Take it down for both.

Code: `server/books.ts`, `server/shelf.ts` (`shelfFolders`),
`web/src/isbn.ts`, `web/src/scene/shelf.ts`, `web/src/ui/books.ts` and
`books.css`, `bin/wohn`.

## FUN-200: the card up close, tidied (2026-12-13)

The person at the card (B): "icon is bad, and the UI looks weird", and at the room: "why tapping on the shelf does
nothing?"

- **Adding** is where you'd look for it: "+ Add a book" by Books, "+ Add a project" by Apps and projects, quiet text
  in the link colour. The black + disc and its little menu are gone. A part with nothing in it shows a short dashed
  place, "+ Add a book", that does the same.
- **The card is opaque**, so the room's words no longer read through it.
- **Names under the plates** sit on one line, cut with … (the full name when pointed at).
- **Two plates with the same picture:** two of the person's projects (an app and its open twin) share an icon, byte for byte. When two
  folders on the shelf give the same picture, the older folder keeps it and the other shows its initial.
- **A tap on the shelf itself** (its boards, sides, an empty row) opens it up close, as B does; the pointer says it
  can. A plate or a book still opens its own card.
- **The dark patches** on the back of the rows were the plates' own shadows, thrown large by the lamp. Plates no
  longer cast one.

## The projects on one row, spine out (FUN-205, 12-13)

The person, with the second row from the top boxed: "lets move the projects to the second top layer, and making it sit
like books, if you got good ideas, please let me know, maybe good style, form factor". Offered four forms, they picked
spine-out plates.

- All the apps and projects stand on the second row from the top, side by side, like books. If there are more than
  fit, they go on to the row under it. A small brass bookend stands after the last.
- Each is a thin plate on its edge (4.5 cm thick, 21 × 20 cm), Mac-mini-like aluminium, with its narrow side to the
  room. That spine is in its own colour (its icon's, averaged, as the book spines are), with a small icon at the top
  and the name down it, centred as the books' titles are (FUN-203).
- Point at one and it slides out and turns to show its face (the full icon and name), as a book shows its cover. A tap
  opens its card, as before.
- The books keep the other rows: eye height first, then below, then the top row.
- Afterwards (12-13), from a close-up:
  - The last plate had shown its face side-on, with the bookend through it. Now a plate's face goes on only as it
    turns; standing, its side is bare aluminium.
  - The bookend stands touching the last spine, in a lighter brass.
  - The spine's icon is drawn as wide as the spine allows: one app's had read like a B at that size.

Code: `web/src/scene/shelf.ts` (`putPlate`, `spineOf`, `putBookend`, `PLATE_ROWS`; `pointAtPlate`, wired in main.ts).
