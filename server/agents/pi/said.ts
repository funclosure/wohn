// What was said in a Pi session, from its file (FUN-244, docs/48 §16–17). Pi appends one JSON line per entry, a whole
// message at a time; entries form a tree (id / parentId), and what's shown is the path back from the newest entry. A
// position is a byte offset in the file, as Claude Code's transcripts have it, so one reader serves every Pi session:
// Wohn's own, one in a terminal, one asleep.
import { readFileSync, statSync } from "node:fs";
import { imageOf, showsIn, roomWord, type Said } from "../claude/transcript.ts";

const TEXT_MAX = 12000, TOOL_MAX = 160;
const cut = (t: string, max: number) => (t.length > max ? { text: t.slice(0, max), cut: true as const } : { text: t });
const oneLine = (t: string) => t.trim().split("\n")[0].replace(/\s+/g, " ");

export interface Entry { at: number; e: any }
export interface Read { size: number; end: number; entries: Entry[]; path: Set<string>; header: any; name: string | null }

const cache = new Map<string, Read>();
/** the file's entries, each with where its line starts; `end`: where its complete lines end */
export function readFile(file: string): Read {
  const size = statSync(file).size, c = cache.get(file);
  if (c && c.size === size) return c;
  const buf = readFileSync(file);
  const entries: Entry[] = [];
  let header: any = null, name: string | null = null, start = 0, end = 0;
  for (let i = buf.indexOf(10); i >= 0; start = i + 1, i = buf.indexOf(10, start)) {
    end = i + 1;
    let e: any;
    try { e = JSON.parse(buf.subarray(start, i).toString("utf8")); } catch { continue; }
    if (e.type === "session") header = e;
    else if (e.type === "session_info" && typeof e.name === "string") name = e.name;
    if (e.id && e.type !== "session") entries.push({ at: start, e });   // (the header has its own id: the session's)
  }
  // the path shown: back from the newest entry
  const byId = new Map(entries.map((x) => [x.e.id, x.e]));
  const path = new Set<string>();
  for (let e = entries.at(-1)?.e; e && !path.has(e.id); e = e.parentId ? byId.get(e.parentId) : null) path.add(e.id);
  const r = { size, end, entries, path, header, name };
  cache.set(file, r);
  return r;
}

const toolLabel = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);
function toolLine(name: string, args: any): string {
  let what = "";
  for (const k of ["command", "path", "file_path", "pattern", "query", "url"]) if (typeof args?.[k] === "string" && args[k].trim()) { what = oneLine(args[k]); break; }
  return cut(what ? `${toolLabel(name)}: ${what}` : toolLabel(name), TOOL_MAX).text;
}
export type PicUrl = (at: number, i: number) => string;

/** the room's items for one entry (none for what isn't shown: model changes, thinking, tool results) */
export function saidOf(x: Entry, pic: PicUrl, errors: Set<string>): Said[] {
  const e = x.e, at = e.timestamp ? { at: e.timestamp } : {};
  if (e.type === "compaction" && e.summary) return [{ who: "note", ...at, text: "Earlier talk summed up" }];
  if (e.type !== "message") return [];
  const m = e.message ?? {};
  const blocks: any[] = typeof m.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m.content) ? m.content : [];
  if (m.role === "user") {
    const text = blocks.filter((b) => b?.type === "text").map((b) => String(b.text ?? "")).join("\n");
    const pics = blocks.flatMap((b, i) => (b?.type === "image" ? [pic(x.at, i)] : []));
    const room = pics.length ? null : roomWord(text, e.timestamp);   // (the room's word, not the person's: FUN-258)
    if (room) return room;
    return text.trim() || pics.length ? [{ who: "you", ...at, ...cut(text, TEXT_MAX), ...(pics.length ? { pics } : {}) }] : [];
  }
  if (m.role === "bashExecution") return [{ who: "you", ...at, ...cut(`! ${m.command ?? ""}`, TEXT_MAX) }];
  if (m.role === "assistant") {
    const out: Said[] = [];
    let text = "";
    const flush = () => { if (text.trim()) out.push({ who: "agent", ...at, ...cut(text.trim(), TEXT_MAX) }); text = ""; };
    for (const b of blocks) {
      if (b?.type === "text") text += (text ? "\n\n" : "") + String(b.text ?? "");
      else if (b?.type === "toolCall") {
        flush();
        const file = imageOf(String(b.name ?? ""), b.arguments), shows = showsIn(b.arguments);
        out.push({ who: "tool", ...at, text: toolLine(String(b.name ?? "tool"), b.arguments), ...(b.id ? { tid: String(b.id) } : {}), ...(errors.has(b.id) ? { error: true } : {}), ...(file ? { file } : {}), ...(shows ? { shows } : {}) });
      }
    }
    flush();
    if (m.stopReason === "error") out.push({ who: "note", ...at, text: cut(`It stopped: ${m.errorMessage ?? "an error"}`, 600).text });
    else if (m.stopReason === "aborted") out.push({ who: "note", ...at, text: "Stopped" });
    return out;
  }
  return [];                                       // (tool results, custom messages, summaries of branches)
}
const errorsIn = (entries: Entry[]) => new Set(entries.filter((x) => x.e.message?.role === "toolResult" && x.e.message.isError).map((x) => String(x.e.message.toolCallId)));

/** a page going back from `before` (null: the end): about `limit` things said, tools not counted, ending at a turn's start */
export function pageOf(file: string, before: number | null, limit: number, pic: PicUrl) {
  const r = readFile(file), end = before == null ? r.end : Math.max(0, Math.min(r.end, Math.floor(before)));
  const on = r.entries.filter((x) => r.path.has(x.e.id) && x.at < end), errors = errorsIn(r.entries);
  const pages: Said[][] = [];
  let count = 0, older: number | null = null;
  for (let i = on.length - 1; i >= 0; i--) {
    older = on[i].at;
    const items = saidOf(on[i], pic, errors);
    if (items.length) { pages.push(items); count += items.filter((s) => s.who !== "tool" && s.who !== "note").length; }
    if ((count >= limit && items[0]?.who === "you") || count >= limit * 3) break;
  }
  if (older !== null && older <= (on[0]?.at ?? 0)) older = null;
  return { items: pages.reverse().flat(), queue: [], older, next: r.end };
}
/** what was said after `after`, live; restart: the file is shorter than that */
export function tailOf(file: string, after: number, pic: PicUrl) {
  const r = readFile(file);
  if (after > r.end) return { items: [], queue: [], next: r.end, errors: [], more: false, restart: true as const };
  const errors = errorsIn(r.entries);
  const items = r.entries.filter((x) => x.at >= after && r.path.has(x.e.id)).flatMap((x) => saidOf(x, pic, errors));
  return { items, queue: [], next: r.end, errors: [...errors], more: false };
}
/** the i-th block of the message at `at`, a picture */
export function pictureAt(file: string, at: number, i: number): { bytes: Buffer; type: string } | null {
  const x = readFile(file).entries.find((y) => y.at === at);
  const b = x?.e.message?.content?.[i];
  return b?.type === "image" && typeof b.data === "string" ? { bytes: Buffer.from(b.data, "base64"), type: b.mimeType ?? "image/png" } : null;
}
/** a turn under way, as its file shows it: the newest message is yours, or a tool call with no result yet */
export function midTurn(file: string): boolean {
  const r = readFile(file);
  const last = [...r.entries].reverse().find((x) => x.e.type === "message" && r.path.has(x.e.id))?.e.message;
  return !!last && (last.role === "user" || last.role === "toolResult" || (last.role === "assistant" && last.stopReason === "toolUse"));
}
/** the name it goes by: its own, else its first words */
export function nameOf(file: string): string {
  const r = readFile(file);
  if (r.name) return r.name;
  const first = r.entries.find((x) => x.e.message?.role === "user")?.e.message.content;
  const t = typeof first === "string" ? first : Array.isArray(first) ? first.find((b: any) => b?.type === "text")?.text ?? "" : "";
  return oneLine(String(t)).slice(0, 40) || "Pi";
}
