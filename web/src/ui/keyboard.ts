// The keyboard on a phone (FUN-321): what's left of the screen above it, as CSS (--vv-h, its height; --vv-top, where
// it starts), so the window full screen fits there: its head with Close stays on the screen, the message box sits
// just over the keys, and the last messages show between. iOS moves the page up under a fixed window to show the box
// it's typing in; the window follows where the screen now is, and the page goes back down when the keyboard goes.
// Whether the keyboard is up is told by how much shorter the screen's visible part is than the page at its tallest
// in this orientation (FUN-337): iOS can make the page itself as short for a moment as the keyboard opens, and a page
// compared only with itself then missed it, so the home bar's inset stayed under the message box over the keys.
//
// Not only on iOS's word (FUN-370): "Sometimes the input box is not pushing up". visualViewport's sizes are right, but
// its resize can come before the new size is there, late, or not at all: coming back to the app with the caret in the
// box, the keyboard rises again with one resize event, and without it the window kept the whole screen's height, the
// box behind the keys. So while a field has the caret, and a while after the keyboard can have moved (a focus, the
// page back at the front, a resize), it's looked at again a few times a second; a property is written only when it
// changed, so nothing moves while typing. And a turn is told by the width changing, not by the page being wider than
// tall: as the keyboard opens the page is for a moment 384 px tall on a phone 402 wide, which read as a turn, forgot
// the page's tallest, and left the keyboard taken as down.
import { keyboardFit } from "./keyboard-fit.ts";

const vv = window.visualViewport;
if (vv) {
  const root = document.documentElement;
  const k = keyboardFit();
  const set: Record<string, string> = {};
  const put = (name: string, v: string) => { if (set[name] !== v) { set[name] = v; root.style.setProperty(name, v); } };
  const fit = () => {
    const r = k.step({ width: innerWidth, height: innerHeight, vvHeight: vv.height, vvTop: vv.offsetTop });
    put("--vv-h", `${r.h}px`);
    put("--vv-top", `${r.top}px`);
    // (how much of the page's bottom the keyboard covers: what sits at the foot goes up by that, FUN-322)
    put("--kb", `${r.kb}px`);
    if (root.classList.contains("keyboard") !== r.up) root.classList.toggle("keyboard", r.up);
    if (!r.up && scrollY) scrollTo(0, 0);
  };
  // ---------- looked at again: while a field has the caret, and for a while after anything that can move it ----------
  const typing = () => {
    const a = document.activeElement as HTMLElement | null;
    return !!a && (a.isContentEditable || a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !/^(button|checkbox|radio|range|submit|reset|file|color|image)$/.test((a as HTMLInputElement).type)));
  };
  let watching: ReturnType<typeof setInterval> | undefined, until = 0;
  const watch = (ms = 1500) => {
    fit();
    until = Math.max(until, performance.now() + ms);
    watching ??= setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fit();
      if (!typing() && performance.now() > until) { clearInterval(watching); watching = undefined; }
    }, 200);
  };
  vv.addEventListener("resize", () => watch());
  vv.addEventListener("scroll", fit);
  // (the page's own size settles after the screen's)
  addEventListener("resize", () => watch());
  addEventListener("focusin", () => watch());
  addEventListener("focusout", () => watch());
  // (back at the front with the caret in a box: the keyboard comes back up with no focus to say so)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") watch(3000); });
  addEventListener("pageshow", () => watch(3000));
  fit();
}
