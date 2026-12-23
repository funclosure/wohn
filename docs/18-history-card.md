# The chat history card: names above, and it follows (2026-12-13, FUN-191)

The person, at the card of what was said, at the bottom right: "here didn't use
the space will, should the name be on top of the message, then the message
no need the large padding on the leading". Then: "and it's not auto
scrolling to the bottom, might need to button to click for back to new
messages?"

- Each run of one speaker's messages starts with the name, small and bold
  on its own line (yours in amber). The messages under it use the card's
  full width. Before, the names were a column on the left as wide as the
  longest name ("wohn-builder"), which took about a third of the card.
- It follows: at the foot, new messages scroll into view, and so does a
  picture that loads. Scrolled up, it stays where you are, and when
  something new comes a "↓ New messages" button shows at the foot. A click
  takes you back down.
- Why it didn't follow: the card filled itself while it was still hidden,
  and a hidden box can't be scrolled, so it opened at the top. It also lost
  its place whenever it was hidden (the full chat open, the longer card).
  Now it remembers whether you were at the foot, and goes back there when
  it shows again.

Code: `web/src/ui/history.ts`, `history.css`.

## What you send shows at once (FUN-194)

The person: "the message I sent here is not showong on the side direction,
seems with a delay". The card only learned of a message when it read the
session's transcript again (every 2.5 s, and only once the session had
written it).

- Now the talk bar hands it to the card the moment you press Enter. It
  shows at the foot, faded, while it goes; solid once the session has it;
  "Not sent · Try again" if it didn't get there (Try again sends the same
  words and pictures again).
- When the transcript's copy comes, it takes the place of the one shown
  (matched by its words, or by being a picture), so it never shows twice.
  One the transcript never shows stays solid for five minutes, then goes.
- A line cut short showed raw Markdown when the cut fell inside a bold
  span (`… and **"No, and tell…`). The cut now closes what it left open
  (bold, italics, code, struck through) and unwraps a link it went into.

Code: `web/src/ui/history.ts` (`sending`, `sendingDone`), `talk.ts`
(`deliver`), `chat/md.ts` (`closeCut`).

## A link whose label is code (FUN-291, 2026-12-23)

Found in a code review: a link such as [`server/main.ts`](https://example.com) showed "undefined" in the chat in place
of its label. `inline` in `ui/chat/md.ts` puts code spans aside first, then read a link's label with a fresh, empty
list of its own, so the label's code couldn't be found again. Now the label is read with the line's own list, and
what's put aside is put back however deep it sits. `test/md-inline.test.ts`: a code label, two in one line, one next
to a plain link, code in bold or italic inside a label.
