// A picture, large: tap one in the chat (or in the talk column) and it opens over everything; a tap, Esc or ← → to
// move between the pictures of the same message. Esc here doesn't reach the window behind.
// Also what a session shows you (FUN-289: "I should be able to just preview it"): a picture or a video from a slip at
// the bottom left, or from its card in the chat, opens here and not in a new tab. Its title shows under it, with
// Download and Open in a tab; a video plays. Closing gives the keyboard back to where it was.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";

/** one thing to show: a picture by its address, or with a title, a video, a download and a tab of its own */
export interface ViewItem { url: string; title?: string; video?: boolean; download?: string; tab?: boolean }
export interface ViewHooks { seen?: (i: number) => void; closed?: () => void }

const box = el("div", "pv");
box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Picture"); box.tabIndex = -1;
const img = el("img");
const vid = el("video") as HTMLVideoElement;
vid.controls = true; vid.playsInline = true;
const foot = el("div", "pv-foot");
const count = el("div", "pv-n");
const dl = el("a", "pv-act", "Download") as HTMLAnchorElement;
const tab = el("a", "pv-act", "Open in a tab") as HTMLAnchorElement;
tab.target = "_blank"; tab.rel = "noopener";
foot.append(count, dl, tab);
const closeB = el("button", "pv-x"); closeB.innerHTML = ICON.close; closeB.title = "Close (Esc)"; closeB.ariaLabel = "Close";
// (the previous and the next of the same message, FUN-275; also ← →)
const prevB = el("button", "pv-go pv-prev", "‹"), nextB = el("button", "pv-go pv-next", "›");
prevB.title = "Previous (←)"; nextB.title = "Next (→)"; prevB.ariaLabel = "Previous"; nextB.ariaLabel = "Next";
prevB.onclick = (e) => { e.stopPropagation(); step(-1); };
nextB.onclick = (e) => { e.stopPropagation(); step(1); };
closeB.onclick = (e) => { e.stopPropagation(); close(); };
for (const a of [dl, tab]) a.onclick = (e) => e.stopPropagation();
box.append(img, vid, foot, closeB, prevB, nextB);
const step = (d: number) => { at = (at + d + list.length) % list.length; show(); };
/** its file's name, for a picture met in a conversation (/api/picture?path=) */
const nameOf = (u: string) => { try { return (new URL(u, location.href).searchParams.get("path") ?? "").split("/").pop() ?? ""; } catch { return ""; } };
document.body.append(box);
let list: ViewItem[] = [], at = 0, hooks: ViewHooks = {}, back: HTMLElement | null = null;

export const viewerOpen = () => box.classList.contains("on");
export function openViewer(items: (string | ViewItem)[], i = 0, h: ViewHooks = {}) {
  if (viewerOpen()) close();
  list = items.map((x) => (typeof x === "string" ? { url: x } : x)); at = i; hooks = h;
  back = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  show();
  box.classList.add("on");
  box.focus({ preventScroll: true });                    // (the keyboard here: Tab reaches Close, Download, Open in a tab)
}
function show() {
  const x = list[at];
  vid.pause();
  if (x.video) { img.hidden = true; img.removeAttribute("src"); vid.hidden = false; vid.src = x.url; void vid.play().catch(() => {}); }
  else { vid.hidden = true; vid.removeAttribute("src"); vid.load(); img.hidden = false; img.src = x.url; img.alt = x.title ?? nameOf(x.url); }
  const n = x.title ?? nameOf(x.url);
  count.textContent = [n, list.length > 1 ? `${at + 1} / ${list.length}` : ""].filter(Boolean).join(" · ");
  dl.hidden = !x.download; if (x.download) { dl.href = x.download; dl.download = decodeURIComponent(x.url.split("/").pop() || "file"); }
  tab.hidden = !x.tab; if (x.tab) tab.href = x.url;
  box.setAttribute("aria-label", n || (x.video ? "Video" : "Picture"));
  prevB.hidden = nextB.hidden = list.length < 2;
  hooks.seen?.(at);
}
function close() {
  box.classList.remove("on"); img.removeAttribute("src"); vid.pause(); vid.removeAttribute("src"); vid.load();
  const h = hooks; hooks = {};
  if (back?.isConnected) back.focus({ preventScroll: true });
  back = null;
  h.closed?.();
}
box.onclick = (e) => {
  if (e.target === vid || foot.contains(e.target as Node)) return;
  if (e.target !== img || list.length < 2) close(); else step(1);
};
addEventListener("keydown", (e) => {
  if (!viewerOpen()) return;
  if (e.key === "Escape") close();
  else if (e.key === "ArrowRight" && list.length > 1) step(1);
  else if (e.key === "ArrowLeft" && list.length > 1) step(-1);
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
