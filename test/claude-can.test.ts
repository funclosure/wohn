// What Wohn can do with a Claude Code session (FUN-244 step 4, docs/48 §4): the page reads this, not `kind`, so for
// Claude it must say exactly what `kind` stood for.
import { test, expect } from "bun:test";
import { claude } from "../server/agents/claude/index.ts";
const base = { key: "k", pid: 1, name: "n", cwd: "/tmp", status: "idle" as const };
test("a background session: typed into, answered on its screen, a terminal, renamed, woken, stopped", () => {
  expect(claude.can({ ...base, id: "abcd1234", kind: "background" })).toEqual({ read: true, say: "typed", answer: "screen", terminal: true, rename: true, wake: true, stop: true });
});
test("one in Rex or Herdr: messages, its dialogs through the pane, nothing else", () => {
  for (const host of ["Rex", "Herdr"]) expect(claude.can({ ...base, id: null, kind: "interactive", host })).toEqual({ read: true, say: "message", answer: "screen", terminal: false, rename: false, wake: false, stop: false });
});
test("one in another terminal: messages only", () => {
  expect(claude.can({ ...base, id: null, kind: "interactive", host: "Ghostty" }).answer).toBe(false);
  expect(claude.can({ ...base, id: null, kind: "interactive" }).say).toBe("message");
});
test("how a waiting session's ask is answered: attached, through its pane when found, else not from the room", async () => {
  const { reachFor } = await import("../server/sessions.ts");
  const yes = async () => true, no = async () => false;
  expect(await reachFor(claude.can({ ...base, id: "abcd1234", kind: "background" }), no)).toBe("attach");
  expect(await reachFor(claude.can({ ...base, id: null, kind: "interactive", host: "Rex" }), yes)).toBe("pane");
  expect(await reachFor(claude.can({ ...base, id: null, kind: "interactive", host: "Rex" }), no)).toBe(null);
  expect(await reachFor(claude.can({ ...base, id: null, kind: "interactive", host: "Ghostty" }), yes)).toBe(null);
  expect(await reachFor({ read: true, say: "typed", answer: "protocol", terminal: false, rename: true, wake: true, stop: true }, no)).toBe("protocol");
});
