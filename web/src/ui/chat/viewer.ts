// A picture, large: tap one in the chat (or in the talk column) and it opens over everything; a tap, Esc or ← → to
// move between the pictures of the same message. Esc here doesn't reach the window behind.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";

const box = el("div", "pv");
const img = el("img");
const count = el("div", "pv-n");
const closeB = el("button", "pv-x"); closeB.innerHTML = ICON.close; closeB.title = "Close (Esc)";
// (the previous and the next of the same message, FUN-275; also ← →)
const prevB = el("button", "pv-go pv-prev", "‹"), nextB = el("button", "pv-go pv-next", "›");
prevB.title = "Previous (←)"; nextB.title = "Next (→)";
prevB.onclick = (e) => { e.stopPropagation(); step(-1); };
nextB.onclick = (e) => { e.stopPropagation(); step(1); };
box.append(img, count, closeB, prevB, nextB);
const step = (d: number) => { at = (at + d + list.length) % list.length; show(); };
/** its file's name, for a picture met in a conversation (/api/picture?path=) */
const nameOf = (u: string) => { try { return (new URL(u, location.href).searchParams.get("path") ?? "").split("/").pop() ?? ""; } catch { return ""; } };
document.body.append(box);
let list: string[] = [], at = 0;

export const viewerOpen = () => box.classList.contains("on");
export function openViewer(urls: string[], i = 0) {
  list = urls; at = i; show();
  box.classList.add("on");
}
function show() {
  img.src = list[at];
  const n = nameOf(list[at]);
  count.textContent = [n, list.length > 1 ? `${at + 1} / ${list.length}` : ""].filter(Boolean).join(" · ");
  prevB.hidden = nextB.hidden = list.length < 2;
}
function close() { box.classList.remove("on"); img.removeAttribute("src"); }
box.onclick = (e) => { if (e.target !== img || list.length < 2) close(); else { at = (at + 1) % list.length; show(); } };
addEventListener("keydown", (e) => {
  if (!viewerOpen()) return;
  if (e.key === "Escape") close();
  else if (e.key === "ArrowRight" && list.length > 1) { at = (at + 1) % list.length; show(); }
  else if (e.key === "ArrowLeft" && list.length > 1) { at = (at - 1 + list.length) % list.length; show(); }
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
