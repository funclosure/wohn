// A question asked where you tapped (FUN-229: "the back to tray need a confirmation"): the button turns into
// "Back to the tray?" with Yes and Cancel, in its place, no dialog. Enter, Yes, or a tap on the question again goes
// ahead; Esc, Cancel, a tap anywhere else, or 4 s with nothing, and the button is back as it was.
import { el } from "./common.ts";

let open: { box: HTMLElement; anchor: HTMLElement; off: () => void } | null = null;
export const askingInPlace = () => !!open?.box.isConnected;

export function askInPlace(anchor: HTMLElement, question: string, yes: () => void) {
  closeAsk();
  const box = el(anchor.tagName === "BUTTON" ? "div" : "span", "ask-inplace");
  const q = el("span", "aip-q", question), ok = el("span", "aip-yes", "Yes"), no = el("span", "aip-no", "Cancel");
  for (const b of [ok, no]) { b.setAttribute("role", "button"); b.tabIndex = 0; }
  box.append(q, ok, no);
  const go = () => { closeAsk(); yes(); };
  box.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); if (e.target === no) closeAsk(); else go(); });
  const away = (e: PointerEvent) => { if (!box.contains(e.target as Node)) closeAsk(); };
  const keys = (e: KeyboardEvent) => {
    if (!box.isConnected) { closeAsk(); return; }
    if (e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); go(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeAsk(); }
  };
  const timer = window.setTimeout(closeAsk, 4000);
  addEventListener("pointerdown", away, true); addEventListener("keydown", keys, true);
  anchor.after(box); anchor.hidden = true;
  open = { box, anchor, off: () => { clearTimeout(timer); removeEventListener("pointerdown", away, true); removeEventListener("keydown", keys, true); } };
}
export function closeAsk() {
  if (!open) return;
  const o = open; open = null;
  o.off(); o.box.remove(); o.anchor.hidden = false;
}
