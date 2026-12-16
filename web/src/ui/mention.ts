// References while typing (FUN-251, docs/44): # a topic, @ a session, anywhere in what you write (in the talk bar, not
// as its first character: that aims it, talk.ts). A list at the caret; picking writes its name into your text
// ("#Social media post", "@yun"), and the room attaches what it is (server/refs.ts). Nothing is sent to it.
// In the chat, your line shows each as a chip, and the attached block is left out (chips()).
import "./mention.css";
import { el, state } from "./common.ts";
import { api, type Session, type Topic } from "../api.ts";
import { sortedTopics, projectOfTopic, whoChip, shortProject, sessionOfTopic, topicHooks } from "./topics.ts";
import { projIcon } from "./projicon.ts";

export type Cand = { kind: "topic"; t: Topic; closed?: boolean } | { kind: "session"; s: Session };

// (closed topics: from the server, now and then; open ones come with the room)
let closed: Topic[] = [], closedAt = 0;
function closedTopics() {
  if (Date.now() - closedAt > 20_000) {
    closedAt = Date.now();
    api.allTopics().then((r) => { closed = r.topics.filter((t) => t.state === "done"); }, () => {});
  }
  return closed;
}

/** the reference being typed just before the caret: its sign, what's typed after it, where it starts */
export function tokenAt(before: string): { sign: "#" | "@"; q: string; start: number } | null {
  const m = /(^|[\s([{"'“‘,;:])([#@])([^\n#@]{0,48})$/.exec(before);
  return m ? { sign: m[2] as "#" | "@", q: m[3], start: m.index + m[1].length } : null;
}

const RANK = { waiting: 0, busy: 1, idle: 2, asleep: 3 } as const;
/** what a # or @ with these letters can name: topics, open ones first; sessions on the desk, in the tray, asleep */
export function candidates(sign: "#" | "@", q: string): Cand[] {
  const ql = q.toLowerCase().replace(/\s+$/, "");
  if (sign === "#") {
    const hit = (t: Topic) => !ql || `${t.title} ${t.project} ${t.id} ${t.session ?? ""}`.toLowerCase().includes(ql);
    const open = sortedTopics().filter(hit).map((t): Cand => ({ kind: "topic", t }));
    const done = closedTopics().filter(hit).map((t): Cand => ({ kind: "topic", t, closed: true }));
    return [...open, ...done].slice(0, 8);
  }
  return (state.room?.sessions ?? [])
    .filter((s) => !ql || s.name.toLowerCase().includes(ql) || s.was?.some((n) => n.toLowerCase().includes(ql)))
    .sort((a, b) => Number(!!b.main) - Number(!!a.main) || Number(!!b.place) - Number(!!a.place) || RANK[a.status] - RANK[b.status] || a.name.localeCompare(b.name))
    .slice(0, 8).map((s): Cand => ({ kind: "session", s }));
}
export const tokenFor = (c: Cand) => (c.kind === "topic" ? `#${c.t.title}` : `@${c.s.name}`);

/** a row of the list: a topic as the talk bar's # list has it, a session as its @ list does */
export function candRow(c: Cand, cls: string, pick: () => void): HTMLButtonElement {
  const b = el("button", `${cls} mn-row`) as HTMLButtonElement;
  b.type = "button";
  if (c.kind === "topic") {
    b.classList.add("t-at-topic");
    b.append(projIcon(projectOfTopic(c.t), "pj-ic t-tp-ic"), el("b", "", c.t.title), el("span", "t-at-sub", shortProject(c.t.project)));
    b.append(c.closed ? el("span", "tp-who mn-closed", "closed") : whoChip(c.t));
  } else {
    const s = c.s;
    b.append(el("span", "t-dot " + s.status), el("b", "", s.name),
      el("span", "t-at-sub", s.main ? "the room's agent" : s.status === "waiting" ? "needs you" : s.status === "busy" ? "working" : s.status === "asleep" ? "asleep" : s.place ? "on the desk" : "in the tray"));
  }
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = (e) => { e.stopPropagation(); pick(); };
  return b;
}
export const mentionHint = (sign: "#" | "@") => el("div", "t-at-none mn-hint", `${sign === "#" ? "A topic" : "A session"}, named in your words: nothing is sent to it`);

// ---------- the list for a textarea (a session window's composer) ----------
export class TextMentions {
  box = el("div", "t-at mn-box");
  private cands: Cand[] = [];
  private at = 0;
  private tok: ReturnType<typeof tokenAt> = null;
  constructor(private input: HTMLTextAreaElement, private changed: () => void) {
    input.addEventListener("input", () => this.check());
    input.addEventListener("click", () => this.check());
    input.addEventListener("blur", () => setTimeout(() => this.close(), 120));
  }
  get open() { return this.box.classList.contains("on"); }
  close() { this.box.classList.remove("on"); this.box.replaceChildren(); this.cands = []; this.tok = null; }
  check() {
    const i = this.input, before = i.value.slice(0, i.selectionStart ?? i.value.length);
    this.tok = i.selectionStart === i.selectionEnd ? tokenAt(before) : null;
    this.cands = this.tok ? candidates(this.tok.sign, this.tok.q) : [];
    if (!this.tok || !this.cands.length) { this.close(); return; }
    this.at = 0;
    this.box.replaceChildren(...this.cands.map((c, n) => candRow(c, "t-at-row", () => this.pick(n))), mentionHint(this.tok.sign));
    this.mark();
    this.box.classList.add("on");
  }
  private mark() { [...this.box.querySelectorAll(".mn-row")].forEach((r, n) => r.classList.toggle("on", n === this.at)); }
  private pick(n: number) {
    const c = this.cands[n], t = this.tok;
    if (!c || !t) return;
    const i = this.input, end = i.selectionStart ?? i.value.length, ins = tokenFor(c) + " ";
    i.value = i.value.slice(0, t.start) + ins + i.value.slice(end).replace(/^ /, "");
    const p = t.start + ins.length;
    i.setSelectionRange(p, p); i.focus();
    this.close(); this.changed();
  }
  /** its keys, while it's open: ↑↓ to choose, ↵ or ⇥ picks, Esc closes; true when it took the key */
  key(e: KeyboardEvent): boolean {
    if (!this.open) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { this.at = (this.at + (e.key === "ArrowDown" ? 1 : -1) + this.cands.length) % this.cands.length; this.mark(); }
    else if ((e.key === "Enter" && !e.shiftKey && !e.altKey) || e.key === "Tab") this.pick(this.at);
    else if (e.key === "Escape") this.close();
    else return false;
    e.preventDefault(); e.stopPropagation();
    return true;
  }
}

// ---------- in the chat: your line, its references as chips, the attached block left out ----------
const HEAD = "\n\n[Wohn: what the person referred to above";
/** your words without the block the room attached, and what the block named (a token, and what it is) */
export function splitRefs(text: string): { text: string; refs: { token: string; kind: "topic" | "session"; id: string }[] } {
  const i = text.indexOf(HEAD);
  if (i < 0) return { text, refs: [] };
  const refs = text.slice(i + HEAD.length).split("\n").slice(1).map((l) => /^([#@].+?) · (topic|session) (?:"([^"]+)"|([^\s:]+))/.exec(l))
    .filter((m): m is RegExpExecArray => !!m).map((m) => ({ token: m[1], kind: m[2] as "topic" | "session", id: m[3] ?? m[4] }));
  return { text: text.slice(0, i), refs };
}
/** a chip: a topic's opens its session's window (or aims your talk bar at it, with none); a session's opens its window */
export function refChip(r: { token: string; kind: "topic" | "session"; id: string }): HTMLElement {
  const c = el("button", `mn-chip ${r.kind}`, r.token) as HTMLButtonElement;
  c.type = "button";
  c.onclick = (e) => {
    e.stopPropagation();
    if (r.kind === "topic") {
      const t = sortedTopics().find((x) => x.id === r.id) ?? closed.find((x) => x.id === r.id);
      if (!t) return;
      const s = t.state === "open" ? sessionOfTopic(t) : null;
      if (s) topicHooks.open(s); else topicHooks.aim(t);
    } else {
      const all = state.room?.sessions ?? [];
      const s = all.find((x) => x.name === r.id) ?? all.find((x) => x.was?.includes(r.id));
      if (s) topicHooks.open(s);
    }
  };
  c.title = r.kind === "topic" ? "Open this topic" : "Open this session";
  return c;
}
/** a piece of your words with its references as chips; text in between goes through `plain` (links, as before) */
export function withChips(text: string, refs: { token: string; kind: "topic" | "session"; id: string }[], plain: (s: string) => Node): Node[] {
  if (!refs.length) return [plain(text)];
  const out: Node[] = [];
  const toks = [...refs].sort((a, b) => b.token.length - a.token.length);
  let rest = text;
  while (rest) {
    let best: { at: number; r: (typeof refs)[number] } | null = null;
    for (const r of toks) { const at = rest.indexOf(r.token); if (at >= 0 && (!best || at < best.at)) best = { at, r }; }
    if (!best) { out.push(plain(rest)); break; }
    if (best.at) out.push(plain(rest.slice(0, best.at)));
    out.push(refChip(best.r));
    rest = rest.slice(best.at + best.r.token.length);
  }
  return out;
}
