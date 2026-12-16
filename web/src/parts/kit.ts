// The kit a part is built from (FUN-209, stage 2 of FUN-179). A part is a small file in the room's folder,
// ~/.wohn/parts/<name>.ts, that builds one thing for the room out of these and says where it stands. The kit is versioned
// (KIT_VERSION): what's here keeps working as Wohn changes; new things are added, nothing is taken away or changed
// within a version. docs/29-writing-a-part.md says how to write one.
//
// Everything a helper makes goes into the part's own group (or into `{ in: another }`), casts and takes shadows, and is
// measured in metres: x across the room, y up, z toward its back wall. A part's (0, 0, 0) is where it stands.
import * as THREE from "three";
import { Mt, rb } from "../scene/make.ts";
import { timber, timberDark } from "../scene/room.ts";
import { artTex, type ArtKind } from "../scene/kitparts/art.ts";
// (no values at this file's top: the room builds its built-ins from the kit while this file may still be loading)

export const KIT_VERSION = 1;
type V3 = [number, number, number];
type Opt = { in?: THREE.Object3D };

export function makeKit(root: THREE.Group, o: { builtin?: (name: string) => THREE.Object3D } = {}) {
  const put = <T extends THREE.Object3D>(o: T, at: V3 = [0, 0, 0], opt: Opt = {}): T => {
    o.position.set(at[0], at[1], at[2]);
    o.traverse((x) => { if ((x as THREE.Mesh).isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    (opt.in ?? root).add(o);
    return o;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
  const mat = (c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => Mt(c, o);
  const kit = {
    version: KIT_VERSION,
    // ---------- materials: the room's own ----------
    /** soft, matte, like the figures and the blocks */
    felt: (c: THREE.ColorRepresentation = 0xb9b3a8) => mat(c, { roughness: 1 }),
    /** the room's wood (as it's dressed), or a wood of your own colour */
    wood: (c?: THREE.ColorRepresentation) => (c === undefined ? timber : mat(c, { roughness: 0.72 })),
    woodDark: (c?: THREE.ColorRepresentation) => (c === undefined ? timberDark : mat(c, { roughness: 0.75 })),
    /** upholstery: a soft weave with a sheen */
    fabric: (c: THREE.ColorRepresentation = 0x7d8f86, sheen: THREE.ColorRepresentation = 0xffffff) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.55 }),
    plaster: (c: THREE.ColorRepresentation = 0xf3ede4) => mat(c, { roughness: 0.95 }),
    brass: () => mat(0xc9a466, { roughness: 0.38, metalness: 0.6 }),
    metal: (c: THREE.ColorRepresentation = 0x8a8d90) => mat(c, { roughness: 0.4, metalness: 0.7 }),
    paper: (c: THREE.ColorRepresentation = 0xf6efe0) => mat(c, { roughness: 0.9 }),
    glass: () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.9, transparent: true, opacity: 0.35 }),
    /** something that glows on its own (a lampshade lit from inside) */
    glow: (c: THREE.ColorRepresentation = 0xffc985) => mat(c, { emissive: new THREE.Color(c), emissiveIntensity: 0.8, roughness: 0.8 }),
    /** one of the room's prints, on paper: hills, shapes, sun, lines, cups, leaf */
    art: (name: string = "hills") => mat(0xffffff, { map: artTex(["hills", "shapes", "sun", "lines", "cups", "leaf"].includes(name) ? (name as ArtKind) : "hills"), roughness: 0.9 }),
    // ---------- shapes ----------
    group: (at?: V3, opt?: Opt) => put(new THREE.Group(), at, opt),
    /** a box w × h × d, its middle at `at`; `round` its corners (metres) */
    box: (w: number, h: number, d: number, m: THREE.Material, at?: V3, o: Opt & { round?: number } = {}) => put(mesh(o.round ? rb(w, h, d, o.round, 3) : new THREE.BoxGeometry(w, h, d), m), at, o),
    /** a cylinder standing up, radius r (or r at its foot and `top` at its top), height h, its middle at `at` */
    cylinder: (r: number, h: number, m: THREE.Material, at?: V3, o: Opt & { top?: number; sides?: number } = {}) => put(mesh(new THREE.CylinderGeometry(o.top ?? r, r, h, o.sides ?? 24), m), at, o),
    sphere: (r: number, m: THREE.Material, at?: V3, o: Opt = {}) => put(mesh(new THREE.SphereGeometry(r, 24, 16), m), at, o),
    /** a flat w × h, facing +z (a print, a sign) */
    plane: (w: number, h: number, m: THREE.Material, at?: V3, o: Opt = {}) => put(mesh(new THREE.PlaneGeometry(w, h), m), at, o),
    /** a shape of your own, made with k.THREE (a lathe, a tube, a geometry built by hand) */
    mesh: (g: THREE.BufferGeometry, m: THREE.Material, at?: V3, o: Opt = {}) => put(mesh(g, m), at, o),
    /** a rod from one point to another, radius r (tapering to r1) */
    rod: (from: V3, to: V3, r: number, m: THREE.Material, o: Opt & { r1?: number } = {}) => {
      const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
      const c = mesh(new THREE.CylinderGeometry(o.r1 ?? r, r, len, 12), m);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      return put(c, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], o);
    },
    // ---------- helpers ----------
    /** four legs under a w × d top, the top at height h; r their thickness, `inset` from the edges */
    legs: (w: number, d: number, h: number, m: THREE.Material, o: Opt & { r?: number; inset?: number } = {}) => {
      const r = o.r ?? 0.018, i = o.inset ?? 0.04, g = put(new THREE.Group(), [0, 0, 0], o);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 12), m), [x * (w / 2 - i), h / 2, z * (d / 2 - i)], { in: g });
      return g;
    },
    /** a plump cushion, w × h × d, its middle at `at` */
    cushion: (w: number, h: number, d: number, m: THREE.Material, at?: V3, o: Opt = {}) => put(mesh(rb(w, h, d, Math.min(w, h, d) * 0.45, 4), m), at, o),
    /** a frame for the wall: w × h outside, a border of `border`, and in it a colour (or a material) */
    frame: (w: number, h: number, m: THREE.Material, at?: V3, o: Opt & { border?: number; depth?: number; inside?: THREE.ColorRepresentation | THREE.Material } = {}) => {
      const b = o.border ?? 0.03, dp = o.depth ?? 0.025, g = put(new THREE.Group(), at, o);
      for (const [x, y, fw, fh] of [[0, h / 2 - b / 2, w, b], [0, -h / 2 + b / 2, w, b], [-w / 2 + b / 2, 0, b, h], [w / 2 - b / 2, 0, b, h]]) put(mesh(new THREE.BoxGeometry(fw, fh, dp), m), [x, y, 0], { in: g });
      const ins = o.inside instanceof THREE.Material ? o.inside : mat(o.inside ?? 0xe9e3d6, { roughness: 0.9 });
      put(mesh(new THREE.BoxGeometry(w - 2 * b, h - 2 * b, dp * 0.4), ins), [0, 0, -dp * 0.2], { in: g });
      return g;
    },
    /** a light, a warm point of it at `at` (its strength kept to what a lamp gives) */
    light: (c: THREE.ColorRepresentation, strength: number, at?: V3, o: Opt & { reach?: number } = {}) => {
      const l = new THREE.PointLight(c, Math.max(0, Math.min(3, strength)), o.reach ?? 4, 1.4);
      l.position.set(...(at ?? [0, 0, 0])); (o.in ?? root).add(l);
      return l;
    },
    /** a copy of a built-in thing as the room is dressed now (sofa, desk-lamp, plant, clock…), put in the part, to start
     *  from: recolour it (k.paint), resize it, take pieces from it, or keep it as it is */
    builtin: (name: string, at?: V3, opt: Opt = {}) => {
      if (!o.builtin) throw new Error("k.builtin works in a part of your own");
      return put(o.builtin(name), at, opt);
    },
    /** recolour something: every part of it, or the pieces whose name (or material's name) has `which` in it */
    paint: (obj: THREE.Object3D, c: THREE.ColorRepresentation, which?: string) => {
      obj.traverse((x) => {
        const m = x as THREE.Mesh;
        if (!m.isMesh) return;
        for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
          if (which && !(x.name.includes(which) || mm.name.includes(which))) continue;
          const sm = mm as THREE.MeshStandardMaterial;
          if (sm.color) { sm.color.set(c); if (sm.map) { sm.map = null; sm.needsUpdate = true; } }
          if (sm.emissive && sm.emissiveIntensity > 0) sm.emissive.set(c);   // (a shade lit from inside glows in its new colour)
        }
      });
      return obj;
    },
    /** make something bigger or smaller: one number for all ways, or [x, y, z] */
    size: (obj: THREE.Object3D, s: number | V3) => { if (typeof s === "number") obj.scale.multiplyScalar(s); else obj.scale.multiply(new THREE.Vector3(...s)); return obj; },
    /** turn something about the upright axis (radians), or set it anew */
    turn: (o: THREE.Object3D, a: number) => { o.rotation.y = a; return o; },
    /** three.js itself, for what the kit doesn't have yet (not covered by the kit's promise to stay the same) */
    THREE,
  };
  return kit;
}
export type Kit = ReturnType<typeof makeKit>;
