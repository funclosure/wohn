// A Pi relay's note left from before (FUN-278): a pid in it is stopped only if it's still the process the note names.
// One started after the note was written got the same number later (after a restart) and is left alone. Scratch room,
// and only processes this test starts.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";

const index = `${import.meta.dir}/../server/agents/pi/index.ts`;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** Pi's adapter looks at its relays once, in a scratch room with this note */
function look(note: object) {
  const home = mkdtempSync(`${tmpdir()}/wohn-pi-`);
  mkdirSync(`${home}/run/pi`, { recursive: true });
  writeFileSync(`${home}/run/pi/r1.json`, JSON.stringify(note));
  const p = Bun.spawnSync(["bun", "-e", `const { pi } = await import(${JSON.stringify(index)}); await pi.list(); process.exit(0);`],
    { env: { ...process.env, WOHN_HOME: home, PI_OFFLINE: "1" }, stdout: "pipe", stderr: "pipe" });
  return { err: p.stderr.toString(), noteGone: !existsSync(`${home}/run/pi/r1.json`) };
}
const none = 999_999;                                     // (no such process)

test("a pid that came back as another process (started after the note): left alone", async () => {
  const note = { v: 1, id: "r1", relay: 0, pi: none, cwd: "/tmp", started: Date.now() - 60_000 };
  await Bun.sleep(1100);
  const other = Bun.spawn(["sleep", "30"]);
  note.relay = other.pid;
  const r = look(note);
  expect(alive(other.pid)).toBe(true);
  expect(r.noteGone).toBe(true);                          // (the note of a relay that ended, cleared)
  expect(r.err).not.toMatch(/stopped it/);
  other.kill();
}, 20000);

test("the relay the note names, its Pi gone: stopped, and said", async () => {
  const relay = Bun.spawn(["sleep", "30"]);
  await Bun.sleep(1100);
  const r = look({ v: 1, id: "r1", relay: relay.pid, pi: none, cwd: "/tmp", started: Date.now() });
  await Bun.sleep(300);
  expect(alive(relay.pid)).toBe(false);
  expect(r.err).toMatch(/a relay without its Pi .*stopped it/);
  expect(r.noteGone).toBe(true);
}, 20000);

test("a note with no start time: nothing stopped", () => {
  const p = Bun.spawn(["sleep", "30"]);
  const r = look({ v: 1, id: "r1", relay: p.pid, pi: none, cwd: "/tmp" });
  expect(alive(p.pid)).toBe(true);
  expect(r.err).not.toMatch(/stopped/);
  p.kill();
}, 20000);
