// Reading where a session runs from its environment, and what isn't a session (FUN-229, FUN-242).
import { test, expect } from "bun:test";
import { hintFrom } from "../server/hosts.ts";
import { SCRATCH } from "../server/agents/claude/find.ts";

test("Herdr, Rex, neither", () => {
  expect(hintFrom("claude HERDR_PANE_ID=w1:p2 HERDR_SESSION=work HERDR_BIN_PATH=/x/herdr")).toEqual({ host: "Herdr", pane: "w1:p2", session: "work", bin: "/x/herdr" });
  expect(hintFrom("claude REX_BLOCK=block:abc TERM_PROGRAM=rex")).toEqual({ host: "Rex", pane: "block:abc" });
  expect(hintFrom("claude REX_BLOCK=block:abc HERDR_PANE_ID=w2:p3")?.host).toBe("Herdr");    // (Herdr started from a Rex pane)
  expect(hintFrom("claude TERM_PROGRAM=ghostty")).toBeNull();
});
test("a session's scratchpad is not a session's folder", () => {
  expect(SCRATCH.test("/private/tmp/claude-501/-Users-me-x/abc/scratchpad")).toBe(true);
  expect(SCRATCH.test("/tmp/claude-501/p/q/scratchpad/cnt")).toBe(true);
  expect(SCRATCH.test("/Users/me/Workspace/scratchpad")).toBe(false);
});
test("a worktree folds into its project, for a session's line", async () => {
  const { claude } = await import("../server/agents/claude/index.ts");
  expect("/Users/me/p/my-game/.claude/worktrees/design".replace(claude.worktree, "")).toBe("/Users/me/p/my-game");
  expect("/Users/me/p/my-game/.claude/worktrees/design/sub/dir".replace(claude.worktree, "")).toBe("/Users/me/p/my-game");
  expect("/Users/me/p/my-game".replace(claude.worktree, "")).toBe("/Users/me/p/my-game");
  expect(claude.attach!("abcd1234").slice(1)).toEqual(["attach", "abcd1234"]);
});
