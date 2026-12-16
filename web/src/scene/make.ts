// The small helpers every part of the room is made with, ported from Wayside (app/src/scene/make.js and util.js) to
// three r187: materials, timber with eased edges, rods, turned shapes, drawn textures, glows, and merging many small
// things into one mesh (BufferGeometryUtils.mergeGeometries, which was mergeBufferGeometries in r128).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

/** a generator of numbers 0..1, the same each time from the same seed (Wayside util.js seeded) */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
export type Rng = () => number;

/** Wayside's material: standard, rough, no metal */
export function Mt(c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0, ...o });
}
/** timber with its edges eased: a box with rounded corners, a centimetre or so (sharp boxes look cheap) */
export function rb(w: number, h: number, d: number, r = 0.012, seg = 2) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(r, 0.001));
}
/** a mesh of geo in m at x, y, z, added to parent; it casts and takes shadows */
export function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
const UP = new THREE.Vector3(0, 1, 0);
/** a round rod from a to b, r0 thick at a and r1 at b */
export function rod(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, m: THREE.Material, seg = 12) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const o = put(parent, new THREE.CylinderGeometry(r1, r0, len, seg), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  return o;
}
/** a turned shape: an outline of [how far out, how high] spun round. Drawn going up it faces outward */
export function turned(pts: number[][], seg = 32) {
  return new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), seg);
}

/** a texture drawn on a canvas, in sRGB (r187 needs colorSpace said, where r128 took it as it came) */
export function drawTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** a soft round glow, rgb as "r,g,b" (Wayside util.js glowTex) */
export function glowTex(rgb: string) {
  return drawTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.3, `rgba(${rgb},.42)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
}
/** a halo round a lamp: a sprite, added on, never in the way of depth */
export function halo(tex: THREE.Texture, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}
/** a pool of light lying on a surface (Wayside util.js flatGlow) */
export function flatGlow(tex: THREE.Texture, r: number, opacity: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** a box whose UVs run in metres over `per` (u along x or z, v along y or z), so a tiled drawing keeps its size on any box */
export function metreBox(w: number, h: number, d: number, per = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i));
    const su = ax > 0.5 ? d : w, sv = ay > 0.5 ? d : h;
    uv.setXY(i, (uv.getX(i) * su) / per, (uv.getY(i) * sv) / per);
  }
  return g;
}

/** Many small static things drawn as one: placed, tinted with vertex colours (their materials take vertexColors) and
 *  merged per material (Wayside util.js Batch). */
export function Batch() {
  const lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  function putIn(geo: THREE.BufferGeometry, mat: THREE.Material, matrix: THREE.Matrix4, colour?: THREE.ColorRepresentation) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const own = colour == null && !!g.attributes.color;
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv" && !(own && k === "color")) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(matrix);
    if (!own) {
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      col.set(colour ?? 0xffffff);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }
    let l = lists.get(mat); if (!l) lists.set(mat, (l = []));
    l.push(g);
  }
  return {
    add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, r?: number[] | null, sc?: number[] | null, colour?: THREE.ColorRepresentation) {
      e.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0); q.setFromEuler(e); s.set(sc?.[0] ?? 1, sc?.[1] ?? 1, sc?.[2] ?? 1); p.set(x, y, z);
      putIn(geo, mat, m.compose(p, q, s), colour);
    },
    matrix(geo: THREE.BufferGeometry, mat: THREE.Material, matrix: THREE.Matrix4, colour?: THREE.ColorRepresentation) { putIn(geo, mat, matrix, colour); },
    flush(parent: THREE.Object3D, opts: { cast?: boolean; receive?: boolean } = {}) {
      const out: THREE.Mesh[] = [];
      lists.forEach((l, mat) => {
        const g = mergeGeometries(l, false);
        l.forEach((x) => x.dispose());
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = !!opts.cast; mesh.receiveShadow = opts.receive !== false;
        parent.add(mesh); out.push(mesh);
      });
      lists.clear();
      return out;
    },
  };
}

/** a colour between two */
export const mixHex = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
