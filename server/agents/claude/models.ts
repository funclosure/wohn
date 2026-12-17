// Choosing a Claude Code session's model from its window (FUN-265): `/model <id>` typed into it, as the person would,
// in a background session Wohn can type into, while it's idle. The status line then follows (statusline.ts reads the
// model Claude Code uses from its transcript, a /model among it). Claude Code doesn't list its models to other programs,
// so the choices are a short list here.
import type { Session, ModelNow, ModelChoice } from "../types.ts";
import { statusLineOf } from "./statusline.ts";
import { typeInto } from "./talk.ts";

export const CLAUDE_MODELS: ModelChoice[] = [
  { id: "claude-opus-5-5", name: "Opus 5.5" },
  { id: "claude-sonnet-5-5", name: "Sonnet 5.5" },
  { id: "claude-haiku-5-5", name: "Haiku 5.5" },
  { id: "claude-fable-5-2", name: "Fable 5.2" },
];
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function modelNow(s: Session): ModelNow | null {
  const name = statusLineOf(s.key)?.model;
  if (!name) return null;
  const m = CLAUDE_MODELS.find((x) => norm(x.name) === norm(name) || norm(x.id) === norm(name) || norm(name).includes(norm(x.name)));
  return { id: m?.id ?? name, name };
}
/** Off for now (2026-12-17): typed into a session, `/model <id>` also saves that model as the default for every new
 *  session, in the person's own ~/.claude/settings.json ("Set model to … and saved as your default for new sessions").
 *  Wohn never changes the person's settings, so Claude Code's model is shown but not switched from the room until there's
 *  a way that changes that one session only. */
export const modelCan = (_s: Session) => false;
const typedCan = (s: Session) => s.kind === "background" && !!s.id && s.status === "idle";
export async function setModel(s: Session, id: string): Promise<{ ok: boolean; out: string }> {
  if (!modelCan(s)) return { ok: false, out: "Claude Code's model isn't switched from the room: /model would change the default for every new session too" };
  if (!CLAUDE_MODELS.some((m) => m.id === id)) return { ok: false, out: `not one of its models: ${id}` };
  if (!typedCan(s)) return { ok: false, out: s.kind !== "background" ? "it runs in a terminal of its own: type /model there" : "it's busy: once it's done" };
  await typeInto(s, `/model ${id}`);
  return { ok: true, out: `typed /model ${id}` };
}
