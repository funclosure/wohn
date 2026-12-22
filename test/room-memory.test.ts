// The room's agent's memory/ is kept in the room's git, as its brief says (FUN-278): there at the start, a note written
// later committed after a moment's quiet, and `wohn undo` passes over it to the person's own last change. A note seen
// and not committed yet when undo runs goes in its own commit first, never inside the Undo. A scratch room; waits for
// what it checks rather than a fixed time, so a busy Mac doesn't fail it.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const home = `${import.meta.dir}/../server/home.ts`;
const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a]).stdout.toString().trim();

/** a scratch room with two notes and rules; `script` runs with h (server/home.ts), dir, write(file, text), until(f) */
function room(script: string) {
  const dir = mkdtempSync(`${tmpdir()}/wohn-mem-`);
  mkdirSync(`${dir}/memory`);
  writeFileSync(`${dir}/memory/MEMORY.md`, "- [A](a.md)\n");
  writeFileSync(`${dir}/memory/a.md`, "a note\n");
  writeFileSync(`${dir}/rules.md`, "# Rules\n");
  const p = Bun.spawnSync(["bun", "-e", `
    const h = await import(${JSON.stringify(home)});
    const { writeFileSync } = await import("node:fs");
    const dir = ${JSON.stringify(dir)}, write = (f, t) => writeFileSync(dir + "/" + f, t);
    const log = () => Bun.spawnSync(["git", "-C", dir, "log", "--format=%s"]).stdout.toString();
    const until = async (f) => { for (let i = 0; i < 300 && !f(log()); i++) await Bun.sleep(100); };
    await h.ensureHome(); h.watchHome(); await Bun.sleep(300);
    ${script}
    process.exit(0);`], { env: { ...process.env, WOHN_HOME: dir }, stdout: "pipe", stderr: "pipe" });
  return { dir, out: p.stdout.toString().trim().split("\n").pop()!, err: p.stderr.toString() };
}

test("memory/ is kept: at the start, a note written later, and undo passes over it", () => {
  const r = room(`
    write("rules.md", "# Rules\\nmine\\n"); await until((l) => l.includes("Rules edited"));
    write("memory/b.md", "another\\n"); await until((l) => /Memory: b (added|edited)/.test(l));
    console.log(JSON.stringify(await h.undo()));`);
  expect(git(r.dir, "ls-files", "memory").split("\n")).toEqual(["memory/MEMORY.md", "memory/a.md", "memory/b.md"]);
  expect(git(r.dir, "log", "--format=%s")).toMatch(/Memory: b (added|edited)/);
  expect(JSON.parse(r.out)).toEqual({ ok: true, undid: "Rules edited" });          // (not the note)
  expect(git(r.dir, "ls-files", "memory")).toContain("memory/b.md");
}, 60000);

test("undo straight after a note is written: the note in its own commit first, never inside the Undo", () => {
  const r = room(`
    write("rules.md", "# Rules\\nmine\\n"); await until((l) => l.includes("Rules edited"));
    write("memory/c.md", "just now\\n"); await Bun.sleep(150);             // (seen, its commit not yet made)
    console.log(JSON.stringify(await h.undo()));`);
  expect(JSON.parse(r.out)).toEqual({ ok: true, undid: "Rules edited" });
  const subjects = git(r.dir, "log", "--format=%s").split("\n");
  expect(subjects[0]).toBe("Undo: Rules edited");
  expect(subjects[1]).toMatch(/^Memory: c (added|edited)$/);
  expect(git(r.dir, "show", "--name-only", "--format=", "HEAD").split("\n")).toEqual(["rules.md"]);   // (the Undo: only what it takes back)
  expect(git(r.dir, "status", "--porcelain")).toBe("");
}, 60000);
