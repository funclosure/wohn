// The city's clock on the wall (FUN-172; the person, 12-13: "I need the clock on the wall"), Wayside's as it is (its
// shop.js clockG and drawClock, FUN-57 there: "can be this type of clock", a flip calendar wall clock): a black square
// case, the city across its top, flaps for the weekday (AM or PM beside it where the language writes one), the date and
// the month, and a small dial with its hands, all in the time of the city whose light the room has. Drawn again only
// when the minute or the city changes. Here it hangs on the right wall over its window, high, where a glance right
// from the chair finds it past the whiteboard (the front wall's stretch beside the window is behind the easel). A tap
// on it opens the sky menu, as in Wayside.
import * as THREE from "three";
import { scene } from "./kit.ts";
import { Mt, put, rb } from "./make.ts";
import { RW, T } from "./room.ts";
import { pickables } from "./blocks.ts";

/** what it shows (Wayside's sky/control.ts ClockFace) */
export interface ClockFace { city: string; weekday: string; period: string; day: string; month: string; hour: number; minute: number }
const faces = new Map<string, Intl.DateTimeFormat[]>();
export function clockFace(name: string, tz: string, ms: number, loc = navigator.language || "en"): ClockFace {
  const key = loc + " " + tz;
  let f = faces.get(key);
  if (!f) {
    f = [
      new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: tz }),
      new Intl.DateTimeFormat(loc, { day: "numeric", month: "long", timeZone: tz }),
      new Intl.DateTimeFormat(loc, { hour: "numeric", minute: "numeric", timeZone: tz }),
      new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: tz }),
    ];
    faces.set(key, f);
  }
  const part = (fm: Intl.DateTimeFormat, type: string) => fm.formatToParts(ms).find((p) => p.type === type)?.value ?? "";
  const up = (s: string) => (/^[\x00-\x7f]*$/.test(s) ? s.toUpperCase() : s);
  return {
    city: up(name), weekday: up(f[0].format(ms).replace(/\.$/, "")), period: part(f[2], "dayPeriod"),
    day: part(f[1], "day"), month: part(f[1], "month"),
    hour: Number(part(f[3], "hour")) % 24, minute: Number(part(f[3], "minute")),
  };
}

const CLK_SANS = '"Helvetica Neue", Helvetica, Inter, "PingFang TC", "Noto Sans TC", "Hiragino Sans", system-ui, sans-serif';
/** text as large as fits its width, from size down */
function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, weight: string, align: CanvasTextAlign = "center") {
  let px = size;
  do { g.font = `${weight} ${px}px ${CLK_SANS}`; px -= 2; } while (px > 12 && g.measureText(text).width > maxW);
  g.textAlign = align; g.fillText(text, x, y);
}
/** a flap: dark card with the hinge across its middle */
function flap(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = "#262626"; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 10); else g.rect(x, y, w, h); g.fill();
  g.fillStyle = "#0c0c0c"; g.fillRect(x, y + h / 2 - 2, w, 4);
}
function drawClock(g: CanvasRenderingContext2D, w: number, h: number, c: ClockFace | null) {
  g.fillStyle = "#121212"; g.fillRect(0, 0, w, h);
  if (!c) return;
  g.textBaseline = "middle"; g.fillStyle = "#f2f2f2";
  fitText(g, c.city, w / 2, 62, w - 70, 64, "700");
  flap(g, 32, 112, 200, 120);
  g.fillStyle = "#f2f2f2"; fitText(g, c.weekday, c.period ? 108 : 132, 172, c.period ? 130 : 180, 60, "700");
  if (c.period) { g.fillStyle = "#d6d6d6"; fitText(g, c.period, 200, 186, 56, 22, "600"); }
  flap(g, 250, 112, 230, 214);
  g.fillStyle = "#ffffff"; fitText(g, c.day, 365, 222, 210, 176, "700");
  flap(g, 250, 342, 230, 120);
  g.fillStyle = "#f2f2f2"; fitText(g, c.month, 365, 402, 214, 50, "600");
  const cx = 132, cy = 352, r = 96;
  g.fillStyle = "#0a0a0a"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#e8e8e8"; g.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r0 = i % 3 ? r - 16 : r - 24;
    g.lineWidth = i % 3 ? 3 : 5;
    g.beginPath(); g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); g.lineTo(cx + Math.sin(a) * (r - 7), cy - Math.cos(a) * (r - 7)); g.stroke();
  }
  const hA = (((c.hour % 12) + c.minute / 60) / 12) * Math.PI * 2, mA = (c.minute / 60) * Math.PI * 2;
  g.lineWidth = 7; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(hA) * r * 0.5, cy - Math.cos(hA) * r * 0.5); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(mA) * r * 0.78, cy - Math.cos(mA) * r * 0.78); g.stroke();
  g.fillStyle = "#c8372d"; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
}

// the clock: Wayside's size (0.4 m), its case and lit face
// (over the right window, its head's casing at 2.12, the beam along the wall from 2.66; centred on the window, z -0.25)
const CLK = 0.4, CLKY = 2.37, CLKZ = -0.25;
const clockG = new THREE.Group(); clockG.name = "clock"; clockG.position.set(RW / 2 - T / 2 - 0.03, CLKY, CLKZ); clockG.rotation.y = -Math.PI / 2; scene.add(clockG);
put(clockG, rb(CLK, CLK, 0.05, 0.035), Mt(0x161616, { roughness: 0.45 }), 0, 0, 0).castShadow = false;
const canvas = document.createElement("canvas"); canvas.width = canvas.height = 512;
const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
const face = new THREE.Mesh(new THREE.PlaneGeometry(CLK - 0.03, CLK - 0.03), Mt(0xffffff, { map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }));
face.position.z = 0.0255; face.userData.skyClock = true; clockG.add(face); pickables.push(face);

// ---------- or a round one (FUN-176, the kit's clocks): a cream dial in a dark rim, the city small under twelve ----------
function drawRound(g: CanvasRenderingContext2D, w: number, h: number, c: ClockFace | null) {
  const cx = w / 2, cy = h / 2, r = w / 2;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#f4efe4"; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#2a2724"; g.lineCap = "round";
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0, r0 = r - (big ? 44 : 26);
    g.lineWidth = big ? 9 : 3;
    g.beginPath(); g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); g.lineTo(cx + Math.sin(a) * (r - 14), cy - Math.cos(a) * (r - 14)); g.stroke();
  }
  g.fillStyle = "#2a2724"; g.textAlign = "center"; g.textBaseline = "middle";
  for (const [n, a] of [["12", 0], ["3", 0.25], ["6", 0.5], ["9", 0.75]] as const) {
    g.font = `500 58px ${CLK_SANS}`;
    g.fillText(n, cx + Math.sin(a * Math.PI * 2) * (r - 92), cy - Math.cos(a * Math.PI * 2) * (r - 92) + 3);
  }
  if (!c) return;
  g.fillStyle = "#8a8378"; fitText(g, c.city, cx, cy - 74, 190, 26, "600");
  const hA = (((c.hour % 12) + c.minute / 60) / 12) * Math.PI * 2, mA = (c.minute / 60) * Math.PI * 2;
  g.strokeStyle = "#2a2724";
  g.lineWidth = 16; g.beginPath(); g.moveTo(cx - Math.sin(hA) * 22, cy + Math.cos(hA) * 22); g.lineTo(cx + Math.sin(hA) * r * 0.5, cy - Math.cos(hA) * r * 0.5); g.stroke();
  g.lineWidth = 10; g.beginPath(); g.moveTo(cx - Math.sin(mA) * 30, cy + Math.cos(mA) * 30); g.lineTo(cx + Math.sin(mA) * r * 0.76, cy - Math.cos(mA) * r * 0.76); g.stroke();
  g.fillStyle = "#c8372d"; g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
}
const RND = 0.36;
const roundG = new THREE.Group(); roundG.name = "clock"; roundG.position.set(RW / 2 - T / 2 - 0.03, CLKY, CLKZ); roundG.rotation.y = -Math.PI / 2; roundG.visible = false; scene.add(roundG);
{
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RND / 2 - 0.012, 0.016, 12, 64), Mt(0x2a2724, { roughness: 0.4 }));
  rim.position.z = 0.03; roundG.add(rim);
  const back = put(roundG, new THREE.CylinderGeometry(RND / 2 - 0.01, RND / 2 - 0.01, 0.04, 48), Mt(0x2a2724, { roughness: 0.5 }), 0, 0, 0.012);
  back.rotation.x = Math.PI / 2; back.castShadow = false;
}
const rCanvas = document.createElement("canvas"); rCanvas.width = rCanvas.height = 512;
const rTex = new THREE.CanvasTexture(rCanvas); rTex.colorSpace = THREE.SRGBColorSpace; rTex.anisotropy = 8;
const rFace = new THREE.Mesh(new THREE.CircleGeometry(RND / 2 - 0.022, 64), Mt(0xffffff, { map: rTex, roughness: 0.6 }));
rFace.position.z = 0.0325; rFace.userData.skyClock = true; roundG.add(rFace); pickables.push(rFace);
// (glass over the dial: a faint sheen)
const glass = new THREE.Mesh(new THREE.CircleGeometry(RND / 2 - 0.02, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false }));
glass.position.z = 0.04; roundG.add(glass);

let kind = "flip";
/** the clock that hangs there now (a part can stand in for it: FUN-210) */
export const clockGroup = () => (kind === "round" ? roundG : clockG);
/** which clock hangs there: the flip clock, the round one, or none (FUN-176) */
export function setClockKind(k: string) {
  if (k === kind) return;
  kind = k; key = "";
  clockG.visible = k === "flip"; roundG.visible = k === "round";
  face.visible = k === "flip"; rFace.visible = k === "round";
}
/** where it hangs, for its mark */
export const CLOCK_AT = new THREE.Vector3(RW / 2 - T / 2 - 0.03, CLKY, CLKZ);

let key = "";
/** the clock at this moment in this city: drawn again only when its minute or the city changes */
export function stepClock(name: string, tz: string, ms: number) {
  const k = `${name}|${tz}|${Math.floor(ms / 60000)}`;
  if (k === key || kind === "none") return;
  key = k;
  if (kind === "round") { drawRound(rCanvas.getContext("2d")!, 512, 512, clockFace(name, tz, ms)); rTex.needsUpdate = true; }
  else { drawClock(canvas.getContext("2d")!, 512, 512, clockFace(name, tz, ms)); tex.needsUpdate = true; }
}
