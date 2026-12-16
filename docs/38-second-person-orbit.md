# 38 · Second person keeps its orbit (FUN-220)

2026-12-14. The person: "sometimes, dragging the scene is using drag, some time it's using first person way... it's
confusing", then "second person shouldn't be like first person".

## What was happening

Second person orbits a point at your head (`VIEWS.second.target`), 1.6 m off at the resting zoom. When a wall, the
ceiling or the shelf stood between that point and where the camera wanted to be, `placeCamera` pulled the camera in
along its line toward your head, down to 0.15 m. Turning there is a head's turn, not an orbit.

Measured in a test room by dragging all the way round, reading the camera from `/api/view`, and finding the orbit's
middle where two lines of sight cross:
- At the resting zoom, nothing came in at the desk.
- Zoomed out (×2.2), the camera came in from 2.66 m to 1.57 m facing the front wall.
- Tilted down, it came in from 1.60 m to 1.33 m.
- Tighter places pull in further. The sofa against the back wall is the clearest.

## What it does now (`web/src/scene/views.ts`)

- When the room behind you, measured flat along the view's direction (walls and the shelf's box), is shorter than the
  camera's flat distance, the camera goes **up** instead of in. It looks down over you, as the sofa's view already did,
  at the same distance.
- It rises only as far as the ceiling lets it stand further off: past the angle where wall and ceiling meet, going up
  costs more. Whatever still doesn't fit comes in, as before, as the last resort.
- The lift eases in quickly and out slowly, as the old pull-in did.
- First person is unchanged: a head turn.
- Measured after the change:
  - at the resting zoom, tilted or not, 1.60 m all the way round (it rises to about 2.1 m by the front wall);
  - zoomed out, never under 1.95 m (2.66 m where there's room);
  - zoomed in, 0.80 m all the way round.
- **The shelf up close** (C): its ±0.75 turn now has a soft stop, as the tilt has. It gives a little past the end and
  springs back when you let go. Its tilt does the same.

Not found: anything that switches to first person by itself. V does that, and not while you type.
