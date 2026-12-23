// Trusting a folder from a slip (FUN-180): a session is to start in a folder Claude Code hasn't trusted yet, and the
// question Claude Code asks there (server/trust.ts reads it off a `claude` Wohn runs out of sight) waits here, in the
// stack at the bottom left, open: which session, which folder, Yes or No. Only your tap answers it. After Yes the
// session starts and comes to the tray's edge for you to place (FUN-279; on the desk with arrivals auto); after No
// nothing starts.
//
// URL switch for screenshots: ?trust=demo shows a made-up one.
import { api, type Trust } from "../api.ts";
import { el, state, toast } from "./common.ts";
import { host, placeSlips, rowWords } from "./asks.ts";
import { askBell } from "../sound/bell.ts";

const slips = new Map<string, HTMLElement>();
const demo = new URLSearchParams(location.search).get("trust") === "demo";
const DEMO: Trust[] = [{ id: "demo", name: "my-app", cwd: "/Users/you/Workspace/Projects/clients/my-app-playground", at: Date.now() }];
let primed = false;

export function renderTrusts() {
  const list = demo ? DEMO : state.room?.trusts ?? [];
  const keep = new Set(list.map((x) => x.id));
  for (const [id, node] of slips) if (!keep.has(id)) { slips.delete(id); go(node); }
  for (const x of list) {
    const had = slips.get(x.id);
    // (whose it is can come a moment after it: the room learns it as the `wohn new` that asked returns, FUN-264)
    if (had) { if (x.by && had.dataset.owner !== x.by) { had.dataset.owner = x.by; had.dataset.kind = "trust"; } continue; }
    slips.set(x.id, make(x));
    if (primed && !demo) askBell(x.name);
  }
  placeSlips();
  if (state.room) primed = true;
}

const home = () => state.room?.home?.replace(/\/\.wohn$/, "") ?? "";
const short = (p: string) => { const h = home(); return h && p.startsWith(h + "/") ? "~" + p.slice(h.length) : p; };

/** a folder's path in a slip (FUN-263: "wohn-pl / ayground"): it breaks only after a "/", never inside a name, and a
 *  long one is shortened in the middle, its first part and its last two kept ("~/…/Projects/wohn-playground"); the
 *  whole path is the title */
export function pathInto(e: HTMLElement, p: string, max = 34) {
  const parts = p.split("/");
  const shown = p.length > max && parts.length > 4 ? [parts[0], "…", ...parts.slice(-2)] : parts;
  e.replaceChildren(...shown.flatMap((part, i) => (i < shown.length - 1 ? [part + "/", document.createElement("wbr")] : [part])));
}
function make(x: Trust): HTMLElement {
  const node = el("div", "ask open trust");
  // (whose it is: the session whose `wohn new` asks it, so a full-screen window shows it in that thread, FUN-264)
  if (x.by) { node.dataset.owner = x.by; node.dataset.kind = "trust"; }
  node.setAttribute("role", "listitem");
  node.style.order = "-200";                       // over the others: nothing starts until it's answered
  const panel = el("div", "ask-panel");
  const q = el("div", "ask-q", "Trust this folder?");
  const where = el("code", "ask-detail ask-path"); where.title = x.cwd;
  pathInto(where, short(x.cwd));
  const note = el("div", "ask-note", `So ${x.name} can start there. Claude Code will be able to read, edit and run the files in it.`);
  const list = el("div", "ask-choices");
  const yes = el("button", "ask-choice"), no = el("button", "ask-choice");
  yes.type = no.type = "button";
  yes.append(el("kbd", "", "✓"), el("span", "ask-label", "Yes, I trust this folder"));
  no.append(el("kbd", "", "×"), el("span", "ask-label", "No"));
  const answer = async (ok: boolean) => {
    yes.disabled = no.disabled = true;
    if (demo) { toast(`(demo) would answer ${ok ? "Yes" : "No"}`); yes.disabled = no.disabled = false; return; }
    panel.replaceChildren(el("div", "ask-done", ok ? `✓ Trusted · starting ${x.name}…` : `× Not trusted · ${x.name} won't start`));
    try { await api.trust(x.id, ok); }
    catch (e) { toast(String((e as Error).message)); }
  };
  yes.onclick = () => answer(true);
  no.onclick = () => answer(false);
  list.append(yes, no);
  panel.append(q, where, note, list);
  const row = el("div", "ask-row");
  row.append(el("span", "ask-dot"), rowWords(x.name, "wants to start here"), el("span", "go", "Answer"));
  node.append(panel, row);
  host.append(node);
  requestAnimationFrame(() => node.classList.add("in"));
  return node;
}
function go(node: HTMLElement) {
  node.classList.add("going");
  setTimeout(() => { node.remove(); host.hidden = !host.querySelector(".ask:not([hidden])"); }, 380);
}
