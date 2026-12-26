# 63 · The server is never held up by what it asks of the Mac

FUN-369, 2026-12-26.

## What happened

The person's message stayed on "Sending…" and never arrived. For a few minutes the room's server didn't answer at all:
one request took 12 s, others gave up after 20. The Mac was very busy then (a load of over 100 on 15 cores). Once the
load fell, the server answered in under a millisecond again, with no restart.

The server has one thread. Wherever it asked the Mac something and waited with `Bun.spawnSync` (`ps`, `lsof`, `git`), or
read a file in one synchronous call, nothing else was served meanwhile. On a quiet Mac that's a few milliseconds. On a
busy one the program waits its turn for the CPU, and every request, page and message waits with it. The places:

- Pi's and Codex's sessions in a terminal: `ps` of every process, then `lsof` for each one's folder, as often as every 3 s
  (Codex's on every look).
- Claude Code's one-shot check (`ps -E` for a session it hadn't seen) and its status line's `git branch`.
- The build's `git rev-parse` and `git log`, and the headless page's `ps`.
- The status line's first look at a transcript: when its tail held no reply, the whole file was read in one call (some
  are 2 GB). And Codex's first line of a rollout, read by reading the whole rollout.

## What it does now

- **Asked, not waited on** (`server/procs.ts`). A program is awaited, with a time limit (it's ended after 5 s), so the
  thread serves everyone else meanwhile. The list of processes is asked one at a time (a second caller shares the
  ask), at most every 3 s, and the last list is kept: the room's polls read it at once, never waiting. A process's folder
  (`lsof`) is looked up once, in the background, and kept by its pid and start. What acts on the answer (carrying a Pi on,
  stopping one left over) asks for a fresh list and waits for it, without holding anyone else.
- **"Couldn't ask" isn't "not running".** When `ps` fails or takes over its 5 s (on a very busy Mac), or `lsof` does,
  what acts on the answer is told so and leaves things as they are until the next look: a relay's note isn't cleared
  and its Pi isn't stopped, a Pi isn't carried on as a second copy (the person is told to try again in a moment), the
  headless page isn't closed. A folder that couldn't be asked is asked again, not remembered as none. (Found from the outside,
  with a stand-in `ps` that took 6 s.)
- **Read in pieces.** A transcript's model and context are read backwards from the end, 2 MB at a time, awaited, and no
  further back than 256 MB. A transcript that isn't there is no status line, quietly (it was an error in the log).
  Codex's rollouts: only their start is read for the first line.
- **One poll at a time.** On a busy Mac a poll can take longer than the 1.5 s between them; they used to pile up.
- **The log says when it happens** (`server/held.ts`). A tick every quarter second should come on time; one more than a
  second late means the thread was held, and the log says for how long and what the server was doing (the request, or
  the poll's step): `wohn: the server was held up for 6.5 s, while: poll: Pi's sessions`. So the next time is proved,
  not guessed.
- **A waiting message says so.** "Sending…" turns into "Sending… 7 s: the room is slow to answer" after 3 s, and a sent
  message that isn't in its conversation after 20 s says "Sent · not in its conversation yet". It isn't marked failed
  by a time limit: the room may still take it, and "Try again" would then send it twice.

## Measured

A client asked the room for its state every 100 ms for a minute, on a scratch room, the Mac busy as it was (a load of
about 50), then with 40 busy loops added (a load of 80 to 90):

| | slowest answer, as it was | over 1 s, as it was | slowest, loaded | over 1 s, loaded |
|---|---|---|---|---|
| before | 8.1 s | 10 | 6.9 s | 11 |
| after | 2.4 s (the client's own wait: no hold logged) | 1 | 0.95 s | 0 |

## Left as it was

Reading a conversation for its window (`transcript.ts`) is still synchronous, but only a page at a time (8 MB at most),
and only when asked. If the log names it, that's next.
