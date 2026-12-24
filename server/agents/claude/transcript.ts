// Reading a Claude Code transcript (~/.claude/projects/<folder>/<session id>.jsonl) as a conversation: what you said,
// what Claude said, the tools it used, messages from other sessions, and notes (compacted, interrupted). Ported from
// an earlier hub app, which reads the same files for its Sessions view: pages go back from the
// end of the file a chunk at a time (transcripts reach hundreds of MB), and the live tail reads on from a byte offset.
//
// Pictures are left in the file: an item says where its line starts (`at`), and /api/picture reads the picture from
// there when the page asks for it.
import { openSync, readSync, closeSync, fstatSync, readFileSync } from "node:fs";

export type Who = "you" | "agent" | "peer" | "tool" | "note" | "report";   // agent: the session's own agent (docs/48 §2); report: a helper's, back (FUN-340)
export interface Said {
  who: Who;
  text: string;
  at?: string;                  // when (ISO), from the record
  from?: string;                // a peer message: the other session's name; a report: what its helper was asked to do
  agent?: string;               // a report: its helper's id, until it's named (readPage, readTail)
  pics?: string[];              // pictures, as URLs the page can load
  gone?: string[];              // pictures a reply named that are no longer there, as it named them (FUN-275)
  tid?: string;                 // a tool call's id (its result can come in a later read)
  error?: boolean;              // a tool call whose result was an error
  cut?: boolean;                // the text was cut at TEXT_MAX
  ends?: boolean;               // the session's words that end its turn (its record's stop_reason end_turn): Listen stays under them (FUN-333)
  file?: string;                // a tool step's picture, as the tool named it (FUN-256): the room makes it `pics`
  shows?: number;               // a tool step that ran `wohn show` (so many times): the room makes its slips `cards` (FUN-260)
  cards?: ShownCard[];          // what it showed, as cards in the chat that keep working after the slip goes (FUN-260)
}
/** a slip as the chat shows it, where it was posted (FUN-260) */
export interface ShownCard { id: string; url: string; title: string; from: string; at: number; download?: string }
/** the picture a tool step read, viewed or wrote, as it was named (FUN-256): Claude Code's Read and Write, Pi's read
 *  and write, Codex's View image; any agent's, by these names */
export const IMAGE_FILE = /\.(png|jpe?g|gif|webp)$/i;
export function imageOf(name: string, input: any): string | undefined {
  const p = input?.file_path ?? input?.path;
  return /^(read|write|view image)$/i.test(name) && typeof p === "string" && IMAGE_FILE.test(p.trim()) ? p.trim() : undefined;
}
/** The room's own word to a session, "[Room] …" ("[Wohn] …" before): from the room, not the person (FUN-213), shown
 *  as "The room", not "Wohn", which may be the agent's own name now (FUN-217). Its first-start note isn't shown at all:
 *  an instruction, whose answer, the greeting, is what the person sees (FUN-258). Any agent's; null: not the room's. */
export function roomWord(text: string, at?: string): Said[] | null {
  const m = /^\s*\[(?:Room|Wohn)\]\s*([\s\S]*)$/.exec(text);
  if (!m) return null;
  if (/^You've just started, with no conversation before this one/.test(m[1])) return [];
  return [{ who: "peer", from: "The room", ...(at ? { at } : {}), ...cut(tidy(m[1]), TEXT_MAX) }];
}
/** how many times a tool step's command runs `wohn show` (FUN-260): a shell tool's command, any agent's */
export function showsIn(input: any): number | undefined {
  const c = typeof input === "string" ? input : input?.command ?? input?.cmd;
  const n = typeof c === "string" ? (c.match(/(?:^|[\s/;&|(])wohn\s+show\s/g) ?? []).length : 0;
  return n || undefined;
}
/** Claude Code's queue: a message sent while the session worked waits there (enqueue), then the oldest becomes the
 *  next turn (dequeue), or one is taken in mid-turn or dropped (remove). The page keeps the queue from these. */
export interface QueueOp { op: "enqueue" | "dequeue" | "remove"; text: string; from?: string }
export interface Page { items: Said[]; queue: QueueOp[]; older: number | null; next: number }
export interface Tail { items: Said[]; queue: QueueOp[]; next: number; errors: string[]; more: boolean; restart?: true }

export const TEXT_MAX = 12000;
const TOOL_MAX = 160;
const LINE_MAX = 24 << 20;       // a longer line is skipped unread (a pasted picture is a few MB of base64)
const CHUNK = 256 << 10;

/** The file's lines from `end` back to the start, newest first, each with the byte offset it starts at. */
function* linesBackward(fd: number, end: number): Generator<{ line: string | null; start: number }> {
  let pos = end, parts: Buffer[] = [], len = 0, tooLong = false;
  while (pos > 0) {
    const size = Math.min(CHUNK, pos);
    pos -= size;
    const buf = Buffer.alloc(size);
    readSync(fd, buf, 0, size, pos);
    let curEnd = size;
    for (let i = size - 1; i >= 0; i--) {
      if (buf[i] !== 0x0a) continue;
      const head = buf.subarray(i + 1, curEnd);
      if (len + head.length > LINE_MAX) tooLong = true;
      if (len + head.length > 0) yield { line: tooLong ? null : Buffer.concat([head, ...parts]).toString("utf8"), start: pos + i + 1 };
      parts = []; len = 0; tooLong = false; curEnd = i;
    }
    const rest = buf.subarray(0, curEnd);
    if (len + rest.length > LINE_MAX) { tooLong = true; parts = []; len = 0; }
    else if (!tooLong && rest.length) { parts.unshift(Buffer.from(rest)); len += rest.length; }
  }
  if (len > 0 || tooLong) yield { line: tooLong ? null : Buffer.concat(parts).toString("utf8"), start: 0 };
}

const cut = (s: string, max: number) => (s.length > max ? { text: s.slice(0, max).trimEnd() + "…", cut: true } : { text: s });
const tidy = (s: string) => s.replace(/<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/g, "").trim();   // (with an id too: FUN-340)
const PICTURE_LINE = /^\s*\[picture: (?:.*\/)?([\w.-]+\.(?:png|jpe?g|gif|webp))\]\s*$/;

// Wohn sends a picture to a session it can't type into as a line "[picture: <path in ~/.wohn/pictures>]": show those
// as pictures. Claude Code's own "[Image #2]" marks go: the pictures themselves are shown.

/** a thinking record whose words are the session talking, not reasoning (FUN-344): Claude Code saves a newer model's
 *  progress updates as thinking, marked to stay if the reply is cut, in a session that shows thinking as updates.
 *  Reasoning comes with no words; with words and neither mark (summaries of the thinking, say) it's left out. */
function saidAloud(rec: any): boolean {
  return rec?.staysIfReplyIsCut === true || rec?.thinkingDisplay === "updates";
}

function pictureLines(text: string): { text: string; pics: string[] } {
  const pics: string[] = [];
  const kept = text.split("\n").filter((l) => {
    const m = PICTURE_LINE.exec(l);
    if (m) pics.push(`/api/picture?file=${encodeURIComponent(m[1])}`);
    return !m;
  });
  return { text: kept.join("\n").replace(/\[Image #\d+\]/g, "").trim(), pics };
}

// A helper's report back (FUN-340): Claude Code hands it to the session as a line from the person, wrapped in
// <agent-message from="<its id>"> with its own frame first ("[Subagent hand-back] The text below is the final report …
// The report follows:") and every line of the report indented by two spaces. It's the helper's, never the person's: a
// line of its own, the frame and the indent left out. Only at the very start, with its frame: a message of the
// person's that quotes the tag stays theirs.
const HANDBACK = /^\s*<agent-message\b([^>]*)>\s*(\[Subagent hand-back\][\s\S]*?)(?:<\/agent-message>|$)/;
export function reportOf(s: string): { agent?: string; text: string } | null {
  const m = HANDBACK.exec(s);
  if (!m) return null;
  const agent = /from="([^"]*)"/.exec(m[1])?.[1];
  let body = m[2];
  const at = body.indexOf("The report follows:");
  body = at >= 0 ? body.slice(at + "The report follows:".length) : body.replace(/^\[Subagent hand-back\][^\n]*\n?/, "");
  body = body.replace(/^\n+/, "").replace(/^ {2}/gm, "");
  return { ...(agent ? { agent } : {}), text: tidy(body).trim() };
}

function userText(s: string, meta: boolean, at?: string): Said[] {
  const report = reportOf(s);
  if (report) return [{ who: "report", at, ...cut(report.text, TEXT_MAX), ...(report.agent ? { agent: report.agent } : {}) }];
  // As a turn it has the lead-in; in the queue (sent while the session worked) it doesn't; sent while it worked, the
  // lead-in says so (FUN-340)
  const peer = /^(?:Another Claude session sent a message(?: while you were working)?:\s*)?<cross-session-message\b([^>]*)>([\s\S]*?)<\/cross-session-message>/.exec(s);
  if (peer) {
    const from = /from-name="([^"]*)"/.exec(peer[1])?.[1] || "another session";
    const p = pictureLines(peer[2].trim());
    return [{ who: "peer", from, at, ...cut(p.text, TEXT_MAX), ...(p.pics.length ? { pics: p.pics } : {}) }];
  }
  const task = /^\s*<task-notification>([\s\S]*?)<\/task-notification>/.exec(s);
  if (task) {
    const summary = /<summary>([\s\S]*?)<\/summary>/.exec(task[1])?.[1]?.trim();
    return [{ who: "note", at, ...cut(summary ? `Background task: ${summary}` : "Background task update", TOOL_MAX * 2) }];
  }
  if (meta) return [];                                                  // picture notes, skill bodies, reminders
  if (/^\s*\[Request interrupted by user(?: for tool use)?\]\s*$/.test(s)) return [{ who: "note", at, text: "Interrupted" }];
  if (/^\s*<(local-command-(stdout|stderr|caveat)|bash-(stdout|stderr))>/.test(s)) return [];
  const bash = /^\s*<bash-input>([\s\S]*?)<\/bash-input>/.exec(s);
  if (bash) return [{ who: "you", at, ...cut("! " + bash[1].trim(), TEXT_MAX) }];
  const cmd = /<command-name>([^<]*)<\/command-name>/.exec(s);
  if (cmd) {
    const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(s)?.[1]?.trim() ?? "";
    return [{ who: "you", at, ...cut(`${cmd[1].trim()} ${args}`.trim(), TEXT_MAX) }];
  }
  const room = roomWord(s, at);
  if (room) return room;
  const channel = /<channel\b[^>]*>([\s\S]*?)<\/channel>/.exec(s);
  const p = pictureLines(tidy(channel ? channel[1] : s));
  return p.text || p.pics.length ? [{ who: "you", at, ...cut(p.text, TEXT_MAX), ...(p.pics.length ? { pics: p.pics } : {}) }] : [];
}

const SUMMARY_KEYS = ["description", "command", "file_path", "notebook_path", "path", "pattern", "url", "query", "skill", "subject", "prompt", "to", "message", "text"];
/** One line for a tool call: its name and the input that says most (a description, a command, a path). */
export function toolLine(name: string, input: any): string {
  const m = /^mcp__(.+?)__(.+)$/.exec(name);
  const label = m ? `${m[2]} (${m[1].replace(/^claude_ai_/, "").replace(/_/g, " ")})` : name;
  let what = "";
  if (name === "AskUserQuestion" && Array.isArray(input?.questions) && input.questions[0]?.question) what = String(input.questions[0].question);
  for (const k of what ? [] : SUMMARY_KEYS) {
    const v = input?.[k];
    if (typeof v === "string" && v.trim()) { what = v.trim().split("\n")[0].replace(/\s+/g, " "); break; }
  }
  return cut(what ? `${label}: ${what.split("\n")[0].replace(/\s+/g, " ")}` : label, TOOL_MAX).text;
}

/** A prompt's content (a string, or blocks: text, pictures, tool results) → what the chat shows of it. */
function promptItems(c: any, meta: boolean, at: string | undefined, errors: Set<string>, pic: (i: number) => string): Said[] {
  if (typeof c === "string") return userText(c, meta, at);
  if (!Array.isArray(c)) return [];
  const texts: string[] = [];
  let images = 0;
  for (const b of c) {
    if (b?.type === "tool_result") { if (b.is_error && typeof b.tool_use_id === "string") errors.add(b.tool_use_id); }
    else if (b?.type === "text" && typeof b.text === "string") texts.push(b.text);
    else if (b?.type === "image") images++;
  }
  if (!texts.length && !images) return [];
  if (!images) return userText(texts.join("\n\n"), meta, at);
  if (meta) return [];
  const p = pictureLines(tidy(texts.join("\n\n")));
  return [{ who: "you", at, ...cut(p.text, TEXT_MAX), pics: [...Array.from({ length: images }, (_, i) => pic(i)), ...p.pics] }];
}

/** One transcript record → what the chat shows of it (often nothing), and any change to the queue. `pic(i)` names
 *  the record's i-th picture. */
function itemsOf(rec: any, errors: Set<string>, queue: QueueOp[], pic: (i: number) => string): Said[] {
  if (!rec || typeof rec !== "object" || rec.isSidechain) return [];
  const at = typeof rec.timestamp === "string" ? rec.timestamp : undefined;
  if (rec.type === "system") return rec.subtype === "compact_boundary" ? [{ who: "note", text: "Conversation compacted", at }] : [];
  const c = rec.message?.content;
  if (rec.type === "user") {
    if (rec.isCompactSummary || rec.isVisibleInTranscriptOnly) return [];
    return promptItems(c, !!rec.isMeta, at, errors, pic);
  }
  if (rec.type === "queue-operation") {
    const op = rec.operation;
    if (op === "dequeue") queue.push({ op, text: "" });
    else if (op === "enqueue" || op === "remove") {
      const it = promptItems(rec.content, false, at, new Set(), () => "")[0];
      if (it && (it.who === "you" || it.who === "peer")) queue.push({ op, text: it.text, ...(it.from ? { from: it.from } : {}) });
    }
    return [];
  }
  // (one marked meta is the harness's, not the person's: a helper's report is still read from it, as such: FUN-340)
  if (rec.type === "attachment" && rec.attachment?.type === "queued_command") return promptItems(rec.attachment.prompt, !!(rec.isMeta || rec.attachment.isMeta), at, errors, pic);
  if (rec.type === "assistant" && Array.isArray(c)) {
    const out: Said[] = [];
    for (const b of c) {
      if (b?.type === "text" && typeof b.text === "string") {
        const t = b.text.trim();
        if (t && t !== "(no content)") out.push({ who: "agent", at, ...cut(t, TEXT_MAX), ...(rec.message?.stop_reason === "end_turn" ? { ends: true } : {}) });
      } else if (b?.type === "thinking" && typeof b.thinking === "string" && saidAloud(rec)) {
        // (a working line saved as thinking: newer models give their words between commands as progress updates, FUN-344)
        const t = b.thinking.trim();
        if (t) out.push({ who: "agent", at, ...cut(t, TEXT_MAX) });
      } else if (b?.type === "tool_use" && typeof b.name === "string") {
        const file = imageOf(b.name, b.input), shows = showsIn(b.input);
        out.push({ who: "tool", at, text: toolLine(b.name, b.input), ...(typeof b.id === "string" ? { tid: b.id } : {}), ...(errors.has(b.id) ? { error: true } : {}), ...(file ? { file } : {}), ...(shows ? { shows } : {}) });
      }
    }
    return out;
  }
  return [];
}

// A report's helper by name (FUN-340): Claude Code keeps each one's description, and the Agent step that started it,
// beside the session's transcript (<session>/subagents/agent-<id>.meta.json). Kept once read; a file not there yet is
// asked for again next time.
const helpers = new Map<string, { name?: string; tid?: string }>();
function helperOf(path: string, id: string) {
  if (!/^[\w-]{1,64}$/.test(id)) return {};
  const f = `${path.replace(/\.jsonl$/, "")}/subagents/agent-${id}.meta.json`;
  const had = helpers.get(f);
  if (had) return had;
  try {
    const m = JSON.parse(readFileSync(f, "utf8"));
    const h = { ...(typeof m.description === "string" && m.description.trim() ? { name: m.description.trim() } : {}), ...(typeof m.toolUseId === "string" ? { tid: m.toolUseId } : {}) };
    if (helpers.size > 500) helpers.clear();
    helpers.set(f, h);
    return h;
  } catch { return {}; }
}
function named(items: Said[], path: string): Said[] {
  for (const it of items) {
    if (it.who !== "report") continue;
    if (it.agent) { const h = helperOf(path, it.agent); if (h.name) it.from = h.name; if (h.tid) it.tid = h.tid; }
    delete it.agent;
  }
  return items;
}

const picUrl = (key: string, at: number) => (i: number) => `/api/picture?key=${encodeURIComponent(key)}&at=${at}&i=${i}`;

/** The offset after the file's last newline: where its complete lines end. */
function completeEnd(fd: number, size: number): number {
  let pos = size;
  while (pos > 0) {
    const len = Math.min(CHUNK, pos);
    pos -= len;
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, pos);
    const i = buf.lastIndexOf(0x0a);
    if (i >= 0) return pos + i + 1;
  }
  return 0;
}

/**
 * The page of the transcript that ends at byte `before` (default: the end of its complete lines), oldest first: at
 * least `limit` things said (back to the prompt that starts the turn, so a turn isn't split), with the tool calls and
 * notes between them. `older` is the offset to pass as `before` for the page before it (null at the start); `next`
 * is where the live tail reads on from. At most `budget` bytes are read, so a page can come back short.
 */
export function readPage(path: string, key: string, o: { before?: number | null; limit?: number; budget?: number } = {}): Page {
  const limit = Math.min(Math.max(o.limit ?? 30, 1), 200);
  const budget = o.budget ?? 48 << 20;
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const tail = completeEnd(fd, size);
    const end = o.before == null ? tail : Math.min(Math.max(0, Math.floor(o.before)), size);
    const errors = new Set<string>();
    const pages: Said[][] = [], queues: QueueOp[][] = [];
    let count = 0, older: number | null = end;
    for (const { line, start } of linesBackward(fd, end)) {
      older = start;
      let turn = false;
      if (line) {
        let rec: any = null;
        try { rec = JSON.parse(line); } catch {}
        const q: QueueOp[] = [];
        const items = itemsOf(rec, errors, q, picUrl(key, start));
        if (q.length) queues.push(q);
        if (items.length) {
          for (const it of items) if (it.tid && errors.has(it.tid)) it.error = true;
          pages.push(items);
          count += items.filter((i) => i.who !== "tool" && i.who !== "note").length;
          turn = items[0].who === "you" || items[0].who === "peer";
        }
      }
      if ((count >= limit && turn) || count >= limit * 3 || end - start >= budget) break;
    }
    return { items: named(pages.reverse().flat(), path), queue: queues.reverse().flat(), older: older === 0 ? null : older, next: tail };
  } finally { closeSync(fd); }
}

/** The live tail: the items in the complete lines written after byte `after`, oldest first, reading at most `budget`
 *  bytes (more comes back with `more`). `restart`: the file is shorter than `after` (rewritten): read the newest page. */
export function readTail(path: string, key: string, after: number, budget = 8 << 20): Tail {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const from = Math.max(0, Math.floor(after));
    const none = (next: number, more = false): Tail => ({ items: [], queue: [], next, errors: [], more });
    if (from > size) return { ...none(completeEnd(fd, size)), restart: true };
    const len = Math.min(budget, size - from);
    if (len <= 0) return none(from);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, from);
    const last = buf.lastIndexOf(0x0a);
    if (last < 0) {
      if (from + len >= size) return none(from);                            // a line still being written
      // one line longer than the budget: step over it
      for (let pos = from + len; pos < size; pos += CHUNK) {
        const b = Buffer.alloc(Math.min(CHUNK, size - pos));
        readSync(fd, b, 0, b.length, pos);
        const i = b.indexOf(0x0a);
        if (i >= 0) return none(pos + i + 1, pos + i + 1 < size);
      }
      return none(from);
    }
    const errors = new Set<string>(), items: Said[] = [], queue: QueueOp[] = [];
    for (let start = 0; start <= last;) {
      const nl = buf.indexOf(0x0a, start);
      let rec: any = null;
      try { rec = JSON.parse(buf.toString("utf8", start, nl)); } catch {}
      items.push(...itemsOf(rec, errors, queue, picUrl(key, from + start)));
      start = nl + 1;
    }
    for (const it of items) if (it.tid && errors.has(it.tid)) it.error = true;
    return { items: named(items, path), queue, next: from + last + 1, errors: [...errors], more: from + len < size };
  } finally { closeSync(fd); }
}

/** The line that starts at byte `at`, parsed (null if `at` isn't the start of a line, or it isn't JSON). */
function lineAt(path: string, at: number): any {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    if (!Number.isInteger(at) || at < 0 || at >= size) return null;
    if (at > 0) { const b = Buffer.alloc(1); readSync(fd, b, 0, 1, at - 1); if (b[0] !== 0x0a) return null; }
    const parts: Buffer[] = [];
    for (let pos = at, len = 0; pos < size && len < LINE_MAX; pos += CHUNK) {
      const b = Buffer.alloc(Math.min(CHUNK, size - pos));
      readSync(fd, b, 0, b.length, pos);
      const i = b.indexOf(0x0a);
      parts.push(i >= 0 ? b.subarray(0, i) : b);
      len += b.length;
      if (i >= 0) break;
    }
    try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
  } finally { closeSync(fd); }
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
/** The i-th picture of the prompt whose line starts at byte `at`: its bytes and type. */
export function pictureAt(path: string, at: number, i: number): { bytes: Buffer; type: string } | null {
  const rec = lineAt(path, at);
  const c = rec?.type === "user" ? rec.message?.content : rec?.type === "attachment" ? rec.attachment?.prompt : null;
  if (!Array.isArray(c)) return null;
  const img = c.filter((b: any) => b?.type === "image" && b.source?.type === "base64")[i];
  if (!img || !IMAGE_TYPES.has(img.source.media_type)) return null;
  return { bytes: Buffer.from(img.source.data, "base64"), type: img.source.media_type };
}

export interface Question { header?: string; question: string; multi?: boolean; options: { label: string; description?: string }[] }
/** What a waiting session waits on: its last tool call that has no result yet. A question (AskUserQuestion) comes
 *  with its questions and options; anything else is a tool asking for permission, in one line, with its command or
 *  plan when it has one. Null when the end of the transcript shows nothing pending. */
export interface Pending { tool: string; text: string; detail?: string; questions?: Question[] }
export function pendingAt(path: string): Pending | null {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size, done = new Set<string>();
    for (const { line, start } of linesBackward(fd, size)) {
      if (size - start > 8 << 20) break;
      if (!line) continue;
      let rec: any = null;
      try { rec = JSON.parse(line); } catch { continue; }
      if (!rec || rec.isSidechain) continue;
      const c = rec.message?.content;
      if (rec.type === "user" && Array.isArray(c)) {
        let prompt = false;
        for (const b of c) {
          if (b?.type === "tool_result" && typeof b.tool_use_id === "string") done.add(b.tool_use_id);
          else if (b?.type === "text" && !rec.isMeta) prompt = true;
        }
        if (prompt) return null;                                             // back at the prompt: nothing pending since
      } else if (rec.type === "user" && typeof c === "string" && !rec.isMeta) return null;
      if (rec.type !== "assistant" || !Array.isArray(c)) continue;
      for (const b of [...c].reverse()) {
        if (b?.type !== "tool_use" || typeof b.id !== "string" || done.has(b.id)) continue;
        const input = b.input ?? {};
        if (b.name === "AskUserQuestion" && Array.isArray(input.questions)) {
          const questions: Question[] = input.questions.slice(0, 6).map((q: any) => ({
            header: typeof q?.header === "string" ? q.header : undefined,
            question: String(q?.question ?? ""),
            multi: !!q?.multiSelect,
            options: (Array.isArray(q?.options) ? q.options : []).slice(0, 8).map((o: any) => ({
              label: String(o?.label ?? ""), ...(typeof o?.description === "string" ? { description: o.description } : {}),
            })),
          }));
          return { tool: b.name, text: questions.length === 1 ? questions[0].question : `${questions.length} questions`, questions };
        }
        const detail = b.name === "ExitPlanMode" ? input.plan : typeof input.command === "string" ? input.command
          : typeof input.file_path === "string" ? input.file_path : undefined;
        return { tool: b.name, text: toolLine(b.name, input), ...(typeof detail === "string" ? { detail: cut(detail, 4000).text } : {}) };
      }
    }
    return null;
  } finally { closeSync(fd); }
}
