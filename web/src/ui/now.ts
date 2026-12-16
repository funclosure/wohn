// Point at a block and it says what it's doing (FUN-184, 12-13: "when it's working on someting, can we have
// something to show when I hover my cursor onto it"): a small card by the block with its state and how long it's been
// in it, its own line if it set one (`wohn doing`, FUN-181), its latest step (the tool it's running, or the last thing
// it said), what it asks if it waits on you, and its folder. Read from /api/now when you point, and again every few
// seconds while you stay. Only with a mouse: a tap opens the session instead.
import "./now.css";
import { statusLineEl } from "./statusline.ts";
import { usable, shortSite } from "./sites.ts";
import { api, messaged, type Now } from "../api.ts";
import { el } from "./common.ts";
import { gist } from "./chat/md.ts";
import { stateOf, tagFocus, type Block } from "../scene/blocks.ts";
import { topicsOfSession, projectOfTopic, whoChip } from "./topics.ts";
import { projIcon } from "./projicon.ts";

const card = el("div", "now-card");
card.hidden = true; card.setAttribute("role", "tooltip");
document.body.append(card);

let on: Block | null = null, timer: ReturnType<typeof setTimeout> | undefined, at = { x: 0, y: 0 }, seq = 0;
const kept = new Map<string, { t: number; now: Now }>();

/** the pointer is over this block (or none), at x, y on the page */
export function pointAt(b: Block | null, x: number, y: number) {
  at = { x, y };
  tagFocus.block = b;                                     // (its tag shows whole: FUN-229)
  if (b === on) { if (b) place(); return; }
  on = b; clearTimeout(timer); seq++;
  if (!b) { card.hidden = true; return; }
  const mine = seq;
  // a moment's wait, so passing over a block on the way somewhere doesn't flash a card
  timer = setTimeout(() => show(b, mine), kept.has(b.s.key) ? 120 : 280);
}
async function show(b: Block, mine: number) {
  const k = kept.get(b.s.key);
  if (k) draw(b, k.now);
  if (!k || Date.now() - k.t > 2500) {
    const now = await api.now(b.s.key).catch(() => null);
    if (mine !== seq) return;
    if (now) { kept.set(b.s.key, { t: Date.now(), now }); draw(b, now); }
    else if (!k) draw(b, null);
  }
  timer = setTimeout(() => { if (mine === seq) show(b, mine); }, 3000);
}

const ago = (iso: string | null | undefined) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? "under a minute" : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`;
};
const home = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");
const WORD = { busy: "Working", waiting: "Waiting for you", idle: "Idle", asleep: "Asleep" } as const;
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** a state, each phrase between its dots kept whole, so a long one wraps at a dot (FUN-216) */
function stateEl(text: string) {
  const e = el("span", "now-state");
  text.split(" · ").forEach((t, i) => { if (i) e.append(" · "); e.append(el("span", "now-phrase", t)); });
  return e;
}

function draw(b: Block, n: Now | null) {
  const s = b.s, st = stateOf(s);
  const head = el("div", "now-head");
  head.append(el("i", `now-dot ${st}`), el("b", "", s.name));
  // since when: busy, the turn it's in; idle, the last thing it did; waiting, its last step (or, when it said it waits
  // on you itself, since it said so)
  const said = s.status !== "waiting" && s.doing?.waiting ? new Date(s.doing.at).toISOString() : null;
  const since = st === "busy" ? n?.turn : st === "idle" ? n?.last : (said ?? n?.step?.at ?? n?.last);
  // (asleep: Claude Code retired it for idling; it wakes when you talk to it, FUN-206)
  if (s.asleep) head.append(stateEl(s.asleep.waking ? "Waking…" : `Asleep since ${clock(s.asleep.since)} · wakes when you talk to it`));
  else head.append(stateEl(WORD[st] + (since ? (st === "idle" ? ` · ${ago(since)}` : ` · for ${ago(since)}`) : "")));
  const parts: HTMLElement[] = [head];
  const doing = n?.doing ?? s.doing;
  if (doing) parts.push(el("div", "now-doing" + (doing.waiting ? " waiting" : ""), doing.text));
  // (its topic: what it's on, who that waits on, and what's next: FUN-228, the person's "B")
  const tp = topicsOfSession(s)[0];
  if (tp) {
    const d = el("div", "now-topic"), top = el("span", "tp-top");
    top.append(projIcon(projectOfTopic(tp), "pj-ic tp-ic"), el("b", "tp-title", tp.title), whoChip(tp));
    d.append(top);
    if (tp.next) d.append(el("span", "tp-next", tp.next));
    parts.push(d);
  }
  // (what it asked with `wohn ask`, open)
  for (const q of s.posed ?? []) { const a = el("div", "now-ask"); a.append(el("span", "now-label", "Asks"), document.createTextNode(" " + q.text)); parts.push(a); }
  const ask = n?.ask ?? s.ask;
  if (st === "waiting" && ask) {
    const a = el("div", "now-ask");
    a.append(el("span", "now-label", ask.kind === "permission" ? "Asks to" : ask.kind === "question" ? "Asks" : "Waits for"), document.createTextNode(" " + ask.text));
    parts.push(a);
  }
  if (n?.step) {
    const row = el("div", "now-step" + (n.step.who === "tool" ? " tool" : ""));
    row.append(el("span", "now-label", st === "busy" ? "Now" : "Last"));
    const txt = el("span", "now-text");
    if (n.step.who === "tool") txt.textContent = n.step.text;
    else txt.innerHTML = gist(n.step.text, 160).html;
    row.append(txt);
    parts.push(row);
  } else if (!n) parts.push(el("div", "now-step", "…"));
  // (its status line, the person's own, FUN-219)
  if (s.statusline) { const d = el("div", "now-sl"); d.append(statusLineEl(s.statusline)); parts.push(d); }
  const foot = el("div", "now-foot", home(s.cwd) + (messaged(s) ? " · in a terminal" : ""));
  // (what it hosts: the card follows the pointer, so it only says; its window's head has the link, FUN-222)
  for (const u of usable(s.sites)) foot.append(" · ", el("span", "now-site", "↗ " + shortSite(u)));
  parts.push(foot);
  card.replaceChildren(...parts);
  card.className = `now-card ${st}`;
  card.hidden = false;
  place();
}
function place() {
  if (card.hidden) return;
  const w = card.offsetWidth, h = card.offsetHeight;
  let x = at.x + 18, y = at.y + 16;
  if (x + w > innerWidth - 10) x = at.x - 18 - w;
  if (y + h > innerHeight - 10) y = at.y - 16 - h;
  card.style.left = `${Math.max(10, Math.round(x))}px`; card.style.top = `${Math.max(10, Math.round(y))}px`;
}
