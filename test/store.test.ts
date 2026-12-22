// Nothing the person made is lost to a file that can't be read (FUN-278, server/store.ts): it's moved aside and told,
// the rest of the room goes on, and every write is whole. The room's own loading runs in a child process with a scratch
// WOHN_HOME (world.ts fixes its folder when it's imported), never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJson, writeSafe, onBadFile, type BadFile } from "../server/store.ts";

test("readJson: missing, good, and one that can't be read (moved aside, told)", () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-store-"));
  const told: BadFile[] = [];
  onBadFile((b) => told.push(b));
  expect(readJson(join(d, "none.json"))).toEqual({ ok: false, missing: true });
  writeFileSync(join(d, "good.json"), '{"a": 1}');
  expect(readJson(join(d, "good.json"))).toEqual({ ok: true, missing: false, value: { a: 1 } });
  for (const [f, text] of [["cut.json", '{"a": 1, "b": [1, 2'], ["list.json", "[1, 2]"]]) {
    writeFileSync(join(d, f), text);
    const r = readJson(join(d, f));
    expect(r.ok).toBe(false);
    expect(existsSync(join(d, f))).toBe(false);                               // (out of the way of any save)
    const kept = readdirSync(d).find((x) => x.startsWith(`${f}.bad-`))!;
    expect(readFileSync(join(d, kept), "utf8")).toBe(text);                    // (its words kept as they were)
  }
  expect(told.map((b) => b.file.split("/").pop())).toEqual(["cut.json", "list.json"]);
});

test("writeSafe: the whole file, no temp file left", () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-store-"));
  writeSafe(join(d, "x", "a.json"), "{}\n");
  writeSafe(join(d, "x", "a.json"), '{"b": 2}\n');
  expect(readFileSync(join(d, "x", "a.json"), "utf8")).toBe('{"b": 2}\n');
  expect(readdirSync(join(d, "x"))).toEqual(["a.json"]);
});

/** the room loaded and saved in a child process, in a scratch room folder */
function inRoom(home: string, code: string) {
  const r = Bun.spawnSync(["bun", "-e", `const w = await import(${JSON.stringify(join(import.meta.dir, "../server/world.ts"))});
    const ink = await import(${JSON.stringify(join(import.meta.dir, "../server/ink.ts"))});
    const told = []; (await import(${JSON.stringify(join(import.meta.dir, "../server/store.ts"))})).onBadFile((b) => told.push(b.file.split("/").pop()));
    ${code}`], { env: { ...process.env, WOHN_HOME: home }, stdout: "pipe", stderr: "pipe" });
  return { out: r.stdout.toString().trim(), err: r.stderr.toString() };
}

test("state.json can't be read: the room (room.json) is kept, and a save doesn't write over it", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-room-"));
  writeFileSync(join(home, "room.json"), JSON.stringify({ room: { motto: "Mine, by hand" }, main: { name: "Desk" } }));
  writeFileSync(join(home, "state.json"), '{"placed": {"a": ');
  const r = inRoom(home, `await w.loadWorld(); const x = w.getWorld(); x.placed["s"] = { x: 1, z: 2 }; await w.saveWorld();
    console.log(JSON.stringify({ motto: x.room.motto, name: x.main.name, told }));`);
  expect(JSON.parse(r.out)).toEqual({ motto: "Mine, by hand", name: "Desk", told: ["state.json"] });
  expect(JSON.parse(readFileSync(join(home, "room.json"), "utf8")).room.motto).toBe("Mine, by hand");
  expect(readdirSync(home).some((f) => f.startsWith("state.json.bad-"))).toBe(true);
});

test("room.json can't be read: what's placed (state.json) is kept; room.json is written anew, the bad one beside it", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-room-"));
  writeFileSync(join(home, "room.json"), "{ not json");
  writeFileSync(join(home, "state.json"), JSON.stringify({ placed: { "claude:x": { x: 3, z: 4 } } }));
  const r = inRoom(home, `await w.loadWorld(); await w.saveWorld(); console.log(JSON.stringify({ placed: w.getWorld().placed, told }));`);
  expect(JSON.parse(r.out)).toEqual({ placed: { "claude:x": { x: 3, z: 4 } }, told: ["room.json"] });
  expect(JSON.parse(readFileSync(join(home, "state.json"), "utf8")).placed["claude:x"]).toEqual({ x: 3, z: 4 });
  expect(readFileSync(join(home, readdirSync(home).find((f) => f.startsWith("room.json.bad-"))!), "utf8")).toBe("{ not json");
});

test("ink.json can't be read: moved aside before anything is drawn over it", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-room-"));
  writeFileSync(join(home, "room.json"), "{}"); writeFileSync(join(home, "state.json"), "{}");
  writeFileSync(join(home, "ink.json"), '{"version": 1, "marks": [');
  const r = inRoom(home, `await w.loadWorld(); await ink.loadInk(); console.log(JSON.stringify({ told }));`);
  expect(JSON.parse(r.out)).toEqual({ told: ["ink.json"] });
  expect(readFileSync(join(home, readdirSync(home).find((f) => f.startsWith("ink.json.bad-"))!), "utf8")).toBe('{"version": 1, "marks": [');
});
