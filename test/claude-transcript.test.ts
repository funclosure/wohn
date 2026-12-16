// Claude Code's transcripts → the room's conversation (FUN-244 contract): what each recorded transcript gives as a page,
// as a live tail, and as what it waits on at every tool call. Snapshots hold what today's code gives; a move must give
// the same.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as T from "../server/agents/claude/transcript.ts";

const dir = `${import.meta.dir}/fixtures/claude`;
const names = [...new Bun.Glob("*.jsonl").scanSync({ cwd: dir })].sort();
const tmp = mkdtempSync(`${tmpdir()}/wohn-test-`);

for (const n of names) {
  const path = `${dir}/${n}`;
  test(`${n}: a page`, () => expect(T.readPage(path, "k", { limit: 200 })).toMatchSnapshot());
  test(`${n}: pages back, a few at a time, add up to the whole`, () => {
    const whole = T.readPage(path, "k", { limit: 200 }).items;
    const got: unknown[] = [];
    let before: number | null = null;
    for (let i = 0; i < 50; i++) {
      const p = T.readPage(path, "k", { before, limit: 2 });
      got.unshift(...p.items);
      if (p.older === null) break;
      before = p.older;
    }
    expect(got).toEqual(whole);
  });
  test(`${n}: the live tail from the start`, () => expect(T.readTail(path, "k", 0)).toMatchSnapshot());
  test(`${n}: what it waits on, cut after each line`, async () => {
    const lines = (await Bun.file(path).text()).split("\n").filter(Boolean);
    const at: unknown[] = [];
    lines.forEach((_, i) => {
      const cut = `${tmp}/${n}-${i}.jsonl`;
      writeFileSync(cut, lines.slice(0, i + 1).join("\n") + "\n");
      at.push([i, T.pendingAt(cut)]);
    });
    expect(at).toMatchSnapshot();
  });
}
test("toolLine", () => {
  expect(T.toolLine("Bash", { command: "ls -la\nmore", description: "List" })).toBe("Bash: List");
  expect(T.toolLine("mcp__claude_ai_Linear__get_issue", { id: "X" })).toBe("get_issue (Linear)");
  expect(T.toolLine("AskUserQuestion", { questions: [{ question: "Which one?" }] })).toBe("AskUserQuestion: Which one?");
});
