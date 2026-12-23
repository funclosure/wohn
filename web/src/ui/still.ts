// While the room loads, it looks like the room (FUN-304: "anyway to make the loading state looks better?"). The person
// picked A: the room as they last saw it, blurred, and the real one comes into focus over it. index.html paints that
// before any of the room's code runs; this keeps what it needs, on this device only (localStorage):
// - a small picture of the room (64 px across, 40 on a phone, a JPEG of about 2 KB: no text can be read in it), one by day and one by
//   night, taken from the view a page lands in, so the blurred room is framed as the real one will be;
// - whether the room was dark at each ten minutes of the day, so the first paint is in the right light.
// And it says when the room is drawn, so the cover fades.
import * as THREE from "three";
import { renderer, scene, camera } from "../scene/kit.ts";

type Boot = { ready(): void; say(text: string): void; done: boolean };
const boot = () => (window as unknown as { __wohnBoot?: Boot }).__wohnBoot;
const headless = new URLSearchParams(location.search).has("headless");
const q = new URLSearchParams(location.search);
/** the view a page lands in, as index.html reads it from the address */
const viewKey = [q.get("view") || "second", Math.round(Number(q.get("yaw") || 0) * 10), Math.round(Number(q.get("zoom") || 1) * 10), Math.round(Number(q.get("pitch") || 0) * 10)].join(":");

let roomIn = false, readied = false, landPos: THREE.Vector3 | null = null, landQ: THREE.Quaternion | null = null;
let night = false, wantStill = false, lastMark = "";
/** the room's data has come: the next frame drawn is the room */
export function roomArrived() { roomIn = true; }
/** the room's server isn't answering yet: said over the cover, which stays */
export function bootSay(text: string) { const b = boot(); if (b && !b.done) b.say(text); }

/** after each frame is drawn: the cover goes once the room is in it; now and then a picture is kept */
export function afterFrame(isNight: boolean) {
  night = isNight;
  if (roomIn && !readied) {
    readied = true;
    landPos = camera.position.clone(); landQ = camera.quaternion.clone();
    boot()?.ready();
    setTimeout(() => { wantStill = true; }, 4000);           // (once it has settled: its blocks, its light)
  }
  markLight();
  if (wantStill) { wantStill = false; keep(); }
}
/** whether the room is dark now, at this ten minutes of the day, as this device shows it */
function markLight() {
  const d = new Date(), slot = Math.floor((d.getHours() * 60 + d.getMinutes()) / 10), mark = `${slot}:${night}`;
  if (mark === lastMark) return;
  lastMark = mark;
  try {
    const was = (localStorage.getItem("wohn:nights") ?? "").padEnd(144, "?");
    localStorage.setItem("wohn:nights", was.slice(0, slot) + (night ? "1" : "0") + was.slice(slot + 1));
    localStorage.setItem("wohn:night", night ? "1" : "0");
  } catch {}
}
const small = document.createElement("canvas");
/** a small picture of the room, if the view is the one the page landed in; right after a frame, while it's drawn */
function keep() {
  if (headless || !landPos || !landQ) return;
  if (camera.position.distanceTo(landPos) > 0.03 || camera.quaternion.angleTo(landQ) > 0.03) return;
  const c = renderer.domElement, w = c.width, h = c.height;
  if (!w || !h) return;
  // (64 across a landscape window, 40 across a portrait one: so a phone's picture is 40×86, not 30×64)
  const k = w >= h ? 64 / w : 40 / w;
  small.width = Math.max(1, Math.round(w * k)); small.height = Math.max(1, Math.round(h * k));
  const g = small.getContext("2d");
  if (!g) return;
  g.drawImage(c, 0, 0, small.width, small.height);
  try {
    const src = small.toDataURL("image/jpeg", 0.85);
    localStorage.setItem(night ? "wohn:still:night" : "wohn:still:day", JSON.stringify({ src, w: innerWidth, h: innerHeight, view: viewKey, at: Date.now() }));
  } catch {}
}
// (every minute or so; and as the page is put away, drawn once more then and there, as a hidden page draws no frames)
setInterval(() => { wantStill = true; }, 60_000);
addEventListener("visibilitychange", () => { if (document.hidden && readied) { renderer.render(scene, camera); keep(); } });
addEventListener("pagehide", () => { if (readied) { renderer.render(scene, camera); keep(); } });
