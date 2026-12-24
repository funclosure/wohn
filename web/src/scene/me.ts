// You: Wayside's felt figure (web/src/figure, ported from wayside/app/src/scene/figure.js), seated on the chair at the
// desk, at your mechanical keyboard (keyboard.ts; it took the laptop's place on 12-13, FUN-151), posed as Wayside poses
// someone seated at a laptop (shop.js pose): hands on the keys, the body leaning in, the head bent a little and turning
// now and then. Your hands move only as you type: each key you press, the hand on its side reaches for it and strikes.
//
// Always at near detail (the wool's fibres, the thread, the fuzzy outline): you are the only figure and always close.
// Second person shows all of you; first person only what you'd see of yourself: your hands and the keyboard (Wayside:
// "through your own eyes, your head and body are put away"). The eye is Wayside's too: your head, 8 cm forward, 2 up.
//
// How you look is yours to pick (ui/looks.ts): the room keeps it (server/world.ts me.look). Unpicked, you are Wayside's
// owner: the mustard zip jacket over navy, short dark hair.
import * as THREE from "three";
import { scene, renderer, camera } from "./kit.ts";
import { TOP, SEAT, CZ, chairG } from "./room.ts";
import { pickables } from "./blocks.ts";
// (plain JS, ported as it was: its types are loose)
import * as F from "../figure/figure.js";
import { disposeTree, hash, clamp, lerp } from "../figure/util.js";
import type { Fig } from "../figure/protocol.ts";
import { keyboard, KB, onKeyPressed } from "./keyboard.ts";
import { SOFA, SIT_AT, LIE_AT, setPillow, sofaSeat } from "./sofa.ts";

const Fig_ = F as any;

// who you are to lookOf: the owner (Wayside's look for the owner), your name for the bits that come from it
export const WHO = { id: "owner", name: "You", owner: true };
// (only a seed, never shown: the owner's look doesn't depend on it, its coat, fit and hair style being the owner's own
// and its skin and hair the ones picked or DEFAULT's; it sets only the phase of the idle bob and the head's drift. Until
// FUN-255 it was the maker's first name; their look was saved in full in their room first, so it stayed the same)
// the owner's skin and hair come from their key in Wayside; here, picked once: the stand-in's (the first skin, the
// second hair), until you pick others
const DEFAULT: Fig = { skin: 0, hair: 1 };
export const lookFor = (fig: Fig) => Fig_.lookOf({ id: WHO.id, name: WHO.name, role: "owner", fig: { ...DEFAULT, ...fig } });

// where you sit: the figure's own frame faces +z (Wayside's), turned to face the desk (-z). Wayside has the laptop
// .46 in front of the stool and the hands .4; the figure sits a little forward on the chair, the keyboard there
const Z0 = CZ - 0.08;
const TY = TOP;                                        // Wayside's table top, for the pose
// the hem seated: as far under the desk top as Wayside's (.77 − .535), but never into the seat
const SIT_BASE = Math.max(SEAT + 0.035, TY - (0.77 - 0.535));

const me = new THREE.Group(); me.name = "me";
me.position.set(0, 0, Z0); me.rotation.y = Math.PI; scene.add(me);

// ---------- your keyboard (keyboard.ts), where Wayside's laptop was (FUN-151) ----------
keyboard.position.set(0, TY, KB.z); me.add(keyboard);

// ---------- the figure ----------
let fig: any = null, look: any = null, figKey = "";
const h = hash(WHO.name);
const S = { ready: false, headLook: 0, bookIn: false };
// something to tap: your body and head (a box the figure's size; the figure's own meshes are wool, shells and strands)
const meHit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.82, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
meHit.position.set(0, SIT_BASE + 0.41, 0.02); meHit.userData.me = true; me.add(meHit);

// ---------- where you are: at the desk, or on the sofa, sitting or lying (FUN-193) ----------
// And how you get there: on foot, as Wayside's figures do (FUN-201; the person: "I cannot flying to the sofa, hahaaha,
// please learn from wayside cafe on how to do the transition"; its world.js step and shop.js pose). You stand up (the
// chair slides back as you rise), walk over on the floor, turning to face the way you go, a step's bob and your hands
// swinging, turn round and sit down (the chair tucked in after you at the desk). Lying down from sitting is a settle
// where you are. Change your mind on the way and you turn there and then. The keyboard stays on the desk.
// Where you are is kept in the room's own terms (x across, z away from the desk; your face's yaw, π facing the desk),
// and put on the figure in your own frame (`me`, at the chair, turned π).
//
// And a book to read on the sofa (FUN-202): you get up, walk to the shelf, reach for it and take it down (its place
// goes empty), carry it back shut, sit and open it; lying down, you hold it up over your face. Done reading, or off
// to the desk, you take it back to its place first, on foot.
export type Seat = "desk" | "sit" | "lie";
export let seat: Seat = "desk";
type Place = "desk" | "sofa";
type Dest = Place | "shelf";
type P2 = { x: number; z: number };
const placeOf = (s: Seat): Place => (s === "desk" ? "desk" : "sofa");
/** each place: where you sit, and where you stand to sit down there (beside the chair, toward the sofa; in front of
 *  the sofa's cushion) */
const PLACES: Record<Place, { seat: P2; stand: P2 }> = {
  desk: { seat: { x: 0, z: Z0 }, stand: { x: -0.43, z: Z0 + 0.16 } },
  sofa: { seat: { x: SIT_AT.x, z: SIT_AT.z }, stand: { x: SIT_AT.x, z: SIT_AT.z - 0.5 } },
};
const FACE_DESK = Math.PI, SPEED = 1.15, STAND_S = 0.45, SIT_S = 0.55, STRIDE = 0.62, PULL = 0.26, REACH_S = 1.0;
type Phase = "here" | "standup" | "walk" | "reach" | "sitdown";
const W = {
  phase: "here" as Phase, at: "desk" as Place, to: "desk" as Dest,
  x: 0, z: Z0, face: FACE_DESK, sit: 1, k: 0, from: { x: 0, z: Z0, sit: 1 },
  path: [] as P2[], len: 0, d: 0, lie: 0, pull: 0, swapped: false, open: 0,
};
const listeners: ((s: Seat) => void)[] = [];
export function onSeat(f: (s: Seat) => void) { listeners.push(f); }

// the book: the one you want in your hands, and the one you have (the shelf's, through main.ts: shelf.ts can't be
// imported here, it needs views.ts, which needs this)
export interface BookHooks {
  hold(id: string | null): void;
  held(): { g: THREE.Group; halves: [THREE.Group, THREE.Group]; w: number; h: number; d: number } | null;
  home(id: string, v: THREE.Vector3): THREE.Vector3 | null;
  frontX: number;
}
let BK: BookHooks | null = null;
export function bookHooks(h: BookHooks) { BK = h; }
let want: string | null = null, have: string | null = null;
/** the book you're reading (or going for), if any */
export const reading = () => want;
/** read a book (to the sofa with it, from the shelf), or stop (null: it goes back to its place) */
export function setReading(id: string | null) {
  if (id === want) return;
  want = id;
  if (id && seat === "desk") { seat = "sit"; for (const f of listeners) f(seat); }
  replan();
}
/** sit at the desk, on the sofa, or lie on it: you get up, walk and sit down; or, on the sofa already, settle. To the
 *  desk, the book goes back on the shelf on the way */
export function setSeat(s: Seat) {
  if (s === seat) return;
  seat = s;
  if (s === "desk") want = null;
  for (const f of listeners) f(s);
  replan();
}
/** the book still to take down or put back, if any */
const errand = () => (have !== want ? (have ?? want) : null);
const dest = (): Dest => (errand() ? "shelf" : placeOf(seat));
const BV = new THREE.Vector3();
/** before the shelf, for a book: a step out from its front, as near the book as the sofa lets you; facing it */
function shelfSpot(id: string): (P2 & { face: number }) | null {
  const b = BK?.home(id, BV);
  if (!b) return null;
  const x = BK!.frontX + 0.36, z = clamp(b.z, 0.8, SIT_AT.z - 0.5);
  return { x, z, face: Math.atan2(b.x - x, b.z - z) };
}
const standOf = (d: Dest): P2 => (d === "shelf" ? shelfSpot(errand()!) ?? PLACES.sofa.stand : PLACES[d].stand);
/** a book that's gone from the shelf (taken down for good): you no longer want it, or have it */
function forgetGone() {
  if (!BK) return;
  if (want && !BK.home(want, BV)) want = null;
  if (have && !BK.home(have, BV)) { have = null; BK.hold(null); }
}
/** what you set out to do changed: on your way, turn there and then */
function replan() {
  forgetGone();
  const to = dest();
  if (W.phase === "here") { if (to !== W.at) standUp(); }
  else if (W.phase === "sitdown") { if (to !== W.to) standUp(); }        // (got up again, from where you are)
  else if (W.phase === "standup") { if (to === W.at) sitDown(W.at); }   // (thought better of it)
  else if (W.phase === "walk") walkTo(to);
  // (reaching for a book: you finish, then go on)
}
/** a leg done: on to the next (the shelf if there's a book to take or put back; else to sit) */
function next() {
  forgetGone();
  const to = dest(), st = standOf(to);
  if (Math.hypot(st.x - W.x, st.z - W.z) > 0.03) walkTo(to);
  else if (to === "shelf") { W.phase = "reach"; W.k = 0; W.swapped = false; }
  else sitDown(to);
}
function standUp() { W.phase = "standup"; W.k = 0; W.from = { x: W.x, z: W.z, sit: W.sit }; }
function walkTo(to: Dest) {
  const p = standOf(to);
  W.phase = "walk"; W.to = to; W.d = 0;
  W.path = [{ x: W.x, z: W.z }, p];
  W.len = Math.hypot(p.x - W.x, p.z - W.z);
}
function sitDown(to: Place) { W.phase = "sitdown"; W.to = to; W.at = to; W.k = 0; W.from = { x: W.x, z: W.z, sit: W.sit }; }
const smooth = (k: number) => k * k * (3 - 2 * k);
const angTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
/** a step of the way (Wayside world.js step: 'standup', 'walk', 'sitdown', 'here'; and a reach for a book) */
function stepWay(dt: number) {
  const turn = clamp(dt * 9, 0, 1);
  if (W.phase === "standup") {
    W.k = Math.min(1, W.k + dt / (STAND_S * Math.max(0.3, W.from.sit)));
    const e = smooth(W.k), st = PLACES[W.at].stand;
    W.x = lerp(W.from.x, st.x, e); W.z = lerp(W.from.z, st.z, e); W.sit = W.from.sit * (1 - e);
    if (W.k >= 1) next();
  } else if (W.phase === "walk") {
    W.d = Math.min(W.len, W.d + dt * SPEED);
    const [a, b] = W.path, k = W.len > 1e-4 ? W.d / W.len : 1;
    W.x = lerp(a.x, b.x, k); W.z = lerp(a.z, b.z, k); W.sit = 0;
    if (W.len > 1e-4) W.face = angTo(W.face, Math.atan2(b.x - a.x, b.z - a.z), turn);
    if (W.d >= W.len) next();
  } else if (W.phase === "reach") {
    // turned to the shelf, a hand up to the book: halfway, it comes off the shelf into your hand (or goes back on)
    const id = errand(), spot = id ? shelfSpot(id) : null;
    if (spot) W.face = angTo(W.face, spot.face, turn);
    W.k = Math.min(1, W.k + dt / REACH_S);
    if (W.k >= 0.5 && !W.swapped) {
      W.swapped = true;
      if (id) { have = have ? null : id; BK?.hold(have); }
    }
    if (W.k >= 1) next();
  } else if (W.phase === "sitdown") {
    W.k = Math.min(1, W.k + dt / SIT_S);
    const e = smooth(W.k), s = PLACES[W.at].seat;
    W.x = lerp(W.from.x, s.x, e); W.z = lerp(W.from.z, s.z, e); W.sit = lerp(W.from.sit, 1, e);
    W.face = angTo(W.face, FACE_DESK, turn);
    if (W.k >= 1) W.phase = "here";
  } else {
    const s = PLACES[W.at].seat;
    W.x = s.x; W.z = s.z; W.sit = 1; W.face = angTo(W.face, FACE_DESK, clamp(dt * 5, 0, 1));
  }
  // lying down on the sofa, or sitting up: a settle where you are (along it, to its middle)
  W.lie = clamp(W.lie + (W.phase === "here" && W.at === "sofa" && seat === "lie" ? dt : -dt) * 2.2, 0, 1);
  // the book: opened once you're settled with it on the sofa
  W.open = clamp(W.open + (have && W.phase === "here" && W.at === "sofa" ? dt : -dt) * 2.5, 0, 1);
  // the chair: tucked in under you at the desk, sliding back as you rise or sit (Wayside's stool pull), out while
  // you're away
  let pull = PULL;
  if (W.phase === "here" && W.at === "desk") pull = 0;
  else if ((W.phase === "standup" || W.phase === "sitdown") && W.at === "desk") pull = PULL * (1 - W.sit);
  W.pull += (pull - W.pull) * clamp(dt * 6, 0, 1);
  chairG.position.z = W.pull;
}
/** where your body is now, in the room (the view follows it) */
export function seatAt(v: THREE.Vector3) { return fig ? fig.root.getWorldPosition(v) : v.set(W.x, 0, W.z); }

/** how you look now (as picked, without the defaults) */
export let myFig: Fig = {};
/** build the figure for this look (at once; again only if it changed) */
export function setLook(f: Fig) {
  const key = JSON.stringify(f ?? {});
  if (key === figKey && fig) return;
  figKey = key; myFig = JSON.parse(key);
  look = lookFor(myFig);
  holder.removeFromParent();                             // (the book is the shelf's: not to be thrown away with you)
  if (fig) { me.remove(fig.root); disposeTree(fig.root); }
  fig = Fig_.buildFigure(look, false, { detail: "near" });
  me.add(fig.root);
  S.ready = false;
  showMe(all);
  pose(0.016);
}

/** whether a ray meets you as you're drawn: your box (meHit) is wider than you, and beside your head it would take
 *  a tap meant for the block behind it (FUN-321: "wohn-builder's block → nothing, 5 of 5") */
export function figureOn(ray: THREE.Raycaster): boolean {
  if (!fig) return false;
  return ray.intersectObject(fig.root, true).some((h) => {
    for (let o: THREE.Object3D | null = h.object; o; o = o.parent) if (!o.visible) return false;
    return true;
  });
}

let all = true;
/** second person: all of you; first person: your hands and the keyboard */
export function showMe(a: boolean) {
  all = a;
  if (fig) { fig.head.visible = a; fig.body.visible = a; }
  // (tapped only when you can see yourself: not from inside your own head)
  const i = pickables.indexOf(meHit);
  if (a && i < 0) pickables.push(meHit);
  if (!a && i >= 0) pickables.splice(i, 1);
}

// ---------- the pose: seated at the keyboard (Wayside shop.js pose, for p.phase 'here', a laptop, nobody else) ----------
// each hand: where it reaches (the last key it struck, in your frame), how hard it is striking now (1 at the press,
// dying fast), and when it last struck (it goes back to rest a little after you stop)
interface Reach { x: number; y: number; z: number; strike: number; at: number }
const reach: Reach[] = [];
onKeyPressed((_code, k) => {
  if (!fig) return;
  // the hand on the key's side (+x is your left); the space bar, the one nearer
  const hands: THREE.Object3D[] = fig.hands;
  let n = hands.findIndex((H) => Math.sign(H.userData.sd * fig.dims.deskX) === Math.sign(k.x || 1));
  if (Math.abs(k.x) < 0.02) n = reach[0] && reach[1] ? (reach[0].at > reach[1].at ? 1 : 0) : 0;
  if (n < 0) return;
  reach[n] = { x: k.x, y: k.y, z: k.z, strike: 1, at: t };
});
const HEAD_V = new THREE.Vector3(), tv = new THREE.Vector3();

// ---------- your book in your hands (FUN-202) ----------
// held in a frame of its own (the book's: its spine up y, its halves out along +z), turned for each way of holding it:
// shut against your chest to carry it (its cover to the front), open before you sitting (its pages to you, its cover
// to the room, tipped back), open over your face lying (its pages down)
const holder = new THREE.Group();
const qBasis = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, c));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const Q_CARRY = qBasis(Z, Y, X.clone().negate());
const Q_READ = new THREE.Quaternion().setFromAxisAngle(X, 0.85).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI));
const Q_LIE_READ = new THREE.Quaternion().setFromAxisAngle(Z, 0.55).multiply(qBasis(Z.clone().negate(), X, Y.clone().negate()));
/** lying: your body along your +x (the pillow's way), your front up */
const Q_LIE = qBasis(Z, X, Y);
/** lying: where your head rests, in the room (on the pillow laid down), and the pillow's top there */
const HEAD_WX = SOFA.x - SOFA.w / 2 + 0.37, PILLOW_TOP = () => sofaSeat.height + 0.15;
const HQ = new THREE.Quaternion(), TQ = new THREE.Quaternion(), HV = new THREE.Vector3(), TV = new THREE.Vector3(), RV = new THREE.Vector3();
const PR = new THREE.Vector3(), PL = new THREE.Vector3();
/** the book to where it's held (eased; at once when it has just come into your hands or follows a reaching hand), opened
 *  as far as W.open says, and your hands on it: on its two halves open, at its lower corners shut */
function holdBook(hb: NonNullable<ReturnType<BookHooks["held"]>>, at: THREE.Vector3, q: THREE.Quaternion, dt: number, snap = false) {
  const k = snap || !S.bookIn ? 1 : clamp(dt * 10, 0, 1);
  S.bookIn = true;
  holder.position.lerp(at, k); holder.quaternion.slerp(q, k);
  const a = smooth(W.open) * 1.1, s = Math.sin(a), c = Math.cos(a);
  hb.halves[0].rotation.y = -a; hb.halves[1].rotation.y = a;
  // (in the book's frame: open, behind each cover near its outer edge, a hand's width off it, low on the book, so the
  // hands hold it from behind and never come through the pages; shut, at its lower corners. FUN-202: "the book got the
  // hand overkap")
  const o = W.open, X = hb.w / 2 + 0.05, Zh = 0.82 * hb.d;
  PR.set(X * c + Zh * s, -0.22 * hb.h, -X * s + Zh * c).multiplyScalar(o).add(TV.set(0, -hb.h / 2 - 0.01, 0.15 * hb.d).multiplyScalar(1 - o));
  PL.set(-X * c - Zh * s, -0.22 * hb.h, -X * s + Zh * c).multiplyScalar(o).add(TV.set(0, -hb.h / 2 - 0.01, 0.85 * hb.d).multiplyScalar(1 - o));
  for (const p of [PR, PL]) p.applyQuaternion(holder.quaternion).add(holder.position);
  const [hi, lo] = PR.x > PL.x + 1e-3 || (Math.abs(PR.x - PL.x) <= 1e-3 && PR.z > PL.z) ? [PR, PL] : [PL, PR];
  const hk = clamp(dt * 14, 0, 1);
  fig.hands.forEach((H: THREE.Object3D) => { H.position.lerp(H.userData.sd > 0 ? hi : lo, hk); H.rotation.set(0, 0, 0); });
}
let t = 0;
function pose(dt: number) {
  if (!fig) return;
  const dm = fig.dims;
  // where the figure is: along the way, or at its seat; lying, moved along the sofa to its middle
  stepWay(dt);
  const le = smooth(W.lie);
  const wx = lerp(W.x, LIE_AT.x, le), wz = lerp(W.z, LIE_AT.z, le);
  fig.root.position.set(-wx, 0, -(wz - Z0));
  fig.root.rotation.y = W.face - Math.PI;
  fig.root.updateWorldMatrix(true, false);
  meHit.position.set(fig.root.position.x, lerp(SIT_BASE + 0.41, 0.6, 1 - W.sit), fig.root.position.z + 0.02);
  meHit.rotation.z = seat === "lie" && W.lie > 0.5 ? Math.PI / 2 : 0;
  setPillow(le);
  const ease = clamp(dt * 7, 0, 1);
  const bob = Math.sin(t * 1.5 + h * 6) * 0.007;
  // the book in your hands, if any (the shelf's own, held in yours)
  const hb = BK?.held() ?? null;
  if (holder.parent !== fig.root) fig.root.add(holder);
  if (hb && hb.g.parent !== holder) { holder.add(hb.g); S.bookIn = false; }
  holder.visible = !!hb;
  if (fig.phones) fig.phones.visible = false;
  if (seat === "lie" && W.phase === "here" && W.at === "sofa") {
    // lying on your back along the sofa, face up, your head in the pillow at its left end (laid down under it as you
    // lie down); breathing a little; your hands folded on your chest, or holding your book up over your face
    const R = 0.165 * dm.w;
    const hx = LIE_AT.x - HEAD_WX, bx = hx - dm.neck - F.HEAD_R;
    const by = sofaSeat.height - 0.03 + R + bob * 0.5;
    BE.setFromQuaternion(Q_LIE); setBody(bx, by, 0, BE.x, BE.y, BE.z, ease);
    S.headLook = lerp(S.headLook, hb ? 0 : Math.sin(t * 0.2 + h * 7) * 0.12, 0.05);
    HQ.copy(Q_LIE).multiply(TQ.setFromEuler(BE.set(hb ? 0.05 : 0.3, S.headLook, 0)));
    BE.setFromQuaternion(HQ);
    const hy = PILLOW_TOP() + F.HEAD_R - 0.03;
    setHead(hx, hy, 0, BE.x, BE.y, BE.z, dt);
    if (hb) holdBook(hb, HV.set(hx - 0.13, hy + 0.15, 0), Q_LIE_READ, dt);
    else fig.hands.forEach((H: THREE.Object3D) => {
      tv.set(bx + 0.3, by + R * 0.95, H.userData.sd * 0.045);
      H.position.lerp(tv, ease); H.rotation.set(0, 0, 0);
    });
    S.ready = true;
    return;
  }
  if (W.phase !== "here") {
    // on your feet, or getting up, or sitting down (Wayside's pose for a figure walking: the body at standing height,
    // lowered onto the seat as you sit, a bob at each step; the head a beat behind it; the hands at your sides, swung
    // forward and back with the steps); a book carried shut against your chest; at the shelf, a hand up to the book
    const place = W.phase === "standup" ? W.at : W.to, walking = W.phase === "walk";
    const ph = (W.d / STRIDE) * Math.PI, sitBase = place === "desk" ? SIT_BASE : sofaSeat.height + 0.03;
    const base = lerp(dm.standBase, sitBase, W.sit) + (walking ? Math.abs(Math.sin(ph)) * 0.03 : bob);
    const lean = lerp(0, place === "desk" ? 0.1 : -0.12, W.sit);
    setBody(0, base, 0, lean, 0, 0, clamp(dt * 16, 0, 1));
    // (reaching: the hand on the book's side up to it and back, the head turned up to it)
    let reachAt: THREE.Vector3 | null = null, reachK = 0;
    if (W.phase === "reach") {
      const id = errand() ?? have;
      if (id && BK?.home(id, RV)) { reachAt = fig.root.worldToLocal(RV); RV.z -= 0.05; reachK = Math.sin(W.k * Math.PI); }
    }
    S.headLook = lerp(S.headLook, 0, 0.1);
    const hr = reachAt ? lerp(0.04, clamp(-(reachAt.y - base - 0.6) * 1.2, -0.5, 0.4), reachK) : lerp(0.04, place === "desk" ? 0.32 : 0.08, W.sit);
    const hv = HEAD_V.set(0, F.HEAD_R, 0).applyEuler(new THREE.Euler(hr, S.headLook, 0)), nk = dm.neck;
    setHead(hv.x, base + nk * Math.cos(lean) + hv.y + (walking ? Math.abs(Math.sin(ph + 0.6)) * 0.012 : 0), nk * Math.sin(lean) + hv.z, hr, S.headLook, 0, dt);
    const ra = reachAt as THREE.Vector3 | null, reachSd = ra ? Math.sign(ra.x || 1) : 0;
    fig.hands.forEach((H: THREE.Object3D) => {
      const sd = H.userData.sd;
      let x = sd * dm.handX, y = base + dm.handY, z = 0.04;
      if (walking) { z += Math.sin(ph) * 0.11 * sd; y += Math.abs(Math.cos(ph)) * 0.015; }
      tv.set(x, y, z);
      if (ra && Math.sign(sd) === reachSd) { tv.lerp(ra, reachK); H.position.lerp(tv, clamp(dt * 20, 0, 1)); }
      else H.position.lerp(tv, clamp(dt * (walking ? 20 : 9), 0, 1));
      H.rotation.set(0, 0, 0);
    });
    if (hb) {
      if (reachAt && reachK > 0.05) {
        const H = fig.hands.find((x: THREE.Object3D) => Math.sign(x.userData.sd) === reachSd) ?? fig.hands[0];
        holdBook(hb, HV.copy(H.position).add(TV.set(hb.d * 0.35 * reachSd, 0.02, 0.03)), Q_CARRY, dt, true);
      } else holdBook(hb, HV.set(hb.d / 2, base + 0.3, 0.2 + hb.w / 2), Q_CARRY, dt);
    }
    S.ready = true;
    return;
  }
  // seated, at the desk or on the sofa: the body settles on the seat, breathing a little; at the desk it leans in over
  // the keyboard, on the sofa it leans back into the cushions (reading, the head bent to the book)
  const sofa = W.at === "sofa";
  const base = (sofa ? sofaSeat.height + 0.03 : SIT_BASE) + bob, lean = sofa ? -0.16 : 0.1;
  setBody(0, base, 0, lean, 0, 0, S.ready ? ease : 1);
  // the head a beat behind, bent to the screen (or looking across the room), now and then turning a little
  const look = hb ? Math.sin(t * 0.12 + h * 7) * 0.03 : Math.sin(t * 0.3 + h * 7) * (sofa ? 0.14 : 0.08);
  S.headLook = lerp(S.headLook, look, 0.12);
  const hr = sofa ? (hb ? 0.36 : 0.08) : 0.32;
  const hv = HEAD_V.set(0, F.HEAD_R, 0).applyEuler(new THREE.Euler(hr, S.headLook, 0)), nk = dm.neck;
  setHead(hv.x, base + nk * Math.cos(lean) + hv.y, nk * Math.sin(lean) + hv.z, hr, S.headLook, 0, dt);
  // the headphones round the neck, as everyone's are until they put them on
  if (fig.phones) { fig.phones.visible = false; fig.phones.position.set(0, -0.15, -0.02); fig.phones.rotation.x = -1.35; }
  if (sofa) {
    // the hands in your lap; or your book, open, held up before you
    if (hb) holdBook(hb, HV.set(0, base + 0.3, 0.29), Q_READ, dt);
    else fig.hands.forEach((H: THREE.Object3D) => {
      const sd = H.userData.sd;
      tv.set(sd * dm.deskX * 0.85, base + 0.07, 0.17);
      H.position.lerp(tv, ease); H.rotation.set(0.5, 0, 0);
    });
    S.ready = true;
    return;
  }
  // the hands: resting on the home row, still; as you type, the one on the key's side goes to it and strikes it (the
  // hand's middle sits behind the key it presses: the fingers reach forward), then back to rest when you stop
  fig.hands.forEach((H: THREE.Object3D, n: number) => {
    const sd = H.userData.sd;
    const r = reach[n];
    const busy = r && t - r.at < 0.9;
    const top = TY + 0.033;
    let x = sd * dm.deskX * 0.95, y = top + 0.03, z = KB.z - 0.035;
    if (busy) {
      r.strike = Math.max(0, r.strike - dt * 14);
      x = lerp(x, r.x, 0.75); z = r.z - 0.035;
      y = TY + r.y + 0.02 + 0.012 * (1 - r.strike);       // down on the key as it's pressed, lifting after
    }
    tv.set(x, y, z);
    if (!S.ready) H.position.copy(tv); else H.position.lerp(tv, clamp(dt * (busy ? 26 : 6), 0, 1));
    H.rotation.set(1.25, 0, 0);
  });
  S.ready = true;
}
const BE = new THREE.Euler(), BQ = new THREE.Quaternion();
/** the body to a place and a turn, eased (k 1: there at once) */
function setBody(x: number, y: number, z: number, rx: number, ry: number, rz: number, k: number) {
  fig.body.position.lerp(tv.set(x, y, z), k);
  BQ.setFromEuler(BE.set(rx, ry, rz)); fig.body.quaternion.slerp(BQ, k);
}
/** the head likewise, a beat behind the body */
function setHead(x: number, y: number, z: number, rx: number, ry: number, rz: number, dt: number) {
  const k = S.ready ? clamp(dt * 10, 0, 1) : 1;
  fig.head.position.lerp(tv.set(x, y, z), k);
  BQ.setFromEuler(BE.set(rx, ry, rz)); fig.head.quaternion.slerp(BQ, S.ready ? clamp(dt * 8, 0, 1) : 1);
}

/** where your eyes are, for first person (Wayside: your head, 8 cm forward, 2 cm up), eased as the head moves */
export const EYE = new THREE.Vector3(0, SEAT + 0.7, CZ - 0.02);
const eyeW = new THREE.Vector3(), fwd = new THREE.Vector3();
let eyeSet = false;
export function stepMe(dt: number) {
  t += dt;
  pose(dt);
  if (!fig) return;
  fig.head.getWorldPosition(eyeW);
  me.getWorldDirection(fwd);                            // (the figure's +z, in the room)
  eyeW.addScaledVector(fwd, 0.08); eyeW.y += 0.02;
  if (!eyeSet) { EYE.copy(eyeW); eyeSet = true; } else EYE.lerp(eyeW, clamp(dt * 9, 0, 1));
}

setLook({});

// ---------- behind you: a point the camera sees only through your head or body (a block's tag then hides, FUN-229) ----------
const ray = new THREE.Raycaster(), toP = new THREE.Vector3(), camAt = new THREE.Vector3();
export function behindMe(p: THREE.Vector3): boolean {
  if (!fig || !all || !fig.head.visible) return false;
  camera.getWorldPosition(camAt);
  toP.subVectors(p, camAt); const far = toP.length(); toP.normalize();
  ray.set(camAt, toP); ray.far = far - 0.02;
  return ray.intersectObjects([fig.head, fig.body], true).length > 0;
}

const headBox = new THREE.Box3(), headBall = new THREE.Sphere(), toHead = new THREE.Vector3(), toSpot = new THREE.Vector3();
/** whether your head (hair and all, with room to spare: grow) hides p from the camera (FUN-279: a spot suggested for a
 *  new block must be seen) */
export function behindMyHead(p: THREE.Vector3, grow = 1.25): boolean {
  if (!fig || !all || !fig.head.visible) return false;
  camera.getWorldPosition(camAt);
  headBox.setFromObject(fig.head).getBoundingSphere(headBall);
  const d = toHead.subVectors(headBall.center, camAt).length();
  if (d > p.distanceTo(camAt)) return false;
  toHead.normalize(); toSpot.subVectors(p, camAt).normalize();
  return Math.acos(Math.min(1, toHead.dot(toSpot))) < Math.asin(Math.min(1, headBall.radius * grow / d));
}

// ---------- your head: where your line shows over you, and the still of you in your menu ----------
/** where the top of your head is, in the room */
export function headTop(v: THREE.Vector3) {
  if (fig) { fig.head.getWorldPosition(v); v.y += 0.17; } else v.set(EYE.x, EYE.y + 0.15, EYE.z + 0.08);
  return v;
}
function portrait(size: number): string | null {
  const k = stillKit();
  const parent = fig.root.parent as THREE.Object3D, dm = fig.dims;
  const hands = fig.hands as THREE.Object3D[];
  const at = {
    p: fig.root.position.clone(), r: fig.root.rotation.clone(), bp: fig.body.position.clone(), br: fig.body.rotation.clone(),
    hp: fig.head.position.clone(), hr: fig.head.rotation.clone(), vis: [fig.head.visible, fig.body.visible, fig.root.visible],
    hands: hands.map((H) => H.visible),
  };
  try {
    k.sc.add(fig.root);
    // standing, as Wayside's figure is when its still is taken: the body on its standing base, the head over it,
    // turned .42 (world.js snapshot); the hands, at the keyboard here, out of the picture
    fig.root.position.set(0, 0, 0); fig.root.rotation.set(0, 0.42, 0);
    fig.body.position.set(0, dm.standBase, 0); fig.body.rotation.set(0, 0, 0);
    fig.head.rotation.set(0, 0, 0); fig.head.position.set(0, dm.standBase + dm.neck + F.HEAD_R, 0);
    fig.head.visible = fig.body.visible = fig.root.visible = true;
    hands.forEach((H) => (H.visible = false));
    // Wayside's still camera (world.js framing): on the head, as high as it is
    const hy = 0.81 * ((dm.h ?? 1) - 1);
    k.cam.position.set(0, 1.52 + hy, 1.4); k.cam.lookAt(0, 1.46 + hy, 0);
    k.r.setPixelRatio(1); k.r.setSize(size, size, false);
    k.r.render(k.sc, k.cam);
    return k.r.domElement.toDataURL("image/png");
  } finally {
    parent.add(fig.root);
    fig.root.position.copy(at.p); fig.root.rotation.copy(at.r);
    fig.body.position.copy(at.bp); fig.body.rotation.copy(at.br);
    fig.head.position.copy(at.hp); fig.head.rotation.copy(at.hr);
    [fig.head.visible, fig.body.visible, fig.root.visible] = at.vis;
    hands.forEach((H, n) => (H.visible = at.hands[n]));
  }
}

// ---------- your picture, for your menu (FUN-169: drawn as Wayside's, "the avatar need to be like wayside cafe") ----------
// Wayside draws the figure on its own (wayside app/src/scene/world.js, portrait's snapshot): in a small scene of its own,
// lit warm from the front with two rims behind, on nothing (the tile's own colour shows through), a little turned, head
// and shoulders through a long lens. Here your figure sits at the desk, so it's lent to that scene for the one picture
// (sat up, looking ahead), then put back; its own small renderer, as Wayside's, so the picture can be see-through.
let still: { r: THREE.WebGLRenderer; sc: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;
function stillKit() {
  if (still) return still;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setClearColor(0x000000, 0);
  r.toneMapping = renderer.toneMapping; r.toneMappingExposure = renderer.toneMappingExposure;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xfff3e2, 0x3b2d22, 0.95));
  const key = new THREE.DirectionalLight(0xffe4bd, 1.05); key.position.set(-1.6, 2.4, 3); sc.add(key);
  const rim = new THREE.DirectionalLight(0xffd08a, 1.35); rim.position.set(1.7, 2.2, -2.6); sc.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffe7c4, 0.7); rim2.position.set(-1.9, 1.4, -2.2); sc.add(rim2);
  return (still = { r, sc, cam: new THREE.PerspectiveCamera(22, 1, 0.1, 30) });
}
const stillCam = new THREE.PerspectiveCamera(58, 1, 0.03, 60);
const hv = new THREE.Vector3();
/** a still of you, head and shoulders, in the room's light now: drawn from in front of your face, between you and the
 *  keyboard, then the room drawn again as it was, all before the frame is shown (call it just after a render) */
export function stillOfMe(size = 160): string | null {
  if (!fig) return null;
  try { return portrait(size); } catch (e) { console.warn("wohn: the menu's picture, drawn in the room instead:", e); }
  const was = [fig.head.visible, fig.body.visible];
  fig.head.visible = fig.body.visible = true;
  fig.head.getWorldPosition(hv);
  const cv = renderer.domElement, W = cv.width, H = cv.height, s = Math.min(W, H);
  stillCam.aspect = W / H; stillCam.updateProjectionMatrix();
  // level with the face (bent to the screen) and a little to the side, head and shoulders in frame
  stillCam.position.set(hv.x + 0.1, hv.y - 0.07, hv.z - 0.42);
  stillCam.lookAt(hv.x, hv.y - 0.1, hv.z);
  renderer.render(scene, stillCam);
  const out = document.createElement("canvas"); out.width = out.height = size;
  out.getContext("2d")!.drawImage(cv, (W - s) / 2, (H - s) / 2, s, s, 0, 0, size, size);
  [fig.head.visible, fig.body.visible] = was;
  renderer.render(scene, camera);
  return out.toDataURL("image/png");
}
