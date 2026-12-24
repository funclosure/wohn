// A working line saved as thinking (FUN-344): newer models give their words between commands as progress updates,
// which Claude Code saves as a thinking block with words, its record marked staysIfReplyIsCut, in a session showing
// thinking as "updates". Reasoning has no words; summaries of it have words but neither mark. Made up here, in Claude
// Code's shapes.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as T from "../server/agents/claude/transcript.ts";

const at = "2026-12-25T10:00:00.000Z";
const rec = (block: object, extra: object = {}, stop = "tool_use") => JSON.stringify({ type: "assistant", timestamp: at, ...extra, message: { role: "assistant", stop_reason: stop, content: [block] } });
const think = (thinking: string) => ({ type: "thinking", thinking, signature: "c2lnbmF0dXJl" });
const read = (lines: string[]) => {
  const path = `${mkdtempSync(`${tmpdir()}/wohn-narration-`)}/s.jsonl`;
  writeFileSync(path, [JSON.stringify({ type: "user", timestamp: at, message: { role: "user", content: "Is the build up?" } }), ...lines].join("\n") + "\n");
  return T.readPage(path, "k", { limit: 50 }).items.filter((x) => x.who === "agent").map((x) => [x.text, !!x.ends]);
};

test("a progress update saved as thinking is a working line; reasoning isn't", () => {
  expect(read([
    rec(think(""), { thinkingDisplay: "updates" }),                                          // reasoning: no words
    rec(think("Looking at the build log first."), { thinkingDisplay: "updates", staysIfReplyIsCut: true }),
    rec({ type: "tool_use", id: "t1", name: "Bash", input: { command: "true" } }, { thinkingDisplay: "updates" }),
    rec(think("Two warnings in it; checking where they come from."), { thinkingDisplay: "updates", staysIfReplyIsCut: true }),
    rec({ type: "text", text: "It's up, with two harmless warnings." }, { thinkingDisplay: "updates" }, "end_turn"),
  ])).toEqual([
    ["Looking at the build log first.", false],
    ["Two warnings in it; checking where they come from.", false],
    ["It's up, with two harmless warnings.", true],
  ]);
});

test("words in thinking with neither mark (summaries of the reasoning) stay out", () => {
  expect(read([
    rec(think("Weighing whether the log or the tests matter more here."), { thinkingDisplay: "summarized" }),
    rec(think("Some reasoning, from a session with no such fields at all.")),
    rec({ type: "text", text: "It's up." }, {}, "end_turn"),
  ])).toEqual([["It's up.", true]]);
});
