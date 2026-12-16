# 34 · At the shelf: taken out and turned, the camera up close (FUN-214)

The person, 12-14 (with a picture of a plate turned on the shelf): "book and project should take out and flip, and I need to
have a camera angle that either free or go closer to shelf".

## Up close

B, a tap on the shelf itself, or "The shelf" in your menu brings the 3D camera to stand in front of the shelf, square on,
near enough to read the spines (`lookAtShelf` in `scene/views.ts`, eased in and out like "How you look"). Before this,
B opened only a card over the room.

- **A drag** looks round a little (never behind the shelf). **The wheel** comes closer or goes back. That's the free
  camera, kept to the shelf: it was cheap once the close view existed.
- **A bar at the top** says "The shelf" and has + Add a book, + Add a project, All of it (the card over the room, as
  before) and Done.
- **Esc** puts back what's out, then comes away.

## Taken out and turned

A tap on a book or a plate (from the desk, or up close) takes it out of its row toward you and turns it to face you,
held in front of the shelf a little left of the middle, about 1.6 times its size. Its card sits on its right.

- **A book** shows its cover. Tapped again, it turns round to its back, which is painted with its title, author, your
  line on it and the ISBN. Tapped a third time, it goes back on the shelf.
- **A plate** shows its face (the icon and the name). Tapped again, it goes back.
- **One thing at a time:** tapping another puts the first back.
- It comes out of the row first, then over, so it doesn't pass through its neighbours. Pointing at the others still
  slides them out a little, as before.
- **From the sofa,** a tap on a book still goes to read it (FUN-202). "Read it" on the card comes away from the shelf
  first.

Covers are now painted at twice the resolution, so they read when held larger.

For screenshots: `?shelf=1`, `?take=<book id>` or `?take=plate:<id>`, and `&back=1` for a book's back.
