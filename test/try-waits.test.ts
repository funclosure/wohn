// Try in the Playground doesn't hold up the room (FUN-308): its git runs awaited, not with spawnSync, so the room goes
// on answering while a copy is being made; it's given up after a time (WOHN_GIT_MS); and two presses of Try on the same
// thing share one copy and one answer. On a scratch server of its own, with a stand-in git that never finishes a
// clone; and the time limit with the real git, against a port that never answers. Never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "../server/playground.ts";

test("on a scratch server: the room answers while Try waits on git; two presses, one copy; given up after the limit", async () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-try-")), home = join(d, "room"), idx = join(d, "index"), bin = join(d, "bin"), log = join(d, "git.log");
  for (const x of [home, idx, bin, join(d, "home"), join(d, "cc"), join(d, "dist"), join(d, "tried")]) mkdirSync(x, { recursive: true });
  writeFileSync(join(d, "dist", "index.html"), "<!doctype html>");
  // (a git that notes what it's asked and never finishes a clone: a slow connection, as long as it likes)
  writeFileSync(join(bin, "git"), `#!/bin/sh\necho "$*" >> ${log}\n[ "$1" = clone ] && sleep 60\nexit 1\n`); chmodSync(join(bin, "git"), 0o755);
  writeFileSync(join(idx, "playground.json"), JSON.stringify({ entries: [{ id: "slow", name: "Slow", repo: "someone/slow", run: "./slow", needs: [] }] }));
  writeFileSync(join(home, "world.json"), JSON.stringify({ setup: { playground: idx } }));
  const port = 5300 + Math.floor(Math.random() * 600), at = (p: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${p}`, init);
  const proc = Bun.spawn([process.execPath, "run", join(import.meta.dir, "../server/main.ts")], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: join(d, "home"), WOHN_HOME: home, WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: join(d, "cc"),
      CODEX_HOME: join(d, "codex"), PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: "/usr/bin/false", WOHN_REX_BIN: "/usr/bin/false",
      WOHN_HERDR_BIN: "/usr/bin/false", WOHN_DIST: join(d, "dist"), WOHN_PORT: String(port), USER: "you", WOHN_GIT_MS: "3000" },
    stdout: "ignore", stderr: "ignore",
  });
  try {
    for (const t0 = Date.now(); Date.now() - t0 < 30_000 && !(await at("/api/room").then((r) => r.ok, () => false));) await Bun.sleep(300);
    const press = () => at("/api/playground/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "slow", dir: join(d, "tried") }) })
      .then(async (r) => ({ status: r.status, body: (await r.json()) as { error?: string } }));
    const t0 = Date.now(), first = press();
    await Bun.sleep(300);
    const second = press();                                        // (pressed again while the first is still copying)
    // meanwhile the room answers, each time at once
    let slowest = 0;
    for (let k = 0; k < 8; k++) {
      const t = Date.now();
      expect((await at("/api/room")).ok).toBe(true);
      slowest = Math.max(slowest, Date.now() - t);
      await Bun.sleep(250);
    }
    expect(slowest).toBeLessThan(1000);
    const [a, b] = await Promise.all([first, second]);
    expect(Date.now() - t0).toBeLessThan(10_000);                 // (given up after its 3 s, not the clone's 60)
    expect(a.status).toBe(504);
    expect(a.body.error).toContain("took longer than 3 s");
    expect(b).toEqual(a);                                          // (the one answer, for both)
    expect(readFileSync(log, "utf8").split("\n").filter((l) => l.startsWith("clone")).length).toBe(1);
  } finally { proc.kill(); await proc.exited; }
}, 60_000);

test("the real git, stopped at its time limit, takes its half-made copy away", async () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-git-")), dir = join(d, "copy");
  // (a port that takes the connection and never says a word)
  const quiet = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {}, open() {} } });
  try {
    const t0 = Date.now(), r = await git(["clone", "--depth", "1", `https://127.0.0.1:${quiet.port}/x.git`, dir], 1500);
    expect(Date.now() - t0).toBeLessThan(8000);
    expect(r.late).toBe(true);
    expect(r.code).not.toBe(0);
    expect(r.err).toContain("took longer than 2 s");
    await Bun.sleep(300);
    expect(existsSync(dir)).toBe(false);
  } finally { quiet.stop(true); }
}, 20_000);

test("on a scratch server, with the real git: Try copies a repo, and the next Try brings the copy up to date", async () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-try-")), home = join(d, "room"), idx = join(d, "index"), repo = join(d, "repo"), tried = join(d, "tried");
  for (const x of [home, idx, repo, tried, join(d, "home"), join(d, "cc"), join(d, "dist")]) mkdirSync(x, { recursive: true });
  writeFileSync(join(d, "dist", "index.html"), "<!doctype html>");
  const sh = (...a: string[]) => { const r = Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a]); if (r.exitCode) throw new Error(r.stderr.toString()); };
  sh("init", "-q"); writeFileSync(join(repo, "a.txt"), "one"); sh("add", "."); sh("commit", "-qm", "one");
  writeFileSync(join(idx, "playground.json"), JSON.stringify({ entries: [{ id: "toy", name: "Toy", repo, run: "./toy", needs: [] }] }));
  writeFileSync(join(home, "world.json"), JSON.stringify({ setup: { playground: idx } }));
  const port = 5300 + Math.floor(Math.random() * 600), at = (p: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${p}`, init);
  const proc = Bun.spawn([process.execPath, "run", join(import.meta.dir, "../server/main.ts")], {
    env: { ...process.env, HOME: join(d, "home"), WOHN_HOME: home, WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: join(d, "cc"), CODEX_HOME: join(d, "codex"),
      PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: "/usr/bin/false", WOHN_REX_BIN: "/usr/bin/false", WOHN_HERDR_BIN: "/usr/bin/false",
      WOHN_DIST: join(d, "dist"), WOHN_PORT: String(port), USER: "you" },
    stdout: "ignore", stderr: "ignore",
  });
  try {
    for (const t0 = Date.now(); Date.now() - t0 < 30_000 && !(await at("/api/room").then((r) => r.ok, () => false));) await Bun.sleep(300);
    const press = () => at("/api/playground/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "toy", dir: tried }) });
    await press();                                                 // (its session can't start here: there's no claude; the copy is made first)
    expect(readFileSync(join(tried, "toy", "a.txt"), "utf8")).toBe("one");
    writeFileSync(join(repo, "a.txt"), "two"); sh("commit", "-qam", "two");
    await press();
    expect(readFileSync(join(tried, "toy", "a.txt"), "utf8")).toBe("two");
  } finally { proc.kill(); await proc.exited; }
}, 60_000);
