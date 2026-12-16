// A session's block, small, as it sits on the desk (FUN-218: "when I'm seeing this conversation, I want to see
// the device representation as well, so that mentally, I know which is which"): its felt, its screen's mark, its light.
// In its window's header (a tap there changes its look) and beside its replies.
import { messaged, type Session } from "../api.ts";
import { el } from "./common.ts";
import { colorOf, hex } from "../scene/look.ts";
import "./miniblock.css";

// (small: the ring centred and filling most of the screen, the dot sitting on top of it; drawn on whole pixels of a
// 20×16 screen so it stays crisp at 1× and 2×: FUN-229: "here also", the ring small and low, the dot a speck)
const RING = `<svg class="mb-rd" viewBox="0 0 20 16" aria-hidden="true" shape-rendering="geometricPrecision"><circle cx="10" cy="9" r="4.6" fill="none" stroke="currentColor" stroke-width="2.4"/><circle class="mb-dot" cx="10" cy="4.4" r="2.2"/></svg>`;
function deeper(c: string) {
  const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return light > 0.68 ? `color-mix(in srgb, ${c} ${Math.round(100 - (light - 0.5) * 110)}%, #3a2a1a)` : c;
}
/** draw s into a mini block (made with miniBlock), as it is now */
export function drawMini(m: HTMLElement, s: Session | null) {
  // (its screen as the big one's: the ring and the dot, or a mark the session chose. Not its folder's first letter, which
  // became "D" for one gone into a worktree called design: FUN-221)
  const c = s ? hex(colorOf(s)) : "#c9c2b6", mark = s ? (s.look?.mark || null) : "·";
  m.style.setProperty("--felt", c);
  m.className = `mb ${m.dataset.size ?? ""} ${s?.status ?? "gone"}${s?.main ? " main" : ""}${s && messaged(s) ? " pane" : ""}`;
  const scr = m.querySelector(".mb-scr") as HTMLElement;
  // (the room's agent: its ring and dot, as on its screen on the desk; 12-15)
  if (mark === null) { if (scr.dataset.m !== "\u0000") { scr.innerHTML = RING; scr.dataset.m = "\u0000"; } }
  else if (scr.dataset.m !== mark) { scr.textContent = mark; scr.dataset.m = mark; scr.classList.toggle("two", [...mark].length > 1); }
  // (a pale felt, as Wohn's cream: its ring a deeper shade of it, so it reads on the white screen)
  scr.style.color = mark === null ? deeper(c) : c;
}
export function miniBlock(s: Session | null, size: "s" | "m" = "m", tag: "span" | "button" = "span") {
  const m = el(tag, "mb");
  m.dataset.size = size;
  m.append(el("i", "mb-light"), el("span", "mb-scr"));
  drawMini(m, s);
  return m;
}
