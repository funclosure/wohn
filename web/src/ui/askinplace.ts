// A question asked where you tapped (FUN-229: "the back to tray need a confirmation"): the button turns into
// "Back to the tray?" with Yes and Cancel, in its place, no dialog. Only Yes goes ahead (FUN-278): a tap on it, or Enter
// or Space while it has the focus (it has it when asked). Cancel, Esc, Enter on Cancel, a tap anywhere else (the
// question's words too), or 4 s with nothing, and the button is back as it was.
import { meaning } from "./meant.ts";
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
  box.addEventListener("click", (e) => {
    e.stopPropagation(); e.preventDefault();
    const t = e.target as Node, m = meaning({ tap: ok.contains(t) ? "yes" : no.contains(t) ? "no" : q.contains(t) ? "words" : "box" });
    if (m === "yes") go(); else if (m === "no") closeAsk();
  });
  const away = (e: PointerEvent) => { if (!box.contains(e.target as Node)) closeAsk(); };
  const keys = (e: KeyboardEvent) => {
    if (!box.isConnected) { closeAsk(); return; }
    const m = meaning({ key: e.key, focus: document.activeElement === ok ? "yes" : document.activeElement === no ? "no" : "other" });
    if (!m) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (m === "yes") go(); else closeAsk();                         // (only Yes is yes)
  };
  const timer = window.setTimeout(closeAsk, 4000);
  addEventListener("pointerdown", away, true); addEventListener("keydown", keys, true);
  anchor.after(box); anchor.hidden = true;
  ok.focus({ preventScroll: true });
  open = { box, anchor, off: () => { clearTimeout(timer); removeEventListener("pointerdown", away, true); removeEventListener("keydown", keys, true); } };
}
export function closeAsk() {
  if (!open) return;
  const o = open; open = null;
  o.off(); o.box.remove(); o.anchor.hidden = false;
}
