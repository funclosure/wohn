// One "a panel is open" for the whole page (FUN-229: "we got some overlapping issues here"): while the keys,
// ⌘K, your menu, the tray's list, a shelf card or a project's card is up, what floats over the room (the name tags,
// the bubbles, the side chat, the slips, your talk bar, the hints) steps out of its way, and the panel is solid paper.
// A panel says so by the class w-panel (or by being in the list below); open is simply: it shows. Looked at each frame.
const LIST = "#keys, .jump, #menu, .shelf-card, .pj-offer";
let was = false;
function look() {
  let open = false;
  for (const p of document.querySelectorAll<HTMLElement>(`.w-panel, ${LIST}`)) {
    if (p.hidden || p.classList.contains("closing") || !p.getClientRects().length) continue;
    open = true; break;
  }
  if (open !== was) { was = open; document.body.classList.toggle("panel-open", open); }
  requestAnimationFrame(look);
}
requestAnimationFrame(look);
export const panelOpen = () => was;
