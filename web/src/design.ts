// How the room is dressed (FUN-176; the person, 12-13: "can you research how wayside cafe allow the owner to customize the
// shop, I want some flexibiliy like that"). Wayside's way (its app/shared/design.ts, ideation 78 and 79): the room as
// data, every part a choice from a kit made in the room's style, picked by name, never by colour, so every mix still
// looks like Wohn. The bones stay the same in every room: the walls and windows, the desk where it is, you, the blocks,
// the whiteboard, the board. A design is data, never code; the server checks it (cleanDesign) and keeps it in
// ~/.wohn/world.json, so `git pull` still brings the room up to date and what you picked stays yours.
//
// Ready-made looks ship here, the Study first: today's room, exactly as it was. A room with no design is the Study.
// Shared by the page (the scene draws from it, the dressing card shows it) and the server (it checks what's sent).

export const DESIGN_V = 1;

// ---------- the kit's colours (Wayside's, so a wood or a plaster is the same in both) ----------
/** timber: c and dark for beams, posts and frames; grain and streaks for a top; side, seat and leg for furniture */
export interface Tone { c: number; dark: number; grain: string; streakDark: string; streakLight: string; side: number; seat: number; leg: number }
export const TONES = {
  oak: { c: 0xa4845a, dark: 0x856b49, grain: "#b08e62", streakDark: "122,94,58", streakLight: "214,184,140", side: 0x90724c, seat: 0xb49266, leg: 0x947650 },
  ash: { c: 0xb9ad94, dark: 0xa2967e, grain: "#c8b698", streakDark: "160,138,108", streakLight: "232,218,194", side: 0xac9c82, seat: 0xc2b196, leg: 0xb0a086 },
  walnut: { c: 0x7a5034, dark: 0x5f3e29, grain: "#86593a", streakDark: "58,36,20", streakLight: "176,132,92", side: 0x6a4429, seat: 0x8a5d3d, leg: 0x6a452d },
  cherry: { c: 0x7e4a36, dark: 0x653b2b, grain: "#8a523c", streakDark: "72,36,24", streakLight: "184,126,98", side: 0x6e402e, seat: 0x8a523e, leg: 0x70422f },
  smoked: { c: 0x554132, dark: 0x413126, grain: "#5e4735", streakDark: "38,26,18", streakLight: "134,106,82", side: 0x483628, seat: 0x624a38, leg: 0x4b392b },
  charcoal: { c: 0x3c3a3a, dark: 0x2e2c2c, grain: "#423f3e", streakDark: "26,24,24", streakLight: "104,100,98", side: 0x333130, seat: 0x464342, leg: 0x363433 },
} as const satisfies Record<string, Tone>;
/** timber, painted: for the beams, posts, frames and the door only */
export const PAINTS = {
  chalk: { c: 0xc8c8c4, dark: 0xb0afaa },
  sage: { c: 0x748a79, dark: 0x5d7162 },
  moss: { c: 0x445c4c, dark: 0x34483b },
  ink: { c: 0x364868, dark: 0x2a3954 },
  rust: { c: 0x763a2e, dark: 0x5e2e25 },
} as const;
export const WOODS = { ...TONES, ...PAINTS } as const;
export const isTone = (k: string): k is keyof typeof TONES => Object.prototype.hasOwnProperty.call(TONES, k);

/** plaster: its ground, the darker and lighter clouds in it, the grain (how light, and how much it varies), the ceiling */
export interface Wall { base: string; lo: string; hi: string; speck: readonly [number, number]; ceil: number }
export const WALLS = {
  plaster: { base: "#e4d6c1", lo: "196,178,152", hi: "246,238,226", speck: [200, 40], ceil: 0xece5d9 },
  chalk: { base: "#efeae0", lo: "214,207,194", hi: "252,249,243", speck: [214, 36], ceil: 0xf3efe7 },
  butter: { base: "#eadab4", lo: "212,194,150", hi: "248,238,208", speck: [206, 40], ceil: 0xf1e9d6 },
  clay: { base: "#cca38e", lo: "182,138,116", hi: "226,194,174", speck: [176, 40], ceil: 0xefe0d4 },
  ochre: { base: "#ccac76", lo: "184,150,94", hi: "226,202,152", speck: [176, 40], ceil: 0xefe5cf },
  sage: { base: "#b7c2aa", lo: "158,172,148", hi: "212,222,202", speck: [155, 40], ceil: 0xe6e9dc },
  mist: { base: "#aac0d0", lo: "142,166,184", hi: "204,220,232", speck: [142, 40], ceil: 0xe4e9ea },
  stone: { base: "#b5b1aa", lo: "150,146,140", hi: "212,209,203", speck: [153, 40], ceil: 0xdedbd5 },
  moss: { base: "#637a68", lo: "74,95,80", hi: "124,146,126", speck: [87, 24], ceil: 0xdfe3d6 },
  ink: { base: "#445a7a", lo: "50,68,96", hi: "92,114,146", speck: [56, 24], ceil: 0xdcdfe2 },
} as const satisfies Record<string, Wall>;

/** the floor: how it's laid (web/src/scene/surfaces.ts draws each), and a colour to stand for it in a small picture */
export const FLOORS = {
  pale: { chip: "#d6c5a3" },
  planks: { chip: "#b5926a" },
  dark: { chip: "#6b5340" },
  herringbone: { chip: "#a8825b" },
  terrazzo: { chip: "#e2dbce" },
  checker: { chip: "#b9b2a2" },
  clay: { chip: "#c27a58" },
  concrete: { chip: "#a9a6a0" },
} as const;

/** the lamp on the desk (FUN-185: a desk lamp's size, on a desk lamp's base): paper (Wayside's Akari, made small, as it
 *  was), a small enamel task lamp, a mushroom of opal glass, or none */
export const LAMPS = { paper: {}, task: {}, mushroom: {}, none: {} } as const;
/** the floor lamp beside the desk, at its full height (FUN-185; the person: "some of the current options looks like floor
 *  lamps"), and its sister by the sofa: none (as it was), paper, opal glass, an enamel cone, woven rattan, a bare bulb */
export const FLOOR_LAMPS = { none: {}, paper: {}, opal: {}, cone: {}, rattan: {}, bulb: {} } as const;
/** what a lamp was before FUN-185, when the desk had the tall ones: kept, it stands on the floor now */
const WAS_DESK = ["opal", "cone", "rattan", "bulb"];
/** the lamps' light: the light itself, a shade's own glow, the halo round one and the pool under it, the evening's fill */
export interface Glow { light: number; shade: number; halo: string; pool: string; fill: number; back: number }
export const GLOWS = {
  warm: { light: 0xffc98a, shade: 0xffc985, halo: "255,206,140", pool: "255,200,130", fill: 0xffd2a0, back: 0xffcf98 },
  amber: { light: 0xffb062, shade: 0xffac5c, halo: "255,184,108", pool: "255,178,100", fill: 0xffc080, back: 0xffbc78 },
  soft: { light: 0xffdcb4, shade: 0xffe0bc, halo: "255,226,192", pool: "255,222,184", fill: 0xffe0c0, back: 0xffdebb },
} as const satisfies Record<string, Glow>;

/** what the windows look out on: the meadow, the lake and the mountain, in a season */
export const VIEWS = { summer: {}, spring: {}, autumn: {}, winter: {} } as const;
/** a plant in the corner behind you, left of the painting: none (the room as it was), leafy, a snake plant, a rubber plant */
export const PLANTS = { none: {}, leafy: {}, snake: {}, rubber: {} } as const;
/** the painting on the back wall: Wayside's prints, drawn, never uploaded */
export const ARTS = { hills: {}, shapes: {}, sun: {}, lines: {}, cups: {}, leaf: {}, none: {} } as const;
/** the name plate by the door: cream enamel (as it was), dark enamel, brass, or the room's timber with the letters burnt in */
export const PLATES = { cream: {}, ink: {}, brass: {}, wood: {} } as const;
/** the clock on the right wall: the flip clock (as it was), a round one, or none */
export const CLOCKS = { flip: {}, round: {}, none: {} } as const;

/** the sofa by the back wall (FUN-193): its fabric, or none */
export const SOFAS = { sage: {}, oat: {}, rust: {}, ink: {}, moss: {}, none: {} } as const;

/** every part of a design and its list */
export const KIT = {
  wood: WOODS,
  walls: WALLS,
  floor: FLOORS,
  desk: TONES,
  chair: TONES,
  lamp: LAMPS,
  floorlamp: FLOOR_LAMPS,
  glow: GLOWS,
  view: VIEWS,
  plant: PLANTS,
  art: ARTS,
  plate: PLATES,
  clock: CLOCKS,
  sofa: SOFAS,
} as const;
export type Slot = keyof typeof KIT;
export const SLOTS = Object.keys(KIT) as Slot[];
export type Choice<S extends Slot> = keyof (typeof KIT)[S] & string;

/** the parts' names, and their choices', as the card and `wohn dress` say them */
export const SLOT_NAMES: Record<Slot, string> = {
  wood: "The wood", walls: "The walls", floor: "The floor", desk: "The desk", chair: "The chair", lamp: "The desk lamp",
  floorlamp: "The floor lamp", glow: "The light", view: "The view", plant: "The plant", art: "The picture", plate: "The name plate", clock: "The clock",
  sofa: "The sofa",
};
const NAMES: Record<string, string> = {
  oak: "Oak", ash: "Ash", walnut: "Walnut", cherry: "Cherry", smoked: "Smoked oak", charcoal: "Charred",
  chalk: "Chalk", sage: "Sage", moss: "Moss", ink: "Ink", rust: "Rust",
  plaster: "Warm plaster", butter: "Butter", clay: "Clay", ochre: "Ochre", mist: "Mist", stone: "Stone",
  pale: "Pale boards", planks: "Planks", dark: "Dark boards", herringbone: "Herringbone", terrazzo: "Terrazzo", checker: "Checker tiles", concrete: "Concrete",
  paper: "Paper", opal: "Opal glass", cone: "Enamel", rattan: "Rattan", bulb: "Bare bulb", task: "Task lamp", mushroom: "Mushroom",
  warm: "Warm", amber: "Amber", soft: "Soft",
  summer: "Summer", spring: "Spring", autumn: "Autumn", winter: "Winter",
  none: "None", leafy: "Leafy", snake: "Snake plant", rubber: "Rubber plant",
  hills: "Hills", shapes: "Shapes", sun: "Sun", lines: "Lines", cups: "Cups", leaf: "Leaf",
  cream: "Cream enamel", brass: "Brass", wood: "Burnt wood",
  flip: "Flip clock", round: "Round",
  oat: "Oat",
};
/** a choice's name; in a slot where the same word means something else, the slot's own (clay tiles, painted sage) */
export function choiceName(slot: Slot, c: string): string {
  if (slot === "floor" && c === "clay") return "Clay tiles";
  if (slot === "wood" && Object.prototype.hasOwnProperty.call(PAINTS, c)) return `Painted ${NAMES[c].toLowerCase()}`;
  if (slot === "plate" && c === "ink") return "Ink enamel";
  if (slot === "art" && c === "none") return "Bare wall";
  if (slot === "sofa" && c !== "none") return `${NAMES[c] ?? c} felt`;
  return NAMES[c] ?? c;
}

export type Design = { v: typeof DESIGN_V; look: LookId } & { [S in Slot]: Choice<S> };
type Dress = { [S in Slot]: Choice<S> };

/** the ready-made looks: the Study first (the room as it was before it could be dressed) */
const DRESS = {
  study: { wood: "oak", walls: "plaster", floor: "pale", desk: "oak", chair: "oak", lamp: "paper", floorlamp: "none", glow: "warm", view: "summer", plant: "none", art: "hills", plate: "cream", clock: "flip", sofa: "sage" },
  morning: { wood: "ash", walls: "chalk", floor: "pale", desk: "ash", chair: "ash", lamp: "task", floorlamp: "opal", glow: "soft", view: "spring", plant: "snake", art: "lines", plate: "cream", clock: "round", sofa: "oat" },
  garden: { wood: "oak", walls: "sage", floor: "terrazzo", desk: "oak", chair: "oak", lamp: "paper", floorlamp: "rattan", glow: "warm", view: "summer", plant: "leafy", art: "leaf", plate: "wood", clock: "flip", sofa: "moss" },
  clay: { wood: "cherry", walls: "clay", floor: "clay", desk: "walnut", chair: "cherry", lamp: "paper", floorlamp: "none", glow: "amber", view: "autumn", plant: "rubber", art: "sun", plate: "brass", clock: "round", sofa: "rust" },
  cabin: { wood: "walnut", walls: "butter", floor: "herringbone", desk: "walnut", chair: "walnut", lamp: "mushroom", floorlamp: "bulb", glow: "amber", view: "autumn", plant: "leafy", art: "cups", plate: "wood", clock: "flip", sofa: "rust" },
  bluehour: { wood: "smoked", walls: "ink", floor: "dark", desk: "smoked", chair: "smoked", lamp: "mushroom", floorlamp: "opal", glow: "amber", view: "winter", plant: "rubber", art: "hills", plate: "ink", clock: "flip", sofa: "ink" },
  studio: { wood: "charcoal", walls: "stone", floor: "concrete", desk: "ash", chair: "charcoal", lamp: "task", floorlamp: "cone", glow: "soft", view: "winter", plant: "snake", art: "shapes", plate: "ink", clock: "round", sofa: "oat" },
} as const satisfies Record<string, Dress>;
export type LookId = keyof typeof DRESS;
export const LOOK_IDS = Object.keys(DRESS) as LookId[];
export const LOOK_NAMES: Record<LookId, string> = { study: "Study", morning: "Morning", garden: "Garden", clay: "Clay", cabin: "Cabin", bluehour: "Blue hour", studio: "Studio" };
export const DEFAULT_LOOK: LookId = "study";

/** a ready-made look, whole: a copy to change */
export const lookOf = (id: LookId): Design => ({ v: DESIGN_V, look: id, ...DRESS[id] });
/** the design a room shows: its own, or the Study */
export const designOf = (d: Design | null | undefined): Design => d ?? lookOf(DEFAULT_LOOK);
/** whether a design is a ready-made look exactly, part for part */
export const isLook = (d: Design, id: LookId) => SLOTS.every((s) => d[s] === DRESS[id][s]);

const has = (o: object, k: unknown): k is string => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
export const inKit = (slot: string, c: unknown): boolean => has(KIT, slot) && has(KIT[slot as Slot], c);

/** a design as sent, checked: every part one of the kit's by name; what the kit hasn't got is as in the look it began
 *  as (the Study, if it names none). null for what isn't a design at all */
export function cleanDesign(raw: unknown): Design | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out = lookOf(has(DRESS, r.look) ? (r.look as LookId) : DEFAULT_LOOK);
  const o = out as unknown as Record<string, string>;
  // a tall lamp kept from before FUN-185 stands on the floor now, and the desk has its paper lamp back
  const was = r.floorlamp === undefined && typeof r.lamp === "string" && WAS_DESK.includes(r.lamp);
  const rr = was ? { ...r, floorlamp: r.lamp, lamp: "paper" } : r;
  for (const s of SLOTS) if (has(KIT[s], rr[s])) o[s] = rr[s] as string;
  return out;
}

/** a change asked for (the page's pick, `wohn dress`): a look to start from, then parts to change. The parts it names
 *  that the kit hasn't got come back as `bad`, so the asker can say so */
export function dress(cur: Design | null | undefined, ask: Record<string, unknown>): { design: Design; bad: string[] } {
  const bad: string[] = [];
  let d = designOf(cur);
  if (ask.look !== undefined) {
    if (has(DRESS, ask.look)) d = lookOf(ask.look as LookId); else bad.push(`look ${String(ask.look)}`);
  }
  d = { ...d };
  const o = d as unknown as Record<string, string>;
  for (const [k, v] of Object.entries(ask)) {
    if (k === "look" || k === "v") continue;
    if (inKit(k, v)) o[k] = v as string; else bad.push(`${k} ${String(v)}`);
  }
  return { design: cleanDesign(d)!, bad };
}
