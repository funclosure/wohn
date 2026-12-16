// The shelf up close, and the person's books (FUN-192, 12-13: "the book shelf no need to be filled up, I will put the
// books I want to add, also the projects, so we need to have a way to add it, for adding books, you migjt be able to
// check how wayside cafe support it").
//
// As Wayside's bookshelf (its ideation 77, 84, 93, 123):
// - B (or "The shelf" in your menu) opens it up close, in the middle: his books as drawn spines, each in its cover's
//   colour, and pointed at, it turns to its cover; a click opens it. Under them, the apps and projects. A + puts one up.
// - A book goes up by its ISBN first: typed, it is looked up on Open Library (through Wohn's server), and its title, who
//   wrote it and that edition's cover fill in. What happened is said right under the field (where to find one, a digit
//   off, looking, found, not known, no answer with Try again). Not known, or no ISBN: typed in by hand, the cover found
//   by its title. A line on why, and a link, if he likes.
// - A book's card: its cover, title, who wrote it, his line, More on Goodreads (that edition, by its ISBN; else a
//   search), his link, and Take it down.
// - An app or project goes up from the folders in ~/Workspace/Projects not on the shelf yet: pick one, its name and
//   what it is filled in, both to change.
// In the room, a book is pointed at for its title and opened with a tap, as the plates are (scene/shelf.ts).
import "./books.css";
import { el, state, toast } from "./common.ts";
import { api, type Book, type Found, type ShelfItem } from "../api.ts";
import { colourOfName } from "../scene/blocks.ts";
import { isbnOf, isbnTyped, cleanLink, goodreads } from "../isbn.ts";
import { openShelf, closeShelf } from "./shelf.ts";
import { readBook } from "./read.ts";

const books = () => state.room?.books ?? [];
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
const coverUrl = (b: { cover?: number | null }) => (b.cover ? `/api/cover/${b.cover}` : "");

// ---------- a cover's colour, for its spine (its pixels averaged, as the room's spines are) ----------
const colours = new Map<number, string>();
function spineColour(b: Book, then: (c: string) => void): string {
  const fallback = hex(colourOfName(b.title));
  if (!b.cover) return fallback;
  const hit = colours.get(b.cover);
  if (hit) return hit;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = c.height = 12;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, 12, 12);
    let r = 0, g = 0, bl = 0;
    try { const d = x.getImageData(0, 0, 12, 12).data; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; } } catch { return; }
    const k = (v: number) => Math.round((v / 144) * 0.88);
    const col = `rgb(${k(r)}, ${k(g)}, ${k(bl)})`;
    colours.set(b.cover!, col); then(col);
  };
  img.src = coverUrl(b);
  return fallback;
}
const isLight = (css: string) => {
  const m = css.match(/\d+/g)?.map(Number);
  const [r, g, b] = m && css.startsWith("rgb") ? m : [parseInt(css.slice(1, 3), 16), parseInt(css.slice(3, 5), 16), parseInt(css.slice(5, 7), 16)];
  return r * 0.3 + g * 0.59 + b * 0.11 > 140;
};

// ---------- the book's name by the pointer, in the room ----------
const tip = el("div", "shelf-tip book-tip"); tip.hidden = true;
document.body.append(tip);
export function pointAtBookTip(id: string | null, x = 0, y = 0) {
  const b = books().find((v) => v.id === id);
  if (!b || !card.hidden) { tip.hidden = true; return; }
  tip.replaceChildren(el("b", "", b.title), ...(b.author ? [el("span", "", " · " + b.author)] : []));
  tip.hidden = false;
  tip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 16)}px)`;
}

// ---------- a book's card ----------
const card = el("div", "book-card"); card.hidden = true;
card.setAttribute("role", "dialog");
document.body.append(card);
let cardFor: string | null = null, cardAt: { x: number; y: number } | null = null, downAsk = false;
export const bookOpen = () => !card.hidden;
export function closeBook() { card.hidden = true; cardFor = null; downAsk = false; }
/** its card, by where it was tapped (or in the middle, over the shelf up close) */
export function openBook(id: string, x?: number, y?: number) {
  tip.hidden = true; closeShelf();
  cardFor = id; cardAt = x === undefined ? null : { x, y: y ?? 0 }; downAsk = false;
  drawBook();
}
function drawBook() {
  const b = books().find((v) => v.id === cardFor);
  if (!b) { closeBook(); return; }
  card.setAttribute("aria-label", b.title);
  const cv = el("div", "book-cover");
  if (b.cover) { const im = el("img"); im.alt = ""; im.src = coverUrl(b); cv.append(im); }
  else { cv.style.background = hex(colourOfName(b.title)); cv.append(el("span", "", b.title)); }
  const words = el("div", "book-words");
  words.append(el("b", "book-title", b.title));
  if (b.author) words.append(el("span", "book-author", b.author));
  if (b.line) words.append(el("p", "book-line", b.line));
  const links = el("div", "book-links");
  const gr = el("a", "book-link", "More on Goodreads"); gr.href = goodreads(b); gr.target = "_blank"; gr.rel = "noopener";
  links.append(gr);
  if (b.link) { const a = el("a", "book-link", new URL(b.link).hostname.replace(/^www\./, "")); a.href = b.link; a.target = "_blank"; a.rel = "noopener"; links.append(a); }
  words.append(links);
  const foot = el("div", "book-foot");
  const down = el("button", "shelf-btn" + (downAsk ? " danger" : ""), downAsk ? "Yes, take it down" : "Take it down"); down.type = "button";
  down.onclick = async () => {
    if (!downAsk) { downAsk = true; drawBook(); return; }
    down.disabled = true;
    try { await api.bookRemove(b.id); toast(`“${b.title}” is off the shelf`); closeBook(); }
    catch (e) { toast(`Couldn't: ${(e as Error).message}`); down.disabled = false; }
  };
  // read it (FUN-202): you go and take it down, and read it on the sofa
  const read = el("button", "shelf-btn book-read", "Read it"); read.type = "button";
  read.onclick = () => { closeBook(); toggleUp(false); readBook(b.id); };
  foot.append(read, down);
  if (b.isbn) foot.append(el("span", "book-isbn", "ISBN " + b.isbn));
  const x = el("button", "shelf-x"); x.type = "button"; x.title = "Close (Esc)"; x.setAttribute("aria-label", "Close");
  x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  x.onclick = () => closeBook();
  const top = el("div", "book-top"); top.append(cv, words, x);
  card.replaceChildren(top, foot);
  card.hidden = false;
  const w = card.offsetWidth, h = card.offsetHeight;
  const at = cardAt ?? { x: innerWidth / 2 - w / 2 - 16, y: innerHeight / 2 };
  card.style.left = Math.max(10, Math.min(innerWidth - w - 10, at.x + 16)) + "px";
  card.style.top = Math.max(10, Math.min(innerHeight - h - 10, at.y - h / 2)) + "px";
}
addEventListener("pointerdown", (e) => { if (!card.hidden && !card.contains(e.target as Node) && !up.contains(e.target as Node)) closeBook(); }, true);

// ---------- the shelf up close (B) ----------
const up = el("div", "sh-up"); up.hidden = true;
up.setAttribute("role", "dialog"); up.setAttribute("aria-label", "The shelf");
document.body.append(up);
type View = "shelf" | "book" | "project";
let view: View = "shelf";
export const upOpen = () => !up.hidden;
export function toggleUp(open = up.hidden) {
  up.hidden = !open;
  if (open) { view = "shelf"; drawUp(); }
}
/** the card over the room at one of its views: the list, or adding a book or a project (the bar at the shelf: FUN-214) */
export function openUpTo(v: View) {
  up.hidden = false; view = v;
  if (v === "book") resetBook();
  if (v === "project") { pick = null; filter = ""; }
  drawUp();
}
/** Esc: one step back (a form to the shelf, the shelf away); false when it wasn't open */
export function escUp(): boolean {
  if (up.hidden) return false;
  if (view !== "shelf") { view = "shelf"; drawUp(); } else toggleUp(false);
  return true;
}
/** the room changed: the lists */
export function renderBooks() {
  if (!card.hidden) drawBook();
  if (!up.hidden && view === "shelf") drawUp();
}
let upSig = "";
function head(title: string, back: boolean) {
  const h = el("div", "sh-head");
  if (back) { const b = el("button", "sh-back", "‹ The shelf"); b.type = "button"; b.onclick = () => { view = "shelf"; drawUp(); }; h.append(b); }
  h.append(el("b", "", title));
  const x = el("button", "shelf-x"); x.type = "button"; x.title = "Close (Esc)"; x.setAttribute("aria-label", "Close");
  x.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
  x.onclick = () => toggleUp(false);
  h.append(x);
  return h;
}
function drawUp() {
  if (view === "book") { upSig = ""; return drawPutBook(); }
  if (view === "project") { upSig = ""; return drawPutProject(); }
  const bs = books(), items: ShelfItem[] = state.room?.shelf ?? [];
  const sig = JSON.stringify([bs.map((b) => [b.id, b.title, b.cover]), items.map((i) => [i.id, i.name, i.icon])]);
  if (sig === upSig && up.childElementCount) return;
  upSig = sig;
  const h = head("The shelf", false);
  const parts: HTMLElement[] = [h];
  // each part says how to add to it, where you'd look (FUN-200): "+ Add a book" by Books, "+ Add a project" by the rest
  const toBook = () => { view = "book"; resetBook(); drawUp(); };
  const toProject = () => { view = "project"; pick = null; filter = ""; drawUp(); };
  const section = (label: string, add: string, go: () => void, any: boolean) => {
    const r = el("div", "sh-sec"); r.append(el("span", "sh-sub", label));
    if (any) { const b = el("button", "sh-add", `+ ${add}`); b.type = "button"; b.onclick = go; r.append(b); }   // (empty: its dashed place says it)
    return r;
  };
  const empty = (what: string, go: () => void) => { const b = el("button", "sh-empty-tile", `+ ${what}`); b.type = "button"; b.onclick = go; return b; };
  parts.push(section(bs.length ? `Books · ${bs.length}` : "Books", "Add a book", toBook, bs.length > 0));
  const row = el("div", "sh-spines");
  if (!bs.length) { row.classList.add("none"); row.append(empty("Add a book", toBook)); }
  for (const b of bs) {
    const sp = el("button", "sh-spine"); sp.type = "button"; sp.title = [b.title, b.author].filter(Boolean).join(" · ");
    const paint = (c: string) => { sp.style.setProperty("--c", c); sp.classList.toggle("light", isLight(c)); };
    paint(spineColour(b, paint));
    const t = el("span", "sh-spine-t" + (b.title.length > 40 ? " longer" : b.title.length > 22 ? " long" : ""), b.title);
    sp.append(t);
    if (b.cover) { const im = el("img", "sh-spine-cover"); im.alt = ""; im.src = coverUrl(b); im.loading = "lazy"; sp.append(im); sp.classList.add("has-cover"); }
    sp.style.height = 150 + (b.id.charCodeAt(0) % 5) * 6 + "px";
    sp.onclick = (e) => { e.stopPropagation(); openBook(b.id); };
    row.append(sp);
  }
  parts.push(row);
  parts.push(section("Apps and projects", "Add a project", toProject, items.length > 0));
  const tiles = el("div", "sh-tiles");
  for (const it of items) {
    const t = el("button", "sh-tile"); t.type = "button"; t.title = it.name;
    const ic = el("span", "sh-tile-icon");
    if (it.icon) { const im = el("img"); im.alt = ""; im.src = `/api/shelf/icon?id=${encodeURIComponent(it.id)}`; ic.append(im); }
    else { ic.style.background = hex(colourOfName(it.folder.split("/").filter(Boolean).pop() ?? it.name)); ic.textContent = [...it.name][0]?.toUpperCase() ?? "?"; }
    t.append(ic, el("span", "sh-tile-name", it.name));
    t.onclick = (e) => { e.stopPropagation(); const r = t.getBoundingClientRect(); openShelf(it.id, r.right - 8, r.top + r.height / 2); };
    tiles.append(t);
  }
  if (!items.length) tiles.append(empty("Add a project", toProject));
  parts.push(tiles);
  parts.push(el("div", "sh-hint", bs.length ? "Point at a book to see its cover; click it to open it. B or Esc closes." : "B or Esc closes."));
  up.replaceChildren(...parts);
}

// ---------- putting a book up: its ISBN first ----------
type IsbnState = "none" | "looking" | "found" | "unknown" | "failed";
let isbn = "", isbnState: IsbnState = "none", byHand = false, found: Found | null = null;
let bTitle = "", bAuthor = "", bLine = "", bLink = "", saying = "", busy = false, lookN = 0, lookT = 0;
function resetBook() { isbn = ""; isbnState = "none"; byHand = false; found = null; bTitle = bAuthor = bLine = bLink = saying = ""; busy = false; }
function look(now = false) {
  clearTimeout(lookT);
  const v = isbnOf(isbn);
  if (!v) { if (isbnState !== "none") { isbnState = "none"; found = null; drawPutBook(); } return; }
  // ten digits starting 978: often thirteen on the way, so wait a little longer
  const wait = now ? 0 : isbn.replace(/[^0-9Xx]/g, "").length === 10 && /^97[89]/.test(isbn.replace(/[^0-9]/g, "")) ? 1500 : 300;
  lookT = window.setTimeout(async () => {
    const n = ++lookN;
    isbnState = "looking"; drawPutBook();
    const r = await api.bookIsbn(v).catch(() => ({ book: null, failed: true }));
    if (n !== lookN) return;
    if (r.book) { found = r.book; bTitle = r.book.title; if (!bAuthor) bAuthor = r.book.author; isbnState = "found"; }
    else { found = null; isbnState = r.failed ? "failed" : "unknown"; }
    drawPutBook();
  }, wait);
}
const SAID: Record<string, string> = {
  hint: "On the back cover, by the barcode: 10 or 13 digits.",
  bad: "That isn’t an ISBN yet: a digit may be off.",
  looking: "Looking it up on Open Library…",
  found: "Found on Open Library.",
  unknown: "Open Library doesn’t know this one. Type its title below; the ISBN stays with it.",
  failed: "Open Library didn’t answer. Type its title below, or",
};
function drawPutBook() {
  if (up.hidden || view !== "book") return;
  const focused = document.activeElement instanceof HTMLInputElement && up.contains(document.activeElement) ? document.activeElement.name : null;
  const parts: HTMLElement[] = [head("Put a book up", true)];
  const form = el("div", "bk-form");
  const field = (name: string, ph: string, value: string, set: (v: string) => void, max: number) => {
    const i = el("input", "bk-in"); i.name = name; i.placeholder = ph; i.value = value; i.maxLength = max; i.autocomplete = "off";
    i.oninput = () => { set(i.value); refresh(); };
    i.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); void put(); } if (e.key === "Escape") { e.preventDefault(); escUp(); } };
    return i;
  };
  const missed = isbnState === "unknown" || isbnState === "failed";
  const showTitle = byHand || found || missed;
  const coverBox = el("div", "bk-cover");
  const cov = found?.cover ?? null;
  if (cov) { const im = el("img"); im.alt = ""; im.src = `/api/cover/${cov}`; coverBox.append(im); }
  else coverBox.classList.add("none");
  if (!byHand) {
    const i = field("isbn", "ISBN", isbn, (v) => {
      const was = isbnTyped(isbn) === "bad", had = isbnState;
      isbn = v;
      // another ISBN: what the last one found goes (its title and who wrote it with it)
      if (had === "found" || had === "unknown" || had === "failed") { if (had === "found") { found = null; bTitle = ""; bAuthor = ""; } isbnState = "none"; }
      look();
      if (had !== isbnState || was !== (isbnTyped(v) === "bad")) drawPutBook();
    }, 40);
    i.inputMode = "numeric";
    const typed = isbnTyped(isbn);
    const st = isbnState !== "none" ? isbnState : typed === "bad" ? "bad" : "hint";
    i.dataset.state = st;
    const said = el("div", "bk-said"); said.dataset.state = st; said.setAttribute("aria-live", "polite");
    said.append(el("span", "", SAID[st]));
    if (st === "failed") { const t = el("button", "bk-text", "Try again"); t.type = "button"; t.onclick = () => look(true); said.append(" ", t); }
    form.append(i, said);
    if (!found && !missed) { const h = el("button", "bk-text", "No ISBN? Type it in"); h.type = "button"; h.onclick = () => { byHand = true; isbn = ""; isbnState = "none"; drawPutBook(); }; form.append(h); }
  } else {
    const h = el("button", "bk-text", "By its ISBN"); h.type = "button"; h.onclick = () => { byHand = false; drawPutBook(); };
    form.append(h);
  }
  if (showTitle) {
    form.append(field("title", "Title", bTitle, (v) => {
      // an ISBN pasted into the title, by hand: it goes to the ISBN field and is looked up
      if (byHand && isbnOf(v)) { byHand = false; isbn = v; bTitle = ""; look(true); drawPutBook(); return; }
      bTitle = v;
    }, 80));
    form.append(field("author", "Who wrote it", bAuthor, (v) => { bAuthor = v; }, 60));
  }
  form.append(field("line", "A line on why, if you like", bLine, (v) => { bLine = v; }, 200));
  form.append(field("link", "A link, if you like", bLink, (v) => { bLink = v; }, 300));
  const body = el("div", "bk-body"); body.append(coverBox, form);
  parts.push(body);
  const foot = el("div", "bk-foot");
  const go = el("button", "sh-go", busy ? "Putting it up…" : "Put it on the shelf"); go.type = "button"; go.name = "go";
  go.onclick = () => void put();
  const why = el("span", "bk-why", saying);
  foot.append(go, why);
  parts.push(foot);
  up.replaceChildren(...parts);
  function refresh() {
    const ok = !!bTitle.trim() && !busy && isbnState !== "looking" && (!bLink.trim() || !!cleanLink(bLink));
    go.disabled = !ok;
    why.textContent = saying || (isbnState === "looking" ? "" : !bTitle.trim() ? (showTitle ? "Put it up once it has a title." : "") : bLink.trim() && !cleanLink(bLink) ? "That link doesn’t look right." : "");
  }
  refresh();
  const f = up.querySelector<HTMLInputElement>(`input[name="${focused ?? (byHand ? "title" : found || missed ? "title" : "isbn")}"]`);
  if (f) { f.focus(); const n = f.value.length; f.setSelectionRange(n, n); }
}
async function put() {
  if (busy || !bTitle.trim()) return;
  busy = true; saying = ""; drawPutBook();
  try {
    let cover = found?.cover ?? null;
    if (!cover) cover = (await api.bookCover(bTitle, bAuthor).catch(() => ({ cover: null }))).cover;
    const v = isbnOf(isbn);
    await api.bookAdd({ title: bTitle.trim(), author: bAuthor.trim(), line: bLine.trim(), link: bLink.trim(), ...(v ? { isbn: v } : {}), cover });
    toast(`“${bTitle.trim()}” is on the shelf`);
    resetBook(); view = "shelf"; drawUp();
  } catch (e) { busy = false; saying = (e as Error).message; drawPutBook(); }
}

// ---------- putting an app or project up: from its folder ----------
let folders: { folder: string; name: string; about: string }[] | null = null, filter = "", root = "";
let pick: { folder: string; name: string; about: string } | null = null;
function drawPutProject() {
  if (up.hidden || view !== "project") return;
  const parts: HTMLElement[] = [head("Put an app or project up", true)];
  if (!pick) {
    const f = el("input", "bk-in"); f.placeholder = `Find a folder in ${root || "the folder Wohn is in"}`; f.value = filter; f.name = "filter";
    f.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); escUp(); } if (e.key === "Enter") (list.querySelector("button") as HTMLButtonElement | null)?.click(); };
    f.oninput = () => { filter = f.value; fill(); };
    const list = el("div", "pj-list");
    const fill = () => {
      list.replaceChildren();
      if (!folders) { list.append(el("p", "sh-empty", "Looking at your folders…")); return; }
      const q = filter.trim().toLowerCase();
      const hits = folders.filter((x) => !q || x.name.toLowerCase().includes(q) || x.folder.toLowerCase().includes(q));
      if (!hits.length) list.append(el("p", "sh-empty", folders.length ? "No folder by that name." : "Every folder there is on the shelf."));
      for (const x of hits) {
        const b = el("button", "pj-row"); b.type = "button";
        b.append(el("b", "", x.name), el("span", "pj-folder", x.folder.replace(/^\/Users\/[^/]+/, "~")));
        if (x.about) b.append(el("span", "pj-about", x.about));
        b.onclick = () => { pick = { ...x }; drawPutProject(); };
        list.append(b);
      }
    };
    fill();
    parts.push(f, list);
    up.replaceChildren(...parts);
    f.focus();
    if (!folders) api.folders().then((r) => { folders = r.folders; root = r.root ?? ""; f.placeholder = `Find a folder in ${root}`; if (view === "project" && !pick) fill(); }).catch(() => { folders = []; fill(); });
    return;
  }
  const p = pick;
  const form = el("div", "bk-form");
  form.append(el("span", "pj-folder", p.folder.replace(/^\/Users\/[^/]+/, "~")));
  const nm = el("input", "bk-in"); nm.value = p.name; nm.maxLength = 40; nm.placeholder = "Its name"; nm.oninput = () => { p.name = nm.value; go.disabled = !nm.value.trim(); };
  const ab = el("textarea", "bk-in pj-about-in"); ab.value = p.about; ab.maxLength = 300; ab.rows = 3; ab.placeholder = "What it is, in a line or two"; ab.oninput = () => { p.about = ab.value; };
  for (const i of [nm, ab] as HTMLElement[]) i.addEventListener("keydown", (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); pick = null; drawPutProject(); } });
  form.append(nm, ab);
  const foot = el("div", "bk-foot");
  const go = el("button", "sh-go", "Put it on the shelf"); go.type = "button";
  const other = el("button", "bk-text", "Another folder"); other.type = "button"; other.onclick = () => { pick = null; drawPutProject(); };
  go.onclick = async () => {
    go.disabled = true;
    try { await api.shelfAdd(p.folder, p.name.trim(), p.about.trim()); toast(`${p.name.trim()} is on the shelf`); folders = null; pick = null; view = "shelf"; drawUp(); }
    catch (e) { toast(`Couldn't: ${(e as Error).message}`); go.disabled = false; }
  };
  foot.append(go, other);
  parts.push(form, foot);
  up.replaceChildren(...parts);
  nm.focus();
}
