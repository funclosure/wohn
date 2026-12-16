// Answering Claude Code's dialogs with keys (FUN-244 contract): the answering code drives a stand-in that takes keys as
// Claude Code does (test/claude-sim.ts), and must land the answer meant, by the keys it sends today.
import { test, expect } from "bun:test";
import { dialogOf } from "../server/agents/claude/dialog.ts";
import { wordsInto, tickAll, pickOne } from "../server/agents/claude/answer.ts";
import { ClaudeDialog } from "./claude-sim.ts";

const fruit = () => new ClaudeDialog("question", "Which fruit?", [{ label: "Apple" }, { label: "Pear" }, { label: "Plum" }, { label: "Type something else", typed: true }]);
const colours = () => new ClaudeDialog("multi", "Which colours?", [{ label: "Red" }, { label: "Green" }, { label: "Blue" }, { label: "Type something else", typed: true }]);
const write = () => new ClaudeDialog("permission", "Do you want to create x.txt?", [{ label: "Yes" }, { label: "Yes, and don't ask again" }, { label: "No" }]);

test("the stand-in reads as the recorded screens do", () => {
  for (const sim of [fruit(), colours(), write()]) expect(dialogOf(sim.lines())).toMatchSnapshot();
});
test("words in a question's own row", async () => {
  const sim = fruit();
  const r = await wordsInto(dialogOf(sim.lines()), sim.term(), 4, "Type something else", "Quince");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ pick: 4, text: "Quince" });
  expect(sim.keys).toMatchSnapshot();
}, 15000);
test("a permission prompt's No, amended with words", async () => {
  const sim = write();
  const r = await wordsInto(dialogOf(sim.lines()), sim.term(), 3, "No", "use the scratch folder instead");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ pick: 3, text: "use the scratch folder instead" });
  expect(sim.keys).toMatchSnapshot();
}, 15000);
test("words where none are taken", async () => {
  const sim = fruit();
  const r = await wordsInto(dialogOf(sim.lines()), sim.term(), 2, "Pear", "x");
  expect(r).toMatchObject({ ok: false, error: "that one doesn't take words" });
  expect(sim.keys).toEqual([]);
});
test("a changed question is not answered", async () => {
  const sim = fruit();
  const r = await wordsInto(dialogOf(sim.lines()), sim.term(), 4, "Something else entirely", "x");
  expect(r).toMatchObject({ ok: false, error: "the question on its screen has changed" });
  expect(sim.keys).toEqual([]);
});
test("several ticked, then Submit", async () => {
  const sim = colours();
  const r = await tickAll(dialogOf(sim.lines()), sim.term(), [{ n: 1, label: "Red" }, { n: 3, label: "Blue" }]);
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ picks: [1, 3] });
  expect(sim.keys).toMatchSnapshot();
}, 15000);
test("ticks with words in the multi-select's own row", async () => {
  const sim = colours();
  const r = await tickAll(dialogOf(sim.lines()), sim.term(), [{ n: 2, label: "Green" }], "Teal");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ picks: [2, 4], text: "Teal" });
  expect(sim.keys).toMatchSnapshot();
}, 15000);
test("a multi-select needs at least one", async () => {
  const sim = colours();
  expect(await tickAll(dialogOf(sim.lines()), sim.term(), [])).toMatchObject({ ok: false, error: "pick at least one" });
});
test("one choice: its number", async () => {
  const sim = fruit();
  const r = await pickOne(dialogOf(sim.lines()), sim.term(), 2, "Pear");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ pick: 2 });
  expect(sim.keys).toEqual(["2"]);
}, 10000);
test("one choice, from a row you type in: up out of it first", async () => {
  const sim = fruit();
  sim.at = 4;
  const r = await pickOne(dialogOf(sim.lines()), sim.term(), 1, "Apple");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ pick: 1 });
  expect(sim.keys).toEqual(["up", "1"]);
}, 10000);
test("a permission prompt's No", async () => {
  const sim = write();
  const r = await pickOne(dialogOf(sim.lines()), sim.term(), 3, "No");
  expect(r.ok).toBe(true);
  expect(sim.done).toEqual({ pick: 3 });
}, 10000);
test("one choice won't do for a row that takes words, nor for a multi-select", async () => {
  const q = fruit();
  expect(await pickOne(dialogOf(q.lines()), q.term(), 4, "Type something else")).toMatchObject({ ok: false, error: "that one asks you to type: answer it in its terminal" });
  const m = colours();
  expect(await pickOne(dialogOf(m.lines()), m.term(), 1, "Red")).toMatchObject({ ok: false, error: "it takes several answers: answer it in its terminal" });
  expect([...q.keys, ...m.keys]).toEqual([]);
});
