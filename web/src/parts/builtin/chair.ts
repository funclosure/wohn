// Wohn's built-in chair, a part on the kit (FUN-210): the room builds it from this file, and `wohn own chair` copies it
// into the room's folder to be changed. A turned seat, splayed legs with rungs, a back of spindles under a bent rail.
// Its (0, 0, 0) is the middle of the floor under its seat; its back is toward +z.
import type { Kit } from "../kit.ts";

export const kit = 1;
/** its colours: the seat, and the legs and back (the room's dressing picks them; a copy keeps the ones it had) */
export const look: { seat: number | object; legs: number | object } = { seat: 0xc89f72, legs: 0xa98057 };

export default function chair(k: Kit, o: typeof look = look) {
  const T = k.THREE, SEAT = 0.46;
  const seatM = typeof o.seat === "number" ? k.wood(o.seat) : (o.seat as any), legM = typeof o.legs === "number" ? k.wood(o.legs) : (o.legs as any);
  const A = 0.22, RC = 0.06, TH = 0.035, e = 0.012, N = 6;
  // the seat: a square with round corners, its edge turned soft all round
  const prof: number[][] = [[A, 0], [0.03, 0]];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; prof.push([e - e * Math.cos(a), e + e * Math.sin(a)]); }
  for (let j = 1; j <= 6; j++) { const b = (j / 6) * Math.PI / 2; prof.push([e - e * Math.cos(b), TH - e + e * Math.sin(b)]); }
  prof.push([e + 0.006, TH], [A, TH - 0.004]);
  const per = 4 * (N + 1), pos: number[] = [], idx: number[] = [];
  for (const q of prof) {
    const h = A - q[0], c = Math.max(RC - q[0], 0);
    for (let s = 0; s < 4; s++) for (let n = 0; n <= N; n++) {
      const an = (s + n / N) * Math.PI / 2, cx = (s === 0 || s === 3 ? 1 : -1) * (h - c), cz = (s < 2 ? 1 : -1) * (h - c);
      pos.push(cx + Math.cos(an) * c, q[1], cz + Math.sin(an) * c);
    }
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < per; j++) {
    const p0 = i * per + j, p1 = i * per + ((j + 1) % per), q0 = p0 + per, q1 = p1 + per;
    idx.push(p0, q0, p1, q0, q1, p1);
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
  const y0 = SEAT + 0.02 - TH;
  k.mesh(sg, seatM, [0, y0, 0]);
  // the legs, splayed, and the rungs between them
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const leg = (i: number, y: number): [number, number, number] => {
    const sx = i === 0 || i === 3 ? 1 : -1, sz = i < 2 ? -1 : 1, t = y / y0;
    return [sx * lerp(0.205, 0.17, t), y, sz * lerp(0.205, 0.17, t)];
  };
  for (let i = 0; i < 4; i++) k.rod(leg(i, 0), leg(i, y0 + 0.005), 0.015, legM, { r1: 0.02 });
  for (let i = 0; i < 4; i++) { const y = i % 2 ? 0.2 : 0.14; k.rod(leg(i, y), leg((i + 1) % 4, y), 0.009, legM); }
  // the back: two posts up from the seat, a rail bent round you, five spindles
  const BZ = 0.17, BY = SEAT + 0.46;
  const rail = new T.CatmullRomCurve3([-0.2, -0.1, 0, 0.1, 0.2].map((x) => new T.Vector3(x, BY, BZ + 0.035 - Math.cos((x / 0.2) * Math.PI / 2) * 0.035)));
  k.mesh(new T.TubeGeometry(rail, 20, 0.02, 10), legM);
  for (const x of [-0.19, 0.19]) k.rod([x, y0 + 0.01, BZ], [x * 1.03, BY, BZ + 0.004], 0.016, legM, { r1: 0.014 });
  for (let i = 1; i < 6; i++) {
    const x = -0.19 + (i * 0.38) / 6;
    k.rod([x, y0 + 0.01, BZ - 0.005], [x * 1.03, BY, BZ + 0.035 - Math.cos((x / 0.2) * Math.PI / 2) * 0.035], 0.008, legM, { r1: 0.007 });
  }
  k.sphere(0.021, legM, [-0.2, BY, BZ + 0.035]);
  k.sphere(0.021, legM, [0.2, BY, BZ + 0.035]);
}
