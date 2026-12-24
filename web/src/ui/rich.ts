// The room shows little by default, and more while you hold ⌥ (FUN-229: "maybe we should just show some
// minimal info, and show more rich info when user pressing `option` key"). Without it: your talk bar is whom you talk
// to, a block's tag its name. Holding ⌥ adds the rest: your name, the Tab hint and the buttons by your tag, a tag's
// project line, what it says it's doing and its z, the tray's count, the side chat's status line (body.rich, CSS).
// ⌥ is also how you type some characters (⌥e é, ⌥- –): in a text field, only a bare ⌥ held a moment shows it, and any
// key pressed with it, or a composition (注音, 日本語), puts it away. Out of a field ⌥ shows it at once, with the numbers
// on the blocks (⌥1 to ⌥9, ui/jump.ts).
import { speakAlt } from "./speech.ts";

let on = false, timer: ReturnType<typeof setTimeout> | undefined;
export const richOn = () => on;
export function setRich(v: boolean) {
  clearTimeout(timer);
  if (v === on) return;
  on = v;
  document.body.classList.toggle("rich", v);
}
const inField = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA");
};
addEventListener("keydown", (e) => {
  if (speakAlt(e)) return;                               // (right ⌥ held is speaking, where the room can hear: FUN-339)
  if (e.key === "Alt") {
    if (e.repeat || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
    if (inField(e)) { clearTimeout(timer); timer = setTimeout(() => setRich(true), 180); }
    else setRich(true);
    return;
  }
  // (⌥ with another key: a character, or ⌥1 to jump; in a field, the layer goes)
  if (inField(e) || e.isComposing) setRich(false);
}, true);
addEventListener("keyup", (e) => { if (e.key === "Alt" && !speakAlt(e)) setRich(false); }, true);
addEventListener("blur", () => setRich(false));
addEventListener("compositionstart", () => setRich(false), true);
