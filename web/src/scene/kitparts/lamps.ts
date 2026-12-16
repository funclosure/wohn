// Lamps the way Wayside's kit makes them (app/src/scene/kit/lamps.js): ribbed cream paper lit from inside, black
// rings and a slim black stand. The desk lamp is Wayside's paper floor lantern (the one inside its doorway) made small
// for a desk, an Akari on three wire feet, as the lamp on the owner's table once was (Wayside refs 48-2); the living
// room's is the floor lantern at its own size. The light itself (the point light, the halo, the pool) is the room's.
import * as THREE from "three";
import { Mt, put, rod, turned, drawTex, lerp } from "../make.ts";

const BLACK = 0x2a2a2c;
let ribs: THREE.Texture | null = null;
/** the paper: cream, with the fine ribs of its bamboo frame across it */
function ribsTex() {
  if (ribs) return ribs;
  ribs = drawTex(256, 256, (c, w, h) => {
    c.fillStyle = "#f7f0e2"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(160,132,92,.45)"; c.lineWidth = 1.4;
    for (let i = 1; i < 22; i++) { c.beginPath(); c.moveTo(0, (i * h) / 22); c.lineTo(w, (i * h) / 22); c.stroke(); }
  });
  return ribs;
}

export interface Lantern {
  g: THREE.Group; paper: THREE.MeshStandardMaterial; center: THREE.Vector3; set(n: number): void;
  /** the shade's glow colour (design.ts GLOWS[x].shade) */
  setGlow?(shade: number): void;
  /** its geometries and materials let go (the shared textures stay) */
  dispose?(): void;
}

/** a paper lantern standing on three black feet; s scales Wayside's floor lantern (s 1: a shade .62 tall on a
 *  stem .72 high). Its foot is at 0, 0, 0; center is the middle of its shade, where its light goes */
export function paperLantern(s: number, glow = 0xffc985, opts: { stem?: number; dayGlow?: number; nightGlow?: number } = {}): Lantern {
  const g = new THREE.Group(), t = ribsTex();
  const stem = (opts.stem ?? 0.72) * s, H = 0.62 * s;
  const paper = Mt(0xf3ebdc, { map: t, emissive: glow, emissiveMap: t, emissiveIntensity: 0.06, roughness: 0.95, side: THREE.DoubleSide });
  // the shade's outline: narrow at its ends, full in the middle
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) { const f = i / 16; pts.push(new THREE.Vector2((0.07 + Math.sin(f * Math.PI) * 0.13) * s, f * H)); }
  const shade = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), paper);
  shade.position.y = stem; shade.castShadow = false; shade.receiveShadow = true; g.add(shade);
  const black = Mt(BLACK, { roughness: 0.6 });
  for (const y of [stem, stem + H]) put(g, new THREE.CylinderGeometry(0.075 * s, 0.075 * s, 0.015 * s, 24), black, 0, y, 0).castShadow = false;
  put(g, new THREE.CylinderGeometry(0.008 * Math.max(s, 0.6), 0.008 * Math.max(s, 0.6), stem, 8), black, 0, stem / 2, 0);
  // three feet, splayed, with a little rise where they meet the stem
  for (let f = 0; f < 3; f++) {
    const a = (f * Math.PI * 2) / 3 + 0.3, L = 0.2 * s;
    const foot = put(g, new THREE.BoxGeometry(L, 0.012 * Math.max(s, 0.5), 0.014 * Math.max(s, 0.5)), black, Math.cos(a) * L * 0.45, 0.006 * Math.max(s, 0.5), Math.sin(a) * L * 0.45);
    foot.rotation.y = -a;
  }
  const day = opts.dayGlow ?? 0.06, night = opts.nightGlow ?? 0.7;
  return {
    g, paper, center: new THREE.Vector3(0, stem + H * 0.5, 0),
    // by day cream paper in the room's shade, a touch lit; by evening it glows warm, short of going flat white
    set(n) { paper.emissiveIntensity = lerp(day, night, n); },
    setGlow(c) { paper.emissive.setHex(c); },
    dispose() { disposeOf(g); },
  };
}

// ---------- the other kinds (FUN-176): Wayside's standing lamps, the one each kind has by its doorway ----------
// Ported from Wayside's kit (app/src/scene/kit/lamps.js opal, cone, rattan, bulb: the `at.floor` lamp of each). Each is
// built at Wayside's own size, its shade's foot `stem` up, then scaled by s, as paperLantern is: s 1 by the sofa,
// about .36 on the desk. Their glows are Wayside's floor lamps', by the evening only (Wohn has no owner's light).

export type LampKind = "paper" | "opal" | "cone" | "rattan" | "bulb";
const BRASS = 0xb3915a, WHITE = new THREE.Color(0xffffff);

/** geometries and materials under g let go; textures are shared (made once, below), so they stay */
function disposeOf(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
  });
}
/** a round foot for a standing lamp, its edge eased, r wide, on the floor */
const footGeo = (r: number) => turned([[0, 0], [r - 0.006, 0], [r, 0.006], [r, 0.012], [r - 0.008, 0.02], [0.03, 0.026], [0, 0.026]], 24);
/** brass, matte; by lamplight it keeps a little of its own colour, or it goes black */
const brassOf = () => Mt(BRASS, { roughness: 0.5, emissive: BRASS, emissiveIntensity: 0.03 });
/** a stem's radius in the lamp's own units, so it's never thinner than 4 mm once scaled down to a desk's */
const thick = (r: number, s: number) => Math.max(r, 0.004 / s);

// opal: milk glass, a whiter light than paper, a touch dimmer up by its collar
let opalLit: THREE.Texture | null = null;
function opalLitTex() {
  return (opalLit ??= drawTex(4, 64, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#bcbcbc"); gr.addColorStop(0.22, "#ececec"); gr.addColorStop(0.6, "#ffffff"); gr.addColorStop(1, "#eeeeee");
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  }));
}
// rattan: the weave, one tile of two spokes by two rows, as it looks (honey strands, dark gaps) and as it is lit
const weaves: Record<string, THREE.Texture> = {};
function weaveTex(lit: boolean) {
  const k = lit ? "lit" : "looks";
  if (weaves[k]) return weaves[k];
  const t = drawTex(64, 64, (c, w, h) => {
    const cw = w / 2, ch = h / 2, band = 22, sp = 9;
    c.fillStyle = lit ? "#ffffff" : "#553616"; c.fillRect(0, 0, w, h);
    const spoke = (x: number, y: number, hh: number) => {
      if (lit) { c.fillStyle = "#3c3c3c"; c.fillRect(x, y, sp, hh); return; }
      const gr = c.createLinearGradient(x, 0, x + sp, 0); gr.addColorStop(0, "#9c7038"); gr.addColorStop(0.45, "#c89a56"); gr.addColorStop(1, "#93682f");
      c.fillStyle = gr; c.fillRect(x, y, sp, hh);
    };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const x = i * cw, y = j * ch + (ch - band) / 2, sx = x + (cw - sp) / 2, over = (i + j) % 2 === 0;
      spoke(sx, j * ch, ch);
      if (lit) c.fillStyle = "#686868";
      else { const gr = c.createLinearGradient(0, y, 0, y + band); gr.addColorStop(0, "#b98a48"); gr.addColorStop(0.3, "#dcb26c"); gr.addColorStop(0.75, "#cfa25c"); gr.addColorStop(1, "#a87a3c"); c.fillStyle = gr; }
      c.fillRect(x, y, cw, band);
      if (!over) spoke(sx, y - 1, band + 2);
      else if (!lit) { c.fillStyle = "rgba(255,236,190,.28)"; c.fillRect(sx - 1, y + 3, sp + 2, band - 8); }
    }
  }, true);
  if (lit) t.colorSpace = THREE.NoColorSpace;
  return (weaves[k] = t);
}
/** a woven skin spun from an outline, the weave laid on it nu times round and nv times up */
function woven(pts: number[][], seg: number, nu: number, nv: number) {
  const geo = turned(pts, seg), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nu, uv.getY(i) * nv);
  return geo;
}
/** a bulb's glass: its round belly's middle at height 0, r round, narrowing up to its socket at 1.8 r */
function bulbGeo(r: number, seg: number) {
  const pts: number[][] = [[0, -r]];
  for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2 + 0.45); pts.push([r * Math.cos(a), r * Math.sin(a)]); }
  pts.push([r * 0.76, r * 0.8], [r * 0.6, r * 1.1], [r * 0.49, r * 1.4], [r * 0.44, r * 1.65], [r * 0.43, r * 1.85]);
  return turned(pts, seg);
}
/** an enamel shade's two skins, its rim at height 0 (Wayside's bellGeos) */
function bellGeos(R: number, h: number, r0: number, nk: number, seg: number) {
  const out: number[][] = [[R - 0.01, -0.002], [R - 0.004, -0.008], [R + 0.003, -0.005], [R + 0.003, 0.003]], inn: number[][] = [[0, h - 0.006]], N = 9, NI = 5;
  const y = (s: number) => h * Math.pow(s, 1.4);
  for (let i = 1; i <= N; i++) { const s = i / N; out.push([lerp(R, r0, s), y(s)]); }
  out.push([r0, h + nk - 0.008], [r0 - 0.008, h + nk], [0, h + nk]);
  for (let i = NI; i >= 0; i--) { const s = i / NI; inn.push([Math.max(lerp(R, r0, s) - 0.007, 0.002), y(s) - 0.004]); }
  return { out: turned(out, seg), inn: turned(inn, seg) };
}

/** a standing lamp of the kit's kind, its foot at 0, 0, 0. s scales Wayside's standing lamp (s 1: its own size, by
 *  the sofa; the desk's is about .36 with a shorter stem, as paperLantern(.36, glow, { stem: .27 })). center: where its
 *  light sits. set(n): 0 by day, 1 in the evening; setGlow: the shade's colour (GLOWS[x].shade) */
export function standingLamp(kind: LampKind, s: number, glow: number, opts: { stem?: number; dayGlow?: number; nightGlow?: number } = {}): Lantern {
  if (kind === "paper") return paperLantern(s, glow, opts);
  const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(s); g.add(inner);
  const F1 = opts.stem ?? 0.72;                                  // the foot of where the paper shade would be, unscaled
  const black = Mt(BLACK, { roughness: 0.7 });
  let main: THREE.MeshStandardMaterial, centerY: number;
  let set: (n: number) => void, setGlow: (c: number) => void;

  if (kind === "opal") {
    // a globe on a slim brass stem with a round foot
    const shadeOf = (c: number) => new THREE.Color(c).lerp(WHITE, 0.45);
    const fr = 0.17, fy = F1 + 0.31, brass = brassOf();
    main = Mt(0x5e5b56, { emissive: shadeOf(glow), emissiveMap: opalLitTex(), emissiveIntensity: 0.62, roughness: 0.6 });
    const fg = new THREE.Mesh(new THREE.SphereGeometry(fr, 26, 16), main); fg.position.set(0, fy, 0); fg.castShadow = false; fg.receiveShadow = true; inner.add(fg);
    put(inner, new THREE.CylinderGeometry(0.05, 0.026, 0.05, 20), brass, 0, fy - fr + 0.005, 0);
    put(inner, new THREE.CylinderGeometry(thick(0.009, s), thick(0.009, s), Math.max(fy - fr - 0.04, 0.001), 10), brass, 0, (fy - fr) / 2, 0);
    put(inner, footGeo(0.13), brass, 0, 0, 0);
    centerY = fy;
    set = (n) => { main.emissiveIntensity = lerp(0.62, 0.95, n); brass.emissiveIntensity = lerp(0.03, 0.25, n); };
    setGlow = (c) => { main.emissive.copy(shadeOf(c)); };
  } else if (kind === "cone") {
    // an enamel shade hung from a stem that bends over it, lighting downward; its foot sits back from the shade
    const brass = brassOf();
    const skin = Mt(0xece4d3, { roughness: 0.78, emissive: glow, emissiveIntensity: 0.04 });
    const inside = Mt(0xfbf8f1, { roughness: 0.7, emissive: glow, emissiveIntensity: 0.3 });
    const lit = Mt(0xfff3dc, { roughness: 0.5, emissive: glow, emissiveIntensity: 0.8 });
    main = inside;
    const R = 0.17, rimY = F1 + 0.27, h = R * 0.56, r0 = Math.max(R * 0.16, 0.022), nk = R * 0.2, gs = bellGeos(R, h, r0, nk, 24);
    put(inner, gs.out, skin, 0, rimY, 0);
    put(inner, gs.inn, inside, 0, rimY, 0).castShadow = false;
    const b = new THREE.Mesh(new THREE.SphereGeometry(R * 0.16, 12, 8), lit); b.position.set(0, rimY - R * 0.01, 0); inner.add(b);
    put(inner, new THREE.CylinderGeometry(R * 0.075, R * 0.075, h - R * 0.14, 10), brass, 0, rimY + (h + R * 0.14) / 2, 0).castShadow = false;
    put(inner, new THREE.CylinderGeometry(r0 * 0.4, r0 * 0.55, nk * 0.6, 12), brass, 0, rimY + h + nk * 1.3, 0);
    // the stem stands clear of the shade's rim (R out, and a little more), and its hook comes down onto the neck's top,
    // so the shade hangs from it (the person, 12-13: the stem had come up through the rim, its hook ending beside the neck)
    const top = rimY + h + nk * 1.6, reach = R + 0.05, sx = -reach, sr = thick(0.008, s);
    put(inner, new THREE.TorusGeometry(reach / 2, sr, 8, 24, Math.PI), brass, -reach / 2, top, 0);
    put(inner, new THREE.CylinderGeometry(sr, sr, Math.max(top - 0.02, 0.001), 10), brass, sx, (top + 0.02) / 2, 0);
    put(inner, footGeo(0.13), brass, sx + 0.03, 0, 0);
    centerY = rimY - 0.03;                                        // (just under the rim, so the shade doesn't shadow its own light)
    set = (n) => {
      skin.emissiveIntensity = 0.03 + lerp(0.1, 0.2, n);
      inside.emissiveIntensity = 0.05 + lerp(0.2, 0.6, n);
      lit.emissiveIntensity = 0.1 + lerp(0.5, 1, n);
      brass.emissiveIntensity = lerp(0.03, 0.25, n);
    };
    setGlow = (c) => { skin.emissive.setHex(c); inside.emissive.setHex(c); lit.emissive.setHex(c); };
  } else if (kind === "rattan") {
    // a woven drum, a little barrelled, on three slim legs; open at the top, a bulb inside
    const skin = Mt(0xffffff, { map: weaveTex(false), emissive: glow, emissiveMap: weaveTex(true), emissiveIntensity: 0.2, roughness: 0.85, side: THREE.DoubleSide });
    const cane = Mt(0xa9793f, { roughness: 0.7, emissive: 0xa9793f, emissiveIntensity: 0.03 });
    const lit = Mt(0xfff3dc, { roughness: 0.5, emissive: glow, emissiveIntensity: 0.8 });
    main = skin;
    const dh = 0.58, dr = 0.17, pts: number[][] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([dr + Math.sin(t * Math.PI) * 0.022, t * dh]); }
    const drum = put(inner, woven(pts, 28, 15, 14), skin, 0, F1, 0); drum.castShadow = false;
    for (const y of [0, dh]) { const hoop = put(inner, new THREE.TorusGeometry(dr, thick(0.012, s), 6, 28), cane, 0, F1 + y, 0); hoop.rotation.x = Math.PI / 2; }
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), lit); fb.position.set(0, F1 + 0.31, 0); inner.add(fb);
    put(inner, new THREE.CylinderGeometry(thick(0.008, s), thick(0.008, s), 0.27, 8), cane, 0, F1 + 0.135, 0).castShadow = false;
    for (let l = 0; l < 3; l++) {
      const la = (l * Math.PI * 2) / 3 + 0.5, cx = Math.cos(la), cz = Math.sin(la);
      rod(inner, new THREE.Vector3(cx * 0.24, 0, cz * 0.24), new THREE.Vector3(cx * dr, F1, cz * dr), thick(0.008, s), thick(0.01, s), cane);
      rod(inner, new THREE.Vector3(cx * dr, F1, cz * dr), new THREE.Vector3(0, F1, 0), thick(0.006, s), thick(0.006, s), cane);
    }
    centerY = F1 + 0.31;
    set = (n) => {
      skin.emissiveIntensity = 0.03 + lerp(0.2, 0.85, n);
      lit.emissiveIntensity = 0.1 + lerp(0.5, 1, n);
      cane.emissiveIntensity = lerp(0.03, 0.22, n);
    };
    setGlow = (c) => { skin.emissive.setHex(c); lit.emissive.setHex(c); };
  } else {
    // a bare bulb standing on a slim stand: amber glass, a warm core
    const glass = Mt(0xf4b060, { roughness: 0.35, emissive: glow, emissiveIntensity: 0.2, transparent: true, opacity: 0.3, depthWrite: false });
    const core = Mt(0xffb870, { roughness: 0.5, emissive: glow, emissiveIntensity: 0.8 });
    const brass = brassOf();
    main = core;
    const r = 0.082, fy = F1 + 0.31;
    // standing on its socket: the core first, then the glass round it, the socket under
    const c = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 8), core); c.scale.set(1, 2, 1); c.position.set(0, fy - r * 0.12, 0); inner.add(c);
    const b = new THREE.Mesh(bulbGeo(r, 20), glass); b.position.set(0, fy, 0); b.rotation.x = Math.PI; inner.add(b);
    put(inner, new THREE.CylinderGeometry(r * 0.47, r * 0.47, r * 0.75, 16), brass, 0, fy - r * 2.1, 0);
    put(inner, new THREE.CylinderGeometry(r * 0.27, r * 0.27, r * 0.25, 12), black, 0, fy - r * 2.6, 0);
    const under = fy - r * 2.7;
    put(inner, new THREE.CylinderGeometry(thick(0.009, s), thick(0.009, s), Math.max(under - 0.02, 0.001), 10), black, 0, (under + 0.02) / 2, 0);
    put(inner, footGeo(0.12), black, 0, 0, 0);
    centerY = fy;
    set = (n) => {
      core.emissiveIntensity = 0.12 + lerp(0.45, 1.2, n);
      glass.emissiveIntensity = 0.06 + lerp(0.14, 0.6, n);
      brass.emissiveIntensity = lerp(0.03, 0.25, n);
    };
    setGlow = (cc) => { glass.emissive.setHex(cc); core.emissive.setHex(cc); };
  }
  return { g, paper: main, center: new THREE.Vector3(0, centerY * s, 0), set, setGlow, dispose: () => disposeOf(g) };
}

// ---------- desk lamps (FUN-185; the person: "should have some options for desk"): a desk lamp's size and base ----------
export type DeskLampKind = "paper" | "task" | "mushroom";
/** a lamp for the desk, its base at 0, 0, 0, reaching toward +x (turn it to face where it lights). paper: the Akari made
 *  small, as it always was; task: a small enamel task lamp, its arm out over the desk, its shade tipped down; mushroom:
 *  an opal glass dome on a slim stem. center: where its light sits */
export function deskLamp(kind: DeskLampKind, glow: number): Lantern {
  if (kind === "paper") return paperLantern(0.36, glow, { stem: 0.27, dayGlow: 0.05, nightGlow: 0.85 });
  const g = new THREE.Group();
  const brass = brassOf();
  if (kind === "task") {
    const enamel = Mt(0x2f4a44, { roughness: 0.55 });                  // a deep green enamel, outside; cream within
    const inside = Mt(0xfbf8f1, { roughness: 0.7, emissive: glow, emissiveIntensity: 0.3 });
    const lit = Mt(0xfff3dc, { roughness: 0.5, emissive: glow, emissiveIntensity: 0.8 });
    put(g, turned([[0, 0], [0.068, 0], [0.072, 0.006], [0.07, 0.016], [0.058, 0.024], [0.014, 0.028], [0, 0.028]], 28), enamel, 0, 0, 0);
    // the stem up, a knuckle, the arm out and a little down, a knuckle, the shade on it tipped toward the desk
    const k1 = new THREE.Vector3(-0.01, 0.3, 0), k2 = new THREE.Vector3(0.2, 0.34, 0);
    rod(g, new THREE.Vector3(0, 0.026, 0), k1, 0.0055, 0.0065, brass);
    rod(g, k1, k2, 0.005, 0.005, brass);
    for (const k of [k1, k2]) { const j = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), brass); j.position.copy(k); g.add(j); }
    const shade = new THREE.Group(); shade.position.copy(k2); shade.rotation.z = -0.55; g.add(shade);
    const gs = bellGeos(0.075, 0.07, 0.02, 0.016, 24);
    const out = put(shade, gs.out, enamel, 0.03, -0.085, 0); out.castShadow = true;
    put(shade, gs.inn, inside, 0.03, -0.085, 0).castShadow = false;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), lit); b.position.set(0.03, -0.075, 0); shade.add(b);
    g.updateMatrixWorld(true);
    const center = b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.01, -0.03, 0));
    return {
      g, paper: inside, center,
      set(n) { inside.emissiveIntensity = 0.05 + lerp(0.2, 0.7, n); lit.emissiveIntensity = 0.1 + lerp(0.5, 1.1, n); brass.emissiveIntensity = lerp(0.03, 0.25, n); },
      setGlow(c) { inside.emissive.setHex(c); lit.emissive.setHex(c); },
      dispose() { disposeOf(g); },
    };
  }
  // mushroom: a dome of opal glass, wide and low, on a slim stem out of a round foot
  const shadeOf = (c: number) => new THREE.Color(c).lerp(WHITE, 0.4);
  const dome = Mt(0x5e5b56, { emissive: shadeOf(glow), emissiveMap: opalLitTex(), emissiveIntensity: 0.55, roughness: 0.55, side: THREE.DoubleSide });
  const R = 0.13, top = 0.33, pts: number[][] = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); pts.push([R * Math.cos(a), top - 0.07 + Math.sin(a) * 0.085]); }
  pts.reverse(); pts.push([R * 1.0, top - 0.072], [R * 0.96, top - 0.076]);
  const d = put(g, turned(pts.map(([x, y]) => [x, y]).reverse(), 36), dome, 0, 0, 0); d.castShadow = false; d.receiveShadow = true;
  put(g, turned([[0, 0], [0.075, 0], [0.078, 0.006], [0.07, 0.014], [0.02, 0.02], [0, 0.02]], 28), brass, 0, 0, 0);
  put(g, turned([[0.012, 0.018], [0.009, 0.12], [0.007, top - 0.08], [0, top - 0.08]], 14), brass, 0, 0, 0);
  return {
    g, paper: dome, center: new THREE.Vector3(0, top - 0.11, 0),
    set(n) { dome.emissiveIntensity = lerp(0.55, 0.95, n); brass.emissiveIntensity = lerp(0.03, 0.25, n); },
    setGlow(c) { dome.emissive.copy(shadeOf(c)); },
    dispose() { disposeOf(g); },
  };
}
