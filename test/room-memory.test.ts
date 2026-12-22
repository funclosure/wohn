// The room's agent's memory/ is kept in the room's git, as its brief says (FUN-278): there at the start, a note written
// later committed after a moment's quiet, and `wohn undo` passes over it to the person's own last change. A scratch room.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const home = `${import.meta.dir}/../server/home.ts`;
const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a]).stdout.toString().trim();

test("memory/ is kept: at the start, a note written later, and undo passes over it", () => {
  const dir = mkdtempSync(`${tmpdir()}/wohn-mem-`);
  mkdirSync(`${dir}/memory`);
  writeFileSync(`${dir}/memory/MEMORY.md`, "- [A](a.md)\n");
  writeFileSync(`${dir}/memory/a.md`, "a note\n");
  writeFileSync(`${dir}/rules.md`, "# Rules\n");
  const p = Bun.spawnSync(["bun", "-e", `
    const h = await import(${JSON.stringify(home)});
    const { writeFileSync } = await import("node:fs");
    await h.ensureHome(); h.watchHome();
    await Bun.sleep(300);
    writeFileSync(${JSON.stringify(dir)} + "/rules.md", "# Rules\\nmine\\n"); await Bun.sleep(2500);
    writeFileSync(${JSON.stringify(dir)} + "/memory/b.md", "another\\n"); await Bun.sleep(2500);
    console.log(JSON.stringify(await h.undo()));
    process.exit(0);`], { env: { ...process.env, WOHN_HOME: dir }, stdout: "pipe", stderr: "pipe" });
  const out = p.stdout.toString().trim().split("\n").pop()!;
  expect(git(dir, "ls-files", "memory").split("\n")).toEqual(["memory/MEMORY.md", "memory/a.md", "memory/b.md"]);
  expect(git(dir, "log", "--format=%s")).toMatch(/Memory: b added|Memory: b edited/);
  expect(JSON.parse(out)).toEqual({ ok: true, undid: "Rules edited" });          // (not the note)
  expect(git(dir, "ls-files", "memory")).toContain("memory/b.md");
}, 30000);
