// Pi as the room sees it (FUN-244): its session file as the room's conversation, from a file recorded in a scratch
// folder with a stand-in model; its dialogs; its capabilities (docs/48 §16–17).
import { test, expect } from "bun:test";
import { writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { pageOf, tailOf, readFile, midTurn, nameOf, pictureAt } from "../server/agents/pi/said.ts";
import { pi } from "../server/agents/pi/index.ts";
import { agentOf } from "../server/agents/index.ts";

const FILE = `${import.meta.dir}/fixtures/pi/session.jsonl`;
const pic = (at: number, i: number) => `/p/${at}/${i}`;

test("a session file reads as what you said, what it said, a line per tool, newest page first", () => {
  const p = pageOf(FILE, null, 50, pic);
  expect(p.items.map((x) => [x.who, x.text])).toEqual([
    ["you", "hello from wohn"], ["agent", "pong: hello from wohn"],
    ["you", "RUN: touch pi1.txt"], ["tool", "Bash: touch pi1.txt"], ["agent", "done: (no output)"],
    ["you", "RUN: touch pi-gate.txt"], ["tool", "Bash: touch pi-gate.txt"], ["agent", "done: (no output)"],
    ["you", "hello again"], ["agent", "pong: hello again"],
  ]);
  expect(p.older).toBe(null);
  expect(p.next).toBe(readFileSync(FILE).length);
  expect(nameOf(FILE)).toBe("pi-test");
  expect(midTurn(FILE)).toBe(false);
});

test("Pi 1.10's file reads the same: its system message (new in 1.10) isn't shown", () => {
  const F = `${import.meta.dir}/fixtures/pi/session-1.10.jsonl`;
  expect(readFileSync(F, "utf8")).toContain('"role":"system"');
  expect(pageOf(F, null, 50, pic).items.map((x) => [x.who, x.text])).toEqual(pageOf(FILE, null, 50, pic).items.map((x) => [x.who, x.text]));
  expect([nameOf(F), midTurn(F)]).toEqual(["pi-test", false]);
});

test("pages go back by byte offset, ending at a turn's start; the tail reads on from one", () => {
  const p = pageOf(FILE, null, 1, pic);
  expect(p.items.map((x) => x.who)).toEqual(["you", "agent"]);
  const back = pageOf(FILE, p.older, 1, pic);
  expect(back.items.map((x) => x.text)).toEqual(["RUN: touch pi-gate.txt", "Bash: touch pi-gate.txt", "done: (no output)"]);
  expect(tailOf(FILE, p.older!, pic).items.map((x) => x.who)).toEqual(["you", "agent"]);
  expect(tailOf(FILE, p.next, pic).items).toEqual([]);
  expect(tailOf(FILE, p.next + 5, pic).restart).toBe(true);
});

test("the path back from the newest entry: a branch left behind isn't shown; errors and pictures", () => {
  const d = mkdtempSync(`${tmpdir()}/pi-test-`), f = `${d}/s.jsonl`;
  const m = (id: string, parentId: string | null, message: any) => JSON.stringify({ type: "message", id, parentId, timestamp: "2026-12-16T08:00:00.000Z", message });
  writeFileSync(f, [
    JSON.stringify({ type: "session", version: 3, id: "s1", timestamp: "2026-12-16T08:00:00.000Z", cwd: "/tmp" }),
    m("a", null, { role: "user", content: [{ type: "text", text: "look" }, { type: "image", data: Buffer.from("png!").toString("base64"), mimeType: "image/png" }] }),
    m("b", "a", { role: "assistant", content: [{ type: "text", text: "the old answer" }], stopReason: "stop" }),
    m("c", "a", { role: "assistant", content: [{ type: "toolCall", id: "t1", name: "bash", arguments: { command: "false" } }], stopReason: "toolUse" }),
    m("d", "c", { role: "toolResult", toolCallId: "t1", toolName: "bash", content: [{ type: "text", text: "" }], isError: true }),
    m("e", "d", { role: "assistant", content: [], stopReason: "error", errorMessage: "No API key for provider" }),
  ].join("\n") + "\n");
  const items = pageOf(f, null, 50, pic).items;
  expect(items.map((x) => [x.who, x.text, x.error ?? false])).toEqual([["you", "look", false], ["tool", "Bash: false", true], ["note", "It stopped: No API key for provider", false]]);
  const at = readFile(f).entries[0].at;
  expect(items[0].pics).toEqual([`/p/${at}/1`]);
  expect(pictureAt(f, at, 1)?.bytes.toString()).toBe("png!");
});

test("a Pi session is found by its key; live ones are said to as typed and answered by protocol; one in a terminal is read only", () => {
  const s = { key: "pi:01a27dec-059c-7190-8baa-2f5cdda00bdd", id: "01a27dec", pid: 1, name: "x", cwd: "/tmp", kind: "protocol" as const, status: "idle" as const };
  expect(agentOf(s)).toBe(pi);
  expect(pi.can(s)).toEqual({ read: true, say: "typed", answer: "protocol", terminal: false, rename: true, wake: true, stop: true });
  expect(pi.can({ ...s, kind: "interactive" })).toEqual({ read: true, say: false, answer: false, terminal: false, rename: false, wake: false, stop: false });
});
