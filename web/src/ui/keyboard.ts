// The keyboard on a phone (FUN-321): what's left of the screen above it, as CSS (--vv-h, its height; --vv-top, where
// it starts), so the window full screen fits there: its head with Close stays on the screen, the message box sits
// just over the keys, and the last messages show between. iOS moves the page up under a fixed window to show the box
// it's typing in; the window follows where the screen now is, and the page goes back down when the keyboard goes.
const vv = window.visualViewport;
if (vv) {
  const root = document.documentElement;
  const fit = () => {
    root.style.setProperty("--vv-h", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
    // (how much of the page's bottom the keyboard covers: what sits at the foot goes up by that, FUN-322)
    root.style.setProperty("--kb", `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`);
    root.classList.toggle("keyboard", innerHeight - vv.height > 120);
    if (innerHeight - vv.height <= 120 && scrollY) scrollTo(0, 0);
  };
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  fit();
}
