// The room's own word to a session (FUN-213, FUN-258): "[Room] …" is from the room, not the person, for every agent;
// its first-start note isn't shown at all.
import { describe, expect, test } from "bun:test";
import { roomWord } from "../server/agents/claude/transcript.ts";
import { FIRST_WORDS } from "../server/mainSession.ts";

describe("the room's word", () => {
  test("the first-start note isn't shown", () => {
    expect(roomWord(FIRST_WORDS, "2026-12-17T10:00:00Z")).toEqual([]);
  });
  test("another room note shows as from the room", () => {
    expect(roomWord("[Room] The test loop stopped: done.", "2026-12-17T10:00:00Z"))
      .toEqual([{ who: "peer", from: "The room", at: "2026-12-17T10:00:00Z", text: "The test loop stopped: done." }]);
    expect(roomWord("[Wohn] an old one")?.[0].from).toBe("The room");
  });
  test("what the person wrote isn't the room's", () => {
    expect(roomWord("Hi! [Room] is a word I like")).toBeNull();
    expect(roomWord("Room service")).toBeNull();
  });
});
