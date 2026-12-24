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

## Woken from the tray, the window goes with it (FUN-316, 2026-12-24)

The person opened a session from the tray while it slept. It woke in time, under a new key, but his window stayed on the old
one: "(ended)" in the head, "Waking…" in the conversation and "This session has ended." in the message box, all at
once.

`carryOn()` (server/main.ts) notes that a woken session is the one it was (`was` on the new key, `movedTo` for the
old) only for an ended session that was on the desk, had a doing line, waited at the tray's edge or was asking
something. Since sleepers stay in the tray, one that only lay there had none of those, so nothing said the two were
one. Now any session of the line that was asleep is linked too: listed as asleep, or retired by Claude Code and its
line's newest that ended (which holds after a restart of the server as well). The page already followed `was`: the
window, its conversation, the message box and the messages on their way (`keyNow`) go on in the woken one by
themselves.

Found on the way: the full-screen list had no group for a session asleep, so one in the tray that wasn't under
another session wasn't listed at all, and couldn't be opened from there. It's listed where it lies now, on the desk or
in the tray, with its grey dot.

`test/wake-from-tray.test.ts` (on a scratch server: woken from the tray and from the desk, each new key names its old
one; it failed before, for the tray's). In a scratch room, with a stand-in `claude` that takes 5 s to wake one, a
sleeper in the tray opened from its address, from the full-screen list and from ⌘K: the name stays, "Waking…"
shows, a message sent meanwhile is held for it, and the window goes on in the woken one with nothing pressed; never
"ended".
