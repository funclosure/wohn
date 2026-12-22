// The Playground (FUN-262): an index read from a folder, its entries cleaned, each one's needs checked on this machine
// (never installed), and where each one goes once it's tried.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { refreshPlayground, playgroundNow, gameDir } from "../server/playground.ts";

test("an index from a folder: cleaned, needs checked, paths under the folder for things tried", async () => {
  const src = mkdtempSync(join(tmpdir(), "wohn-pg-index-")), base = mkdtempSync(join(tmpdir(), "wohn-pg-tried-"));
  // (the tools on this "Mac", FUN-277: a node 22.1 and a tmux 1.5 that only print their versions; nothing else on PATH)
  const bin = mkdtempSync(join(tmpdir(), "wohn-pg-bin-")), mark = join(src, "ran");
  for (const [t, v] of [["node", "v22.1.0"], ["tmux", "tmux 1.5"]]) { writeFileSync(join(bin, t), `#!/bin/sh\necho ${v}\n`); chmodSync(join(bin, t), 0o755); }
  const path = process.env.PATH; process.env.PATH = bin;
  writeFileSync(join(src, "playground.json"), JSON.stringify({ entries: [
    { id: "toy", name: "A toy", about: "plays", repo: "someone/toy", kind: "terminal", run: "./toy",
      needs: [{ what: "tmux 1.2+", tool: "tmux", min: "1.2" }, { what: "bare major", check: ["node", "--anything", "is", "ignored"], min: "22" },
        // (a command the index supplies is never run: only the tool it names, checked Wohn's way, or "not checked")
        { what: "something Wohn doesn't know", check: ["/bin/sh", "-c", `touch ${mark}`] }] },
    { id: "page", name: "A page", about: "", repo: "/somewhere/page", folder: "app/", kind: "web", run: "npm start", url: "http://localhost:8137",
      needs: [{ what: "a tool that isn't here", tool: "go", how: "get it" }, { what: "optional one", tool: "rustc", optional: true }] },
    { id: "Bad ID", repo: "x/y", run: "a" },                       // (not an id)
    { id: "no-repo", run: "a" },                                   // (no repo)
    { id: "escapes", repo: "x/y", folder: "../up", run: "a" },     // (out of its own folder)
  ] }));
  await refreshPlayground(src, base, () => {});
  process.env.PATH = path;
  const p = playgroundNow();
  expect(await Bun.file(mark).exists()).toBe(false);
  expect(p.source).toBe(src);
  expect(p.entries.map((e) => e.id)).toEqual(["toy", "page"]);
  const [toy, page] = p.entries;
  expect(toy.ready).toBe(true);
  expect(toy.needs.map((n) => n.ok)).toEqual([true, true, null]);
  expect(toy.needs[0].found).toBe("1.5");
  expect(toy.path).toBe(gameDir(base, "toy"));
  expect(page.ready).toBe(false);                                 // (a need missing; the optional one doesn't count)
  expect(page.needs.map((n) => n.ok)).toEqual([false, false]);
  expect(page.path).toBe(join(base, "page", "app"));
  expect(page.url).toBe("http://localhost:8137");
});

test("none: no Playground", async () => {
  await refreshPlayground("none", null, () => {});
  expect(playgroundNow().source).toBeNull();
  expect(playgroundNow().entries).toEqual([]);
});
