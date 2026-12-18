// Answering a question in the room, in any of its shapes (FUN-190; the person, at "Type something else · in its terminal ›":
// "whats the limitation for having this on our UI"). The slip (asks.ts) and the chat's card (chat/chat.ts) both draw a
// session's choices with this, and send what you pick to /api/answer, which presses the keys on its screen and reads it
// back (server/sessions.ts):
// - one choice: a tap (or its number) answers.
// - a row you type in ("Type something else"; "No, and tell Claude what to do differently"): a tap opens a line under
//   it; Enter or Send types the words into that row on its screen and sends them. A permission prompt that takes words
//   ("tab to amend" on its screen) gets that row under its No, though its screen shows only "No" until you Tab there.
// - several (a multi-select): taps tick and untick (numbers too), words in its own row tick that row, Submit sends.
// What's typed and ticked stays while the same question is drawn again (the room redraws often).
import "./answering.css";
import type { Dialog } from "../api.ts";
import { el } from "./common.ts";

export type Choice = Dialog["choices"][number];
export type Answer = { n: number; label: string; text?: string } | { picks: { n: number; label: string }[]; text?: string };
const AMEND = "No, and tell Claude what to do differently";

export class Pad {
  readonly el = el("div", "ap");
  private sig = "";                       // what's drawn ("" to draw again)
  private qsig = "";                      // which question it is
  private open: number | null = null;     // the row whose line is open (one-answer mode)
  private ticks = new Set<number>();
  private words = "";
  private input: HTMLInputElement | null = null;
  private busy = false;
  // (what was sent from here, while it's being answered, FUN-271: its row lit and its Send saying "Sending…", the rest
  // dimmed, the words left readable; null once the room says it's done. A number: that row; "many": the Submit)
  private sent: number | "many" | null = null;
  private rows: { c: Choice; b: HTMLButtonElement }[] = [];
  private submit: HTMLButtonElement | null = null;
  /** cls: the room's look for a row ("ask-choice" in the slip, "cw-choice" in the chat) */
  private onAnswer: (a: Answer, said: string) => void;
  constructor(private cls: string, onAnswer: (a: Answer, said: string) => void) {
    this.onAnswer = (a, said) => { this.sent = "picks" in a ? "many" : a.n; onAnswer(a, said); };
  }

  /** Draw these choices (or keep what's drawn, with what you typed, if it's the same question and nothing changed). */
  draw(choices: Choice[], o: { multi: boolean; amend?: boolean; busy: boolean; going?: string | null }): HTMLElement {
    const qsig = JSON.stringify([choices.map((c) => [c.n, c.typed ? "" : c.label]), o.multi, !!o.amend]);
    const sig = JSON.stringify([qsig, o.busy, o.going ?? null]);
    this.last = [choices, o];
    if (sig === this.sig) return this.el;
    // a new question: nothing ticked or typed yet (ticks the screen already shows count)
    if (qsig !== this.qsig) {
      this.qsig = qsig;
      this.open = null; this.words = "";
      this.ticks = new Set(choices.filter((c) => c.checked && !c.typed).map((c) => c.n));
      const own = choices.find((c) => c.typed && c.checked);
      if (own && !/^type something/i.test(own.label)) this.words = own.label;
    }
    this.sig = sig; this.busy = o.busy;
    if (!o.busy) this.sent = null;
    // keep the line's focus and caret through the redraw (the caller puts this.el back after this returns)
    const had = this.input && document.activeElement === this.input ? [this.input.selectionStart, this.input.selectionEnd] : null;
    this.rows = []; this.submit = null; this.input = null;
    const list = el("div", "ap-list");
    const rows = [...choices];
    // a permission prompt that takes words: its No can say what to do instead
    const no = o.amend && !choices.some((c) => c.typed) ? choices.find((c) => /^no\b/i.test(c.label)) : undefined;
    for (const c of rows) {
      list.append(this.row(c, o));
      if (c === no) list.append(this.row({ n: no.n, label: AMEND, typed: true }, o, true));
    }
    const parts: HTMLElement[] = [list];
    if (o.multi) {
      const foot = el("div", "ap-foot");
      const sending = this.busy && this.sent === "many";
      const sub = (this.submit = el("button", "ap-send" + (sending ? " sending" : ""), sending ? "Sending…" : "Submit"));
      sub.type = "button";
      sub.onclick = () => this.sendMany(choices);
      foot.append(sub, el("span", "ap-count"));
      parts.push(foot);
    }
    this.el.replaceChildren(...parts);
    this.refresh();
    if (had && this.input) {
      const inp: HTMLInputElement = this.input;
      queueMicrotask(() => { inp.focus(); try { inp.setSelectionRange(had[0], had[1]); } catch {} });
    }
    return this.el;
  }

  private row(c: Choice, o: { multi: boolean; going?: string | null }, amend = false): HTMLElement {
    const going = o.going === c.label || (this.busy && this.sent === c.n && !o.multi);
    const b = el("button", `${this.cls} ap-row` + (c.typed ? " typed" : "") + (going ? " going" : ""));
    b.type = "button";
    b.dataset.n = String(c.n);
    if (amend) b.dataset.amend = "1";
    const typedRow = !!c.typed;
    const label = typedRow && !/^(type something|no, and tell claude)/i.test(c.label) ? (o.multi ? "Type something else" : c.label) : c.label;
    b.append(el("kbd", "", amend ? "⇥" : String(c.n)));
    const lab = el("span", "ap-label", label);
    b.append(lab);
    if (c.description && !/^❯?\s*submit$/i.test(c.description)) b.append(el("span", "ap-desc", c.description));
    if (o.multi && !typedRow) b.setAttribute("aria-pressed", String(this.ticks.has(c.n)));
    const lineOpen = typedRow && (o.multi || this.open === (amend ? -c.n : c.n));
    if (typedRow && !lineOpen) b.append(el("span", "ap-hint", "type it here ›"));
    b.onclick = () => {
      if (this.busy) return;
      if (o.multi) {
        if (typedRow) { this.input?.focus(); return; }
        if (this.ticks.has(c.n)) this.ticks.delete(c.n); else this.ticks.add(c.n);
        this.refresh();
      } else if (typedRow) {
        this.open = this.open === (amend ? -c.n : c.n) ? null : amend ? -c.n : c.n;
        this.again();
      } else this.onAnswer({ n: c.n, label: c.label }, c.label);
    };
    this.rows.push({ c, b });
    const wrap = el("div", "ap-item");
    wrap.append(b);
    // the line you type in: always there in a multi-select's own row; under a one-answer row once it's tapped
    if (lineOpen) wrap.append(this.line(c, o.multi, amend));
    return wrap;
  }

  private line(c: Choice, multi: boolean, amend: boolean): HTMLElement {
    const f = el("div", "ap-line");
    const inp = (this.input = el("input", "ap-input"));
    inp.type = "text"; inp.maxLength = 2000; inp.value = this.words; inp.spellcheck = true;
    inp.placeholder = multi ? "Something else (ticks it)" : amend || /^no\b/i.test(c.label) ? "What should it do instead?" : "Your answer";
    inp.setAttribute("aria-label", inp.placeholder);
    inp.disabled = this.busy;
    inp.oninput = () => { this.words = inp.value; this.refresh(); };
    inp.onkeydown = (e) => {
      e.stopPropagation();                                   // (the room's keys and the slip's numbers stay out of it)
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); multi ? this.submit?.click() : send.click(); }
      if (e.key === "Escape") { e.preventDefault(); if (!multi) { this.open = null; this.again(); } else inp.blur(); }
    };
    f.append(inp);
    const sending = this.busy && this.sent === c.n;
    const send = el("button", "ap-send" + (sending ? " sending" : ""), sending ? "Sending…" : "Send");
    send.type = "button";
    if (sending) { inp.readOnly = true; inp.disabled = false; inp.classList.add("sent"); }
    send.onclick = () => {
      const t = this.words.trim();
      if (!t || this.busy) return;
      this.onAnswer({ n: c.n, label: c.label, text: t }, amend ? `No: ${t}` : t);
    };
    if (!multi) f.append(send);
    if (!multi) queueMicrotask(() => { if (inp.isConnected && document.activeElement !== inp) inp.focus(); });
    return f;
  }

  private sendMany(choices: Choice[]) {
    if (this.busy) return;
    const picks = choices.filter((c) => !c.typed && this.ticks.has(c.n)).map((c) => ({ n: c.n, label: c.label }));
    const t = this.words.trim();
    if (!picks.length && !t) return;
    this.onAnswer({ picks, ...(t ? { text: t } : {}) }, [...picks.map((p) => p.label), ...(t ? [t] : [])].join(", "));
  }

  /** the ticks and buttons, as they stand (no redraw: what you're typing stays put) */
  private refresh() {
    for (const { c, b } of this.rows) {
      b.disabled = this.busy;
      if (b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", String(this.ticks.has(c.n)));
      if (c.typed && this.submit) b.setAttribute("aria-pressed", String(!!this.words.trim()));
    }
    if (this.submit) {
      const n = this.ticks.size + (this.words.trim() ? 1 : 0);
      this.submit.disabled = this.busy || !n;
      const count = this.submit.nextElementSibling as HTMLElement | null;
      if (count) count.textContent = n ? `${n} picked` : "Pick one or more";
    }
  }
  /** draw again in place, as last drawn (a row's line opened or closed) */
  private last: [Choice[], Parameters<Pad["draw"]>[1]] | null = null;
  private again() { if (this.last) { this.sig = ""; this.draw(...this.last); } }
  /** press the row numbered n, as its number key does (in a slip); false if there's none to press */
  press(n: number): boolean {
    const r = this.rows.find((x) => x.c.n === n && !x.b.dataset.amend);
    if (!r || r.b.disabled) return false;
    r.b.click();
    return true;
  }
}
