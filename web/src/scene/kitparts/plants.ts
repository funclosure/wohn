// A rubber plant in a pale pot, ported from Wayside's kit (app/src/scene/kit/plants.js rubber): three stems, bare at
// the foot, thick oval leaves set one after another round each stem, the low ones held out and drooping, the top ones
// nearly upright; dark green above with a pale rib, a little burgundy beneath, and the red sheath of the next leaf at
// each tip. Every leaf is one shape, its colours painted on its points (vertex colours, linear in r187).
import * as THREE from "three";
import { Mt, put, TAU, lerp, clamp, ease, type Rng } from "../make.ts";

function leafShape() {
  const P: number[] = [], C: number[] = [], I: number[] = [], twins: number[] = [];
  return {
    sheet(rows: number, cols: number, at: (r: number, k: number) => [number, number, number, THREE.Color], gaps: number[], over: boolean) {
      const base = P.length / 3;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const q = at(r, k); P.push(q[0], q[1], q[2]); C.push(q[3].r, q[3].g, q[3].b); }
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols - 1; k++) {
        const a = base + r * cols + k, b = a + 1, c = a + cols, d = c + 1;
        if (gaps.includes(k)) { twins.push(a, b); continue; }
        if (r === rows - 1) continue;
        if (over) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
      }
    },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(I); g.computeVertexNormals();
      // two points in one place take one light between them, or the line between two colours shows as a crease
      const N = g.attributes.normal, v = new THREE.Vector3();
      for (let i = 0; i < twins.length; i += 2) {
        v.set(N.getX(twins[i]) + N.getX(twins[i + 1]), N.getY(twins[i]) + N.getY(twins[i + 1]), N.getZ(twins[i]) + N.getZ(twins[i + 1])).normalize();
        N.setXYZ(twins[i], v.x, v.y, v.z); N.setXYZ(twins[i + 1], v.x, v.y, v.z);
      }
      return g;
    },
  };
}
const pts = (a: number[][]) => a.map((q) => new THREE.Vector2(q[0], q[1]));
const mix = (a: THREE.Color, b: THREE.Color, k: number) => a.clone().lerp(b, k);
const urnPts = pts([[0, 0], [0.155, 0], [0.174, 0.012], [0.212, 0.11], [0.233, 0.245], [0.235, 0.34], [0.229, 0.376], [0.233, 0.393], [0.226, 0.404], [0.212, 0.4], [0.205, 0.38]]);

/** the plant with its pot at X, Z; its two walls are .55 to its -x side and .5 to its `back` side (-1: -z, as
 *  Wayside's back corner; 1: +z) */
export function rubberPlant(X: number, Z: number, sr: Rng, back = -1) {
  const g = new THREE.Group(), SOIL = 0.38;
  put(g, new THREE.LatheGeometry(urnPts, 32), Mt(0xe4ded2, { roughness: 0.82 }), X, 0, Z);
  put(g, new THREE.CylinderGeometry(0.209, 0.209, 0.02, 28), Mt(0x4a3626, { roughness: 1 }), X, SOIL - 0.008, Z);
  const L = leafShape(), stemM = Mt(0x6a6248, { roughness: 0.85 }), budM = Mt(0x9a4a3c, { roughness: 0.7 }), up = new THREE.Vector3(0, 1, 0);
  const TOP = new THREE.Color(0x33603f), TOP2 = new THREE.Color(0x487446), YOUNG = new THREE.Color(0x6a9450), RIB = new THREE.Color(0x86a068), UNDER = new THREE.Color(0x9dbb7a), WINE = new THREE.Color(0xa5584f);
  const S = [0, 0, 0.035, 0.085, 0.15, 0.24, 0.35, 0.47, 0.59, 0.7, 0.8, 0.88, 0.95, 1], U = [-1, -1, -1, 1, 1, 1], TOPS = [1.24, 1.04, 0.82];
  const a0 = sr() * TAU, stems: { curve: THREE.CatmullRomCurve3; h: number }[] = [];
  for (let si = 0; si < 3; si++) {
    const a = a0 + (si * TAU) / 3 + (sr() - 0.5) * 0.5, top = TOPS[si] + (sr() - 0.5) * 0.04, r0 = si === 0 ? 0.03 : 0.075, out = si === 0 ? 0.03 : 0.05 + sr() * 0.04;
    const ca = Math.cos(a), sa = Math.sin(a), sway = (sr() - 0.5) * 0.08, h = top - SOIL;
    const curve = new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map((t) => {
      const o = r0 + out * t * t, s = sway * Math.sin(t * Math.PI);
      return new THREE.Vector3(X + ca * o - sa * s, SOIL - 0.02 + (h + 0.02) * t, Z + sa * o + ca * s);
    }));
    const stem = put(g, new THREE.TubeGeometry(curve, 12, 0.018, 7), stemM, 0, 0, 0);
    const SP = stem.geometry.attributes.position, sc = new THREE.Vector3();
    for (let vi = 0; vi < SP.count; vi++) {
      const st = Math.floor(vi / 8) / 12, sk = lerp(1.15, 0.55, st);
      curve.getPointAt(st, sc);
      SP.setXYZ(vi, sc.x + (SP.getX(vi) - sc.x) * sk, sc.y + (SP.getY(vi) - sc.y) * sk, sc.z + (SP.getZ(vi) - sc.z) * sk);
    }
    const tipT = curve.getTangentAt(1), tip = curve.getPointAt(1);
    const bud = put(g, new THREE.ConeGeometry(0.011, 0.1, 7), budM, tip.x + tipT.x * 0.045, tip.y + tipT.y * 0.045, tip.z + tipT.z * 0.045);
    bud.quaternion.setFromUnitVectors(up, tipT);
    stems.push({ curve, h });
  }
  function crosses(me: number, p0: THREE.Vector3, phi: number, el: number, len: number, hw: number) {
    for (let j = 0; j < stems.length; j++) {
      if (j === me) continue;
      for (let d = 0.03; d < len * Math.cos(el); d += 0.03) {
        const t = (p0.y + d * Math.tan(el) - SOIL) / stems[j].h; if (t > 1.08) break;
        const q = stems[j].curve.getPointAt(clamp(t, 0, 1));
        if (Math.hypot(p0.x + Math.cos(phi) * d - q.x, p0.z + Math.sin(phi) * d - q.z) < hw * 0.9 + 0.02) return true;
      }
    }
    return false;
  }
  function fits(p0: THREE.Vector3, D: THREE.Vector3, Xd: THREE.Vector3, Yd: THREE.Vector3, len: number, hw: number, droop: number) {
    const tip = p0.clone().addScaledVector(D, len).addScaledVector(Yd, -droop * len), mid = p0.clone().addScaledVector(D, len * 0.56).addScaledVector(Yd, -droop * len * 0.25);
    return [tip, mid.clone().addScaledVector(Xd, hw), mid.clone().addScaledVector(Xd, -hw)].every((q) => q.x - X > -0.47 && -back * (q.z - Z) > -0.42 && Math.hypot(q.x - X, q.z - Z) < 0.64);
  }
  stems.forEach((stemI, si) => {
    const curve = stemI.curve, h = stemI.h;
    const first = 0.14 + sr() * 0.04, gap = 0.088, n = Math.floor((h - first) / gap) + 1;
    let phi = sr() * TAU;
    for (let li = 0; li < n; li++) {
      const y = Math.min(first + li * gap, h - 0.012), age = 1 - li / Math.max(n - 1, 1);
      phi += 2.4 + (sr() - 0.5) * 0.5;
      const newest = li === n - 1, el = newest ? 1.2 : lerp(1.0, 0.2, Math.pow(age, 0.9)) + (sr() - 0.5) * 0.16, at0 = curve.getPointAt(y / h);
      let len = (newest ? 0.17 : lerp(0.32, 0.44, Math.pow(age, 0.6))) + sr() * 0.02;
      const wide = newest ? 0.22 : 0.3 + sr() * 0.03;
      let hw = len * wide;
      const droop = newest ? 0.1 : lerp(0.25, 0.58, age) + sr() * 0.08, roll = (sr() - 0.5) * 0.7;
      for (let tries = 0; tries < 8 && crosses(si, at0, phi, el, len, hw); tries++) phi += 0.4;
      const rad = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const D = rad.clone().multiplyScalar(Math.cos(el)).addScaledVector(up, Math.sin(el)), Xd = new THREE.Vector3(Math.sin(phi), 0, -Math.cos(phi)).applyAxisAngle(D, roll), Yd = new THREE.Vector3().crossVectors(D, Xd);
      while (len > 0.18 && !fits(at0, D, Xd, Yd, len, hw, droop)) { len *= 0.93; hw = len * wide; }
      const green = newest ? mix(TOP2, YOUNG, 0.7) : mix(TOP, TOP2, sr() * 0.8), under = newest ? mix(YOUNG, UNDER, 0.5) : mix(UNDER, WINE, 0.08), vein = mix(under, WINE, newest ? 0.3 : 0.8);
      const rows = S.length, ring: { c: THREE.Vector3; w: number; th: number; rib: number; ribC: THREE.Color; stalk: boolean }[] = [];
      for (let r = 0; r < rows; r++) {
        const s = S[r], stalk = r < 2;
        const z = r === 0 ? 0 : len * (0.12 + 0.88 * s), w = stalk ? 0.0055 : Math.max(hw * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.88)), 0.72), 0.003);
        const dy = -droop * len * s * s + (stalk ? 0 : 0.012 * Math.sin(s * Math.PI));
        ring.push({ c: at0.clone().addScaledVector(D, z).addScaledVector(Yd, dy), w, th: stalk ? 0.005 : lerp(0.006, 0.003, s), rib: Math.min(0.5, 0.004 / w), ribC: mix(RIB, green, stalk ? 0 : s * s * 0.8), stalk });
      }
      for (const side of [1, -1]) {
        L.sheet(rows, 6, (r, kk) => {
          const q = ring[r], u = U[kk] * (kk === 0 || kk === 5 ? 1 : side > 0 ? q.rib : Math.min(0.5, q.rib * 1.4));
          const p = q.c.clone().addScaledVector(Xd, u * q.w).addScaledVector(Yd, (q.stalk ? 0 : q.w * 0.18 * u * u) + side * q.th * (1 - u * u));
          return [p.x, p.y, p.z, q.stalk ? q.ribC : kk === 2 || kk === 3 ? (side > 0 ? q.ribC : vein) : side > 0 ? green : under];
        }, [1, 3], side < 0);
      }
    }
  });
  put(g, L.geo(), Mt(0xffffff, { roughness: 0.62, vertexColors: true }), 0, 0, 0);
  return g;
}

/** a big leafy plant in a pale pot (Wayside's timber hall): eighteen long leaves on thin stalks, fanned out round it.
 *  Its pot at X, Z, the walls as rubberPlant's; a leaf that would reach into a wall stands up straighter */
export function leafyPlant(X: number, Z: number, sr: Rng, back = -1) {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(0.24, 0.2, 0.46, 24), Mt(0xe2ddd3, { roughness: 0.8 }), X, 0.23, Z);
  const leafM = Mt(0x4f7a45, { roughness: 0.8, side: THREE.DoubleSide }), leafM2 = Mt(0x62904f, { roughness: 0.8, side: THREE.DoubleSide }), stemM = Mt(0x4f6b3e);
  const ax = new THREE.Vector3(1, 0, 0);
  for (let li = 0; li < 18; li++) {
    const la = (li / 18) * TAU + sr() * 0.3, len = 0.6 + sr() * 0.55;
    let lt = 0.35 + sr() * 0.5;
    // how far out it may lean this way: clear of the wall to its left (.55) and the one behind (.5)
    const dx = Math.sin(la), dz = Math.cos(la), reach = len + 0.32;
    let room = 0.9;
    if (dx < 0) room = Math.min(room, 0.47 / -dx);
    if (back * dz > 0) room = Math.min(room, 0.42 / (back * dz));
    if (reach * Math.sin(lt) > room) lt = Math.asin(clamp(room / reach, 0, 1));
    const leaf = new THREE.Group(); leaf.position.set(X, 0.46, Z); leaf.rotation.set(0, la, 0); g.add(leaf);
    put(leaf, new THREE.CylinderGeometry(0.008, 0.01, len, 5), stemM, 0, len / 2, 0).castShadow = false;
    const blade = put(leaf, new THREE.SphereGeometry(0.22, 12, 8), sr() < 0.5 ? leafM : leafM2, 0, len + 0.1, 0); blade.scale.set(0.28, 1, 0.05);
    for (const c of leaf.children) { c.position.applyAxisAngle(ax, lt); c.rotation.x = lt; }
  }
  return g;
}

/** a snake plant in a low round clay pot (Wayside's): fifteen swords in a clump, the tall ones in the middle and nearly
 *  upright, the short ones round them leaning out; each a little twisted, dark green banded lighter, a pale edge. It
 *  keeps within .45 of its pot, so it stands clear of both walls as rubberPlant's corner has them */
const dishPts = pts([[0, 0], [0.19, 0], [0.205, 0.008], [0.216, 0.034], [0.208, 0.04], [0.2, 0.034], [0.192, 0.016], [0, 0.016]]);
const bowlPts = pts([[0, 0], [0.15, 0], [0.168, 0.01], [0.215, 0.06], [0.25, 0.125], [0.262, 0.19], [0.258, 0.235], [0.262, 0.262], [0.255, 0.276], [0.24, 0.272], [0.232, 0.25]]);
export function snakePlant(X: number, Z: number, sr: Rng, _back = -1) {
  const g = new THREE.Group(), SOIL = 0.264;
  const clay = Mt(0xb8683f, { roughness: 0.9 });
  put(g, new THREE.LatheGeometry(dishPts, 28), clay, X, 0, Z);
  put(g, new THREE.LatheGeometry(bowlPts, 28), clay, X, 0.014, Z);
  put(g, new THREE.CylinderGeometry(0.236, 0.236, 0.02, 28), Mt(0x4a3626, { roughness: 1 }), X, SOIL - 0.008, Z);
  const L = leafShape(), n = 15, up = new THREE.Vector3(0, 1, 0);
  const EDGE = new THREE.Color(0xd9d684), DARK = new THREE.Color(0x336540), MID = new THREE.Color(0x5e8f60);
  // across a leaf: its edge, where the edge's colour ends (twice: pale, then green), its middle, and back out
  const US = [-1, -1, -1, 0, 1, 1, 1];
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), a = i * 2.4 + sr() * 0.35;
    const r0 = 0.02 + 0.13 * Math.sqrt(k) + sr() * 0.012;
    const len = clamp(lerp(1.0, 0.54, k) + (sr() - 0.5) * 0.14, 0.5, 1.0);
    const lean = 0.03 + 0.24 * k + sr() * 0.07, bend = 0.03 + sr() * 0.1, side = (sr() - 0.5) * 0.09;
    const hw = lerp(0.058, 0.047, k) + sr() * 0.008, twist = (sr() < 0.5 ? -1 : 1) * (0.35 + sr() * 0.75), yaw = (sr() - 0.5) * 0.8;
    const wave = sr() * TAU, tone = sr() * 0.5, band = 5 + sr() * 3, bph = sr() * TAU;
    const rad = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const w0 = tan.clone().applyAxisAngle(up, yaw);
    const mid = (t: number) => {
      const o = len * (lean * t + bend * t * t), s = len * side * t + 0.014 * Math.sin(t * 4.2 + wave) * t;
      return new THREE.Vector3(X + rad.x * (r0 + o) + tan.x * s, SOIL - 0.03 + (len + 0.03) * t, Z + rad.z * (r0 + o) + tan.z * s);
    };
    const rows = 13, ring: { c: THREE.Vector3; W: THREE.Vector3; N: THREE.Vector3; w: number; e: number; th: number; cup: number; green: THREE.Color }[] = [];
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1), c = mid(t), T = mid(t + 0.02).sub(mid(t - 0.02)).normalize();
      const W = w0.clone().addScaledVector(T, -T.dot(w0)).normalize().applyAxisAngle(T, twist * t), Nn = new THREE.Vector3().crossVectors(T, W);
      // a sword: narrow where it leaves the soil, widest two fifths up, then drawn to a point
      const prof = t < 0.4 ? lerp(0.5, 1, ease(t / 0.4)) : Math.pow(1 - Math.pow((t - 0.4) / 0.6, 1.9), 0.85);
      const w = Math.max(hw * prof, 0.0025), e = Math.max(0, 1 - 0.009 / w);
      const green = mix(DARK, MID, tone * 0.45 + 0.32 * (0.5 + 0.5 * Math.sin(t * band + bph)));
      ring.push({ c, W, N: Nn, w, e, th: lerp(0.007, 0.002, t), cup: lerp(0.3, 0.1, t), green });
    }
    const face = (sign: number) => (r: number, kk: number): [number, number, number, THREE.Color] => {
      const q = ring[r], u = US[kk] * (kk === 0 || kk === 6 ? 1 : q.e);
      const off = q.cup * q.w * (u * u - 0.4) + sign * q.th * (1 - u * u);
      const p = q.c.clone().addScaledVector(q.W, u * q.w).addScaledVector(q.N, off);
      return [p.x, p.y, p.z, kk < 2 || kk > 4 ? EDGE : q.green];
    };
    L.sheet(rows, 7, face(1), [1, 4], false); L.sheet(rows, 7, face(-1), [1, 4], true);
  }
  put(g, L.geo(), Mt(0xffffff, { roughness: 0.72, vertexColors: true }), 0, 0, 0);
  return g;
}

export type PlantKind = "leafy" | "snake" | "rubber";
/** a plant of the kit (../../design.ts PLANTS) with its pot at X, Z in a corner: walls .55 to its -x side and .5 to its
 *  `back` side (-1: -z; 1: +z) */
export function cornerPlant(kind: PlantKind, X: number, Z: number, sr: Rng, back = -1): THREE.Object3D {
  if (kind === "snake") return snakePlant(X, Z, sr, back);
  if (kind === "rubber") return rubberPlant(X, Z, sr, back);
  return leafyPlant(X, Z, sr, back);
}
