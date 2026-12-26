// Wohn's local server. `bun run start` builds the page and serves it here; `bun run dev` serves only the API, for Vite.
//
//   GET  /api/room                 the whole room: sessions (with their places), the room's settings, the main session
//   WS   /api/events               the same, pushed whenever anything changes
//   POST /api/place {key, x, z}    put a session on the desk (or {key, tray: true} to send it back to the tray)
//   POST /api/room {city?, place?, sky?, door?, motto?, look?}   (place: a GeoNames city, kept whole; sky: now|day|evening)   (look: how you look, web/src/figure/protocol.ts Fig)
//   POST /api/say {key, text, pictures?}   → {from, how}; read replies with /api/said?from=
//   GET  /api/said?key=[&before=][&limit=]  what was said, a page going back from byte `before` (default the end):
//                                  {items, queue, older, next, status, waitingFor?, pending}; `older` pages back further
//   GET  /api/said?key=&from=      the live tail after byte `from`: {items, queue, next, more, errors, restart?, status, …}
//   GET  /api/picture?key=&at=&i=  a picture from a transcript (the i-th of the prompt at byte `at`); ?file= one Wohn saved
//                                 ?path= one a tool step read or a reply named, as the chat showed it (FUN-256)
//   POST /api/new {name, cwd, prompt?}     start a background session: {ok, out}; in a folder Claude Code hasn't trusted,
//                                  {ok, trust: id}: the question waits in the room as a slip (FUN-180, server/trust.ts)
//   GET  /api/trust?id=            what became of it: {state: asking|starting|started|declined|failed, out}
//   POST /api/trust {id, yes}      the person's answer, from the slip (only the room's page sends it)
//   WS   /api/pty?key=&cols=&rows=  a real terminal on a background session (`claude attach`); closing it detaches
//   POST /api/main/start           start Wohn's main session if it's off, carrying on its last conversation
//   GET  /api/view                 what you're looking at, from the page you're at: the camera, the blocks and things in
//                                  view, the block you face, what's open (web/src/sight.ts); {view: null} with no page open
//   GET  /api/see                  a picture of your view, rendered by that page and saved in ~/.wohn/pictures: {path, view}
//   (a waiting session in the room carries `ask`: what it waits on, short, for its slip; server/sessions.ts Ask)
//   GET  /api/ask?key=             a background session's dialog, read from its screen: {dialog: {title, choices, multi} | null}
//   POST /api/answer {key, n, label, text?} | {key, picks: [{n, label}], text?}   answer it: one choice (one key), one with words typed in its row, or several ticked then Submit; checked against its screen: {ok, error?, next?}
//   GET  /api/dress                how the room is dressed (FUN-176): {design, kit, looks}, every part and choice named
//   POST /api/dress {look?, <part>: <choice>…}   dress it: a ready-made look to start from, then parts; → {design, bad}
//   POST /api/doing {session?, text?, waiting?, done?}   a session's line of what it's doing, over its block (FUN-181);
//                                  session: the main one if not given; done: clear it. → {ok, session}
//   GET  /api/now?key=             what a session is doing now, for the card when you point at its block (FUN-184):
//                                  {status, step: {who, text, at}, turn, last, doing, cwd, agent, agentName, can, ask}
//   GET  /api/shelf                the apps and projects on the shelf (FUN-189); POST {add: folder, name?, about?} | {remove}
//   GET  /api/shelf/icon?id=       one's icon, found in its folder (server/shelf.ts)
//   GET  /api/shelf/folders        the folders in ~/Workspace/Projects not on it yet, for its + (FUN-192)
//   GET  /api/book-isbn?isbn= · /api/book-cover?title=&author= · /api/cover/<n>   Open Library, through here (server/books.ts)
//   POST /api/books {add: {isbn?, title, author?, line?, link?}} | {remove}   the books on the shelf (FUN-192)
//   /api/ink…                      the whiteboard on its stand (FUN-161): its lines and notes, `wohn ink`, `wohn note` (server/ink.ts)
import { mark } from "./held.ts";
import { freshProcesses } from "./procs.ts";
import { running, newLoop, loopText, handoverText, type Loop, type Leg } from "./loop.ts";
import { listSessions, endedSessions, retiredSessions, transcriptEnd, hasTalk, lastCwd, carriedFrom, readPage, readTail, NoTranscript, activeAt, pending, picture, saveVideo, say, sayFiles, savePictures, startBackground, stopBackground, askOf, dialog, dismiss, answer, answerTyped, answerMany, type Session, type Ended, type Ask, paneOfSession, askTrust, answerTrust, trustState, trustsNow, untrusted, watched, stepStatusLines, statusLineOf, defaultAgent, agentFor, agentOf, reachFor, agents, agentProblems } from "./sessions.ts";
import { mdPage } from "./mdpage.ts";
import { startUpload, uploadAt, putPiece } from "./uploads.ts";
import { resolve as resolvePath, join as joinPath } from "node:path";
import { loadWorld, getWorld, place, arrive, freeSpot, saveWorld, cleanPlace, cleanDoing, onRoomChange, reloadRoom, interiorNow, setupNow, whatChanged, cleanName, cleanLook, WOHN_HOME, shownById, type Place, type Card, type Shown, type Held } from "./world.ts";
import { keepsAsleep, FIRST_LOOK_BACK_MS } from "./sleepers.ts";
import { homedir, tmpdir } from "node:os";
import { cleanInterior, layout } from "../web/src/interior.ts";
import { hear, keyFile, canHear, MAX_BYTES, speak, readerId, READERS } from "./voice.ts";
import { lookForFirstLine } from "./agents/claude/firstline.ts";
import { speakableText, speechLanguage, firstPartEnd, SPOKEN_NOTE, unSpoken, LEAD_PART } from "./speakable.ts";
/** what's been asked to be read aloud, by id (FUN-333): the last 64 */
const toRead = new Map<string, { text: string; language: "en" | "zh" }>();
import { cleanSetup, cleanFrom, cleanLanguages, KEYS_DEFAULT, type KeyAction } from "../web/src/setup.ts";
import { readFileSync, existsSync as exists } from "node:fs";
import { ensureHome, watchHome, commit, history, undo, homeNow } from "./home.ts";
import { partsNow, partJs, partState, partName, own, unown, ownedState, builtinDiff } from "./parts.ts";
import { ensureMain, startMain, boardLine, writeBrief, mainAgent, copyClaudeMemory, MEMORY, UNTRUSTED, FIRST_WORDS } from "./mainSession.ts";
import { memoryDir } from "./agents/claude/room-agent.ts";
import { cleanFig } from "../web/src/figure/protocol.ts";
import { blockR, DESK } from "../web/src/desk.ts";
import { designOf, dress, KIT, SLOTS, SLOT_NAMES, choiceName, LOOK_IDS, LOOK_NAMES, isLook } from "../web/src/design.ts";
import { loadInk, inkRoute, inkAll, onInkChange } from "./ink.ts";
import { mkdirSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { buildNow, newsSince } from "./build.ts";
import { stepSites, sitesFor } from "./sites.ts";
import { projectOf, niceName, type Project } from "./projects.ts";
import { makeGuard } from "./guard.ts";
import { onBadFile } from "./store.ts";
import { guessFrom, seenIn } from "./workproject.ts";
import { playOpen, playMessage, playClose, type PlayWs } from "./play.ts";
import { withPictures, pictureAt } from "./inline.ts";
import { playgroundNow, refreshPlayground, cloneDir, cloneUrl, gameDir, freePort, git, PLAYGROUND_DEFAULT, type PlayEntry } from "./playground.ts";
import { topicsNow, topicShow, topicNew, topicChange, knownProjects, TOPICS_DIR, type TopicOp } from "./topics.ts";
import { withRefs, type Referable } from "./refs.ts";
import { shelfNow, shelfIcon, folderIcon, iconFile, shelfAdd, shelfRemove, shelfFolders, shelfRoot, keepShelf } from "./shelf.ts";
import { booksNow, bookAdd, bookRemove, byIsbn, coverByTitle, coverFile } from "./books.ts";

const port = Number(process.env.WOHN_PORT ?? 5180);
const dev = process.argv.includes("--dev");
let serverUp = false;                              // (set once it serves: what's told before goes out with the first room)
// (who may talk to it, FUN-277: one check ahead of every route and upgrade, server/guard.ts)
const guard = makeGuard({ port, ...(dev ? { vitePort: Number(process.env.WOHN_VITE_PORT ?? 5173) } : {}),
  extra: (process.env.WOHN_HOSTS ?? "").split(",").filter(Boolean) });
const dist = process.env.WOHN_DIST ?? `${import.meta.dir}/../web/dist`;   // (WOHN_DIST: another build, for a test room)

await loadWorld();
// (a file of the room that couldn't be read, FUN-278: moved aside by store.ts; the person told with a slip, the file on it.
// Set after the room is loaded: the ones found while loading wait for it. publish, once the server is up)
onBadFile((b) => {
  const w = getWorld(), id = crypto.randomUUID().slice(0, 8), name = b.movedTo.split("/").pop() || "file";
  const x: Shown = { id, url: `/api/shown/file/${id}/${encodeURIComponent(name)}`, file: b.movedTo, from: "Wohn", at: b.at,
    title: `${b.file.split("/").pop()} couldn't be read, so the room went on without it. It's kept as ${name}` };
  w.shown = [...(w.shown ?? []), x].slice(-12); w.shownLog = [...(w.shownLog ?? []), x].slice(-300);
  void saveWorld(); if (serverUp) publish(true);
});
// the room's folder kept in git (FUN-208): made a repository the first time, then each change to the room a commit
await ensureHome();
knownProjects(() => [...sessions, ...asleep].map((s) => projectFor(s)?.name ?? "").filter(Boolean));   // (topics name them so: FUN-228)
if (keepShelf()) await commit("Shelf: as it was", ["shelf.json"]);
onRoomChange((m) => commit(m, ["room.json"], { fold: 10_000, describe: (a, b) => whatChanged(JSON.parse(a), JSON.parse(b)) }));   // (the same part picked again within 10 s: one change)
watchHome(async () => { const m = await reloadRoom(); if (m) { await commit(m, ["room.json"]); publish(true); } });   // (room.json edited by hand: FUN-211)
await loadInk();

// ---------- the sessions, polled ----------
let sessions: Session[] = [];
let asks = new Map<string, Ask>();                     // what each waiting session waits on, for its slip
let mainNote: string | null = null;
let build: string | null = null;                       // the page's build that's out now (FUN-166: older pages offer a reload)
const MAIN_SPOT: Place = { x: 0.52, z: -0.31 };      // by your right hand
// The room's agent (the main session) is the one in its own folder, whatever it was started as: so a rename (FUN-217)
// keeps its block, place, chat and doing line, and it shows by the name the person gave it
const sameDir = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");
// (FUN-247: and of the agent the person chose for it; another agent's conversations in its folder are hidden, not it)
const inMainFolder = (s: { cwd: string }) => sameDir(s.cwd, getWorld().main.cwd);
const inMain = (s: { cwd: string; key?: string }) => inMainFolder(s) && (!s.key || agentOf({ key: s.key }).id === mainAgent().id);
/** the room's agent as it runs now (one already under its new name first, while a rename restarts it) */
/** a session's name as the room shows it: the agent's is the one the person gave it */
const nameOf = (s: { name: string; cwd: string }) => (inMain(s) ? getWorld().main.name : s.name);
const mainNow = () => sessions.filter((s) => s.kind !== "interactive" && inMain(s)).sort((a, b) => +(b.name === getWorld().main.name) - +(a.name === getWorld().main.name))[0] ?? null;

/** renamed sessions between their two selves (gone once the new one has its block, or after a minute) */
function between() {
  for (const [k, v] of inBetween) if (movedTo.has(k) || Date.now() - v.at > 60_000) inBetween.delete(k);
  return [...inBetween.values()].filter((v) => !sessions.some((x) => x.key === v.s.key)).map((v) => v.s);
}
/** a block's own look (FUN-218): the room's agent's in main, a working session's by its name (room.json) */
function lookOf(s: Session, name = s.name) { const w = getWorld(); return inMain(s) ? w.main.look : w.blocks?.[name]; }
// ---------- who started whom (FUN-229: "can we have a better sense of which is sub sessions?") ----------
// Known only where Wohn starts it: `wohn new` from inside a session says whose shell it ran in (CLAUDE_CODE_SESSION_ID),
// and the child, once it shows, is recorded under its line; `wohn parent` sets or clears one by hand. Claude Code's
// own --bg and a Rex pane carry nothing of who asked (docs/46).
const pendingParents = new Map<string, { of: string; name: string; at: number }>();   // by the new session's name
function adoptChildren() {
  if (!pendingParents.size) return;
  const w = getWorld();
  for (const [name, v] of pendingParents) {
    if (Date.now() - v.at > 15 * 60_000) { pendingParents.delete(name); continue; }
    const s = sessions.find((x) => x.name === name && !inMain(x));
    if (!s) continue;
    (w.parents ??= {})[lineOf(s)] = v; pendingParents.delete(name); saveWorld();
  }
}
/** a session's parent as the room shows it: the key of the session it is now (if it's in the room), and its name */
function parentOf(s: Session, all: Session[], main: Session | null): { key?: string; name: string } | undefined {
  const v = getWorld().parents?.[lineOf(s)];
  if (!v) return undefined;
  const p = v.of === "\u0000main" ? main : all.find((x) => x !== s && !inMain(x) && lineOf(x) === v.of);
  return p ? { key: p.key, name: p === main ? getWorld().main.name : renames.get(p.key) ?? p.name } : { name: v.name };
}
/** what a session's project runs, to play from the room (FUN-241) */
// (its own folder first: a game in the Playground is a folder of one repo, each with its own run, FUN-262)
const runOf = (s: { cwd: string }) => { const r = getWorld().runs, f = projectOf(s.cwd)?.folder; return r?.[s.cwd] || (f && r?.[f]) || null; };
/** a line typed to it goes onto its screen, where a dialog would take it as the answer (Claude Code's background ones) */
const typedOnScreen = (s: Session) => { const c = agentFor(s).can; return c.say === "typed" && c.answer === "screen"; };
/** a session as the page gets it: without kind, which is the agent's own (the page reads can) */
const noKind = <T extends { kind?: unknown }>({ kind: _k, ...rest }: T) => rest;
/** the sessions waiting at the tray's edge (FUN-279), oldest first, each with the spot the room suggests for it: an
 *  agent's (`wohn place`), else a free one clear of the blocks and of the spots suggested for the ones before it */
function arrivalsNow(list: Session[], main: Session | null): Map<string, { at: number; suggest: Place; by?: "agent" }> {
  const w = getWorld(), out = new Map<string, { at: number; suggest: Place; by?: "agent" }>();
  if (!w.arrivals) return out;
  const taken = list.filter((s) => w.placed[s.key] || s === main).map((s) => ({ ...(w.placed[s.key] ?? MAIN_SPOT), r: blockR(s === main) }));
  for (const [k, a] of Object.entries(w.arrivals).sort((x, y) => x[1].at - y[1].at)) {
    if (!list.some((s) => s.key === k)) continue;
    const suggest = a.suggest ?? freeSpot(taken, designOf(w.dress).lamp, blockR(false));
    taken.push({ ...suggest, r: blockR(false) });
    out.set(k, { at: a.at, suggest, ...(a.suggest ? { by: "agent" as const } : {}) });
  }
  return out;
}
function room() {
  const w = getWorld();
  const main = mainNow() ?? asleep.find(inMain) ?? null;
  adoptChildren();
  const everyone = [...sessions, ...asleep];
  const arriving = arrivalsNow(everyone, main);
  return {
    sessions: [...sessions, ...asleep, ...between()].filter((s) => s === main || !inMainFolder(s)).map((s) => noKind({
      ...s,
      ...agentFor(s),                     // (its agent, and what Wohn can do with it: the page reads that, not kind; docs/48 §4)
      ...(s === main ? { name: w.main.name } : renames.has(s.key) ? { name: renames.get(s.key)! } : {}),   // (renamed: its new name at once)
      ...(asks.has(s.key) ? { ask: asks.get(s.key) } : {}),
      ...(statusLineOf(s.key) ? { statusline: statusLineOf(s.key) } : {}),
      ...(sitesFor(s.cwd).length ? { sites: sitesFor(s.cwd) } : {}),    // (what it hosts: FUN-222)
      ...(s !== main && projectFor(s) ? { project: projectFor(s)! } : {}),
      ...(s !== main && getWorld().projectFor?.[lineOf(s)] === "none" ? { projectNone: true } : {}),   // (set to none by the person: FUN-274)
      // (the projects its work went into, for the person to pick from when setting it: FUN-274)
      ...(s !== main && workGuess.get(s.key)?.seen.length ? { projectsSeen: workGuess.get(s.key)!.seen.map((f) => projectOf(f)).filter((x): x is Project => !!x) } : {}),   // (its project, but the room's agent's: FUN-225; from its work, FUN-274)
      ...(w.doing?.[s.key] ? { doing: w.doing[s.key] } : {}),
      ...(posedOf(s.key).length ? { posed: posedOf(s.key).map(({ key: _k, ...q }) => q) } : {}),   // (what it asks with `wohn ask`)
      ...(lookOf(s, s === main ? w.main.name : renames.get(s.key) ?? s.name) ? { look: lookOf(s, s === main ? w.main.name : renames.get(s.key) ?? s.name) } : {}),
      main: s === main,
      ...(s !== main && parentOf(s, everyone, main) ? { parent: parentOf(s, everyone, main) } : {}),   // (who started it: FUN-229)
      ...(runOf(s) ? { run: runOf(s) } : {}),                     // (what its project runs: FUN-241)
      // (its model, and whether it can be switched from its window now: FUN-265)
      ...(() => { const m = agentOf(s).models, now = m?.now(s); return now ? { model: { ...now, can: !!m?.can(s), ...(m?.byRestart ? { restart: true } : {}) } } : {}; })(),
      place: w.placed[s.key] ?? (s === main ? MAIN_SPOT : null),
      ...(arriving.has(s.key) ? { arriving: arriving.get(s.key) } : {}),   // (new, at the tray's edge for the person to place: FUN-279)
      ...(!w.placed[s.key] && s !== main ? { active: activeAt(s) ?? undefined } : {}),   // (in the tray: when it last did anything, FUN-229)
      ...(sleep.has(s.key) ? { asleep: sleep.get(s.key) } : inBetween.has(s.key) ? { asleep: { since: inBetween.get(s.key)!.at, why: inBetween.get(s.key)!.why, waking: true, ...(inBetween.get(s.key)!.to ? { to: inBetween.get(s.key)!.to } : {}) } } : {}),
      ...(wasOf(s, s === main) ? { was: wasOf(s, s === main) } : {}),
    })),
    ...(agentProblems().length ? { problems: agentProblems() } : {}),   // (a Pi relay left without its Pi…: said once by the page)
    room: w.room,
    me: w.me,
    shown: (w.shown ?? []).map(({ file: _f, ...x }) => x),
    // (what's held for a sleeper, and what of it wasn't sent and why: shown where it was sent, FUN-299)
    ...(w.held?.length ? { held: w.held.map(({ line: _l, pics, ...h }) => ({ ...h, pics: pics.map((x) => x.split("/").pop()!) })) } : {}),
    board: boardNow(),                                   // (from where the setup says: FUN-212)
    setup: (({ voice: _v, ...s }) => s)(setupNow()),     // (the key file's path stays here: FUN-332)
    ...(canHear(keyFile(setupNow().voice)) ? { voice: true } : {}),   // (the room can hear: the page learns only that)
    dress: designOf(w.dress),
    trusts: trustsNow().map((t) => (trustBy.has(t.id) ? { ...t, by: trustBy.get(t.id) } : t)),   // (by: the session whose `wohn new` asks it: FUN-264)
    shelf: shelfNow(),
    // (things to try, FUN-262: tried, once Try gave one its run in the room)
    playground: (() => { const p = playgroundNow(); return { ...p, entries: p.entries.map((e) => ({ ...e, tried: !!e.path && !!w.runs?.[e.path] })) }; })(),
    books: booksNow(),
    topics: topicsNow(),                                 // (the open ones, newest change first: FUN-228)
    build,
    parts: partsNow(),
    interior: interiorNow(),                             // (FUN-211: a page built with another reloads)
    interiorNotes: layout(interiorNow()).notes,          // (where things ended up, clear of each other, when not where asked)                                   // (the person's own parts, each with when it was saved: FUN-209)
    main: { name: w.main.name, key: main?.key ?? null, note: main || (mainAsk && trustsNow().length) ? null : mainNote ?? `${w.main.name} (the room's agent) is off.`, off: !main,   /* (while its folder's slip asks: that slip, nothing besides) */ ...(main?.status === "asleep" ? { asleep: true } : {}) },
    home: WOHN_HOME,
  };
}
// ---------- what sessions ask with `wohn ask` (docs/45-wohn-ask.md) ----------
// A session asks and carries on; the room shows the question (a slip, its block waiting on you); the person's answer
// goes to it as a line, as anything said to it does. Kept in state.json until answered or taken back.
const posedOf = (key: string) => (getWorld().posed ?? []).filter((q) => q.key === key);
function unpose(id: string) {
  const w = getWorld();
  w.posed = (w.posed ?? []).filter((q) => q.id !== id);
  if (!w.posed.length) delete w.posed;
}
/** a line to a session: typed in (or sent), or held until it's woken (FUN-206), as /api/say does */
async function sayOrHold(s: Session, text: string, pictures?: { type: string; data: string }[]) {
  if (s.status === "asleep") {
    // (kept in the room's state, its pictures saved: it outlasts a restart, and goes in once: FUN-299)
    const w = getWorld(), id = `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    w.held = [...(w.held ?? []), { id, key: s.key, line: lineOf(s), text, pics: await savePictures(pictures), at: Date.now(), state: "held" }];
    await saveWorld(); publish();
    wakeForHeld(s);
    return { from: -1, how: "held" as const, held: id };
  }
  return say(s, text, pictures);
}
// ---------- what's held for a sleeper (FUN-299) ----------
// Held until it's up, then typed in once. If it doesn't wake, or the line doesn't go in, it isn't lost without a word:
// it's marked not sent, with why, and the page shows it where it was sent, with Try again (or × to take it back).
const heldOf = (line: string) => (getWorld().held ?? []).filter((h) => h.line === line);
const heldTried = new Map<string, number>();            // by line: when a wake for what's held was last asked for
async function failHeld(line: string, why: string) {
  why = why.replace(/:\s*Error:\s*/i, ": ").trim();     // (the CLI's own "Error:" said once is enough)
  let n = 0;
  for (const h of heldOf(line)) if (h.state === "held") { h.state = "failed"; h.why = why; n++; }
  if (n) { console.error(`wohn: held for ${line.split("\u0000")[0] || "the room's agent"}: not sent: ${why}`); await saveWorld(); publish(); }
}
/** wake it for what's held: a wake that says why it didn't, or throws, marks what's held not sent, with that why */
function wakeForHeld(s: Session) {
  const line = lineOf(s);
  heldTried.set(line, Date.now());
  wake(s).then((note) => { if (note) return failHeld(line, note); })
    .catch((e) => failHeld(line, `It didn't wake: ${(e as Error)?.message ?? e}`));
}
let lastSent = "";
function publish(force = false) {
  const text = JSON.stringify({ type: "room", ...room() });
  if (!force && text === lastSent) return;
  lastSent = text;
  server.publish("events", text);
}
// (one poll at a time: on a busy Mac one can take longer than the 1.5 s between them, and they piled up, each with its
// own listing and ps: FUN-369)
let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try { await pollOnce(); } finally { polling = false; }
}
async function pollOnce() {
  try {
    mark("poll: listing the sessions");
    const list = await listSessions();
    mark("poll: what waiting ones ask");
    // what each waiting session asks, and whether Wohn can answer it: a background one by attaching, one in a terminal's
    // pane through that terminal (FUN-162: Rex; FUN-242: Herdr)
    const found = await Promise.all(list.filter((s) => s.status === "waiting").map(async (s) => {
      const a = await askOf(s).catch(() => null);
      const reach = await reachFor(agentFor(s).can, async () => !!(await paneOfSession(s).catch(() => null)));
      return [s.key, a && reach ? { ...a, reach } : a] as const;
    }));
    sessions = list;
    asks = new Map(found.filter((x): x is readonly [string, Ask] => !!x[1]));
    mark("poll: carrying on");
    await carryOn();
    renameWhenIdle();
    void stepWatches();
    stepLoop();
    mark("poll: the build");
    build = await buildNow().catch(() => build);
    mark("poll: telling the pages");
    publish();
    mark("poll: status lines, projects, sites");
    // (each one's status line, the person's own command run on it, when its transcript changed: FUN-219)
    void stepStatusLines([...sessions, ...asleep], () => publish());
    void stepWorkProjects();
    void stepSites(() => publish());                     // (the sites they host, once a minute: FUN-222)
  } catch (e) { console.error("wohn: listing sessions failed:", e); return; }
  // remember the main session's conversation, so starting it again carries on from there
  const w = getWorld(), m = mainNow();
  // (each agent's own: going back to one carries its conversation on, FUN-247; last stays Claude's, as before)
  if (m && placeFor) { if (!w.placed[m.key]) w.placed[m.key] = placeFor; placeFor = null; await saveWorld(); }
  if (m && w.main.lastOf?.[mainAgent().id] !== m.key) {
    w.main.lastOf = { ...w.main.lastOf, [mainAgent().id]: m.key };
    if (mainAgent().id === "claude") w.main.last = m.key;
    await saveWorld();
  }
  // a session that's gone takes its doing line with it (FUN-181); an empty list may be a failed listing, so not then
  if (w.doing && sessions.length) {
    const gone = Object.keys(w.doing).filter((k) => !sessions.some((s) => s.key === k) && !sleep.has(k));
    if (gone.length) { for (const k of gone) delete w.doing[k]; if (!Object.keys(w.doing).length) delete w.doing; await saveWorld(); publish(); }
  }
}
// What a session is doing now, from the end of its transcript (FUN-184): its latest step (a tool, or a line it said),
// when the turn it's in began (the last thing said to it), and when anything last happened
async function nowOf(s: Session) {
  const items = (await readPage(s, null, 40).catch(() => null))?.items ?? [];
  let step: { who: string; text: string; at?: string } | null = null, turn: string | null = null, last: string | null = null;
  for (let i = items.length - 1; i >= 0; i--) {
    const x = items[i];
    if (!last && x.at) last = x.at;
    if (x.who === "you" || x.who === "peer") { turn = x.at ?? null; break; }
    if (!step && (x.who === "tool" || x.who === "agent")) step = { who: x.who, text: x.text.slice(0, 600), ...(x.at ? { at: x.at } : {}) };
  }
  const r = room().sessions.find((x) => x.key === s.key);
  return { key: s.key, name: s.name, status: s.status, step, turn, last, doing: r?.doing ?? null, cwd: s.cwd, ...agentFor(s), ask: r?.ask ?? null };
}
// ---------- the board, from where the room's setup says (FUN-212) ----------
// posted (by the main session, from whatever tracker its rules say), Linear or GitHub (the same: the main session fetches
// it and posts it), a plain Markdown file in the room's folder that Wohn reads itself, or none (no board on the wall)
let boardFile = { sig: "", cards: [] as Card[] };
function boardNow() {
  const s = setupNow().board, w = getWorld();
  if (s.source === "none") return null;
  if (s.source !== "file") return w.board ?? null;
  const f = `${WOHN_HOME}/${s.file}`;
  let text = "";
  try { text = exists(f) ? readFileSync(f, "utf8") : ""; } catch {}
  if (text !== boardFile.sig) boardFile = { sig: text, cards: cardsOfMarkdown(text) };
  return { at: Date.now(), cards: boardFile.cards };
}
/** "## Todo / - Paint the shelf / ## Done / - [x] Move the lamp": a column per heading, a card per line in it */
export function cardsOfMarkdown(text: string): Card[] {
  const out: Card[] = [];
  let status = "Todo", n = 0;
  for (const line of text.split("\n")) {
    const h = /^#{1,3}\s+(.+?)\s*$/.exec(line);
    if (h) { status = h[1]; continue; }
    const c = /^\s*[-*]\s+(?:\[([ xX])\]\s+)?(.+?)\s*$/.exec(line);
    if (!c) continue;
    const title = c[2].replace(/\s+/g, " ").slice(0, 160), link = /\((https?:\/\/[^)\s]+)\)/.exec(title)?.[1] ?? "";
    out.push({ id: `#${++n}`, title: title.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1"), status: c[1] && c[1] !== " " ? "Done" : status, url: link, at: Date.now() - n });
  }
  return out;
}

// ---------- asleep, and woken (FUN-206: "we need to be able to handle this behavior sophisticately, as it's can
// be a known behavior") ----------
// Claude Code retires a background session after about an hour idle. A session in the room that went that way is asleep,
// not gone (on the desk, the main one, at the tray's edge, asking something, or in the tray for a week: server/sleepers.ts,
// tray-sleep): its block stays, dimmed, and it wakes (is resumed, `claude --bg -n <name> --resume
// <its id>`, in its folder) when it's wanted: the main one as soon as the room's page opens or comes to the front, any
// of them when it's tapped, talked to, opened. Resuming gives it a new id and a new transcript (carrying the
// conversation on); the block, its place and its doing line go with it, as a session is its name and folder in the
// room. Something said to a sleeper is held, and typed in once it's up.
type Sleep = { since: number; why: string; waking?: boolean };
let asleep: Session[] = [];
const sleep = new Map<string, Sleep>();                // by key: when it went to sleep, and whether it's waking now
const was = new Map<string, string[]>();               // a woken session's key → the keys it had before (newest first)
const movedTo = new Map<string, string>();             // an old key → the session it is now
const waking = new Map<string, Promise<string | null>>();   // by line (name, folder)
const heldFrom = new Map<string, number>();            // a woken session's key → where its transcript was when the held words went in
// (a session's line: its name and folder; a worktree of the project, .claude/worktrees/<name>, counts as the project)
// (the room's agent: its folder is its line, whatever it's called: FUN-217)
const lineOf = (s: { name: string; cwd: string }) => inMain(s) ? "\u0000main" : `${s.name}\u0000${s.cwd.replace(defaultAgent.worktree, "")}`;
async function carryOn() {
  const w = getWorld(), r = retiredSessions(), ended = endedSessions();
  let changed = false;
  const live = sessions.filter((s) => s.kind !== "interactive");   // (the ones Wohn can wake: Claude Code's background ones, Codex on its app-server)
  // a session woken (by Wohn, or by hand): its block, place and doing line move to its new key
  // (and one that was asleep, the tray's too, is linked to it: since sleepers stay in the tray, one that only lay there
  // had none of a place, a doing line, an arrival or a question, so nothing said the two were one, and its window stayed
  // on the old key, "(ended)": FUN-316. Asleep: listed so, or retired by Claude Code and its line's newest that ended)
  const newestEnded = new Map<string, Ended>();
  for (const e of ended) { if (e.state === "failed") continue; const n = newestEnded.get(lineOf(e)); if (!n || e.startedAt > n.startedAt) newestEnded.set(lineOf(e), e); }
  const slept = (e: Ended) => sleep.has(e.key) || (r.has(e.id) && newestEnded.get(lineOf(e))?.key === e.key);
  for (const s of live) {
    const from = renamedFrom.get(lineOf(s));            // (renamed, FUN-218: the session it was, on another line)
    const olds = ended.filter((e) => (lineOf(e) === lineOf(s) || e.key === from) && e.key !== s.key && (w.placed[e.key] || w.doing?.[e.key] || w.arrivals?.[e.key] || posedOf(e.key).length || slept(e)))
      .sort((a, b) => b.startedAt - a.startedAt);
    for (const e of olds) {
      if (w.placed[e.key]) { if (!w.placed[s.key]) w.placed[s.key] = w.placed[e.key]; delete w.placed[e.key]; changed = true; }
      if (w.doing?.[e.key]) { if (!w.doing[s.key]) w.doing[s.key] = w.doing[e.key]; delete w.doing[e.key]; changed = true; }
      // (still waiting to be placed: it waits on under its new key, and never arrives again: FUN-279)
      if (w.arrivals?.[e.key]) { if (!w.arrivals[s.key] && !w.placed[s.key]) w.arrivals[s.key] = w.arrivals[e.key]; delete w.arrivals[e.key]; changed = true; }
      // (its open questions go with it, still waiting for the person: tray-sleep)
      for (const q of w.posed ?? []) if (q.key === e.key) { q.key = s.key; changed = true; }
      movedTo.set(e.key, s.key);
      was.set(s.key, [...new Set([...(was.get(s.key) ?? []), e.key])]);
    }
  }
  for (const [k, v] of movedTo) if (!sessions.some((s) => s.key === v) && movedTo.has(v)) movedTo.set(k, movedTo.get(v)!);
  // asleep: retired, its latest in its line, nothing of its line running now, and kept where it was (server/sleepers.ts:
  // on the desk, the room's agent, waiting at the tray's edge, asking something, or in the tray for a week)
  if (!Number.isFinite(w.sleepFrom)) { w.sleepFrom = Date.now() - FIRST_LOOK_BACK_MS; changed = true; }
  const newest = new Map<string, Ended>();
  // (a wake that failed doesn't count: the session is still asleep, under the id before it)
  for (const e of ended) { if (e.state === "failed") continue; const n = newest.get(lineOf(e)); if (!n || e.startedAt > n.startedAt) newest.set(lineOf(e), e); }
  const next: Session[] = [];
  for (const e of newest.values()) {
    const ret = r.get(e.id);
    if (!ret || live.some((s) => lineOf(s) === lineOf(e))) continue;
    const isMain = inMain(e);
    if (!keepsAsleep({ placed: !!w.placed[e.key], main: isMain, arriving: !!w.arrivals?.[e.key], asking: posedOf(e.key).length > 0, retiredAt: ret.at, sleepFrom: w.sleepFrom!, now: Date.now() })) continue;
    next.push({ key: e.key, id: e.id, pid: 0, name: e.name, cwd: e.cwd, kind: e.kind ?? "background", status: "asleep" });
    sleep.set(e.key, { since: ret.at, why: ret.why, ...(waking.has(lineOf(e)) ? { waking: true } : {}) });
  }
  for (const k of [...sleep.keys()]) if (!next.some((s) => s.key === k)) sleep.delete(k);
  asleep = next;
  // (one that waited at the tray and has ended: gone from the tray, so no longer waiting. A minute's grace for one
  // just started and not listed yet: FUN-279)
  for (const [k, a] of Object.entries(w.arrivals ?? {})) {
    if (Date.now() - a.at < 60_000 || sessions.some((s) => s.key === k) || asleep.some((s) => s.key === k)) continue;
    delete w.arrivals![k]; changed = true;
  }
  if (w.arrivals && !Object.keys(w.arrivals).length) delete w.arrivals;
  if (changed) { await saveWorld(); publish(); }
  // what was said while it slept: typed in once it's up and ready (or after 20 s, ready or not); each marked going in
  // first, so a restart half way never sends it twice; one that doesn't go in is marked not sent, with why (FUN-299)
  for (const s of live) {
    const words = heldOf(lineOf(s)).filter((h) => h.state === "held");
    if (!words.length) continue;
    const up = startedAt.get(s.key) ?? (startedAt.set(s.key, Date.now()), Date.now());
    if (s.status !== "idle" && Date.now() - up < 20_000) continue;
    heldFrom.set(s.key, await transcriptEnd(s));
    for (const h of words) {
      h.state = "going"; await saveWorld();
      try {
        await sayFiles(s, h.text, h.pics);
        const w = getWorld(); w.held = (w.held ?? []).filter((x) => x !== h); if (!w.held.length) delete w.held;
      } catch (e) { h.state = "failed"; h.why = (e as Error)?.message ?? String(e); }
      await saveWorld(); publish();
    }
  }
  // held for one still asleep: woken (again, after a restart, or a wake that was lost); one that hasn't come up three
  // minutes after it was asked to is not sent, said so
  for (const line of new Set((getWorld().held ?? []).filter((h) => h.state === "held").map((h) => h.line))) {
    if (live.some((s) => lineOf(s) === line) || waking.has(line)) continue;
    const tried = heldTried.get(line), sleeper = asleep.find((s) => lineOf(s) === line);
    if (tried === undefined) { if (sleeper) wakeForHeld(sleeper); else await failHeld(line, "it isn't in the room any more"); continue; }
    if (Date.now() - tried > 180_000) await failHeld(line, "It didn't wake up");
  }
}
const startedAt = new Map<string, number>();
/** after a start that carries a conversation on: up within a few seconds; or, if its resume failed (no conversation to
 *  carry on: "source session … not found"), started afresh in its place. Null when it's up, else why not */
async function settleStart(line: string, t0: number, name: string, cwd: string): Promise<string | null> {
  // (a resume that can't find its conversation fails some seconds in, after it showed as running: so watch 20 s)
  for (let i = 0; i < 25; i++) {
    await Bun.sleep(800); await poll();
    if (i >= 18 && sessions.some((x) => x.kind !== "interactive" && lineOf(x) === line)) return null;
    const last = endedSessions().filter((e) => lineOf(e) === line && e.startedAt >= t0 - 2000).sort((a, b) => b.startedAt - a.startedAt)[0];
    if (last?.state === "failed") {
      console.error(`wohn: ${name} couldn't carry on its conversation: starting it afresh`);
      const r = await startBackground(name, cwd);
      if (!r.ok) return `It didn't start: ${r.out.slice(0, 200)}`;
      await Bun.sleep(1500); await poll();
      return null;
    }
  }
  return null;
}
/** the conversation to carry on: its own, or, if it never wrote one (woken, then left before anything was said to it),
 *  the newest of its line's that has one */
async function talkOf(s: Session): Promise<string> {
  if (await hasTalk(s)) return s.key;
  const line = endedSessions().filter((e) => lineOf(e) === lineOf(s) && e.key !== s.key && e.state !== "failed").sort((a, b) => b.startedAt - a.startedAt);
  for (const e of line) if (await hasTalk({ ...s, key: e.key, cwd: e.cwd })) return e.key;
  return s.key;
}
// (the conversation a session carries on, read while it has none of its own yet: sessions.ts)
carriedFrom(async (s) => {
  const k = await talkOf(s);
  return k === s.key ? null : { ...s, key: k, cwd: endedSessions().find((e) => e.key === k)?.cwd ?? s.cwd };
});
/** wake it, not waiting: a failure is said in the log, never left to stop the server (an unhandled rejection does) */
function wakeQuietly(s: Session, as = s.name) {
  wake(s, as).catch((e) => console.error(`wohn: waking ${s.name}: ${(e as Error)?.message ?? e}`));
}
/** wake a sleeper: resume it in its folder, under its name; null when it's up (or on its way), else why not */
function wake(s: Session, as = s.name): Promise<string | null> {
  const line = lineOf(s);
  const on = waking.get(line);
  if (on) return on;
  const w = getWorld();
  const p = (async () => {
    const t0 = Date.now();
    try {
      const isMain = inMain(s);
      const note = isMain ? await startTheMain() : await (async () => {
        // in the folder it was last working in (a worktree it moved into, say), else where it started
        const at = await lastCwd(s).catch(() => null);
        const here = at && at !== s.cwd && existsSync(at) ? at : s.cwd;
        const from = await talkOf(s);
        let r = await startBackground(as, here, undefined, from);
        if (!r.ok && here !== s.cwd) r = await startBackground(as, s.cwd, undefined, from);
        return r.ok ? null : /trust/i.test(r.out) ? `${defaultAgent.name} doesn't trust ${s.cwd} now` : `It didn't wake: ${r.out.slice(0, 200)}`;
      })();
      if (note) console.error(`wohn: waking ${s.name}: ${note}`);
      if (!note && !isMain) { const n = await settleStart(lineOf({ name: as, cwd: s.cwd }), t0, as, s.cwd); if (n) return n; }
      return note;
    } finally { waking.delete(line); publish(); }
  })();
  waking.set(line, p);
  if (sleep.has(s.key)) { sleep.get(s.key)!.waking = true; publish(); }
  return p;
}
/** the room's page opened, or came to the front: the main session wakes (or starts, with no "Start it") */
let lastCall = 0;
function wakeMain() {
  if (Date.now() - lastCall < 20_000) return;
  lastCall = Date.now();
  const w = getWorld();
  const m = asleep.find(inMain);
  if (m) { wakeQuietly(m); return; }
  if (!mainNow() && w.main.autostart && !starting) void startTheMain().then(() => publish(true));
}

// a new background session comes to the tray's edge, for the person to put on the desk themselves (FUN-279: so they
// know there's a new one, and where it is); with `wohn setup arrivals auto`, straight onto the desk at a free spot (FUN-180)
/** where a new background session goes, in words: at the tray's edge for the person to place (FUN-279), or with
 *  `wohn setup arrivals auto`, straight onto the desk */
const whereNew = () => setupNow().arrivals === "auto" ? "on the desk" : "at the tray's edge, for the person to put on the desk";
async function onDesk(name: string) {
  const s = sessions.find((x) => x.name === name && x.kind !== "interactive");   // (a background Claude Code session, or Codex on its app-server)
  if (!s || getWorld().placed[s.key] || inMain(s)) return;
  if (setupNow().arrivals !== "auto") { await arrive(s.key); publish(); return; }
  const r = room();
  await place(s.key, freeSpot(r.sessions.filter((x) => x.place && x.key !== s.key).map((x) => ({ ...x.place!, r: blockR(!!x.main) })), designOf(getWorld().dress).lamp, blockR(!!r.sessions.find((x) => x.key === s.key)?.main)));
  publish();
}
// Its folder not trusted yet (a new person's first run: FUN-213): ask them in the room, as wohn new does (FUN-180),
// not send them to a terminal. On Yes the main session starts, and the note goes.
async function mainTrusted(note: string | null): Promise<string | null> {
  if (!note?.startsWith(UNTRUSTED)) return note;
  const m = getWorld().main;
  const t = await askTrust(m.name, m.cwd, FIRST_WORDS, () => publish(true));   // (a folder never trusted: a first start)
  if (!t.ok) return `${defaultAgent.name} doesn't trust ${m.cwd} yet, and couldn't ask: ${t.out.slice(0, 200)}. Run \`cd ${m.cwd} && claude\` once, accept, quit, and reload.`;
  mainAsk = t.id ?? null;
  return null;                                          // (the slip asks; no note besides)
}
let mainAsk: string | null = null;

// The room's agent on another tool (FUN-247, docs/48 §18): the person's call. Nothing is lost: the one running now is
// stopped (its tool keeps its conversation, to carry on if they come back to it), and the chosen one starts in the same
// folder, carrying on its own last conversation, or told it's taking over. Its block keeps its place on the desk.
let placeFor: Place | null = null;
const mainWas: string[] = [];                            // (keys the room's agent had on other tools, newest first: FUN-249)
/** the keys a session had before: woken, or (the room's agent) on another tool, so a window open on it follows it */
function wasOf(s: Session, isMain: boolean): string[] | undefined {
  const all = [...(was.get(s.key) ?? []), ...(isMain ? mainWas.filter((k) => k !== s.key) : [])];
  return all.length ? [...new Set(all)] : undefined;
}                       // (the old block's place, for the new one: once it's up)
async function switchAgent(id: string, confirmed: boolean, byMain = false, o: { handover?: string; why?: string } = {}): Promise<{ ok: boolean; error?: string; warn?: string; note?: string }> {
  const to = agents.find((a) => a.id === id && a.roomAgent);
  if (!to) return { ok: false, error: `no agent called ${id} (${agents.filter((a) => a.roomAgent).map((a) => a.id).join(", ")})` };
  const from = mainAgent(), w = getWorld();
  if (to === from) return { ok: true, note: `${to.name} runs the room's agent already` };
  const ready: { ok: boolean; why?: string; warn?: string } = await to.roomAgent!.ready?.().catch((e) => ({ ok: false, why: String(e) })) ?? { ok: true };
  if (!ready.ok) return { ok: false, error: ready.why ?? `${to.name} can't run here` };
  // (in a test loop: a warning passes only if the person cleared it for the loop, never on the agent's own --yes: FUN-250)
  const L = running(w.loop) ? w.loop : null;
  if (ready.warn && (L ? !L.warned : !confirmed)) return { ok: false, warn: ready.warn + (L ? `\n\n(A test loop is running, started without --warned: this needs the person's own yes. If they give it, end the loop with \`wohn loop end\` and start one with --warned.)` : "") };
  // (its memory: Claude Code's notes for its folder, copied into the room's the first time it moves off Claude: D2)
  // (asked by the room's agent itself: it hears the answer before it's stopped, and the switch follows)
  if (byMain) {
    setTimeout(() => void switchAgent(id, true, false, o).then((r) => { if (!r.ok) console.error(`wohn: the switch to ${to.name} failed: ${r.error}`); }), 1500);
    return { ok: true, note: `Switching to ${to.name}: you'll be stopped in a moment, and ${to.name} carries on as the room's agent.` };
  }
  if (from.id === "claude" && !existsSync(MEMORY)) {
    const n = copyClaudeMemory(w.main.cwd, memoryDir(w.main.cwd));
    if (n) console.error(`wohn: the room's agent's memory: ${n} notes copied from Claude Code's into ${MEMORY}`);
  }
  if (starting) await starting.catch(() => null);
  // (held as a start is, so the room doesn't start one of its own between the two)
  const kept: { leg?: Leg } = {};
  const run = (async () => {
    const old = mainNow();
    // (the handover, before the outgoing one stops: its note, or the last of its conversation; the loop so far)
    const last = old && !o.handover?.trim() ? await lastLines(old).catch(() => []) : [];
    mkdirSync(MEMORY, { recursive: true });
    writeFileSync(`${MEMORY}/handover.md`, handoverText({ at: Date.now(), name: w.main.name, from: from.id, to: to.id, note: o.handover, last, loop: L ?? (o.why ? w.loop : null), why: o.why }));
    // (a leg of the test loop is kept as it starts, with its note: a loop ended before the new agent settles still has it)
    if (L) {
      const note = o.handover?.trim() ? o.handover.trim().slice(0, 4000) : last.map((x) => `${x.who === "you" ? "The person" : from.name}: ${x.text}`).join("\n").slice(0, 2000);
      const leg: Leg = kept.leg = { from: from.id, to: to.id, at: Date.now(), ...(note ? { note, noted: o.handover?.trim() ? "agent" as const : "room" as const } : {}) };
      L.legs.push(leg); L.deadline = Date.now() + L.stall * 60_000;
      await saveWorld(); publish(true);
    }
    if (old?.id) {
      const st = await agentOf(old).stop(old.id);
      if (!st.ok) return `${from.name} didn't stop: ${st.out.slice(0, 200)}`;
      placeFor = w.placed[old.key] ?? null;
      mainWas.unshift(old.key); mainWas.splice(10);
    }
    w.main.agent = to.id;
    await saveWorld();
    sessions = await listSessions().catch(() => sessions);
    console.error(`wohn: the room's agent moves from ${from.name} to ${to.name}`);
    const t0 = Date.now();
    mainNote = await mainTrusted(await startMain(w.main, switchWords(from.name, to.name, L, o.why), backWords(from.name, to.name, L, o.why)));
    if (!mainNote) mainNote = await settleStart(lineOf(w.main), t0, w.main.name, w.main.cwd);
    return mainNote;
  })();
  starting = run;
  let err: string | null;
  try { err = await run; } finally { starting = null; }
  await poll();
  const leg = kept.leg;
  if (L && leg) {                                        // (the leg settled: its result, and shown over its block)
    leg.ok = !err; if (err) leg.why = err.slice(0, 200);
    if (running(L)) {
      L.deadline = Date.now() + L.stall * 60_000;
      const m = mainNow();
      if (m && !err) (w.doing ??= {})[m.key] = { text: `Test loop · leg ${L.legs.indexOf(leg) + 1}: on ${to.name}`, at: Date.now() };
    }
    await saveWorld();
    if (err) void loopStopped(`the switch to ${to.name} failed: ${err.slice(0, 160)}`);
  }
  publish(true);
  return err ? { ok: false, error: err } : { ok: true, note: `${to.name} runs the room's agent now${ready.warn ? " (its warning was read)" : ""}` };
}
/** the last few lines between the person and a session, for a handover with no note */
async function lastLines(s: Session) {
  const p = await readPage(s, null, 20);
  return p.items.filter((x: any) => x.who === "you" || x.who === "agent").slice(-6)
    .map((x: any) => ({ who: x.who, text: String(x.text).replace(/\s+/g, " ").trim().slice(0, 400) }));
}
/** the test loop stops, stalled or failed: back to Claude Code, said in the handover, to Claude Code and over its block */
async function loopStopped(why: string) {
  const w = getWorld(), L = w.loop;
  if (!running(L)) return;
  L.ended = { at: Date.now(), how: "stopped", text: why };
  await saveWorld();
  console.error(`wohn: the test loop stopped (${why})${mainAgent().id !== "claude" ? ": back to Claude Code" : ""}`);
  if (mainAgent().id !== "claude") {
    const r = await switchAgent("claude", true, false, { why });
    if (!r.ok) console.error(`wohn: and the switch back to Claude Code failed: ${r.error}`);
  } else {
    const m = mainNow();
    if (m && m.status !== "asleep") await say(m, `[Room] The test loop stopped: ${why}. Tell the person in a line, as your reply to this message.`).catch(() => {});
  }
  const m = mainNow();
  if (m) { (w.doing ??= {})[m.key] = { text: `Test loop stopped: ${why}`.slice(0, 200), at: Date.now() }; await saveWorld(); }
  publish(true);
}
/** each poll: a leg past its time, and the room falls back */
function stepLoop() {
  const L = getWorld().loop;
  if (running(L) && !starting && Date.now() > L.deadline) void loopStopped(`no switch or end within ${L.stall} min, on ${mainAgent().name}`);
}
// (what the incoming agent is told: read the handover first; then its leg of a test loop, or why the room fell back, or a
// line to the person, as its reply: FUN-250)
const handoverLine = (from: string) => `First read ${MEMORY}/handover.md, which the room wrote at this switch: what was going on,
what's waiting, and what ${from} left for you. Carry on from it.`;
const thenLine = (to: string, L: Loop | null, why?: string) => why
  ? `The room switched you in by itself because the test loop stopped: ${why}. Tell the person in a line what happened, as
your reply to this message (no \`wohn say\` for it).`
  : L ? `A test loop is running (its plan is in the handover): do your leg now, without waiting for the person, show it with
\`wohn doing\`, and end it with the next switch (\`wohn setup agent <x> --handover "<what you found, what's next>"\`) or, at the
end of the plan, \`wohn loop end "<the result of each leg>"\`. Within ${L.stall} minutes, or the room switches back to Claude Code.`
  : `Then, as your reply to this message (it's what they read; no \`wohn say\` for it), tell them in a line or two that you're
on ${to} now, and carry on, or ask what they'd like.`;
const switchWords = (from: string, to: string, L: Loop | null = null, why?: string) => `[Room] You're the room's agent now, on ${to}, taking over from ${from}. ${handoverLine(from)}
${from}'s conversation isn't yours to see: what lasts is in your memory (${MEMORY}) and the topics (\`wohn topic ls\`), and
the person's rules are in your brief.
${thenLine(to, L, why)}`;
const backWords = (from: string, to: string, L: Loop | null = null, why?: string) => `[Room] You're the room's agent again, on ${to}, back from ${from}, which ran it meanwhile. What it said there
isn't in this conversation. ${handoverLine(from)}
${thenLine(to, L, why)}`;

// `wohn watch` (FUN-247): who's told when which session is next through (idle after working, or gone), a day at most
const watches = new Map<string, { of: string; by: string; name: string; sawWork: boolean; end: number; at: number }>();
async function stepWatches() {
  for (const [k, w] of watches) {
    // (by its key now: a woken session has a new one, FUN-206)
    const now = (k: string) => { const m = movedTo.get(k) ?? k; return [...sessions, ...asleep].find((x) => x.key === m); };
    const s = now(w.of), by = now(w.by);
    if (!by || Date.now() - w.at > 86400_000) { watches.delete(k); continue; }
    if (s && (s.status === "busy" || s.status === "waiting")) { w.sawWork = true; continue; }
    if (s && !w.sawWork && (await transcriptEnd(s).catch(() => w.end)) > w.end) w.sawWork = true;
    if (s && (!w.sawWork || s.status !== "idle") && s.status !== "asleep") continue;
    watches.delete(k);
    const last = s ? await lastWords(s) : null;
    const what = !s ? "has ended" : s.status === "asleep" ? "is asleep now" : "is idle now";
    await say(by, `[Room] ${w.name} ${what}${last ? `. Its last words: "${last}"` : ""}`).catch(() => {});
  }
}
async function lastWords(s: Session): Promise<string | null> {
  const p = await readPage(s, null, 6).catch(() => null);
  const t = p?.items.filter((x: any) => x.who === "agent").at(-1)?.text?.replace(/\s+/g, " ").trim();
  return t ? (t.length > 240 ? t.slice(0, 239) + "…" : t) : null;
}

// a word to Wohn's main session, when no one is waiting on the answer
async function tellMain(text: string) {
  const m = mainNow();
  if (m) await say(m, `[Room] ${text}`).catch(() => {});
}
// renamed (FUN-217): the agent still runs under the name it had; once it's between turns (its reply in), it's stopped and
// carried on under the new one, the same conversation, so other sessions find it by that name. (Its block, place,
// chat and doing line stay: it's the one in its folder.)
// A working session renamed (FUN-218): the same, once it's between turns: stopped, and carried on under its new name in
// the folder it was working in, the same conversation; its block, place, look and doing line move to it.
const renames = new Map<string, string>();            // a session's key → the name it's to carry on under
const renamedFrom = new Map<string, string>();        // a new name's line → the key it was before
// (between its stop and its new self coming up: still shown, waking under its new name, so its block and window stay)
// (why: renamed, or switching to another model, FUN-265; to: that model's name)
const inBetween = new Map<string, { s: Session; at: number; why: "renamed" | "switching"; to?: string }>();
const switches = new Map<string, { id: string; name: string }>();   // a session's key → the model it's to carry on on (FUN-265)
async function renameWorking() {
  // (another model, FUN-265: carried on on it, its conversation and block kept; --model is for that session alone)
  for (const [k, m] of switches) {
    const s = sessions.find((x) => x.key === k);
    if (!s) { switches.delete(k); continue; }
    if (s.status !== "idle" || !s.id) continue;
    switches.delete(k);
    await carryOnAs(s, s.name, m);
  }
  for (const [k, name] of renames) {
    const s = sessions.find((x) => x.key === k) ?? asleep.find((x) => x.key === k);
    if (!s || s.name === name) { renames.delete(k); continue; }
    if (s.status === "asleep") { renames.delete(k); renamedFrom.set(lineOf({ name, cwd: s.cwd }), s.key); wakeQuietly(s, name); continue; }
    if (s.status !== "idle" || !s.id) continue;
    renames.delete(k);
    await carryOnAs(s, name);
  }
}
/** a background session, between turns, stopped and carried on: under a new name, or on another model (FUN-265); its
 *  conversation, block, place, look and doing line kept, as it comes up again under its new key */
async function carryOnAs(s: Session, name: string, model?: { id: string; name: string }) {
  renamedFrom.set(lineOf({ name, cwd: s.cwd }), s.key);
  const at = await lastCwd(s).catch(() => null), here = at && existsSync(at) ? at : s.cwd;
  const talk = await talkOf(s);
  inBetween.set(s.key, { s: { ...s, name, status: "asleep" }, at: Date.now(), why: model ? "switching" : "renamed", ...(model ? { to: model.name } : {}) });
  publish(true);
  const stop = await stopBackground(s.id!);
  if (!stop.ok) { inBetween.delete(s.key); console.error(`wohn: couldn't stop ${s.name} to ${model ? "switch its model" : "rename it"}: ${stop.out.slice(0, 200)}`); return; }
  console.error(model ? `wohn: ${s.name} carries on on ${model.name}` : `wohn: ${s.name} carries on as ${name}`);
  const r = await startBackground(name, here, undefined, talk, undefined, undefined, model?.id);
  if (!r.ok) { console.error(`wohn: ${name} didn't start: ${r.out.slice(0, 200)}`); return; }
  void settleStart(lineOf({ name, cwd: s.cwd }), Date.now(), name, s.cwd).then(() => poll());
}
/** rename a session (FUN-218): the room's agent as FUN-217 does; a background one carried on under the new name once it's
 *  between turns. Null when it's done or under way, else why not */
/** record: false when the room's history already says it (an undo puts a name back) */
async function renameSession(s: Session, raw: unknown, record = true): Promise<string | null> {
  const name = cleanName(raw);
  if (!name) return "a name is one line of 1 to 40 characters";
  const w = getWorld();
  if (inMain(s)) {
    if (sessions.some((x) => !inMain(x) && x.name.toLowerCase() === name.toLowerCase())) return `another session is called ${name}`;
    if (name !== w.main.name) {
      w.main.was = [...new Set([w.main.name, ...(w.main.was ?? [])])].filter((x) => x.toLowerCase() !== name.toLowerCase()).slice(0, 5);
      w.main.name = name;
      await saveWorld(); writeBrief(w.main.cwd).catch(() => {});
    }
    return null;
  }
  if (!agentFor(s).can.rename) return `${s.name} runs in ${s.host ?? "a terminal"}: rename it there, with /rename ${name}`;
  if ([...sessions, ...asleep].some((x) => x.key !== s.key && nameOf(x).toLowerCase() === name.toLowerCase())) return `another session is called ${name}`;
  if (name === s.name) { renames.delete(s.key); return null; }
  const was = renames.get(s.key) ?? s.name;
  if (record) {
    w.renamed = { ...(w.renamed ?? {}), [was]: name };
    for (const [o, n] of Object.entries(w.renamed)) if (n === was) w.renamed[o] = name;   // (older names follow it)
    delete w.renamed[name];
  }
  // (its look goes with its name)
  if (w.blocks?.[was]) { w.blocks = { ...w.blocks, [name]: w.blocks[was] }; delete w.blocks[was]; }
  await saveWorld();
  // (where the tool renames in place, at once; else carried on under the new name once it's between turns)
  const direct = agentOf(s).rename;
  if (direct) { const r = await direct(s, name); return r.ok ? null : r.error ?? "it couldn't be renamed"; }
  renames.set(s.key, name);
  void renameWorking();
  return null;
}
let renaming: Promise<void> | null = null;
/** the room's agent to be carried on on another model, once it's between turns (FUN-265: set from its window or with
 *  `wohn setup model`; the room's start passes --model) */
let mainModelTo: string | null = null;
function renameWhenIdle() {
  if (renames.size) void renameWorking();
  const m = mainNow();
  if (renaming || starting || !m || (m.name === getWorld().main.name && !mainModelTo) || m.status !== "idle" || !m.id) return;
  renaming = (async () => {
    try {
      await Bun.sleep(2500);
      const now = mainNow(), name = getWorld().main.name;
      if (!now?.id || (now.name === name && !mainModelTo) || now.status !== "idle") return;
      if (now.name === name && mainModelTo) {             // (another model: stopped and carried on on it, FUN-265)
        const to = mainModelTo; mainModelTo = null;
        console.error(`wohn: the room's agent carries on on ${to}`);
        const r = await stopBackground(now.id);
        if (!r.ok) { console.error(`wohn: couldn't stop the room's agent to switch its model: ${r.out.slice(0, 200)}`); return; }
        await Bun.sleep(1000);
        sessions = await listSessions().catch(() => sessions);
        await startTheMain();
        return;
      }
      // (a tool that renames in place, Codex or Pi: at once, the same session: FUN-247)
      const direct = agentOf(now).rename;
      if (direct) { const r = await direct(now, name); if (!r.ok) console.error(`wohn: couldn't rename the room's agent: ${r.error}`); await poll(); return; }
      console.error(`wohn: the room's agent carries on as ${name} (it ran as ${now.name})`);
      mainModelTo = null;                                 // (its start passes the model it's to have anyway)
      const r = await stopBackground(now.id);
      if (!r.ok) { console.error(`wohn: couldn't stop ${now.name} to rename it: ${r.out.slice(0, 200)}`); return; }
      await Bun.sleep(1000);
      sessions = await listSessions().catch(() => sessions);
      await startTheMain();
    } finally { renaming = null; publish(); }
  })();
}
let starting: Promise<string | null> | null = null;
async function startTheMain() {
  starting ??= (async () => {
    try {
      const t0 = Date.now(), m = getWorld().main;
      mainNote = await mainTrusted(await startMain(m));
      if (!mainNote) mainNote = await settleStart(lineOf(m), t0, m.name, m.cwd);
      await poll(); return mainNote;
    } finally { starting = null; }
  })();
  return starting;
}

// A session by its key, id or name, or by the start of one (what `wohn ls` shows: 8 characters, a name cut short with
// "…"), as long as only one session starts that way
// ---------- a session's project from its work (FUN-274): when its folder is in none, from where it works ----------
// (server/workproject.ts; each agent's adapter gives its paths). The person's own choice, from the window's head, wins.
const workGuess = new Map<string, { folder: string | null; at: number; seen: string[] }>();
let workStepping = false;
async function stepWorkProjects() {
  if (workStepping) return;
  workStepping = true;
  try {
    let changed = false;
    for (const s of [...sessions, ...asleep]) {
      if (inMain(s) || projectOf(s.cwd)) continue;
      const was = workGuess.get(s.key);
      if (was && Date.now() - was.at < 20_000) continue;
      const paths = await agentOf(s).workPaths?.(s).catch(() => [] as string[]) ?? [];
      const of = (p: string) => projectOf(p)?.folder ?? null;
      const folder = guessFrom(paths, of, was?.folder ?? null), seen = seenIn(paths, of);
      workGuess.set(s.key, { folder, at: Date.now(), seen });
      if (folder !== (was?.folder ?? null) || seen.join() !== (was?.seen ?? []).join()) changed = true;
    }
    for (const k of workGuess.keys()) if (![...sessions, ...asleep].some((s) => s.key === k)) workGuess.delete(k);
    if (changed) publish();
  } finally { workStepping = false; }
}
/** a session's project: the person's choice; else its folder's; else its work's (marked so) */
function projectFor(s: Session): (Project & { from?: "work" | "you" }) | null {
  const o = getWorld().projectFor?.[lineOf(s)];
  if (o === "none") return null;
  if (o) return { ...(projectOf(o) ?? { name: niceName(o), folder: o }), from: "you" };
  const p = projectOf(s.cwd);
  if (p) return p;
  const g = workGuess.get(s.key)?.folder, q = g ? projectOf(g) : null;
  return q ? { ...q, from: "work" } : null;
}

/** what a # or @ can name (FUN-251): every topic, open or closed, and every session, awake or asleep, with a line
 *  for each that says enough to act on */
function referables(): Referable[] {
  const w = getWorld(), tilde = (p: string) => p.replace(homedir(), "~");
  const out: Referable[] = topicsNow({ all: true }).map((t) => ({
    kind: "topic", id: t.id, names: [t.title, t.id],
    line: `topic ${t.id}: "${t.title}"${t.project ? `, ${t.project}` : ""}, ${t.state === "done" ? "closed" : t.waiting === "you" ? "waits on the person" : t.waiting === "session" ? `${t.session ?? "its session"} is on it` : `${w.main.name} is on it`}${t.session ? `, with ${t.session}` : ""}${t.next ? `; next: ${t.next}` : ""}; its file ${tilde(`${WOHN_HOME}/${TOPICS_DIR}/${t.id}.md`)}, \`wohn topic show ${t.id}\``,
  }));
  const olds = new Map<string, string[]>();
  for (const [o, n] of Object.entries(w.renamed ?? {})) olds.set(n, [...(olds.get(n) ?? []), o]);
  for (const s of [...sessions, ...asleep]) {
    const name = nameOf(s), main = inMain(s);
    const where = s.status === "asleep" ? "asleep" : w.placed[s.key] ? "on the desk" : "in the tray";
    const state = s.status === "waiting" ? "waiting on the person" : s.status === "busy" ? "working" : s.status === "asleep" ? "asleep" : "idle";
    out.push({
      kind: "session", id: s.key, names: [name, s.name, ...(main ? w.main.was ?? [] : []), ...(olds.get(s.name) ?? [])],
      line: `session "${name}": ${main ? "the room's agent, " : ""}${agentOf(s).name}, in ${tilde(s.cwd)}, ${state}${where === "asleep" ? "" : `, ${where}`}; read it with \`wohn said "${name}"\`, write to it with \`wohn say "${name}" "<text>"\``,
    });
  }
  return out;
}
/** which session's `wohn new` a trust question came from, so a full-screen window shows it in that thread (FUN-264) */
const trustBy = new Map<string, string>();
const find = (key: unknown) => {
  if (typeof key !== "string" || !key.trim()) return null;
  const all = [...sessions, ...asleep];
  // (the room's agent by the name it has now, or one it had: FUN-217)
  const w = getWorld(), k0 = key.trim().toLowerCase();
  if ([w.main.name, ...(w.main.was ?? [])].some((n) => n.toLowerCase() === k0)) { const m = mainNow() ?? asleep.find(inMain); if (m) return m; }
  const exact = all.find((s) => s.key === key || s.id === key) ?? all.find((s) => s.name === key)
    ?? (w.renamed?.[key] ? all.find((s) => s.name === w.renamed![key]) : undefined);   // (a name it had: FUN-218)
  if (exact) return exact;
  const moved = movedTo.get(key);                       // (a key it had before it was woken)
  if (moved) { const now = all.find((s) => s.key === moved); if (now) return now; }
  // (or an old key of a session that has ended: the one of its line that's here now, as `wohn said <old id>` wants)
  const gone = endedSessions().find((e) => e.key === key || e.id === key);
  if (gone) { const now = all.filter((s) => s.kind === "background" && lineOf(s) === lineOf(gone)); if (now.length === 1) return now[0]; }
  const k = key.trim().replace(/…$/, "").toLowerCase();
  const hits = all.filter((s) => s.key.toLowerCase().startsWith(k) || (s.id ?? "").toLowerCase().startsWith(k) || s.name.toLowerCase().startsWith(k));
  return hits.length === 1 ? hits[0] : null;
};
const json = async (req: Request): Promise<any> => { try { return await req.json(); } catch { return {}; } };
const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });

// Try, from step 2 on (FUN-262): where things tried go, its copy, its run, a session, a slip. Two presses of Try on the
// same thing while the first is still at it share it, and its answer (FUN-308).
const trying = new Map<string, Promise<Response>>();
async function tryEntry(known: PlayEntry, b: any, src: string): Promise<Response> {
  // 2. where things tried go: asked the first time (~/Wohn/playground ready), each in a folder of its own there
  const w = getWorld();
  let base = w.playground?.dir ?? null;
  if (!base) {
    base = cloneDir(typeof b.dir === "string" ? b.dir : "");
    mkdirSync(base, { recursive: true });
    w.playground = { dir: base };
    await saveWorld();
  }
  // 3. its repo, cloned there once; after that brought up to date, only forward, and only when nothing in it was changed
  const dir = gameDir(base, known.id);
  let pulled: string | undefined;
  // (git awaited, with a time limit, so the room goes on answering everyone meanwhile: FUN-308)
  if (existsSync(joinPath(dir, ".git"))) {
    const st = await git(["-C", dir, "status", "--porcelain"], 20_000);
    if (st.code === 0 && !st.out.trim()) {
      const g = await git(["-C", dir, "pull", "--ff-only", "-q"]);
      if (g.code !== 0) pulled = `not brought up to date: ${g.err.trim().split("\n").pop()}`;
    } else if (st.code === 0) pulled = `not brought up to date: it has changes of its own in ${dir}`;
  } else if (existsSync(dir) && readdirSync(dir).length) {
    return bad(`${dir} is there already and isn't ${known.name}'s copy: move it, then Try again`, 409);
  } else {
    const g = await git(["clone", "--depth", "1", cloneUrl(known.repo), dir]);
    if (g.code !== 0) return bad(`couldn't get ${known.name} from ${known.repo}: ${g.err.trim().split("\n").pop()}`, g.late ? 504 : 502);
  }
  await refreshPlayground(src, base, () => {});
  const e = playgroundNow().entries.find((x) => x.id === b.id);
  if (!e?.path) return bad("there's no such thing in the Playground", 404);
  if (!existsSync(e.path)) return bad(`${e.path} isn't in ${e.name}'s copy (an older one?)`, 409);
  // 3. it runs in its session's Play tab (FUN-241); a page on a free port, PORT set to it (its own may be taken)
  const fp = e.kind === "web" && e.url ? await freePort(e.url) : null;
  if (e.kind === "web" && e.url && !fp) return bad(`no free port near ${e.url} for its page`, 409);
  w.runs = { ...(w.runs ?? {}), [e.path]: fp ? `PORT=${fp.port} ${e.run}` : e.run };
  await saveWorld();
  // 4. a session in its folder, to keep the person company (its folder trusted first, in the room): it arrives at the
  // tray's edge for them to place, or goes on the desk with arrivals auto (FUN-279)
  const there = [...sessions, ...asleep].find((x) => x.cwd === e.path);
  const out: Record<string, unknown> = { ok: true, path: e.path, kind: e.kind, name: there?.name ?? null, ...(fp ? { url: fp.url } : {}), ...(pulled ? { pulled } : {}) };
  if (!there) {
    const taken = new Set([...sessions, ...asleep].map((x) => x.name));
    let name = e.id; for (let n = 2; taken.has(name); n++) name = `${e.id}-${n}`;
    const prompt = `[Room] The person is trying ${e.name}, from the room's Playground, in this folder. It runs in the Play tab of your window (\`${fp ? `PORT=${fp.port} ` : ""}${e.run}\`${fp ? `; its page: ${fp.url}` : ""}). Read its README, then say hello in two or three short lines: what it is and how to start. Then wait for them.`;
    const r = await startBackground(name, e.path, prompt);
    if (r.ok) { await poll(); await onDesk(name); out.where = whereNew(); }
    else if (untrusted(r.out)) {
      const t = await askTrust(name, e.path, prompt, () => publish(true));
      if (!t.ok) return Response.json({ ok: false, out: t.out }, { status: 502 });
      out.trust = t.id;
    } else return Response.json(r, { status: 502 });
    out.name = name;
  }
  // 5. a page: a slip to open it
  if (fp) {
    const id = crypto.randomUUID().slice(0, 8), x: Shown = { id, url: fp.url, title: `${e.name}: its page, once it's running`, from: "Playground", at: Date.now() };
    w.shown = [...(w.shown ?? []), x].slice(-12); w.shownLog = [...(w.shownLog ?? []), x].slice(-300);
    await saveWorld();
  }
  publish(true);
  return Response.json(out);
}

type WsData = { kind: "events"; seen?: Seen; used?: number } | { kind: "ink" } | { kind: "pty"; id: string; cols: number; rows: number; proc?: any } | PlayWs;

// ---------- what you see: each open page tells where its camera is; the one you're at is the one that counts ----------
type Seen = { view: any; active: number; hidden: boolean; at: number; build?: string | null; headless?: boolean };
const pages = new Set<any>();          // the events sockets
function looking() {
  let best: any = null;
  for (const ws of pages) {
    const s: Seen | undefined = ws.data.seen;
    if (!s) continue;
    const b: Seen | undefined = best?.data.seen;
    if (!b || (b.hidden && !s.hidden) || (b.hidden === s.hidden && s.active > b.active)) best = ws;
  }
  return best;
}
const viewNow = () => {
  const ws = looking(), s: Seen | undefined = ws?.data.seen;
  return s ? { ...s.view, page: { hidden: s.hidden, lastUsed: new Date(s.active).toISOString(), told: new Date(s.at).toISOString(), open: pages.size, build: s.build ?? null, current: !build || s.build === build } } : null;
};
// wohn page's headless page (FUN-300): one at a time, and none left behind. A page Chrome reopened (after it relaunched
// itself for an update, say) or a second one: the newest stays, the others are asked to close. One nobody has used for
// two hours closes too. A headless Chrome with no other tab quits when its page closes.
const HEADLESS_IDLE_MS = Number(process.env.WOHN_HEADLESS_IDLE_MS) || 2 * 3600_000;   // (shorter, for a test)
function oneHeadless(newest: any) {
  for (const x of pages as Set<any>) if (x !== newest && x.data.seen?.headless) { try { x.send(JSON.stringify({ type: "close", why: "another headless page opened" })); } catch {} }
}
// (Chrome 159 headless stays up with no tab once its page closes: so the Chrome of an idle one is ended too, found as
// wohn page finds it: a headless browser process, not a helper, on a profile folder "wohn-page-<this port>/profile")
// (from the process list, asked fresh but awaited: FUN-369)
async function headlessChromes(): Promise<number[]> {
  const list = await freshProcesses();
  if (list === null) return [];                          // (couldn't be told: nothing closed, looked at again later)
  const out = list.map((p) => `${p.pid} ${p.args}`).join("\n"), mine = new RegExp(`--user-data-dir=\\S*/wohn-page-${port}/profile(?:\\s|$)`);
  return out.split("\n").map((l) => /^\s*(\d+)\s+(.*)$/.exec(l)).filter((m): m is RegExpExecArray => !!m)
    .filter(([, , c]) => mine.test(c) && !/ --type=/.test(` ${c}`) && /--headless|headless[-_]shell/.test(c)).map(([, id]) => Number(id));
}
setInterval(async () => {
  const idle = [...pages as Set<any>].filter((x) => x.data.seen?.headless && Date.now() - (x.data.used ?? 0) > HEADLESS_IDLE_MS);
  if (!idle.length) return;
  for (const x of idle) { try { x.send(JSON.stringify({ type: "close", why: "unused for two hours" })); } catch {} }
  // (no other headless page in use: its Chrome goes too)
  if ([...pages as Set<any>].some((x) => x.data.seen?.headless && !idle.includes(x))) return;
  const ids = await headlessChromes(), why = `unused for ${Math.round(HEADLESS_IDLE_MS / 60_000)} min`;
  for (const id of ids) { try { process.kill(id, "SIGTERM"); console.error(`wohn: closed the headless page's Chrome (pid ${id}): ${why}`); } catch {} }
  // (noted beside its pid file, so wohn page status says the room closed it, not that it closed by itself)
  if (ids.length) try { writeFileSync(`${tmpdir()}/wohn-page-${port}/closed`, `the room closed it: ${why}\n`); } catch {}
}, Math.min(60_000, HEADLESS_IDLE_MS));
// ---------- the built page, sent compressed, and kept by the browser where it can be (FUN-304) ----------
// Its code is 1.66 MB, 0.49 MB with gzip: compressed once per file and version (kept here), sent to any browser that
// takes gzip. A file with a hash in its name (assets/index-B2AKHKBr.css) never changes, so it's kept for good; the
// rest (index.html, the icons) is asked again each time, so a new build is seen at once.
const zipped = new Map<string, { at: number; bytes: Uint8Array }>();
const ZIPPABLE = /\.(js|css|html|svg|json|webmanifest|txt|map)$/;
async function built(f: ReturnType<typeof Bun.file>, path: string, req: Request): Promise<Response> {
  const hashed = /^\/assets\/.+-[\w-]{8,}\.\w+$/.test(path);
  const type = path.endsWith(".webmanifest") ? "application/manifest+json" : f.type;     // (installed as an app: FUN-310)
  const headers: Record<string, string> = { "content-type": type, "cache-control": hashed ? "public, max-age=31536000, immutable" : "no-cache" };
  if (!ZIPPABLE.test(path) || !/\bgzip\b/.test(req.headers.get("accept-encoding") ?? "")) return new Response(f, { headers });
  const at = f.lastModified, kept = zipped.get(path);
  let bytes = kept?.at === at ? kept.bytes : null;
  if (!bytes) { bytes = Bun.gzipSync(new Uint8Array(await f.arrayBuffer()), { level: 6 }); zipped.set(path, { at, bytes }); }
  return new Response(bytes, { headers: { ...headers, "content-encoding": "gzip", vary: "accept-encoding" } });
}
const asked = new Map<string, (r: { data: string; view: any }) => void>();
/** a picture of what the person sees; or, given a part (FUN-210: `wohn see sofa`), that part framed close, by a page
 *  no one's at (wohn page's) when there's one, so the person's own view isn't touched */
async function see(part?: string, ui = false): Promise<{ path: string; view: any } | { error: string }> {
  const headless = part ? [...pages].find((x: any) => x.data.seen?.headless && (!build || x.data.seen?.build === build)) : null;
  if (part && !headless) return { error: "no headless page of this version is open to frame it in: run wohn page (and wohn page stop first, if one from before is open)" };
  const ws = headless ?? looking();
  if (!ws) return { error: "no page of Wohn is open, so there is no view to picture" };
  if (ws.data.seen?.headless) ws.data.used = Date.now();          // (used: not closed as idle, FUN-300)
  const id = crypto.randomUUID();
  const got = new Promise<{ data: string; view: any } | null>((res) => { asked.set(id, res); setTimeout(() => res(null), ui ? 20000 : 8000); });
  ws.send(JSON.stringify({ type: "see", id, ...(part ? { part } : ui ? { ui: true } : {}) }));
  const r = await got; asked.delete(id);
  if (!r) return { error: "the page didn't answer in time (a page in a hidden tab draws no frames)" };
  const m = /^data:image\/png;base64,(.+)$/.exec(r.data);
  if (r.view?.error) return { error: r.view.error };
  if (!m) return { error: "the page sent no picture" };
  const dir = `${WOHN_HOME}/pictures`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}/view-${Date.now()}.png`;
  await Bun.write(path, Buffer.from(m[1], "base64"));
  return { path, view: r.view };
}

const server = Bun.serve<WsData>({
  port,
  maxRequestBodySize: 210 * 1024 * 1024,      // (pictures in a message, and a video all at once from a page before FUN-315; a bigger one goes in pieces of 8 MB: server/uploads.ts)
  hostname: "127.0.0.1",
  async fetch(req, server) {
    const url = new URL(req.url);
    mark(`${req.method} ${url.pathname}`);
    const refused = await guard(req, url);
    if (refused) return refused;
    const p = url.pathname;
    if (p === "/api/events") return server.upgrade(req, { data: { kind: "events" } }) ? undefined : bad("upgrade failed");
    // the room as the person has it, for the page to build (FUN-211): a script it reads before the room is built
    if (p === "/api/interior.js") return new Response(`window.__WOHN_INTERIOR = ${JSON.stringify(interiorNow())};`, { headers: { "content-type": "text/javascript", "cache-control": "no-cache" } });
    if (p === "/api/room") {
      if (req.method === "POST") {
        const b = await json(req), r = getWorld().room;
        if (typeof b.city === "string" || b.city === null) { r.city = b.city; r.place = cleanPlace(b.place); if (!r.place) delete r.place; }
        if (b.sky === "now" || b.sky === "day" || b.sky === "evening") r.sky = b.sky;
        if (b.door === "open" || b.door === "closed") r.door = b.door;
        if (typeof b.motto === "string") r.motto = b.motto.slice(0, 200);
        // (the spike of notes, put where you want it on the desk: FUN-228; null, back to where it likes)
        if (b.spike === null) delete r.spike;
        else if (b.spike && Number.isFinite(Number(b.spike.x)) && Number.isFinite(Number(b.spike.z)))
          r.spike = { x: Math.round(Math.max(DESK.x0, Math.min(DESK.x1, Number(b.spike.x))) * 1000) / 1000, z: Math.round(Math.max(DESK.z0, Math.min(DESK.z1, Number(b.spike.z))) * 1000) / 1000 };
        if (b.look !== undefined) getWorld().me.look = cleanFig(b.look);
        // the room itself (FUN-211): any of its size, windows and anchors, over what it has
        if (b.interior && typeof b.interior === "object") {
          const cur = interiorNow(), i = b.interior;
          getWorld().interior = cleanInterior({ ...cur, ...i, windows: { ...cur.windows, ...i.windows }, anchors: { ...cur.anchors, ...Object.fromEntries(Object.entries(i.anchors ?? {}).map(([k, v]) => [k, { ...(cur.anchors as any)[k], ...(v as object) }])) } });
        }
        await saveWorld(); publish();
      }
      return Response.json({ ...room(), view: viewNow() });
    }
    // ---------- the shelf (FUN-189): the apps and projects on it, their icons; `wohn shelf` ----------
    if (p === "/api/shelf/icon") return shelfIcon(url.searchParams.get("id") ?? "") ?? new Response("no icon", { status: 404 });
    // a project's icon, one not on the shelf (FUN-225): only a folder that is some session's project
    if (p === "/api/project/icon") {
      const f = url.searchParams.get("folder") ?? "";
      const ok = [...sessions, ...asleep].some((s) => projectOf(s.cwd)?.folder === f);
      return (ok ? iconFile(folderIcon(f)) : null) ?? new Response("no icon", { status: 404 });
    }
    if (p === "/api/shelf") {
      if (req.method === "POST") {
        const b = await json(req);
        if (b && typeof b.add === "string") { const r = shelfAdd(b.add, b.name, b.about); if ("error" in r) return bad(r.error); void commit(`Shelf: put up ${(r as any).item?.name ?? b.name ?? b.add}`, ["shelf.json"]); publish(); return Response.json(r); }
        if (b && typeof b.remove === "string") { const r = shelfRemove(b.remove); if ("error" in r) return bad(r.error); void commit(`Shelf: took down ${b.remove}`, ["shelf.json"]); publish(); return Response.json(r); }
        return bad("send {add: <folder>, name?, about?} or {remove: <name>}");
      }
      return Response.json({ shelf: shelfNow(), books: booksNow() });
    }
    if (p === "/api/shelf/folders") return Response.json({ folders: shelfFolders(), root: shelfRoot() });   // (root: the folder Wohn sits in, wherever it was cloned)
    // ---------- the books on it (FUN-192), as Wayside puts them up: by ISBN, Open Library through here ----------
    if (p === "/api/book-isbn") return Response.json(await byIsbn(url.searchParams.get("isbn") ?? ""), { headers: { "cache-control": "no-store" } });
    if (p === "/api/book-cover") return Response.json({ cover: await coverByTitle(url.searchParams.get("title") ?? "", url.searchParams.get("author") ?? "") });
    if (p.startsWith("/api/cover/")) { const n = Number(p.slice(11)); return coverFile(Number.isInteger(n) ? n : 0); }
    if (p === "/api/books" && req.method === "POST") {
      const b = await json(req);
      if (b?.add && typeof b.add === "object") { const r = await bookAdd(b.add); if ("error" in r) return bad(r.error); void commit(`Books: put up “${r.book.title}”`, ["books.json"]); publish(); return Response.json(r); }
      if (b && typeof b.remove === "string") { const r = bookRemove(b.remove); if ("error" in r) return bad(r.error, 404); void commit(`Books: took down “${r.book.title}”`, ["books.json"]); publish(); return Response.json(r); }
      return bad("send {add: {isbn?, title, author?, line?, link?}} or {remove: <id or title>}");
    }
    // ---------- how the room is dressed (FUN-176): the page's picks, `wohn dress` ----------
    if (p === "/api/dress") {
      const w = getWorld();
      if (req.method === "POST") {
        const b = await json(req);
        if (!b || typeof b !== "object" || Array.isArray(b)) return bad("send {look?, <part>: <choice>…}");
        const { design, bad: wrong } = dress(w.dress, b);
        if (wrong.length && wrong.length === Object.keys(b).length) return bad(`not in the kit: ${wrong.join(", ")} (wohn dress lists it)`);
        w.dress = design;
        await saveWorld(); publish();
        return Response.json({ design, bad: wrong });
      }
      const design = designOf(w.dress);
      return Response.json({
        design,
        look: LOOK_IDS.find((id) => isLook(design, id)) ?? null,
        kit: Object.fromEntries(SLOTS.map((s) => [s, { name: SLOT_NAMES[s], choices: Object.fromEntries(Object.keys(KIT[s]).map((c) => [c, choiceName(s, c)])) }])),
        looks: LOOK_NAMES,
      });
    }
    if (p === "/api/main/start" && req.method === "POST") {
      if (room().main.key) return Response.json({ ok: true, already: true });
      const note = await startTheMain();
      publish(true);
      return Response.json({ ok: !note, note }, { status: note ? 502 : 200 });
    }
    // (and how many headless pages are open, wohn page's: it waits for its own, not for anyone's: FUN-300)
    if (p === "/api/view") return Response.json({ view: viewNow(), headless: [...pages].filter((x: any) => x.data.seen?.headless).length });
    if (p === "/api/see") { const r = await see(url.searchParams.get("part") ?? undefined, url.searchParams.has("ui")); return Response.json(r, { status: "error" in r ? 409 : 200 }); }
    if (p === "/api/seen" && req.method === "POST") {
      const b = await json(req), res = asked.get(b.id);
      if (res && typeof b.data === "string") res({ data: b.data, view: b.view ?? null });
      return Response.json({ ok: !!res });
    }
    if (p === "/api/place" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      const arriving = !!getWorld().arrivals?.[s.key];
      // (`wohn place` on a new session waiting at the tray: the spot it suggests, its outline on the desk; the person
      // puts it there, or anywhere: FUN-279)
      if (b.suggest && arriving && !b.tray) {
        await arrive(s.key, Number.isFinite(b.x) && Number.isFinite(b.z) ? { x: b.x, z: b.z } : undefined);
        publish();
        return Response.json({ ok: true, place: null, suggested: arrivalsNow([...sessions, ...asleep], mainNow() ?? null).get(s.key)?.suggest ?? null });
      }
      if (b.tray) await place(s.key, null);
      else if (Number.isFinite(b.x) && Number.isFinite(b.z)) await place(s.key, { x: b.x, z: b.z });
      else if (arriving) await place(s.key, arrivalsNow([...sessions, ...asleep], mainNow() ?? null).get(s.key)?.suggest ?? null);   // (its outline)
      else {                                             // anywhere free
        const r = room();
        await place(s.key, freeSpot(r.sessions.filter((x) => x.place && x.key !== s.key).map((x) => ({ ...x.place!, r: blockR(!!x.main) })), designOf(getWorld().dress).lamp, blockR(!!r.sessions.find((x) => x.key === s.key)?.main)));
      }
      publish();
      return Response.json({ ok: true, place: getWorld().placed[s.key] ?? null });
    }
    // ---------- parts as code (FUN-209): the page fetches each to build it, and says how that went ----------
    if (p === "/api/parts") {
      // (not built yet: say why. No page open; or the open ones are an older build, from before parts, or before this part)
      const seen = [...pages].map((ws: any) => ws.data.seen as Seen | undefined).filter((x): x is Seen => !!x);
      const why = !pages.size ? "not built yet: no page of the room is open (open one, or run wohn page)"
        : seen.length && build && seen.every((x) => x.build !== build) ? "not built yet: the open page is an older version of Wohn (it reloads itself when no one's at it; or reload it)"
        : "not built yet (a page should build it in a moment)";
      return Response.json({ parts: partsNow().map((x) => ({ ...x, ...(partState.get(x.name)?.v === x.v ? partState.get(x.name) : { state: why }), ...(ownedState(x.name) ?? {}) })) });
    }
    if ((p === "/api/parts/own" || p === "/api/parts/unown") && req.method === "POST") {
      const b = await json(req), name = String(b.name ?? "");
      const r = p.endsWith("/own") ? own(name, designOf(getWorld().dress)) : unown(name);
      if ("error" in r) return bad(r.error, 409);
      await commit(p.endsWith("/own") ? `Made yours: ${r.label}` : `Back to the built-in: ${r.label}`, ["parts"]);
      publish();
      return Response.json(r);
    }
    if (p === "/api/parts/diff") return Response.json({ diff: await builtinDiff(url.searchParams.get("name") ?? "") });
    if (p === "/api/parts/state" && req.method === "POST") {
      const b = await json(req);
      if (!partName(b.name ?? "")) return bad("no such part");
      if (build && b.build !== build) return Response.json({ ok: false, stale: true });   // (a page on an older build: its word doesn't count)
      partState.set(b.name, { v: Number(b.v) || 0, ok: !!b.ok, ...(Array.isArray(b.overlaps) && b.overlaps.length ? { overlaps: b.overlaps.slice(0, 8).map(String) } : {}), ...(b.error ? { error: String(b.error).slice(0, 500) } : {}), ...(b.standsIn ? { standsIn: String(b.standsIn) } : {}), at: Date.now() });
      if (!b.ok) console.error(`wohn: the part ${b.name} didn't build: ${b.error}`);
      return Response.json({ ok: true });
    }
    if (p.startsWith("/api/parts/") && p.endsWith(".js")) {
      const r = partJs(p.slice(11, -3));
      return "error" in r ? new Response(r.error, { status: 422 }) : new Response(r.js, { headers: { "content-type": "text/javascript", "cache-control": "no-cache" } });
    }
    // ---------- the room's folder, kept in git (FUN-208): where it is, its changes, taking one back ----------
    if (p === "/api/home") return Response.json({ ...homeNow(), history: await history(Number(url.searchParams.get("n")) || 20) });
    if (p === "/api/home/undo" && req.method === "POST") {
      const namesWere = { ...(getWorld().renamed ?? {}) };
      const r = await undo();
      if ("error" in r) return bad(r.error, 409);
      await loadWorld(); publish(true);                  // (the room as it is now on disk)
      // (a rename taken back: the session goes back to the name it had, FUN-218)
      const namesNow = getWorld().renamed ?? {};
      for (const [o, n] of Object.entries(namesWere)) {
        if (namesNow[o] === n) continue;
        const s = [...sessions, ...asleep].find((x) => !inMain(x) && (renames.get(x.key) ?? x.name) === n);
        const back = namesNow[o] ?? o;
        if (s && back !== n) { const why = await renameSession(s, back, false); if (why) console.error(`wohn: couldn't put ${n}'s name back: ${why}`); }
      }
      publish(true);
      return Response.json(r);
    }
    // ---------- the room's setup (FUN-212): the board's source, the person's own keys ----------
    if (p === "/api/setup") {
      const body = req.method === "POST" ? await json(req) : null;
      if (body && "name" in body) {                     // (the agent's name: FUN-217)
        const n = cleanName(body.name);
        if (!n) return bad("a name is one line of 1 to 40 characters");
        const other = sessions.find((s) => !inMain(s) && s.name.toLowerCase() === n.toLowerCase());
        if (other) return bad(`another session is called ${other.name}`, 409);
        const w = getWorld();
        if (n !== w.main.name) {
          w.main.was = [...new Set([w.main.name, ...(w.main.was ?? [])])].filter((x) => x.toLowerCase() !== n.toLowerCase()).slice(0, 5);
          w.main.name = n;
          await saveWorld(); publish(true);
          writeBrief(w.main.cwd).catch(() => {});
          void poll();
        }
      } else if (body && "agent" in body) {           // (which tool runs the room's agent: FUN-247)
        const by = typeof body.from === "string" && body.from ? find(body.from) : null, m = mainNow();
        const r = await switchAgent(String(body.agent), !!body.confirm, !!(by && m && by.key === m.key), { ...(typeof body.handover === "string" ? { handover: body.handover.slice(0, 20_000) } : {}) });
        if (!r.ok) return Response.json(r, { status: r.warn ? 200 : 409 });
        return Response.json({ ...r, setup: setupNow(), how: boardLine(), name: getWorld().main.name, was: getWorld().main.was ?? [], agent: mainAgent().id });
      } else if (body) {
        const b = body, cur = setupNow(), asked: Record<string, string> = b.keys ?? {};
        // (the room's agent's model, FUN-265: its start passes it; set now, it's carried on on it once it's between turns)
        if ("model" in b) {
          const v = typeof b.model === "string" ? b.model.trim() : "";
          if (mainAgent().id !== "claude") return bad(`the room's agent runs on ${mainAgent().name}: choose its model from its window`);
          if (v !== "default" && !/^[a-z][a-z0-9.-]{1,60}(\[1m\])?$/i.test(v)) return bad("setup model <id> (as claude-opus-5-6) or default");
          const w = getWorld();
          if (v === "default") delete w.main.model; else w.main.model = v;
          await saveWorld(); publish(true);
          mainModelTo = w.main.model ?? "its default"; renameWhenIdle();
        }
        const pg = "playground" in b ? b.playground : cur.playground;   // (FUN-262: where its things to try come from)
        const arrivals = "arrivals" in b ? b.arrivals : cur.arrivals;   // (FUN-279: ask, or auto)
        const voice = "voice" in b ? (b.voice === "none" ? undefined : b.voice) : cur.voice;   // (FUN-332: the key file's path)
        if ("voice" in b && b.voice !== "none" && !cleanSetup({ voice: b.voice }).voice) return bad("setup voice <file> (a path from / or ~) | none");
        const reader = "reader" in b ? (b.reader === "default" ? undefined : b.reader) : cur.reader;   // (FUN-333: who reads replies aloud)
        if ("reader" in b && b.reader !== "default" && !cleanSetup({ reader: b.reader }).reader) return bad(`setup reader ${Object.keys(READERS).join("|")}|<voice id>|default`);
        // (FUN-355: the languages the person speaks to the room; any, unset)
        const languages = "languages" in b ? (b.languages === "any" ? undefined : cleanLanguages(b.languages)) : cur.languages;
        if ("languages" in b && b.languages !== "any" && !languages) return bad("setup languages en,zh (two- or three-letter codes) | any");
        let next = cleanSetup({ board: b.board ?? cur.board, keys: { ...cur.keys, ...asked }, playground: pg, arrivals, voice, reader, languages });
        // (a letter another action has: this one keeps the key it had, not Wohn's)
        const clash = Object.keys(asked).filter((a) => a in KEYS_DEFAULT && asked[a] !== KEYS_DEFAULT[a as KeyAction] && next.keys[a as KeyAction] !== asked[a]);
        if (clash.length) { const keep = { ...asked }; for (const a of clash) delete keep[a]; next = cleanSetup({ board: next.board, keys: { ...cur.keys, ...keep }, playground: pg, arrivals, voice, reader, languages }); }
        getWorld().setup = next;
        await saveWorld(); publish(true);
        if ("playground" in b) void refreshPlayground(next.playground, getWorld().playground?.dir ?? null, () => publish(true));
        // (the main session reads its brief when it starts: the next start has the new board line; this one hears it now)
        writeBrief(getWorld().main.cwd).catch(() => {});
      }
      const w = getWorld(), m = mainNow();
      return Response.json({ setup: setupNow(), voice: canHear(keyFile(setupNow().voice)), how: boardLine(), name: w.main.name, was: w.main.was ?? [], model: w.main.model ?? null,
        agent: mainAgent().id, agents: agents.filter((a) => a.roomAgent).map((a) => ({ id: a.id, name: a.name })),
        ...(m && m.name !== w.main.name ? { renaming: `It carries on as ${w.main.name} once its turn is over (the same conversation).` } : {}) });
    }
    // a session's own look and name (FUN-218)
    if (p === "/api/look" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      const w = getWorld(), name = renames.get(s.key) ?? s.name, l = cleanLook({ ...(lookOf(s, name) ?? {}), ...b.look });
      if (inMain(s)) { if (l) w.main.look = l; else delete w.main.look; }
      else {
        w.blocks = { ...(w.blocks ?? {}) };
        if (l) w.blocks[name] = l; else delete w.blocks[name];
      }
      await saveWorld(); publish();                      // (kept in room.json, a change in the room's history: "Block: …")
      return Response.json({ ok: true, look: l });
    }
    if (p === "/api/rename" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      const why = await renameSession(s, b.name);
      publish(true);
      return why ? bad(why, 409) : Response.json({ ok: true, name: cleanName(b.name), later: renames.has(s.key) || (inMain(s) && mainNow()?.name !== getWorld().main.name) });
    }
    // stopped from its window (FUN-244): a session that can be (one Wohn started); asleep after, on the desk where it was
    if (p === "/api/stop" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      if (inMain(s)) return bad("the room's agent isn't stopped from here", 409);
      if (s.status === "asleep") return Response.json({ ok: true });
      if (!s.id || !agentOf(s).can(s).stop) return bad(`${s.name} runs in ${s.host ?? "a terminal"}: stop it there`, 409);
      const r = await agentOf(s).stop(s.id);
      if (!r.ok) return bad(r.out || "it didn't stop", 409);
      console.error(`wohn: ${s.name} stopped from its window`);
      await poll(); publish(true);
      return Response.json({ ok: true });
    }
    if (p === "/api/wake" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      if (s.status !== "asleep") return Response.json({ ok: true, awake: true, key: s.key });
      const note = await wake(s);
      return Response.json({ ok: !note, note }, { status: note ? 502 : 200 });
    }
    if (p === "/api/say" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      if (typeof b.text !== "string" || (!b.text.trim() && !(b.pictures?.length))) return bad("nothing to say");
      if (!agentFor(s).can.say) return bad(`${nameOf(s)} runs in ${s.host ?? "a terminal"}: say it there`, 409);   // (read only: Codex in a terminal with no daemon)
      // a background session in a dialog (a question, a permission prompt) would take the line as its answer: say so,
      // unless asked to put the dialog aside first ("Skip the question and send")
      if (typedOnScreen(s) && s.status === "waiting") {
        if (!b.skip) return Response.json({ error: `${nameOf(s)} is asking you something: answer it, or skip it and send`, asking: true }, { status: 409 });
        const d = await dismiss(s).catch((e) => ({ ok: false, error: (e as Error).message }));
        if (!d.ok) return bad(`Its question couldn't be put aside: ${d.error}`, 409);
      }
      // (to a topic, from the talk bar aimed at it: the topic named first, and a line in its log: FUN-228)
      const t = typeof b.topic === "string" ? topicShow(b.topic)?.topic : undefined;
      // (from another session, by `wohn say` inside it: marked, so it isn't taken for the person: FUN-247)
      const from = typeof b.from === "string" && b.from ? find(b.from) : null;
      if (from && from.key === s.key) return bad(`that's you: to answer the person, just reply (your reply is what they read)`, 409);
      // (# a topic, @ a session, named in it: a block after it, a line each; nothing sent to them: FUN-251)
      const words = withRefs(String(b.text ?? ""), referables());
      const said = from && from.key !== s.key ? `[From ${nameOf(from)}] ${words}` : words;
      const topical = t ? `[Topic: ${t.title} (${t.id})${t.project ? `, ${t.project}` : ""}]\n${said}` : said;
      // (spoken in voice mode: the room's note first, so the session answers for the ear: FUN-332/333)
      const text = b.spoken === true && !from ? `${SPOKEN_NOTE}\n${topical}` : topical;
      let r;
      try { r = await sayOrHold(s, text, b.pictures); }
      catch (e) { const m = (e as Error)?.message ?? String(e); return bad(m, /^Too long/.test(m) ? 413 : /asking you something/.test(m) ? 409 : 502); }
      if (t) {
        const who = getWorld().me?.name || "You", words = b.text.replace(/\s+/g, " ").trim();
        await topicChange(t.id, { op: "log", text: `${who} to ${nameOf(s)}: "${words.length > 200 ? words.slice(0, 199) + "…" : words}"` });
        publish();
      }
      return Response.json(r);
    }
    // the test loop (FUN-250, `wohn loop`): started and ended by the room's agent when the person asks for one
    if (p === "/api/loop") {
      const w = getWorld();
      if (req.method !== "POST") return Response.json({ loop: w.loop ?? null, text: w.loop ? loopText(w.loop) : null });
      const b = await json(req);
      if (b.op === "start") {
        if (running(w.loop)) return bad(`a test loop is running already (${w.loop.id}): end it first`, 409);
        if (typeof b.plan !== "string" || !b.plan.trim()) return bad("a test loop needs its plan");
        const by = typeof b.from === "string" && b.from ? find(b.from) : null;
        w.loop = newLoop(b.plan.trim().slice(0, 4000), by ? nameOf(by) : "the person", Number(b.stall) || 10, !!b.warned);
        const m = mainNow();
        if (m) (w.doing ??= {})[m.key] = { text: `Test loop started: ${w.loop.plan.replace(/\s+/g, " ")}`.slice(0, 200), at: Date.now() };
        await saveWorld(); publish(true);
        return Response.json({ loop: w.loop, text: loopText(w.loop) });
      }
      if (b.op === "end") {
        if (!running(w.loop)) return bad("no test loop is running", 409);
        w.loop.ended = { at: Date.now(), how: "done", text: typeof b.result === "string" && b.result.trim() ? b.result.trim().slice(0, 4000) : "ended" };
        const m = mainNow();
        if (m) (w.doing ??= {})[m.key] = { text: `Test loop done: ${w.loop.ended.text.replace(/\s+/g, " ")}`.slice(0, 200), at: Date.now() };
        await saveWorld(); publish(true);
        return Response.json({ loop: w.loop, text: loopText(w.loop) });
      }
      return bad("op: start or end");
    }
    // told when a session is next idle (FUN-247, `wohn watch`): whoever asked (a session, else the room's agent)
    if (p === "/api/watch" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      const by = (typeof b.by === "string" && b.by ? find(b.by) : null) ?? mainNow();
      if (!by) return bad("no one to tell: the room's agent isn't running");
      if (by.key === s.key) return bad("a session can't watch itself");
      // (where its conversation ends now: anything after it is work done, even a turn quicker than a look at it)
      const end = await transcriptEnd(s).catch(() => 0);
      watches.set(`${s.key}\u0000${by.key}`, { of: s.key, by: by.key, name: nameOf(s), sawWork: s.status !== "idle", end, at: Date.now() });
      return Response.json({ ok: true, name: nameOf(s), now: s.status });
    }
    if (p === "/api/now") {
      const s = find(url.searchParams.get("key"));
      if (!s) return bad("no such session", 404);
      return Response.json(await nowOf(s));
    }
    // ---------- topics (FUN-228): `wohn topic …`; files in ~/.wohn/topics, kept in the room's git ----------
    if (p === "/api/topics") return Response.json({ topics: topicsNow({ project: url.searchParams.get("project") ?? undefined, all: url.searchParams.has("all") }) });
    if (p === "/api/topic") {
      if (req.method !== "POST") {
        const r = topicShow(url.searchParams.get("id") ?? "");
        return r ? Response.json(r) : bad("no such topic: wohn topic ls --all lists them", 404);
      }
      const b = await json(req);
      // (closed or opened again: by you from the room's page, or by the session `wohn topic` runs in, FUN-252)
      if (b.op === "done" || b.op === "open") {
        const by = b.by === "you" ? "you, in the room" : typeof b.from === "string" && b.from ? find(b.from) : null;
        b.by = typeof by === "string" ? by : by ? nameOf(by) : undefined;
      }
      const r = b.op === "new" ? await topicNew(String(b.project ?? ""), String(b.title ?? ""), b.session ? String(b.session) : undefined)
        : await topicChange(String(b.id ?? ""), b as TopicOp);
      if ("error" in r) return bad(r.error);
      publish();
      return Response.json({ ok: true, topic: r });
    }
    // ---------- `wohn ask`: a question that doesn't stop the session ----------
    if (p === "/api/posed" && req.method === "POST") {
      const b = await json(req), w = getWorld();
      // (who asks: the session `wohn ask` runs in, by its id, or its process; else the one named; else the main session)
      const pid = Number(b.pid) || 0;
      const byPid = pid ? [...sessions, ...asleep].find((x) => x.pid === pid) : undefined;
      const s = b.session || pid ? (b.session ? find(b.session) : null) ?? byPid ?? null : mainNow();
      if (!s) return bad(b.session ? `Wohn doesn't see a session ${b.session} (--session <name> says which)` : "the main session isn't running");
      const text = typeof b.text === "string" ? b.text.replace(/\s+/g, " ").trim().slice(0, 600) : "";
      if (!text) return bad(`what to ask: wohn ask "<question>" [-o <option>]… [--multi]`);
      const options = (Array.isArray(b.options) ? b.options : []).filter((o: unknown): o is string => typeof o === "string" && !!o.trim())
        .map((o: string) => o.replace(/\s+/g, " ").trim().slice(0, 160)).slice(0, 9);
      w.posedN = (w.posedN ?? 0) + 1;
      const id = `q${w.posedN}`;
      w.posed = [...(w.posed ?? []), { id, key: s.key, text, ...(options.length ? { options } : {}), ...(b.multi && options.length > 1 ? { multi: true } : {}), at: Date.now() }].slice(-40);
      await saveWorld(); publish();
      return Response.json({ ok: true, id, session: nameOf(s) });
    }
    if (p === "/api/posed/done" && req.method === "POST") {
      const b = await json(req), q = (getWorld().posed ?? []).find((x) => x.id === b.id);
      if (!q) return bad(`no open question ${b.id}`, 404);
      unpose(q.id); await saveWorld(); publish();
      return Response.json({ ok: true });
    }
    if (p === "/api/posed/answer" && req.method === "POST") {
      const b = await json(req), q = (getWorld().posed ?? []).find((x) => x.id === b.id);
      if (!q) return bad("that question has been answered, or taken back", 404);
      const s = find(q.key);
      if (!s) { unpose(q.id); await saveWorld(); publish(); return bad("the session that asked has ended", 410); }
      const picks = (Array.isArray(b.picks) ? b.picks : []).filter((x: unknown): x is string => typeof x === "string" && !!x.trim());
      const words = typeof b.text === "string" ? b.text.trim().slice(0, 4000) : "";
      if (!picks.length && !words) return bad("pick one, or say something");
      // (in a dialog on its screen just now: the line would land in it)
      if (typedOnScreen(s) && s.status === "waiting") return bad(`${nameOf(s)} has a question on its screen just now: answer that first`, 409);
      const ans = [picks.join(", "), words].filter(Boolean).join(picks.length ? " — " : "");
      let r;
      try { r = await sayOrHold(s, `Answer to your question ${q.id} ("${q.text}"): ${ans}`); } catch (e) { return bad(String(e), 502); }
      unpose(q.id); await saveWorld(); publish();
      return Response.json({ ok: true, ...r, session: nameOf(s) });
    }
    if (p === "/api/doing" && req.method === "POST") {
      const b = await json(req), w = getWorld();
      const s = b.session ? find(b.session) : mainNow();
      if (!s) return bad(b.session ? `no such session: ${b.session}` : "the main session isn't running");
      if (b.done) { if (w.doing) { delete w.doing[s.key]; if (!Object.keys(w.doing).length) delete w.doing; } }
      else {
        const d = cleanDoing({ text: b.text, at: Date.now(), waiting: !!b.waiting });
        if (!d) return bad("say what it's doing: wohn doing <text>");
        (w.doing ??= {})[s.key] = d;
      }
      await saveWorld(); publish();
      return Response.json({ ok: true, session: s.name });
    }
    // what was held for a sleeper and not sent (FUN-299): tried again, or taken back by the page (into its message box)
    if (p === "/api/held" && req.method === "POST") {
      const b = await json(req), w = getWorld(), h = (w.held ?? []).find((x) => x.id === b.id);
      if (!h) return bad("nothing held by that id", 404);
      if (b.op === "retry") {
        if (h.state !== "failed") return bad("it's still on its way");
        h.state = "held"; delete h.why; h.at = Date.now(); heldTried.delete(h.line);
      } else if (b.op === "drop") {
        if (h.state === "going") return bad("it's going in now");
        w.held = (w.held ?? []).filter((x) => x !== h); if (!w.held.length) delete w.held;
      } else return bad("retry or drop");
      await saveWorld(); publish();
      return Response.json({ ok: true });
    }
    // the first line of a reply to a spoken message, from a background session's screen before the disk has it
    // (FUN-343): { line, whole }, {} while there's none yet, { none: true } where the screen isn't read
    if (p === "/api/firstline" && req.method === "POST") {
      const b = await json(req), s = find(typeof b?.key === "string" ? b.key : null);
      if (!s || s.kind !== "background" || !s.id) return Response.json({ none: true });   // (a background one is Claude Code's)
      const f = await lookForFirstLine(s.id, typeof b?.words === "string" ? b.words.slice(0, 400) : "");
      return Response.json(f ?? {});
    }
    if (p === "/api/said") {
      const s = find(url.searchParams.get("key"));
      if (!s) return bad("no such session", 404);
      const q = url.searchParams, f = q.get("from"), b = q.get("before");
      // (from=-1: words held while it slept; what it says once they went in, or nothing yet while it's still waking)
      if (f === "-1") {
        const at = heldFrom.get(s.key);
        if (s.status === "asleep" || at === undefined) return Response.json({ items: [], queue: [], next: -1, errors: [], more: false, status: s.status === "asleep" || heldOf(lineOf(s)).some((h) => h.state !== "failed") ? "busy" : s.status, waitingFor: null, pending: null });
        const read = unSpoken(withPictures(await readTail(s, at), s));
        return Response.json({ ...read, status: s.status, waitingFor: s.waitingFor ?? null, pending: await pending(s) });
      }
      try {
        // (pictures a tool step read or a reply named, shown inline: FUN-256)
        // (a spoken message's note from the room is the session's, not yours to read again: FUN-333)
        const read = unSpoken(withPictures(f !== null ? await readTail(s, Number(f) || 0)
          : await readPage(s, b === null ? null : Number(b) || 0, Number(q.get("limit")) || undefined), s));
        return Response.json({ ...read, status: s.status, waitingFor: s.waitingFor ?? null, pending: await pending(s) });
      } catch (e) { if (e instanceof NoTranscript) return bad(e.message, 404); throw e; }
    }
    // what's new since a page's build (FUN-166): the commits since, by their tickets
    if (p === "/api/news") return Response.json({ build, news: await newsSince(url.searchParams.get("since") ?? "") });
    if (p === "/api/ask" || (p === "/api/answer" && req.method === "POST")) {
      const b = p === "/api/answer" ? await json(req) : { key: url.searchParams.get("key") };
      const s = find(b.key);
      if (!s) return bad("no such session", 404);
      try {
        if (p === "/api/ask") return Response.json({ dialog: s.status === "waiting" ? await dialog(s) : null });
      } catch (e) { return bad((e as Error).message, 409); }
      if (s.status !== "waiting") return bad("it isn't waiting on anything now", 409);
      // one choice {n, label}; one with words {n, label, text} (Type something else; No, and tell Claude…); several
      // {picks: [{n, label}], text?} (a multi-select, text in its own row) (FUN-190)
      const ok = (c: any) => c && Number.isInteger(c.n) && c.n >= 1 && c.n <= 20 && typeof c.label === "string";
      const text = typeof b.text === "string" ? b.text : undefined;
      if (Array.isArray(b.picks) ? !b.picks.every(ok) || b.picks.length > 20 : !ok(b)) return bad("which one: {n, label, text?} or {picks: [{n, label}], text?}");
      const r = await (Array.isArray(b.picks) ? answerMany(s, b.picks, text) : text !== undefined ? answerTyped(s, b.n, b.label, text) : answer(s, b.n, b.label))
        .catch((e) => ({ ok: false, error: (e as Error).message }));
      if (r.ok) setTimeout(poll, 600);
      return Response.json(r, { status: r.ok ? 200 : 409 });
    }
    // ---------- what Claude shows you (FUN-157): `wohn show <url or file> [title]`, a slip until you open or dismiss it ----------
    if (p === "/api/show" && req.method === "POST") {
      const b = await json(req);
      if (typeof b.url !== "string" || !b.url.trim()) return bad("what to show: {url, title?}");
      const w = getWorld(), id = crypto.randomUUID().slice(0, 8);
      let url = b.url.trim(), file: string | undefined;
      // a file on this Mac: served to the page by its slip's id only (never any other path)
      if (/^(\/|~\/|file:\/\/)/.test(url)) {
        const path: string = url.replace(/^file:\/\//, "").replace(/^~(?=\/)/, process.env.HOME ?? "~");
        if (!(await Bun.file(path).exists())) return bad(`no such file: ${path}`, 404);
        file = path;
        url = `/api/shown/file/${id}/${encodeURIComponent(path.split("/").pop() || "file")}`;
      } else if (!/^https?:\/\//.test(url)) return bad("a link (http or https) or a file's path");
      const by = find(b.session), from = typeof b.from === "string" && b.from ? b.from : by ? nameOf(by) : w.main.name;
      const title = (typeof b.title === "string" && b.title.trim()) || (file ? file.split("/").pop()! : url);
      const x: Shown = { id, url, title: title.slice(0, 200), from, at: Date.now(), ...(file ? { file } : {}), ...(by ? { by: by.key } : {}) };
      w.shown = [...(w.shown ?? []), x].slice(-12);
      w.shownLog = [...(w.shownLog ?? []), x].slice(-300);   // (kept after the slip goes: FUN-259/260)
      await saveWorld(); publish();
      return Response.json({ ok: true, id });
    }
    if (p === "/api/shown/done" && req.method === "POST") {
      const b = await json(req), w = getWorld();
      const keep = (w.shown ?? []).filter((x) => b.all ? false : x.id !== b.id);
      // (who put slips away, in the log: one went without anyone opening it, FUN-259)
      if (keep.length !== (w.shown ?? []).length)
        console.log(`wohn: slip${b.all ? "s all" : ` ${String(b.id).slice(0, 12)}`} put away (${req.headers.get("x-wohn-by") ?? (req.headers.get("user-agent")?.includes("Mozilla") ? "a page" : "a command")})`);
      if (keep.length !== (w.shown ?? []).length) { w.shown = keep; await saveWorld(); publish(); }
      return Response.json({ ok: true });
    }
    // a file you're shown, by its slip's id: /api/shown/file/<id>/<its name>, and beside it (so a README's pictures and its
    // links to the files next to it work: FUN-175) pictures, videos and other Markdown or text from its own folder, never
    // above it. Text goes out as UTF-8; Markdown as a page (mdPage), unless ?raw.
    // A slip's file stays reachable after the slip goes, as long as the room's log keeps it (the last 300; FUN-259).
    // ?download sends it as an attachment, by its own name.
    if (p === "/api/shown/file") {           // (slips from before: the path form)
      const x = shownById(url.searchParams.get("id"));
      return x?.file ? Response.redirect(`/api/shown/file/${x.id}/${encodeURIComponent(x.file.split("/").pop() || "file")}`, 302) : bad("no such file", 404);
    }
    if (p.startsWith("/api/shown/file/")) {
      const [, id, ...rest] = p.slice("/api/shown/file".length).split("/");
      const x = shownById(id);
      if (!x?.file) return bad("no such file", 404);
      const dir = x.file.slice(0, x.file.lastIndexOf("/") + 1), want = decodeURIComponent(rest.join("/"));
      const path = resolvePath(dir, want);
      const own = path === x.file;
      if (!own && (!path.startsWith(dir) || !/\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|md|markdown|txt)$/i.test(path))) return bad("not beside the file shown", 404);
      const f = Bun.file(path);
      if (!(await f.exists())) return bad("no such file", 404);
      const safe = { "content-security-policy": "default-src 'none'; img-src 'self' https: data:; media-src 'self' https:; style-src 'unsafe-inline'", "x-content-type-options": "nosniff" };
      if (url.searchParams.has("download")) {
        const name = path.split("/").pop()!, ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
        return new Response(f, { headers: { "content-type": f.type.split(";")[0] || "application/octet-stream", "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`, ...safe } });
      }
      if (/\.(md|markdown)$/i.test(path) && !url.searchParams.has("raw"))
        return new Response(mdPage(await f.text(), path.split("/").pop()!), { headers: { "content-type": "text/html; charset=utf-8", ...safe } });
      const type = f.type.split(";")[0], text = /^text\/|json|xml|javascript/.test(type) && !/svg/.test(type);
      return new Response(f, { headers: { "content-type": text ? `${type}; charset=utf-8` : type, "content-disposition": "inline", ...safe } });
    }
    // ---------- a session's model, chosen from its window (FUN-265): each agent its own way (server/agents/*) ----------
    if (p === "/api/models" && req.method !== "POST") {
      const s = find(url.searchParams.get("key")), m = s ? agentOf(s).models : undefined;
      if (!s || !m) return bad("no such session, or its model can't be chosen from here", 404);
      try { return Response.json({ now: m.now(s), can: m.can(s), models: await m.list(s) }); }
      catch (e) { return bad(`couldn't list its models: ${(e as Error).message}`, 502); }
    }
    if (p === "/api/model" && req.method === "POST") {
      const b = await json(req), s = find(b.key), m = s ? agentOf(s).models : undefined;
      if (!s || !m) return bad("no such session, or its model can't be chosen from here", 404);
      if (typeof b.id !== "string" || !b.id) return bad("which model: {key, id, effort?}");
      if (!m.can(s)) return bad("it can't be switched from here now", 409);
      // (switched by carrying it on, restarted on the model: the room does it, as for a rename, FUN-265)
      if (m.byRestart) {
        const choice = (await m.list(s)).find((x) => x.id === b.id);
        if (!choice) return bad(`not one of its models: ${b.id}`, 409);
        // (the room's agent: its model is the room's to keep, room.json, and its own start passes it: FUN-265)
        if (inMain(s)) {
          getWorld().main.model = choice.id; await saveWorld();
          mainModelTo = choice.id; renameWhenIdle(); publish(true);
          return Response.json({ ok: true, out: `restarting on ${choice.name}`, restart: true });
        }
        switches.set(s.key, { id: choice.id, name: choice.name });
        void renameWorking().then(() => publish(true));
        return Response.json({ ok: true, out: `restarting on ${choice.name}`, restart: true });
      }
      const r = await m.set(s, b.id, typeof b.effort === "string" && b.effort ? b.effort : undefined);
      if (r.ok) setTimeout(() => publish(true), 300);
      return Response.json(r, { status: r.ok ? 200 : 409 });
    }
    // ---------- a session's project, set by the person (FUN-274): a folder, "none", or null for the room's own ----------
    if (p === "/api/project" && req.method === "POST") {
      const b = await json(req), s = find(b.key);
      if (!s) return bad("no such session", 404);
      const w = getWorld(), line = lineOf(s);
      if (b.folder === null || b.folder === undefined || b.folder === "") { if (w.projectFor) delete w.projectFor[line]; }
      else if (b.folder === "none") w.projectFor = { ...(w.projectFor ?? {}), [line]: "none" };
      else {
        const f = typeof b.folder === "string" ? resolvePath(b.folder.replace(/^~(?=\/|$)/, process.env.HOME ?? "~")) : "";
        if (!f || !existsSync(f)) return bad("no such folder");
        w.projectFor = { ...(w.projectFor ?? {}), [line]: projectOf(f)?.folder ?? f };
      }
      await saveWorld(); publish(true);
      return Response.json({ ok: true, project: projectFor(s) });
    }
    // ---------- the Playground (FUN-262): things to try, from their own repo (server/playground.ts) ----------
    if (p === "/api/playground" && req.method !== "POST") {
      await playgroundAgain();
      const w = getWorld(), pg = playgroundNow();
      return Response.json({ ...pg, entries: pg.entries.map((e) => ({ ...e, tried: !!e.path && !!w.runs?.[e.path] })) });
    }
    if (p === "/api/playground/try" && req.method === "POST") {
      const b = await json(req), w = getWorld(), src = setupNow().playground ?? PLAYGROUND_DEFAULT;
      if (src === "none") return bad("this room has no Playground (wohn setup playground <owner/name>)");
      await refreshPlayground(src, w.playground?.dir ?? null, () => {});      // (the index as it is now)
      // 1. what it needs, first: Wohn installs nothing, it says what's missing (and clones nothing for it)
      const known = playgroundNow().entries.find((x) => x.id === b.id);
      if (!known) return bad("there's no such thing in the Playground", 404);
      const lacking = known.needs.filter((n) => n.ok === false && !n.optional);   // (one not checked doesn't hold it back)
      if (lacking.length) return Response.json({ ok: false, missing: lacking.map((n) => ({ what: n.what, ...(n.how ? { how: n.how } : {}) })) }, { status: 409 });
      // 2 to 5, once for both when Try is pressed twice on the same thing: one copy, one session (FUN-308)
      const once: Promise<Response> = trying.get(known.id) ?? tryEntry(known, b, src).finally(() => trying.delete(known.id));
      trying.set(known.id, once);
      const answer: Response = await once;
      return answer.clone() as Response;               // (each press its own copy of the one answer)
    }
    // ---------- the kanban on the wall (FUN-159): `wohn board`, Linear's issues as its list_issues gives them ----------
    if (p === "/api/board" && req.method === "POST") {
      const b = await json(req), w = getWorld(), src = setupNow().board;
      // (a board read from a file, or none: there's nothing to post to, and the room's setup says so: FUN-212)
      if (src.source === "file") return bad(`this room's board is the file ${src.file} in the room's folder: edit that instead`);
      if (src.source === "none") return bad("this room has no board (its setup says none)");
      const raw: any[] = Array.isArray(b) ? b : Array.isArray(b?.issues) ? b.issues : Array.isArray(b?.nodes) ? b.nodes : [];
      const cards = raw.map((x): Card | null => {
        // (Linear's list_issues, GitHub's `gh issue list --json number,title,state,url,updatedAt`, or plain {id, title, status})
        const gh = typeof x?.number === "number";
        const id = gh ? `#${x.number}` : String(x?.identifier ?? x?.id ?? "");
        const st = String(x?.status?.name ?? x?.state?.name ?? x?.status ?? x?.state ?? "");
        const status = gh ? (/closed/i.test(st) ? "Done" : (x.labels ?? []).some((l: any) => /progress/i.test(l?.name ?? "")) ? "In Progress" : "Todo") : st;
        if (!/^[\w#.-]{1,24}$/.test(id) || !status || typeof x?.title !== "string") return null;
        const at = Date.parse(x.completedAt ?? x.canceledAt ?? x.updatedAt ?? "") || Date.now();
        // (its description, Markdown as Linear gives it, for the card up close: FUN-171)
        const desc = typeof x.description === "string" && x.description.trim() ? x.description.slice(0, 6000) : undefined;
        return { id, title: x.title.slice(0, 160), status, url: typeof x.url === "string" ? x.url : "", at, ...(desc ? { desc } : {}) };
      }).filter((c): c is Card => !!c);
      if (!cards.length && !b?.clear) return bad("no cards in that: Linear's list_issues JSON ({issues: [...]}), gh issue list --json …, or an array of {id, title, status, url}");
      const by = new Map((b?.merge ? w.board?.cards ?? [] : []).map((c) => [c.id, c]));
      for (const c of cards) by.set(c.id, c);
      // (where they're from, as the post says: FUN-294; merged in, a post that doesn't say keeps what was said)
      const from = cleanFrom(b?.from) ?? (b?.merge ? w.board?.from : undefined);
      w.board = { at: Date.now(), cards: [...by.values()], ...(from ? { from } : {}) };
      await saveWorld(); publish();
      return Response.json({ ok: true, cards: w.board.cards.length });
    }
    if (p === "/api/picture") {
      const q = url.searchParams, s = find(q.get("key"));
      // (a picture a conversation showed, by its path: only those, FUN-256)
      if (q.has("path")) {
        const f = pictureAt(q.get("path"));
        return f ? new Response(f, { headers: { "content-type": f.type, "cache-control": "private, max-age=600" } }) : bad("no such picture", 404);
      }
      const pic = await picture(s, { file: q.get("file") ?? undefined, at: q.has("at") ? Number(q.get("at")) : undefined, i: Number(q.get("i")) || 0 });
      return pic ? new Response(pic.bytes, { headers: { "content-type": pic.type, "cache-control": "private, max-age=86400" } }) : bad("no such picture", 404);
    }
    // what was said, written down (FUN-332): the recording in the body, held in memory for this request only
    if (p === "/api/hear" && req.method === "POST") {
      const len = Number(req.headers.get("content-length") ?? 0);
      if (len > MAX_BYTES) return bad("too long a recording", 413);
      const audio = new Uint8Array(await req.arrayBuffer());
      const r = await hear(keyFile(setupNow().voice), audio, req.headers.get("content-type") ?? "", setupNow().languages);
      return "error" in r ? bad(r.error, r.status) : Response.json(r);
    }
    // a reply read aloud (FUN-333): its text in, an id back; then the reading itself, streamed, by that id (an audio
    // element can only GET, and iOS plays only from a tap, so the page unlocks its player in the tap and plays this)
    if (p === "/api/speak" && req.method === "POST") {
      const b = await json(req);
      const whole = speakableText(typeof b?.text === "string" ? b.text.slice(0, 200_000) : "");
      if (!whole) return bad("nothing in it to read aloud", 400);
      // (voice mode: the first part by itself, about 600 letters to a sentence end; "rest" is what follows it: FUN-333)
      // (FUN-343: "lead", the first line of a spoken turn, short: its first sentence or two, and nothing after it)
      const end = b?.part === "lead" ? firstPartEnd(whole, LEAD_PART) : b?.part === "first" || b?.part === "rest" ? firstPartEnd(whole) : whole.length;
      const text = (b?.part === "rest" ? whole.slice(end) : whole.slice(0, end)).trim();
      if (!text) return bad("nothing more in it to read aloud", 400);
      const more = b?.part === "first" && end < whole.length;
      if (!canHear(keyFile(setupNow().voice))) return bad("no voice here: the room has no speech key (wohn setup voice <file>)", 404);
      const language = speechLanguage(text), reader = readerId(setupNow().reader);
      const id = new Bun.CryptoHasher("sha256").update(`${reader}\n${language}\n${text}`).digest("hex").slice(0, 32);
      toRead.delete(id); toRead.set(id, { text, language });
      while (toRead.size > 64) toRead.delete(toRead.keys().next().value!);
      return Response.json({ id, language, chars: text.length, ...(more ? { more: true } : {}) });
    }
    if (p.startsWith("/api/speak/") && req.method === "GET") {
      const r = toRead.get(p.slice("/api/speak/".length));
      if (!r) return bad("that reading isn't here any more: ask for it again", 404);
      return speak(keyFile(setupNow().voice), r.text, r.language, setupNow().reader, req.headers.get("range"));
    }
    // a video in a message, of any practical size (FUN-315): in pieces that go on where a dropped connection left off
    if (p === "/api/upload/start" && req.method === "POST") {
      const b = await json(req);
      const r = await startUpload({ kind: "video", ...b });          // (a video, unless it says what else it is)
      return "error" in r ? bad(r.error, r.status) : Response.json(r);
    }
    if (p.startsWith("/api/upload/") && (req.method === "GET" || req.method === "POST")) {
      const id = p.slice("/api/upload/".length);
      if (req.method === "GET") { const r = await uploadAt(id); return r ? Response.json(r) : bad("nothing like it is on its way: send it again", 404); }
      const len = req.headers.get("content-length");
      const r = await putPiece(id, Number(url.searchParams.get("piece")), req.body, len === null ? undefined : Number(len));
      return "error" in r ? bad(r.error, r.status) : Response.json(r);
    }
    // a video dropped in a message (FUN-257), saved in the room's pictures/ as it's dropped: its path, for the line
    // (all at once, up to 200 MB: a page from before FUN-315 still sends it so, until it's reloaded)
    if (p === "/api/upload" && req.method === "POST") {
      const len = req.headers.get("content-length");
      const r = await saveVideo(req.body, req.headers.get("content-type") ?? "", url.searchParams.get("name") ?? "video", len === null ? undefined : Number(len));
      return "error" in r ? bad(r.error, 413) : Response.json(r);
    }
    if (p === "/api/new" && req.method === "POST") {
      const b = await json(req);
      // (not starting with "-": it goes on a command line, where "--help" is an option, not a name)
      if (typeof b.name !== "string" || !/^[\w.][\w.-]{0,39}$/.test(b.name)) return bad("a name of letters, digits, . _ or - (not starting with -)");
      const cwd = typeof b.cwd === "string" && b.cwd ? b.cwd.replace(/^~(?=\/|$)/, process.env.HOME ?? "~") : process.env.HOME!;
      const prompt = typeof b.prompt === "string" ? b.prompt : undefined;
      // (started from inside a session: that one is its parent, FUN-229)
      const by = (typeof b.session === "string" && find(b.session)) || (Number(b.pid) ? [...sessions, ...asleep].find((x) => x.pid === Number(b.pid)) : null);
      if (by) pendingParents.set(b.name, { of: lineOf(by), name: inMain(by) ? getWorld().main.name : by.name, at: Date.now() });
      const agent = typeof b.agent === "string" ? b.agent : undefined;   // (another agent than the default: "codex")
      if (agent && !agents.some((a) => a.id === agent)) return bad(`no agent called ${agent}`);
      const r = await startBackground(b.name, cwd, prompt, undefined, agent);
      if (r.ok) { await poll(); await onDesk(b.name); return Response.json({ ...r, where: whereNew() }); }
      // a folder not trusted yet: ask the person, in the room (FUN-180)
      if (untrusted(r.out)) {
        const t = await askTrust(b.name, cwd, prompt, () => publish(true));
        if (t.ok && by) { trustBy.set(t.id!, by.key); if (trustBy.size > 50) trustBy.delete(trustBy.keys().next().value!); publish(true); }
        if (t.ok) return Response.json({ ok: true, trust: t.id, out: `waiting for you to trust ${cwd}: a slip in the room` });
        return Response.json({ ok: false, out: t.out }, { status: 502 });
      }
      return Response.json(r, { status: 502 });
    }
    // who started whom, by hand (FUN-229): {child, parent} sets it, {child, parent: null} clears it
    if (p === "/api/parent" && req.method === "POST") {
      const b = await json(req), c = find(b.child);
      if (!c) return bad("no such session", 404);
      if (inMain(c)) return bad("the room's agent has no parent");
      const w = getWorld();
      if (b.parent === null) { if (w.parents) delete w.parents[lineOf(c)]; }
      else {
        const by = find(b.parent);
        if (!by) return bad("no such parent session", 404);
        if (by.key === c.key) return bad("a session can't be its own parent");
        (w.parents ??= {})[lineOf(c)] = { of: lineOf(by), name: inMain(by) ? w.main.name : by.name, at: Date.now() };
      }
      await saveWorld(); publish();
      return Response.json({ ok: true, parent: w.parents?.[lineOf(c)]?.name ?? null });
    }
    if (p === "/api/trust") {
      if (req.method !== "POST") {
        const t = trustState(url.searchParams.get("id") ?? "");
        return t ? Response.json({ ...t, where: whereNew() }) : bad("no such question", 404);
      }
      const b = await json(req);
      if (typeof b.id !== "string" || typeof b.yes !== "boolean") return bad("send {id, yes}");
      const t = trustState(b.id);
      const r = await answerTrust(b.id, b.yes, () => publish(true), async (q, ok, out) => {
        if (q.id === mainAsk) { mainAsk = null; mainNote = ok ? null : `The main session didn't start: ${out.slice(0, 300)}`; await poll(); return; }
        if (ok) { await poll(); await onDesk(q.name); }
        if (!watched(q.id)) await tellMain(ok ? `${q.name} is started in ${q.cwd}, ${whereNew()} (they trusted the folder).` : `${q.name} didn't start in ${q.cwd}, though they trusted the folder: ${out}`);
      });
      if (r.ok && !b.yes && t && !watched(b.id)) await tellMain(`They said No to trusting ${t.cwd}, so ${t.name} wasn't started.`);
      return r.ok ? Response.json(r) : bad(r.error ?? "no", 409);
    }
    // ---------- playing from the room (FUN-241): server/play.ts ----------
    // {target: a session, a shelf project or a folder; cmd: what it runs, or null to forget it}
    if (p === "/api/run" && req.method === "POST") {
      const b = await json(req), t = String(b.target ?? "").trim();
      if (!t) return bad("which session or project?");
      const s = find(t), lt = t.toLowerCase();
      const it = s ? null : shelfNow().find((x) => x.id === t || x.name.toLowerCase() === lt || x.folder.split("/").pop()!.toLowerCase() === lt);
      const path = t.replace(/^~(?=\/|$)/, process.env.HOME ?? "~");
      const folder = s ? projectOf(s.cwd)?.folder ?? s.cwd : it ? it.folder : path.startsWith("/") && existsSync(path) ? projectOf(path)?.folder ?? path : null;
      if (!folder) return bad("no session or project by that name", 404);
      const w = getWorld();
      if (b.cmd === undefined) return Response.json({ ok: true, folder, cmd: w.runs?.[folder] ?? null });
      if (b.cmd === null || !String(b.cmd).trim()) { if (w.runs) delete w.runs[folder]; }
      else (w.runs ??= {})[folder] = String(b.cmd).trim().slice(0, 500);
      await saveWorld(); publish();
      return Response.json({ ok: true, folder, cmd: w.runs?.[folder] ?? null });
    }
    // WS: its program (mode=run) or a shell (mode=shell), in its folder, a terminal the server keeps
    if (p === "/api/play") {
      const s = find(url.searchParams.get("key"));
      if (!s) return bad("no such session", 404);
      const mode = url.searchParams.get("mode") === "shell" ? "shell" : "run", cmd = mode === "run" ? runOf(s) : null;
      if (mode === "run" && !cmd) return bad("its project has nothing to run: `wohn run`", 404);
      const cols = Number(url.searchParams.get("cols")) || 100, rows = Number(url.searchParams.get("rows")) || 30;
      return server.upgrade(req, { data: { kind: "play", id: `${s.key}|${mode}`, cmd, cwd: s.cwd, cols, rows } }) ? undefined : bad("upgrade failed");
    }
    if (p === "/api/pty") {
      const s = find(url.searchParams.get("key"));
      if (!s || !agentFor(s).can.terminal || !s.id) return bad("only a background session can be attached", 404);
      if (s.status === "asleep") return bad("it's asleep: it wakes first", 409);   // (attaching would revive its old id: FUN-206)
      const cols = Number(url.searchParams.get("cols")) || 100, rows = Number(url.searchParams.get("rows")) || 30;
      return server.upgrade(req, { data: { kind: "pty", id: s.id, cols, rows } }) ? undefined : bad("upgrade failed");
    }
    // ---------- the whiteboard on its stand (FUN-161): server/ink.ts ----------
    if (p === "/api/ink/events") return server.upgrade(req, { data: { kind: "ink" } }) ? undefined : bad("upgrade failed");
    if (p === "/api/ink" || p.startsWith("/api/ink/")) {
      const r = await inkRoute(req, url, (k) => { const s = find(k); return s ? nameOf(s) : null; });
      if (r) return r;
    }
    if (p.startsWith("/api/")) return bad("not found", 404);
    if (dev) return new Response("Wohn's API. The page is served by Vite in dev (bun run web).", { status: 404 });
    // the built page
    // a page that names no icon (a shown file, a picture) makes the browser ask for /favicon.ico: answer with Wohn's mark,
    // not the page's HTML, or the tab keeps whatever icon this port served before (tldraw's, here)
    if (p === "/favicon.ico") return new Response(Bun.file(dist + "/apple-touch-icon.png"), { headers: { "content-type": "image/png", "cache-control": "no-cache" } });
    // a build of the page from a branch, to try before it's chosen (FUN-207: the person tries three ways to point): built
    // with `--base /try/` into ~/.wohn/try, served at /try/ beside the room's own page, on the same server and room
    if (p === "/try" || p.startsWith("/try/")) {
      // (a folder's own page too: /try/topics/ → try/topics/index.html, so there can be more than one to try)
      const rest = p.slice(4) || "/", f = Bun.file(`${WOHN_HOME}/try${rest.endsWith("/") ? rest + "index.html" : rest}`);
      if (!rest.includes("..") && (await f.exists())) return new Response(f, { headers: { "cache-control": "no-cache" } });
      const idx = Bun.file(`${WOHN_HOME}/try/index.html`);
      return (await idx.exists()) ? new Response(idx, { headers: { "cache-control": "no-cache" } }) : new Response("Nothing to try right now.", { status: 404 });
    }
    const file = Bun.file(dist + (p === "/" ? "/index.html" : p));
    if (!p.includes("..") && (await file.exists())) return built(file, p === "/" ? "/index.html" : p, req);
    // (a file that isn't there is said to be missing, not answered with the page: a browser asking for an app's
    // manifest or icon took the page for one, FUN-310; any other address is the page)
    if (/\.(png|jpe?g|gif|webp|svg|ico|json|webmanifest|js|css|map|txt)$/i.test(p)) return new Response("Not found", { status: 404 });
    return built(Bun.file(dist + "/index.html"), "/index.html", req);
  },
  websocket: {
    open(ws) {
      const d = ws.data;
      if (d.kind === "events") {
        pages.add(ws);
        ws.subscribe("events");
        wakeMain();                                    // (the room is open: its main session wakes, FUN-206)
        ws.send(JSON.stringify({ type: "room", ...room() }));
        return;
      }
      if (d.kind === "ink") { ws.subscribe("ink"); ws.send(JSON.stringify(inkAll())); return; }
      if (d.kind === "play") { playOpen(ws as any); return; }
      d.proc = Bun.spawn(defaultAgent.attach!(d.id), {
        env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" },
        terminal: { cols: d.cols, rows: d.rows, data(_t: any, bytes: Uint8Array) { ws.sendBinary(bytes); } },
      } as any);
      d.proc.exited.then(() => { try { ws.close(1000, "attach ended"); } catch {} });
    },
    message(ws, msg) {
      const d = ws.data;
      if (d.kind === "events") {
        try {
          const m = JSON.parse(String(msg));
          if (m.type === "view" && m.view) {
            if (!m.hidden && (!d.seen || d.seen.hidden)) wakeMain();   // (the page came to the front)
            d.seen = { view: m.view, active: Number(m.active) || Date.now(), hidden: !!m.hidden, at: Date.now(), build: typeof m.build === "string" ? m.build : null, headless: !!m.headless };
            if (d.seen.headless && !d.used) { d.used = Date.now(); oneHeadless(ws); }
          }
        } catch {}
        return;
      }
      if (d.kind === "ink") return;
      if (d.kind === "play") { playMessage(ws as any, msg as any); return; }
      const t: any = d.proc?.terminal;
      if (!t) return;
      if (typeof msg === "string") {
        try { const m = JSON.parse(msg); if (m.cols && m.rows) t.resize(m.cols, m.rows); } catch {}
      } else t.write(msg);
    },
    close(ws) {
      const d = ws.data;
      pages.delete(ws);
      if (d.kind === "play") { playClose(ws as any); return; }
      if (d.kind !== "pty") return;
      // closing the attach only detaches; the session keeps running
      try { d.proc?.terminal?.close(); } catch {}
      try { d.proc?.kill("SIGHUP"); } catch {}
    },
  },
});

onInkChange((m) => server.publish("ink", JSON.stringify(m)));
await poll();
setInterval(poll, 1500);
// the Playground: what's in it and what each needs, now and every ten minutes (FUN-262)
const playgroundAgain = () => refreshPlayground(setupNow().playground, getWorld().playground?.dir ?? null, () => publish(true)).catch((e) => console.error(`wohn: the Playground: ${e}`));
void playgroundAgain(); setInterval(playgroundAgain, 600_000);
{
  const t0 = Date.now(), m = getWorld().main;
  mainNote = await mainTrusted(await ensureMain(sessions, m));
  if (!mainNote && !mainAsk) await settleStart(lineOf(m), t0, m.name, m.cwd);
}
serverUp = true;
console.log(`Wohn: http://localhost:${port}${dev ? " (API only; the page: bun run web)" : ""}`);
