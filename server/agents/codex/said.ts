// What was said in a Codex thread, as the room shows it (FUN-244 step 5, docs/48 §14). Codex's app-server gives a
// thread's items in order (`thread/items/list`: {turnId, item, startedAtMs, completedAtMs}); each becomes the room's
// Said: what you said, what the agent said, a line per tool. A position in the conversation is an item's index.
import { imageOf, showsIn, roomWord, type Said } from "../claude/transcript.ts";

const TEXT_MAX = 12000, TOOL_MAX = 160;
const cut = (t: string, max: number) => (t.length > max ? { text: t.slice(0, max), cut: true as const } : { text: t });
const oneLine = (t: string) => t.trim().split("\n")[0].replace(/\s+/g, " ");
const tool = (label: string, what?: string | null) => cut(what ? `${label}: ${oneLine(what)}` : label, TOOL_MAX).text;
const iso = (ms?: number | null) => (typeof ms === "number" ? new Date(ms).toISOString() : undefined);

export interface Entry { turnId?: string; item: any; startedAtMs?: number | null; completedAtMs?: number | null }

/** a picture's URL for the page: the i-th of the prompt at position `at` */
export type PicUrl = (at: number, i: number) => string;

/** the room's items for one entry at position `at` (none for what isn't shown: reasoning, Codex's own context) */
export function saidOf(e: Entry, at: number, pic: PicUrl): Said[] {
  const it = e.item ?? {}, when = iso(e.startedAtMs ?? it.startedAtMs);
  const base = when ? { at: when } : {};
  switch (it.type) {
    case "userMessage": {
      const parts: any[] = Array.isArray(it.content) ? it.content : [];
      const text = parts.filter((p) => p?.type === "text").map((p) => String(p.text ?? "")).join("\n");
      const pics = parts.flatMap((p, i) => (p?.type === "localImage" || p?.type === "image" ? [pic(at, i)] : []));
      if (!text.trim() && !pics.length) return [];
      const room = pics.length ? null : roomWord(text, when);       // (the room's word, not the person's: FUN-258)
      if (room) return room;
      return [{ who: "you", ...base, ...cut(text, TEXT_MAX), ...(pics.length ? { pics } : {}) }];
    }
    case "agentMessage":
      return it.text?.trim() ? [{ who: "agent", ...base, ...cut(String(it.text), TEXT_MAX) }] : [];
    case "plan":
      return it.text?.trim() ? [{ who: "agent", ...base, ...cut(String(it.text), TEXT_MAX) }] : [];
    case "commandExecution":
      return [{ who: "tool", ...base, text: tool("Shell", it.commandActions?.[0]?.command ?? it.command), tid: it.id, ...(failed(it) ? { error: true } : {}), ...(showsIn(it.command) ? { shows: showsIn(it.command) } : {}) }];
    case "fileChange": {
      const files = (it.changes ?? []).map((c: any) => c?.path).filter(Boolean);
      return [{ who: "tool", ...base, text: tool("Edit", files.join(", ")), tid: it.id, ...(it.status === "failed" || it.status === "declined" ? { error: true } : {}) }];
    }
    case "mcpToolCall":
      return [{ who: "tool", ...base, text: tool(`${it.tool} (${it.server})`, summary(it.arguments)), tid: it.id, ...(it.error ? { error: true } : {}) }];
    case "dynamicToolCall":
      return [{ who: "tool", ...base, text: tool(it.tool, summary(it.arguments)), tid: it.id, ...(it.success === false ? { error: true } : {}) }];
    case "webSearch":
      return [{ who: "tool", ...base, text: tool("Web search", it.query ?? it.action?.query), tid: it.id }];
    case "imageView":
      return [{ who: "tool", ...base, text: tool("View image", it.path), tid: it.id, ...(imageOf("View image", it) ? { file: imageOf("View image", it) } : {}) }];
    default:
      return [];                                   // reasoning, hook prompts, sub-agent activity…: not shown
  }
}
const failed = (it: any) => it.status === "failed" || it.status === "declined" || (typeof it.exitCode === "number" && it.exitCode !== 0);
function summary(args: any): string | null {
  if (!args || typeof args !== "object") return typeof args === "string" ? args : null;
  for (const k of ["command", "cmd", "query", "path", "file_path", "url", "prompt", "description"]) if (typeof args[k] === "string" && args[k].trim()) return args[k];
  return null;
}

/** a page going back from position `before` (null: the end), as Claude Code's reader does: about `limit` things said
 *  (tools not counted), ending at the start of a turn. older: where to read on back (null: the start) */
export function pageOf(entries: Entry[], before: number | null, limit: number, pic: PicUrl) {
  const end = before == null ? entries.length : Math.max(0, Math.min(entries.length, Math.floor(before)));
  const pages: Said[][] = [];
  let count = 0, start = end;
  for (let i = end - 1; i >= 0; i--) {
    start = i;
    const items = saidOf(entries[i], i, pic);
    if (items.length) { pages.push(items); count += items.filter((x) => x.who !== "tool").length; }
    const turn = items[0]?.who === "you";
    if ((count >= limit && turn) || count >= limit * 3) break;
  }
  return { items: pages.reverse().flat(), queue: [], older: start === 0 ? null : start, next: entries.length };
}
/** what was said after position `after`, live; restart: the thread is shorter than that (read the newest page) */
export function tailOf(entries: Entry[], after: number, pic: PicUrl) {
  if (after > entries.length) return { items: [], queue: [], next: entries.length, errors: [], more: false, restart: true as const };
  const items: Said[] = [];
  for (let i = Math.max(0, after); i < entries.length; i++) items.push(...saidOf(entries[i], i, pic));
  return { items, queue: [], next: entries.length, errors: [], more: false };
}
