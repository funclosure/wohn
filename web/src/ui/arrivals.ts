// A new session arrives at the tray, and the person puts it on the desk (FUN-279; the person, 12-18: "when we adding new
// session on the table, how to always ask user to put it, so that they have the connection of there is a new session
// and where is it"). The block hops onto the tray's front edge (scene/blocks.ts); here, what goes with it:
// - a slip, "<name> is new: put it on your desk", with Put it there and Leave it in the tray (in full screen, one line);
// - one quiet chime as it comes, if the bell is on, never for one already waiting when the page opened;
// - a word for a screen reader as it comes and as it's set down.
// Put it there sends it to the outline the room suggests; it can be dragged anywhere instead, or tapped.
import { api, type Session } from "../api.ts";
import { el, toast } from "./common.ts";
import { host } from "./asks.ts";
import { arriveBell } from "../sound/bell.ts";
import { arrFocus, arrivalHooks, putArrival, flyToTray, notPlaced } from "../scene/blocks.ts";
import "./arrivals.css";

const slips = new Map<string, HTMLElement>();
let firstSeen = true;
const known = new Set<string>();

// (a screen reader hears it, politely, once)
const live = el("div", "sr-only");
live.setAttribute("aria-live", "polite");
document.body.append(live);
const say = (text: string) => { live.textContent = ""; requestAnimationFrame(() => { live.textContent = text; }); };

arrivalHooks.came = (s) => {
  if (firstSeen || known.has(s.key)) return;             // (already waiting when the page opened: no chime)
  arriveBell(s.name);
  say(`${s.name} is new. It waits at the tray: put it on your desk from its note at the bottom left.`);
};
arrivalHooks.landed = (s) => say(`${s.name} is on your desk.`);

/** to the spot suggested for it: it flies there, and the room keeps it */
export async function putItThere(key: string) {
  const at = putArrival(key);
  if (!at) return;
  try { await api.place(key, at); } catch (e) { notPlaced(key); toast(String((e as Error).message)); }
}
/** left in the tray, as any other there: it settles in, no longer new */
export async function leaveIt(key: string) {
  const going = flyToTray(key);
  try { await api.place(key, "tray"); } catch (e) { notPlaced(key); toast(String((e as Error).message)); return; }
  await going;
}

export function renderArrivals(sessions: Session[]) {
  const now = sessions.filter((s) => s.arriving && !s.place).sort((a, b) => a.arriving!.at - b.arriving!.at);
  const keys = new Set(now.map((s) => s.key));
  for (const [k, node] of slips) if (!keys.has(k)) { node.classList.remove("in"); slips.delete(k); if (arrFocus.slip === k) arrFocus.slip = null; setTimeout(() => node.remove(), 260); }
  now.forEach((s, i) => {
    let node = slips.get(s.key);
    if (!node) { node = make(s); slips.set(s.key, node); }
    node.style.order = String(-150 + i);                  // (over the links, under a new version's slip; oldest first)
    node.querySelector(".arr-name")!.textContent = s.name;
  });
  for (const s of now) known.add(s.key);
  firstSeen = false;
}

function make(s: Session): HTMLElement {
  const node = el("div", "ask shown arrival");
  node.setAttribute("role", "listitem");
  node.dataset.key = s.key;
  const row = el("div", "ask-row shown-row");
  // (one line: its name, "is new"; the buttons say the rest)
  const title = el("span", "shown-title arr-title");
  title.append(el("b", "arr-name", s.name), el("span", "arr-is", " is new"));
  const go = el("button", "go", "Put it there"), leave = el("button", "arr-leave", "Leave it in the tray");
  go.type = leave.type = "button";
  go.title = "On the desk, at the outline it shows (or drag the block anywhere)";
  go.setAttribute("aria-label", `Put ${s.name} on the desk, at the spot shown`);
  leave.setAttribute("aria-label", `Leave ${s.name} in the tray`);
  go.onclick = () => void putItThere(s.key);
  leave.onclick = () => void leaveIt(s.key);
  row.append(el("span", "shown-src s-new", "New"), title, leave, go);
  // (pointed at or chosen, its slip shows that block's outline on the desk, and its name)
  const mine = () => { arrFocus.slip = s.key; }, notMine = () => { if (arrFocus.slip === s.key) arrFocus.slip = null; };
  node.addEventListener("pointerenter", mine); node.addEventListener("pointerleave", () => { if (!node.contains(document.activeElement)) notMine(); });
  node.addEventListener("focusin", mine); node.addEventListener("focusout", (e) => { if (!node.contains(e.relatedTarget as Node | null)) notMine(); });
  node.append(row);
  host.append(node);
  host.hidden = false;
  requestAnimationFrame(() => node.classList.add("in"));
  return node;
}
