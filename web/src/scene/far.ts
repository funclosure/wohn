// The far: what the windows look out on, made as Wayside makes its street and the far bank (app/src/scene/street.js):
// a sky of three colours (the top, just over the horizon, the horizon) for the day, the dusk and the night, a haze
// that takes the distance into it, round trees of soft clumps on limbs, a meadow, a lake, hills one behind the other,
// and ahead, past them all, the snowy mountain: the goal. Everything far is merged into a few meshes (make.ts Batch),
// coloured on its points, and darkened by the evening as Wayside's street is.
import * as THREE from "three";
import { camera } from "./kit.ts";
import { Mt, Batch, seeded, lerp, clamp, drawTex, TAU, type Rng } from "./make.ts";

export interface FarSky { sun: number; night: number; glow: number; dir: THREE.Vector3 }

const GROUND_Y = -0.5;
function noise3(x: number, y: number, z: number, s: number) {
  return Math.sin(x * 2.1 + s) * Math.sin(y * 1.7 + s * 1.3) * Math.sin(z * 2.3 + s * 0.7) + 0.5 * Math.sin(x * 4.3 + y * 3.1 + s * 2.1) * Math.sin(z * 3.7 - s);
}
const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
/** a smooth 1D noise, -1..1, from a few sines */
function n1(x: number, s: number) { return (Math.sin(x * 1.0 + s) * 0.5 + Math.sin(x * 2.3 + s * 1.7) * 0.3 + Math.sin(x * 5.1 + s * 2.9) * 0.2); }

export function buildFar(scene: THREE.Scene) {
  const g = new THREE.Group(); scene.add(g);

  // ---------- the sky: Wayside's three colours (street.js SKY_DAY, SKY_DUSK, SKY_NIGHT), on a dome ----------
  const SKY_DAY = [0x8fbde2, 0xcfe3ef, 0xf2efe6], SKY_DUSK = [0x7088b5, 0xe3b29b, 0xf6c48c], SKY_NIGHT = [0x1b2440, 0x3b3e5c, 0x8a6b6e];
  const cols = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { c0: { value: cols[0] }, c1: { value: cols[1] }, c2: { value: cols[2] }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } },
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    // the stops as Wayside's canvas has them: the top's colour down to 40° up, the middle's at 10°, the horizon's from
    // just under it; and a soft brightening round the sun
    fragmentShader: `uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 p;
      void main(){
        float e = degrees(asin(clamp(p.y, -1., 1.)));
        vec3 c = mix(c2, c1, smoothstep(-5.4, 9.9, e));
        c = mix(c, c0, smoothstep(9.9, 40., e));
        float s = max(dot(normalize(p), normalize(sunDir)), 0.);
        c += sunCol * (pow(s, 24.) * .35 + pow(s, 600.) * 1.2);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(720, 48, 24), skyMat);
  dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);   // (it follows the view, inside the camera's far plane)
  scene.fog = new THREE.Fog(0xf2efe6, 30, 640);

  // ---------- the ground: a meadow, rolling a little away from the house ----------
  const meadow = drawTex(512, 512, (c, w, h) => {
    c.fillStyle = "#c9d0b4"; c.fillRect(0, 0, w, h);
    const r = seeded(41);
    for (let i = 0; i < 9000; i++) { const v = r(); c.fillStyle = v < 0.5 ? `rgba(120,140,92,${0.1 + r() * 0.15})` : `rgba(236,232,200,${0.08 + r() * 0.12})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  }, true);
  meadow.repeat.set(120, 120);
  const LAKE = { x: 10, z: -80, rx: 215, rz: 30, y: -7.6 };
  /** the ground's height over GROUND_Y: level round the house, falling away in front (south) to the lake, which lies
   *  in a hollow; rolling a little further off */
  function heightAt(x: number, z: number) {
    const r = Math.hypot(x, z), fall = -7 * smooth((-8 - z) / 42);
    const e = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2, inLake = clamp(1.4 - e, 0, 1);
    const roll = clamp((r - 30) / 120, 0, 1) * (1 - inLake) * (2.2 * n1(x * 0.02, 1) + 1.6 * n1(z * 0.025, 4));
    return fall + roll - 1.6 * clamp(1 - e, 0, 1);
  }
  const GR = 1400, GN = 180;
  const groundGeo = new THREE.PlaneGeometry(GR * 2, GR * 2, GN, GN); groundGeo.rotateX(-Math.PI / 2);
  {
    const pos = groundGeo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), a = new THREE.Color(0x8fa36c), b = new THREE.Color(0xa9b47e), d = new THREE.Color(0x7d9462);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
      pos.setY(i, heightAt(x, z) + 0 * r);
      const t = 0.5 + 0.5 * n1(x * 0.05 + z * 0.03, 7);
      c.copy(a).lerp(b, t).lerp(d, clamp(0.5 + 0.5 * n1(z * 0.04 - x * 0.02, 2), 0, 1) * 0.6);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    groundGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    groundGeo.computeVertexNormals();
  }
  const groundM = Mt(0xffffff, { map: meadow, vertexColors: true, roughness: 1 });
  const ground = new THREE.Mesh(groundGeo, groundM); ground.position.y = GROUND_Y; ground.receiveShadow = true; g.add(ground);

  // ---------- the lake, ahead, between the meadow and the hills ----------
  const waterTex = drawTex(512, 512, (c, w, h) => {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
    const r = seeded(77);
    for (let i = 0; i < 520; i++) { const y = r() * h, x = r() * w, l = 20 + r() * 90; c.fillStyle = `rgba(${r() < 0.5 ? "200,214,222" : "255,255,255"},${0.25 + r() * 0.4})`; c.fillRect(x, y, l, 1 + r() * 1.5); c.fillRect(x - w, y, l, 1.5); }
  }, true);
  waterTex.repeat.set(10, 18);
  const waterM = Mt(0x8fb0bd, { map: waterTex, roughness: 0.28, metalness: 0.05 });
  const lakeShape = new THREE.Shape();
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU, rx = LAKE.rx, rz = LAKE.rz; const x = Math.cos(a) * rx, z = Math.sin(a) * rz; if (i) lakeShape.lineTo(x, z); else lakeShape.moveTo(x, z); }
  const lake = new THREE.Mesh(new THREE.ShapeGeometry(lakeShape, 4), waterM);
  lake.rotation.x = -Math.PI / 2; lake.position.set(LAKE.x, GROUND_Y + LAKE.y, LAKE.z); lake.receiveShadow = true; g.add(lake);

  // ---------- trees: Wayside's street trees, round clumps of leaves on limbs ----------
  const leafCols = [0x7f9c5e, 0x7a965a, 0x86a062, 0x6f8c55];
  function clump(rad: number, seed: number, base: number, detail: number) {
    const geo = new THREE.IcosahedronGeometry(1, detail), pos = geo.attributes.position, nrm = geo.attributes.normal, c = new THREE.Color(base), cl = new Float32Array(pos.count * 3), v = new THREE.Vector3(), nv = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const k = 1 + 0.13 * noise3(v.x * 2.2, v.y * 2.2, v.z * 2.2, seed);
      pos.setXYZ(i, v.x * rad * k, v.y * rad * k * 0.86, v.z * rad * k);
      // soft, not faceted: each point takes the normal of the smooth ellipsoid under the bumps
      nv.set(v.x, v.y / 0.86, v.z).normalize(); nrm.setXYZ(i, nv.x, nv.y, nv.z);
      const shade = lerp(0.68, 1.16, (v.y + 1) / 2) * (1 + 0.06 * noise3(v.x * 6, v.y * 6, v.z * 6, seed + 3));
      cl[i * 3] = c.r * shade; cl[i * 3 + 1] = c.g * shade; cl[i * 3 + 2] = c.b * shade;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cl, 3));
    return geo;
  }
  const leafM = Mt(0xffffff, { roughness: 0.95, vertexColors: true }), barkM = Mt(0xffffff, { roughness: 0.95, vertexColors: true });
  const near = Batch(), far = Batch();
  function limb(B: ReturnType<typeof Batch>, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length(), geo = new THREE.CylinderGeometry(r1, r0, len, 7);
    const m4 = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, 1, 1));
    B.matrix(geo, barkM, m4, 0x5e4a3a);
  }
  function tree(B: ReturnType<typeof Batch>, x: number, y0: number, z: number, s: number, seed: number, detail = 3) {
    const r = seeded(seed), V = THREE.Vector3;
    const top = new V(x + (r() - 0.5) * 0.2, y0 + 2.0 * s, z + (r() - 0.5) * 0.15);
    limb(B, new V(x, y0, z), top, 0.1 * s, 0.07 * s);
    const crown: THREE.Vector3[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + r(), end = new V(top.x + Math.cos(a) * 0.55 * s, top.y + (0.75 + r() * 0.35) * s, top.z + Math.sin(a) * 0.45 * s);
      limb(B, top, end, 0.06 * s, 0.035 * s); crown.push(end);
    }
    const base = leafCols[Math.floor(r() * leafCols.length)];
    const parts = [[0, top.y + 1.25 * s, 0, 0.95], ...crown.map((e) => [e.x - x, e.y + 0.2 * s, e.z - z, 0.62 + r() * 0.2])];
    for (let q = 0; q < 3; q++) { const aa = r() * TAU; parts.push([Math.cos(aa) * 0.7 * s, top.y + (1.7 + r() * 0.5) * s, Math.sin(aa) * 0.55 * s, 0.5 + r() * 0.15]); }
    parts.forEach((pp, i) => B.add(clump(pp[3] * s, seed + i * 7.3, base, detail), leafM, x + pp[0] * (i ? 1 : s), pp[1], z + pp[2] * (i ? 1 : s)));
  }
  const groundAt = (x: number, z: number) => GROUND_Y + heightAt(x, z);
  // close by: a few either side of the view, framing it, none straight ahead of the front window
  const rr = seeded(5);
  for (const [x, z, s] of [[-9, -6, 1.5], [-13, 1, 1.3], [-8, 7, 1.1], [10, -7, 1.45], [14, 0, 1.2], [9, 8, 1.3], [5, 13, 1.1], [-4, 14, 1.3], [-18, -14, 1.6], [19, -16, 1.5], [-26, -4, 1.4], [25, 6, 1.5], [-6, 22, 1.2], [12, 20, 1.4]] as const)
    tree(near, x, groundAt(x, z), z, s, 300 + Math.floor(x * 7 + z * 13));
  // a row along the lake's near shore, and scattered groves on the meadow round the house
  for (let x = -190; x < 190; x += 4 + rr() * 5) {
    if (Math.abs(x - 10) < 34 || n1(x * 0.06, 9) < -0.15) continue;   // a gap ahead, and the rest in clusters
    const z = -47 - rr() * 5;
    tree(far, x, groundAt(x, z), z, 1.3 + rr() * 0.8, 900 + Math.floor(x * 10), 2);
  }
  for (let i = 0; i < 70; i++) {
    const a = rr() * TAU, d = 40 + rr() * 110, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z < -35 && z > -118) continue;                            // not in the lake
    if (z < 0 && Math.abs(x) < 30) continue;                       // nor in front of the house
    tree(far, x, groundAt(x, z), z, 1.2 + rr() * 0.9, 2000 + i, 2);
  }
  near.flush(g, { cast: true });
  far.flush(g, { cast: false });

  // ---------- hills, one behind the other, and the mountain ----------
  const hillM = Mt(0xffffff, { roughness: 1, vertexColors: true });
  /** a band of hills: a strip from x0 to x1 at z (its crest), its height h(x), coloured from foot to crest */
  function band(z: number, depth: number, x0: number, x1: number, h: (x: number) => number, foot: number, crest: number, seed: number, y0 = GROUND_Y - 1) {
    const NX = 160, NZ = 10, geo = new THREE.PlaneGeometry(1, 1, NX, NZ); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, cl = new Float32Array(pos.count * 3), cf = new THREE.Color(foot), cc = new THREE.Color(crest), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5, v = pos.getZ(i) + 0.5;           // v 0: the far side, 1: the near foot
      const x = lerp(x0, x1, u), H = h(x), prof = Math.sin(Math.PI * (1 - v) * 0.5 + 0.0) ** 1.2 * (1 - 0.65 * v * v);
      const y = y0 + H * Math.max(prof, 0) + 0.6 * n1(x * 0.07 + v * 3, seed);
      pos.setXYZ(i, x, y, z + (v - 0.3) * depth);
      c.copy(cf).lerp(cc, clamp(prof + 0.08 * n1(x * 0.11, seed + 2), 0, 1));
      cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cl, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hillM); m.receiveShadow = false; g.add(m);
  }
  // wooded hills beyond the lake, then a higher, bluer range
  const FRONT_Y = GROUND_Y + LAKE.y - 1;
  band(-140, 50, -520, 520, (x) => 9 + 5 * n1(x * 0.018, 3) + 3 * n1(x * 0.05, 8), 0x667e56, 0x748a5e, 11, FRONT_Y);
  band(-200, 70, -760, 760, (x) => 17 + 9 * n1(x * 0.011, 6) + 4 * n1(x * 0.04, 1) - 9 * Math.exp(-(((x - 12) / 70) ** 2)), 0x6a7f68, 0x7d919a, 13, FRONT_Y);
  // and round the house, behind and to the sides, low ones (seen through the side windows and the living room's)
  for (const [z, x0, x1, s] of [[230, -600, 600, 21], [-60, -620, -230, 23], [-60, 230, 620, 25]] as const) {
    if (z === 230) band(z, -80, x0, x1, (x) => 16 + 9 * n1(x * 0.013, s), 0x6c8258, 0x7f9171, s);
    else band(z, 60, x0, x1, (x) => 20 + 8 * n1(x * 0.02, s), 0x6c8258, 0x7f9171, s, FRONT_Y);
  }
  // the sides: bands along z
  for (const sd of [-1, 1]) {
    const NX = 120, geo = new THREE.PlaneGeometry(1, 1, NX, 10); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, cl = new Float32Array(pos.count * 3), cf = new THREE.Color(0x6c8258), cc = new THREE.Color(0x7f9171), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5, v = pos.getZ(i) + 0.5, z = lerp(-260, 300, u), H = 18 + 9 * n1(z * 0.015, sd * 3 + 4), prof = Math.sin(Math.PI * (1 - v) * 0.5) ** 1.2 * (1 - 0.65 * v * v);
      pos.setXYZ(i, sd * (250 + (0.3 - v) * 80), GROUND_Y - 1.5 + Math.min(0, -7 * smooth((-8 - z) / 42)) + H * prof, z);
      c.copy(cf).lerp(cc, clamp(prof, 0, 1)); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(cl, 3)); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, hillM));
  }

  /** a mountain at x, z, R at its foot and H high: spurs round it, its colour by height: forest, rock, then snow
   *  from `snow` (0..1 of its height) up, the line of the snow broken by the ridges */
  function mountain(x: number, z: number, R: number, H: number, snow: number, seed: number, rng: Rng) {
    const NR = 46, NA = 96, P: number[] = [], C: number[] = [], I: number[] = [];
    const rock = new THREE.Color(0x8a949e), rockD = new THREE.Color(0x737e8a), forest = new THREE.Color(0x60755a), white = new THREE.Color(0xf6f6f2), c = new THREE.Color();
    const ph = [rng() * TAU, rng() * TAU, rng() * TAU];
    for (let i = 0; i <= NR; i++) {
      const t = i / NR;                                              // 0 at the peak, 1 at the foot
      for (let j = 0; j < NA; j++) {
        const a = (j / NA) * TAU;
        const spur = 0.22 * Math.sin(3 * a + ph[0]) + 0.12 * Math.sin(5 * a + ph[1]) + 0.06 * Math.sin(11 * a + ph[2]);
        const r = R * t * (1 + spur * t);
        // a peak that is steep near its top and spreads into its foothills; the spurs stand up as ridges
        const ridge = Math.abs(Math.sin(7 * a + ph[1] + t * 2)) * 0.07;
        const y = H * (Math.pow(1 - t, 1.7) * (1 + spur * 0.4 * (1 - t)) + ridge * (1 - t) * t * 2) + 1.5 * n1(a * 9 + t * 7, seed) * t;
        P.push(x + Math.cos(a) * r, FRONT_Y + y, z + Math.sin(a) * r);
        const k = y / H, line = snow + 0.06 * Math.sin(5 * a + ph[2]) + 0.04 * n1(a * 13 + t * 5, seed + 1) - ridge * 0.35;
        c.copy(forest).lerp(rock, clamp((k - 0.14) / 0.2, 0, 1)).lerp(rockD, clamp(ridge * 5 * (1 - t), 0, 0.35)).lerp(white, clamp((k - line) / 0.09, 0, 1));
        C.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
      const a = i * NA + j, b = i * NA + ((j + 1) % NA), cI = a + NA, d = b + NA;
      I.push(a, b, cI, b, d, cI);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hillM); g.add(m);
    return m;
  }
  const mr = seeded(2026);
  mountain(14, -380, 170, 62, 0.5, 1, mr);                           // the goal, ahead
  mountain(-140, -420, 150, 40, 0.66, 2, mr); mountain(170, -440, 170, 42, 0.64, 3, mr);
  mountain(-290, -470, 150, 32, 0.72, 4, mr); mountain(320, -480, 170, 34, 0.72, 5, mr); mountain(-50, -500, 130, 36, 0.62, 6, mr);

  // ---------- the evening: the far darkens as Wayside's street does ----------
  const NIGHT: [THREE.MeshStandardMaterial, number, number][] = [[groundM, 0xffffff, 0x3a4440], [leafM, 0xffffff, 0x3e4a44], [barkM, 0xffffff, 0x4a4650], [hillM, 0xffffff, 0x3c4658]];

  // ---------- the seasons (FUN-176: the view, a part of the room's kit) ----------
  // Summer is the far as built above. Another season colours it again from those colours, kept aside once: the leaves
  // (a whole clump turns together, by where it stands), the meadow, the hills and the mountains, the lake.
  const kept: { attr: THREE.BufferAttribute; pos: THREE.BufferAttribute; base: Float32Array; kind: "leaf" | "hill" | "ground" }[] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.color) return;
    const kind = o.material === leafM ? "leaf" : o.material === hillM ? "hill" : o.material === groundM ? "ground" : null;
    if (kind) kept.push({ attr: o.geometry.attributes.color as THREE.BufferAttribute, pos: o.geometry.attributes.position as THREE.BufferAttribute, base: (o.geometry.attributes.color.array as Float32Array).slice(), kind });
  });
  const snowTex = drawTex(512, 512, (c, w, h) => {
    c.fillStyle = "#d3d9de"; c.fillRect(0, 0, w, h);   // snow in shade of a grey sky: kept off pure white, which burns out
    const r = seeded(43);
    for (let i = 0; i < 7000; i++) { const v = r(); c.fillStyle = v < 0.5 ? `rgba(170,184,200,${0.06 + r() * 0.1})` : `rgba(255,255,255,${0.2 + r() * 0.3})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  }, true);
  snowTex.repeat.set(120, 120);
  const cell = (x: number, z: number) => { const h = Math.sin(Math.floor(x / 2.6) * 127.1 + Math.floor(z / 2.6) * 311.7) * 43758.5453; return h - Math.floor(h); };
  const hsl = { h: 0, s: 0, l: 0 }, cc = new THREE.Color();
  let water = 0x8fb0bd;
  function season(id: string) {
    for (const k of kept) {
      const a = k.attr.array as Float32Array;
      for (let i = 0; i < a.length / 3; i++) {
        cc.setRGB(k.base[i * 3], k.base[i * 3 + 1], k.base[i * 3 + 2]);
        if (id !== "summer") {
          const x = k.pos.getX(i), y = k.pos.getY(i), z = k.pos.getZ(i);
          cc.getHSL(hsl);
          if (k.kind === "leaf") {
            const r = cell(x, z);
            if (id === "autumn") {
              const [h, sat, lk] = r < 0.3 ? [0.075, 0.62, 1.05] : r < 0.5 ? [0.03, 0.55, 0.95] : r < 0.8 ? [0.12, 0.6, 1.12] : [0.2, 0.32, 1];
              cc.setHSL(h, sat, Math.min(0.75, hsl.l * lk));
            } else if (id === "spring") {
              if (r < 0.28) cc.setHSL(0.95, 0.42, Math.min(0.86, 0.55 + hsl.l * 0.5));          // in blossom
              else cc.setHSL(0.24, Math.min(1, hsl.s * 1.15), Math.min(0.7, hsl.l * 1.12));     // new leaves, fresh
            } else {                                                                            // winter: snow on the crowns, dark under
              const top = clamp((hsl.l - 0.3) / 0.25, 0, 1);
              cc.setHSL(0.58, 0.07, lerp(0.3, 0.74, top * (0.55 + 0.45 * r)));
            }
          } else if (k.kind === "hill") {
            if (id === "winter") { const t = 0.55 + 0.4 * clamp((y + 8) / 40, 0, 1); cc.lerp(new THREE.Color(0xc9d1d8), t); }
            else if (hsl.h > 0.15 && hsl.h < 0.45) {
              if (id === "autumn") cc.setHSL(lerp(hsl.h, 0.1, 0.55), Math.min(1, hsl.s * 1.15), hsl.l);
              else cc.setHSL(lerp(hsl.h, 0.25, 0.4), Math.min(1, hsl.s * 1.12), Math.min(1, hsl.l * 1.04));
            }
          } else {                                                                              // the meadow
            if (id === "winter") cc.setHex(0xd6dce1).lerp(new THREE.Color(0xb3bfc9), cell(x * 0.2, z * 0.2) * 0.6);
            else if (id === "autumn") cc.setHSL(lerp(hsl.h, 0.11, 0.6), hsl.s * 0.95, hsl.l * 1.02);
            else cc.setHSL(lerp(hsl.h, 0.26, 0.4), Math.min(1, hsl.s * 1.15), Math.min(1, hsl.l * 1.05));
          }
        }
        a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b;
      }
      k.attr.needsUpdate = true;
    }
    const map = id === "winter" ? snowTex : meadow;
    if (groundM.map !== map) { groundM.map = map; groundM.needsUpdate = true; }
    water = id === "winter" ? 0xb9cad3 : id === "autumn" ? 0x86a3ad : 0x8fb0bd;
  }
  const mixC = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  const fogCol = new THREE.Color();
  return {
    apply(s: FarSky) {
      const n = s.night, gl = s.glow;
      for (let i = 0; i < 3; i++) {
        const at = [0, 0.6, 1][i];
        cols[i].copy(mixC(mixC(SKY_DAY[i], SKY_DUSK[i], gl).getHex(), SKY_NIGHT[i], clamp(n * (1 - 0.35 * gl * at), 0, 1)));
      }
      skyMat.uniforms.sunDir.value.copy(s.dir);
      skyMat.uniforms.sunCol.value.copy(mixC(0xfff2d8, 0xffb070, gl)).multiplyScalar(s.sun * (0.5 + 0.5 * gl) * clamp(s.dir.y * 4 + 0.6, 0, 1));
      // the haze is the sky just over the horizon
      fogCol.copy(cols[1]).lerp(cols[2], 0.7); (scene.fog as THREE.Fog).color.copy(fogCol);
      for (const q of NIGHT) q[0].color.copy(mixC(q[1], q[2], n));
      waterM.color.copy(mixC(water, 0x2f3c58, n)); waterM.roughness = lerp(0.28, 0.18, n);
    },
    season,
    group: g,
    step(dt: number) { dome.position.copy(camera.position); waterTex.offset.x = (waterTex.offset.x + dt * 0.004) % 1; },
  };
}
