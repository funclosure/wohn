// Your mechanical keyboard, where the laptop was (FUN-151; the person, 12-13, in the room: "instead of having this laptop on
// the desk, can we have the keyboard that I mentioned"). A 60% board: a walnut case, cream caps, an amber Enter. When
// you type anywhere in Wohn (your tag, the long card, the chat, its terminal) the key you pressed goes down and comes up
// as you let go, and your felt hand on that side reaches for it (me.ts): it follows what you type, not a loop.
//
// It sits in your own frame (me.ts adds it): +z away from you, +x to your left (the figure faces +z, turned to the desk).
import * as THREE from "three";
import { Mt, rb, put } from "./make.ts";
import { keyClick } from "../sound/clicks.ts";

/** one key's width, and the board's: 15 keys across, 5 rows */
const U = 0.0255, COLS = 15, ROWS = 5;
export const KB = { w: COLS * U + 0.024, d: ROWS * U + 0.022, z: 0.44 };
const CASE_H = 0.02, CAP_H = 0.011, TRAVEL = 0.0038, TILT = -0.055;

// the rows, by e.code, with each key's width in keys (1 if not given)
const LAYOUT: [string, number?][][] = [
  [["Backquote"], ...digits(), ["Minus"], ["Equal"], ["Backspace", 2]],
  [["Tab", 1.5], ...letters("QWERTYUIOP"), ["BracketLeft"], ["BracketRight"], ["Backslash", 1.5]],
  [["CapsLock", 1.75], ...letters("ASDFGHJKL"), ["Semicolon"], ["Quote"], ["Enter", 2.25]],
  [["ShiftLeft", 2.25], ...letters("ZXCVBNM"), ["Comma"], ["Period"], ["Slash"], ["ShiftRight", 2.75]],
  [["ControlLeft", 1.25], ["AltLeft", 1.25], ["MetaLeft", 1.25], ["Space", 6.25], ["MetaRight", 1.25], ["AltRight", 1.25], ["Fn", 1.25], ["ControlRight", 1.25]],
];
function digits(): [string][] { return "1234567890".split("").map((d) => [`Digit${d}`]); }
function letters(s: string): [string][] { return s.split("").map((c) => [`Key${c}`]); }
const MODS = /^(Tab|CapsLock|Shift|Control|Alt|Meta|Fn|Backspace|Backquote)/;
// (codes a board this size hasn't got, played on the key that stands for them)
const ALIAS: Record<string, string> = { NumpadEnter: "Enter", IntlBackslash: "Backquote", OSLeft: "MetaLeft", OSRight: "MetaRight", Escape: "Backquote" };

interface Key { cap: THREE.Mesh; x: number; z: number; y0: number; down: number; held: boolean; at: number }
const keys = new Map<string, Key>();

export const keyboard = new THREE.Group(); keyboard.name = "keyboard";
const tilt = new THREE.Group(); tilt.rotation.x = TILT; keyboard.add(tilt);
// the case: walnut, its edges eased; a dark plate inside the rim
const walnut = Mt(0x5b3b26, { roughness: 0.62 });
put(tilt, rb(KB.w, CASE_H, KB.d, 0.006, 3), walnut, 0, CASE_H / 2, 0);
put(tilt, new THREE.BoxGeometry(KB.w - 0.016, 0.002, KB.d - 0.016), Mt(0x2b2826), 0, CASE_H + 0.0005, 0);
const caps = { key: Mt(0xf2eadb, { roughness: 0.72 }), mod: Mt(0xd8ccb8, { roughness: 0.72 }), enter: Mt(0xe0913a, { roughness: 0.7 }) };
const capGeo = new Map<number, THREE.BufferGeometry>();
LAYOUT.forEach((row, r) => {
  let x = (COLS * U) / 2;                                 // from your left (+x) across
  const z = ((ROWS - 1) / 2 - r) * U;                     // the number row furthest from you
  for (const [code, w = 1] of row) {
    const cx = x - (w * U) / 2;
    let g = capGeo.get(w);
    if (!g) { g = rb(w * U - 0.0035, CAP_H, U - 0.0035, 0.0028, 2); capGeo.set(w, g); }
    const m = code === "Enter" ? caps.enter : MODS.test(code) ? caps.mod : caps.key;
    const y0 = CASE_H + 0.002 + CAP_H / 2;
    const cap = put(tilt, g, m, cx, y0, z);
    keys.set(code, { cap, x: cx, z, y0, down: 0, held: false, at: 0 });
    x -= w * U;
  }
});

/** the top of the keys, above the desk (the middle row, the board tilted) */
export const KEYS_TOP = CASE_H + 0.002 + CAP_H;

/** where a key is, in your frame (x across, z away from you, y its top over the desk), or null for one the board hasn't */
export function keyAt(code: string): { x: number; y: number; z: number } | null {
  const k = keys.get(ALIAS[code] ?? code);
  return k ? { x: k.x, y: KEYS_TOP - k.z * Math.sin(TILT), z: KB.z + k.z * Math.cos(TILT) } : null;
}

type Pressed = (code: string, at: { x: number; y: number; z: number }) => void;
let onPress: Pressed = () => {};
/** me.ts: a hand reaches for each key pressed */
export function onKeyPressed(fn: Pressed) { onPress = fn; }

const kindOf = (code: string) => (code === "Space" ? "space" : code === "Enter" || MODS.test(code) ? "big" : "key");
function press(code: string, repeat: boolean) {
  const c = ALIAS[code] ?? code, k = keys.get(c);
  if (!k) return;
  k.held = true; k.at = performance.now();
  if (repeat) return;
  onPress(c, keyAt(c)!);
  keyClick(true, kindOf(c), k.x);
}
function release(code: string) {
  const c = ALIAS[code] ?? code, k = keys.get(c);
  if (!k || !k.held) return;
  k.held = false;
  keyClick(false, kindOf(c), k.x);
}

/** keys go down and come up: quick down, a touch slower up, as a switch's spring */
export function stepKeyboard(dt: number) {
  const now = performance.now();
  for (const k of keys.values()) {
    if (k.held && now - k.at > 1500) k.held = false;       // a key-up that never came (focus moved away mid-press)
    const want = k.held ? 1 : 0;
    if (k.down === want) continue;
    k.down = want > k.down ? Math.min(1, k.down + dt * 60) : Math.max(0, k.down - dt * 28);
    k.cap.position.y = k.y0 - k.down * TRAVEL;
  }
}

// ---------- your typing ----------
// Anywhere you type in Wohn: a text box, the chat's, the terminal's (a textarea too), your tag (editable)
const typingIn = (t: EventTarget | null) => {
  const e = t as HTMLElement | null;
  return !!e && (e.tagName === "TEXTAREA" || e.tagName === "INPUT" || e.isContentEditable);
};
document.addEventListener("keydown", (e) => { if (typingIn(e.target)) press(e.code, e.repeat); }, true);
document.addEventListener("keyup", (e) => release(e.code), true);
addEventListener("blur", () => { for (const [c, k] of keys) if (k.held) release(c); });
