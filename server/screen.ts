// Reading a background session's screen, for the dialog it waits on (a permission prompt, or an AskUserQuestion), so
// Wohn can answer it with one key, as you would. `claude attach` draws the whole screen when it attaches; a small
// terminal here (just enough of one: cursor moves, erasing, scrolling) turns those bytes into lines of text.
//
// What answers a dialog (tried on Claude Code 2.1.346, in the test session wohn-term, 2026-12-13): the option's number
// alone. "1" on "Do you want to proceed? ❯ 1. Yes …" ran the command at once, with no Enter; "2" on a single
// AskUserQuestion ("1. Cats  2. Dogs  3. Type something else") answered "Dogs" at once. Esc cancels either.

/** A screen of `rows` × `cols` cells, fed the bytes a terminal app writes. */
export class Screen {
  private lines: string[][];
  private r = 0;
  private c = 0;
  private saved = { r: 0, c: 0 };
  private rest = "";                                     // an escape cut off at the end of a chunk
  private dim = false;                                   // (drawn faint, SGR 2: a suggestion in its prompt, FUN-299)
  private dec = new TextDecoder();
  constructor(readonly cols = 120, readonly rows = 40) {
    this.lines = Array.from({ length: rows }, () => this.blank());
  }
  private blank() { return Array<string>(this.cols).fill(" "); }
  private down() {
    if (this.r < this.rows - 1) this.r++;
    else { this.lines.shift(); this.lines.push(this.blank()); }
  }
  private put(ch: string) {
    const w = wide(ch.codePointAt(0)!) ? 2 : 1;
    if (this.c + w > this.cols) { this.c = 0; this.down(); }
    this.lines[this.r][this.c] = this.dim ? DIM + ch : ch;
    if (w === 2 && this.c + 1 < this.cols) this.lines[this.r][this.c + 1] = "";
    this.c += w;
  }
  private clamp() {
    this.r = Math.max(0, Math.min(this.rows - 1, this.r));
    this.c = Math.max(0, Math.min(this.cols - 1, this.c));
  }
  write(bytes: Uint8Array | string) {
    const s = this.rest + (typeof bytes === "string" ? bytes : this.dec.decode(bytes, { stream: true }));
    this.rest = "";
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === "\x1b") {
        const n = this.escape(s, i);
        if (n < 0) { this.rest = s.slice(i); return; }   // wait for the rest of it
        i = n;
        continue;
      }
      i++;
      if (ch === "\r") this.c = 0;
      else if (ch === "\n") this.down();
      else if (ch === "\b") this.c = Math.max(0, this.c - 1);
      else if (ch === "\t") this.c = Math.min(this.cols - 1, (Math.floor(this.c / 8) + 1) * 8);
      else if (ch < " " || ch === "\x7f") continue;
      else {
        const cp = s.codePointAt(i - 1)!;
        if (cp > 0xffff) { this.put(String.fromCodePoint(cp)); i++; } else this.put(ch);
      }
    }
  }
  /** an escape sequence at s[i]: acts on it, returns where the text goes on (or -1 if it isn't all there yet) */
  private escape(s: string, i: number): number {
    const k = s[i + 1];
    if (k === undefined) return -1;
    if (k === "[") {
      const m = /^\x1b\[([0-9;?<>=!]*)([ -\/]*)([@-~])/.exec(s.slice(i, i + 64));
      if (!m) return s.length - i < 64 ? -1 : i + 2;
      this.csi(m[1], m[3]);
      return i + m[0].length;
    }
    if (k === "]" || k === "P" || k === "_" || k === "^") {         // OSC, DCS, …: up to BEL or ESC \
      for (let j = i + 2; j < s.length; j++) {
        if (s[j] === "\x07") return j + 1;
        if (s[j] === "\x1b" && s[j + 1] === "\\") return j + 2;
      }
      return -1;
    }
    if (k === "(" || k === ")" || k === "*" || k === "+" || k === "#") return s.length > i + 2 ? i + 3 : -1;
    if (k === "7") this.saved = { r: this.r, c: this.c };
    else if (k === "8") ({ r: this.r, c: this.c } = this.saved);
    else if (k === "M") { if (this.r > 0) this.r--; else { this.lines.pop(); this.lines.unshift(this.blank()); } }
    else if (k === "D") this.down();
    else if (k === "E") { this.c = 0; this.down(); }
    else if (k === "c") { this.lines = Array.from({ length: this.rows }, () => this.blank()); this.r = this.c = 0; }
    return i + 2;
  }
  private csi(params: string, f: string) {
    if (/^[?<>=!]/.test(params)) return;                            // modes, reports: nothing to draw
    const p = params.split(";").map((x) => parseInt(x, 10));
    const n = (d = 1) => (Number.isFinite(p[0]) && p[0] > 0 ? p[0] : d);
    const line = this.lines[this.r];
    switch (f) {
      case "A": this.r -= n(); break;
      case "B": case "e": this.r += n(); break;
      case "C": case "a": this.c += n(); break;
      case "D": this.c -= n(); break;
      case "E": this.r += n(); this.c = 0; break;
      case "F": this.r -= n(); this.c = 0; break;
      case "G": case "`": this.c = n() - 1; break;
      case "d": this.r = n() - 1; break;
      case "H": case "f": this.r = (p[0] || 1) - 1; this.c = (p[1] || 1) - 1; break;
      case "J": {
        const m = p[0] || 0;
        if (m === 0) { line.fill(" ", this.c); for (let r = this.r + 1; r < this.rows; r++) this.lines[r] = this.blank(); }
        else if (m === 1) { line.fill(" ", 0, this.c + 1); for (let r = 0; r < this.r; r++) this.lines[r] = this.blank(); }
        else this.lines = Array.from({ length: this.rows }, () => this.blank());
        break;
      }
      case "K": {
        const m = p[0] || 0;
        if (m === 0) line.fill(" ", this.c); else if (m === 1) line.fill(" ", 0, this.c + 1); else line.fill(" ");
        break;
      }
      case "X": line.fill(" ", this.c, Math.min(this.cols, this.c + n())); break;
      case "P": line.splice(this.c, n()); while (line.length < this.cols) line.push(" "); break;
      case "@": line.splice(this.c, 0, ...Array<string>(n()).fill(" ")); line.length = this.cols; break;
      case "L": for (let k = 0; k < n(); k++) { this.lines.splice(this.r, 0, this.blank()); this.lines.pop(); } break;
      case "M": for (let k = 0; k < n(); k++) { this.lines.splice(this.r, 1); this.lines.push(this.blank()); } break;
      case "S": for (let k = 0; k < n(); k++) { this.lines.shift(); this.lines.push(this.blank()); } break;
      case "T": for (let k = 0; k < n(); k++) { this.lines.pop(); this.lines.unshift(this.blank()); } break;
      case "m": {                                                   // (only faint or not is kept; a colour's own numbers skipped)
        const v = params.split(/[;:]/).map((x) => (x === "" ? 0 : parseInt(x, 10)));
        for (let k = 0; k < v.length; k++) {
          if (v[k] === 38 || v[k] === 48 || v[k] === 58) { k += v[k + 1] === 5 ? 2 : v[k + 1] === 2 ? 4 : 1; continue; }
          if (v[k] === 2) this.dim = true; else if (v[k] === 0 || v[k] === 22) this.dim = false;
        }
        break;
      }
      case "s": this.saved = { r: this.r, c: this.c }; break;
      case "u": ({ r: this.r, c: this.c } = this.saved); break;
    }
    this.clamp();
  }
  text(): string[] { return this.lines.map((l) => l.join("").replaceAll(DIM, "").replace(/\s+$/, "")); }
  /** the same, what's drawn faint left out: a suggestion in grey in its prompt isn't something typed (FUN-299) */
  bright(): string[] { return this.lines.map((l) => l.map((c) => c.startsWith(DIM) ? " " : c).join("").replace(/\s+$/, "")); }
}

const DIM = "\u0001";                                   // (a cell drawn faint: its character, marked)
// the East Asian wide characters (and emoji), which take two cells
function wide(cp: number) {
  return (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) || (cp >= 0xac00 && cp <= 0xd7a3)
    || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6)
    || (cp >= 0x1f300 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd);
}

// ---------- the dialog on a screen ----------
