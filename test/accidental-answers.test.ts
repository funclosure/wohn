// No accidental answers (FUN-278): a slip's digits count only while it's seen with nothing over it (the whiteboard,
// snap, zen), and a question asked in place is answered Yes only by Yes itself. The page's checks, on a stand-in page.
import { test, expect } from "bun:test";
import { slipOnTop, meaning } from "../web/src/ui/meant.ts";

/** a stand-in element: where it is, whether it's hidden, and what's inside it */
const node = (rect: Record<string, number>, inside: object[] = [], hidden = false): any => {
  const n: any = { hidden, isConnected: true, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, ...rect }) };
  n.contains = (x: object) => x === n || inside.includes(x);
  return n;
};
const page = (top: object | null) => { (globalThis as any).innerWidth = 1200; (globalThis as any).innerHeight = 800; (globalThis as any).document = { elementFromPoint: () => top }; };

test("a slip's digits: only while it's seen and nothing is over it", () => {
  const choice = {};
  const panel = node({ left: 900, top: 500, width: 280, height: 200, right: 1180, bottom: 700 }, [choice]);
  page(choice); expect(slipOnTop(panel)).toBe(true);                       // (its own choice is what's there)
  page({}); expect(slipOnTop(panel)).toBe(false);                          // (the whiteboard, snap or zen over it)
  page(null); expect(slipOnTop(panel)).toBe(false);
  page(choice); expect(slipOnTop(node({ left: 900, top: 500, width: 280, height: 200, right: 1180, bottom: 700 }, [choice], true))).toBe(false);   // (hidden)
  expect(slipOnTop(node({ left: 0, top: 0, width: 0, height: 0 }, [choice]))).toBe(false);                     // (not drawn)
  expect(slipOnTop(node({ left: 900, top: 900, width: 280, height: 200, right: 1180, bottom: 1100 }, [choice]))).toBe(false);   // (off the screen)
});

test("asked in place: only Yes is yes", () => {
  expect(meaning({ tap: "yes" })).toBe("yes");
  expect(meaning({ tap: "no" })).toBe("no");
  expect(meaning({ tap: "words" })).toBeNull();                            // (the question's words: nothing)
  expect(meaning({ tap: "box" })).toBeNull();
  expect(meaning({ key: "Enter", focus: "yes" })).toBe("yes");             // (Yes has the focus when it's asked)
  expect(meaning({ key: "Enter", focus: "no" })).toBe("no");               // (Enter on Cancel cancels)
  expect(meaning({ key: "Enter", focus: "other" })).toBe("no");
  expect(meaning({ key: " ", focus: "no" })).toBe("no");
  expect(meaning({ key: " ", focus: "yes" })).toBe("yes");
  expect(meaning({ key: "Escape", focus: "yes" })).toBe("no");
  expect(meaning({ key: "1", focus: "yes" })).toBeNull();
});
