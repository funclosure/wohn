// The built-in things a part of the room's own can stand in for (FUN-209, FUN-210): where each is in the room now, as it's
// dressed. A part named after one hides it while it stands; `k.builtin(name)` hands a part a copy of it to start from.
import * as THREE from "three";
import { sofaGroup } from "../scene/sofa.ts";
import { chairAt, deskG, paintingGroup, deskLampGroup, floorLampGroup, plantG, mottoGroup, plateG } from "../scene/room.ts";
import { clockGroup } from "../scene/clock.ts";
import { OWNABLE } from "./builtin/looks.ts";

const WHERE: Record<string, () => THREE.Object3D | null> = {
  sofa: () => sofaGroup, chair: () => chairAt, desk: () => deskG, painting: () => paintingGroup(),
  "desk-lamp": () => deskLampGroup(), "floor-lamp": () => floorLampGroup(), plant: () => plantG,
  motto: () => mottoGroup(), clock: () => clockGroup(), "name-plate": () => plateG,
};
export const BUILTIN: Record<string, { label: string; obj: () => THREE.Object3D | null }> =
  Object.fromEntries(Object.entries(OWNABLE).map(([k, v]) => [k, { label: v.label, obj: WHERE[k] ?? (() => null) }]));

/** a copy of a built-in as it's dressed now, at the origin, with materials of its own (so changing it changes only it) */
export function copyOf(name: string): THREE.Object3D {
  const o = BUILTIN[name]?.obj();
  if (!o) throw new Error(`there's no built-in called "${name}" in the room now (there are: ${Object.keys(BUILTIN).join(", ")})`);
  const c = o.clone(true);
  c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true;
  c.traverse((x) => {
    const m = x as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((y) => y.clone()) : m.material.clone();
    x.userData = {};
  });
  return c;
}
