// The keyboard on a phone (FUN-321): what's left of the screen above it, as CSS (--vv-h, its height; --vv-top, where
// it starts), so the window full screen fits there: its head with Close stays on the screen, the message box sits
// just over the keys, and the last messages show between. iOS moves the page up under a fixed window to show the box
// it's typing in; the window follows where the screen now is, and the page goes back down when the keyboard goes.
// Whether the keyboard is up is told by how much shorter the screen's visible part is than the page at its tallest
// in this orientation (FUN-337): iOS can make the page itself as short for a moment as the keyboard opens, and a page
// compared only with itself then missed it, so the home bar's inset stayed under the message box over the keys.
const vv = window.visualViewport;
if (vv) {
  const root = document.documentElement;
  let tallest = 0, turned = innerWidth > innerHeight;
  const fit = () => {
    const across = innerWidth > innerHeight;
    if (across !== turned) { turned = across; tallest = 0; }
    tallest = Math.max(tallest, innerHeight, vv.height);
    const up = tallest - vv.height > 120;
    root.style.setProperty("--vv-h", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
    // (how much of the page's bottom the keyboard covers: what sits at the foot goes up by that, FUN-322)
    root.style.setProperty("--kb", `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`);
    root.classList.toggle("keyboard", up);
    if (!up && scrollY) scrollTo(0, 0);
  };
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  // (the page's own size settles after the screen's: looked at again then)
  addEventListener("resize", () => { fit(); setTimeout(fit, 250); });
  addEventListener("focusin", () => setTimeout(fit, 400));
  addEventListener("focusout", () => setTimeout(fit, 400));
  fit();
}
