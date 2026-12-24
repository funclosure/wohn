// The page itself never zooms (FUN-319: on his iPhone, two fingers on the room shrank the whole page, with bare paper
// round it). The room takes a pinch itself (main.ts: nearer and farther), and a picture opened large has its own
// (chat/viewer.ts); everywhere else two fingers do nothing to the page. One finger still scrolls what scrolls.
// The viewport says so (maximum-scale=1, user-scalable=no: a page zoomed already is back to its size on a reload) and
// the CSS too (touch-action), but iOS Safari lets a pinch zoom the page past both, so its own gesture events are
// stopped here, and a move of more than one finger.
for (const t of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// (and from the moment a second finger comes down: else Safari takes two fingers coming together as its own pinch, to
// its tabs. The room's pinch and a picture's go by pointer events, which still come)
document.addEventListener("touchstart", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// (a quick second tap doesn't zoom it either: touch-action, in style.css)
