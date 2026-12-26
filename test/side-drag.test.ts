// FUN-374: the sessions panel's drag on a slow phone. A page held back sees few moves, late: what it's given is still
// measured from where the finger started and timed by the touch's own clock (e.timeStamp), as the page's sums do.
import { test, expect } from "bun:test";
import { decide, placeOf, letGo, type Sample } from "../web/src/ui/sidedrag.ts";

const W = 345;   // (the panel on a 402 px phone)
/** a drag as a page held back sees it: the touch's start, then only the moves it got round to, then the let-go */
function seen(start: Sample, moves: Sample[], end: Sample) {
  let on = false, p = 0;
  const v: Sample[] = [start];
  for (const m of moves) {
    v.push(m);
    if (!on) { const d = decide("open", m.x - start.x, 0); if (d === "page") return { on: false, open: false }; if (d === "wait") continue; on = true; }
    p = placeOf("open", m.x - start.x, W);
  }
  if (!on) return { on: false, open: false };
  v.push(end); p = placeOf("open", end.x - start.x, W);
  return { on, open: letGo("open", v, p, W), p };
}

test("a drag of 160 px seen in one late move counts all of it (less the 10 px to tell), and opens", () => {
  // (Wohn's case: the first move seen 97 px along; measured from there, 160 px counted as 63 and it slid back)
  const r = seen({ x: 100, t: 0 }, [{ x: 197, t: 520 }], { x: 260, t: 900 });
  expect(r).toEqual({ on: true, open: true, p: 150 });
});

test("a finger that rests, then drags, with nothing selected, is a drag", () => {
  // (the first move after 700 ms: no long-press rule; a selection, if one was made, is what keeps it the page's)
  expect(decide("open", 40, 4)).toBe("panel");
  expect(seen({ x: 100, t: 0 }, [{ x: 140, t: 700 }, { x: 240, t: 1300 }], { x: 250, t: 1400 }).open).toBe(true);
});

test("a flick is timed by the touch's own clock, however late the page saw it", () => {
  // (80 px in 60 ms by the touch's times, though the page ran its handlers half a second later)
  expect(seen({ x: 100, t: 1000 }, [{ x: 150, t: 1030 }], { x: 180, t: 1060 }).open).toBe(true);
  // (and slow by its times, under a third: it slides back)
  expect(seen({ x: 100, t: 0 }, [{ x: 140, t: 600 }], { x: 180, t: 1200 }).open).toBe(false);
});

test("which way, and how far: up and down is the page's, the panel follows from where it was told, shut past a third", () => {
  expect(decide("open", 6, 3)).toBe("wait");
  expect(decide("open", 20, 30)).toBe("page");
  expect(decide("open", -30, 0)).toBe("page");
  expect(decide("close", -30, 0)).toBe("panel");
  expect(placeOf("open", 10, W)).toBe(0);
  expect(placeOf("open", 500, W)).toBe(W);
  expect(placeOf("close", -130, W)).toBe(W - 120);
  // (dragged out a little over a third: shut; a little under: back in)
  expect(letGo("close", [{ x: 300, t: 0 }, { x: 170, t: 1000 }], W - 120, W)).toBe(false);
  expect(letGo("close", [{ x: 300, t: 0 }, { x: 210, t: 1000 }], W - 80, W)).toBe(true);
});
