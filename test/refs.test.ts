import { test, expect } from "bun:test";
import { findRefs, withRefs, REFS_HEAD, type Referable } from "../server/refs.ts";

const all: Referable[] = [
  { kind: "topic", id: "social-media-post", names: ["Social media post", "social-media-post"], line: "topic social-media-post" },
  { kind: "topic", id: "social", names: ["Social", "social"], line: "topic social" },
  { kind: "session", id: "k1", names: ["yun"], line: 'session "yun"' },
  { kind: "session", id: "k2", names: ["Story/full visualization redesign"], line: 'session "Story/full visualization redesign"' },
  { kind: "session", id: "k3", names: ["Wohn", "wohn-main"], line: 'session "Wohn"' },
];
const toks = (t: string) => findRefs(t, all).map((r) => `${r.token}=${r.to.id}`);

test("the longest known name after # or @, with the words after it left alone", () => {
  expect(toks("look at #Social media post with @yun today")).toEqual(["#Social media post=social-media-post", "@yun=k1"]);
  expect(toks("#social is a shorter one")).toEqual(["#social=social"]);
  expect(toks("ask @Story/full visualization redesign about it")).toEqual(["@Story/full visualization redesign=k2"]);
  expect(toks("(@wohn-main) and @Wohn, once each")).toEqual(["@wohn-main=k3"]);
});
test("a # or @ that names nothing, or sits inside a word, stays text", () => {
  expect(toks("mail a@yun.example.com, issue #1, @yunx, @nobody")).toEqual([]);
  expect(toks("@yun's take")).toEqual(["@yun=k1"]);
});
test("the block goes after the words, a line each", () => {
  expect(withRefs("hi", all)).toBe("hi");
  expect(withRefs("see #social-media-post and @yun  ", all)).toBe(`see #social-media-post and @yun\n\n${REFS_HEAD}\n#social-media-post · topic social-media-post\n@yun · session "yun"`);
});
