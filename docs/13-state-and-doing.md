# A block's state, what it's doing, and its own line (2026-12-13, FUN-184 and FUN-181)

The person at the desk: "when it's working on someting, can we have something to
show when I hover my cursor onto it, and I think the state of the session is
not that clear yet". In their picture all four buttons were the same cream
disc, though three sessions were busy and one idle. And, pointing at the
main block: "are you in idle state?" Before that (FUN-181): "when you're
doing something, if there is no ticket, I need you have find a way to make
me see it as well".

## State at a glance (FUN-184)

The button on top of each block (`web/src/scene/blocks.ts`):

- **idle:** unlit and a shade greyer; its name tag faded, as before;
- **busy:** lit gold and breathing, in and out over 3 s;
- **waiting for you:** amber and blinking, every 1.2 s, with a warm glow on
  the desk.

Busy used to light the button with a warm white over its cream base, which
still looked cream. Now the base darkens as the light comes up, so the
light's own colour carries, by day too. When reduced motion is asked for,
the button holds still at its colour.

## Pointing at a block (FUN-184)

With a mouse, rest on a block and a small card comes up by the pointer
(`web/src/ui/now.ts`):

- name, state, and for how long: busy, since the turn it's in began (the
  last thing said to it); idle, since it last did anything; waiting, since
  its last step;
- its own line, if it set one (below);
- what it asks, if it waits on you;
- **Now** (busy) or **Last**: its latest step, the tool it's running or the
  last thing it said;
- its folder, and "in a terminal" for an interactive session.

It comes from `GET /api/now?key=`, which reads the end of the transcript.
The card refreshes every 3 s while you stay. On touch, a tap still opens the
session, so there's no card.

## Its own line (FUN-181)

`wohn doing <text>` puts a line over the main session's block, as the first
line of its name tag. `wohn doing --done` clears it. `--waiting` marks it as
waiting on you: the block blinks amber and the line turns amber, even when
Claude Code's own state is idle (the main session asking in the chat and
ending its turn). `--session <name>` sets another session's line. Lines are
kept in `~/.wohn/world.json` (`doing`, by session key) and dropped when
their session is gone. The main session's brief tells it to use this for
work that has no ticket on the board.
