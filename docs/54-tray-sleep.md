# 54 · A session asleep in the tray stays in the room

"tray-sleep": found by the room's agent on 2026-12-23, with no ticket number yet (Linear was full; it gets one in the
new tracker).

## What happened

A session waited at the tray's edge with a question open for the person. Claude Code retired it after 61 minutes idle
(`bg retire … idle-prompt, idle 61m` in its daemon.log), and it vanished: not in `wohn ls`, not in the tray, and
`wohn say` to it answered "no such session".

**Why:** `carryOn` in `server/main.ts` kept a retired session as asleep only if it was on the desk, or the room's agent.
Before arrivals (FUN-279, docs/53) a new session always went onto the desk, so this rarely showed; now one waits at the
tray, or is left in it, and any session the person hadn't placed was gone after an hour.

## The rule now (`server/sleepers.ts`)

A session Claude Code retired for idling stays in the room, asleep, where it was. It wakes when it's talked to, tapped
or opened, as one on the desk always has.

- On the desk, or the room's agent: always, as before.
- Waiting at the tray's edge to be placed, or with a question open (`wohn ask`): always, while that holds. Its
  questions stay up, and go with it to its new key when it wakes.
- In the tray: for 7 days after it went to sleep; then it's gone from view.
- Stopped by the person, or crashed: Claude Code doesn't retire those, so they stay gone, as before.
- The first start with this rule looks back 12 hours only (`sleepFrom` in state.json), so the tray doesn't fill with
  every session retired last week (36 in the week before this change, on the machine it was found on).

## Checked

`test/tray-sleep.test.ts`: the rule on its own, then a scratch server over a stand-in `claude` and a made-up
daemon.log: retired while arriving, left in the tray, on the desk, stopped by the person, asking something, a week
old in the tray, and the first start's look back. Both server tests fail with the old line.
