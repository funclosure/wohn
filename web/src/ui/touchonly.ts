// A touch screen with no keyboard (FUN-320: on his iPhone the pill said "/ talk" and "? keys", a reply's card "Read all
// F": without a keyboard those letters mean nothing). While nothing says there's a keyboard, the page is marked
// touch-only (html.touch-only): no key letters anywhere, "Talk" a plain button a thumb can hit, no "keys". A keyboard
// brought to it (an iPad's, say) brings them back at its first key: a key pressed outside a field (the on-screen
// keyboard only types into one), or one it hasn't got (⌘, Ctrl, ⌥, Tab, Esc, the arrows).
const root = document.documentElement;
const touchFirst = matchMedia("(pointer: coarse)").matches && matchMedia("(hover: none)").matches;
if (touchFirst) root.classList.add("touch-only");
const OFF_SCREEN_KEYS = new Set(["Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Meta", "Control", "Alt"]);
addEventListener("keydown", (e) => {
  if (!root.classList.contains("touch-only")) return;
  // (a key the page sends itself isn't a keyboard: Talk is pressed as a "/", and that brought the letters back, FUN-326)
  if (!e.isTrusted) return;
  const t = e.target as HTMLElement | null, inField = !!t?.closest?.("input, textarea, select, [contenteditable]");
  if (!inField || e.metaKey || e.ctrlKey || e.altKey || OFF_SCREEN_KEYS.has(e.key)) root.classList.remove("touch-only");
}, true);
