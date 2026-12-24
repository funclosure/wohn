// The first line of a reply to a spoken message, from a background session's screen (FUN-343): found after that
// message, only once whole (something drawn after it, or the same in two looks), never two looks at once. The screens
// here are made up, in the shapes Claude Code 2.1.358 draws; `claude logs` is a stand-in script, passed in.
import { test, expect, beforeAll } from "bun:test";
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "wohn-firstline-")), stub = join(dir, "claude");
let F: typeof import("../server/agents/claude/firstline.ts");
beforeAll(async () => {
  // (the stand-in prints the screen in $dir/screen, after a moment, and notes each look's start and end)
  writeFileSync(stub, `#!/bin/sh\necho start >> ${dir}/looks\nsleep 0.2\ncat ${dir}/screen\necho end >> ${dir}/looks\n`);
  chmodSync(stub, 0o755);
  F = await import("../server/agents/claude/firstline.ts");
});

const NOTE = "❯ [Spoken in Wohn: the person said this aloud, and your reply will be read aloud to them. Before looking";
const asked = (words: string) => [NOTE, "  anything up, write one short line first.]", `  ${words}`, ""];

test("the first line after the spoken message, whole once something is drawn after it", () => {
  const rows = [...asked("Is the build up?"), "⏺ Looking at the build log first, then the", "  room's own record.", "", "⏺ Running 1 shell command…", "  ⎿  $ bun run build", "", "✶ Swooping… (3s)"];
  expect(F.firstLineOn(rows, "Is the build up?")).toEqual({ line: "Looking at the build log first, then the room's own record.", whole: true });
});

test("still being written: found, but not whole (the spinner and the prompt don't count)", () => {
  const rows = [...asked("Is the build up?"), "⏺ Looking at the build", "", "✶ Swooping… (1s)", "", "─────", "❯ ", "─────"];
  expect(F.firstLineOn(rows, "Is the build up?")).toEqual({ line: "Looking at the build", whole: false });
});

test("commands before it are passed over; an update saved as thinking loses its mark; CJK rows join without a space", () => {
  expect(F.firstLineOn([...asked("Which tests are slow?"), "⏺ Bash(bun test)", "  ⎿  ok", "", "⏺ One file takes most of it. · summary", "", "  Ran 1 shell command"], "Which tests are slow?"))
    .toEqual({ line: "One file takes most of it.", whole: true });
  expect(F.firstLineOn([...asked("測試慢嗎"), "⏺ 我先看一下測試的時間，", "  再告訴你。", "", "⏺ Read(test/a.ts)"], "測試慢嗎"))
    .toEqual({ line: "我先看一下測試的時間，再告訴你。", whole: true });
});

test("not on the screen, or nothing yet: null; an earlier spoken message's reply is never taken", () => {
  expect(F.firstLineOn(["⏺ Something from before.", "", "❯ "], "Is the build up?")).toBeNull();
  const rows = [...asked("Is the build up?"), "⏺ It's up.", "", ...asked("And the tests?"), "✶ Swooping… (1s)"];
  expect(F.firstLineOn(rows, "And the tests?")).toBeNull();
  expect(F.firstLineOn(rows, "Is the build up?")).toBeNull();          // (the latest spoken message is the one looked after)
  expect(F.firstLineOn([...asked("Is it up?"), "⏺ Typed, not spoken."].map((r) => r.replace("[Spoken in Wohn:", "[Typed:")), "Is it up?")).toBeNull();
});

test("a look through claude logs: one at a time, and the same line in two looks running is whole", async () => {
  writeFileSync(join(dir, "screen"), [...asked("Is the build up?"), "⏺ Looking at the build", "", "✶ Swooping… (1s)"].join("\r\n"));
  writeFileSync(join(dir, "looks"), "");
  const [a, b] = await Promise.all([F.lookForFirstLine("abc", "Is the build up?", stub), F.lookForFirstLine("abc", "Is the build up?", stub)]);
  expect(a).toEqual({ line: "Looking at the build", whole: false });
  expect(b).toEqual({ line: "Looking at the build", whole: true });
  expect(Bun.file(join(dir, "looks")).text()).resolves.toBe("start\nend\nstart\nend\n");
});
