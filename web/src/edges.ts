// The phone's edges (FUN-330). Opened from the Home Screen, the page goes up under the clock (viewport-fit=cover,
// black-translucent: index.html), and what you tap keeps clear of the clock and the home bar by the phone's insets
// (style.css; they're 0 in Safari's own window and on a Mac, where nothing moves).
// iOS (27, on the simulated iPhone 17) still makes such a page as tall as the screen less the clock's band, 812 of 874,
// from the top: below it is a strip the page can't draw on, which takes the page's background colour (it follows it as
// it changes). So with that gap, the page's background (the root's and the body's) is the colour of what's just above the strip: the room's
// bottom row as drawn, or a window's paper when one is full screen. --gap-ios is the strip's height, which the home
// bar's inset already lies in, for what's at the foot.
// Only when it's that: from the Home Screen, under the clock, and the screen taller by the clock's band exactly; in
// Safari's own window, on a Mac, an iPad's window, or once iOS has it right, the gap is 0.
import type * as THREE from "three";

let gap = 0, inset = 0;
const probe = document.createElement("div");
probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";

function measure() {
  if (!probe.isConnected) document.documentElement.append(probe);
  const cs = getComputedStyle(probe);
  inset = parseFloat(cs.paddingBottom) || 0;
  let g = 0;
  if ((navigator as { standalone?: boolean }).standalone) {
    const top = parseFloat(cs.paddingTop) || 0;
    const tall = innerWidth < innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    // (the page's height as laid out: at iOS's resize innerHeight is still the screen's, a moment longer)
    if (top > 0 && Math.abs(tall - document.documentElement.clientHeight - top) <= 2) g = Math.round(top);
  }
  // (iOS sends its resize while innerHeight is still the screen's, and makes it the page's after, with no other: when
  // either has changed since, the room is sized again by a resize of the page's own)
  const changed = g !== gap || innerHeight !== seenH;
  gap = g; seenH = innerHeight;
  document.documentElement.style.setProperty("--gap-ios", `${gap}px`);
  if (!gap) for (const e of [document.documentElement, document.body]) e?.style.removeProperty("background");
  return changed;
}
let seenH = innerHeight;
measure();
addEventListener("resize", (e) => {
  measure();
  if (e.isTrusted) for (const t of [150, 600, 1500]) setTimeout(() => { if (measure()) dispatchEvent(new Event("resize")); }, t);
});

/** where the foot of what you can use is, on the page: above a keyboard that's up, else over the home bar (as much
 *  of it as isn't in the strip below the page) */
export function screenFoot() {
  const vv = visualViewport, foot = vv ? vv.offsetTop + vv.height : innerHeight;
  return document.documentElement.classList.contains("keyboard") ? foot : foot - Math.max(0, inset - gap);
}

// the strip's colour, looked at twice a second: a few points of the room's bottom row, read just after it's drawn
let stripAt = 0, stripC = "";
const px = new Uint8Array(4);
export function stripUnder(r: THREE.WebGLRenderer) {
  if (!gap) return;
  const now = performance.now();
  if (now - stripAt < 500) return;
  stripAt = now;
  let c: string;
  const win = document.querySelector<HTMLElement>("#win.w.full.open");
  if (win) c = getComputedStyle(win).backgroundColor;
  else {
    const gl = r.getContext(), w = gl.drawingBufferWidth;
    let R = 0, G = 0, B = 0;
    for (const f of [0.15, 0.5, 0.85]) { gl.readPixels(Math.round(w * f), 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); R += px[0]; G += px[1]; B += px[2]; }
    c = `rgb(${Math.round(R / 3)}, ${Math.round(G / 3)}, ${Math.round(B / 3)})`;
  }
  if (c !== stripC) { stripC = c; for (const e of [document.documentElement, document.body]) e.style.background = c; }
}
