# The main session's own rules (2026-12-13, FUN-177)

The person, asking whether someone else running Wohn has full control of the
room or must change the repo: "do they have the full control of the
scene? or they would need to change the repo". Then: "log them as
tickets".

## What was wrong

The main session's `CLAUDE.md` (`~/.wohn/main/CLAUDE.md`) was written
fresh from `server/mainSession.ts` on every start. So:

- a person could change their main session's rules only by changing code,
  and an edit to that file was lost on the next start;
- our own feedback loop was in it: our Linear project Wohn, the
  Wohn builder's folder. Anyone else's main session would have tried to log
  tickets in our Linear.

## What it is now

- **The repo's brief** (`brief()` in `server/mainSession.ts`) holds only what's
  true for everyone: the room, the `wohn` command, ask before anything that
  leaves the machine. `wohn board` is described for any Linear project; which
  one, if any, is the person's call.
- **The person's own part** is `~/.wohn/brief.md`. Wohn reads it on every start
  of the main session and puts it at the end, under "The person's own rules",
  word for word. It never writes that file. A comment at the top of the
  generated `CLAUDE.md` says where to edit instead.
- **Our own part** (`~/.wohn/brief.md` on the builder's machine) now holds the board's
  project and the four-step feedback loop, moved out unchanged. Checked by
  diffing the old `CLAUDE.md` against the new one: every line is still there.
- The brief is now also written by `startMain` (`wohn main start`, the room's
  start button), not only when the server starts, so a change to
  `~/.wohn/brief.md` reaches the main session whenever it next starts.
- Both READMEs say how to add your own rules.
