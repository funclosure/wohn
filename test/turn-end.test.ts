// The reply that ends a turn (FUN-333): Claude Code writes each block as a record of its own, each with its message's
// stop_reason; the text of an end_turn message is marked, so Listen stays under it even when a note follows (a
// background task finishing). Made up here, in Claude Code's shapes.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as T from "../server/agents/claude/transcript.ts";

const at = "2026-12-24T10:00:00.000Z";
const said = (text: string, stop: string) => JSON.stringify({ type: "assistant", timestamp: at, message: { role: "assistant", stop_reason: stop, content: [{ type: "text", text }] } });
const path = `${mkdtempSync(`${tmpdir()}/wohn-turn-end-`)}/s.jsonl`;
writeFileSync(path, [
  JSON.stringify({ type: "user", timestamp: at, message: { role: "user", content: "Ship it" } }),
  said("Filing it now.", "tool_use"),
  JSON.stringify({ type: "assistant", timestamp: at, message: { role: "assistant", stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "true" } }] } }),
  said("Shipped: the room is up.", "end_turn"),
  JSON.stringify({ type: "attachment", timestamp: at, attachment: { type: "queued_command", prompt: "<task-notification>\n<summary>Build finished</summary>\n</task-notification>" } }),
  said("The build is done too.", "end_turn"),
].join("\n") + "\n");

test("the words that end a turn are marked; working lines aren't", () => {
  const items = T.readPage(path, "k", { limit: 50 }).items.filter((x) => x.who === "agent" || x.who === "note");
  expect(items.map((x) => [x.who, x.text, !!x.ends])).toEqual([
    ["agent", "Filing it now.", false],
    ["agent", "Shipped: the room is up.", true],
    ["note", "Background task: Build finished", false],
    ["agent", "The build is done too.", true],
  ]);
});
