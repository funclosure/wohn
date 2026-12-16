// What a waiting Claude Code session waits on, short, for its slip in the room (FUN-244: moved from server/sessions.ts,
// unchanged).
import * as T from "./transcript.ts";
import { CC } from "./find.ts";
import { transcriptPath } from "./conversation.ts";
import type { Session, Ask } from "../types.ts";

// A permission prompt isn't in the transcript while it waits (Claude Code 2.1.346 writes the tool call once it has run),
// but a background session's job file says it ("needs": "approve Bash: git push"); a question (AskUserQuestion) is in
// the transcript, with its options. Kept per session by the transcript's size and the job file's time, so the room's
// poll (every 1.5 s) reads nothing new while nothing changes.
// "Which one? (Hold ⌥ + number (Recommended) · ⌘K list only)": the question, then its options in the brackets that close
// the line. Labels have brackets of their own, so the list starts at the "(" that matches the last ")", not the last "(".
export function splitOptions(line: string): { text: string; options?: string[] } {
  const t = line.trim();
  if (!t.endsWith(")")) return { text: t };
  let depth = 0;
  for (let i = t.length - 1; i >= 0; i--) {
    if (t[i] === ")") depth++;
    else if (t[i] === "(" && --depth === 0) {
      const inner = t.slice(i + 1, -1), text = t.slice(0, i).trim();
      if (!text || !/\s$/.test(t.slice(0, i)) || (!inner.includes(" · ") && !/[?:]$/.test(text))) return { text: t };
      return { text, options: inner.split(" · ").map((x) => x.trim()).filter(Boolean) };
    }
  }
  return { text: t };
}
const askCache = new Map<string, { sig: string; ask: Ask }>();
const shortTool = (t: string) => /^mcp__.+?__(.+)$/.exec(t)?.[1] ?? t;
const oneLine = (t: string, max = 160) => { const x = t.replace(/\s+/g, " ").trim(); return x.length > max ? x.slice(0, max - 1) + "…" : x; };
async function jobNeeds(s: Session): Promise<{ needs: string | null; t: number }> {
  if (!s.id) return { needs: null, t: 0 };
  const f = Bun.file(`${CC}/jobs/${s.id}/state.json`);
  try { return { needs: (await f.json())?.needs ?? null, t: f.lastModified }; } catch { return { needs: null, t: 0 }; }
}
export async function askOf(s: Session): Promise<Ask | null> {
  if (s.status !== "waiting") { askCache.delete(s.key); return null; }
  const path = await transcriptPath(s);
  const size = path ? Bun.file(path).size : 0;
  const job = s.id ? Bun.file(`${CC}/jobs/${s.id}/state.json`).lastModified : 0;
  const sig = `${size}:${job}:${s.waitingFor ?? ""}`;
  const hit = askCache.get(s.key);
  if (hit?.sig === sig) return hit.ask;
  const p = path ? T.pendingAt(path) : null;
  const { needs } = await jobNeeds(s);
  let ask: Ask;
  if (p?.questions?.length) {
    const q = p.questions[0];
    ask = p.questions.length === 1
      ? { kind: "question", text: oneLine(q.question, 200), options: q.options, ...(q.multi ? { multi: true } : {}), questions: 1 }
      : { kind: "question", text: oneLine(`${p.questions.length} questions: ${p.questions.map((x) => x.question).join(" · ")}`, 200), questions: p.questions.length };
  } else if (needs && /^approve\s/i.test(needs)) {
    const m = /^approve\s+([^:]+?):\s*([\s\S]*)$/i.exec(needs);
    ask = m ? { kind: "permission", tool: shortTool(m[1].trim()), text: oneLine(needs.replace(/^approve\s+/i, "")), detail: oneLine(m[2], 400) }
      : { kind: "permission", text: oneLine(needs) };
  } else if (p) {
    ask = { kind: "permission", tool: shortTool(p.tool), text: oneLine(p.text), ...(p.detail ? { detail: oneLine(p.detail, 400) } : {}) };
  } else if (needs && /^answer:/i.test(needs)) {
    const { text, options } = splitOptions(needs.replace(/^answer:\s*/i, ""));
    ask = { kind: "question", text: oneLine(text, 200), ...(options ? { options: options.map((label) => ({ label })) } : {}) };
  } else {
    const perm = /permission/i.test(s.waitingFor ?? "") || /^approve/i.test(needs ?? "");
    ask = { kind: perm ? "permission" : "input", text: oneLine(needs || (perm ? "It asks to go ahead" : "It needs you"), 200) };
  }
  askCache.set(s.key, { sig, ask });
  return ask;
}

