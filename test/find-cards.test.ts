// ⌘K finds the board's tickets (FUN-295): by number, by id, by a few of their words; open ones before done ones.
import { expect, test } from "bun:test";
import { cardScore, findCards } from "../web/src/findcards.ts";
type Card = { id: string; title: string; status: string; url: string; at: number };

const card = (id: string, title: string, status = "Todo"): Card => ({ id, title, status, url: `https://example.com/${id}`, at: 0 });
const cards = [
  card("ABC-293", "Send works while videos are still going up", "Done"),
  card("ABC-29", "Notes keep their place on the desk"),
  card("ABC-12", "Press Send while a video is still going up", "In Progress"),
  card("ABC-301", "On a phone the window's name and close are there", "In Review"),
  card("#7", "A GitHub issue, by its number"),
];
const ids = (q: string) => findCards(cards, q).map((c) => c.id);

test("a number finds its ticket, written any of the usual ways", () => {
  expect(ids("293")[0]).toBe("ABC-293");
  expect(ids("ABC-293")[0]).toBe("ABC-293");
  expect(ids("abc-293")[0]).toBe("ABC-293");
  expect(ids("#293")[0]).toBe("ABC-293");
  expect(ids("7")).toEqual(["#7"]);
  expect(ids("#7")).toEqual(["#7"]);
  // (another prefix isn't it; one digit doesn't begin every number)
  expect(ids("XYZ-293")).toEqual([]);
  expect(ids("3")).toEqual([]);
});

test("the exact number comes before numbers it begins", () => {
  expect(ids("29")).toEqual(["ABC-29", "ABC-293"]);
});

test("words find it in its title, every word; not in its id", () => {
  expect(ids("videos up")).toEqual(["ABC-293"]);
  expect(ids("phone window")).toEqual(["ABC-301"]);
  expect(ids("abc")).toEqual([]);                          // (would be every ticket)
  expect(ids("x")).toEqual([]);                            // (one letter finds nothing)
  expect(ids("nothing like this")).toEqual([]);
});

test("a title begun with the words first, then open ones before done ones", () => {
  expect(ids("send")).toEqual(["ABC-293", "ABC-12"]);      // (ABC-293's title begins with it)
  expect(ids("still going")).toEqual(["ABC-12", "ABC-293"]);
  expect(cardScore(cards[0], "")).toBe(0);
});

test("at most a few", () => {
  const many = Array.from({ length: 20 }, (_, i) => card(`ABC-${i + 100}`, `Same words ${i}`));
  expect(findCards(many, "same words")).toHaveLength(6);
  expect(findCards(many, "same words")[0].id).toBe("ABC-119");   // (the newest first)
});
