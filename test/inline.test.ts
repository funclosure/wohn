// Pictures inline in the chat (FUN-256): which tool steps carry a picture, which paths a reply names, and that
// /api/picture?path= can only give the pictures a conversation showed.
import { describe, expect, test, beforeAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, unlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { imageOf, showsIn, type Said } from "../server/agents/claude/transcript.ts";
import { namedIn, withPictures, pictureAt, fullPath, cardsOf, keptOf } from "../server/inline.ts";
import { getWorld, shownById } from "../server/world.ts";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a0e2b0c40000000049454e44ae426082", "hex");
let dir = "", outside = "", agentTmp = "";
beforeAll(() => {
  // (the agent's temp folder, FUN-275, is this test's own: TMPDIR for the test; kept copies in a scratch folder, never
  // in a real room)
  const base = mkdtempSync(join(tmpdir(), "wohn-inline-base-"));
  outside = mkdtempSync(join(tmpdir(), "wohn-outside-"));
  agentTmp = join(base, "agent-tmp"); mkdirSync(agentTmp);
  process.env.WOHN_KEPT = join(base, "kept");
  process.env.TMPDIR = agentTmp;
  dir = mkdtempSync(join(base, "wohn-inline-"));
  mkdirSync(join(dir, "shots"));
  for (const f of ["shots/a.png", "b.jpg", "shots/notes.txt"]) writeFileSync(join(dir, f), f.endsWith(".txt") ? "text" : PNG);
  writeFileSync(join(outside, "secret.png"), PNG);
  writeFileSync(join(outside, "drawn.png"), PNG);
  symlinkSync(join(outside, "secret.png"), join(dir, "shots/link.png"));
  mkdirSync(join(agentTmp, "scratchpad"));
  for (const f of ["one.png", "two.png", "three.png"]) writeFileSync(join(agentTmp, "scratchpad", f), PNG);
});

describe("a tool step's picture", () => {
  test("Read, read, Write, View image name one; other tools and other files don't", () => {
    expect(imageOf("Read", { file_path: "/x/shot.png" })).toBe("/x/shot.png");
    expect(imageOf("read", { path: "shots/a.PNG" })).toBe("shots/a.PNG");
    expect(imageOf("Write", { file_path: "out.webp" })).toBe("out.webp");
    expect(imageOf("View image", { path: "/x/y.jpeg" })).toBe("/x/y.jpeg");
    expect(imageOf("Read", { file_path: "/x/notes.md" })).toBeUndefined();
    expect(imageOf("Bash", { command: "open shot.png" })).toBeUndefined();
    expect(imageOf("Edit", { file_path: "/x/shot.png" })).toBeUndefined();
  });
});

describe("pictures a reply names", () => {
  test("alone on a line, in backticks, as ![](…), in a list; not in running text or a web address", () => {
    const text = [
      "Here it is:",
      "/tmp/one.png",
      "- shots/two.jpg",
      "See `three.webp` and ![the board](~/four.gif).",
      "I also looked at five.png while I was at it.",
      "https://example.com/six.png",
      "`https://example.com/seven.png`",
    ].join("\n");
    expect(namedIn(text)).toEqual(["~/four.gif", "three.webp", "/tmp/one.png", "shots/two.jpg"]);
  });
  test("~ is the home folder; a relative path is from the session's folder", () => {
    expect(fullPath("shots/a.png", "/w")).toBe("/w/shots/a.png");
    expect(fullPath("/abs/x.png", "/w")).toBe("/abs/x.png");
    expect(fullPath("~/x.png", "/w").endsWith("/x.png")).toBe(true);
  });
});

describe("withPictures and the guarded route", () => {
  const read = (items: Said[]) => withPictures({ items }, { key: "claude:test", cwd: dir });
  test("a tool step's picture becomes a URL, and only then can it be fetched", () => {
    const p = join(dir, "b.jpg");
    expect(pictureAt(p)).toBeNull();                       // (not shown yet: not served)
    const r = read([{ who: "tool", text: "Read: b.jpg", file: "b.jpg" }]);
    expect(r.items[0].file).toBeUndefined();
    expect(r.items[0].pics).toEqual([`/api/picture?key=claude%3Atest&path=${encodeURIComponent(p)}`]);
    expect(pictureAt(p)).not.toBeNull();
  });
  test("a tool step's file that isn't there, or isn't a picture, shows nothing", () => {
    const r = read([{ who: "tool", text: "Read: gone.png", file: "gone.png" }, { who: "tool", text: "Read", file: "shots/notes.txt" }]);
    expect(r.items.every((i) => !i.pics)).toBe(true);
  });
  test("a reply's pictures: under the session's folder, yes; elsewhere, no", () => {
    const r = read([{ who: "agent", text: `Done:\n\nshots/a.png\n\nand \`${join(outside, "secret.png")}\`` }]);
    expect(r.items[0].pics).toEqual([`/api/picture?key=claude%3Atest&path=${encodeURIComponent(join(dir, "shots/a.png"))}`]);
    expect(pictureAt(join(outside, "secret.png"))).toBeNull();
  });
  test("FUN-275: the agent's temp folder, in the reply's order; a symlink out of the session's folder, no", () => {
    const sp = (f: string) => join(agentTmp, "scratchpad", f);
    const r = read([{ who: "agent", text: `Shots:\n- \`${sp("two.png")}\`\n- \`${sp("one.png")}\`\n- \`${sp("three.png")}\`\n\nshots/link.png` }]);
    expect(r.items[0].pics).toEqual(["two.png", "one.png", "three.png"].map((f) => `/api/picture?key=claude%3Atest&path=${encodeURIComponent(sp(f))}`));
    expect(pictureAt(join(dir, "shots/link.png"))).toBeNull();
  });
  test("FUN-275: a picture a tool step of the conversation wrote, anywhere", () => {
    const p = join(outside, "drawn.png");
    expect(read([{ who: "agent", text: `\`${p}\`` }]).items[0].pics).toBeUndefined();
    const r = read([{ who: "tool", text: "Write", file: p }, { who: "agent", text: `Here: \`${p}\`` }]);
    expect(r.items[1].pics).toEqual([`/api/picture?key=claude%3Atest&path=${encodeURIComponent(p)}`]);
  });
  test("FUN-275: kept, it still shows once its temp folder is cleaned; one never shown says it's gone", () => {
    const p = join(agentTmp, "scratchpad", "one.png");
    expect(existsSync(keptOf(p))).toBe(true);
    unlinkSync(p);
    expect(pictureAt(p)).not.toBeNull();                    // (served from its copy)
    const r = read([{ who: "agent", text: `\`${p}\` and \`${join(agentTmp, "never.png")}\`` }]);
    expect(r.items[0].pics).toEqual([`/api/picture?key=claude%3Atest&path=${encodeURIComponent(p)}`]);
    expect(r.items[0].gone).toEqual([join(agentTmp, "never.png")]);
  });
  test("any other path, a folder, or a text file can't be fetched", () => {
    expect(pictureAt(null)).toBeNull();
    expect(pictureAt(join(dir, "shots/notes.txt"))).toBeNull();
    expect(pictureAt("/etc/passwd")).toBeNull();
    expect(pictureAt(dir + "/shots/../shots/a.png")).toBeNull();   // (only the exact path it was shown at)
  });
});

// A slip as a card in the chat, where it was posted (FUN-260), from the room's log of slips (FUN-259).

describe("a wohn show step's cards", () => {
  test("which commands show, and how many times", () => {
    expect(showsIn({ command: "wohn show ~/a.mp4 'The video'" })).toBe(1);
    expect(showsIn({ command: "bin/wohn show a.png && /x/bin/wohn show b.png" })).toBe(2);
    expect(showsIn({ command: "wohn unshow --all" })).toBeUndefined();
    expect(showsIn({ command: "wohn shown" })).toBeUndefined();
    expect(showsIn({ cmd: "cd x; wohn show https://example.com" })).toBe(1);
    expect(showsIn("wohn show x.png")).toBe(1);
  });
  test("each step finds the slips it made: this session's, from just before it, in order", () => {
    const t0 = Date.parse("2026-12-17T10:00:00Z");
    const S = (id: string, at: number, by = "k1", file?: string) => ({ id, url: file ? `/api/shown/file/${id}/v.mp4` : "https://example.com", title: id, from: "s", at, by, ...(file ? { file } : {}) });
    getWorld().shownLog = [S("a", t0 + 900, "k1", "/x/v.mp4"), S("b", t0 + 1200), S("other", t0 + 1000, "k2"), S("c", t0 + 20_000), S("old", t0 - 60_000)];
    const at = (ms: number) => new Date(t0 + ms).toISOString();
    const used = new Set<string>();
    const first = cardsOf({ who: "tool", text: "Bash", at: at(0), shows: 2 }, "k1", used);
    expect(first.map((c) => c.id)).toEqual(["a", "b"]);
    expect(first[0].download).toBe("/api/shown/file/a/v.mp4?download");
    expect(first[1].download).toBeUndefined();
    expect(cardsOf({ who: "tool", text: "Bash", at: at(15_000), shows: 1 }, "k1", used).map((c) => c.id)).toEqual(["c"]);
    expect(cardsOf({ who: "tool", text: "Bash", at: at(15_000), shows: 1 }, "k3")).toEqual([]);
    expect(cardsOf({ who: "tool", text: "Bash", shows: 1 }, "k1")).toEqual([]);   // (no time: no guess)
  });
  test("a slip that went is still found by its id, from the log", () => {
    getWorld().shown = [];
    expect(shownById("a")?.file).toBe("/x/v.mp4");
    expect(shownById("nope")).toBeUndefined();
    expect(shownById(null)).toBeUndefined();
  });
});
