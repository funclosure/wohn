// Zen (FUN-183, 12-13: "`command + .` to enter zen mode", then "lets build zen"): ⌘. hides what's laid over
// the room on its own (your menu button, the name tags, what was said, the sky button, the slips, the reply cards,
// the keys hint) and leaves the room. ⌘. again, or Esc, brings it all back. What you open yourself still opens (your
// menu with E, talking with /, a session, the board). What needs you still gets through: the bell rings as ever, the
// block's button blinks amber on the desk, and a small mark at the bottom left counts what waits; a click on it
// brings everything back. Z does the same as ⌘., in case a browser keeps ⌘. for itself. Kept across reloads.
import "./zen.css";
import { el, state, toast } from "./common.ts";
import { stateOf } from "../scene/blocks.ts";
import { dressOpen, toggleDress } from "./dress.ts";

const KEY = "wohn.zen";
// (a phone has no ⌘. or Esc, FUN-335: there a tap on an empty part of the room brings everything back, the line says
// so, and the mark at the bottom left is always there while Zen is on, quiet when nothing waits)
const touch = matchMedia("(hover: none) and (pointer: coarse)");
const mark = el("button", "zen-mark");
mark.type = "button"; mark.hidden = true; mark.title = "Show everything again (⌘.)";
mark.onclick = () => toggleZen(false);
document.body.append(mark);
touch.addEventListener("change", () => renderZen());

let on = false;
try { on = localStorage.getItem(KEY) === "1"; } catch {}
document.body.classList.toggle("zen", on);
export const zenOn = () => on;
/** a tap with a finger on nothing in the room: out of Zen (FUN-335); false when it wasn't in Zen */
export function zenTap(): boolean { if (!on) return false; toggleZen(false); return true; }
export function toggleZen(want = !on) {
  if (want === on) return;
  on = want;
  document.body.classList.toggle("zen", on);
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
  if (on) { if (dressOpen()) toggleDress(false); toast(touch.matches ? "Zen. Tap the room to bring everything back" : "Zen. ⌘. or Esc to bring everything back"); }
  renderZen();
}
/** what waits on you, counted, while everything else is hidden */
export function renderZen() {
  const r = state.room;
  const n = (r?.sessions.filter((s) => stateOf(s) === "waiting").length ?? 0) + (r?.trusts?.length ?? 0);
  mark.hidden = !on || (!n && !touch.matches);
  mark.classList.toggle("quiet", !n);
  mark.title = touch.matches ? "Show everything again" : "Show everything again (⌘.)";
  mark.replaceChildren(...(n ? [el("i"), el("span", "", `${n} waiting for you`)] : [el("span", "", "Show all")]));
}
/** ⌘. (Ctrl+. elsewhere), by the key's place too (an input method may change what . types) */
export const isZenKey = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === "." || e.code === "Period");
