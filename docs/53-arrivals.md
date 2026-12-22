# 53 · A new session arrives, and the person puts it on the desk

FUN-279, round 2 of "Wohn evolves". Before, a new background session (`wohn new`, Try, a trusted folder's start) was
put on the desk by the room, wherever it found room. Now it comes to the tray's edge and waits there for the person.

## How it goes

- **It arrives.** The block hops down onto the tray's front edge, a little smaller than on the desk, with a warm glow
  round it and under it, a slight lift that breathes, and one quiet chime if the bell is on. Several line up, three to
  a row. With no page open, or once it's been waiting a while (30 s), it stays and glows more quietly. Arriving never
  holds a session up: it runs as it would anywhere.
- **Its spot.** Where the room suggests it goes, the block's own ghost stands, faint (15 to 20%), at its true size and
  turned as it will land, in its colour, with its soft contact shadow under it; round its exact footprint, a line of
  small warm stitches, like the seams on the figure's jacket, sewn into the wood. It breathes very slowly. When the
  block comes it settles into its ghost, and the stitches fade. The same stitches mark where a block lifted and carried
  will land. (The first try, a pale frame larger than the block with a flat fill, read as a sheet of glass or a UI box
  on the desk: the person said it looked a bit weird.)
- **One at a time.** Only one spot shows: the first in line's, or that of the one whose block or slip is pointed at,
  focused or held. Of the blocks waiting, the first in line says its name, or the one pointed at; the tray's own tag
  stands aside while anything waits at its edge.
- **The person places it.** A tap on the block or its tag, Put it there on its slip, or Enter on that button sends it
  to its spot. It can also be dragged anywhere, or dropped back on the tray. It flies over in an arc, grows to full
  size, sets down with a small squash and a puff of dust, and "<name> is here" shows over it for a few seconds.
- **The slip.** "New · <name> is new", with Leave it in the tray and Put it there. In full screen it's one line:
  New, the name, Put it there.
- **Leave it in the tray** puts it among the tray's small ones, as any session there; it's no longer new.
- **Reduced motion:** no hop and no arc, a plain fade. Screen readers hear "<name> is new" from a quiet live region,
  and the slip's buttons say what they do.

## Where the spot comes from

- The server suggests one (`arrivalsNow` in `server/main.ts`): an agent's, given with `wohn place` on a session not
  yet placed, or else a free spot as the room has always found them, each arrival's apart from the others'.
- The page keeps the room's spot if the person can see it from where they sit. One that's hidden, even at one corner,
  behind their own head (hair and all) or behind a block (the room's agent's big one in front of the tray) goes to the
  nearest free spot in sight, in the middle rows, out of the room's agent's corner. It's looked at again twice a second and moves only if it has come to be hidden, so it never
  wanders. An agent's spot is kept as given.
- `wohn place <name> x z` on one already placed works as before.
- Any block set down beside another keeps a finger's width (2.2 cm) from it.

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
