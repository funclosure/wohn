// What a session's block looks like: its felt colour and its screen's mark. Wohn's own by default (a colour from its
// project's name, the project's first letter; the room's agent cream with a spark), or the person's own (FUN-218: set in
// its window). Shared by the block on the desk and its small likeness in the window, so the two always match.
import type { Session } from "../api.ts";

export const PALETTE = [0x6f8a7a, 0xb07a5a, 0x7a7fa8, 0x9a8a5a, 0x8a6a7a, 0x5f7f8f, 0xa86f5f, 0x7f8f5f, 0x8f7a9f, 0x6a8a9a, 0xb08a6a, 0x7a6a5a];
export const MAIN_COLOR = 0xd8c6a6;
const project = (cwd: string) => cwd.split("/").filter(Boolean).pop() ?? "";
/** the felt colour of a block from a folder of this name (a project on the shelf without an icon wears it: FUN-189) */
export function colourOfName(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
/** Wohn's own colour for it, before the person's */
export const ownColor = (s: Session) => (s.main ? MAIN_COLOR : colourOfName(project(s.cwd) || s.name));
export function colorOf(s: Session) {
  return s.look?.color ? parseInt(s.look.color.slice(1), 16) : ownColor(s);
}
/** its screen: the person's mark, else the project's first letter; null for the room's agent's spark */
export function markOf(s: Session): string | null {
  if (s.look?.mark) return s.look.mark;
  if (s.main) return null;
  return [...(project(s.cwd) || s.name)][0]?.toUpperCase() ?? "·";
}
export const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
