// Codex as the room sees it (FUN-244 step 5): its thread items as the room's conversation, and what it asks as the
// room's slip and dialog, from fixtures recorded in a scratch folder with a stand-in model (docs/48 §13).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { saidOf, pageOf, tailOf, type Entry } from "../server/agents/codex/said.ts";
import { askOf, dialogOf, replyFor, refusal, type Req } from "../server/agents/codex/asks.ts";
import { codex } from "../server/agents/codex/index.ts";
import { agentOf } from "../server/agents/index.ts";
import { reachFor } from "../server/sessions.ts";

const items: Entry[] = JSON.parse(readFileSync(`${import.meta.dir}/fixtures/codex/items.json`, "utf8"));
const approval: Req = JSON.parse(readFileSync(`${import.meta.dir}/fixtures/codex/approval.json`, "utf8"));
const pic = (at: number, i: number) => `/p/${at}/${i}`;

test("a thread's items read as what you said, what it said, and a line per tool", () => {
  const all = items.flatMap((e, i) => saidOf(e, i, pic));
  expect(all.map((x) => x.who)).toEqual(["you", "agent", "you", "tool", "agent"]);
  expect(all[0].text).toBe("hello from the terminal");
  expect(all[1].text).toBe("pong: hello from the terminal");
  expect(all[3].text).toBe("Shell: touch approved.txt");
  expect(all[0].at).toMatch(/^\d{4}-\d\d-\d\dT/);
});

test("pages go back by position, ending at a turn's start; the tail reads on from a position", () => {
  const p = pageOf(items, null, 1, pic);
  expect(p.items.map((x) => x.who)).toEqual(["you", "tool", "agent"]);
  expect(p.older).toBe(2);
  expect(p.next).toBe(5);
  const back = pageOf(items, p.older, 1, pic);
  expect(back.items.map((x) => x.who)).toEqual(["you", "agent"]);
  expect(back.older).toBe(null);
  expect(tailOf(items, 3, pic).items.map((x) => x.who)).toEqual(["tool", "agent"]);
  expect(tailOf(items, 5, pic).items).toEqual([]);
  expect(tailOf(items, 9, pic).restart).toBe(true);
});

test("pictures you sent are shown by where they are", () => {
  const e: Entry = { item: { type: "userMessage", content: [{ type: "text", text: "look", text_elements: [] }, { type: "localImage", path: "/tmp/a.png" }] } };
  expect(saidOf(e, 7, pic)).toEqual([{ who: "you", text: "look", pics: ["/p/7/1"] }]);
});

test("an approval: its slip, its dialog with Codex's own choices, and the reply for each", () => {
  expect(askOf(approval)).toEqual({ kind: "permission", text: "Shell: touch approved.txt", tool: "Shell", detail: "touch approved.txt" });
  const d = dialogOf(approval)!;
  expect(d.title).toBe("Would you like to run the following command?");
  expect(d.lines).toEqual(["Reason: the test asks to run it", "$ touch approved.txt"]);
  expect(d.choices.map((c) => c.label)).toEqual(["Yes, proceed", "Yes, and don't ask again for commands that start with `touch approved.txt`", "No, and stop"]);
  expect(replyFor(approval, 1, "Yes, proceed")).toEqual({ result: { decision: "accept" } });
  expect(d.choices.map((c) => c.description)).toEqual([undefined, "Saved in Codex's own rules, so it lasts beyond this room", undefined]);
  expect(replyFor(approval, 2, d.choices[1].label)).toEqual({ result: { decision: { acceptWithExecpolicyAmendment: { execpolicy_amendment: ["touch", "approved.txt"] } } } });
  expect(replyFor(approval, 1, "No")).toEqual({ error: "the question has changed" });
  expect(refusal(approval)).toEqual({ decision: "decline" });
});

test("a question with options, and one you answer in words", () => {
  const q: Req = { id: 9, method: "item/tool/requestUserInput", params: { threadId: "t", turnId: "u", itemId: "i", isBlocking: true, autoResolutionMs: null,
    questions: [{ id: "q1", header: "Pick", question: "Which colour?", isOther: true, isSecret: false, options: [{ label: "Red", description: "warm" }, { label: "Blue", description: "cool" }] }] } };
  expect(askOf(q)).toMatchObject({ kind: "question", text: "Which colour?", options: [{ label: "Red" }, { label: "Blue" }] });
  expect(dialogOf(q)!.choices.map((c) => [c.label, !!c.typed])).toEqual([["Red", false], ["Blue", false], ["Type something else", true]]);
  expect(replyFor(q, 2, "Blue")).toEqual({ result: { answers: { q1: { answers: ["Blue"] } } } });
  expect(replyFor(q, 3, "Type something else", "green")).toEqual({ result: { answers: { q1: { answers: ["green"] } } } });
  const secret: Req = { ...q, params: { ...q.params, questions: [{ ...q.params.questions[0], isSecret: true }] } };
  expect(dialogOf(secret)).toBe(null);
});

test("a Codex session is found by its key, answered by protocol, said to as typed, with no terminal tab", () => {
  const s = { key: "codex:01a27dcd-c704-7921-a4f3-3f790e03228c", id: "01a27dcd-c704-7921-a4f3-3f790e03228c", pid: 0, name: "x", cwd: "/tmp", kind: "protocol" as const, status: "idle" as const };
  expect(agentOf(s)).toBe(codex);
  expect(agentOf({ key: "4a6d2c1e-0000-0000-0000-000000000000" }).id).toBe("claude");
  expect(codex.can(s)).toEqual({ read: true, say: "typed", answer: "protocol", terminal: false, rename: true, wake: true, stop: true });
  expect(codex.can({ ...s, kind: "interactive" })).toMatchObject({ say: false, answer: false, rename: false });
});

test("its asks are answered by protocol from the room", async () => {
  const can = codex.can({ key: "codex:x", id: "x", pid: 0, name: "x", cwd: "/tmp", kind: "protocol", status: "waiting" });
  expect(await reachFor(can, async () => false)).toBe("protocol");
});

test("with no daemon, a terminal's thread is read from what Codex stores, the same way", async () => {
  const { read } = await import("../server/agents/codex/stored.ts");
  const r = read(`${import.meta.dir}/fixtures/codex/rollout.jsonl`);
  expect(r.busy).toBe(false);
  expect(r.name).toBe("hello from the terminal 5");
  const all = r.entries.flatMap((e, i) => saidOf(e, i, pic));
  expect(all.map((x) => [x.who, x.text])).toEqual([
    ["you", "hello from the terminal 5"], ["agent", "pong: hello from the terminal 5"],
    ["you", "RUN: touch e5b.txt"], ["tool", "Shell: touch e5b.txt"], ["agent", expect.stringMatching(/^done: Chunk ID/)],
    ["you", "hello from the room"], ["agent", "pong: hello from the room"],
  ]);
});
