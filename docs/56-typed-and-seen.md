# 56 · Typed in, and seen to be (FUN-299)

## What went wrong

A line to a background Claude Code session is typed into it: Wohn attaches (`claude attach`, in a pty), types the
line, and presses Enter. It did that on fixed waits: 1.5 s for the screen to come up, 400 ms after each pasted picture,
700 ms after Enter. On a busy Mac those waits ran out first:

- a screen that came up late lost what was typed before it, while Wohn said the line was typed;
- a question drawn late, where the prompt was, could take the line (or its Enter) as its answer;
- Enter read before the line was in sent half a line, or none.

And a line said to a session that was asleep was held in memory only: if it didn't wake, or the line didn't go in once
it was up, it was dropped without a word (`.catch(() => {})`), and a restart lost it too.

## Typing, now

Nothing rests on a fixed wait. Its screen is read (every 60 ms) until each step shows (`server/agents/claude/talk.ts`):

1. **Drawn and ready**: its prompt box (a rule, `❯`, a rule: `promptOf` in `dialog.ts`) is on screen, and no question.
   Up to 15 s. If it never comes: "couldn't reach it", nothing typed. A question on its screen: said so, nothing typed.
   A moment's look after the prompt shows, for a question that's drawing just then.
2. **Typed, and seen**: the line's start and end show in the prompt (spaces left out, so wherever it wraps; a long paste folded as `[Pasted text #1 …]` counts). A question that comes up meanwhile: not sent, said so,
   and what was typed is left in its prompt. Pictures are pasted after, each seen to change the prompt.
3. **Enter, and seen taken**: the line gone from the prompt. If it's still there after 10 s: "it may not have gone in.
   Look at its terminal before trying again." Never typed a second time by itself.

### Claude Code as it is (2.1.357), checked on real screens

The first version knew the prompt from the one idle screen recorded on 12-17, and on the live Claude Code it found
none (Wohn read four running sessions, pressing no keys): a named session has its name in the rule above the prompt
(`──── notes-sync ─`). So, before shipping:

- **Its rule** may hold its name, cut, long or wide (`筆記同步`). Fixtures with made-up names: `named`, `unnamed`,
  `named-long`, `named-cjk`, `busy`, `suggestion`, `survey`, `busy-list`, `busy-list-person`, `unknown-prompt`.
- **A suggestion in grey** (Claude Code drawing its guess at your next line in the prompt, faint) isn't something
  typed: the screen reader keeps which cells are drawn faint (SGR 2), and a prompt holding words that aren't faint
  stops the line: "there are words typed in its prompt already: send or clear them in its terminal first".
- **Its start is seen as well as its end**: a first character lost (taken by something else) isn't sent. With
  Claude Code's survey over the prompt (`1: Bad  2: Fine  3: Good  0: Dismiss`), a line starting with a digit isn't
  typed: the survey would take it as its answer.
- **Taken** is the line gone from the prompt, not an empty prompt (a suggestion may come back there).
- **A numbered list in a session at work** (from Claude, or the person) isn't a question, though its foot says "esc to
  interrupt": a real question takes the prompt's place, so with the prompt under the list there's none. Before, such a
  session was read as asking something, and a line to it refused.
- **A prompt drawn in a way not known** (the next Claude Code, say) doesn't stop every line: once its screen has
  stopped changing for 1.5 s, with no question, no list of choices and no survey, the line is typed, and goes on only
  if its start and end newly show on the screen; Enter, then the screen seen to change. The log says the prompt wasn't
  recognised. If it doesn't show: not sent.
- **A line of Wohn's own left in the prompt** (a question came up as it was typed, Enter wasn't taken) isn't a dead
  end: Try again with that very line in the prompt presses Enter. Anything else there is refused, as above. × takes it
  back into the message box and says, there and on the ×, that it's still in the session's prompt too.

The real test: this builder's report typed into the room's agent, at work, by the new code: it came whole and once,
in 0.6 s. Wohn's script read all four live prompts.

On a quiet Mac it's faster than before: a line typed through the stand-in takes 1.4 s from start to end, where it took
3.5 s.

Answering a question waits the same way: up to 15 s for its screen to be drawn (a question, or its prompt with none),
not 3.5 s (`withTerm` in `answer.ts`). Only reading what it asks stays lenient: a screen not drawn reads as no question.

Codex and Pi are reached over their own connections, and each line already waits for its answer there. The one fixed
wait was Codex's 300 ms after an answer, to see the next question: now it waits until Codex says the question is
resolved (`serverRequest/resolved`), or says so after 5 s.

## What's held for a sleeper

- Kept in the room's state (`held` in `state.json`), its pictures saved in `pictures/`: it outlasts a restart.
- Once it's up, each is marked *going in* before it's typed, and removed once it has gone. One that was going in when
  the server stopped may have gone in, so after a restart it isn't sent again by itself: it's not sent, said so.
- A wake that says why it didn't, or throws, or one that hasn't come up three minutes after it was asked to, and a
  line that doesn't go in once it's up: marked not sent, with why.
- The page shows it where it was sent, from the room (so a reload keeps it): "Not sent: why · Try again ×". Try again
  holds it again and wakes it again; × takes it back into the message box, its words, pictures and videos. Its
  "Sent" goes; the line under it says "Asleep", not "Waking…" (`POST /api/held {id, op: retry|drop}`).
- The "·" before Try again is dropped when it wraps to a line of its own.

## Tests

- `test/typing-seen.test.ts`, through `test/fake-claude.ts`, whose prompt now works (what's typed shows after `❯`,
  Enter takes it, a suggestion faint until something's typed) and which can be made late (6 s), slow to read, show a
  question late, never draw, lose Enter, hold someone's words, lose the first character, show the survey, or draw its
  prompt in an unknown way. The old code failed five of the first six.
- `test/held.test.ts`, on scratch servers: a wake that fails (Try again, then taken back), a wake that throws, a line
  that doesn't go in after it woke, and a restart while words are held (they go in once, and the one that was going in
  isn't sent again). The old server failed all four.

## An Enter that doesn't take (FUN-317, 2026-12-24)

Seen at a load of 60 to 70 (another session was rendering a video): a line from the room's agent stood typed in a
session's prompt, Enter didn't take, and it said so ("Enter was pressed, but the line is still in its prompt"). It went
in only when someone pressed Enter again by hand. A message from the person, or a comment from a ticket, would have
waited the same way, just when the Mac was busiest.

Now, when the wait for Enter is up and the line is still there, the screen is read once more. If its prompt is drawn,
no question is on it, and the prompt holds just what was typed, exactly as when Enter was pressed (a long paste folded
as "[Pasted text #1 …]" or pictures pasted after it are compared as they stood), Enter is pressed once more and it
waits again; the log says so. An Enter that comes late finds the prompt empty by then, where another does nothing.
Never when anything else is in the prompt (someone's words would go with it) or a question is up (Enter would answer
it), and never with a prompt drawn in a way Wohn doesn't know. Only after that is it said that the line may not have
gone in.

A numbered list in what the session said above isn't a question: a question takes the prompt's place, so with the
prompt drawn and no question recognised, there's nothing for Enter to answer.

`test/typing-seen.test.ts`, through the stand-in session (new: `FAKE_LOSE_FIRST_ENTER`, `FAKE_FIRST_ENTER_LATE_MS`,
`FAKE_ADD`; Enter on an empty prompt does nothing there now, as in Claude Code):
- the first Enter lost: Enter once more, and the line goes in once;
- the first Enter taken after the wait: the second finds the prompt empty, and the line goes in once;
- a question up by the time the wait is over: nothing pressed into it, nothing sent, said so;
- someone's words added to the line meanwhile: no second Enter, said so.
