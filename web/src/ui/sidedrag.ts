// The sessions panel's drag on a phone (FUN-374), its sums kept apart from the page so a test can hold the page back:
// whether a touch is the panel's, where the panel stands, and whether it opens when let go. Everything goes by where the
// finger started and by the touch's own times (e.timeStamp), never by when the page got round to it: on a slow phone a
// handler runs late and sees few moves, and a drag measured from where it was decided, or timed by the page's clock,
// lost its distance (160 px counted as 97) or was taken for a long press.
export const DECIDE = 10;
export type Way = "open" | "close";
export interface Sample { x: number; t: number }

/** a touch that has gone dx, dy from where it started: still to tell, the panel's, or the page's (a scroll, or the
 *  other way). Sideways, clearly more than up or down, and the way that moves the panel */
export function decide(way: Way, dx: number, dy: number): "wait" | "panel" | "page" {
  if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return "wait";
  const right = way === "open" ? dx > 0 : dx < 0;
  return right && Math.abs(dx) >= 1.5 * Math.abs(dy) ? "panel" : "page";
}
/** how far in the panel stands (0 out, w all in), the finger dx from where it started: it follows from where it was
 *  told, so the 10 px it took to tell don't make it jump */
export function placeOf(way: Way, dx: number, w: number): number {
  const moved = Math.max(0, Math.abs(dx) - DECIDE) * Math.sign(dx);
  return way === "open" ? Math.max(0, Math.min(w, moved)) : Math.max(0, Math.min(w, w + moved));
}
/** let go: open (true) or shut. A flick (over 0.4 px a ms in the touch's last tenth of a second) goes its way; else past
 *  a third of the way: in from the left to open, out from the right to shut */
export function letGo(way: Way, samples: Sample[], p: number, w: number): boolean {
  const b = samples[samples.length - 1], a = samples.find((s) => b && b.t - s.t <= 100) ?? samples[0];
  const speed = a && b && b.t - a.t > 0 ? (b.x - a.x) / (b.t - a.t) : 0;
  if (speed > 0.4) return true;
  if (speed < -0.4) return false;
  return way === "open" ? p > w / 3 : p > (w * 2) / 3;
}
