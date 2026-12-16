// A session's project (FUN-225: "thinking in projects is easier for me"): its small icon, its name, and a tap on
// it opens its shelf card, or, for one not on the shelf, offers to put it there. On the block's tag, in the window's
// head and the chat card's ("Project › session"). The server finds it (server/projects.ts).
import { el, state, toast } from "./common.ts";
import { api, type Project } from "../api.ts";
import { openShelf, sessionRow } from "./shelf.ts";
import { goingOn } from "./topics.ts";
import { projIcon } from "./projicon.ts";
export { projIcon, saysProject, projSig } from "./projicon.ts";

/** "Project ›", a tap away from its shelf card */
export function projChip(p: Project): HTMLElement {
  const c = el("span", "pj-chip");
  c.setAttribute("role", "button"); c.tabIndex = -1;
  c.title = p.shelf ? `${p.name}: its card on the shelf` : `${p.name} (not on the shelf)`;
  c.append(projIcon(p), el("span", "pj-name", p.name), el("span", "pj-sep", "›"));
  c.addEventListener("pointerdown", (e) => e.stopPropagation());
  c.addEventListener("mousedown", (e) => e.preventDefault());       // (typing, your tag keeps the focus)
  c.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); const r = c.getBoundingClientRect(); openProject(p, r.left, r.bottom + 6); });
  return c;
}

// ---------- one not on the shelf: a small card, "Put it on the shelf" ----------
const offer = el("div", "pj-offer"); offer.hidden = true;
document.body.append(offer);
addEventListener("pointerdown", (e) => { if (!offer.hidden && !offer.contains(e.target as Node)) offer.hidden = true; }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !offer.hidden) { e.stopPropagation(); offer.hidden = true; } }, true);
export function openProject(p: Project, x: number, y: number) {
  if (p.shelf) { openShelf(p.shelf, x, y); return; }
  const head = el("div", "pj-offer-head");
  head.append(projIcon(p), el("b", "", p.name));
  const add = el("button", "shelf-btn pj-add", "Put it on the shelf") as HTMLButtonElement; add.type = "button";
  add.onclick = async () => {
    add.disabled = true; add.textContent = "Putting it up…";
    try { await api.shelfAdd(p.folder, p.name, ""); toast(`${p.name} is on the shelf`); offer.hidden = true; }
    catch (err) { toast(`Couldn't: ${(err as Error).message}`); add.disabled = false; add.textContent = "Put it on the shelf"; }
  };
  // (its topics and their sessions, as a shelf card has them: FUN-228)
  const inIt = (state.room?.sessions ?? []).filter((s) => s.cwd === p.folder || s.cwd.startsWith(p.folder + "/"));
  const topics = goingOn(p.name, inIt, (s) => sessionRow(s, () => (offer.hidden = true)), () => (offer.hidden = true)) ?? [];
  offer.classList.toggle("with-topics", topics.length > 0);
  offer.replaceChildren(head, el("div", "pj-offer-sub", `${p.folder.replace(/^\/Users\/[^/]+/, "~")} · not on the shelf`), ...topics, add);
  offer.hidden = false;
  const w = offer.offsetWidth, h = offer.offsetHeight;
  offer.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, x))}px`;
  offer.style.top = `${Math.max(10, Math.min(innerHeight - h - 10, y))}px`;
}
