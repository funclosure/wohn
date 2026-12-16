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
