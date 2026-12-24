// A session asleep in the tray only, woken under a new key, is still the same session (FUN-316: a session, opened from the
// tray, woke as b0ef428f while its window stayed on the old key, "(ended)"). Its new key says which it was (`was`), as
// one on the desk always did, so the window, the messages on their way and the drafts follow it. On a scratch server
// with a stand-in `claude` that lists the sessions, never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("woken from the tray or from the desk: the new key names the old one, and the old one is gone", async () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-wake-")), home = join(d, "room"), cc = join(d, "cc"), work = join(d, "work");
  for (const x of [home, cc, work, join(d, "home"), join(d, "dist")]) mkdirSync(x, { recursive: true });
  writeFileSync(join(d, "dist", "index.html"), "<!doctype html>");
  const now = Date.now(), H = 3600_000;
  const old = { tray: crypto.randomUUID(), desk: crypto.randomUUID() }, woke = { tray: crypto.randomUUID(), desk: crypto.randomUUID() };
  const ended = (name: string, key: string, id: string) => ({ sessionId: key, id, name, cwd: work, kind: "background", startedAt: now - 3 * H, state: "stopped" });
  const rows = (list: object[]) => writeFileSync(join(d, "rows.json"), JSON.stringify(list));
  rows([ended("notes-app", old.tray, "d97edec4"), ended("desk-one", old.desk, "a1b2c3d4")]);
  // (Claude Code retired both an hour ago: in its daemon.log)
  writeFileSync(join(cc, "daemon.log"), ["d97edec4", "a1b2c3d4"].map((id) => `[${new Date(now - H).toISOString()}] [bg] bg retire ${id}: idle-prompt, idle 61m\n`).join(""));
  writeFileSync(join(d, "claude"), `#!/bin/sh\n[ "$1" = agents ] && cat ${join(d, "rows.json")}\nexit 0\n`); chmodSync(join(d, "claude"), 0o755);
  writeFileSync(join(home, "state.json"), JSON.stringify({ placed: { [old.desk]: { x: 0.2, z: -0.6 } }, sleepFrom: now - 30 * 24 * H }));
  const port = 5300 + Math.floor(Math.random() * 600), at = (p: string) => fetch(`http://127.0.0.1:${port}${p}`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.json() as Promise<any>);
  // (each ask has its time: a busy Mac held one answer for good, and the test hung without saying why; until() asks again)
  const alive = Bun.spawn(["sleep", "120"]);                      // (the woken ones' process: something that's running)
  const proc = Bun.spawn([process.execPath, "run", join(import.meta.dir, "../server/main.ts")], {
    env: { ...process.env, HOME: join(d, "home"), WOHN_HOME: home, WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: cc, CODEX_HOME: join(d, "codex"),
      PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: join(d, "claude"), WOHN_REX_BIN: "/usr/bin/false", WOHN_HERDR_BIN: "/usr/bin/false",
      WOHN_DIST: join(d, "dist"), WOHN_PORT: String(port), USER: "you" },
    stdout: "ignore", stderr: "ignore",
  });
  const until = async (f: (room: any) => boolean) => {
    for (const t0 = Date.now(); Date.now() - t0 < 90_000;) {        // (room for a busy Mac: a load of 50 took it past 60 s)
      await Bun.sleep(400);
      const room = await at("/api/room").catch(() => null);
      if (room && f(room)) return room;
    }
    throw new Error("the room never got there");
  };
  try {
    // asleep: the one in the tray (not placed), and the one on the desk
    let room = await until((r) => r.sessions?.filter((s: any) => s.status === "asleep").length === 2);
    expect(room.sessions.find((s: any) => s.key === old.tray).name).toBe("notes-app");
    // woken: a new key each, running, in the same line (name and folder); the old ones still listed as ended
    const running = (name: string, key: string, id: string) => ({ sessionId: key, id, name, cwd: work, kind: "background", pid: alive.pid, status: "idle", startedAt: Date.now() });
    rows([ended("notes-app", old.tray, "d97edec4"), ended("desk-one", old.desk, "a1b2c3d4"), running("notes-app", woke.tray, "b0ef428f"), running("desk-one", woke.desk, "e5f6a7b8")]);
    room = await until((r) => [woke.tray, woke.desk].every((k) => r.sessions?.some((s: any) => s.key === k)));
    await Bun.sleep(1500);
    room = await until((r) => !!r.sessions);
    const byKey = (k: string) => room.sessions.find((s: any) => s.key === k);
    expect(byKey(woke.desk).was).toEqual([old.desk]);             // (on the desk: as it was)
    expect(byKey(woke.tray).was).toEqual([old.tray]);             // (in the tray only: FUN-316)
    expect(byKey(old.tray)).toBeUndefined();
    expect(byKey(old.desk)).toBeUndefined();
  } finally { proc.kill(); alive.kill(); await proc.exited; }
}, 180_000);
