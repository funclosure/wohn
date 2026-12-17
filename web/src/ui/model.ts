// A session's model, chosen from its window's head (FUN-265: "can I select the model from here", pointing at the model
// in the status line). The model's name is tappable where its tool can switch it from the room now: in Claude Code's
// status line (the part that names the model), or a chip of its own for a tool with no status line (Pi, Codex). A tap
// opens its models, the one it runs on ticked, and its efforts where it has them. Each tool switches its own way
// (server/agents/*): Claude Code's /model typed into it, Pi's set_model at once, Codex's from its next turn.
import "./model.css";
import { api, type Session, type ModelChoice } from "../api.ts";
import { el, toast } from "./common.ts";

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
const WHY = "Its model can't be switched from here now (a session in a terminal of its own, or one at work: once it's done)";

/** the model in a window's head: the status line's part that names it made tappable, or a chip; and what's next */
export function modelInHead(s: Session, sl: HTMLElement | null): (HTMLElement | string)[] {
  const m = s.model;
  if (!m) return [];
  let trigger: HTMLElement | null = null;
  if (sl) for (const p of sl.querySelectorAll<HTMLElement>("span:not(.sl-sep):not(.sl-bar)")) {
    if (p.children.length === 0 && norm(p.textContent ?? "").includes(norm(m.name)) && norm(m.name)) { trigger = p; break; }
  }
  const out: (HTMLElement | string)[] = [];
  if (!trigger) { trigger = el("span", "w-model", m.name + (m.effort ? ` · ${m.effort}` : "")); out.push(trigger, " · "); }
  if (m.next) out.unshift(el("span", "w-model-next", `→ ${m.next.name}${m.next.effort ? ` · ${m.next.effort}` : ""} from its next turn`), " · ");
  if (m.can) {
    trigger.classList.add("model-tap");
    trigger.setAttribute("role", "button"); trigger.tabIndex = 0;
    trigger.title = `${m.name}${m.effort ? ` · ${m.effort}` : ""}: choose another model`;
    const go = (e: Event) => { e.stopPropagation(); e.preventDefault(); void openPicker(s, trigger!); };
    trigger.onclick = go;
    trigger.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") go(e); };
  } else trigger.title = `${m.name}${m.effort ? ` · ${m.effort}` : ""}. ${WHY}`;
  return out;
}

// ---------- the list ----------
const pick = el("div", "model-pick"); pick.hidden = true;
pick.setAttribute("role", "dialog"); pick.setAttribute("aria-label", "Its model");
document.body.append(pick);
let forKey: string | null = null;
export const modelPickOpen = () => !pick.hidden;
export function closeModelPick() { pick.hidden = true; forKey = null; }
async function openPicker(s: Session, at: HTMLElement) {
  if (!pick.hidden && forKey === s.key) { closeModelPick(); return; }
  forKey = s.key;
  const r = at.getBoundingClientRect();
  pick.style.left = `${Math.max(8, Math.min(innerWidth - 300, r.left))}px`;
  pick.style.top = `${Math.min(innerHeight - 120, r.bottom + 6)}px`;
  pick.replaceChildren(el("div", "mp-note", "Its models…"));
  pick.hidden = false;
  let list: ModelChoice[] = [], now = s.model ?? null;
  try { const res = await api.models(s.key); list = res.models; now = res.now ? { ...res.now, can: res.can } : now; }
  catch (e) { if (forKey === s.key) pick.replaceChildren(el("div", "mp-note", `Couldn't list its models: ${(e as Error).message}`)); return; }
  if (forKey !== s.key) return;
  // (the one it runs on, at the top, when its tool doesn't list it: a model of its own config, say)
  const cur = now?.next ?? now;
  if (cur && !list.some((m) => m.id === cur.id)) list = [{ id: cur.id, name: cur.name }, ...list];
  draw(s, list, cur?.id ?? null, cur?.effort ?? null);
}
function draw(s: Session, list: ModelChoice[], cur: string | null, effort: string | null) {
  const parts: HTMLElement[] = [el("div", "mp-head", `${s.name} runs on`)];
  if (!list.length) parts.push(el("div", "mp-note", "Its tool lists no other models."));
  for (const m of list) {
    const b = el("button", "mp-row" + (m.id === cur ? " on" : "")); b.type = "button";
    b.append(el("span", "mp-tick", m.id === cur ? "✓" : ""), el("span", "mp-name", m.name));
    b.onclick = () => (s.model?.restart && m.id !== cur ? confirmRestart(s, list, cur, effort, m) : void choose(s, m.id, m.id === cur ? effort ?? undefined : undefined, m.name));
    parts.push(b);
    // (the one it runs on: its efforts, where its tool has them)
    if (m.id === cur && m.efforts?.length) {
      const row = el("div", "mp-efforts");
      row.append(el("span", "mp-ef-label", "Effort"));
      for (const ef of m.efforts) {
        const c = el("button", "mp-ef" + (ef === effort ? " on" : ""), ef); c.type = "button";
        c.onclick = () => void choose(s, m.id, ef, `${m.name} · ${ef}`);
        row.append(c);
      }
      parts.push(row);
    }
  }
  if (s.agent === "codex") parts.push(el("div", "mp-note", "Codex takes a new model from its next turn."));
  else if (s.model?.restart) parts.push(el("div", "mp-note", "It restarts on the model you pick, its conversation carried on: for this session only."));
  pick.replaceChildren(...parts);
}
/** Claude Code (FUN-265): switched by restarting the session on it; asked first, in the list */
function confirmRestart(s: Session, list: ModelChoice[], cur: string | null, effort: string | null, m: ModelChoice) {
  const yes = el("button", "mp-yes", `Restart on ${m.name}`), no = el("button", "mp-no", "Cancel");
  yes.type = no.type = "button";
  yes.onclick = () => void choose(s, m.id, undefined, m.name);
  no.onclick = () => draw(s, list, cur, effort);
  const row = el("div", "mp-confirm-row"); row.append(yes, no);
  pick.replaceChildren(el("div", "mp-head", `Restart ${s.name} on ${m.name}?`),
    el("div", "mp-note", "It stops and carries on, its conversation and its block kept, on this model. Only this session: nothing else changes."), row);
  yes.focus();
}
async function choose(s: Session, id: string, effort: string | undefined, said: string) {
  pick.querySelectorAll("button").forEach((b) => ((b as HTMLButtonElement).disabled = true));
  try { const r = await api.setModel(s.key, id, effort); toast(`${s.name}: ${r.restart ? `restarting on ${said}…` : r.next ? `${said} from its next turn` : r.out || said}`); closeModelPick(); }
  catch (e) { toast(`Couldn't switch it: ${(e as Error).message}`); closeModelPick(); }
}
addEventListener("pointerdown", (e) => { if (!pick.hidden && !pick.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".model-tap")) closeModelPick(); }, true);
addEventListener("keydown", (e) => { if (!pick.hidden && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeModelPick(); } }, true);
