// A block's look, changed from its window (FUN-218): a tap on the small block in the header opens this card. Its felt
// colour (Wohn's palette, or any colour) and what its screen shows (a letter or two, or an emoji). Each change is kept
// in the room's folder at once, and the block on the desk changes with it.
import { api, type Session } from "../api.ts";
import { el, sessionOf } from "./common.ts";
import { PALETTE, MAIN_COLOR, ownColor, colorOf, markOf, hex } from "../scene/look.ts";

const card = el("div", "look-card"); card.hidden = true; card.setAttribute("role", "dialog");
document.body.append(card);
let key: string | null = null, markT: ReturnType<typeof setTimeout> | undefined;

const set = (look: { color?: string | null; mark?: string | null }) => { if (key) api.look(key, look).catch((e) => console.error("wohn: look:", e)); };

export const lookCardOpen = () => !card.hidden;
export function closeLookCard() { card.hidden = true; key = null; }
/** open (or close) the card for this session, under the element it was opened from */
export function toggleLookCard(s: Session, from: HTMLElement) {
  if (!card.hidden && key === s.key) { closeLookCard(); return; }
  key = s.key;
  draw(s);
  const r = from.getBoundingClientRect();
  card.style.left = `${Math.max(8, Math.min(r.left - 6, innerWidth - 252))}px`;
  card.style.top = `${r.bottom + 8}px`;
  card.hidden = false;
}
/** the session changed (its look came back from the server): the card shows it as it is now */
export function refreshLookCard() { const s = key ? sessionOf(key) : null; if (!s) { closeLookCard(); return; } if (!card.hidden) draw(s, true); }

function draw(s: Session, keepField = false) {
  const now = colorOf(s), own = ownColor(s);
  const colours = [...new Set([own, ...(s.main ? [MAIN_COLOR] : []), ...PALETTE])].slice(0, 13);
  const sw = el("div", "look-sw");
  for (const c of colours) {
    const b = el("button", c === now ? "on" : ""); b.type = "button"; b.style.setProperty("--c", hex(c));
    b.title = c === own ? "Wohn's own" : hex(c);
    b.onclick = () => set({ color: c === own ? null : hex(c) });
    sw.append(b);
  }
  const pick = el("label"); pick.title = "Any colour";
  const any = el("input"); any.type = "color"; any.value = hex(now);
  any.oninput = () => set({ color: any.value });
  pick.append(any); sw.append(pick);
  if (keepField && card.querySelector(".look-mark input") === document.activeElement) { card.querySelector(".look-sw")!.replaceWith(sw); return; }
  const mark = el("input"); mark.type = "text"; mark.spellcheck = false;
  mark.value = s.look?.mark ?? ""; mark.placeholder = s.main && !s.look?.mark ? "✳" : (markOf({ ...s, look: undefined }) ?? "");
  mark.oninput = () => {
    const v = [...new Intl.Segmenter().segment(mark.value.trim())].map((x) => x.segment).slice(0, 2).join("");
    clearTimeout(markT); markT = setTimeout(() => set({ mark: v || null }), 250);
  };
  mark.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape") closeLookCard(); };
  const row = el("div", "look-mark"); row.append(mark, el("span", "hint", "a letter or two, or an emoji"));
  const own2 = el("button", "", "Wohn's own"); own2.type = "button"; own2.onclick = () => { mark.value = ""; set({ color: null, mark: null }); };
  const done = el("button", "", "Done"); done.type = "button"; done.onclick = closeLookCard;
  const foot = el("div", "look-foot"); foot.append(own2, done);
  card.replaceChildren(el("h4", "", "Its colour"), sw, el("h4", "", "Its screen"), row, foot);
}
// (a tap elsewhere puts it away; Esc too, before it closes the window)
addEventListener("pointerdown", (e) => { if (!card.hidden && !card.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".w-head .mb")) closeLookCard(); }, true);
addEventListener("keydown", (e) => { if (!card.hidden && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closeLookCard(); } }, true);
