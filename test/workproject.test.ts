// A session's project from its work (FUN-274): the rule (server/workproject.ts) on made-up paths. Projects here are
// folders under /w; the home folder is in none.
import { test, expect } from "bun:test";
import { homedir } from "node:os";
import { guessFrom, toolPaths, cdOf, fullPath } from "../server/workproject.ts";

const H = homedir();
const of = (p: string) => /^\/w\/([^/]+)/.exec(p)?.[1] ? `/w/${/^\/w\/([^/]+)/.exec(p)![1]}` : null;
const many = (p: string, n: number) => Array.from({ length: n }, () => p);

test("started at home, working in one project: that project (home's entries don't count against it)", () => {
  expect(guessFrom([...many(H, 272), ...many("/w/alpha-app", 45)], of)).toBe("/w/alpha-app");
});
test("one look into another repository doesn't change it", () => {
  const paths = [...many("/w/alpha-app", 30), "/w/beta-site/README.md", "/w/beta-site", ...many("/w/alpha-app/src/x.ts", 5)];
  expect(guessFrom(paths, of)).toBe("/w/alpha-app");
});
test("an even split, or too little to go on: none", () => {
  // (back and forth between two, all along: neither leads)
  expect(guessFrom(Array.from({ length: 40 }, (_, i) => (i % 2 ? "/w/alpha-app" : "/w/beta-site")), of)).toBeNull();
  // (ten in one, then ten in the other: the later one, since recent work counts most)
  expect(guessFrom([...many("/w/alpha-app", 10), ...many("/w/beta-site", 10)], of)).toBe("/w/beta-site");
  expect(guessFrom([...many(H, 50), ...many("/w/alpha-app", 3)], of)).toBeNull();
  expect(guessFrom(many(H, 80), of)).toBeNull();
});
test("recent work counts most: moved to another project, it follows; the one shown holds while it keeps a fair share", () => {
  const moved = [...many("/w/beta-site", 40), ...many("/w/alpha-app", 120)];
  expect(guessFrom(moved, of)).toBe("/w/alpha-app");
  expect(guessFrom(moved, of, "/w/beta-site")).toBe("/w/alpha-app");          // (beta's share is under a third now)
  const close = [...many("/w/beta-site", 60), ...many("/w/alpha-app", 60)];
  expect(guessFrom(close, of, "/w/beta-site")).toBe("/w/beta-site");          // (steady: beta still has a fair share)
});
test("the paths a tool call names, and where a command goes", () => {
  expect(toolPaths({ file_path: "src/a.ts" }, "/w/alpha-app")).toEqual(["/w/alpha-app/src/a.ts"]);
  expect(toolPaths({ command: "cd ~/w2 && ls" }, "/x")).toEqual([`${H}/w2`]);
  expect(cdOf("git status; cd '/w/beta-site' && make", "/x")).toBe("/w/beta-site");
  expect(cdOf("echo cd nowhere", "/x")).toBeNull();
  expect(fullPath("https://example.com/a", "/x")).toBeNull();
});
