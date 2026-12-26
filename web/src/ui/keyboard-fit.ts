// What keyboard.ts sets from the screen's sizes (FUN-321, FUN-337, FUN-370), kept apart from the page so it can be
// tested: the height and top of what's visible, how much of the page's bottom the keyboard covers, and whether it's up
// (shorter than the page at its tallest, in this orientation, by more than a bar's height).
export interface Sizes { width: number; height: number; vvHeight: number; vvTop: number }
export function keyboardFit() {
  let tallest = 0, width = -1;
  return {
    step(s: Sizes) {
      // (a turn changes the width; the keyboard never does: FUN-370)
      if (s.width !== width) { width = s.width; tallest = 0; }
      tallest = Math.max(tallest, s.height, s.vvHeight);
      return {
        h: Math.round(s.vvHeight),
        top: Math.round(s.vvTop),
        kb: Math.max(0, Math.round(s.height - s.vvHeight - s.vvTop)),
        up: tallest - s.vvHeight > 120,
      };
    },
  };
}
