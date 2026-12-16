// Read a book (FUN-202, on the sofa: "when sitting, can we pick up a book to read"). R, or "Read a book" in
// your menu: a quick pick from the books on your shelf; you go and take it down, and read it on the sofa. With no
// books up yet, it says so and opens the shelf up close, to put one up. The picking is in the look of ⌘K's list.
import "./jump.css";
import "./read.css";
import { el, state, toast } from "./common.ts";
import { colourOfName } from "../scene/blocks.ts";
import type { Book } from "../api.ts";

let readFn: (id: string) => void = () => {}, shelfFn = () => {};
/** what reading a book does (main.ts: you go for it), and opening the shelf up close (books.ts imports this file) */
export function onRead(f: (id: string) => void, shelf: () => void) { readFn = f; shelfFn = shelf; }
export function readBook(id: string) { pick.hidden = true; readFn(id); }

const pick = el("div", "jump read-pick"); pick.hidden = true;
pick.setAttribute("role", "dialog"); pick.setAttribute("aria-label", "Read a book");
const rows = el("div", "jump-rows"); rows.setAttribute("role", "listbox");
pick.append(el("div", "read-head", "Read a book"), rows, el("div", "jump-foot", "↑↓ to choose · ↵ to read it on the sofa · Esc closes"));
document.body.append(pick);
let sel = 0, list: Book[] = [];
export const readPickOpen = () => !pick.hidden;
export function toggleReadPick(open = pick.hidden) {
  if (!open) { pick.hidden = true; return; }
  list = state.room?.books ?? [];
  if (!list.length) { toast("No books on your shelf yet: put one up first."); shelfFn(); return; }
  sel = 0; draw(); pick.hidden = false;
}
function draw() {
  rows.replaceChildren(...list.map((b, i) => {
    const r = el("div", "jump-row" + (i === sel ? " on" : "")); r.setAttribute("role", "option"); r.setAttribute("aria-selected", String(i === sel));
    const cv = el("span", "read-cover");
    if (b.cover) { const im = el("img"); im.alt = ""; im.src = `/api/cover/${b.cover}`; cv.append(im); }
    else cv.style.background = "#" + colourOfName(b.title).toString(16).padStart(6, "0");
    const words = el("span", "jump-words");
    words.append(el("b", "", b.title), el("span", "jump-cwd", b.author || ""));
    r.append(cv, words);
    if (i < 9) r.append(el("span", "jump-where", String(i + 1)));
    r.onclick = () => readBook(b.id);
    r.onpointerenter = () => { if (sel !== i) { sel = i; draw(); } };
    return r;
  }));
}
addEventListener("keydown", (e) => {
  if (pick.hidden) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length; draw(); rows.children[sel]?.scrollIntoView({ block: "nearest" }); }
  else if (e.key === "Enter") { e.preventDefault(); if (list[sel]) readBook(list[sel].id); }
  else if (/^[1-9]$/.test(e.key) && list[+e.key - 1]) { e.preventDefault(); readBook(list[+e.key - 1].id); }
  else return;
  e.stopImmediatePropagation();
}, true);
addEventListener("pointerdown", (e) => { if (!pick.hidden && !pick.contains(e.target as Node)) pick.hidden = true; }, true);
