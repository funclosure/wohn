// A session's project (FUN-225: "thinking in projects is easier for me"): its small icon, its name, and a tap on
// it opens its shelf card, or, for one not on the shelf, offers to put it there. On the block's tag, in the window's
// head and the chat card's ("Project › session"). The server finds it (server/projects.ts).
import { el, state, toast } from "./common.ts";
import { api, type Project, type Session } from "../api.ts";
import { openShelf, sessionRow } from "./shelf.ts";
import { goingOn } from "./topics.ts";
import { projIcon } from "./projicon.ts";
export { projIcon, saysProject, projSig } from "./projicon.ts";

/** "Project ›", a tap away from its shelf card */
export function projChip(p: Project, onTap?: (c: HTMLElement) => void): HTMLElement {
  const c = el("span", "pj-chip");
  c.setAttribute("role", "button"); c.tabIndex = -1;
  c.title = `${p.name}${p.from === "work" ? ", from its work" : p.from === "you" ? ", as you set it" : ""}${p.shelf ? ": its card on the shelf" : " (not on the shelf)"}`;
  if (p.from) c.classList.add("pj-" + p.from);
  c.append(projIcon(p), el("span", "pj-name", p.name), el("span", "pj-sep", "›"));
  c.addEventListener("pointerdown", (e) => e.stopPropagation());
  c.addEventListener("mousedown", (e) => e.preventDefault());       // (typing, your tag keeps the focus)
  c.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); if (onTap) { onTap(c); return; } const r = c.getBoundingClientRect(); openProject(p, r.left, r.bottom + 6); });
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

// ---------- a session's project, set or corrected from its window's head (FUN-274) ----------
// The projects the room knows (its sessions', the shelf's), the one it has ticked; None; back to the room's own (its
// folder's, or its work's); and the project's card.
const menu = el("div", "pj-menu"); menu.hidden = true;
document.body.append(menu);
addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target as Node)) menu.hidden = true; }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { e.stopPropagation(); menu.hidden = true; } }, true);
/** a folder, short: ~ for the home folder, or its last part when long */
const short = (f: string) => { const x = f.replace(/^\/Users\/[^/]+/, "~"); return x.length > 24 ? "…/" + x.split("/").pop() : x; };
export function projectMenu(s: Session, at: HTMLElement) {
  if (!menu.hidden && menu.dataset.key === s.key) { menu.hidden = true; return; }
  menu.dataset.key = s.key;
  const all = new Map<string, Project>();
  const seen = s.projectsSeen ?? [];
  for (const p of seen) all.set(p.folder, p);
  for (const x of state.room?.sessions ?? []) if (x.project) all.set(x.project.folder, { ...x.project, from: undefined });
  for (const it of state.room?.shelf ?? []) if (!all.has(it.folder)) all.set(it.folder, { name: it.name, folder: it.folder, shelf: it.id, icon: it.icon });
  const cur = s.project?.folder ?? null;
  const set = async (folder: string | null, said: string) => {
    menu.hidden = true;
    try { await api.setProject(s.key, folder); toast(`${s.name}: ${said}`); } catch (e) { toast(`Couldn't: ${(e as Error).message}`); }
  };
  const row = (label: HTMLElement | string, on: boolean, go: () => void, cls = "") => {
    const b = el("button", "pj-mrow" + (on ? " on" : "") + (cls ? " " + cls : "")) as HTMLButtonElement; b.type = "button";
    b.append(el("span", "pj-mtick", on ? "✓" : ""), ...(typeof label === "string" ? [el("span", "", label)] : [label]));
    b.onclick = go; return b;
  };
  const parts: HTMLElement[] = [el("div", "pj-mhead", s.project?.from === "work" ? `From its work (started in ${short(s.cwd)})` : "Its project")];
  // (the ones its work went into first, most first; then the rest the room knows, by name)
  const rank = (p: Project) => { const i = seen.findIndex((x) => x.folder === p.folder); return i < 0 ? 99 : i; };
  for (const p of [...all.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))) {
    const lab = el("span", "pj-mlab"); lab.append(projIcon(p), el("span", "", p.name));
    parts.push(row(lab, p.folder === cur, () => void set(p.folder, `in ${p.name}`)));
  }
  parts.push(row("None", !!s.projectNone, () => void set("none", "no project")));
  // (the person's choice taken back: its folder's project, or its work's, as the room finds it)
  if (s.project?.from === "you" || s.projectNone) parts.push(row("As the room finds it", false, () => void set(null, "its project as the room finds it"), "pj-mauto"));
  if (s.project) { const p = s.project; parts.push(row(`Open ${p.name}'s card`, false, () => { menu.hidden = true; const r = at.getBoundingClientRect(); openProject(p, r.left, r.bottom + 6); }, "pj-mcard")); }
  menu.replaceChildren(...parts);
  menu.hidden = false;
  const r = at.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, r.left))}px`;
  menu.style.top = `${Math.max(10, Math.min(innerHeight - h - 10, r.bottom + 6))}px`;
}
