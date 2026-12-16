// The dressing card's pictures (FUN-176): each choice drawn as the thing itself, by the same code that draws it in the
// room: a wood's grain, a plaster, a floor, a print, the name plate; the lamps and the plants made small and lit in a
// little scene of their own. Each is drawn once and kept. And a ready-made look as a small picture of the room.
import * as THREE from "three";
import { TONES, PAINTS, WALLS, FLOORS, GLOWS, isTone, type Design, type Tone, type Choice } from "../design.ts";
import { drawGrain, drawPlaster, drawFloor, type FloorKind } from "../scene/surfaces.ts";
import { drawArt, type ArtKind } from "../scene/kitparts/art.ts";
import { standingLamp, deskLamp, type LampKind, type DeskLampKind } from "../scene/kitparts/lamps.ts";
import { cornerPlant, type PlantKind } from "../scene/kitparts/plants.ts";
import { sofaModel } from "../scene/sofa.ts";
import { drawPlate } from "../scene/room.ts";
import { seeded } from "../scene/make.ts";

type G = CanvasRenderingContext2D;
const kept = new Map<string, string>();
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const rgbOf = (c: number) => `${(c >> 16) & 255},${(c >> 8) & 255},${c & 255}`;
function canvas(w: number, h: number, draw: (g: G, w: number, h: number) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!, w, h);
  return c.toDataURL();
}
/** a painted wood as a tone, for its grain (faint streaks of its own darker and lighter) */
const paintTone = (p: { c: number; dark: number }): Tone => ({ c: p.c, dark: p.dark, grain: hex(p.c), streakDark: rgbOf(p.dark), streakLight: rgbOf(new THREE.Color(p.c).lerp(new THREE.Color(0xffffff), 0.25).getHex()), side: p.dark, seat: p.c, leg: p.dark });
/** a part of a big drawing, made small: the middle `part` of it */
function crop(draw: (g: G, w: number, h: number) => void, size: number, part: number, out = 128) {
  return canvas(out, out, (g) => {
    const big = document.createElement("canvas"); big.width = big.height = size; draw(big.getContext("2d")!, size, size);
    const s = size * part; g.drawImage(big, (size - s) / 2, (size - s) / 2, s, s, 0, 0, out, out);
  });
}

// ---------- the little scene, for the things with a shape ----------
let three: { r: THREE.WebGLRenderer; s: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;
function shot(obj: THREE.Object3D, w = 128, h = 128, evening = 0.6) {
  if (!three) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(2); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xfff6ea, 0xb9a48a, 2.2));
    const d = new THREE.DirectionalLight(0xfff0d6, 2.2); d.position.set(2, 3, 3); s.add(d);
    three = { r, s, cam: new THREE.PerspectiveCamera(28, 1, 0.01, 50) };
  }
  const { r, s, cam } = three;
  r.setSize(w, h, false); cam.aspect = w / h;
  s.add(obj);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const R = Math.max(sz.y, sz.x * 1.1, sz.z) * 0.62;
  const dist = R / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(c.x + dist * 0.28, c.y + dist * 0.12, c.z + dist * 0.95); cam.lookAt(c); cam.updateProjectionMatrix();
  r.toneMappingExposure = 1 - 0.2 * evening;
  r.render(s, cam);
  const url = r.domElement.toDataURL();
  s.remove(obj);
  obj.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  return url;
}

// ---------- each part's pictures ----------
function view(season: string) {
  return canvas(128, 128, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, season === "winter" ? "#a9c4d8" : "#8fbde2"); sky.addColorStop(1, "#eef0ea");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // the mountain, its snow, the hills, the lake, the meadow and a few trees
    g.fillStyle = "#8a949e"; g.beginPath(); g.moveTo(10, 78); g.lineTo(64, 30); g.lineTo(118, 78); g.fill();
    g.fillStyle = "#f6f6f2"; g.beginPath(); g.moveTo(64, 30); g.lineTo(season === "winter" ? 30 : 46, season === "winter" ? 62 : 46); g.lineTo(season === "winter" ? 98 : 82, season === "winter" ? 62 : 46); g.fill();
    const hill = { summer: "#6f855c", spring: "#7f9a5a", autumn: "#a2834e", winter: "#dfe4e8" }[season]!;
    const meadow = { summer: "#a6b47e", spring: "#b3c67c", autumn: "#c8a865", winter: "#f2f4f5" }[season]!;
    g.fillStyle = hill; g.beginPath(); g.moveTo(0, 82); g.quadraticCurveTo(40, 62, 70, 78); g.quadraticCurveTo(100, 66, 128, 80); g.lineTo(128, 128); g.lineTo(0, 128); g.fill();
    g.fillStyle = season === "winter" ? "#b9cad3" : "#8fb0bd"; g.fillRect(0, 84, w, 10);
    g.fillStyle = meadow; g.fillRect(0, 94, w, h);
    const leaves = { summer: ["#6f8c55", "#7f9c5e"], spring: ["#e9b9c8", "#8cb062"], autumn: ["#c8693a", "#d9a13d"], winter: ["#dfe5ea", "#4f5a5e"] }[season]!;
    const r = seeded(9);
    for (let i = 0; i < 6; i++) { const x = 8 + i * 22 + r() * 6, y = 100 + r() * 14; g.fillStyle = "#5e4a3a"; g.fillRect(x - 1, y, 2, 9); g.fillStyle = leaves[i % 2]; g.beginPath(); g.arc(x, y, 7 + r() * 3, 0, 7); g.fill(); }
  });
}
function glow(id: keyof typeof GLOWS) {
  return canvas(128, 128, (g, w, h) => {
    g.fillStyle = "#2b2724"; g.fillRect(0, 0, w, h);
    const t = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 60);
    t.addColorStop(0, `rgba(${GLOWS[id].halo},1)`); t.addColorStop(0.35, `rgba(${GLOWS[id].halo},.55)`); t.addColorStop(1, `rgba(${GLOWS[id].halo},0)`);
    g.fillStyle = t; g.fillRect(0, 0, w, h);
  });
}
function clock(kind: string) {
  return canvas(128, 128, (g, w, h) => {
    g.fillStyle = "#e7dfd1"; g.fillRect(0, 0, w, h);
    if (kind === "none") { g.strokeStyle = "rgba(60,50,40,.35)"; g.setLineDash([5, 5]); g.lineWidth = 2; g.strokeRect(34, 34, 60, 60); return; }
    if (kind === "flip") {
      g.fillStyle = "#121212"; g.fillRect(30, 30, 68, 68);
      g.fillStyle = "#262626"; g.fillRect(62, 44, 30, 26); g.fillStyle = "#fff"; g.font = "700 20px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("13", 77, 58);
      g.fillStyle = "#0a0a0a"; g.beginPath(); g.arc(46, 76, 12, 0, 7); g.fill(); g.strokeStyle = "#ddd"; g.lineWidth = 2; g.beginPath(); g.moveTo(46, 76); g.lineTo(46, 67); g.moveTo(46, 76); g.lineTo(53, 79); g.stroke();
      return;
    }
    g.fillStyle = "#2a2724"; g.beginPath(); g.arc(64, 64, 36, 0, 7); g.fill();
    g.fillStyle = "#f4efe4"; g.beginPath(); g.arc(64, 64, 31, 0, 7); g.fill();
    g.strokeStyle = "#2a2724"; g.lineCap = "round"; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 46); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(77, 70); g.stroke();
    g.fillStyle = "#c8372d"; g.beginPath(); g.arc(64, 64, 3, 0, 7); g.fill();
  });
}
const none = () => canvas(128, 128, (g) => { g.fillStyle = "#e7dfd1"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "rgba(60,50,40,.35)"; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.arc(64, 64, 30, 0, 7); g.stroke(); });

/** the picture of a choice: a data URL, drawn once */
export function picOf(slot: string, c: string, d: Design): string {
  const key = `${slot}:${c}${slot === "plate" && c === "wood" ? ":" + d.desk : ""}${slot === "art" && c === "none" ? ":" + d.walls : ""}${slot === "lamp" ? ":" + d.desk : ""}${slot === "floorlamp" ? ":" + d.floor : ""}`;
  let u = kept.get(key);
  if (u) return u;
  if (slot === "wood") u = canvas(128, 128, drawGrain(isTone(c) ? TONES[c] : paintTone(PAINTS[c as keyof typeof PAINTS])));
  else if (slot === "desk" || slot === "chair") u = canvas(128, 128, drawGrain(TONES[c as keyof typeof TONES]));
  else if (slot === "walls") u = crop(drawPlaster(WALLS[c as keyof typeof WALLS]), 512, 0.5);
  else if (slot === "floor") u = crop(drawFloor(c as FloorKind), 1024, 0.42);
  else if (slot === "glow") u = glow(c as keyof typeof GLOWS);
  else if (slot === "view") u = view(c);
  else if (slot === "clock") u = clock(c);
  else if (slot === "art") u = c === "none" ? crop(drawPlaster(WALLS[d.walls]), 512, 0.5) : canvas(192, 126, drawArt(c as ArtKind));
  else if (slot === "plate") u = canvas(240, 100, drawPlate(c, TONES[d.desk]));
  // a lamp where it stands (FUN-185): a desk lamp on a bit of the desk, a floor lamp on a patch of the floor
  else if (slot === "lamp") {
    if (c === "none") u = none();
    else {
      const l = deskLamp(c as DeskLampKind, GLOWS[d.glow].shade); l.set(0.55);
      const g = new THREE.Group(); g.add(l.g);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.3), new THREE.MeshStandardMaterial({ color: TONES[d.desk].c, roughness: 0.6 }));
      top.position.set(0.06, -0.015, 0); g.add(top);
      u = shot(g); l.dispose?.(); (top.material as THREE.Material).dispose();
    }
  }
  else if (slot === "floorlamp") {
    if (c === "none") u = none();
    else {
      const l = standingLamp(c as LampKind, 1, GLOWS[d.glow].shade); l.set(0.55);
      const g = new THREE.Group(); g.add(l.g);
      const fl = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: FLOORS[d.floor].chip, roughness: 0.8 }));
      fl.position.y = -0.001; g.add(fl);
      u = shot(g); l.dispose?.(); (fl.material as THREE.Material).dispose();
    }
  }
  else if (slot === "plant") u = c === "none" ? none() : shot(cornerPlant(c as PlantKind, 0, 0, seeded(7731), 1));
  else if (slot === "sofa") {
    if (c === "none") u = none();
    else { const own: THREE.Material[] = []; const m = sofaModel(c as Exclude<Choice<"sofa">, "none">, own); m.rotation.y = Math.PI + 0.45; u = shot(m); for (const x of own) x.dispose(); }
  }
  else u = none();
  kept.set(key, u);
  return u;
}

/** a ready-made look as a small picture of the room: the front wall and its window onto the view, the floor, the desk
 *  with its lamp, the plant and the clock, in the look's own colours (flat, as Wayside's looks are) */
export function lookGlyph(d: Design): string {
  const wood = isTone(d.wood) ? TONES[d.wood].c : PAINTS[d.wood].c, wall = WALLS[d.walls].base, floor = FLOORS[d.floor].chip;
  const sky = d.view === "winter" ? "#c9d8e2" : "#a9cbe4", hill = { summer: "#7f9a63", spring: "#9ab86a", autumn: "#c0904a", winter: "#eef1f3" }[d.view];
  const desk = hex(TONES[d.desk].c), leg = hex(TONES[d.desk].leg), light = `rgb(${GLOWS[d.glow].halo})`;
  const plant = d.plant === "none" ? "" : `<rect x="12" y="50" width="10" height="9" rx="1.5" fill="#c9b8a0"/><ellipse cx="17" cy="${d.plant === "snake" ? 42 : 44}" rx="${d.plant === "snake" ? 4 : 8}" ry="${d.plant === "snake" ? 10 : 8}" fill="${d.plant === "rubber" ? "#3f5a3a" : "#5f8a4c"}"/>`;
  const clockG = d.clock === "none" ? "" : d.clock === "round" ? `<circle cx="108" cy="15" r="5" fill="#f4efe4" stroke="#2a2724" stroke-width="1.6"/>` : `<rect x="103" y="10" width="10" height="10" rx="1.5" fill="#161616"/>`;
  return `<svg viewBox="0 0 120 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<rect width="120" height="72" fill="${wall}"/>
<rect x="0" y="54" width="120" height="18" fill="${floor}"/>
<rect x="30" y="8" width="60" height="30" fill="${sky}"/><path d="M30 30 Q50 22 62 28 T90 27 V38 H30Z" fill="${hill}"/>
<rect x="30" y="8" width="60" height="30" fill="none" stroke="${hex(wood)}" stroke-width="3"/><line x1="60" y1="8" x2="60" y2="38" stroke="${hex(wood)}" stroke-width="2"/>
<rect x="26" y="38" width="68" height="3" fill="${hex(wood)}"/>
<rect x="0" y="52" width="120" height="2" fill="${hex(wood)}"/>
${plant}${clockG}
<rect x="34" y="46" width="52" height="4" rx="1" fill="${desk}"/><rect x="37" y="50" width="2.5" height="14" fill="${leg}"/><rect x="80.5" y="50" width="2.5" height="14" fill="${leg}"/>
${d.lamp === "none" ? "" : `<circle cx="42" cy="40" r="7" fill="${light}" opacity=".45"/><ellipse cx="42" cy="${d.lamp === "paper" ? 40 : 42}" rx="${d.lamp === "mushroom" ? 5 : 3.4}" ry="${d.lamp === "paper" ? 4.2 : 2.6}" fill="#f6efe2"/><line x1="42" y1="44" x2="42" y2="46" stroke="#2a2a2c" stroke-width="1"/>`}
${d.floorlamp === "none" ? "" : `<circle cx="27" cy="27" r="8" fill="${light}" opacity=".4"/><line x1="27" y1="30" x2="27" y2="60" stroke="#2a2a2c" stroke-width="1"/><ellipse cx="27" cy="27" rx="4.2" ry="${d.floorlamp === "rattan" || d.floorlamp === "paper" ? 5.5 : 4}" fill="${d.floorlamp === "rattan" ? "#d9b26c" : "#f6efe2"}"/><rect x="23.5" y="59.5" width="7" height="1.6" rx=".8" fill="#2a2a2c"/>`}
</svg>`;
}
