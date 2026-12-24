// Dressing the room (FUN-176, 12-13: "I want some flexibiliy like that"), as Wayside's owner dresses the shop
// (its ideation 79 and 130): D, or "Dress the room" in your menu. The room is where it happens, not a panel beside it:
// every part that can change wears a small mark; point at one and it names itself; click, and a card beside it has what
// it can be, each choice drawn as the thing itself. Ready-made looks along the foot, one click to dress it all. It's
// one person's room, so a pick shows at once and is kept (~/.wohn/world.json): no "try, then put it up".
import "./dress.css";
import { api } from "../api.ts";
import { el, state, toast } from "./common.ts";
import { KIT, SLOT_NAMES, LOOK_IDS, LOOK_NAMES, choiceName, designOf, isLook, dress as dressed, type Design, type Slot } from "../design.ts";
import { dressRoom, dressNow, marks, type Marked } from "../scene/dressing.ts";
import { picOf, lookGlyph } from "./dress-pics.ts";

const layer = el("div", "dress-marks"), card = el("div", "dress-card"), foot = el("div", "dress-foot");
layer.hidden = card.hidden = foot.hidden = true;
card.setAttribute("role", "dialog");
document.body.append(layer, card, foot);
const looks = el("div", "dress-looks"), hint = el("div", "dress-hint");
const close = el("button", "dress-x", "×"); close.type = "button"; close.title = "Done (D or Esc)"; close.ariaLabel = "Done";
close.onclick = () => toggleDress(false);
const how = el("span", "");
how.append(el("span", "say-mouse", "Point at"), el("span", "say-touch", "Tap"), " anything to change it.");   // (FUN-320)
hint.append(how, el("span", "dress-cli", "Or ask Claude: wohn dress"), close);
foot.append(looks, hint);

let open = false, slot: Marked | null = null, frame = 0;
const marksBy = new Map<Marked, HTMLButtonElement>();
export const dressOpen = () => open;
export function toggleDress(on = !open) {
  open = on;
  layer.hidden = foot.hidden = !on;
  if (!on) shut();
  document.body.classList.toggle("dressing", on);
  if (on) { frame = 0; renderDress(); }
}
/** Esc: the card first, then dressing */
export function escDress() { if (slot) shut(); else toggleDress(false); }
function shut() { slot = null; card.hidden = true; for (const b of marksBy.values()) b.classList.remove("on"); }

// what the room shows: the server's, or the pick just made until the server has it
let mine: Design | null = null;
const design = () => mine ?? designOf(state.room?.dress);
/** the room pushed a design: put it on */
export function renderDress() {
  const d = designOf(state.room?.dress);
  if (mine && SLOTS_SAME(mine, d)) mine = null;
  dressRoom(design());
  if (!open) return;
  drawLooks();
  if (slot) drawCard(slot);
}
const SLOTS_SAME = (a: Design, b: Design) => (Object.keys(KIT) as Slot[]).every((s) => a[s] === b[s]);

async function pick(ask: Record<string, string>) {
  const { design: d } = dressed(design(), ask);
  mine = d; dressRoom(d); drawLooks(); if (slot) drawCard(slot);
  try { await api.dress(ask); }
  catch (e) { mine = null; dressRoom(designOf(state.room?.dress)); toast(String((e as Error).message)); renderDress(); }
}

function drawLooks() {
  const d = design();
  looks.replaceChildren(...LOOK_IDS.map((id) => {
    const b = el("button", "dress-look" + (isLook(d, id) ? " on" : ""));
    b.type = "button"; b.title = `Dress the room as ${LOOK_NAMES[id]}`;
    const pic = el("span", "dress-look-pic"); pic.innerHTML = lookGlyph({ ...d, ...lookOfId(id) });
    b.append(pic, el("span", "dress-look-name", LOOK_NAMES[id]));
    b.onclick = () => pick({ look: id });
    return b;
  }));
}
const lookOfId = (id: string) => dressed(null, { look: id }).design;

// ---------- the card: what a part can be ----------
function row(s: Slot, d: Design) {
  const r = el("div", "dress-row" + (s === "plate" || s === "art" ? " wide" : ""));
  for (const c of Object.keys(KIT[s])) {
    const b = el("button", "dress-choice" + (d[s] === c ? " on" : ""));
    b.type = "button";
    const img = el("img"); img.alt = ""; img.src = picOf(s, c, d);
    b.append(img, el("span", "", choiceName(s, c)));
    b.onclick = () => pick({ [s]: c });
    r.append(b);
  }
  return r;
}
function drawCard(s: Marked) {
  const d = design();
  const parts: HTMLElement[] = [el("div", "dress-title", SLOT_NAMES[s]), row(s, d)];
  if (s === "lamp" || s === "floorlamp") parts.push(el("div", "dress-title sub", SLOT_NAMES.glow), row("glow", d));
  card.replaceChildren(...parts);
  card.hidden = false;
  place();
}
function place() {
  const b = slot && marksBy.get(slot);
  if (!b || b.hidden) return;
  const r = b.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, footTop = foot.getBoundingClientRect().top;
  let x = r.right + 14, y = r.top - h / 2;
  if (x + w > innerWidth - 12) x = r.left - 14 - w;
  if (x < 12) x = Math.max(12, Math.min(innerWidth - w - 12, r.left - w / 2));
  y = Math.max(12, Math.min(footTop - h - 10, y));
  card.style.left = `${Math.round(x)}px`; card.style.top = `${Math.round(y)}px`;
}

// ---------- the marks, each frame: placed over their parts; what's in the way looked at now and then ----------
export function stepDress() {
  if (!open) return;
  const at = marks(frame++ % 12 === 0, foot.getBoundingClientRect());   // (not under the looks)
  const seen = new Set<Marked>();
  for (const m of at) {
    seen.add(m.slot);
    let b = marksBy.get(m.slot);
    if (!b) {
      b = el("button", "dress-mark");
      b.type = "button"; b.title = SLOT_NAMES[m.slot]; b.ariaLabel = SLOT_NAMES[m.slot];
      b.append(el("span", "dress-mark-name", SLOT_NAMES[m.slot]));
      const s = m.slot;
      b.onclick = (e) => { e.stopPropagation(); if (slot === s) { shut(); return; } shut(); slot = s; b!.classList.add("on"); drawCard(s); };
      marksBy.set(m.slot, b); layer.append(b);
    }
    b.hidden = false;
    b.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
  }
  for (const [s, b] of marksBy) if (!seen.has(s)) { b.hidden = true; if (slot === s) shut(); }
  if (slot) place();
}
// a tap on the room (not on a mark, the card or the foot) puts the card away
addEventListener("pointerdown", (e) => {
  if (!open || !slot) return;
  const t = e.target as Node;
  if (card.contains(t) || foot.contains(t) || layer.contains(t)) return;
  shut();
}, true);
export { dressNow };
