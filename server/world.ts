// The room's data: where each session sits on the desk, the room's settings, and which session is the main one. It
// belongs to the person, so it lives in their home (~/.wohn/world.json), not in the repo. Wohn writes it whole each
// time; anyone (Claude included) may read it, and changes go through the server so the page sees them at once.
import type { Loop } from "./loop.ts";
import { homedir } from "node:os";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { readJson, writeSafeAsync } from "./store.ts";
import type { Fig } from "../web/src/figure/protocol.ts";
import { cleanDesign, SLOTS, SLOT_NAMES, choiceName, LOOK_IDS, LOOK_NAMES, isLook, type Design } from "../web/src/design.ts";
import { settle, clear, blockR, type Disc } from "../web/src/desk.ts";
import { cleanInterior, BUILT_IN, type Interior } from "../web/src/interior.ts";
import { cleanSetup, KEYS_DEFAULT, type Setup, type KeyAction } from "../web/src/setup.ts";

// the room's folder: WOHN_HOME, else where `wohn home <folder>` pointed (~/.wohn-home, one line), else ~/.wohn (FUN-208)
const pointed = (() => { try { const t = readFileSync(`${homedir()}/.wohn-home`, "utf8").trim(); return t && existsSync(t) ? t : null; } catch { return null; } })();
export const WOHN_HOME = process.env.WOHN_HOME || pointed || `${homedir()}/.wohn`;
// (FUN-208) the room is two files: room.json, what the person made, kept in git (server/home.ts), and state.json, what
// changes as they work, not kept. world.json, the one file it was, is still read the first time, and left as it was.
const FILE = `${WOHN_HOME}/world.json`, ROOM = `${WOHN_HOME}/room.json`, STATE = `${WOHN_HOME}/state.json`;

export interface Place { x: number; z: number }
export interface World {
  version: 1;
  // agent: which tool runs it, the person's choice (FUN-247; Claude Code until set); lastOf: each agent's last
  // conversation in its folder, so going back to one carries it on (last: Claude's, as it was kept before)
  main: { name: string; cwd: string; autostart: boolean; agent?: string; last?: string; lastOf?: Record<string, string>; was?: string[]; look?: Look; model?: string };   // model: the one it runs on, the person's (FUN-265; Claude Code's --model, for it alone)   // look: its block's, the person's (FUN-218)   // last: its last conversation, to resume; was: names it had (FUN-217: they still reach it)
  placed: Record<string, Place>;      // by session key; a session not here waits in the tray
  // (both the person's, so in room.json, committed: by name, so they outlast a session's new ids)
  blocks?: Record<string, Look>;      // by session name: its block's own colour and screen mark (FUN-218)
  runs?: Record<string, string>;      // what a project runs, to play from the room (FUN-241, `wohn run`): by its folder
  renamed?: Record<string, string>;   // a working session's old name → the one it has now (FUN-218: old names still reach it)
  // city: the city whose sun lights the room (an id from web/src/sky/cities.ts, or a name, as `wohn room city` gives it);
  // place: one of GeoNames' world cities, kept whole, so a page needn't load that list to start (FUN-172); sky: Wayside's
  // three, the sun over the city now, or a fixed day or evening
  room: { city: string | null; place?: SkyPlace; sky?: "now" | "day" | "evening"; door: "open" | "closed"; motto: string; spike?: { x: number; z: number } };
  me: { look: Fig; name: string };    // your name (your menu, top left); how you look (the page's look picker; web/src/figure/protocol.ts); {}: the default
  shown?: Shown[];                    // what Claude has put in front of you (FUN-157): slips at the bottom left until opened or dismissed
  shownLog?: Shown[];
  playground?: { dir: string };
  projectFor?: Record<string, string>;   // a session's project as the person set it, by its line: a folder, or "none" (FUN-274)       // where the Playground was cloned, on this Mac (FUN-262): asked at its first Try                 // every slip, kept after it goes (the last 300): its file stays reachable, and its card in the chat works (FUN-259/260)
  board?: { at: number; cards: Card[]; from?: { name: string; url?: string } };   // (from: where its cards are, FUN-294)   // the kanban on the wall (FUN-159): Wohn's tickets, as the main session last posted them
  interior?: Interior;                // the room itself as the person has it: size, windows, anchors (FUN-211); none: the built-in
  setup?: Setup;                      // where the board's cards come from, their own keys (FUN-212); none: Wohn's defaults
  dress?: Design;                     // how the room is dressed (FUN-176; web/src/design.ts): none, the Study, as it always was
  doing?: Record<string, Doing>;      // what a session says it's doing (FUN-181, `wohn doing`), by session key, over its block
  arrivals?: Record<string, Arrival>; // new sessions waiting at the tray's edge for the person to place them (FUN-279), by key
  sleepFrom?: number;                 // sessions put to sleep in the tray from this time on stay there, asleep (server/sleepers.ts)
  posed?: Posed[];                    // what sessions ask the person with `wohn ask`, until answered or taken back
  held?: Held[];                      // what was said to a sleeper, until it's gone in or taken back (FUN-299: kept across a restart)
  posedN?: number;                    // the last question's number (q1, q2…)
  loop?: Loop;                        // a test loop of the room's agent's switches (FUN-250), running or the last one
  /** who started whom (FUN-229, sub-sessions): by the child's line (its name and project folder; the room's agent's is
   *  "\u0000main"), the parent's line and its name then; a line outlives a session's key, so it holds across a wake */
  parents?: Record<string, { of: string; name: string; at: number }>;
}
/** a question a session asks with `wohn ask`: it carries on; the person answers in the room, and the answer goes to it as
 *  a message (docs/45-wohn-ask.md) */
export interface Posed { id: string; key: string; text: string; options?: string[]; multi?: boolean; at: number }
/** a line said to a sleeper (FUN-299): held, going in (once: never sent twice), or not sent and why; its pictures saved */
export interface Held { id: string; key: string; line: string; text: string; pics: string[]; at: number; state: "held" | "going" | "failed"; why?: string; topic?: string }
/** a new session at the tray's edge (FUN-279): when it came, and the spot an agent suggested for it (`wohn place`) */
export interface Arrival { at: number; suggest?: Place }
/** a session's own line of what it's doing now, and whether that waits on you */
export interface Doing { text: string; at: number; waiting?: boolean }
export const DOING_MAX = 140;
/** a block's look, the person's (FUN-218): its felt colour ("#rrggbb") and what its screen shows (a letter or two, or
 *  an emoji); either missing means Wohn's own */
export interface Look { color?: string; mark?: string }
export function cleanLook(l: unknown): Look | null {
  const c = l as Record<string, unknown> | null;
  if (!c || typeof c !== "object") return null;
  const color = typeof c.color === "string" && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color.toLowerCase() : undefined;
  const m = typeof c.mark === "string" ? [...new Intl.Segmenter().segment(c.mark.trim())].map((x) => x.segment).slice(0, 2).join("") : "";
  const out: Look = { ...(color ? { color } : {}), ...(m ? { mark: m } : {}) };
  return Object.keys(out).length ? out : null;
}
function cleanBlocks(b: unknown): Record<string, Look> | undefined {
  const out: Record<string, Look> = {};
  for (const [k, v] of Object.entries((b && typeof b === "object" ? b : {}) as Record<string, unknown>)) { const l = cleanLook(v); if (l && k.trim()) out[k.trim()] = l; }
  return Object.keys(out).length ? out : undefined;
}
function cleanRenamed(r: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries((r && typeof r === "object" ? r : {}) as Record<string, unknown>)) { const n = cleanName(v); if (n && k.trim() && n !== k.trim()) out[k.trim()] = n; }
  return Object.keys(out).length ? out : undefined;
}
/** a block's look in a few words, for the room's history: "plum, N" */
const COLOUR_NAMES: Record<string, string> = { "#6f8a7a": "sage", "#b07a5a": "clay", "#7a7fa8": "periwinkle", "#9a8a5a": "olive", "#8a6a7a": "plum",
  "#5f7f8f": "slate", "#a86f5f": "rust", "#7f8f5f": "moss", "#8f7a9f": "lavender", "#6a8a9a": "teal", "#b08a6a": "sand", "#7a6a5a": "walnut", "#d8c6a6": "cream" };
const lookWords = (l: Look | undefined) => [l?.color ? COLOUR_NAMES[l.color] ?? l.color : "its own colour", l?.mark ?? "its own screen"].join(", ");
export function cleanDoing(d: unknown): Doing | null {
  const c = d as Record<string, unknown> | null;
  if (!c || typeof c.text !== "string" || !c.text.trim()) return null;
  const text = c.text.replace(/\s+/g, " ").trim();
  return { text: text.length > DOING_MAX ? text.slice(0, DOING_MAX - 1) + "…" : text, at: Number(c.at) || Date.now(), ...(c.waiting ? { waiting: true } : {}) };
}
/** a city kept with the room: where it is and its time zone, as Wayside's shop keeps one */
export interface SkyPlace { id: string; name: string; zh: string; country: string; countryZh: string; cc?: string; lat: number; lon: number; tz: string }
export function cleanPlace(p: unknown): SkyPlace | undefined {
  const c = p as Record<string, unknown> | null;
  if (!c || typeof c.id !== "string" || typeof c.name !== "string" || typeof c.tz !== "string") return undefined;
  const lat = Number(c.lat), lon = Number(c.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return undefined;
  try { new Intl.DateTimeFormat("en", { timeZone: c.tz }); } catch { return undefined; }
  const s = (v: unknown, n = 80) => (typeof v === "string" ? v.slice(0, n) : "");
  return { id: s(c.id), name: s(c.name), zh: s(c.zh), country: s(c.country), countryZh: s(c.countryZh), ...(typeof c.cc === "string" ? { cc: s(c.cc, 2) } : {}), lat, lon, tz: c.tz };
}
/** a ticket on the kanban: its id (FUN-157), title, column (Linear's status), link, and when it last changed */
export interface Card { id: string; title: string; status: string; url: string; at: number; desc?: string }
/** a link or a file a session shows you (`wohn show`): a slip at the bottom left */
export interface Shown { id: string; url: string; title: string; from: string; at: number; file?: string; by?: string }   // by: the session that showed it

/** a slip by its id, up now or kept in the log after it went (FUN-259) */
export const shownById = (id: string | null | undefined) => id ? (world.shown ?? []).find((s) => s.id === id) ?? (world.shownLog ?? []).find((s) => s.id === id) : undefined;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DEFAULT: World = {
  version: 1,
  main: { name: "Wohn", cwd: `${WOHN_HOME}/main`, autostart: true },   // (the room's agent: its name is the person's to choose, FUN-217)
  placed: {},
  room: { city: null, door: "open", motto: "Slow is smooth,\nsmooth is fast." },
  me: { look: {}, name: cap(process.env.USER ?? "You") },
};

let world: World = structuredClone(DEFAULT);

export async function loadWorld(): Promise<World> {
  mkdirSync(WOHN_HOME, { recursive: true });
  // (each read on its own, FUN-278: one that can't be read is moved aside and told, store.ts; the other is still used)
  const room = readJson(ROOM), state = readJson(STATE);
  let w: any = null, from = "";
  if (!room.missing || !state.missing) {
    from = ROOM;
    const r = room.ok ? room.value : {}, st = state.ok ? state.value : {};
    w = { ...r, ...st, main: { ...r.main, ...(st.mainLast ? { last: st.mainLast } : {}), ...(st.mainLastOf ? { lastOf: st.mainLastOf } : {}) } };
    delete w.mainLast; delete w.mainLastOf;
  } else {
    const old = readJson(FILE);
    if (old.ok) { from = FILE; w = old.value; }
  }
  if (w) {
    world = { ...structuredClone(DEFAULT), ...w, main: { ...DEFAULT.main, ...w.main }, room: { ...DEFAULT.room, ...w.room }, me: { ...DEFAULT.me, ...w.me }, placed: w.placed ?? {} };
    const d = cleanDesign(w.dress); if (d) world.dress = d; else delete world.dress;
    if (w.interior) world.interior = cleanInterior(w.interior); else delete world.interior;
    if (w.setup) world.setup = cleanSetup(w.setup); else delete world.setup;
    const doing: Record<string, Doing> = {};
    for (const [k, v] of Object.entries(w.doing ?? {})) { const x = cleanDoing(v); if (x) doing[k] = x; }
    if (Object.keys(doing).length) world.doing = doing; else delete world.doing;
    const arrivals: Record<string, Arrival> = {};
    for (const [k, v] of Object.entries((w as any).arrivals ?? {})) {
      const a = v as any;
      if (!a || !Number.isFinite(a.at) || world.placed[k]) continue;
      const sg = a.suggest && Number.isFinite(a.suggest.x) && Number.isFinite(a.suggest.z) ? clampToDesk(a.suggest) : undefined;
      arrivals[k] = { at: a.at, ...(sg ? { suggest: sg } : {}) };
    }
    if (Object.keys(arrivals).length) world.arrivals = arrivals; else delete world.arrivals;
    if (!Number.isFinite(world.sleepFrom)) delete world.sleepFrom;
    // (held for a sleeper: kept; one that was going in when the server stopped may have gone in, so it's never sent
    // again by itself: not sent, said so, for the person to look and try again: FUN-299)
    const held = (Array.isArray(w.held) ? w.held : []).filter((h: any) => h && typeof h.id === "string" && typeof h.key === "string" && typeof h.line === "string" && typeof h.text === "string")
      .map((h: any): Held => ({ id: h.id, key: h.key, line: h.line, text: h.text, pics: Array.isArray(h.pics) ? h.pics.filter((x: unknown) => typeof x === "string") : [], at: Number(h.at) || Date.now(),
        ...(h.state === "going" ? { state: "failed" as const, why: "the room restarted as it was going in, so it may have: look at its conversation before trying again" }
          : { state: h.state === "failed" ? "failed" as const : "held" as const, ...(typeof h.why === "string" ? { why: h.why } : {}) }),
        ...(typeof h.topic === "string" ? { topic: h.topic } : {}) }));
    if (held.length) world.held = held; else delete world.held;
    const runs: Record<string, string> = {};
    for (const [k, v] of Object.entries((w.runs ?? {}) as Record<string, unknown>)) if (typeof v === "string" && v.trim()) runs[k] = v.trim().slice(0, 500);
    if (Object.keys(runs).length) world.runs = runs; else delete world.runs;
    const parents: NonNullable<World["parents"]> = {};
    for (const [k, v] of Object.entries((w.parents ?? {}) as Record<string, any>)) if (v && typeof v.of === "string" && typeof v.name === "string") parents[k] = { of: v.of, name: v.name, at: Number(v.at) || 0 };
    if (Object.keys(parents).length) world.parents = parents; else delete world.parents;
    blocksFrom(w);
  }
  // (as read: saved again only when it changes; one that couldn't be read is written anew from what the room has)
  roomSaid = from === ROOM && room.ok ? JSON.stringify(roomPart(world), null, 2) + "\n" : "";
  if (from !== ROOM) await saveWorld();                  // (the first time: the two files made; world.json left be)
  return world;
}
export function getWorld(): World { return world; }
/** blocks' looks and names, as room.json has them (a look kept by session key before, in state.json, is dropped) */
function blocksFrom(r: any) {
  const b = cleanBlocks(r.blocks); if (b) world.blocks = b; else delete world.blocks;
  const n = cleanRenamed(r.renamed); if (n) world.renamed = n; else delete world.renamed;
  const l = cleanLook(r.main?.look); if (l) world.main.look = l; else delete world.main.look;
  delete (world as any).looks;
}

/** what of the room the person made (room.json), and what changes as they work (state.json) */
function roomPart(w: World) {
  return { version: w.version, main: { name: w.main.name, cwd: w.main.cwd, autostart: w.main.autostart, ...(w.main.agent && w.main.agent !== "claude" ? { agent: w.main.agent } : {}), ...(w.main.model ? { model: w.main.model } : {}), ...(w.main.was?.length ? { was: w.main.was } : {}), ...(w.main.look ? { look: w.main.look } : {}) }, room: w.room, me: w.me,
    ...(w.blocks && Object.keys(w.blocks).length ? { blocks: w.blocks } : {}), ...(w.renamed && Object.keys(w.renamed).length ? { renamed: w.renamed } : {}), ...(w.runs && Object.keys(w.runs).length ? { runs: w.runs } : {}), ...(w.dress ? { dress: w.dress } : {}), ...(w.interior ? { interior: w.interior } : {}), ...(w.setup ? { setup: w.setup } : {}) };
}
function statePart(w: World) {
  return { ...(w.loop ? { loop: w.loop } : {}), placed: w.placed, ...(w.arrivals && Object.keys(w.arrivals).length ? { arrivals: w.arrivals } : {}), ...(Number.isFinite(w.sleepFrom) ? { sleepFrom: w.sleepFrom } : {}), ...(w.held?.length ? { held: w.held } : {}), ...(w.doing ? { doing: w.doing } : {}), ...(w.posed?.length ? { posed: w.posed, posedN: w.posedN } : w.posedN ? { posedN: w.posedN } : {}), ...(w.shown ? { shown: w.shown } : {}), ...(w.shownLog?.length ? { shownLog: w.shownLog } : {}), ...(w.playground ? { playground: w.playground } : {}), ...(w.projectFor && Object.keys(w.projectFor).length ? { projectFor: w.projectFor } : {}), ...(w.board ? { board: w.board } : {}), ...(w.main.last ? { mainLast: w.main.last } : {}), ...(w.main.lastOf && Object.keys(w.main.lastOf).length ? { mainLastOf: w.main.lastOf } : {}), ...(w.parents && Object.keys(w.parents).length ? { parents: w.parents } : {}) };
}
let roomSaid = "", stateSaid = "";
let onRoom: (message: string) => Promise<void> | void = () => {};
/** what to do when the room (room.json) changes: commit it, with what changed (server/home.ts). Waited for before the
 *  next save writes, so each commit holds exactly the change its message names */
export function onRoomChange(f: (message: string) => Promise<void> | void) { onRoom = f; }

let saving = Promise.resolve();
const put = writeSafeAsync;
export function saveWorld(): Promise<void> {
  saving = saving.then(async () => {
    const r = JSON.stringify(roomPart(world), null, 2) + "\n", st = JSON.stringify(statePart(world), null, 2) + "\n";
    if (st !== stateSaid) { await put(STATE, st); stateSaid = st; }
    if (r !== roomSaid) {
      const before = roomSaid ? JSON.parse(roomSaid) : null;
      await put(ROOM, r); roomSaid = r;
      await onRoom(before ? whatChanged(before, JSON.parse(r)) : "The room");
    }
  }).catch((e) => console.error("wohn: couldn't save the room:", e));
  return saving;
}

/** a change to the room, in a few plain words: "Walls: Sage", "Look: The Study", "Door: closed", "Motto: …" */
export function whatChanged(a: any, b: any): string {
  const out: string[] = [];
  const da = a.dress ?? {}, db = b.dress ?? {};
  const slots = SLOTS.filter((k) => da[k] !== db[k] && db[k] !== undefined);
  const look = b.dress && LOOK_IDS.find((id) => isLook(b.dress, id));
  if (slots.length > 3 && look) out.push(`Look: ${(LOOK_NAMES as Record<string, string>)[look] ?? look}`);
  else for (const k of slots) { const n = SLOT_NAMES[k].replace(/^The /, ""); out.push(`${n[0].toUpperCase()}${n.slice(1)}: ${choiceName(k, db[k])}`); }
  const ra = a.room ?? {}, rb = b.room ?? {};
  if (ra.city !== rb.city || ra.place?.id !== rb.place?.id) out.push(`City: ${rb.place?.name ?? rb.city ?? "none"}`);
  if (ra.sky !== rb.sky) out.push(`Sky: ${rb.sky}`);
  if (ra.door !== rb.door) out.push(`Door: ${rb.door}`);
  if (JSON.stringify(ra.spike ?? null) !== JSON.stringify(rb.spike ?? null)) out.push(rb.spike ? "Spike moved" : "Spike: where it likes");
  if (ra.motto !== rb.motto) out.push(`Motto: “${String(rb.motto ?? "").replace(/\n/g, " ").slice(0, 60)}”`);
  if (JSON.stringify(a.me?.look) !== JSON.stringify(b.me?.look)) out.push("Your look");
  if (a.me?.name !== b.me?.name) out.push(`Your name: ${b.me?.name}`);
  if (a.main?.name !== b.main?.name) out.push(`The room's agent's name: ${b.main?.name}`);
  if (JSON.stringify(a.main?.look) !== JSON.stringify(b.main?.look)) out.push(`Block: ${b.main?.name} ${lookWords(b.main?.look)}`);
  const { look: _la, name: _na, ...ma } = a.main ?? {}, { look: _lb, name: _nb, ...mb } = b.main ?? {};
  if (a.main?.name === b.main?.name && JSON.stringify(ma) !== JSON.stringify(mb)) out.push("The room's agent's setup");
  // blocks' names and looks (FUN-218): "Name: lk-b → tea", "Block: my-app plum, N"
  const na = a.renamed ?? {}, nb = b.renamed ?? {}, ba = { ...(a.blocks ?? {}) }, bb = b.blocks ?? {};
  for (const [o, n] of Object.entries(nb) as [string, string][]) {
    if (na[o] === n) continue;
    const from = na[o] ?? o;                            // (renamed again: from the name it had)
    if (Object.values(na).includes(n) || from === n) continue;
    out.push(`Name: ${from} → ${n}`);
    if (ba[from] && !ba[n]) { ba[n] = ba[from]; delete ba[from]; }   // (its look went with it: no change of look)
  }
  for (const k of new Set([...Object.keys(ba), ...Object.keys(bb)]))
    if (JSON.stringify(ba[k]) !== JSON.stringify(bb[k])) out.push(`Block: ${k} ${lookWords(bb[k])}`);
  // the room itself (FUN-211): its size, its windows, where its working things stand
  const ia = cleanInterior(a.interior), ib = cleanInterior(b.interior);
  if (ia.width !== ib.width || ia.height !== ib.height || ia.back !== ib.back) out.push(`The room: ${ib.width} m across, ${ib.height} m high, the back wall ${ib.back} m behind you`);
  const wa = ia.windows, wb = ib.windows, gone = (["front", "left", "right"] as const).filter((k) => wa[k] !== wb[k]);
  if (gone.length) out.push(`Windows: ${gone.map((k) => `${wb[k] ? "a" : "no"} ${k} window`).join(", ")}`);
  const moved = (Object.keys(ib.anchors) as (keyof Interior["anchors"])[]).filter((k) => JSON.stringify(ia.anchors[k]) !== JSON.stringify(ib.anchors[k]));
  if (moved.length) out.push(`Moved: the ${moved.join(", the ")}`);
  // the setup (FUN-212): the board's source, the keys
  const sa = cleanSetup(a.setup), sb = cleanSetup(b.setup);
  if (JSON.stringify(sa.board) !== JSON.stringify(sb.board)) { const x = sb.board as any; out.push(`Board: ${x.source === "none" ? "none" : x.source === "posted" ? "as the main session posts it" : x.source === "file" ? `from ${x.file}` : x.source === "github" ? `from GitHub ${x.repo}` : `from Linear ${x.project}`}`); }
  const keysNow = (s: Setup) => (Object.keys(KEYS_DEFAULT) as KeyAction[]).map((k) => `${k}:${s.keys[k] ?? KEYS_DEFAULT[k]}`).join();
  if ((sa.playground ?? "") !== (sb.playground ?? "")) out.push(`Playground: ${sb.playground ?? "Wohn's own"}`);
  if ((a.main?.model ?? "") !== (b.main?.model ?? "")) out.push(`The room's agent's model: ${b.main?.model ?? "its default"}`);
  if (keysNow(sa) !== keysNow(sb)) out.push(`Keys: ${(Object.keys(KEYS_DEFAULT) as KeyAction[]).filter((k) => (sa.keys[k] ?? KEYS_DEFAULT[k]) !== (sb.keys[k] ?? KEYS_DEFAULT[k])).map((k) => `${sb.keys[k] ?? KEYS_DEFAULT[k]} for ${k}`).join(", ")}`);
  return out.join("; ") || "The room";
}

// the desk top, in the room's coordinates (see web/src/scene/room.ts): x across, z away from you
export const DESK = { x0: -0.78, x1: 0.78, z0: -0.92, z1: -0.2 };
export const clampToDesk = (p: Place): Place => ({
  x: Math.round(Math.min(DESK.x1, Math.max(DESK.x0, p.x)) * 1000) / 1000,
  z: Math.round(Math.min(DESK.z1, Math.max(DESK.z0, p.z)) * 1000) / 1000,
});

/** on the desk at p, or in the tray (null). Either way it has arrived: placed, or left in the tray (FUN-279) */
export function place(key: string, p: Place | null) {
  if (p) world.placed[key] = clampToDesk(p);
  else delete world.placed[key];
  if (world.arrivals?.[key]) { delete world.arrivals[key]; if (!Object.keys(world.arrivals).length) delete world.arrivals; }
  return saveWorld();
}
/** a new session comes to the tray's edge, for the person to place (FUN-279); a spot suggested for one there */
export function arrive(key: string, suggest?: Place) {
  if (world.placed[key]) return saveWorld();
  (world.arrivals ??= {})[key] = { at: world.arrivals?.[key]?.at ?? Date.now(), ...(suggest ? { suggest: clampToDesk(suggest) } : world.arrivals?.[key]?.suggest ? { suggest: world.arrivals[key].suggest } : {}) };
  return saveWorld();
}

// A free spot: the first point on a loose grid over the desk that is clear of everything already there, the desk lamp
// (its base, and a task lamp's shade out over the desk: FUN-195) and your keyboard (web/src/desk.ts); else the nearest
// clear place to a point in the middle
export function freeSpot(taken: Disc[], lamp: string, r = blockR(false)): Place {
  const xs = [-0.45, -0.25, -0.05, 0.15, 0.35, -0.6, 0.55, 0.7, -0.72];
  const zs = [-0.68, -0.5, -0.84, -0.36];
  for (const z of zs) for (const x of xs) {
    if (x > 0.3 && z > -0.42) continue;                      // the main session's corner, by your right hand
    if (taken.every((t) => Math.hypot(t.x - x, t.z - z) > Math.max(0.16, t.r + r)) && clear({ x, z }, r, [], lamp)) return { x, z };
  }
  return settle({ x: (Math.random() - 0.5) * 1.2, z: -0.6 + (Math.random() - 0.5) * 0.4 }, r, taken, lamp);
}

/** room.json edited by hand (the main session, the person): the room as it says now, if it's changed; what changed, or
 *  null (FUN-211). It's read as a whole, as at the start; what isn't in it (where blocks sit) stays as it is */
export async function reloadRoom(): Promise<string | null> {
  let text = "";
  try { text = await Bun.file(ROOM).text(); } catch { return null; }
  if (!text.trim() || text === roomSaid) return null;
  // (one that doesn't read now: moved aside and told, FUN-278, and the room's own written back, so a change can't lose it)
  const read = readJson(ROOM);
  if (!read.ok) {
    if (!read.missing) { roomSaid = JSON.stringify(roomPart(world), null, 2) + "\n"; await put(ROOM, roomSaid); }
    return null;
  }
  const r: any = read.value;
  const before = roomSaid ? JSON.parse(roomSaid) : null;
  if (r.room) world.room = { ...world.room, ...r.room };
  if (r.me) world.me = { ...world.me, ...r.me };
  if (r.main) world.main = { ...world.main, name: cleanName(r.main.name) ?? world.main.name, cwd: r.main.cwd ?? world.main.cwd, autostart: r.main.autostart ?? world.main.autostart, ...(Array.isArray(r.main.was) ? { was: r.main.was.filter((x: unknown) => typeof x === "string").slice(0, 5) } : {}) };
  const d = cleanDesign(r.dress); if (d) world.dress = d; else delete world.dress;
  if (r.interior) world.interior = cleanInterior(r.interior); else delete world.interior;
  if (r.setup) world.setup = cleanSetup(r.setup); else delete world.setup;
  blocksFrom(r);
  roomSaid = JSON.stringify(roomPart(world), null, 2) + "\n";
  if (roomSaid !== text) await put(ROOM, roomSaid);     // (written back as Wohn keeps it: what was out of range, kept in it)
  return before ? whatChanged(before, JSON.parse(roomSaid)) : "The room";
}
export const interiorNow = () => world.interior ?? BUILT_IN;
export const setupNow = () => world.setup ?? cleanSetup(null);

/** a name for the room's agent (FUN-217): one line, 1 to 40 characters, or null */
export function cleanName(n: unknown): string | null {
  if (typeof n !== "string") return null;
  const t = n.replace(/\s+/g, " ").trim();
  return t && t.length <= 40 ? t : null;
}
