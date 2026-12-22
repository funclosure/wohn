// Long messages to Claude Code (FUN-278): nothing cut without a word. A line through the messaging socket goes whole,
// however long (the socket takes it in parts); text over the limit is refused, not cut; a typed message that couldn't be
// typed says so, and nothing is typed while a dialog is on its screen. Through a stand-in claude and a scratch socket.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { SAY_MAX_SENT } from "../web/src/say.ts";

const here = import.meta.dir, screens = `${here}/fixtures/claude/screens`;
function run(args: string[], env: Record<string, string>) {
  const p = Bun.spawnSync(["bun", `${here}/attach-run.ts`, ...args], { env: { ...process.env, WOHN_CLAUDE: `${here}/fake-claude.ts`, ...env }, stdout: "pipe", stderr: "pipe" });
  return JSON.parse(p.stdout.toString().trim().split("\n").pop() || "null");
}

test("through the messaging socket: a long line arrives whole", async () => {
  const dir = mkdtempSync(`${tmpdir()}/wohn-long-`), sock = `${dir}/s.sock`;
  mkdirSync(`${dir}/cc/sessions`, { recursive: true });
  writeFileSync(`${dir}/cc/sessions/4242.json`, JSON.stringify({ messagingSocketPath: sock }));
  const parts: Buffer[] = [];
  let closed!: () => void; const ended = new Promise<void>((r) => (closed = r));
  const srv = Bun.listen({ unix: sock, socket: { data(_s, b) { parts.push(Buffer.from(b)); }, close() { closed(); } } });
  const text = "é".repeat(9500) + "\n" + "end";      // (19 KB: more than the socket takes at once, 8 KB each way here)
  const p = Bun.spawn(["bun", `${here}/attach-run.ts`, "message", text], { env: { ...process.env, CLAUDE_CONFIG_DIR: `${dir}/cc`, FAKE_PID: "4242" }, stdout: "pipe" });
  const out = JSON.parse((await new Response(p.stdout).text()).trim().split("\n").pop()!);
  await Promise.race([ended, Bun.sleep(3000)]);
  srv.stop(true);
  const got = Buffer.concat(parts).toString();
  expect(out).toBe("message");
  expect(got.endsWith("\n")).toBe(true);
  expect(JSON.parse(got).message.content).toBe(text);
}, 20000);

test("too long: refused whole, never cut", () => {
  const r = run(["say", "y".repeat(SAY_MAX_SENT + 1)], { FAKE_SCREEN: `${screens}/none.txt` });
  expect(r.error).toMatch(/^Too long to send in one go/);
});

test("typed into a session with a dialog on its screen: nothing typed, and said so", () => {
  const dir = mkdtempSync(`${tmpdir()}/wohn-long-`), log = `${dir}/log`;
  const r = run(["say", "hello"], { FAKE_SCREEN: `${screens}/question.txt`, FAKE_LOG: log });
  expect(r.error).toMatch(/asking you something/);
  expect(existsSync(log) ? readFileSync(log, "utf8") : "").toBe("");
}, 20000);

test("typed in: reported only once it's typed", () => {
  const dir = mkdtempSync(`${tmpdir()}/wohn-long-`), log = `${dir}/log`;
  const r = run(["say", "hello"], { FAKE_SCREEN: `${screens}/none.txt`, FAKE_LOG: log });
  expect(r).toBe("typed");
  expect(readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).join("")).toBe("hello\r");
}, 20000);
