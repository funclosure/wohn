// Where the board's cards are from (FUN-294): the name and address come with the cards, made safe; GitHub and Linear
// boards get theirs from what's known; with no address, no button.
import { expect, test } from "bun:test";
import { cleanFrom, boardFrom, cleanSetup, KEYS_DEFAULT } from "../web/src/setup.ts";

test("a posted name and address: only http and https", () => {
  expect(cleanFrom({ name: "Tickets", url: "https://example.com/board/" })).toEqual({ name: "Tickets", url: "https://example.com/board/" });
  expect(cleanFrom({ name: "Local", url: "http://127.0.0.1:4100" })).toEqual({ name: "Local", url: "http://127.0.0.1:4100/" });
  for (const url of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,x", "ftp://example.com", "not a url", 42])
    expect(cleanFrom({ name: "Tickets", url })).toEqual({ name: "Tickets" });
  expect(cleanFrom({ url: "https://example.com" })).toBeUndefined();
  expect(cleanFrom({ name: "   " })).toBeUndefined();
  expect(cleanFrom(null)).toBeUndefined();
  expect(cleanFrom({ name: "x".repeat(80) })!.name.length).toBe(40);
});

test("the board's source: posted, GitHub, Linear, a file, nothing known", () => {
  const posted = cleanSetup({});
  expect(boardFrom(posted, { from: { name: "Tickets", url: "https://example.com/" }, cards: [] })).toEqual({ name: "Tickets", url: "https://example.com/" });
  expect(boardFrom(posted, { from: { name: "Tickets", url: "javascript:x" }, cards: [] })).toEqual({ name: "Tickets" });
  expect(boardFrom(cleanSetup({ board: { source: "github", repo: "someone/thing" } }), { cards: [] })).toEqual({ name: "GitHub", url: "https://github.com/someone/thing/issues" });
  expect(boardFrom(posted, { cards: [{ url: "https://github.com/someone/thing/issues/4" }] })).toEqual({ name: "GitHub", url: "https://github.com/someone/thing/issues" });
  expect(boardFrom(posted, { cards: [{ url: "https://linear.app/team-x/issue/ABC-1/a-title" }] })).toEqual({ name: "Linear", url: "https://linear.app/team-x" });
  expect(boardFrom(cleanSetup({ board: { source: "linear", project: "P" } }), { cards: [] })).toEqual({ name: "Linear" });
  expect(boardFrom(cleanSetup({ board: { source: "file", file: "board.md" } }), null)).toEqual({ name: "board.md", file: true });
  expect(boardFrom(posted, { cards: [{ url: "" }] })).toEqual({ name: "the main session" });
});

test("T is the board's key, and can be made another letter", () => {
  expect(KEYS_DEFAULT.board).toBe("t");
  expect(new Set(Object.values(KEYS_DEFAULT)).size).toBe(Object.values(KEYS_DEFAULT).length);
  expect(cleanSetup({ keys: { board: "k" } }).keys.board).toBe("k");
});
