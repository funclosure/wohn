// Trusting a folder from a slip (FUN-180): a session is to start in a folder Claude Code hasn't trusted yet, and the
// question Claude Code asks there (server/trust.ts reads it off a `claude` Wohn runs out of sight) waits here, in the
// stack at the bottom left, open: which session, which folder, Yes or No. Only your tap answers it. After Yes the
// session starts and goes onto the desk; after No nothing starts.
//
// URL switch for screenshots: ?trust=demo shows a made-up one.
import { api, type Trust } from "../api.ts";
import { el, state, toast } from "./common.ts";
import { host } from "./asks.ts";
import { askBell } from "../sound/bell.ts";

const slips = new Map<string, HTMLElement>();
const demo = new URLSearchParams(location.search).get("trust") === "demo";
const DEMO: Trust[] = [{ id: "demo", name: "my-app", cwd: "/Users/you/code/my-app", at: Date.now() }];
let primed = false;

export function renderTrusts() {
  const list = demo ? DEMO : state.room?.trusts ?? [];
  const keep = new Set(list.map((x) => x.id));
  for (const [id, node] of slips) if (!keep.has(id)) { slips.delete(id); go(node); }
  for (const x of list) {
    if (slips.has(x.id)) continue;
    slips.set(x.id, make(x));
    if (primed && !demo) askBell(x.name);
  }
  host.hidden = !host.querySelector(".ask:not([hidden])");
  if (state.room) primed = true;
}

const home = () => state.room?.home?.replace(/\/\.wohn$/, "") ?? "";
const short = (p: string) => { const h = home(); return h && p.startsWith(h + "/") ? "~" + p.slice(h.length) : p; };

function make(x: Trust): HTMLElement {
  const node = el("div", "ask open trust");
  node.setAttribute("role", "listitem");
  node.style.order = "-200";                       // over the others: nothing starts until it's answered
  const panel = el("div", "ask-panel");
  const q = el("div", "ask-q", "Trust this folder?");
  const where = el("code", "ask-detail", short(x.cwd)); where.title = x.cwd;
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
  row.append(el("span", "ask-dot"), el("b", "", x.name), el("span", "ask-what", "wants to start here"));
  node.append(panel, row);
  host.append(node);
  requestAnimationFrame(() => node.classList.add("in"));
  return node;
}
function go(node: HTMLElement) {
  node.classList.add("going");
  setTimeout(() => { node.remove(); host.hidden = !host.querySelector(".ask:not([hidden])"); }, 380);
}
