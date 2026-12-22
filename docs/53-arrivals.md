# 53 · A new session arrives, and the person puts it on the desk

FUN-279, round 2 of "Wohn evolves". Before, a new background session (`wohn new`, Try, a trusted folder's start) was
put on the desk by the room, wherever it found room. Now it comes to the tray's edge and waits there for the person.

## How it goes

- **It arrives.** The block hops down onto the tray's front edge, a little smaller than on the desk, with a warm glow
  round it and under it, a slight lift that breathes, and one quiet chime if the bell is on. Several line up, three to
  a row. With no page open, or once it's been waiting a while (30 s), it stays and glows more quietly. Arriving never
  holds a session up: it runs as it would anywhere.
- **Its spot.** A soft, clear outline on the desk shows where the room suggests it goes: a warm patch with a rounded
  line, in the block's own colour.
- **The person places it.** A tap on the block or its tag, Put it there on its slip, or Enter on that button sends it
  to its outline. It can also be dragged anywhere, or dropped back on the tray. It flies over in an arc, grows to full
  size, sets down with a small squash and a puff of dust, and "<name> is here" shows over it for a few seconds.
- **The slip.** "New · <name> is new", with Leave it in the tray and Put it there. In full screen it's one line:
  New, the name, Put it there.
- **Leave it in the tray** puts it among the tray's small ones, as any session there; it's no longer new.
- **Reduced motion:** no hop and no arc, a plain fade. Screen readers hear "<name> is new" from a quiet live region,
  and the slip's buttons say what they do.

## Where the spot comes from

- The server suggests one (`arrivalsNow` in `server/main.ts`): an agent's, given with `wohn place` on a session not
  yet placed, or else a free spot as the room has always found them, each arrival's apart from the others'.
- The page keeps the room's spot if the person can see it from where they sit. One that's hidden behind their own
  head (hair and all) or behind a block goes to the nearest free spot in sight, in the middle rows, out of the room's
  agent's corner. It's looked at again twice a second and moves only if it has come to be hidden, so it never
  wanders. An agent's spot is kept as given.
- `wohn place <name> x z` on one already placed works as before.

## What the room keeps

- `state.json` holds `arrivals: { <key>: { at, suggest? } }`, only while there are any. Placing a session, or
  leaving it in the tray, ends its arrival. One already on the desk never arrives again.
- A session that's woken, renamed or switched to another model keeps its spot, or its arrival, under its new key.
- An arrival whose session is gone for a minute is dropped.
- `wohn setup arrivals ask|auto`: ask (the default) is all of the above; auto places new sessions straight on the desk
  as before.

## Checked

In a scratch room (port 5194), day and night: one arrival, three at once, three that came with no page open, one while
a window is full screen, a tap, a drag, Put it there by keyboard, Leave it, and reduced motion.
`test/arrivals.test.ts` covers what the room keeps.
