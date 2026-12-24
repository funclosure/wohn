// A line typed into a background Claude Code session is reported typed only once it's seen to be (FUN-299: on a busy
// Mac a line was lost while Wohn said it was typed, and a question drawn late could have taken it as its answer).
// Through the stand-in `claude attach` (test/fake-claude.ts), with its prompt working, and made late, slow, or worse.
import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";

const here = import.meta.dir, screens = `${here}/fixtures/claude/screens`;
// (each test its own stand-in session in its own folder, so they run side by side: they spend their time waiting on it,
// and one after another the file took 81 s, the most of the whole suite)
async function run(args: string[], env: Record<string, string>, screen = "none") {
  const dir = mkdtempSync(`${tmpdir()}/wohn-typing-`), sub = `${dir}/submitted`, ans = `${dir}/answered`;
  const p = Bun.spawn(["bun", `${here}/attach-run.ts`, ...args], {
    // (the waits for a line to show and to be taken: 4 s, not 10, so a test that waits one out doesn't take long; a line
    // that does show is seen at once, whatever the wait)
    env: { ...process.env, WOHN_SHOW_MS: "4000", WOHN_TAKE_MS: "4000", WOHN_CLAUDE: `${here}/fake-claude.ts`, FAKE_SCREEN: `${screens}/${screen}.txt`, FAKE_SUBMITTED: sub, FAKE_ANSWERED: ans, ...env },
    stdout: "pipe", stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  const lines = (f: string) => existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  return { out: JSON.parse(stdout.trim().split("\n").pop() || "null"), submitted: lines(sub), answered: lines(ans), err: stderr };
}

test.concurrent("on time: typed, and taken once", async () => {
  const r = await run(["say", "hello there"], {});
  expect(r.out).toBe("typed");
  expect(r.submitted).toEqual(["hello there"]);
}, 30000);

test.concurrent("its screen comes up 2.5 s late (later than the 1.5 s it used to wait): it waits, then types", async () => {
  const r = await run(["say", "late hello"], { FAKE_LATE_MS: "2500" });
  expect(r.out).toBe("typed");
  expect(r.submitted).toEqual(["late hello"]);
}, 40000);

test.concurrent("it reads slowly: Enter isn't let go of before the line is taken", async () => {
  const r = await run(["say", "slow hello"], { FAKE_SLOW_MS: "1500" });
  expect(r.out).toBe("typed");
  expect(r.submitted).toEqual(["slow hello"]);
}, 40000);

test.concurrent("a question is drawn late, where the line would go: nothing typed into it, and said so", async () => {
  const r = await run(["say", "not an answer"], { FAKE_LATE_MS: "3000", FAKE_QUESTION_MS: "2900", FAKE_QUESTION: `${screens}/question.txt`, FAKE_EARLY: "buffer" });
  expect(r.out?.error).toMatch(/asking you something/);
  expect(r.answered).toEqual([]);
  expect(r.submitted).toEqual([]);
}, 40000);

test.concurrent("it never draws: nothing typed, and said so", async () => {
  const r = await run(["say", "into nothing"], { FAKE_NEVER: "1", WOHN_DRAW_MS: "3000" });
  expect(r.out?.error).toMatch(/couldn't reach it/);
  expect(r.submitted).toEqual([]);
}, 30000);

test.concurrent("Enter is lost: not reported typed, and not typed again", async () => {
  const r = await run(["say", "enter goes missing"], { FAKE_LOSE_ENTER: "1" });
  expect(r.out?.error).toMatch(/may not have gone in/);
  expect(r.submitted).toEqual([]);
}, 40000);

// ---------- an Enter that doesn't take on a very busy Mac (FUN-317) ----------
test.concurrent("the first Enter doesn't take: pressed once more, as the line is just as it was typed, and it goes in once", async () => {
  const r = await run(["say", "the first enter is lost"], { FAKE_LOSE_FIRST_ENTER: "1" });
  expect(r.out?.error).toBeUndefined();
  expect(r.submitted).toEqual(["the first enter is lost"]);
  expect(r.err).toMatch(/Enter pressed once more/);
}, 40000);

test.concurrent("the first Enter is taken late, after the wait: the second finds its prompt empty, and the line goes in once", async () => {
  const r = await run(["say", "taken late"], { FAKE_FIRST_ENTER_LATE_MS: "5000" });
  expect(r.out?.error).toBeUndefined();
  expect(r.submitted).toEqual(["taken late"]);
}, 40000);

test.concurrent("a question comes up while Enter hasn't taken: nothing pressed into it, nothing sent, and said so", async () => {
  const r = await run(["say", "not into a question"], { FAKE_LOSE_FIRST_ENTER: "1", FAKE_QUESTION_MS: "2500", FAKE_QUESTION: `${screens}/question.txt` });
  expect(r.out?.error).toMatch(/may not have gone in/);
  expect(r.answered).toEqual([]);
  expect(r.submitted).toEqual([]);
  expect(r.err).not.toMatch(/Enter pressed once more/);
}, 40000);

test.concurrent("other words in its prompt by then: no second Enter (only the line as it was typed gets one)", async () => {
  // (Enter never takes, and someone's words are added to the line meanwhile: they'd be sent with it)
  const r = await run(["say", "mine alone"], { FAKE_LOSE_ENTER: "1", FAKE_ADD_AFTER_MS: "2000", FAKE_ADD: " and theirs" });
  expect(r.out?.error).toMatch(/may not have gone in/);
  expect(r.err).not.toMatch(/Enter pressed once more/);
}, 40000);

// ---------- Claude Code as it is now (2.1.357), and the next one ----------
import { promptOf, showsLine, holdsLine } from "../server/agents/claude/dialog.ts";
import { Screen } from "../server/screen.ts";
const screenOf = (f: string) => readFileSync(`${screens}/${f}.txt`, "utf8").split("\n");

test("its prompt is read with its name in the rule above, or none, a long one, a Chinese one; busy; under its survey", () => {
  for (const f of ["named", "unnamed", "named-long", "named-cjk", "busy", "survey", "none"]) expect(promptOf(screenOf(f))).toBe("");
  expect(promptOf(screenOf("suggestion"))).toBe('Try "run the tests"');
  for (const f of ["question", "multi", "permission", "trust", "unknown-prompt"]) expect(promptOf(screenOf(f))).toBeNull();
});

test("a line is seen by its start and its end; taken once it's gone, a suggestion after it or not", () => {
  const t = "1 more thing: run the tests again and tell me";
  expect(showsLine("1 more thing: run the tests again\n  and tell me", t)).toBe(true);
  expect(showsLine(" more thing: run the tests again and tell me", t)).toBe(false);     // (its first character lost)
  expect(showsLine("1 more thing: run the", t)).toBe(false);
  expect(showsLine("[Pasted text #1 +20 lines]", t)).toBe(true);
  expect(holdsLine('Try "run the tests"', t)).toBe(false);
  expect(holdsLine(t, t)).toBe(true);
});

test("a suggestion in grey isn't something typed; words typed by hand are", () => {
  const sc = new Screen(120, 6);
  sc.write("\x1b[38;2;136;136;136m──────── notes ─\r\n\x1b[39m❯ \x1b[2mplease push\x1b[22m\r\n\x1b[38;2;136;136;136m────────\r\n");
  expect(promptOf(sc.text())).toBe("please push");
  expect(promptOf(sc.bright())).toBe("");
});

for (const f of ["named", "named-long", "named-cjk", "busy", "suggestion"])
  test.concurrent(`typed in, and taken once: ${f}`, async () => {
    const r = await run(["say", "hello from the room"], {}, f);
    expect(r.out).toBe("typed");
    expect(r.submitted).toEqual(["hello from the room"]);
  }, 30000);

test.concurrent("words someone typed in its prompt already: nothing typed, and said so", async () => {
  const r = await run(["say", "mine"], { FAKE_DRAFT: "half a thought of theirs" }, "named");
  expect(r.out?.error).toMatch(/words typed in its prompt already/);
  expect(r.submitted).toEqual([]);
}, 30000);

test.concurrent("its survey over the prompt: a line starting with a digit isn't typed into it; another line is", async () => {
  const r = await run(["say", "1 more thing"], {}, "survey");
  expect(r.out?.error).toMatch(/survey/);
  expect(r.answered).toEqual([]);
  expect(r.submitted).toEqual([]);
  const r2 = await run(["say", "one more thing"], {}, "survey");
  expect(r2.out).toBe("typed");
  expect(r2.submitted).toEqual(["one more thing"]);
}, 40000);

test.concurrent("its first character lost: not sent, and said so", async () => {
  const r = await run(["say", "hello there"], { FAKE_EAT_FIRST: "1" }, "named");
  expect(r.out?.error).toMatch(/didn't show whole/);
  expect(r.submitted).toEqual([]);
}, 30000);

test.concurrent("a prompt drawn in a way not known: typed once it's still, seen on its screen, and the log says so", async () => {
  const r = await run(["say", "hello from the room"], { FAKE_PROMPT: "▶ " }, "unknown-prompt");
  expect(r.out).toBe("typed");
  expect(r.submitted).toEqual(["hello from the room"]);
  expect(r.err).toMatch(/without recognising its prompt/);
}, 30000);

test.concurrent("a prompt drawn in a way not known, and what's typed doesn't show: not sent", async () => {
  const r = await run(["say", "hello from the room"], { FAKE_PROMPT: "▶ ", FAKE_NO_ECHO: "1" }, "unknown-prompt");
  expect(r.out?.error).toMatch(/didn't show whole/);
  expect(r.submitted).toEqual([]);
}, 30000);

// ---------- a session at work with a numbered list on its screen; a line of Wohn's own left in its prompt ----------
import { dialogOf } from "../server/agents/claude/dialog.ts";

test("a numbered list in a session at work (from Claude, or the person) isn't a question: its prompt is under it", () => {
  for (const f of ["busy-list", "busy-list-person", "busy"]) expect(dialogOf(screenOf(f))).toBeNull();
  expect(dialogOf(screenOf("permission"))?.choices.length).toBe(3);
  expect(dialogOf(screenOf("question"))?.choices.length).toBe(4);
  expect(dialogOf(screenOf("multi"))?.choices.length).toBe(4);
  expect(dialogOf(screenOf("trust"))).toBeNull();
});

for (const f of ["busy-list", "busy-list-person"])
  test.concurrent(`typed in while it works with a list on its screen: ${f}`, async () => {
    const r = await run(["say", "and check the retry count too"], {}, f);
    expect(r.out).toBe("typed");
    expect(r.submitted).toEqual(["and check the retry count too"]);
  }, 30000);

test.concurrent("Try again with this very line still in its prompt: sent from there with Enter, once", async () => {
  const r = await run(["say", "the line from before"], { FAKE_DRAFT: "the line from before" }, "named");
  expect(r.out).toBe("typed");
  expect(r.submitted).toEqual(["the line from before"]);
}, 30000);

test.concurrent("other words in its prompt: refused, theirs left as they were", async () => {
  const r = await run(["say", "the line from before, changed"], { FAKE_DRAFT: "the line from before" }, "named");
  expect(r.out?.error).toMatch(/words typed in its prompt already/);
  expect(r.submitted).toEqual([]);
}, 30000);
