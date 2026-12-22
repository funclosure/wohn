// A new session arrives at the tray's edge and waits for the person to put it on the desk (FUN-279). What the room keeps
// of it, in a scratch room folder: the room's own loading runs in a child process (world.ts fixes its folder when it's
// imported), never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanSetup } from "../web/src/setup.ts";

function inRoom(home: string, code: string) {
  const r = Bun.spawnSync(["bun", "-e", `const w = await import(${JSON.stringify(join(import.meta.dir, "../server/world.ts"))});
    await w.loadWorld(); const x = w.getWorld();
    ${code}`], { env: { ...process.env, WOHN_HOME: home }, stdout: "pipe", stderr: "pipe" });
  if (r.exitCode) throw new Error(r.stderr.toString());
  return r.stdout.toString().trim();
}
const stateOf = (home: string) => JSON.parse(readFileSync(join(home, "state.json"), "utf8"));

test("it arrives, keeps the time it came and an agent's spot, and goes once it's placed or left in the tray", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-arrive-"));
  inRoom(home, `await w.arrive("a"); const at = x.arrivals.a.at;
    await w.arrive("a", { x: 0.1, z: -0.6 }); await w.arrive("a");          // (an agent's spot, then the room's own again)
    if (x.arrivals.a.at !== at) throw new Error("the time it came moved");
    await w.arrive("b"); await w.arrive("c");`);
  let st = stateOf(home);
  expect(Object.keys(st.arrivals).sort()).toEqual(["a", "b", "c"]);
  expect(st.arrivals.a.suggest).toEqual({ x: 0.1, z: -0.6 });             // (kept until it's placed)
  inRoom(home, `await w.place("a", { x: 0.2, z: -0.5 }); await w.place("b", null);`);
  st = stateOf(home);
  expect(st.placed.a).toEqual({ x: 0.2, z: -0.5 });
  expect(st.placed.b).toBeUndefined();                                    // (left in the tray: not on the desk, not new)
  expect(Object.keys(st.arrivals)).toEqual(["c"]);
  inRoom(home, `await w.place("c", null);`);
  expect(stateOf(home).arrivals).toBeUndefined();                         // (no arrivals, no key)
});

test("one already on the desk never arrives again", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-arrive-"));
  inRoom(home, `await w.place("a", { x: 0, z: -0.6 }); await w.arrive("a", { x: 0.3, z: -0.7 });`);
  const st = stateOf(home);
  expect(st.placed.a).toEqual({ x: 0, z: -0.6 });
  expect(st.arrivals).toBeUndefined();
});

test("read back: a spot off the desk is brought onto it; one placed, or without a time, is dropped", () => {
  const home = mkdtempSync(join(tmpdir(), "wohn-arrive-"));
  writeFileSync(join(home, "state.json"), JSON.stringify({
    placed: { p: { x: 0, z: -0.5 } },
    arrivals: { a: { at: 5, suggest: { x: 3, z: 1 } }, p: { at: 6 }, n: { suggest: { x: 0, z: -0.5 } }, z: "no" },
  }));
  const out = JSON.parse(inRoom(home, `console.log(JSON.stringify(x.arrivals));`));
  expect(out).toEqual({ a: { at: 5, suggest: { x: 0.78, z: -0.2 } } });
});

test("wohn setup arrivals: ask by default, auto kept", () => {
  expect(cleanSetup(null).arrivals).toBeUndefined();
  expect(cleanSetup({ arrivals: "auto" }).arrivals).toBe("auto");
  expect(cleanSetup({ arrivals: "ask" }).arrivals).toBeUndefined();
  expect(cleanSetup({ arrivals: "yes" }).arrivals).toBeUndefined();
});
