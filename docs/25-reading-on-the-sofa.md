# 25 · Lying face up, and reading a book on the sofa (FUN-202)

The person, 2026-12-13, lying on the sofa: "lets not laid on side, but face up, maybe, and should use the pillow,
otherwise looks funny, when sitting, can we pick up a book to read".

## Lying down

- On your back, face up, along the sofa, your head in the pillow at its left end. The pillow stood propped against
  the arm; as you lie down it lies down under your head, and stands up again when you sit up.
- Your hands are folded on your chest, and you breathe a little, as when sitting.
- The lying view is centred further toward the pillow, so your head is in sight.

## Reading

- **How to start:**
  - **R**, or "Read a book" in your menu: a quick pick from the books on your shelf, in the look of ⌘K's list. ↑↓ and
    ↵, or 1–9.
  - From the sofa, a tap on one of your books on the shelf.
  - "Read it" on any book's card. At the desk, a tap on a book still opens its card, as in FUN-192, so the card isn't
    lost.
  - No books up yet: it says so and opens the shelf up close, to put one up.
- **Fetching it:** you get up (from the desk too) and walk to the shelf, as in FUN-201. You stand a step out from its
  front; for books near the sofa's end, as near as the sofa lets you. You turn to it and reach up; halfway, the book
  comes off the shelf into your hand, and its place goes empty. You carry it back shut against your chest, sit down,
  and open it.
- **Holding it:** it's the same book as on the shelf, with its cover, back and spine, made of two halves hinged at the
  spine so that it opens. Its pages have lines of print. Sitting, you hold it open before you, tipped back, the cover to
  the room, your head bent to it. Lying, you hold it up over your face.
- **Putting it back:** Esc puts it back. You get up, walk it to its place, reach, and come back to the sofa. Going to
  the desk (the chair, or S from lying) takes you past the shelf first. Esc on the way to fetch a book turns you round
  there and then. A book taken down for good while you hold it just goes.

Code: `web/src/scene/me.ts` (`setReading`, the errand in `stepWay`: a `reach` phase beside `standup`, `walk` and
`sitdown`, and `holdBook`). `web/src/scene/shelf.ts` (`holdBook`, `heldBook`, `bookHome`). `web/src/scene/sofa.ts`
(`setPillow`). `web/src/ui/read.ts` (the pick). The shelf reaches me.ts through `bookHooks` in main.ts, because
shelf.ts → views.ts → me.ts would be an import cycle.

## The hands on the book (12-13)

The person, reading: "the book got the hand overkap". Their hands came through the open pages: they were set a hand's width
off each half's inner face, which is the page side. The book also floated high and far out in front.

- Now each hand holds its half from behind, off the cover, near the outer edge and low on the book.
- Sitting, the book is held lower and closer, by the lap, tipped up toward the face.
- Lying, it is open over the chest, tipped toward the face, instead of 30 cm above it.
- Checked from above (the sofa's view), from the front and from the side, sitting and lying.
