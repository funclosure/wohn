// A stand-in for Claude Code's dialogs on a screen (FUN-244 contract tests): it draws them as the recorded screens in
// test/fixtures/claude/screens show them, and takes keys as Claude Code 2.1.346 does (docs/19-answer-everything.md):
// a digit picks (a question, a permission prompt) or ticks (a multi-select); up / down move the cursor; Tab opens a
// permission prompt's choice to words; typing goes into a row that takes words; Enter sends; Esc puts it aside.
// The answering code (server/sessions.ts) drives it through the same Term it drives a real screen with.
export type Kind = "question" | "multi" | "permission";
export interface Done { pick?: number; picks?: number[]; text?: string; dismissed?: true }

export class ClaudeDialog {
  at = 1; onSubmit = false; checked = new Set<number>(); typed = new Map<number, string>(); amended: number | null = null;
  done: Done | null = null; keys: string[] = [];
  constructor(readonly kind: Kind, readonly title: string, readonly choices: { label: string; typed?: boolean }[]) {}

  private takesWords(n: number) { return !!this.choices[n - 1]?.typed || this.amended === n; }
  private rowLabel(n: number) {
    const c = this.choices[n - 1];
    const words = this.typed.get(n);
    if (words) return words;
    if (this.amended === n) return `${c.label}, and tell Claude what to do differently`;
    return c.label;
  }
  lines(): string[] {
    if (this.done) return ["⏺ Done.", "", "─".repeat(60), "❯", "─".repeat(60)];
    const out = ["─".repeat(60), ""];
    if (this.kind === "permission") out.push(` ${this.title}`);
    else out.push(`  ${this.title}`);
    this.choices.forEach((_, i) => {
      const n = i + 1, cur = !this.onSubmit && this.at === n ? "❯" : " ";
      const box = this.kind === "multi" ? (this.checked.has(n) ? "[✔] " : "[ ] ") : "";
      out.push(`${this.kind === "permission" ? " " : "  "}${cur} ${n}. ${box}${this.rowLabel(n)}`);
    });
    if (this.kind === "multi") out.push(`     ${this.onSubmit ? "❯ " : ""}Submit`);
    out.push("");
    out.push(this.kind === "permission" ? " tab to amend · esc to cancel" : this.kind === "multi" ? "  ↑/↓ to navigate · space to toggle · esc to cancel" : "  ↑/↓ to navigate · enter to select · esc to cancel");
    return out;
  }
  key(k: string) {
    this.keys.push(k);
    if (this.done) return;
    const last = this.choices.length + (this.kind === "multi" ? 1 : 0);
    const pos = this.onSubmit ? this.choices.length + 1 : this.at;
    if (/^\d$/.test(k)) {
      const n = Number(k);
      if (n < 1 || n > this.choices.length) return;
      if (this.takesWords(this.at) && !this.onSubmit) { this.typed.set(this.at, (this.typed.get(this.at) ?? "") + k); return; }   // (typed into the row)
      if (this.kind === "multi") { this.checked.has(n) ? this.checked.delete(n) : this.checked.add(n); return; }
      if (this.choices[n - 1].typed) { this.at = n; return; }
      this.done = { pick: n };
      return;
    }
    if (k === "up" || k === "down") {
      const to = Math.min(last, Math.max(1, pos + (k === "up" ? -1 : 1)));
      this.onSubmit = this.kind === "multi" && to === this.choices.length + 1;
      if (!this.onSubmit) this.at = to;
      return;
    }
    if (k === "tab") { if (this.kind === "permission" && !this.choices[this.at - 1].typed) this.amended = this.at; return; }
    if (k === "escape") { this.done = { dismissed: true }; return; }
    if (k === "enter") {
      if (this.kind === "multi") {
        if (this.onSubmit) this.done = { picks: [...this.checked].sort(), ...(this.typed.size ? { text: [...this.typed.values()][0] } : {}) };
        return;
      }
      const words = this.typed.get(this.at);
      if (this.takesWords(this.at)) { if (words) this.done = { pick: this.at, text: words }; return; }
      this.done = { pick: this.at };
    }
  }
  text(t: string) {
    this.keys.push(`text:${t}`);
    if (this.done || this.onSubmit || !this.takesWords(this.at)) return;
    this.typed.set(this.at, (this.typed.get(this.at) ?? "") + t);
    if (this.kind === "multi") this.checked.add(this.at);              // (typing in its row ticks it)
  }
  /** as server/sessions.ts's Term */
  term() {
    return { read: async () => this.lines(), key: async (k: string) => this.key(k), text: async (t: string) => this.text(t) };
  }
}
