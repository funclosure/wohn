// FUN-370: the message box goes up over the keyboard even when iOS's resize comes late or not at all. The sizes are
// the ones a simulated iPhone 17 gave, in Safari (714 tall, 384 with the keyboard) and as a Home Screen app (812, 478).
import { test, expect } from "bun:test";
import { keyboardFit } from "../web/src/ui/keyboard-fit.ts";

test("the page made as short for a moment as the keyboard opens is not a turn: the keyboard is up", () => {
  const k = keyboardFit();
  expect(k.step({ width: 402, height: 714, vvHeight: 714, vvTop: 0 }).up).toBe(false);
  // (as Safari gave it: the page 384 tall on a phone 402 wide, then 714 again)
  expect(k.step({ width: 402, height: 384, vvHeight: 384, vvTop: 330 }).up).toBe(true);
  expect(k.step({ width: 402, height: 714, vvHeight: 384, vvTop: 0 })).toEqual({ h: 384, top: 0, kb: 330, up: true });
  // (a real turn: wider, then the keyboard down)
  expect(k.step({ width: 874, height: 402, vvHeight: 402, vvTop: 0 }).up).toBe(false);
});

// ---------- keyboard.ts in a stand-in window: the screen's sizes change, and its events can be held back ----------
type L = (e?: any) => void;
function standIn() {
  const on = (m: Map<string, L[]>) => (t: string, f: L) => { m.set(t, [...(m.get(t) ?? []), f]); };
  const fire = (m: Map<string, L[]>, t: string) => { for (const f of m.get(t) ?? []) f({ type: t }); };
  const win = new Map<string, L[]>(), doc = new Map<string, L[]>(), vvL = new Map<string, L[]>();
  const props: Record<string, string> = {}, classes = new Set<string>();
  const vv = { height: 812, offsetTop: 0, addEventListener: on(vvL) };
  const g = globalThis as any;
  const box = { tagName: "TEXTAREA", isContentEditable: false };
  const s = { innerWidth: 402, innerHeight: 812, active: null as any, visible: "visible" };
  g.window = { visualViewport: vv };
  Object.defineProperty(g, "innerWidth", { get: () => s.innerWidth, configurable: true });
  Object.defineProperty(g, "innerHeight", { get: () => s.innerHeight, configurable: true });
  g.scrollY = 0; g.scrollTo = () => {};
  g.addEventListener = on(win);
  g.document = {
    documentElement: { style: { setProperty: (n: string, v: string) => { props[n] = v; } }, classList: { contains: (c: string) => classes.has(c), toggle: (c: string, b: boolean) => { if (b) classes.add(c); else classes.delete(c); } } },
    get activeElement() { return s.active; }, get visibilityState() { return s.visible; }, addEventListener: on(doc),
  };
  return {
    props, classes, vv, s, box,
    focus() { s.active = box; fire(win, "focusin"); },
    hide() { s.visible = "hidden"; fire(doc, "visibilitychange"); },
    show() { s.visible = "visible"; fire(doc, "visibilitychange"); },
    resized() { fire(vvL, "resize"); },
  };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("the keyboard up with its resize held back: the box still goes up over it, while typing and back from the Home Screen", async () => {
  const w = standIn();
  await import(`../web/src/ui/keyboard.ts?${Date.now()}`);
  expect(w.props["--vv-h"]).toBe("812px");
  // (tapped: the keyboard comes up 140 ms later, and its resize never comes)
  w.focus();
  await wait(140);
  w.vv.height = 478;
  await wait(450);
  expect(w.props["--vv-h"]).toBe("478px");
  expect(w.classes.has("keyboard")).toBe(true);
  // (to the Home Screen and back, the caret still in the box: back at the front the screen is whole for a moment, and
  // said so; the keyboard then comes back up, and that resize is held back, as the simulated iPhone showed)
  w.hide(); w.vv.height = 812;
  await wait(300);
  w.show(); w.resized();
  await wait(100);
  expect(w.props["--vv-h"]).toBe("812px");
  w.vv.height = 478;
  await wait(450);
  expect(w.props["--vv-h"]).toBe("478px");
  // (while it's up, nothing is written again: a property set only when it changed)
  let writes = 0;
  const was = (globalThis as any).document.documentElement.style.setProperty;
  (globalThis as any).document.documentElement.style.setProperty = (n: string, v: string) => { writes++; was(n, v); };
  await wait(700);
  expect(writes).toBe(0);
  // (the caret out of the box and the keyboard down: it stops looking a while after)
  w.s.active = null; w.vv.height = 812;
  await wait(2200);
  expect(w.props["--vv-h"]).toBe("812px");
  expect(w.classes.has("keyboard")).toBe(false);
});
