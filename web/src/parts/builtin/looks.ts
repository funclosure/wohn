// How the built-in parts look as the room is dressed (FUN-210): plain values, so the server can write them into a copy
// when a built-in is made yours (`wohn own sofa`), and the room can pass them to the built-in as it builds it.
import { TONES, type Design } from "../../design.ts";

/** the sofa's felts (FUN-193): its cover, its cushions a shade lighter, the sheen; the pillow and the throw with it */
export const SOFA_FABRIC = {
  sage: { cover: 0x7d8f86, cushion: 0x879a90, sheen: 0xc9d6cf, pillow: 0xe8dcc4, throw: 0xc98f5a },
  oat: { cover: 0xc9b99c, cushion: 0xd3c4a8, sheen: 0xf1e6d2, pillow: 0x7d8f86, throw: 0x9a5a3c },
  rust: { cover: 0xa0573a, cushion: 0xab6346, sheen: 0xe2a184, pillow: 0xe9dfcc, throw: 0x5d6f62 },
  ink: { cover: 0x3f4d66, cushion: 0x4a5873, sheen: 0x9aa7c2, pillow: 0xd9c7a2, throw: 0xc98f5a },
  moss: { cover: 0x56664f, cushion: 0x617259, sheen: 0xb4c2a8, pillow: 0xe6d6b2, throw: 0xb3653f },
} as const;
export type SofaFabric = keyof typeof SOFA_FABRIC;

/** the things in the room that can be made yours (`wohn own <name>`): `source`, written out as a part on the kit (a copy is
 *  its code, to change line by line); else a copy starts from the built-in as it's dressed (k.builtin), to recolour,
 *  resize, take from or replace */
export const OWNABLE: Record<string, { label: string; source: boolean }> = {
  sofa: { label: "the sofa", source: true },
  chair: { label: "the chair", source: true },
  desk: { label: "the desk", source: true },
  painting: { label: "the painting", source: true },
  "desk-lamp": { label: "the desk lamp", source: false },
  "floor-lamp": { label: "the floor lamp", source: false },
  plant: { label: "the plant", source: false },
  motto: { label: "the motto", source: false },
  clock: { label: "the clock", source: false },
  "name-plate": { label: "the name plate", source: false },
};

/** the look a built-in has in a room dressed so: what's written into it when it's made yours */
export function builtinLook(name: string, d: Design | undefined): Record<string, number | string> | null {
  if (name === "sofa") { const f = SOFA_FABRIC[(d?.sofa as SofaFabric) ?? "sage"] ?? SOFA_FABRIC.sage; return { ...f }; }
  if (name === "chair") { const t = TONES[(d?.chair as keyof typeof TONES) ?? "oak"] ?? TONES.oak; return { seat: t.seat, legs: t.leg }; }
  if (name === "desk") { const t = TONES[(d?.desk as keyof typeof TONES) ?? "oak"] ?? TONES.oak; return { top: t.c, side: t.side, legs: t.leg }; }
  if (name === "painting") return { art: d?.art && d.art !== "none" ? d.art : "hills", frame: 0x2a2a2a };
  return null;
}
