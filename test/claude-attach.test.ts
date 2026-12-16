// A background Claude Code session reached by `claude attach` (FUN-244 step 3 contract): the bytes Wohn sends it and
// what it reads back, through a stand-in claude (test/fake-claude.ts) that draws recorded screens and logs its input.
import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";

const here = import.meta.dir, screens = `${here}/fixtures/claude/screens`;
function run(args: string[], screen: string, after?: string) {
  const dir = mkdtempSync(`${tmpdir()}/wohn-attach-`), log = `${dir}/log`;
  const p = Bun.spawnSync(["bun", `${here}/attach-run.ts`, ...args], {
    env: { ...process.env, WOHN_CLAUDE: `${here}/fake-claude.ts`, FAKE_SCREEN: `${screens}/${screen}.txt`, FAKE_LOG: log, ...(after ? { FAKE_AFTER: `${screens}/${after}.txt` } : {}) },
    stdout: "pipe", stderr: "pipe",
  });
  const sent = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).join("") : "";
  return { out: JSON.parse(p.stdout.toString().trim().split("\n").pop() || "null"), sent, err: p.stderr.toString() };
}
test("typing a line in: lines by Option+Enter, pictures pasted, then Enter", () => {
  const r = run(["say", "first line\nsecond", "/tmp/a.png"], "none");
  expect(r.out).toBe("typed");
  expect(r.sent).toBe("first line\x1b\rsecond \x1b[200~/tmp/a.png\x1b[201~\r");
}, 20000);
test("reading its dialog by attaching", () => {
  const r = run(["dialog"], "question");
  expect(r.out?.choices?.map((c: any) => c.label)).toEqual(["Apple", "Pear", "Plum", "Type something else"]);
  expect(r.sent).toBe("");
}, 20000);
test("answering one choice: its digit, then the dialog is gone", () => {
  const r = run(["answer", "2", "Pear"], "question", "none");
  expect(r.out).toEqual({ ok: true, next: null });
  expect(r.sent).toBe("2");
}, 20000);
test("a changed question isn't answered, and nothing is sent", () => {
  const r = run(["answer", "2", "Banana"], "question", "none");
  expect(r.out).toMatchObject({ ok: false, error: "the question on its screen has changed" });
  expect(r.sent).toBe("");
}, 20000);
test("putting it aside: Esc", () => {
  const r = run(["dismiss"], "question");
  expect(r.sent).toBe("\x1b");
}, 20000);
