// Wohn's page: the room, the sessions on the desk, and the ways in (tap a block to talk to it, Tab for its window).
import { goShelf, tapOnShelf, escShelf, atShelf } from "./ui/atshelf.ts";
import { takenOut } from "./scene/shelf.ts";
import { keyFor, type KeyAction, type Setup } from "./setup.ts";
import { showBoard } from "./scene/kanban.ts";
import { interior, cleanInterior } from "./interior.ts";
import { reload as reloadPage } from "./ui/reload.ts";
import { syncParts, stepParts } from "./parts/own.ts";
import "./style.css";
import * as THREE from "three";
import { renderer, camera, scene } from "./scene/kit.ts";
import { applySky, setDoor, setMotto, stepDoor, TOP, DZ, CZ, doorParts, lightDoor, doorOpen } from "./scene/room.ts";
import { horizonAt, skyLight, DAY, EVENING } from "./scene/sun.ts";
import { LISTED, cityById, cityForZone, fold, loadWorld, type City } from "./sky/cities.ts";
import type { SkyMode, SkyPlace } from "./api.ts";
import { blocks, pickables, sync, stepBlocks, placeTags, dragTo, liftBlock, setDown, putBack, holding, inTray, clearSpot, trayTag, tagHooks, isArriving, arrFocus, sendingNotes, paintSendingNotes, type Block } from "./scene/blocks.ts";
import { onOut, allOuts, keyNow, noteFor } from "./ui/chat/outbox.ts";
import { putItThere, leaveIt, renderArrivals } from "./ui/arrivals.ts";
import { placeCamera, viewAim, lookAtMe, setView, startView, turnStart, turnBy, turnEnd, wheel, pinchStart, pinchBy, pinchEnd, view, viewLabels, blockers, setDeskBlocks, type ViewName } from "./scene/views.ts";
import "./ui/nozoom.ts";
import "./ui/keyboard.ts";
import "./ui/touchonly.ts";
import { stepMe, setLook, headTop, setSeat, seat, onSeat, setReading, reading, bookHooks, figureOn } from "./scene/me.ts";
import { onRead, toggleReadPick, readPickOpen } from "./ui/read.ts";
import { SOFA_BOXES, sofaThere } from "./scene/sofa.ts";
import { stepKeyboard } from "./scene/keyboard.ts";
import { toggleLooks, looksOpen, lookPending, onLooks, render as renderLooks } from "./ui/looks.ts";
import { toggleSky, skyOpen, skyCity } from "./ui/sky.ts";
import { stepClock } from "./scene/clock.ts";
import { stepOcclusion } from "./scene/occlude.ts";
import { render as renderMenu, stepMenu, stillAgain, toggleMenu, menuOpen, toggleKeys, keysOpen } from "./ui/menu.ts";
import { api, onRoom, type Room, type Session } from "./api.ts";
import { roomArrived, afterFrame, bootSay } from "./ui/still.ts";
import { stepSight, afterRender } from "./sight.ts";
import { $, chips, state, toast, typingInField } from "./ui/common.ts";
import { openSession, closeWindow, refreshWindow, windowOpen } from "./ui/window.ts";
import { voiceKey, refreshVoice, escFirstFor } from "./ui/voice.ts";
import { speakAlt } from "./ui/speech.ts";
import { talking, openSay, endSay, escTalk, setTarget, aimAt, refreshTalk, dropPictures, dragOverPictures, mineOver, openFullChat } from "./ui/talk.ts";
import { renderAsks } from "./ui/asks.ts";
import { renderShown } from "./ui/shown.ts";
import { renderTrusts } from "./ui/trust.ts";
import { renderDress, stepDress, toggleDress, dressOpen, escDress } from "./ui/dress.ts";
import { pointAt } from "./ui/now.ts";
import { syncSpike, liftSpike, dragSpike, dropSpike, spikeHeld, putSpikeBack } from "./scene/spike.ts";
import { openSpikeCard, renderTopics, waitingOnYou } from "./ui/topics.ts";
import { toggleZen, zenOn, renderZen, isZenKey, zenTap } from "./ui/zen.ts";
import { stepHistory, shutHistory } from "./ui/history.ts";
import { setBoard } from "./scene/kanban.ts";
import { openBoard, closeBoard, boardOpen, renderBoard, openTracker } from "./ui/board.ts";
import { stepWhiteboard } from "./scene/whiteboard.ts";
import { openInk, closeInk, inkOpen } from "./ui/ink.ts";
import { snap, snapOpen, snapKey } from "./ui/snap.ts";
import { setShelf, pointAtBook, pointAtPlate, stepShelf, holdBook, heldBook, bookHome, SHELF_FRONT_X } from "./scene/shelf.ts";
import { pointAtBookTip, openBook, closeBook, bookOpen, toggleUp, escUp, renderBooks } from "./ui/books.ts";
import { pointAtShelf, openShelf, closeShelf, shelfOpen, renderShelf } from "./ui/shelf.ts";
import { showNumbers, numbersOn, jumpTo, toggleJump, jumpOpen, renderJump, openTray, DRAG_TYPE } from "./ui/jump.ts";
import { viewerOpen } from "./ui/chat/viewer.ts";
// (Esc stops the voice first, but not while one of these has it: FUN-346)
escFirstFor(() => viewerOpen() || jumpOpen() || snapOpen() || inkOpen());
import "./ui/rich.ts";
import "./ui/panels.ts";
import { stripUnder } from "./edges.ts";

document.body.prepend(renderer.domElement);
const q = new URLSearchParams(location.search);

// ---------- the city whose light the room has ----------
const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
let city: City = cityForZone(localTz), mode: SkyMode = "now";
const offsetH = Number(q.get("h") ?? 0);           // (for screenshots: ?h=-6 shows six hours earlier)
// the city, the door and the view are in your menu (ui/menu.ts), top left
// (bottom right, as Wayside's sky button and menu; the clock on the wall shows its time: FUN-172)
let night = false;
function renderCities() {
  skyCity(city, mode, (c, m) => {
    if (c) city = c;
    mode = m; renderCities();
    api.room({ city: city.id, sky: mode, ...(city.listed ? {} : { place: placeOf(city) }) }).catch(() => {});
  }, night);
}
/** one of the world's cities goes to the room whole (FUN-172), so a page needn't load the list to start */
const placeOf = (c: City): SkyPlace => ({ id: c.id, name: c.name, zh: c.zh, country: c.country, countryZh: c.countryZh, ...(c.cc ? { cc: c.cc } : {}), lat: c.lat, lon: c.lon, tz: c.tz });
/** the room's city: by its id, or its name (`wohn room city Kyoto`, or a room from before), or the place kept with it */
function roomCity(id: string | null, place?: SkyPlace): City | null {
  if (!id) return null;
  const f = fold(id), byName = (cs: City[]) => cs.find((c) => fold(c.name) === f || fold(c.zh) === f || c.aka.some((a) => fold(a) === f));
  return cityById(id) ?? byName(LISTED) ?? (place && place.id === id ? { ...place, region: "", aka: [], listed: false } : null);
}
let askedWorld = false;
function renderDoor() { renderMenu(); }
function renderViews() { renderMenu(); }
// how you look: from your menu, or a tap on yourself; it shows you whole (second person) while it is open
function openLooks(open = !looksOpen()) {
  toggleLooks(open);
  if (open && view !== "second") { setView("second"); renderViews(); }
}
// while it's open the camera faces you, clear of the panel, and the replies over the blocks step aside (FUN-169)
onLooks((open) => {
  if (!open) stillAgain();
  const r = $("#looks").getBoundingClientRect();
  lookAtMe(open, open && r.right < innerWidth * 0.6 ? r.right : 0);
  document.body.classList.toggle("looking", open);
});

// ---------- the room, as the server pushes it ----------
const noteEl = $("#note");
// the main session off: say so, with a way to start it (it carries on its last conversation)
let startingMain = false;
function showMainNote(r: Room) {
  if (!r.main.note) { noteEl.classList.remove("on"); return; }
  const text = document.createElement("span");
  text.textContent = startingMain ? `Starting ${r.main.name}…` : r.main.note;
  noteEl.replaceChildren(text);
  if (r.main.off && !startingMain) {
    const b = document.createElement("button");
    b.className = "noteBtn"; b.textContent = "Start it";
    b.onclick = async () => {
      startingMain = true; showMainNote(r);
      try { await api.startMain(); } catch (e) { toast(String(e)); }
      startingMain = false; if (state.room) showMainNote(state.room);
    };
    noteEl.append(b);
  }
  noteEl.classList.add("on");
}
let first = true;
// (the room's first data brings its city and sky: its light set at once, not eased in, before the cover over the
// loading page lifts; later changes ease: FUN-304)
let skyAtOnce = false;
const problemsSaid = new Set<string>();
onRoom((r: Room) => {
  state.room = r; roomArrived();            // (the next frame drawn has the room in it: the cover over it fades, FUN-304)
  // (what went wrong with an agent, as the server found it: a Pi relay left without its Pi…; each said once)
  for (const p of r.problems ?? []) if (!problemsSaid.has(p)) { problemsSaid.add(p); toast(p); }
  sync(r.sessions);
  syncSpike(waitingOnYou().length, r.room.spike); renderTopics();      // (the spike of notes, what waits on you: FUN-228)
  const c = roomCity(r.room.city, r.room.place), m = r.room.sky ?? "now";
  // (a name the hand-picked list hasn't: look among the world's, once)
  if (!c && r.room.city && !askedWorld) { askedWorld = true; loadWorld().then(() => { const w = roomCity(r.room.city, r.room.place); if (w) { city = w; renderCities(); } }, () => {}); }
  if ((c && c.id !== city.id) || m !== mode) { if (c) city = c; mode = m; renderCities(); if (first) skyAtOnce = true; }
  setDoor(r.room.door !== "closed", first);
  setMotto(r.room.motto);
  if (!lookPending()) { setLook(r.me?.look ?? {}); if (looksOpen()) renderLooks(); }
  renderMenu();
  renderDoor(); refreshWindow(); syncParts(r.parts); shapeChanged(r.interior);
  refreshTalk(); refreshVoice(); renderAsks(); renderShown(); renderArrivals(r.sessions); renderTrusts(); renderDress(); renderZen();
  setBoard(state.room?.board?.cards ?? null); renderBoard(); showBoard((state.room?.setup as Setup | undefined)?.board?.source !== "none");
  // (the Playground's things to try, a row of their own: FUN-262)
  setShelf(r.shelf, r.books, (r.playground?.entries ?? []).map((e) => ({ id: "play:" + e.id, name: e.name, folder: e.path ?? e.id, about: e.about, icon: false, tried: e.tried })));
  renderShelf(); renderBooks(); renderJump();
  showMainNote(r);
  if (first) {
    first = false;
    const open = q.get("open");
    if (open) { const s = r.sessions.find((x) => x.name === open || x.key === open); if (s) openSession(s); }
    if (q.get("tray")) openTray();
    if (q.get("menu")) toggleMenu(true);
    if (q.get("board")) openBoard();                // (?board=1 the kanban up close)            // (for screenshots: ?menu=1 opens your menu, ?keys=1 the keys)
    if (q.get("keys")) toggleKeys(true);
    if (q.get("ink")) openInk();
    // (?shelf=1: up close to the shelf; ?take=<book id> or ?take=plate:<id>: one taken out; ?back=1 turned round: FUN-214)
    if (q.get("shelf")) goShelf(true);
    { const t = q.get("take"); if (t) setTimeout(() => { tapOnShelf(t.startsWith("plate:") ? "plate" : "book", t.replace(/^plate:/, "")); if (q.get("back")) tapOnShelf("book", t); }, 1500); }                    // (?ink=1: the whiteboard up close)
    if (q.get("dress")) toggleDress(true);          // (?dress=1: dressing the room)
  }
}, (down) => {
  if (down) { noteEl.textContent = "Wohn's server isn't answering: start it with bun run start, in the wohn folder."; noteEl.classList.add("on"); bootSay(noteEl.textContent); }
});

// (installed as an app, FUN-310: a link to another site opens in the browser, not in the app's own window)
const asApp = matchMedia("(display-mode: standalone)");
addEventListener("click", (e) => {
  if (!(asApp.matches || (navigator as { standalone?: boolean }).standalone) || e.defaultPrevented) return;   // (standalone: iOS's own word)
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
  let u: URL; try { u = new URL(a.href, location.href); } catch { return; }
  if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return;
  e.preventDefault(); window.open(u.href, "_blank", "noopener");
}, true);

// ---------- pointing: turn the view, move a block, or tap ----------
const cv = renderer.domElement;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const deskPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
pickables.push(...doorParts);                               // a click opens or shuts the door (FUN-199)
// the sofa (FUN-193): a tap sits you on it, another lays you down; the chair, while you're away from it, takes you back
blockers.push(...SOFA_BOXES);
const chairHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
chairHit.position.set(0, 0.48, CZ); chairHit.userData.chair = true; scene.add(chairHit);
onSeat((s) => {
  const i = pickables.indexOf(chairHit);
  if (s !== "desk" && i < 0) pickables.push(chairHit);
  if (s === "desk" && i >= 0) pickables.splice(i, 1);
});
/** a tap on the sofa, or S: at the desk you sit on it; sitting, you lie down; lying, you sit up (S: back to the desk) */
// (dressed away while you're on it: back to the desk)
setInterval(() => { if (!sofaThere() && seat !== "desk") setSeat("desk"); }, 500);
// a book to read on the sofa (FUN-202): you go to the shelf for it (me.ts)
bookHooks({ hold: holdBook, held: heldBook, home: bookHome, frontX: SHELF_FRONT_X });
function readIt(id: string) {
  if (!sofaThere()) { toast("There's no sofa to read on: dress the room (D) to put one by the back wall."); return; }
  if (atShelf()) goShelf(false);                      // (you go and take it down yourself: the camera comes away)
  setReading(id);
}
onRead(readIt, () => toggleUp(true));
function onSofa(key = false) {
  if (!sofaThere() && seat === "desk") { toast("There's no sofa: dress the room (D) to put one by the back wall."); return; }
  setSeat(seat === "desk" ? "sit" : seat === "sit" ? "lie" : key ? "desk" : "sit");
}
function hitAt(x: number, y: number) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // (a part dressed away, as a clock taken down, is hidden, not gone; a door faded to a ghost, between the camera and
  // you, is looked past)
  let hits = ray.intersectObjects(pickables, false).filter((h) => h.object.visible && !h.object.parent?.userData.faded);
  // (your box counts only where you're drawn: elsewhere it's what's behind it, the block beside your head, FUN-321)
  if (hits[0]?.object.userData.me && !figureOn(ray)) hits = hits.filter((h) => !h.object.userData.me);
  // (a new block waiting at the tray's edge is small and sits behind the big ones' reach: under the pointer, it wins)
  return hits.find((h) => { const b = h.object.userData.block as Block | undefined; return !!b && isArriving(b); }) ?? hits[0] ?? null;
}
function onDesk(x: number, y: number) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(deskPlane, p)) return null;
  return p;
}
const clampDesk = (p: THREE.Vector3) => p.set(Math.min(0.78, Math.max(-0.78, p.x)), TOP, Math.min(DZ + 0.35, Math.max(DZ - 0.37, p.z)));

let down: { x: number; y: number; block: Block | null; tray: boolean; me: boolean; board: boolean; ink: boolean; sky: boolean; shelf: string | null; book: string | null; wood: boolean; door: boolean; spike: boolean; sofa: boolean; chair: boolean; moved: boolean; lifted: boolean; grab?: THREE.Vector3 ; touch?: boolean} | null = null;
// A block is picked up by holding it (FUN-195: "long press to pick it up, then drag"): still for HOLD ms, it
// lifts and follows you; a quick press is a tap (it opens), and a press that moves first turns the view, as a drag on
// the room does, so neither moves a block by accident
const HOLD = 450, STILL = 7;
let holdTimer: ReturnType<typeof setTimeout> | undefined;
function pickUp(e: { clientX: number; clientY: number }) {
  // (the spike of notes too: held, it follows you over the desk, FUN-228)
  if (down?.spike && !down.moved) { down.lifted = true; liftSpike(); pointAt(null, 0, 0); cv.classList.add("moving"); navigator.vibrate?.(8); return; }
  if (!down?.block || down.moved) return;              // (talking too: a tap turns your tag to a block now, FUN-221)
  const b = down.block, p = onDesk(e.clientX, e.clientY);
  down.lifted = true; down.grab = p ? p.sub(b.at) : new THREE.Vector3();
  liftBlock(b); pointAt(null, 0, 0);
  cv.classList.add("moving");
  navigator.vibrate?.(8);
}
let lastPt = { clientX: 0, clientY: 0 };
// (fingers on the room, FUN-319: a second one makes it a pinch, nearer and farther; never a tap or a pick-up. A block
// in hand stays in hand: another finger then does nothing)
const fingers = new Map<number, { x: number; y: number }>();
let pinch: { d0: number } | null = null;
const spread = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
cv.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) {
      cv.setPointerCapture(e.pointerId);
      if (fingers.size === 2 && down && !down.lifted && !pinch) {
        clearTimeout(holdTimer); down.moved = true; cv.classList.remove("dragging");
        pinch = { d0: Math.max(1, spread()) }; pinchStart();
      }
      return;
    }
  }
  lightDoor(false); pointAt(null, 0, 0); pointAtShelf(null); pointAtBookTip(null);
  const h = hitAt(e.clientX, e.clientY);
  const block = (h?.object.userData.block as Block | undefined) ?? null;
  down = { touch: e.pointerType === "touch", x: e.clientX, y: e.clientY, block, tray: !!h?.object.userData.tray, me: !!h?.object.userData.me, board: !!h?.object.userData.board, ink: !!h?.object.userData.whiteboard, sky: !!h?.object.userData.skyClock, shelf: (h?.object.userData.shelf as string | undefined) ?? null, book: (h?.object.userData.book as string | undefined) ?? null, wood: !!h?.object.userData.shelfCase, door: !!h?.object.userData.door, spike: !!h?.object.userData.spike, sofa: !!h?.object.userData.sofa, chair: !!h?.object.userData.chair, moved: false, lifted: false };
  turnStart();
  lastPt = { clientX: e.clientX, clientY: e.clientY };
  clearTimeout(holdTimer);
  if (block || down.spike) holdTimer = setTimeout(() => pickUp(lastPt), HOLD);
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" && fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) { if (fingers.size >= 2) pinchBy(spread() / pinch.d0); return; }
    if (fingers.size > 1) return;
  }
  if (!down) {
    const h = hitAt(e.clientX, e.clientY); cv.classList.toggle("over", !!h && !h.object.userData.me);
    lightDoor(!!h?.object.userData.door);
    // a block you point at says what it's doing (FUN-184), with a mouse only (a tap opens it)
    pointAt(e.pointerType === "mouse" ? (h?.object.userData.block as Block | undefined) ?? null : null, e.clientX, e.clientY);
    { const hb = h?.object.userData.block as Block | undefined; arrFocus.block = hb && isArriving(hb) ? hb.s.key : null; }   // (its outline and name: FUN-279)
    // an app or project on the shelf says its name (FUN-189)
    const pl = e.pointerType === "mouse" ? (h?.object.userData.shelf as string | undefined) ?? null : null;
    pointAtShelf(pl, e.clientX, e.clientY); pointAtPlate(pl);                 // (and it turns to show its face: FUN-205)
    // a book slides out and shows its cover, and says its title (FUN-192)
    const bk = e.pointerType === "mouse" ? (h?.object.userData.book as string | undefined) ?? null : null;
    pointAtBook(bk); pointAtBookTip(bk, e.clientX, e.clientY);
    return;
  }
  pointAt(null, 0, 0);
  lastPt = { clientX: e.clientX, clientY: e.clientY };
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (down.lifted && down.spike) {
    const p = onDesk(e.clientX, e.clientY);
    if (p) dragSpike(clampDesk(p));
    return;
  }
  if (down.lifted && down.block) {
    const p = onDesk(e.clientX, e.clientY);
    if (p) dragTo(down.block, clampDesk(p.sub(down.grab ?? new THREE.Vector3())));
    return;
  }
  // (a new one at the tray's edge is there to be placed: a press that moves picks it up at once, FUN-279)
  if (!down.moved && Math.hypot(dx, dy) > STILL && down.block && isArriving(down.block)) { clearTimeout(holdTimer); pickUp(lastPt); return; }
  if (!down.moved && Math.hypot(dx, dy) > STILL) { down.moved = true; clearTimeout(holdTimer); cv.classList.add("dragging"); }
  if (!down.moved) return;
  turnBy(dx, dy);
});
async function letGo() {
  cv.classList.remove("dragging", "moving");
  clearTimeout(holdTimer);
  const d = down; down = null;
  if (!d) return;
  if (d.lifted && d.spike) {
    if (!spikeHeld()) return;
    const at = dropSpike();
    try { await api.room({ spike: at } as any); } catch (err) { toast(String(err)); }
    return;
  }
  if (d.lifted && d.block) {
    const b = d.block;
    if (holding() !== b) return;                     // (put back with Esc meanwhile)
    const fresh = isArriving(b), at = setDown(b);
    if (fresh && at === "tray") { void leaveIt(b.s.key); return; }   // (a new one, dropped on the tray: left there)
    try { await api.place(b.s.key, at === "tray" ? "tray" : { x: at.x, z: at.z }); } catch (err) { toast(String(err)); }
    return;
  }
  turnEnd();
  if (d.moved) return;
  // a tap
  // (a block: your tag turned to it, ready to type, in every state; its window only by Tab or ⌘K, FUN-221)
  // (a new one at the tray's edge: to the spot suggested for it, FUN-279)
  if (d.block && isArriving(d.block)) { void putItThere(d.block.s.key); return; }
  // (with a finger, its conversation, full screen, no keyboard till the box is tapped: a phone has no Tab, FUN-321)
  if (d.block) { if (d.touch) openFromTouch(d.block.s); else aimAt(d.block.s.key); return; }
  if (d.spike) { openSpikeCard(d.x, d.y); return; }       // (what waits on you, a card by it: FUN-228)
  if (talking) { endSay(true); return; }
  if (d.tray) openTray();
  // (a tap on yourself opens nothing: it's too easy to hit, filling the view as you do; "How you look" is in your
  // menu and under your name: FUN-187)
  else if (d.board) openBoard();
  else if (d.ink) openInk();
  else if (d.sky) toggleSky(true);
  else if (d.shelf) tapOnShelf("plate", d.shelf);       // (taken out and turned to you, the camera up close: FUN-214)
  // (from the sofa, a tap on one of your books goes for it, to read; at the desk, or the one you're reading, its card)
  else if (d.book && seat !== "desk" && reading() !== d.book) readIt(d.book);
  else if (d.book) tapOnShelf("book", d.book);
  else if (d.wood) goShelf(true);
  else if (d.sofa) onSofa();
  else if (d.chair) setSeat("desk");
  else if (d.door) {
    // it swings at once, and the room keeps it (world.json, as `wohn room door` and the menu's switch do)
    const open = !doorOpen(); setDoor(open);
    api.room({ door: open ? "open" : "closed" }).catch((err) => { setDoor(!open); toast(`The door: ${(err as Error).message}`); });
  }
  else if (d.touch) zenTap();                           // (a finger on nothing: out of Zen, a phone's only way: FUN-335)
}
/** a finger (or the mouse) let go: from a pinch to one finger, it looks round from where it is now (no jump, no tap) */
function fingerUp(e: PointerEvent) {
  const was = fingers.delete(e.pointerId);
  if (pinch) {
    if (fingers.size >= 2) return;
    pinchEnd(); pinch = null;
    if (fingers.size === 1) {
      const [p] = [...fingers.values()];
      if (down) { down.x = p.x; down.y = p.y; down.moved = true; }
      turnStart();
      return;
    }
  } else if (was && fingers.size > 0) return;          // (one of several, not a pinch: the first one's still down)
  void letGo();
}
cv.addEventListener("pointerup", fingerUp);
cv.addEventListener("contextmenu", (e) => e.preventDefault());   // (a long press is a pick-up, not a menu)
cv.addEventListener("pointerleave", () => { lightDoor(false); pointAt(null, 0, 0); pointAtShelf(null); pointAtPlate(null); pointAtBook(null); pointAtBookTip(null); });
cv.addEventListener("pointercancel", fingerUp);
cv.addEventListener("wheel", (e) => { e.preventDefault(); wheel(e); }, { passive: false });
trayTag.onclick = () => openTray();
// a block's tag does what its block does: a tap aims your talk at it, a pointer over it shows its card
tagHooks.tap = (tagged, x, y) => {
  if (holding()) return;
  // (a name lying over another session's block: the block under the finger wins, FUN-321)
  const under = hitAt(x, y)?.object.userData.block as Block | undefined, b = under && under !== tagged && !isArriving(tagged) ? under : tagged;
  if (isArriving(b)) void putItThere(b.s.key); else if (lastPointer === "touch") openFromTouch(b.s); else aimAt(b.s.key);
};
// (a tap with a finger on a block or its tag opens its conversation, full screen, on its latest; a mouse's turns your
// talk tag to it, as before: FUN-321. Talking from the room without opening anything: the Talk button, FUN-320)
let lastPointer = "mouse", pressOn: EventTarget | null = null;
addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; pressOn = e.target; }, true);
// (a click counts only where its press began: a tap on the room opens a window, a slip, the board or the shelf as it's
// let go, and the click the browser sends after it would land on whatever just opened under the finger, a picture, a
// link, a question's answer. So a press begun on the room clicks the room only. A click from the keyboard, or one made
// in code, has no press: it's left alone. FUN-321)
addEventListener("click", (e) => {
  if (pressOn === cv && e.target !== cv && e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
function openFromTouch(s: Session) { if (talking) endSay(true); openSession(s, { full: true, tab: "conversation" }); }
tagHooks.point = (b, x, y) => pointAt(b, x, y);

// dropping: a session dragged from ⌘K's tray onto the desk, or pictures for the talk bar
addEventListener("dragover", (e) => {
  const types = [...(e.dataTransfer?.types ?? [])];
  if (types.includes(DRAG_TYPE)) e.preventDefault();
  else if (types.includes("Files")) { e.preventDefault(); dragOverPictures(true); }
});
addEventListener("dragleave", (e) => { if (!e.relatedTarget) dragOverPictures(false); });
addEventListener("drop", async (e) => {
  dragOverPictures(false);
  const key = e.dataTransfer?.getData(DRAG_TYPE);
  if (key) {
    e.preventDefault();
    const p = onDesk(e.clientX, e.clientY);
    try { await api.place(key, p && !inTray(p) ? clearSpot(clampDesk(p)) : "anywhere"); } catch (err) { toast(String(err)); }
    return;
  }
  // (a file dropped anywhere is the room's, never the browser leaving the room to open it: FUN-257)
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  if (!dropPictures([...(e.dataTransfer.files ?? [])])) toast("Only pictures and videos can be dropped here");
});

// The keys go by where they are on the keyboard (e.code) as well as what they type (e.key): with an input method on
// (注音: / types ㄥ, F ㄑ, V ㄒ; or 中文 / 日本語 composing, key "Process"), e.key isn't the letter, but e.code still is.
const isKey = (e: KeyboardEvent, key: string, code: string) => e.key === key || e.key === key.toUpperCase() || e.code === code;
// the room's keys, the person's own where they've set them (room.json's setup.keys: FUN-212)
const own = (e: KeyboardEvent, a: KeyAction) => { const k = keyFor(state.room?.setup as Setup | undefined, a); return isKey(e, k, `Key${k.toUpperCase()}`); };
addEventListener("keyup", (e) => { if (e.key === "Alt" && !speakAlt(e)) showNumbers(false); });
addEventListener("keydown", (e) => {
  if (snapOpen()) { snapKey(e); return; }                              // (a snap being marked keeps the keys: ui/snap.ts)
  // zen (FUN-183): ⌘. anywhere but while you type; Z as well, in case the browser keeps ⌘.
  if (isZenKey(e) && !typingInField()) { e.preventDefault(); toggleZen(); return; }
  // into a session quickly (FUN-197): ⌘K a list of them all, even while you type; hold ⌥ for numbers on the blocks
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K" || e.code === "KeyK")) { e.preventDefault(); showNumbers(false); toggleJump(); return; }
  if (typingInField()) return;
  // (Space held in the room: Talk in voice mode, where the room can hear: FUN-332)
  if (e.code === "Space" && voiceKey(e)) return;
  if (e.key === "Alt") { if (!e.repeat && !e.metaKey && !e.ctrlKey && !speakAlt(e)) showNumbers(true); return; }   // (right ⌥ held speaks: FUN-339)
  if (e.altKey && !e.metaKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); if (!numbersOn()) showNumbers(true); jumpTo(Number(e.code.slice(5))); return; }
  if (inkOpen()) { if (e.key === "Escape") closeInk(); return; }       // (the whiteboard up close keeps the keys: ui/ink.ts)
  if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "?" || (e.code === "Slash" && e.shiftKey))) { e.preventDefault(); toggleKeys(); return; }
  if (e.key === "/" || (e.code === "Slash" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); if (!talking) openSay(); return; }
  if (e.key === "Escape" && spikeHeld()) { putSpikeBack(); if (down) down = null; cv.classList.remove("moving"); return; }
  if (e.key === "Escape" && holding()) { putBack(holding()!); cv.classList.remove("moving"); return; }
  if (e.key === "Escape") { if (talking) escTalk(); else if (readPickOpen()) toggleReadPick(false); else if (jumpOpen()) toggleJump(false); else if (takenOut()) escShelf(); else if (bookOpen()) closeBook(); else if (shelfOpen()) closeShelf(); else if (escUp()) {} else if (atShelf()) goShelf(false); else if (dressOpen()) escDress(); else if (boardOpen()) closeBoard(); else if (skyOpen()) toggleSky(false); else if (keysOpen()) toggleKeys(false); else if (menuOpen()) toggleMenu(false); else if (looksOpen()) openLooks(false); else if (windowOpen()) closeWindow(); else if (zenOn()) toggleZen(false); else if (reading()) setReading(null); else if (seat !== "desk") setSeat("desk"); else if (!e.defaultPrevented && escTalk()) {} else if (!e.defaultPrevented) shutHistory(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // the board up close, from anywhere in the room, and where its cards are from while it's up (FUN-294)
  if (boardOpen() && isKey(e, "o", "KeyO")) { e.preventDefault(); openTracker(); return; }
  if (own(e, "board") && !windowOpen()) { e.preventDefault(); if (boardOpen()) closeBoard(true); else openBoard(); return; }
  if (own(e, "fullChat") && !windowOpen()) { e.preventDefault(); openFullChat(); return; }
  if (own(e, "whiteboard")) { e.preventDefault(); openInk(); return; }
  // your menu, as Wayside's E (FUN-169): by the key, so E opens it with 注音 on too (it writes ㄍ)
  if (own(e, "menu")) { e.preventDefault(); toggleMenu(); return; }
  // dressing the room, as Wayside's D (FUN-176)
  if (own(e, "dress")) { e.preventDefault(); toggleMenu(false); toggleDress(); return; }
  if (own(e, "zen")) { e.preventDefault(); toggleZen(); return; }
  if (own(e, "sofa")) { e.preventDefault(); onSofa(true); return; }
  if (own(e, "read")) { e.preventDefault(); toggleReadPick(); return; }
  // snap and mark (FUN-188)
  if (own(e, "snap")) { e.preventDefault(); snap(); return; }
  // the shelf up close, as Wayside's bookshelf (FUN-192)
  if (own(e, "shelf")) { e.preventDefault(); toggleUp(false); goShelf(!atShelf()); return; }   // (up close in the room: FUN-214)
  if (own(e, "view")) { e.preventDefault(); setView(view === "first" ? "second" : "first"); renderViews(); }
});

// ---------- the camera pinned where someone's was (for tests, FUN-229): ?cam=x,y,z,dx,dy,dz,fov as `wohn view --json`
// gives it (camera.at, camera.toward, camera.fov) ----------
const pin = (q.get("cam") ?? "").split(",").map(Number);
function pinCamera() {
  if (pin.length < 6 || pin.some((n) => !Number.isFinite(n))) return;
  camera.position.set(pin[0], pin[1], pin[2]);
  camera.lookAt(pin[0] + pin[3], pin[1] + pin[4], pin[2] + pin[5]);
  if (pin[6] && camera.fov !== pin[6]) { camera.fov = pin[6]; camera.updateProjectionMatrix(); }
}
// ---------- the loop ----------
startView(q.get("view") === "first" ? "first" : "second", Number(q.get("yaw") ?? 0), Number(q.get("zoom") ?? 1), Number(q.get("pitch") ?? 0));
renderCities(); renderDoor(); renderViews();
let last = performance.now();
const seeHead = new THREE.Vector3(), seeChest = new THREE.Vector3();
const hv = new THREE.Vector3();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, now - last) / 1000); last = now;
  const ms = Date.now() + offsetH * 3600e3;
  const sky = skyLight(mode === "day" ? DAY : mode === "evening" ? EVENING : horizonAt(ms, city));
  applySky(sky, skyAtOnce ? 0 : dt * 1.6); skyAtOnce = false;
  stepClock(city.name, city.tz, ms);
  if ((sky.night > 0.5) !== night) {
    night = sky.night > 0.5; renderCities();
    document.documentElement.classList.toggle("night", night);   // the cards over the room go dark with it (FUN-196)
    // (and the window's bar, installed as an app: in the room's light, not the system's: FUN-310)
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? "#1f1b17" : "#efe6d6");
  }
  document.body.classList.toggle("talking", talking);
  stepDoor(dt); stepBlocks(dt); stepParts(); stepShelf(dt); stepMe(dt); stepKeyboard(dt); setDeskBlocks([...blocks.values()].map((b) => b.at.x)); placeCamera(dt); pinCamera(); stepWhiteboard(dt);
  // (nothing between the camera and you: your head, your chest, what the view looks at; FUN-173)
  headTop(seeHead); seeHead.y -= 0.17; seeChest.copy(seeHead).setY(seeHead.y - 0.32);
  stepOcclusion(dt, view === "second", [seeHead, seeChest, viewAim()]);
  renderer.render(scene, camera); stripUnder(renderer); afterFrame(night); stepDress(); stepMenu(); stepHistory(); afterRender(); placeTags(); stepSight(now);
  // your line over your head, in second person (in first person you're the eye: it stays over where you type)
  if (view === "second") {
    const p = headTop(hv).project(camera);
    mineOver(p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 ? { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight } : null);
  } else mineOver(null);
  requestAnimationFrame(frame);
}
applySky(skyLight(horizonAt(Date.now() + offsetH * 3600e3, city)), 0);
placeCamera(0.001);
requestAnimationFrame(frame);
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// the room's own shape changed (its size, windows, where its working things stand: FUN-211): it's built once, so the
// page reloads, keeping your view; not while you're typing (it waits till you're done)
let shapeWas = JSON.stringify(interior), shapeWant = "";
function shapeChanged(i: unknown) { shapeWant = JSON.stringify(cleanInterior(i)); }
setInterval(() => { if (shapeWant && shapeWant !== shapeWas && !talking) { shapeWas = shapeWant; reloadPage(); } }, 1000);

// (a message on its way to a session, while its videos go up: its block says so, wherever you are, FUN-293)
onOut(() => {
  sendingNotes.clear();
  for (const k of new Set(allOuts().map((o) => keyNow(o.key)))) { const n = noteFor(k); if (n) sendingNotes.set(k, n); }
  paintSendingNotes();
});
