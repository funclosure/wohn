// Whether a key or a tap was meant as an answer (FUN-278: no accidental answers). Kept apart, with no imports, so a
// test can give it a stand-in page.
//
// A slip's digits count only while it can be seen and nothing is over it (a digit meant for the whiteboard, snap or
// zen never answers a question): the thing at the middle of its open panel is the slip itself.
interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number; readonly right: number; readonly bottom: number }
/** (in plain shapes, not the page's own types: a test gives it a stand-in page) */
export function slipOnTop(el: { readonly hidden: unknown; readonly isConnected: boolean; getBoundingClientRect(): Box; contains(n: any): boolean }): boolean {
  const g = globalThis as any, w: number = g.innerWidth, h: number = g.innerHeight;
  if (el.hidden || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= h || r.left >= w) return false;
  const x = Math.min(w - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(h - 1, Math.max(0, r.top + Math.min(r.height / 2, 40)));
  const at = g.document.elementFromPoint(x, y);
  return !!at && el.contains(at);
}
/** what a tap or a key means (FUN-278): "yes" only from Yes itself; "no" from Cancel, Esc, or Enter anywhere but on Yes */
export function meaning(e: { tap: "yes" | "no" | "words" | "box" } | { key: string; focus: "yes" | "no" | "other" }): "yes" | "no" | null {
  if ("tap" in e) return e.tap === "yes" ? "yes" : e.tap === "no" ? "no" : null;
  if (e.key === "Escape") return "no";
  if (e.key === "Enter") return e.focus === "yes" ? "yes" : "no";
  if (e.key === " " && e.focus !== "other") return e.focus;
  return null;
}
