// Speaking to the room (FUN-332, FUN-333, FUN-339): how a recording moves along (a hold, a keyboard's click, ×, the time limit), where heard
// words go among typed ones, the first part of a reply voice mode reads by itself, and the room's note on a spoken message.
import { test, expect } from "bun:test";
import { speakStep, insertWords, speakClock, pickAudioType, HOLD_MS, type Phase } from "../web/src/speech-model.ts";
import { firstPartEnd, FIRST_PART, SPOKEN_NOTE, unSpoken, LEAD_PART } from "../server/speakable.ts";

const run = (events: [string, number][]) => {
  let st: { phase: Phase; since: number } = { phase: "idle", since: 0 };
  const acts: string[] = [];
  for (const [e, t] of events) { const r = speakStep(st, e as never, t); st = r.state; if (r.act) acts.push(r.act); }
  return { phase: st.phase, acts };
};

test("held: it starts on the press and ends, to be heard, when let go", () => {
  expect(run([["press", 0], ["release", HOLD_MS + 500]])).toEqual({ phase: "hearing", acts: ["start", "stop"] });
  expect(run([["press", 0], ["release", 2000], ["heard", 3000]]).phase).toBe("idle");
});
test("a quick press was no hold: dropped, and it says so; a keyboard's click (no hold) starts it, the next ends it", () => {
  expect(run([["press", 0], ["release", 100]])).toEqual({ phase: "idle", acts: ["start", "discard"] });
  expect(speakStep({ phase: "holding", since: 0 }, "release", 100).short).toBe(true);
  expect(speakStep({ phase: "holding", since: 0 }, "release", HOLD_MS + 1).short).toBeUndefined();
  expect(run([["press", 0], ["release", 100], ["press", 4000], ["release", 6000]])).toEqual({ phase: "hearing", acts: ["start", "discard", "start", "stop"] });
  expect(run([["tap", 0], ["tap", 4000]])).toEqual({ phase: "hearing", acts: ["start", "stop"] });
});
test("× drops it, listening or while the words are on their way; the time limit ends it", () => {
  expect(run([["press", 0], ["cancel", 900]])).toEqual({ phase: "idle", acts: ["start", "discard"] });
  expect(run([["tap", 0], ["tap", 900], ["cancel", 1000]])).toEqual({ phase: "idle", acts: ["start", "stop", "discard"] });
  expect(run([["tap", 0], ["limit", 120_000]]).acts).toEqual(["start", "stop"]);
  expect(run([["cancel", 0]])).toEqual({ phase: "idle", acts: [] });
});
test("heard words go in at the caret: a space between English words, none in Chinese, none before a stop", () => {
  expect(insertWords("Fix the", 7, 7, "board please")).toEqual({ value: "Fix the board please", caret: 20 });
  expect(insertWords("Hello world", 5, 5, "there")).toEqual({ value: "Hello there world", caret: 11 });
  expect(insertWords("我想", 2, 2, "看看")).toEqual({ value: "我想看看", caret: 4 });
  expect(insertWords("Done", 4, 4, ".").value).toBe("Done.");
  expect(insertWords("", null, null, "  hi  ")).toEqual({ value: "hi", caret: 2 });
  expect(insertWords("a b c", 2, 3, "B").value).toBe("a B c");    // (what's selected is replaced)
});
test("the clock, and the recording a browser makes", () => {
  expect(speakClock(7400)).toBe("0:07");
  expect(speakClock(112_000)).toBe("1:52");
  expect(pickAudioType((t) => t === "audio/mp4")).toBe("audio/mp4");          // Safari
  expect(pickAudioType((t) => t.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
  expect(pickAudioType(() => false)).toBe("");
});
test("voice mode reads the first part: about 600 letters to a sentence end; a short reply whole", () => {
  const short = "The tests pass. Two blocks wait for you.";
  expect(firstPartEnd(short)).toBe(short.length);
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} says a little more.`).join(" ");
  const end = firstPartEnd(long);
  expect(end).toBeLessThanOrEqual(FIRST_PART);
  expect(end).toBeGreaterThan(FIRST_PART / 3);
  expect(long.slice(0, end).endsWith(".")).toBe(true);
  const zh = "測試都通過了。".repeat(120);
  expect(zh.slice(0, firstPartEnd(zh)).endsWith("。")).toBe(true);
  const run = "word ".repeat(400);                                              // (no sentence end: cut at a word)
  expect(run.slice(0, firstPartEnd(run)).endsWith("word")).toBe(true);
});
test("the room's note on a spoken message: it was spoken, the reply is read aloud, words can be misheard", () => {
  expect(SPOKEN_NOTE).toMatch(/said this aloud/);
  expect(SPOKEN_NOTE).toMatch(/read aloud/);
  expect(SPOKEN_NOTE).toMatch(/mishear/);
  expect(SPOKEN_NOTE).toMatch(/one short line first/);   // (read aloud at once: FUN-343)
  expect(SPOKEN_NOTE).toMatch(/one short command at most, or none/);   // (a message is saved once its commands are)
});
test("a message spoken before the note's words changed: still left out", () => {
  const old = "[Spoken in Wohn: the person said this aloud, and your reply will be read aloud to them. Start with a short, plain answer. Speech recognition can mishear words: check with them before doing anything hard to undo.]";
  const read = { items: [{ who: "you", text: `${old}\nIs it up?` } as { who: string; text: string; spoken?: boolean }], queue: [] };
  unSpoken(read);
  expect(read.items[0]).toEqual({ who: "you", text: "Is it up?", spoken: true });
});
test("a spoken turn's first line, read at once: its first sentence or two, about 200 letters", () => {
  const lead = "I'll look at the build log first. It's long, so this takes a minute. Then I'll check the room's own record of the last build, and the tests that ran with it, before saying anything.";
  const end = firstPartEnd(lead + " " + lead, LEAD_PART);
  expect(end).toBeLessThanOrEqual(LEAD_PART + 20);
  expect(lead.slice(0, end).trim()).toMatch(/[.]$/);
  expect(firstPartEnd("Yes, it's up.", LEAD_PART)).toBe("Yes, it's up.".length);
});
test("your spoken line in the chat: the room's note left out, the line marked spoken", () => {
  const read: { items: { who: string; text: string; spoken?: boolean }[]; queue: { text: string }[] } = { items: [{ who: "you", text: `${SPOKEN_NOTE}\nLook at the board` }, { who: "agent", text: "Done." }, { who: "you", text: "typed" }], queue: [{ text: `${SPOKEN_NOTE}\nand then` }] };
  unSpoken(read);
  expect(read.items[0]).toEqual({ who: "you", text: "Look at the board", spoken: true });
  expect(read.items[2]).toEqual({ who: "you", text: "typed" });
  expect(read.queue[0].text).toBe("and then");
});
