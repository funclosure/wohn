// How you look: Wayside's look picker (wayside/app/src/looks.ts), in Wohn's card. Seven parts in a row (skin, hair,
// body, clothes, colour, extras, laptop), and under them the choices for the one picked: round swatches for a colour,
// words for the rest, the clothes and the hair's style one at a time with arrows; your laptop's lid with its shell
// colours and Wayside's stickers (a tile, then a tap on the lid puts it there; a tap on one peels it off; four at
// most). Faces stay blank, as in Wayside. Opened by tapping yourself (second person) or the You chip.
//
// Each change rebuilds your figure at once (scene/me.ts setLook) and is kept in the room (POST /api/room {look}).
import { FIG_ACCS, FIG_BUILDS, FIG_FITS, FIG_HEIGHTS, FIG_STYLES, LID_MAX, type Fig, type Lid, type Sticker } from "../figure/protocol.ts";
import { SHELLS, SHELL_HEX, STICKERS, STICKER_K, askewOf, drawChance, drawLid, drawSticker, lidFonts, shellOf, stickerAt } from "../figure/lid.js";
import { PICK_COLOURS, PICK_HAIRS, PICK_SKINS } from "../figure/util.js";
import { lookFor, myFig, setLook, WHO } from "../scene/me.ts";
import { api } from "../api.ts";
import { $, toast } from "./common.ts";

// Wayside's words (i18n.ts, English)
const W = {
  partSkin: "Skin", partHair: "Hair", partBody: "Body", partClothes: "Clothes", partColour: "Colour", partExtra: "Extras", partLaptop: "Laptop",
  buildRow: "Build", heightRow: "Height",
  buildNames: { slim: "Slim", regular: "Regular", broad: "Broad" } as Record<string, string>,
  heightNames: { 0: "Shorter", 1: "Medium", 2: "Taller" } as Record<string, string>,
  prevClothes: "The clothes before", nextClothes: "The next clothes", prevHair: "The style before", nextHair: "The next style",
  hairStyles: { 0: "Short", 1: "Bun", 2: "Bob", 3: "Tied back", 4: "Curly", 5: "Long", 6: "Buzzed", 7: "Two buns", 8: "Quiff" } as Record<string, string>,
  fitNames: { jacket: "Zip jacket", hood: "Hoodie", shirt: "Shirt", knit: "Jumper", cardigan: "Cardigan", chore: "Work jacket", puffer: "Puffer", turtle: "Turtleneck", overalls: "Dungarees", breton: "Striped tee" } as Record<string, string>,
  accNames: { none: "None", cap: "Cap", beanie: "Beanie", scarf: "Scarf" } as Record<string, string>,
  lidFace: "Your laptop’s lid, as others see it", lidShell: "Shell", lidStickers: "Stickers",
  shellNames: { silver: "Silver", grey: "Space grey", midnight: "Midnight", sand: "Sand", sage: "Sage", blush: "Blush" } as Record<string, string>,
  stickerNames: { cup: "Coffee cup", roadside: "路邊", leaf: "Leaf", star: "Star", cat: "Cat", heart: "Heart", moon: "Moon", sun: "Sun", wave: "Wave", flower: "Flower", mountain: "Mountain", kana: "あ" } as Record<string, string>,
  lidPick: "Pick a sticker, then tap your lid.",
  lidPlace: "Tap your lid to stick it on.",
  lidMore: "Pick another, or tap one on the lid to peel it off.",
  lidFull: "Four at most. Tap one on the lid to peel it off.",
  lidClear: "Peel them off",
};
type Word = { [K in keyof typeof W]: (typeof W)[K] extends string ? K : never }[keyof typeof W];

type Part = "skin" | "hair" | "body" | "clothes" | "colour" | "extra" | "laptop";
const PARTS: [Part, Word][] = [
  ["skin", "partSkin"], ["hair", "partHair"], ["body", "partBody"], ["clothes", "partClothes"],
  ["colour", "partColour"], ["extra", "partExtra"],
  // (no "Laptop": your keyboard took its place on the desk, FUN-151; the lid's picker below stays for when one's back)
];
/** the lid in the picker, CSS pixels: as the laptop's (512 × 360), with the hinge's edge under it */
const LID_W = 216, LID_H = Math.round((LID_W * 360) / 512), HINGE_H = 7;

interface Look { skin: number; hair: number; coat: number; style: number; fit: string; acc: string; build?: string; height?: number }

const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
const lum = (c: number): number => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
/** the skins, lightest first, as places in the list */
const SKIN_ORDER = PICK_SKINS.map((_: number, i: number) => i).sort((a: number, b: number) => lum(PICK_SKINS[b]) - lum(PICK_SKINS[a]));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function btn(cls: string, text: string | null, on: boolean, act: () => void): HTMLButtonElement {
  const b = el("button", cls, text ?? undefined);
  b.type = "button";
  b.setAttribute("aria-pressed", String(on));
  b.addEventListener("mousedown", (e) => e.preventDefault());
  b.addEventListener("click", act);
  return b;
}

const card = $("#looks");
const parts = el("div", "look-parts");
parts.setAttribute("role", "tablist");
const choices = el("div", "look-choices");
choices.setAttribute("role", "tabpanel");
const head = el("div", "head");
const done = btn("chip close", "Done", false, () => toggleLooks(false));
done.removeAttribute("aria-pressed");
head.append(el("b", "", "How you look"), el("span", "note", "as in Wayside"), done);
card.replaceChildren(head, parts, choices);

let part: Part = "skin";
let held: Sticker | null = null;
let fontsAsked = false;

const now = (): Look => lookFor(myFig) as Look;
let saving: ReturnType<typeof setTimeout> | undefined;
let mineUntil = 0;
/** a look just picked here, not kept by the room yet: the room's (pushed meanwhile) waits */
export const lookPending = () => Date.now() < mineUntil;
function set(patch: Fig): void {
  const fig = { ...myFig, ...patch };
  mineUntil = Date.now() + 2500;
  setLook(fig);
  render();
  // kept in the room, a moment after the last change
  clearTimeout(saving);
  saving = setTimeout(() => api.room({ look: fig }).catch((e) => toast(String(e))), 300);
}
function swatches(list: number[], order: number[], at: number, word: Word, key: "skin" | "hair" | "colour"): HTMLElement {
  const row = el("div", "look-row swatches");
  if (order.length > 10) row.classList.add("many");
  for (const i of order) {
    const b = btn("swatch", null, i === at, () => set({ [key]: i }));
    b.style.setProperty("--c", hex(list[i]));
    b.title = b.ariaLabel = `${W[word]} ${order.indexOf(i) + 1}`;
    row.appendChild(b);
  }
  return row;
}
function words(list: readonly string[], names: Record<string, string>, at: string | number, pick: (v: string, i: number) => void, label?: Word): HTMLElement {
  const row = el("div", "look-row words");
  if (label) { row.setAttribute("role", "group"); row.ariaLabel = W[label]; }
  list.forEach((v, i) => row.appendChild(btn("look-word", names[v] ?? v, v === at || i === at, () => pick(v, i))));
  return row;
}
function stepper(name: string, n: number, at: number, go: (i: number) => void, prevWord: Word, nextWord: Word): HTMLElement {
  const row = el("div", "look-row clothes");
  const prev = btn("look-arrow", "‹", false, () => go((at - 1 + n) % n));
  const next = btn("look-arrow", "›", false, () => go((at + 1) % n));
  prev.removeAttribute("aria-pressed"); next.removeAttribute("aria-pressed");
  prev.ariaLabel = W[prevWord]; next.ariaLabel = W[nextWord];
  const shown = el("span", "look-fit", name);
  shown.setAttribute("aria-live", "polite");
  row.append(prev, shown, next);
  return row;
}

// ---------- your laptop's lid ----------
const seed = WHO.name.toLowerCase(), own = WHO.owner;
const lidNow = (): Lid | null => myFig.lid ?? null;
function lidFace(): HTMLElement {
  const lid = lidNow();
  const row = el("div", "look-row lid");
  const c = el("canvas", "lid-face");
  const dpr = Math.min(3, Math.max(1, devicePixelRatio || 1));
  c.width = Math.round(LID_W * dpr);
  c.height = Math.round((LID_H + HINGE_H) * dpr);
  c.setAttribute("role", "img");
  c.ariaLabel = W.lidFace;
  const g = c.getContext("2d");
  if (g) {
    g.scale(dpr, dpr);
    g.fillStyle = "rgba(20, 18, 16, 0.45)";
    g.beginPath(); g.roundRect(LID_W * 0.04, LID_H - 4, LID_W * 0.92, HINGE_H + 4, 4); g.fill();
    g.save();
    g.beginPath(); g.roundRect(0, 0, LID_W, LID_H, 9); g.clip();
    if (lid) drawLid(g, LID_W, LID_H, lid);
    else { g.scale(LID_W / 256, LID_H / 180); drawChance(g, 256, 180, seed, own); }
    g.restore();
  }
  c.addEventListener("mousedown", (e) => e.preventDefault());
  c.addEventListener("click", (e) => {
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * LID_W;
    const y = ((e.clientY - r.top) / r.height) * (LID_H + HINGE_H);
    const mine: Lid = lid ? { shell: lid.shell, stickers: lid.stickers.slice() } : { shell: shellOf(seed, own), stickers: [] };
    const half = (LID_H * STICKER_K) / 2;
    for (let i = mine.stickers.length - 1; i >= 0; i--) {
      const at = stickerAt(mine.stickers[i], LID_W, LID_H);
      if (Math.hypot(at.x - x, at.y - y) < half) { mine.stickers.splice(i, 1); set({ lid: mine }); return; }
    }
    if (!held || mine.stickers.length >= LID_MAX || y > LID_H) return;
    const at = stickerAt({ id: held, x: x / LID_W, y: y / LID_H }, LID_W, LID_H);
    mine.stickers.push({ id: held, x: Math.round((at.x / LID_W) * 100) / 100, y: Math.round((at.y / LID_H) * 100) / 100 });
    held = null;
    set({ lid: mine });
  });
  row.appendChild(c);
  return row;
}
function lidShells(): HTMLElement {
  const lid = lidNow();
  const row = el("div", "look-row swatches lid-shells");
  row.setAttribute("role", "group");
  row.ariaLabel = W.lidShell;
  const at = lid?.shell ?? null;
  for (const s of SHELLS as Lid["shell"][]) {
    const b = btn("swatch", null, s === at, () => set({ lid: { shell: s, stickers: lid?.stickers.slice() ?? [] } }));
    b.style.setProperty("--c", (SHELL_HEX as Record<string, string>)[s]);
    b.title = b.ariaLabel = W.shellNames[s] ?? s;
    row.appendChild(b);
  }
  const clear = btn("look-word lid-clear", W.lidClear, false, () => set({ lid: { shell: lid?.shell ?? shellOf(seed, own), stickers: [] } }));
  clear.removeAttribute("aria-pressed");
  clear.disabled = !lid?.stickers.length;
  row.appendChild(clear);
  return row;
}
function lidTiles(): HTMLElement {
  const row = el("div", "look-row lid-tiles");
  row.setAttribute("role", "group");
  row.ariaLabel = W.lidStickers;
  const dpr = Math.min(3, Math.max(1, devicePixelRatio || 1));
  for (const s of STICKERS as Sticker[]) {
    const b = btn("lid-tile", null, s === held, () => { held = held === s ? null : s; render(); });
    b.title = b.ariaLabel = W.stickerNames[s] ?? s;
    const c = el("canvas", "");
    c.width = c.height = Math.round(30 * dpr);
    const g = c.getContext("2d");
    if (g) drawSticker(g, s, c.width / 2, c.height / 2, c.width * 0.8, askewOf({ id: s, x: 0, y: 0 }, 0) * 0.5);
    b.appendChild(c);
    row.appendChild(b);
  }
  return row;
}
function lidHint(): HTMLElement {
  const n = lidNow()?.stickers.length ?? 0;
  const word: Word = held ? (n >= LID_MAX ? "lidFull" : "lidPlace") : n >= LID_MAX ? "lidFull" : n ? "lidMore" : "lidPick";
  const p = el("p", "look-hint", W[word]);
  p.setAttribute("aria-live", "polite");
  return p;
}

export function render(): void {
  card.dataset.part = part;
  const lk = now();
  parts.replaceChildren(...PARTS.map(([p, word]) => {
    const b = btn("look-part", W[word], p === part, () => { part = p; held = null; render(); });
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(p === part));
    b.removeAttribute("aria-pressed");
    return b;
  }));
  const rows: HTMLElement[] = [];
  if (part === "skin") rows.push(swatches(PICK_SKINS, SKIN_ORDER, PICK_SKINS.indexOf(lk.skin), "partSkin", "skin"));
  else if (part === "hair") {
    const at = Math.max(0, Math.min(FIG_STYLES.length - 1, lk.style | 0));
    rows.push(stepper(W.hairStyles[at] ?? FIG_STYLES[at], FIG_STYLES.length, at, (i) => set({ style: i }), "prevHair", "nextHair"));
    rows.push(swatches(PICK_HAIRS, PICK_HAIRS.map((_: number, i: number) => i), PICK_HAIRS.indexOf(lk.hair), "partHair", "hair"));
  } else if (part === "body") {
    rows.push(words(FIG_BUILDS, W.buildNames, lk.build ?? myFig.build ?? "regular", (v) => set({ build: v as Fig["build"] }), "buildRow"));
    const h = Math.max(0, (FIG_HEIGHTS as readonly number[]).indexOf(lk.height ?? myFig.height ?? 1));
    rows.push(words(["0", "1", "2"], W.heightNames, h, (_, i) => set({ height: FIG_HEIGHTS[i] }), "heightRow"));
  } else if (part === "colour") rows.push(swatches(PICK_COLOURS, PICK_COLOURS.map((_: number, i: number) => i), PICK_COLOURS.indexOf(lk.coat), "partColour", "colour"));
  else if (part === "extra") rows.push(words(FIG_ACCS, W.accNames, lk.acc, (v) => set({ acc: v as Fig["acc"] })));
  else if (part === "laptop") {
    rows.push(lidFace(), lidShells(), lidTiles(), lidHint());
    if (!fontsAsked) { fontsAsked = true; void lidFonts().then(() => part === "laptop" && render()); }
  } else {
    const at = Math.max(0, (FIG_FITS as readonly string[]).indexOf(lk.fit));
    rows.push(stepper(W.fitNames[lk.fit] ?? lk.fit, FIG_FITS.length, at, (i) => set({ fit: FIG_FITS[i] }), "prevClothes", "nextClothes"));
  }
  choices.replaceChildren(...rows);
}

let onToggle: (open: boolean) => void = () => {};
export function onLooks(cb: (open: boolean) => void) { onToggle = cb; }
export const looksOpen = () => card.classList.contains("open");
export function toggleLooks(open = !looksOpen()) {
  card.classList.toggle("open", open);
  if (open) render(); else held = null;
  onToggle(open);
}
