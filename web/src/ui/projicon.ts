// A session's project, small (FUN-225): its icon, whether its name already says it. Kept apart from ui/project.ts, which
// opens the shelf, so the room's blocks can use it without the shelf's card.
import "./project.css";
import { el } from "./common.ts";
import type { Project } from "../api.ts";
import { colourOfName } from "../scene/look.ts";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
/** where its picture is served, when it has one */
export const projIconUrl = (p?: Project) => !p?.icon ? null
  : p.shelf ? `/api/shelf/icon?id=${encodeURIComponent(p.shelf)}` : `/api/project/icon?folder=${encodeURIComponent(p.folder)}`;
/** its icon, small: the shelf's picture, or its first letter on its colour */
export function projIcon(p: Project, cls = "pj-ic"): HTMLElement {
  const d = el("span", cls);
  if (p.icon) {
    const im = el("img") as HTMLImageElement; im.alt = "";
    im.src = projIconUrl(p)!;
    d.append(im);
  }
  else { d.style.background = hex(colourOfName(p.folder.split("/").filter(Boolean).pop() ?? p.name)); d.textContent = [...p.name][0]?.toUpperCase() ?? "?"; }
  return d;
}
const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
/** the session's name already says it (wayside-55 in Wayside, docs-site-f2 in Docs Site): no need to say it
 *  again. my-app-kickstart says more than My App, so it's said */
export function saysProject(name: string, p: Project): boolean {
  const n = flat(name.replace(/[-_ ](?:[0-9a-f]{2}|\d+)$/i, ""));
  return n === flat(p.name) || n === flat(p.folder.split("/").filter(Boolean).pop() ?? "");
}
/** a signature, to draw it again only when it changed */
export const projSig = (p?: Project) => (p ? `${p.name}|${p.shelf ?? ""}|${p.icon ? 1 : 0}` : "");

