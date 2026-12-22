# 52 · Nothing the person writes or places gets lost

FUN-278, round 1 of "Wohn evolves": the high findings of the review on 2026-12-22, one fix and one test each.

## 1. A room file that can't be read

Before, if `room.json` or `state.json` couldn't be read, the room started from its defaults and the next save wrote
over both, the good one too. Now (`server/store.ts`, used by the room, the whiteboard's ink, the shelf, the books and
the topics):

- `room.json` and `state.json` are read on their own: one that can't be read costs only itself.
- A file that can't be read is moved to `<name>.bad-<time>` at once, before anything saves, and the room goes on
  without it. The person is told with a slip from Wohn that carries the kept file.
- Every file is written whole: to a temp file beside it, then renamed over it, so a crash mid-write leaves the old one.
- A hand edit of `room.json` that doesn't read is set aside the same way, and the room's own written back.

Test: `test/store.test.ts` (scratch room folders only).

## 2. No accidental answers

- A slip's digits (and its Esc) count only while it can be seen and nothing is over it: the whiteboard, snap, zen, a
  picture shown large. The check is what's at the middle of the slip's panel (`web/src/ui/meant.ts`).
- A question asked in place ("Back to the tray?", "Stop it?", "Close this topic?") goes ahead only from Yes: a tap on
  it, or Enter or Space while it has the focus (it has it when asked). Enter on Cancel cancels; a tap on the question's
  words does nothing.

Test: `test/accidental-answers.test.ts`.

## 3. Long messages to Claude Code

Before, both ways cut a message at 8,000 characters without a word, and a line over 8 KB through the messaging socket
was only partly written yet reported as sent. Now (`server/agents/claude/talk.ts`):

- Through the messaging socket, the whole line goes: what the socket can't take now goes on its drain, as Pi's
  `lines.ts` does, and it's reported sent only once all of it is.
- Up to 8,000 characters as written (`web/src/say.ts`; the server allows some more for the words the room puts before
  it). The page refuses more and keeps it in the box; the server refuses it too, never cuts it.
- Typed into a background session: reported only once typed, and a failure comes back as "Not sent" with its reason.
  If a dialog is on its screen, nothing is typed (it would land as the answer) and the person is told.

Test: `test/long-messages.test.ts`.

## 4. Drafts

Before, a draft was kept per session key, and its pictures and videos not at all: when a session's key changed (woken,
carried on on another model, renamed), the box came up empty, and an automatic reload for a new build took every draft
with it. Now (`web/src/ui/chat/drafts.ts`):

- A session's draft is its words, pictures and videos, and it follows the session to its new key (the room lists a
  session's earlier keys as `was`). Its own draft wins; another session's is never taken.
- Pictures still being read go to the draft they were added to, even if the window has moved on.
- An automatic reload (a hidden or idle page, on a new build) waits while anything is written and not sent; the slip
  stays for the person.
- Reload keeps the drafts for the page it brings back: the words, the pictures if they fit in the tab's storage, and
  videos already uploaded (by their file). A video still going up can't be kept.

Test: `test/drafts.test.ts`.

## 5. Leftover Pi relays

At start, Wohn looks at the notes its Pi relays leave (`run/pi/<id>.json` in the room's folder) and stops a relay left
without its Pi, or a Pi left without its relay. Before, a pid in a note counted if any process had that number, so after
a restart a process that happened to get the same number could be stopped. Now a pid counts only if that process
started no later than the note was written (`server/agents/pi/index.ts`); any other is left alone and the note cleared.
A note with no start time stops nothing.

Test: `test/pi-leftovers.test.ts` (scratch room, only processes the test starts).

## 6. The room's agent's memory

The brief tells the room's agent its memory (`memory/` in the room's folder) is kept in the room's git, but it wasn't:
`server/home.ts` didn't list it. Now it's kept like the parts:

- Committed at the start ("Changed while Wohn was off" takes in what's there), and a note written later after a
  moment's quiet ("Memory: handover edited"); one note saved again and again within two minutes is one change.
- `wohn undo` passes over these: they're the agent's notes, written while it works, not a change of the person's to
  take back.

Test: `test/room-memory.test.ts` (a scratch room).

Follow-up: `wohn undo` used to wait for the commits in hand and then make its own outside that line, so a note the
watcher committed at the same moment could be staged by it and travel inside the Undo. Now undo first commits what
the watcher has seen and not committed yet, then runs in the same line as every other commit, and its commit holds
only the files of the change it takes back.
