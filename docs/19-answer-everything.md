# Answering every question in the room (2026-12-13, FUN-190)

The person, at a question card's "Type something else · in its terminal ›"
(the shelf's first question, FUN-189): "whats the limitation for having
this on our UI". Then: yes, after the shelf.

Until now the room answered a question with one number key on the
session's screen (FUN-186). Anything that needed words, or several picks,
sent you to the terminal. Now the slip and the chat's card answer all of
them:

- **Words.** A row you type in ("Type something else") opens a line
  under it. Enter or Send types the words into that row on the session's
  screen and sends them.
- **No, and tell Claude what to do differently.** A permission prompt that
  takes words says "tab to amend" in its hint. Its No gets an extra row
  (marked ⇥) with the same line.
- **Several.** A multi-select's rows tick and untick (their numbers too),
  words in its own row tick that row, and Submit sends them.
- **Checked.** Every step is read back from the screen: each tick, the
  typed words showing in their row, and the question going away (or moving
  on to its next part) after the last key. If any of it doesn't take, the
  card says why ("Not answered: … answer it in its terminal") and nothing
  else is pressed. The terminal link stays.
- The chat's card also answers a session in a Rex pane now, as the slip
  already did (FUN-162).

## What the screen does (Claude Code 2.1.346, tried on a private session)

- A question: the cursor on "Type something else" makes that row take
  what's typed; it shows it in place of the label, and Enter sends it.
- A permission prompt: Tab on a choice opens it to words. On No it reads
  "No, and tell Claude what to do differently", and the words replace that
  text ("No, use z.txt instead"). Enter sends; Claude gets the rejection
  with the words.
- A multi-select: a digit ticks or unticks its row wherever the cursor is
  (it doesn't move). Typing in its "Type something else" row ticks that
  row. Under the last choice is an unnumbered Submit row; Enter there sends.
- The cursor is moved with the arrows, one row at a time, the screen read
  after each. Never with a digit: in a permission prompt a digit answers at
  once.
- A background session is reached by attaching (`claude attach`); a Rex
  pane through `rex send-key` (named keys: up, down, tab, enter) and
  `rex send` for the words.

An earlier hub app does the same on its phone screen (dialogs as cards).

## How it was tried

Without touching the live room: Claude Code under a private config
(`CLAUDE_CONFIG_DIR` in the job's own folder) runs its own background
service, so its sessions are listed only there, never in the room on
5180 (no bell). A test server on 5190 with the same config listed them.
Answered from the slip: a multi-select (Apple, Cherry and "Mango" typed:
"→ Apple, Cherry, Mango") and a permission prompt (No with "use y.txt
instead": Claude dropped `touch x.txt` and asked for `touch y.txt`). From
the chat card: "Mango, ripe" typed into a single-select. A stale label,
words for a choice that takes none and Submit on a one-answer question are
refused with a reason, and nothing is pressed.

Code: `server/screen.ts` (the Submit row, ticks, `amend`),
`server/sessions.ts` (`answerTyped`, `answerMany`; `wordsInto`, `tickAll`
take any screen), `server/main.ts` (`/api/answer`),
`web/src/ui/answering.ts` and `answering.css` (the rows, shared by
`asks.ts` and `chat/chat.ts`).

## FUN-198: a long question past the slip's edge (2026-12-13)

The person answered the main session's "Quick way into a session…" (four long options, one labelled "Hold ⌥ + number
(Recommended)") and "the answer overflows on rendering". Read again with that exact question:

- **The question came with all its options glued on.** For a background session the question comes from Claude Code's
  "answer: <question> (<option> · <option>…)" line, and the regex that split off the options stopped at the *last* "(",
  the one in "(Recommended)". So nothing split: the slip's heading was the question plus every option, cut at 200
  characters. `splitOptions` (server/sessions.ts) now starts the list at the "(" that matches the closing ")".
- **The open slip had no height limit.** On a phone or a short window, a long question grew the slip past the top of
  the screen. It now stops 64 px under the top; the question and its choices scroll inside it, and the name row stays.
- **Tags outside the view widened the page.** A 3D tag that falls off the screen (the tray, turned away) stretched a
  phone's page to 1000 px wide, so every card sat past the right edge. `#tags` (and the bubble layer) now clip to the
  screen.
- Labels, descriptions and the answered line wrap even inside a word, if they have to.

Checked with their exact question on private sessions: the slip and the chat card at 393 (phone), 760, 900 and 1400 px,
before and after the answer.
