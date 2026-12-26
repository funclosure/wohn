// The server isn't held up by what it asks of the Mac (FUN-369): ps, lsof and git awaited, one at a time, with a time
// limit, the last answer kept meanwhile; a transcript read from its end in pieces, never whole; a hold of over a second
// written to the log with what the server was doing; and a message that waits says so.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { output, parsePs, freshProcesses, processes } from "../server/procs.ts";
import { heldLine } from "../server/held.ts";
import { lastUsage } from "../server/agents/claude/statusline.ts";
import { sendingWords } from "../web/src/ui/chat/sending.ts";

test("ps's lines read: pid, parent, start (a day under 10 has two spaces), command", () => {
  const ps = parsePs("  412     1 Fri Dec  5 09:38:01 2026     pi --mode rpc\n 9001   412 Sat Dec 26 10:01:59 2026 /usr/bin/codex resume\nnot a line\n");
  expect(ps.map((p) => [p.pid, p.ppid, p.start, p.args])).toEqual([[412, 1, "Fri Dec 5 09:38:01 2026", "pi --mode rpc"], [9001, 412, "Sat Dec 26 10:01:59 2026", "/usr/bin/codex resume"]]);
  expect(ps[1].started).toBe(new Date("Sat Dec 26 10:01:59 2026").getTime());
});

test("a program is awaited with a time limit: one that hangs is ended, and the server goes on meanwhile", async () => {
  let ticks = 0;
  const t = setInterval(() => ticks++, 50);
  const t0 = performance.now();
  expect(await output(["sleep", "5"], 600)).toBeNull();
  clearInterval(t);
  expect(performance.now() - t0).toBeLessThan(2000);
  expect(ticks).toBeGreaterThanOrEqual(5);                 // (the thread was free while it waited)
  expect(await output(["sh", "-c", "echo hi; exit 1"], 2000)).toBeNull();
  expect(await output(["sh", "-c", "echo hi; exit 1"], 2000, true)).toBe("hi\n");
});

test("every process: one ask at a time, and the list kept is given at once", async () => {
  const a = freshProcesses(), b = freshProcesses();
  expect(a).toBe(b);
  const list = (await a)!;
  expect(list.some((p) => p.pid === process.pid)).toBe(true);
  const t0 = performance.now(), kept = processes();
  expect(performance.now() - t0).toBeLessThan(5);
  expect(kept).toBe(list);
});

test("a list that couldn't be asked is told apart from nothing running: the processes and their starts", async () => {
  // (a stand-in ps that fails, as one that takes over its time limit on a very busy Mac does)
  const dir = mkdtempSync(join(tmpdir(), "wohn-ps-")), f = join(dir, "ask.ts");
  writeFileSync(join(dir, "ps"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  writeFileSync(f, `import { freshProcesses, startOf, processes } from ${JSON.stringify(join(import.meta.dir, "../server/procs.ts"))};
console.log(JSON.stringify({ list: await freshProcesses(), start: await startOf(process.pid), kept: processes() }));`);
  const p = Bun.spawn(["bun", f], { stdout: "pipe", stderr: "ignore", env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
  const said = JSON.parse(await new Response(p.stdout).text());
  expect(said).toEqual({ list: null, start: null, kept: [] });
});

test("a hold is written with what the server was doing", () => {
  expect(heldLine(6500, [{ what: "poll: Pi's sessions", at: 0 }, { what: "GET /api/room", at: 1 }], null)).toBe("wohn: the server was held up for 6.5 s, while: poll: Pi's sessions, GET /api/room");
  expect(heldLine(1200, [], { what: "status line: wohn", at: 0 })).toBe("wohn: the server was held up for 1.2 s, while: status line: wohn");
});

test("a real hold of the thread is caught and named", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wohn-held-")), f = join(dir, "hold.ts");
  writeFileSync(f, `import { mark } from ${JSON.stringify(join(import.meta.dir, "../server/held.ts"))};
setTimeout(() => { mark("something slow"); const t = performance.now(); while (performance.now() - t < 1600); setTimeout(() => process.exit(0), 400); }, 300);`);
  const p = Bun.spawn(["bun", f], { stderr: "pipe", stdout: "ignore" });
  const err = await new Response(p.stderr).text();
  await p.exited;
  expect(err).toMatch(/the server was held up for 1\.\d s, while: something slow/);
});

test("a transcript's model and use, found from its end in pieces: one with the reply far back, and one not there", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wohn-tail-")), f = join(dir, "t.jsonl");
  writeFileSync(f, JSON.stringify({ type: "assistant", message: { model: "claude-opus-5-5", usage: { input_tokens: 10, cache_read_input_tokens: 90000, cache_creation_input_tokens: 5 } } }) + "\n");
  // (5 MB of other lines after it: more than the first look's tail, and more than a piece)
  const filler = JSON.stringify({ type: "user", message: { content: "x".repeat(1000) } }) + "\n";
  appendFileSync(f, filler.repeat(5000));
  expect(await lastUsage(f)).toEqual({ model: "claude-opus-5-5", used: 90015 });
  expect(await lastUsage(join(dir, "gone.jsonl"))).toBeNull();
});

test("a message that waits says so: slow to go, or gone and not yet taken", () => {
  expect(sendingWords("sending", 1000, 0)).toBe("Sending…");
  expect(sendingWords("sending", 7400, 0)).toBe("Sending… 7 s: the room is slow to answer");
  expect(sendingWords("sent", 15_000, 0, 10_000)).toBe("Sent");
  expect(sendingWords("sent", 31_000, 0, 10_000)).toBe("Sent · not in its conversation yet");
});
