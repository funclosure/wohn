// At the shelf (FUN-214, 12-14: "book and project should take out and flip, and I need to have a camera angle
// that either free or go closer to shelf"). B, a tap on the shelf, or "The shelf" in your menu brings the camera up close
// (scene/views.ts lookAtShelf), the spines readable; a drag looks round, the wheel comes closer. A tap on a book or a
// plate takes it out and turns it to face you (scene/shelf.ts takeOut), its card beside it: a book's cover, then on
// another tap its back, then back on the shelf; a plate's face, then back. Esc puts it back, then comes away. A bar at
// the top says where you are, and adds to the shelf (the card over the room's forms).
import * as THREE from "three";
import { lookAtShelf, shelfView } from "../scene/views.ts";
import { takeOut, takenOut, shelfLook } from "../scene/shelf.ts";
import { openBook, closeBook, openUpTo, toggleUp } from "./books.ts";
import { openShelf, closeShelf } from "./shelf.ts";
import { el } from "./common.ts";

const v = new THREE.Vector3();
const aim = () => { const l = shelfLook(v); lookAtShelf(true, l.at, l.face, l.d, l.w); };

// the bar at the top while you're at the shelf
const bar = el("div", "at-shelf"); bar.hidden = true;
bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "At the shelf");
const btn = (label: string, go: () => void, cls = "") => { const b = el("button", "as-btn" + (cls ? " " + cls : ""), label); b.type = "button"; b.onclick = (e) => { e.stopPropagation(); go(); }; return b; };
// (on a narrow screen, FUN-324: The shelf · Add · Done, the three ways to add behind Add, and no Esc)
const adds = el("span", "as-adds");
const more = (on = !bar.classList.contains("more")) => { bar.classList.toggle("more", on); addB.setAttribute("aria-expanded", String(on)); };
adds.append(
  btn("+ Add a book", () => { more(false); openUpTo("book"); }),
  btn("+ Add a project", () => { more(false); openUpTo("project"); }),
  btn("All of it", () => { more(false); openUpTo("shelf"); }),
);
const addB = btn("Add", () => more(), "as-add");
addB.setAttribute("aria-expanded", "false");
bar.append(
  el("b", "as-where", "The shelf"),
  adds, addB,
  btn("Done", () => { more(false); goShelf(false); }, "as-done"),
  el("kbd", "as-kbd", "Esc"),
);
document.body.append(bar);

/** whether you're at the shelf, up close */
export const atShelf = () => shelfView();
/** go up close to the shelf, or come away (it puts back what you took out) */
export function goShelf(on = !shelfView()) {
  if (!on) { takeOut(null); closeBook(); closeShelf(); toggleUp(false); lookAtShelf(false); bar.hidden = true; bar.classList.remove("more"); return; }
  aim(); bar.hidden = false;
}
// its card, on the right of what's held (held a little left of the middle, so there's room for it)
const cardAt = () => ({ x: Math.round(innerWidth * 0.5 + 24), y: Math.round(innerHeight * 0.5) });
/** a tap on a book or a plate: take it out; tapped again, turn it round (a book) or put it back */
export function tapOnShelf(kind: "book" | "plate", id: string) {
  const t = takenOut(), plate = kind === "plate";
  if (t && t.id === id && t.plate === plate) {
    if (!plate && !t.back) { takeOut({ id, plate, back: true }); const at = cardAt(); openBook(id, at.x, at.y); return; }
    putBack(); return;
  }
  closeBook(); closeShelf();
  takeOut({ id, plate }); aim(); bar.hidden = false;
  const at = cardAt();
  if (plate) openShelf(id, at.x, at.y); else openBook(id, at.x, at.y);
}
/** put back what's out (staying at the shelf) */
export function putBack() { takeOut(null); closeBook(); closeShelf(); if (shelfView()) aim(); }
/** Esc at the shelf: what's out goes back, then you come away; false when you weren't there */
export function escShelf(): boolean {
  if (takenOut()) { putBack(); return true; }
  if (shelfView()) { goShelf(false); return true; }
  return false;
}
