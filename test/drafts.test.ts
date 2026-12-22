// Drafts follow their session (FUN-278): what's written and not sent, with its pictures and videos, goes with the
// session to its new key (woken, another model, renamed), and comes back after a reload.
import { test, expect } from "bun:test";
import { Drafts } from "../web/src/ui/chat/drafts.ts";

test("a draft follows the session to its new key", () => {
  const d = new Drafts<string, string>();
  const a = d.take("claude:old");
  a.text = "half a thought"; a.pics.push("pic"); a.vids.push("vid");
  const b = d.take("claude:new", ["claude:old"]);                     // (woken: its old key in `was`)
  expect(b).toEqual({ text: "half a thought", pics: ["pic"], vids: ["vid"] });
  expect(d.take("claude:old")).toEqual({ text: "", pics: [], vids: [] }); // (moved, not copied)
});
test("its own draft wins; an empty one doesn't carry; another session's is never taken", () => {
  const d = new Drafts<string, string>();
  d.take("x:1").text = "old";
  d.take("x:2").text = "new";
  expect(d.take("x:2", ["x:1"]).text).toBe("new");
  d.take("y:1").text = "   ";
  expect(d.take("y:2", ["y:1"]).text).toBe("");
  d.take("z:1").text = "z's own";
  expect(d.take("w:1", []).text).toBe("");
  expect(d.take("z:1").text).toBe("z's own");
});
test("sent: empty again; any() says whether anything waits", () => {
  const d = new Drafts<string, string>();
  expect(d.any()).toBe(false);
  d.take("k").pics.push("p");
  expect(d.any()).toBe(true);
  d.clear("k");
  expect(d.any()).toBe(false);
});
test("kept across a reload", () => {
  const d = new Drafts<string, string>();
  d.take("a").text = "kept"; d.take("b").vids.push("going up");
  const kept = JSON.parse(JSON.stringify(d.out((x) => ({ text: x.text, pics: x.pics, vids: [] }))));
  const e = new Drafts<string, string>();
  e.in(kept);
  expect(e.take("a").text).toBe("kept");
  expect(e.take("b")).toEqual({ text: "", pics: [], vids: [] });
  e.in(null); e.in({ bad: { nope: 1 } as any });
  expect(e.take("bad").text).toBe("");
});
