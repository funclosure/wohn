// A session's conversation, read from its transcript and written to from a line at the bottom. It learns from
// an earlier hub app's session chat (its histNodes, appendHist, loadEarlier, pollTail, renderWorking,
// applyQueue): it starts at the latest page and loads older pages as you scroll up, keeping your place; the live tail
// is read on every 1.2 s; Claude's words are Markdown, rendered; tool calls are one quiet line each, and a run of
// more than three folds; your pictures show as pictures; a day gets a header and a turn its time. While the session
// works its last line says so; while it waits for you, a card above the line says on what, and where to answer.
//
// One Chat is shared by the session's window and its full-screen view, so going full screen keeps your place.
import { sendingWords } from "./sending.ts";
import { splitRefs, withChips } from "../mention.ts";
import { api, paneName, typedIn, messaged, type Status, type Dialog, type Topic } from "../../api.ts";
import { el, sessionOf, state, toast } from "../common.ts";
import { said, type Item, type Who, type QueueOp, type Pending } from "./data.ts";
import { markdown } from "./md.ts";
import { Composer, putBack, type Pic } from "./composer.ts";
import { post, onOut, outsFor, keyNow, pctOf, retry, withoutFailed, take, type Out } from "./outbox.ts";
import { ICON, SPARK } from "./icons.ts";
import { pasteParts, pastedEl } from "./paste.ts";
import { miniBlock, drawMini } from "../miniblock.ts";
import { Pad, type Answer } from "../answering.ts";
import { openViewer } from "./viewer.ts";
import { shownCard } from "../shown-card.ts";
import { videoLines, videoBox, videoThumb, vidsOf, leftOf } from "./videos.ts";
import "./chat.css";
import { listenBtn } from "../listen.ts";
import { voiceHooks, voiceSent, voiceReply } from "../voice.ts";

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const dayFmtYear = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const dayKey = (d: Date) => d.toDateString();
function dayLabel(d: Date) {
  const now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(now)) return "Today";
  if (dayKey(d) === dayKey(y)) return "Yesterday";
  return (d.getFullYear() === now.getFullYear() ? dayFmt : dayFmtYear).format(d);
}
const timeOf = (at?: string) => (at ? timeFmt.format(new Date(at)) : "");
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
export function elapsed(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

/** Copy buttons on code blocks, as in an earlier hub app. */
export function withCopy(host: HTMLElement) {
  for (const box of host.querySelectorAll<HTMLElement>(".code")) {
    const b = el("button", "code-copy");
    b.innerHTML = ICON.copy; b.title = "Copy";
    b.onclick = async (e) => {
      e.stopPropagation();
      try { await navigator.clipboard.writeText(box.querySelector("pre")!.textContent ?? ""); } catch { return; }
      b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1400);
    };
    box.append(b);
  }
  return host;
}
export function pictures(urls: string[], cls = "c-pics", named = false) {
  const box = el("div", cls + (named && urls.length > 1 ? " many" : ""));
  urls.forEach((u, i) => {
    const b = el("button", "c-pic"), im = el("img");
    im.src = u; im.alt = pictureName(u) || "Picture"; im.loading = "lazy"; im.decoding = "async";
    im.onerror = () => { b.classList.add("gone"); b.textContent = "Picture not found"; };
    b.onclick = (e) => { e.stopPropagation(); openViewer(urls, i); };
    b.append(im);
    // (a reply's pictures, FUN-275: side by side, in its order, each with its file's name under it)
    if (named) { const f = el("figure", "c-fig"), n = pictureName(u); f.append(b, el("figcaption", "c-pic-name", n)); f.title = n; box.append(f); }
    else box.append(b);
  });
  return box;
}
/** a picture's file name, from its URL (a path met in a conversation), or "" */
export function pictureName(u: string): string {
  try { return (new URL(u, location.href).searchParams.get("path") ?? "").split("/").pop() ?? ""; } catch { return ""; }
}
function linkify(text: string) {
  const f = document.createDocumentFragment();
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g)) {
    f.append(text.slice(at, m.index));
    const a = el("a", "", m[0]); a.href = m[0]; a.target = "_blank"; a.rel = "noopener noreferrer";
    f.append(a); at = m.index! + m[0].length;
  }
  f.append(text.slice(at));
  return f;
}

interface Sending { text: string; pics: Pic[]; state: "sending" | "sent" | "failed"; el: HTMLElement; why?: string; at: number; held?: string; sentAt?: number; tEl?: HTMLElement }
interface End { day: string | null; who: Who | null }

export class Chat {
  el = el("div", "chat");
  composer = new Composer();
  key: string | null = null;
  /** asked by the waiting card: show the session's terminal (a background session's question is answered there) */
  onTerminal: () => void = () => {};
  onEscape: () => void = () => {};

  private scroller = el("div", "c-scroll");
  private col = el("div", "c-col");
  private olderEl = el("div", "c-older");
  private itemsEl = el("div", "c-items");
  private queuedEl = el("div", "c-queued");
  private sendingEl = el("div", "c-sending");
  private outEl = el("div", "c-outs");          // (on their way: videos still going up, FUN-293; always last)
  private heldEl = el("div", "c-outs");         // (held for it asleep and not sent, FUN-299: from the room, so a reload keeps them)
  private heldSig = "";
  private workingEl = el("div", "c-working");
  private latestB = el("button", "c-latest");
  private waitEl = el("div", "c-wait");
  private gen = 0;
  private older: number | null = null;
  private next: number | null = null;
  private loading = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stick = true;
  private newCount = 0;
  private shown = 0;
  private queue: { text: string; from?: string }[] = [];
  private sending: Sending[] = [];
  private end: End = { day: null, who: null };
  private status: Status = "idle";
  private waitingFor: string | null = null;
  private pending: Pending | null = null;
  private turnAt: number | null = null;       // when the turn it's working on started (your last line)
  private busySince: number | null = null;
  private waitSig = "";
  // its question as its screen shows it (FUN-186: answered here with a tap, as the room's slip does, not in the
  // terminal); undefined: not read yet. `reading` drops a read that comes back after a newer one
  private dialog: Dialog | null | undefined = undefined;
  private reading = 0;
  private answering: string | null = null;     // the choice being answered, while it is
  private answered: string | null = null;      // the last one answered, until the session moves on
  private failed: string | null = null;        // why the last answer didn't land (it says to use the terminal)
  private pad = new Pad("cw-choice", (a, said) => this.answer(a, said));   // its choices, and what's typed and ticked there (FUN-190)
  private askSig = "";                         // what it asks, as last seen (a change: read its screen again)
  private readOnly = false;                    // it can't be said to from here (a Codex session in a terminal with no daemon)

  constructor() {
    this.latestB.innerHTML = ICON.down + "<span></span>";
    this.latestB.onclick = () => this.toBottom(true);
    this.col.append(this.olderEl, this.itemsEl, this.queuedEl, this.sendingEl, this.heldEl, this.outEl, this.workingEl);
    this.scroller.append(this.col);
    const foot = el("div", "c-foot");
    // (where a question this thread asked sits, full width, in a full-screen window: ui/asks.ts moves it here, FUN-264)
    const dock = el("div", "c-dock"); dock.id = "chat-dock";
    this.aboutEl.hidden = true;
    foot.append(this.latestB, this.waitEl, dock, this.aboutEl, this.composer.el);
    this.el.append(this.scroller, foot);
    this.scroller.addEventListener("scroll", () => this.onScroll(), { passive: true });
    this.composer.onSend = (t, p, skip) => this.send(t, p, skip);
    this.composer.onSpeak = (w) => this.speakTo(w);
    this.composer.onPost = (text, pics, vids, skip) => {
      if (!this.key) return;
      post({ key: this.key, text, pics, vids, skip, about: this.about?.id });
      this.toBottom(true);
    };
    onOut(({ o, what, text, held }) => {
      if (keyNow(o.key) !== this.key) return;
      if (what === "progress") { const t = this.outEl.querySelector<HTMLElement>(`[data-out="${o.id}"] .c-out-t`); if (t) this.outStatus(o, t); return; }
      // (sent: it's a line sent as any other now, settled once the transcript has it)
      if (what === "sent" && text !== undefined) {
        const it: Sending = { text, pics: o.pics, state: "sent", el: el("div"), at: Date.now(), ...(held ? { held } : {}) };
        this.sending.push(it); this.drawSending(it); this.sendingEl.append(it.el);
        this.turnAt = Date.now();
        if (held) { this.heldSig = "-"; this.drawHeld(); }
      }
      this.drawOuts();
    });
    // (Answer it: to its question, above the composer)
    this.composer.onAnswerIt = () => { this.waitEl.scrollIntoView({ block: "nearest", behavior: "smooth" }); this.waitEl.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true }); };
    this.composer.onEscape = () => this.onEscape();
    this.workingEl.hidden = true;
    new ResizeObserver(() => { if (this.stick) this.scroller.scrollTop = this.scroller.scrollHeight; }).observe(this.scroller);
    // (a picture that loads late grows the chat: kept at the end if it was there, FUN-256)
    this.scroller.addEventListener("load", (e) => { if (e.target instanceof HTMLImageElement && this.stick) this.scroller.scrollTop = this.scroller.scrollHeight; }, true);
  }

  // ---------- which session ----------
  open(key: string) {
    if (this.key === key && this.timer !== undefined) { this.refresh(); return; }
    if (this.key !== key) this.reset(key);
    this.refresh();
    if (this.next === null) this.loadLatest(); else this.tick();
  }
  /** The same session under a new key (woken, or the room's agent on another tool: FUN-249): read it there, and keep
   *  what you sent that hasn't shown up yet, to settle once it does. */
  follow(key: string) {
    if (this.key === key) return this.open(key);
    const keep = this.sending.filter((s) => s.state !== "failed");
    this.reset(key);
    this.sending = keep;
    for (const s of keep) this.sendingEl.append(s.el);
    this.refresh();
    this.loadLatest();
  }
  /** where you were reading, kept while the terminal shows (hidden, a scroller forgets it: FUN-226) */
  private kept: { top: number; stick: boolean } | null = null;
  keepPlace() { this.kept = { top: this.scroller.scrollTop, stick: this.stick }; }
  backToPlace() {
    const k = this.kept; this.kept = null;
    if (!k) return;
    this.stick = k.stick;
    this.scroller.scrollTop = k.stick ? this.scroller.scrollHeight : k.top;
  }
  /** Stop reading (the window closed, or shows the terminal). What's shown stays, for coming back. */
  pause() { clearTimeout(this.timer); this.timer = undefined; }
  private reset(key: string) {
    this.aboutTopic(null);
    this.pause();
    this.gen++;
    this.key = key;
    this.older = null; this.next = null; this.loading = false; this.stick = true; this.newCount = 0; this.shown = 0;
    this.queue = []; this.sending = []; this.end = { day: null, who: null };
    this.turnAt = null; this.busySince = null; this.pending = null; this.waitingFor = null; this.waitSig = "-";
    this.dialog = undefined; this.reading++; this.answering = null; this.answered = null; this.askSig = "";
    this.composer.block(null); this.composer.ask(false); this.readOnly = false;
    this.itemsEl.replaceChildren(); this.queuedEl.replaceChildren(); this.sendingEl.replaceChildren();
    this.olderEl.textContent = ""; this.olderEl.className = "c-older";
    this.waitEl.replaceChildren(); this.waitEl.classList.remove("on");
    this.updateLatest();
    this.drawOuts();
    this.heldSig = "-"; this.drawHeld();
  }
  /** The room changed: the session's name, kind and state. */
  refresh() {
    const s = sessionOf(this.key);
    if (!s) { this.composer.use(this.key ?? "", "", ""); this.composer.block("This session has ended."); this.pause(); return; }
    this.composer.use(s.key, `Message ${s.name}…`, typedIn(s)
      ? "Enter to send · Shift+Enter for a new line · typed into the session, as you"
      : s.can.say ? `Enter to send · Shift+Enter for a new line · it runs in ${paneName(s)}, so this arrives as a message from Wohn`
      : `It runs in ${paneName(s)}, where Wohn can only read it`, s.was);
    // (read only: a Codex session in a terminal, with no daemon to reach it through)
    if (!s.can.say !== this.readOnly) { this.readOnly = !s.can.say; this.composer.block(this.readOnly ? `It runs in ${paneName(s)}: talk to it there` : null); }
    this.setStatus(s.status, s.waitingFor ?? null, this.pending);
    // (its replies wear its block and name as they are now: changed in its window, FUN-218)
    for (const m of this.el.querySelectorAll<HTMLElement>(".c-who .mb")) drawMini(m, { ...s, status: "idle" });
    for (const n of this.el.querySelectorAll<HTMLElement>(".c-who .c-name")) n.textContent = s.name;
    this.drawHeld();
  }
  focus() { this.composer.focus(); }
  addPictures(files: File[]) { return this.composer.addFiles(files); }
  // ---------- a topic you're talking about, here (FUN-266) ----------
  // (its title over the line you write: what you send goes to this session about it, and is added to its log, as the
  // talk bar does when aimed at a topic; × takes it off, and it's off once the window turns to another session)
  private about: Topic | null = null;
  private aboutEl = el("div", "c-about");
  aboutTopic(t: Topic | null) {
    this.about = t;
    this.aboutEl.hidden = !t;
    if (!t) { this.aboutEl.replaceChildren(); return; }
    const x = el("button", "c-about-x", "×"); x.type = "button"; x.title = "Not about it any more"; x.ariaLabel = x.title;
    x.onmousedown = (e) => e.preventDefault();
    x.onclick = () => { this.aboutTopic(null); this.composer.focus(); };
    this.aboutEl.replaceChildren(el("span", "c-about-l", "About"), el("b", "c-about-t", t.title), el("span", "c-about-n", "· added to its log"), x);
    this.composer.focus();
  }
  /** a file dragged over the window: its message box lights up, where a drop lands (FUN-257) */
  dropping(on: boolean) { this.composer.el.classList.toggle("drop", on); }

  // ---------- reading ----------
  private async loadLatest() {
    const key = this.key, gen = this.gen;
    if (!key) return;
    this.loading = true;
    this.olderEl.textContent = "Loading…"; this.olderEl.className = "c-older loading";
    try {
      const p = await said.page(key, null, 30);
      if (gen !== this.gen) return;
      this.loading = false;
      this.older = p.older; this.next = p.next;
      this.append(p.items, false);
      this.applyQueue(p.queue, true);
      this.setStatus(p.status, p.waitingFor, p.pending);
      this.markOlder();
      this.toBottom(false);
      // fill the view: a short page, or one of only tool calls, isn't enough to scroll
      for (let i = 0; i < 4 && this.older !== null && this.scroller.scrollHeight <= this.scroller.clientHeight + 200; i++) {
        await this.loadOlder();
        if (gen !== this.gen) return;
      }
    } catch (e) {
      if (gen !== this.gen) return;
      this.loading = false;
      this.olderEl.textContent = `Couldn't read this conversation: ${(e as Error).message}`;
      this.olderEl.className = "c-older failed";
    }
    if (gen === this.gen) this.tick();
  }
  private async loadOlder() {
    const key = this.key, gen = this.gen;
    if (!key || this.loading || this.older === null) return;
    this.loading = true;
    this.olderEl.textContent = "Loading earlier…"; this.olderEl.className = "c-older loading";
    try {
      for (let tries = 0; tries < 3; tries++) {
        const p = await said.page(key, this.older, 30);
        if (gen !== this.gen) return;
        this.older = p.older;
        if (p.items.length) { this.prepend(p.items); break; }
        if (this.older === null) break;
      }
    } catch {
      if (gen !== this.gen) return;
    }
    this.loading = false;
    this.markOlder();
  }
  private markOlder() {
    if (this.older !== null) { this.olderEl.textContent = ""; this.olderEl.className = "c-older more"; return; }
    const first = this.itemsEl.querySelector<HTMLElement>("[data-at]")?.dataset.at;
    this.olderEl.className = "c-older start";
    this.olderEl.textContent = this.shown ? `The start of this conversation${first ? " · " + dayLabel(new Date(first)) : ""}` : "Nothing said here yet.";
  }
  private async tick() {
    clearTimeout(this.timer);
    const key = this.key, gen = this.gen;
    if (!key || this.next === null) return;
    try {
      for (let i = 0; i < 4; i++) {
        const from = this.next;
        const t = await said.tail(key, from);
        if (gen !== this.gen) return;
        // (another read got there first, from the same place: its items are in already. Codex's reads take longer than
        // a transcript's, so two can overlap)
        if (this.next !== from) break;
        if (t.restart) { this.reset(key); this.loadLatest(); return; }
        this.next = t.next;
        if (t.items.length) this.append(t.items, true);
        this.applyQueue(t.queue, false);
        for (const tid of t.errors) this.itemsEl.querySelector(`.c-tool[data-tid="${CSS.escape(tid)}"]`)?.classList.add("error");
        this.setStatus(t.status, t.waitingFor, t.pending);
        if (!t.more) break;
      }
    } catch {}
    if (gen !== this.gen) return;
    clearTimeout(this.timer);                            // (two reads that overlapped leave one timer, not two)
    this.timer = setTimeout(() => this.tick(), document.hidden ? 5000 : 1200);
  }

  // ---------- drawing what was said ----------
  private nodes(items: Item[], end: End, into: HTMLElement | DocumentFragment) {
    let run: HTMLElement | null = null;
    const lastRun = () => (into instanceof HTMLElement ? into.lastElementChild as HTMLElement | null : null);
    for (const it of items) {
      const d = it.at ? new Date(it.at) : null;
      if (d && dayKey(d) !== end.day) {
        end.day = dayKey(d);
        const sep = el("div", "c-day"); sep.dataset.day = end.day;
        sep.append(el("span", "", dayLabel(d)));
        into.append(sep); run = null; if (end.who === "tool") end.who = "agent";
      }
      if (it.who === "tool") {
        if (end.who !== "tool" && end.who !== "agent") into.append(this.claudeHead(it));
        if (!run) { const l = lastRun(); run = l?.matches(".c-tools") && end.who === "tool" ? l : null; }
        if (!run) { run = el("div", "c-tools"); into.append(run); }
        addTool(run, it);
        end.who = "tool";
        continue;
      }
      run = null;
      // a helper's report back (FUN-340): on Claude's side, one line that opens to the report, never yours
      if (it.who === "report") {
        if (end.who !== "tool" && end.who !== "agent") into.append(this.claudeHead(it));
        into.append(reportEl(it));
        end.who = "tool";
        continue;
      }
      if (it.who === "agent") {
        if (end.who !== "tool" && end.who !== "agent") into.append(this.claudeHead(it));
        const m = el("div", "c-m claude md");
        if (it.ends) m.dataset.ends = "1";
        m.innerHTML = markdown(it.text);
        withCopy(m);
        if (it.cut) m.append(el("div", "c-cut", "Cut here: the rest is in the transcript."));
        { const said = it.text; if (said.trim()) m.append(listenBtn(() => said)); }   // (read aloud, whole: FUN-333)
        if (it.pics?.length) m.append(pictures(it.pics, "c-pics c-said-pics", true));   // (pictures the reply named: FUN-256)
        // (one it named that's no longer there, quietly: FUN-275)
        for (const g of it.gone ?? []) m.append(el("div", "c-pic-gone", `${g.split("/").pop()}: no longer there`));
        into.append(m);
      } else if (it.who === "you") {
        const m = el("div", "c-m you");
        if (it.at) m.dataset.at = it.at;
        if (it.pics?.length) m.append(pictures(it.pics));
        // (videos you sent, from their lines: FUN-257)
        const v = videoLines(it.text);
        if (v.videos.length) m.append(videoBox(v.videos));
        if (v.text) {
          // (the topics and sessions you named, as chips; the block the room attached for them left out: FUN-251)
          const { text, refs } = splitRefs(v.text);
          const b = el("div", "c-b");
          for (const p of pasteParts(text)) b.append(...(p.pasted ? [pastedEl(p.text, 280, "pasted block")] : withChips(p.text, refs, linkify)));
          m.append(b);
        }
        m.append(el("div", "c-t", timeOf(it.at)));
        into.append(m);
      } else if (it.who === "peer") {
        const m = el("div", "c-m peer");
        if (it.at) m.dataset.at = it.at;
        const h = el("div", "c-from");
        h.append(el("b", "", it.from ?? "Another session"), el("span", "c-t", "  " + timeOf(it.at)));
        const body = el("div", "md"); body.innerHTML = markdown(it.text.replace(/<artifact-content-authored-by-others\/>[\s\S]*$/, "").trim());
        m.append(h, withCopy(body));
        if (it.pics?.length) m.append(pictures(it.pics));
        into.append(m);
      } else {
        into.append(el("div", "c-note", it.text));
      }
      end.who = it.who;
      if (it.who === "you" || it.who === "peer") this.turnAt = it.at ? Date.parse(it.at) : this.turnAt;
    }
  }
  private claudeHead(it: Item) {
    const h = el("div", "c-who");
    if (it.at) h.dataset.at = it.at;
    const s = sessionOf(this.key);
    // (its own block, small, and its name: which is which at a glance, FUN-218; the room's agent by its name, FUN-217)
    const mk = s ? miniBlock({ ...s, status: "idle" }, "s") : Object.assign(el("span", "c-spark"), { innerHTML: SPARK });
    h.append(mk, el("b", "c-name", s?.name ?? "Claude"));
    // (another agent than Claude Code says which, beside its name: "Codex"; a mark of its own can go here later)
    if (s && s.agent !== "claude") h.append(el("span", "c-agent", s.agentName));
    h.append(el("span", "c-t", timeOf(it.at)));
    return h;
  }
  private append(items: Item[], live: boolean) {
    if (!items.length) return;
    const shown = items.filter((i) => i.who !== "tool").length;
    this.nodes(items, this.end, this.itemsEl);
    this.shown += items.length;
    // (a line we sent settles however its turn comes: live, or in a page read while it was on its way: FUN-249)
    this.settleSending(items);
    if (live) {
      if (!this.stick) { this.newCount += shown; this.updateLatest(); }
    }
    this.markEnds();
    if (this.stick) this.toBottom(false);
  }
  /** the reply that ends each turn: as its record says (Claude Code's stop_reason end_turn, so a note after it, a
   *  background task finishing, doesn't hide it); where there's no such word (Codex, Pi), the last of its lines before
   *  your next one, or before the end once it's no longer working. Listen shows under those; under its working lines
   *  ("Filing it now.") only on hover (FUN-333) */
  private markEnds() {
    let last: Element | null = null;
    for (const n of this.itemsEl.children) {
      if (n.matches(".c-m.claude")) { n.classList.toggle("turn-end", (n as HTMLElement).dataset.ends === "1"); last = n; }
      else if (n.matches(".c-m.you, .c-m.peer")) { last?.classList.add("turn-end"); last = null; }
    }
    if (last && this.status !== "busy") last.classList.add("turn-end");
  }
  private prepend(items: Item[]) {
    const frag = document.createDocumentFragment(), end: End = { day: null, who: null };
    this.nodes(items, end, frag);
    const first = this.itemsEl.firstElementChild as HTMLElement | null;
    if (first?.matches(".c-day") && first.dataset.day === end.day) first.remove();
    const h = this.scroller.scrollHeight, top = this.scroller.scrollTop;
    this.itemsEl.prepend(frag);
    this.shown += items.length;
    this.markEnds();
    this.scroller.scrollTop = top + (this.scroller.scrollHeight - h);     // what you were reading stays put
  }

  // ---------- the queue: lines sent while it worked, until it takes them ----------
  private applyQueue(ops: QueueOp[], fresh: boolean) {
    if (fresh) this.queue = [];
    if (!ops.length && !fresh) return;
    for (const q of ops) {
      if (q.op === "enqueue") { this.queue.push({ text: q.text, from: q.from }); this.settleSending([{ who: "you", text: q.text }]); }
      else if (q.op === "dequeue") this.queue.shift();
      else { const i = this.queue.findIndex((x) => x.text === q.text); if (i >= 0) this.queue.splice(i, 1); }
    }
    this.queuedEl.replaceChildren(...this.queue.map((q) => {
      const m = el("div", "c-m " + (q.from ? "peer" : "you") + " queued");
      m.append(el("div", "c-q", q.from ? `Queued · from ${q.from}` : "Queued · it takes this when it's ready"));
      const { text, refs } = splitRefs(q.text);
      const b = el("div", "c-b"); b.append(...withChips(text, refs, linkify)); m.append(b);
      return m;
    }));
    if (this.stick) this.toBottom(false);
  }

  // ---------- sending ----------
  /** words spoken with right ⌥ while the box is empty (FUN-339): sent at once, as voice mode, and the reply that ends
   *  its turn read aloud (followed by talk.ts, so it's read even once the window is closed). Never into a question or a
   *  permission that waits: then they're put in the box, unsent, and a line says why */
  private speakTo(w: string) {
    const key = this.key, s = sessionOf(key);
    if (!key || !s) { this.composer.putWords(w); return; }
    if (s.status === "waiting" || this.status === "waiting") {
      this.composer.putWords(w);
      toast(`${s.name} is waiting for an answer first: your words are in the box, unsent`);
      return;
    }
    voiceSent(key);
    void this.send(w, [], false, true);
  }
  private async send(text: string, pics: Pic[], skip = false, spoken = false) {
    const key = this.key, s = sessionOf(key);
    if (!key || !s) return;
    const it: Sending = { text, pics, state: "sending", el: el("div"), at: Date.now() };
    this.sending.push(it);
    this.drawSending(it);
    this.sendingEl.append(it.el);
    this.toBottom(true);
    try {
      const r = await api.say(key, text, pics.map((p) => ({ type: p.type, data: p.data })), skip, this.about?.id, spoken);
      it.state = "sent"; it.sentAt = Date.now();
      if (spoken) voiceHooks.follow(key, r.from, text);
      if (r.held) { it.held = r.held; this.heldSig = "-"; }   // (its failure can come before this answer: drawn again below)
      this.turnAt = Date.now();
    } catch (e) {
      it.state = "failed"; it.why = (e as Error).message;
      if (spoken) voiceReply(key, "");
    }
    if (it.el.isConnected) this.drawSending(it);
    if (it.held) this.drawHeld();
  }
  private drawSending(it: Sending) {
    const m = el("div", "c-m you sending " + it.state);
    if (it.pics.length) m.append(pictures(it.pics.map((p) => p.url)));
    const v = videoLines(it.text);
    if (v.videos.length) m.append(videoBox(v.videos));
    if (v.text) { const b = el("div", "c-b"); b.append(linkify(v.text)); m.append(b); }
    const st = el("div", "c-t");
    if (it.state === "failed") {
      const retry = el("button", "c-retry", "Try again");
      st.replaceChildren(el("span", "c-out-bad", `Not sent: ${it.why ?? "the server didn't answer"}`), sepThen(retry));
      retry.onclick = () => { it.el.remove(); this.sending = this.sending.filter((x) => x !== it); this.send(it.text, it.pics); };
      st.append(takeBackX(it.why, () => {
        it.el.remove(); this.sending = this.sending.filter((x) => x !== it);
        const v = vidsOf(it.text);
        putBack(this.key!, { text: v.text, pics: it.pics, vids: v.vids }, { inPrompt: stillInPrompt(it.why) });
        this.composer.focus();
      }));
    } else { st.textContent = sendingWords(it.state, Date.now(), it.at, it.sentAt); it.tEl = st; this.tickSending(); }
    m.append(st);
    it.el.replaceWith(m); it.el = m;
  }
  /** the waiting ones' words, once a second while any waits */
  private sendingT: ReturnType<typeof setInterval> | undefined;
  private tickSending() {
    if (this.sendingT !== undefined) return;
    this.sendingT = setInterval(() => {
      const waiting = this.sending.filter((x) => (x.state === "sending" || x.state === "sent") && x.tEl?.isConnected);
      if (!waiting.length) { clearInterval(this.sendingT); this.sendingT = undefined; return; }
      for (const x of waiting) { const w = sendingWords(x.state as "sending" | "sent", Date.now(), x.at, x.sentAt); if (x.tEl!.textContent !== w) x.tEl!.textContent = w; }
    }, 1000);
  }
  // ---------- on their way (FUN-293) ----------
  private drawOuts() {
    const os = outsFor(this.key);
    this.outEl.replaceChildren(...os.map((o) => {
      const m = el("div", `c-m you sending out ${o.state}`);
      m.dataset.out = String(o.id);
      if (o.pics.length) m.append(pictures(o.pics.map((p) => p.url)));
      if (o.vids.length) { const box = el("div", "c-out-vids"); box.append(...o.vids.map((v) => videoThumb(v))); m.append(box); }
      if (o.text.trim()) { const b = el("div", "c-b"); b.append(linkify(o.text)); m.append(b); }
      const t = el("div", "c-t c-out-t");
      this.outStatus(o, t);
      m.append(t);
      return m;
    }));
    if (this.stick) this.toBottom(false);
  }
  // ---------- held for it asleep, and not sent (FUN-299) ----------
  // A line sent while it slept is held until it's up. If it didn't wake, or the line didn't go in, it says so here, where
  // it was sent, with why: Try again, or × to take it back into the message box (its words, pictures and videos).
  private drawHeld() {
    const hs = (state.room?.held ?? []).filter((h) => h.state === "failed" && this.key && keyNow(h.key) === this.key);
    const sig = hs.map((h) => h.id + h.why).join("|");
    // (its "Sent" stands for it no longer)
    for (const it of [...this.sending]) if (it.held && hs.some((h) => h.id === it.held)) { it.el.remove(); this.sending.splice(this.sending.indexOf(it), 1); }
    if (sig === this.heldSig) return;
    this.heldSig = sig;
    this.heldEl.replaceChildren(...hs.map((h) => {
      const m = el("div", "c-m you sending out failed"), v = vidsOf(h.text);
      if (h.pics.length) m.append(pictures(h.pics.map((f) => `/api/picture?file=${encodeURIComponent(f)}`)));
      if (v.vids.length) { const box = el("div", "c-out-vids"); box.append(...v.vids.map((x) => videoThumb(x))); m.append(box); }
      if (v.text) { const b = el("div", "c-b"); b.append(linkify(v.text)); m.append(b); }
      const t = el("div", "c-t c-out-t"), again = el("button", "c-retry", "Try again");
      again.onclick = () => { again.disabled = true; void api.held(h.id, "retry").catch(() => { again.disabled = false; }); };
      t.append(el("span", "c-out-bad", `Not sent: ${h.why ?? "it didn't go in"}`), sepThen(again));
      const x = takeBackX(h.why, () => {});
      x.onclick = async () => {
        x.disabled = true;
        try {
          const pics = await Promise.all(h.pics.map((f) => picOf(`/api/picture?file=${encodeURIComponent(f)}`)));
          await api.held(h.id, "drop");
          putBack(h.key, { text: v.text, pics: pics.filter((p): p is Pic => !!p), vids: v.vids }, { inPrompt: stillInPrompt(h.why) });
          this.composer.focus();
        } catch { x.disabled = false; }
      };
      t.append(x); m.append(t);
      return m;
    }));
    if (this.stick) this.toBottom(false);
  }
  private outStatus(o: Out, t: HTMLElement) {
    const b = (label: string, f: () => void) => { const x = el("button", "c-retry", label); x.onclick = f; return x; };
    const dot = () => document.createTextNode(" · ");
    const bad = o.vids.filter((v) => v.failed);
    if (o.state === "stuck") {
      // (one refused says why: too big, or the Mac's disk, FUN-315)
      t.replaceChildren(el("span", "c-out-bad", bad.length > 1 ? `${bad.length} videos didn't go up` : `One video didn't go up: ${bad[0].failed}`), dot(),
        b("Try again", () => retry(o)), dot(), b(o.vids.length > bad.length || o.text.trim() || o.pics.length ? "Send without it" : "Put it away", () => withoutFailed(o)));
      t.title = bad.map((v) => `${v.name}: ${v.failed}`).join("\n");
    } else if (o.state === "failed") {
      t.replaceChildren(`Not sent: ${o.why ?? "the server didn't answer"}`, dot(), b("Try again", () => retry(o)));
    } else if (o.state === "sending") t.replaceChildren("Sending…");
    else if (bad.length) t.replaceChildren(`Waiting for the connection · ${pctOf(o)}%`, dot(), b("Try again", () => retry(o)));
    else { const left = leftOf(o.vids); t.replaceChildren(`Sending · ${pctOf(o)}%${left ? ` · ${left}` : ""}`); }   // (FUN-315)
    // (× : back into the message box, its words and videos, nothing lost; not once it's being sent)
    if (o.state !== "sending") {
      const why = o.state === "failed" ? o.why : undefined;
      t.append(takeBackX(why, () => { if (take(o)) { putBack(o.key, o, { inPrompt: stillInPrompt(why) }); this.composer.focus(); } }));
    }
  }
  // a line we sent has shown up in the transcript (or its queue): the transcript's copy stands for it now
  private settleSending(items: Item[]) {
    for (const x of items) {
      if (x.who !== "you" && x.who !== "peer") continue;
      const t = norm(x.text), when = x.at ? Date.parse(x.at) : NaN;
      // (only a turn from about when it was sent: not an older line that happens to say the same)
      const i = this.sending.findIndex((s) => s.state !== "failed" && !(when < s.at - 60_000) && (s.text ? t.includes(norm(s.text).slice(0, 60)) : !!x.pics?.length));
      if (i >= 0) { this.sending[i].el.remove(); this.sending.splice(i, 1); }
    }
  }

  // ---------- working, waiting ----------
  private setStatus(status: Status, waitingFor: string | null, pending: Pending | null) {
    if (status === "busy" && this.status !== "busy") this.busySince = Date.now();
    if ((status === "busy") !== (this.status === "busy")) queueMicrotask(() => this.markEnds());
    this.status = status; this.waitingFor = waitingFor; this.pending = status === "waiting" ? pending : null;
    // working: the last line says so, with how long this turn has taken; asleep (FUN-206), that it's waking: what you
    // send now goes in once it's up
    const on = status === "busy" || status === "asleep";
    // (what was held for it and not sent says why, over this: it isn't waking then, FUN-299)
    const notSent = status === "asleep" && !sessionOf(this.key)?.asleep?.waking && (state.room?.held ?? []).some((h) => h.state === "failed" && !!this.key && keyNow(h.key) === this.key);
    if (notSent) this.workingEl.innerHTML = `<span>Asleep</span><span class="c-el">what you send wakes it, and goes in once it's up</span>`;
    else if (status === "asleep") this.workingEl.innerHTML = `<span class="c-dots"><i></i><i></i><i></i></span><span>Waking…</span><span class="c-el">what you send goes in once it's up</span>`;
    else if (on) {
      const since = this.turnAt && Date.now() - this.turnAt < 6 * 3600e3 ? this.turnAt : this.busySince ?? Date.now();
      this.workingEl.innerHTML = `<span class="c-dots"><i></i><i></i><i></i></span><span>Working</span><span class="c-el">${elapsed(Date.now() - since)}</span>`;
    }
    if (this.workingEl.hidden === on) { this.workingEl.hidden = !on; if (this.stick) this.toBottom(false); }
    this.drawWait();
  }
  private drawWait() {
    const s = sessionOf(this.key);
    const on = this.status === "waiting" && !!s;
    // Wohn can answer it: a background session (attached), or one in a terminal's pane it found (FUN-162, as the slip does)
    const typeable = on && (s!.can.terminal || !!s!.ask?.reach);
    const inPane = on && messaged(s!), protocol = on && s!.ask?.reach === "protocol";
    // it asks something else now (or nothing): what was read of its screen is old
    const ask = on ? JSON.stringify([this.waitingFor, this.pending, s!.can.say]) : "";
    if (ask !== this.askSig) { this.askSig = ask; this.dialog = undefined; this.answered = null; this.failed = null; this.reading++; }
    const sig = on ? JSON.stringify([ask, this.dialog ?? null, this.dialog === undefined, this.answering, this.answered, this.failed, typeable]) : "";
    if (sig === this.waitSig) return;
    this.waitSig = sig;
    this.waitEl.classList.toggle("on", on);
    // (a line typed now would land in its dialog: Enter asks first, Answer it or Skip the question and send)
    // (not where it's answered through its tool's API: the line goes in beside the question, as in its own terminal)
    this.composer.ask(on && typedIn(s!) && s!.can.answer === "screen");
    if (!on) { this.waitEl.replaceChildren(); return; }
    if (typeable && this.dialog === undefined) this.readScreen();
    const p = this.pending, d = this.dialog;
    const head = el("div", "cw-head");
    // (where it's seen at once, the card's top: sending, then answered or not, FUN-271)
    const state = this.answering ? el("span", "cw-state going", "Sending your answer…") : this.answered ? el("span", "cw-state", `✓ ${this.answered}`)
      : this.failed ? el("span", "cw-state cw-failed", "Not answered") : null;
    head.append(el("span", "cw-dot"), el("b", "", p?.questions ? "It asks you" : p ? "It asks to go ahead" : "Waiting for you"),
      el("span", "cw-why", p?.questions ? "" : this.waitingFor ?? ""), ...(state ? [state] : []));
    const body = el("div", "cw-body");
    // the choices: from its screen; until that's read, a single question's own options (numbered as its screen numbers
    // them; a multi-select's are ticked, and sent once its screen is read). Words and several picks: here too (FUN-190)
    const single = !!p?.questions && p.questions.length === 1;
    const choices = !typeable ? [] : d?.choices ?? (d === undefined && single
      ? p!.questions![0].options.map((o, i) => ({ n: i + 1, label: o.label, description: o.description, typed: false })) : []);
    const multi = d ? d.multi : single && !!p!.questions![0].multi;
    if (choices.length) {
      if (d?.tabs) body.append(el("div", "cw-parts", d.tabs));
      const q = d?.title || (single ? p!.questions![0].question : p?.questions ? p.text : "Do you want to proceed?");
      if (single && p!.questions![0].header && !d?.tabs) body.append(el("span", "cw-h", p!.questions![0].header!));
      body.append(el("p", "", q));
      if (p && !p.questions && p.detail) {
        const dd = el("div", "md"); dd.innerHTML = `<div class="code"><pre><code></code></pre></div>`; dd.querySelector("code")!.textContent = p.detail; body.append(dd);
      }
      const list = el("div", "cw-choices");
      list.append(this.pad.draw(choices, { multi, amend: !!d?.amend, busy: !!this.answering || (multi && !d), going: this.answering }));
      body.append(list);
      if (this.answering) body.append(el("p", "cw-note", "Answering…"));
      else if (this.answered) body.append(el("p", "cw-note", `✓ ${this.answered}`));
      else if (this.failed) body.append(el("p", "cw-note cw-failed", `Not answered: ${this.failed}`));
      else if (d === undefined) body.append(el("p", "cw-note", "Reading its screen…"));
    } else if (p?.questions) {
      for (const q of p.questions) {
        const box = el("div", "cw-q");
        if (q.header) box.append(el("span", "cw-h", q.header));
        box.append(el("p", "", q.question));
        const ol = el("ol", "cw-opts");
        for (const o of q.options) {
          const li = el("li");
          li.append(el("b", "", o.label));
          if (o.description) li.append(el("span", "", o.description));
          ol.append(li);
        }
        box.append(ol);
        if (q.multi) box.append(el("div", "cw-note", "You can pick more than one: answer it in its terminal."));
        body.append(box);
      }
    } else if (p) {
      const tool = /^mcp__.+?__(.+)$/.exec(p.tool)?.[1] ?? p.tool;
      body.append(el("p", "", p.tool === "ExitPlanMode" ? "It has a plan and asks you to approve it." : `It wants to use ${tool}.`));
      if (p.detail) {
        const dd = el("div", "md");
        dd.innerHTML = p.tool === "ExitPlanMode" ? markdown(p.detail) : `<div class="code"><pre><code></code></pre></div>`;
        if (p.tool !== "ExitPlanMode") dd.querySelector("code")!.textContent = p.detail;
        body.append(dd);
      } else body.append(el("p", "cw-note", p.text));
    } else if (!typeable || d !== undefined) body.append(el("p", "cw-note", "The transcript doesn't show what it waits on: its screen does."));
    else body.append(el("p", "cw-note", protocol ? "Reading what it asks…" : "Reading its screen…"));
    const act = el("div", "cw-act");
    if (protocol) {
      act.append(el("span", "cw-note", choices.length ? (multi ? "Tick, then Submit. Or answer in its terminal." : "Tap a choice to answer. Or answer in its terminal.") : "It can't be answered from here: answer it in its terminal."));
    } else if (typeable && inPane) {
      act.append(el("span", "cw-note", choices.length ? `Answered here, in its ${s!.host ?? "terminal"} pane. Or answer in the pane yourself.` : `It runs in ${paneName(s!)}: answer it there.`));
    } else if (typeable) {
      const b = el("button", choices.length ? "btn" : "btn primary");
      b.innerHTML = ICON.terminal + "<span>Open its terminal</span>";
      b.onclick = () => this.onTerminal();
      act.append(b, el("span", "cw-note", choices.length ? (multi ? "Tick, then Submit. Or answer on its screen." : "Tap a choice to answer. Or answer on its screen.") : "The question is on its screen there, as in a terminal."));
    } else {
      act.append(el("span", "cw-note", `It runs in ${paneName(s!)}: answer it there. Wohn can only message it and read it.`));
    }
    this.waitEl.replaceChildren(head, body, act);
    if (this.stick) this.toBottom(false);
  }
  /** its question, as its screen shows it now */
  private async readScreen() {
    const key = this.key, n = ++this.reading;
    let d: Dialog | null = null;
    try { d = key ? (await api.ask(key)).dialog : null; } catch {}
    if (n !== this.reading || key !== this.key) return;
    this.dialog = d;
    this.drawWait();
  }
  /** answer it, as the slip does: a choice, words in a row, or several ticks (checked against its screen there) */
  private async answer(a: Answer, label: string) {
    const key = this.key;
    if (!key || this.answering) return;
    this.answering = label; this.failed = null; this.drawWait();
    try {
      const r = await api.answer(key, a);
      if (key !== this.key) return;
      this.answering = null;
      if (r.next) { this.dialog = r.next; this.answered = null; }          // a question in parts: on to its next part
      else { this.answered = label; setTimeout(() => { if (key === this.key && this.status === "waiting") { this.dialog = undefined; this.answered = null; this.drawWait(); } }, 5000); }
    } catch (e) {
      this.answering = null; this.dialog = undefined;
      this.answered = null; this.failed = (e as Error).message;
      console.warn("wohn: not answered:", e);
    }
    this.drawWait();
  }


  // ---------- scrolling ----------
  private onScroll() {
    const sc = this.scroller;
    this.stick = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60;
    if (this.stick && this.newCount) this.newCount = 0;
    this.updateLatest();
    if (sc.scrollTop < 400) this.loadOlder();
  }
  private toBottom(smooth: boolean) {
    this.stick = true; this.newCount = 0;
    requestAnimationFrame(() => this.scroller.scrollTo({ top: this.scroller.scrollHeight, behavior: smooth ? "smooth" : "auto" }));
    this.updateLatest();
  }
  private updateLatest() {
    this.latestB.classList.toggle("on", !this.stick);
    this.latestB.querySelector("span")!.textContent = this.newCount ? `${this.newCount} new` : "Latest";
  }
}

/** a helper's report: "“what it was asked” reported back · its first words", folded; opened, the report formatted */
function reportEl(it: Item): HTMLElement {
  const d = el("details", "c-report") as HTMLDetailsElement;
  if (it.at) d.dataset.at = it.at;
  if (it.tid) d.dataset.tid = it.tid;
  const sum = el("summary");
  const start = it.text.replace(/[*_`#>\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
  sum.append(it.from ? el("b", "", `“${it.from}”`) : el("b", "", "A helper"), " reported back", el("span", "c-report-start", start ? ` · ${start}` : ""));
  const body = el("div", "c-report-body md");
  body.innerHTML = markdown(it.text);
  if (it.cut) body.append(el("div", "c-cut", "Cut here: the rest is in the transcript."));
  d.append(sum, withCopy(body));
  return d;
}
function addTool(run: HTMLElement, it: Item) {
  let list = run.querySelector<HTMLElement>(".c-tool-list");
  if (!list) { list = el("div", "c-tool-list"); run.append(list); }
  const row = el("div", "c-tool" + (it.error ? " error" : ""), it.text);
  row.title = it.text;
  if (it.tid) row.dataset.tid = it.tid;
  list.append(row);
  // (a picture the step read, viewed or wrote, under the run's lines: there even when they fold, FUN-256)
  if (it.pics?.length) {
    let shots = run.querySelector<HTMLElement>(".c-tool-pics");
    if (!shots) { shots = el("div", "c-pics c-tool-pics"); run.append(shots); }
    for (const u of it.pics) if (!shots.querySelector(`img[src="${CSS.escape(u)}"]`)) shots.append(...pictures([u]).children);
    const all = [...shots.querySelectorAll<HTMLImageElement>("img")].map((i) => i.getAttribute("src")!);
    shots.querySelectorAll<HTMLButtonElement>(".c-pic").forEach((b, i) => { b.onclick = (e) => { e.stopPropagation(); openViewer(all, i); }; });
  }
  // (what a `wohn show` step showed, as cards that keep working after the slip goes: FUN-260)
  if (it.cards?.length) {
    let box = run.querySelector<HTMLElement>(".c-shown-cards");
    if (!box) { box = el("div", "c-shown-cards"); run.append(box); }
    for (const c of it.cards) if (!box.querySelector(`[data-id="${CSS.escape(c.id)}"]`)) { const k = shownCard(c); k.dataset.id = c.id; box.append(k); }
  }
  const n = list.children.length;
  // a run of more than three folds to one line: how many, and the latest
  if (n > 3) {
    let sum = run.querySelector<HTMLElement>(".c-tool-sum");
    if (!sum) {
      sum = el("button", "c-tool-sum");
      sum.onclick = () => run.classList.toggle("open");
      run.prepend(sum);
      run.classList.add("folded");
    }
    sum.replaceChildren(el("span", "c-tool-n", `${n} steps`), el("span", "c-tool-last", it.text));
  }
}

/** a picture already saved in the room, as one for the message box again (what was held and not sent: FUN-299) */
async function picOf(url: string): Promise<Pic | null> {
  const r = await fetch(url);
  if (!r.ok) return null;
  const b = await r.blob();
  const durl = await new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(b); });
  return { type: b.type, url: durl, data: durl.slice(durl.indexOf(",") + 1) };
}

/** " · " and what follows, kept together; the dot dropped when they wrap to a line of their own (FUN-299) */
function sepThen(...xs: HTMLElement[]): HTMLElement {
  const g = el("span", "c-sep-g"), dot = el("span", "c-sep", " · ");
  g.append(dot, ...xs);
  const fix = () => {
    dot.hidden = false;
    const prev = g.previousElementSibling as HTMLElement | null;
    // (on a line of its own: below the last line of what's before it)
    const rs = prev?.getClientRects(), last = rs?.length ? rs[rs.length - 1] : null;
    if (last && g.getBoundingClientRect().top >= last.bottom - 2) dot.hidden = true;
  };
  new ResizeObserver(fix).observe(g);
  requestAnimationFrame(fix);
  return g;
}

/** whether a line not sent left its words in the session's own prompt (as its why says: server/agents/claude/talk.ts) */
const stillInPrompt = (why?: string) => /still in its prompt/i.test(why ?? "");
/** × : back into the message box; it says so when its words are still in the session's prompt too (FUN-299) */
function takeBackX(why: string | undefined, then: () => void): HTMLButtonElement {
  const x = el("button", "c-out-x");
  x.innerHTML = ICON.close;
  x.title = stillInPrompt(why) ? "Take it back into the message box (these words are also in the session's own typing box)" : "Take it back into the message box";
  x.ariaLabel = x.title;
  x.onclick = then;
  return x;
}
