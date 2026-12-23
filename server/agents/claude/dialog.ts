// Claude Code's dialogs as its screen draws them (a permission prompt, an AskUserQuestion, a multi-select): read off
// the lines of a screen into a Dialog the room can show and answer (FUN-244: moved from server/screen.ts, unchanged;
// the terminal that turns bytes into lines stays there, as any agent's screen is read with it).
import type { Choice, Dialog } from "../types.ts";

/** at: the choice the cursor is on. tabs: a question in parts, its parts ("☐ Per person  ☒ On a laptop  ✔ Submit").
 *  onSubmit: a multi-select's cursor on its Submit row (under the last choice). amend: a permission prompt that takes
 *  words with a choice ("tab to amend": Tab on No makes it "No, and tell Claude what to do differently") */

const OPTION = /^\s*(?:[❯›>]\s*)?(?:\[[ x✓✔]\]\s*)?(\d{1,2})\.\s+(?:\[[ x✓✔]\]\s*)?(.*\S)\s*$/;
const SUBMIT = /^\s*(?:([❯›>])\s*)?Submit\s*$/;
const HINT = /esc to (?:cancel|interrupt)|enter to (?:select|confirm|submit)|to navigate|tab to amend/i;
const TABS = /^(?:←\s*)?\S.*\s{2,}[✔✓☐☒]?\s*Submit(?:\s*→)?$/;
const TYPED = /tell Claude|type something|chat about this/i;

/** The dialog at the foot of a screen: its numbered choices (1, 2, …, in a row, with any description lines under
 *  each), what it asks (the lines over the first), and whether it takes several. Null when the screen shows none: the
 *  last numbered list must be followed by the dialog's hint line (…esc to cancel), so a numbered list in what Claude
 *  wrote isn't taken for one. */
export function dialogOf(lines: string[]): Dialog | null {
  let hint = -1;
  for (let i = lines.length - 1; i >= 0 && hint < 0; i--) if (HINT.test(lines[i])) hint = i;
  if (hint < 0) return null;
  // up from the hint: the numbered choices, the last of them first
  let first = -1;
  for (let i = hint - 1; i >= 0 && i >= hint - 40; i--) {
    const m = OPTION.exec(lines[i]);
    if (m && m[1] === "1") { first = i; break; }
  }
  if (first < 0) return null;
  // (its prompt under the list: a list in what Claude or the person wrote, in a session at work, whose foot says "esc to
  // interrupt"; a real question takes the prompt's place. FUN-299)
  if (promptAt(lines) > first) return null;
  const choices: Choice[] = [];
  let multi = false, at: number | undefined, onSubmit = false;
  for (let i = first; i < hint; i++) {
    const l = lines[i];
    const m = OPTION.exec(l);
    const sub = SUBMIT.exec(l);
    if (sub && multi) { if (sub[1]) onSubmit = true; continue; }   // (a multi-select's Submit row, not a choice's note)
    if (m && Number(m[1]) === choices.length + 1) {
      const box = /\[([ x✓✔])\]/.exec(l);
      if (box) multi = true;
      let label = m[2].trim(), description: string | undefined;
      const dot = label.indexOf(" · ");
      if (dot > 0) { description = label.slice(dot + 3).trim(); label = label.slice(0, dot).trim(); }
      if (/^\s*[❯›>]/.test(l)) at = Number(m[1]);
      choices.push({ n: Number(m[1]), label, ...(description ? { description } : {}), ...(TYPED.test(label) && !/chat about this/i.test(label) ? { typed: true } : {}), ...(box ? { checked: box[1] !== " " } : {}) });
    } else if (l.trim() && choices.length && !/^[─╌━\s]+$/.test(l)) {
      const last = choices[choices.length - 1];
      last.description = [last.description, l.trim()].filter(Boolean).join(" ");
    }
  }
  if (!choices.length) return null;
  // a question's own "Type something else" (the one just over "Chat about this"; it shows what you typed, if anything)
  const chat = choices.findIndex((c) => /chat about this/i.test(c.label));
  if (chat > 0) choices[chat - 1].typed = true;
  // the cursor in a row you type in: the hint says so ("enter to submit"), whatever the row shows (what you typed)
  if (at && /enter to submit/i.test(lines[hint])) choices[at - 1].typed = true;
  // what it asks: the text lines just over the first choice, up to a rule or a blank gap
  const over: string[] = [];
  for (let i = first - 1; i >= 0 && over.length < 6; i--) {
    const t = lines[i].trim();
    if (/^[─━]{8,}/.test(t)) break;
    if (/^[╌]{8,}$/.test(t)) continue;
    if (!t) { if (over.length) break; continue; }
    over.unshift(t);
  }
  let title = over[over.length - 1] ?? "";
  // a question in parts: its row of parts over it, ending in Submit ("←  ☐ Per person  ☐ On a laptop  ✔ Submit  →", or
  // in other versions "Ask  Drink   Time   Submit")
  let tabs: string | undefined, tabLine = "";
  for (let i = first - 1; i >= 0 && i >= first - 14; i--) {
    const t = lines[i].trim();
    if (/^[─━]{8,}/.test(t)) break;
    if (TABS.test(t)) { tabLine = t; tabs = t.replace(/^←\s*|\s*→$/g, "").replace(/^Ask\s{2,}/, "").replace(/\s{2,}/g, "  "); break; }
  }
  // a question's text is drawn in a box's edge ("│ Notes: how many…", wrapped): the whole of it is what it asks
  const asked = over.filter((l) => /^│/.test(l)).map((l) => l.replace(/^│\s?/, "").trim());
  const kept = over.filter((l) => l !== tabLine).map((l) => l.replace(/^│\s?/, "").trim());
  if (title === tabLine) title = kept[kept.length - 1] ?? "";
  // the last part of a question in parts: your answers, to send or not
  if (tabs && /^submit answers/i.test(choices[0].label)) title = "Send these answers?";
  return { title: asked.length ? asked.join(" ") : title, lines: kept, choices, multi, ...(tabs ? { tabs } : {}), ...(at ? { at } : {}), ...(onSubmit ? { onSubmit } : {}), ...(/tab to amend/i.test(lines[hint]) ? { amend: true } : {}) };
}
export const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
/** the same choice? (by its label; a label cut short on a narrow screen still counts) */
export const sameChoice = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x)); };

// ---------- its prompt (FUN-299) ----------
// The box at its foot where a line is typed: a rule, "❯ " and what's typed (more lines indented under it), a rule.
// Read to know its screen is drawn and ready before anything is typed, and to see what was typed arrive and be taken,
// in place of fixed waits that a busy Mac outruns. A named session has its name in the rule above ("──── notes-sync ─"),
// cut or wide (筆記同步) as it may be.
const RULE = /^\s*─{4,}(?:\s.*\S\s+─+)?\s*$/;
const PROMPT = /^\s*[❯>](?:\s|$)/;
/** what its prompt holds now ("" when empty; a suggestion in grey reads as text), or null when its screen shows no
 *  prompt (not drawn yet, a dialog, or drawn in a way not known here) */
export function promptOf(lines: string[]): string | null {
  const i = promptAt(lines);
  if (i < 0) return null;
  const out: string[] = [];
  for (let j = i; j < lines.length && !RULE.test(lines[j]); j++) out.push(j === i ? lines[j].replace(PROMPT, "") : lines[j]);
  return out.join("\n").replace(/\s+$/, "");
}
/** the line its prompt starts on (the one under a rule that starts with "❯"), or -1 */
export function promptAt(lines: string[]): number {
  for (let i = lines.length - 2; i >= 0; i--) if (RULE.test(lines[i]) && PROMPT.test(lines[i + 1])) return i + 1;
  return -1;
}
const bare = (t: string) => t.replace(/\s+/g, "");
/** the start and the end of what's typed, as they'd show wherever its lines wrap: spaces left out */
export const headOf = (text: string, n = 16) => bare(text).slice(0, n);
export const tailOf = (text: string, n = 24) => bare(text).slice(-n);
const FOLDED = /\[Pasted text #\d+/;
/** whether its prompt shows the line: its start and its end (a long paste folded as "[Pasted text #1 +20 lines]" counts) */
export function showsLine(prompt: string, text: string): boolean {
  if (!bare(text)) return true;
  if (FOLDED.test(prompt)) return true;
  const p = bare(prompt);
  return p.startsWith(headOf(text)) && p.includes(tailOf(text));
}
/** whether the line is still in its prompt (a grey suggestion there afterwards isn't it) */
export function holdsLine(prompt: string, text: string): boolean {
  if (!bare(text)) return false;
  return FOLDED.test(prompt) || bare(prompt).includes(tailOf(text));
}
/** the last 14 lines drawn (the blank rows under them left out) */
function foot(lines: string[]) {
  let n = lines.length;
  while (n > 0 && !lines[n - 1].trim()) n--;
  return lines.slice(Math.max(0, n - 14), n);
}
/** Claude Code's survey over its prompt ("1: Bad  2: Fine  3: Good  0: Dismiss"): a digit typed is its answer */
export const surveyOn = (lines: string[]) => foot(lines).some((l) => /\b1:\s*Bad\b.*\b0:\s*Dismiss\b/.test(l));
/** a numbered list near its foot ("1. Yes"), whatever its hint line says: not a place to type blind */
export const choicesOn = (lines: string[]) => foot(lines).some((l) => /^\s*[❯›>]?\s*1[.):]\s+\S/.test(l));
/** how many times `bit` shows on its screen, spaces left out */
export function timesOn(lines: string[], bit: string): number {
  if (!bit) return 0;
  const all = bare(lines.join(""));
  let n = 0;
  for (let i = all.indexOf(bit); i >= 0; i = all.indexOf(bit, i + 1)) n++;
  return n;
}
