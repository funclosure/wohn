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
