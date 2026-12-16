# The sofa: sit or lie down (2026-12-13, FUN-193)

The person: "I need a sofa that I can sit or lay down on", with a picture of the back wall between the doorway and the
shelf.

- **Where:** along the back wall, behind the desk chair, between the doorway and the shelf, under the painting and the
  motto, facing the desk. Felt over a wooden frame, two seat and two back cushions, short dark legs, a pillow against
  the left arm, a throw over the right.
- **A part of the dressing:** "The sofa" in `D`: sage, oat, rust, ink or moss felt, or none. The Study and every older
  room have it in sage; each ready-made look has its own felt.
- **Sit:** a tap on the sofa, or `S`. You get up from the chair and settle on its right cushion, leaning back, hands in
  your lap. The keyboard stays on the desk.
- **Lie down:** tap it again (or `S` again). You lie along it on your side, head on the pillow, facing the room.
- **Back to the desk:** a tap on the chair, `Esc` (when nothing else is open), or `S` once more while lying. Dressing
  the sofa away also sends you back.
- **The view:** the back wall is half a metre behind the sofa, so the second person can't stand behind you as it does
  at the desk. On the sofa it goes up by the wall and looks down over your shoulder with a wider lens: you at the
  bottom, the desk and its blocks across the room above you. First person sees from your eyes on the sofa. Turning,
  zooming and everything else over the room keep working; a block tapped from the sofa opens as usual.

Checked on a test room: `S` sat, again lay down; a tap on the sofa sat, a second lay down; a tap on the chair, and
Esc, went back to the desk; a block opened from the sofa; the dressing card showed the five felts and None, pictured;
desktop 1200×800 and phone 393×760.

Code: `web/src/scene/sofa.ts` (the sofa, its felts, where you sit and lie), the seats and poses in
`web/src/scene/me.ts` (`setSeat`), the views in `web/src/scene/views.ts`, the taps and keys in `web/src/main.ts`, the
part in `web/src/design.ts`.

## Walking there, as in Wayside (FUN-201)

The person, trying it: "I cannot flying to the sofa, hahaaha, please learn from wayside cafe on how to do the transition".
The hop is gone; you go on foot, the way Wayside's figures do (its `world.js` step and `shop.js` pose):

- **Stand up** (0.45 s): you rise and step out beside the chair, toward the sofa, as the chair slides back 26 cm
  (Wayside's stool pull).
- **Walk** at a calm 1.15 m/s, about a second and a half across: at standing height, turning to face the way you go,
  a bob at each step (a stride of 62 cm), the head a beat behind, your hands at your sides swinging with the steps.
- **Sit down** (0.55 s): you turn round to face the desk and lower onto the cushion. At the desk the chair tucks in
  as you sit; while you're away it stays pulled out.
- **Lying down** from sitting is a settle where you are, along the sofa; getting up from lying, you sit up first.
- **A change of mind on the way** (Esc, a tap on the chair, S): you turn there and then and walk back from wherever
  you are; caught still getting up, you sit back down.

Code: `web/src/scene/me.ts` (`setSeat`, `stepWay`, the walking pose), the chair as one group (`chairG` in
`web/src/scene/room.ts`).
