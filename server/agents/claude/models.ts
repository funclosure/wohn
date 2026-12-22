// Choosing a Claude Code session's model from its window (FUN-265): the session carried on, restarted on that model, for it
// alone (see modelCan below). Claude Code doesn't list its models to other programs, so the choices are a short list here.
// Its status line follows, from its transcript (statusline.ts).
import type { Session, ModelNow, ModelChoice } from "../types.ts";
import { statusLineOf } from "./statusline.ts";

export const CLAUDE_MODELS: ModelChoice[] = [
  { id: "claude-opus-5-6", name: "Opus 5.6" },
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
/** Switched by carrying the session on, restarted on the model: `claude --bg --resume <id> --model <id>`, which is for that
 *  session only (FUN-265). `/model` typed into it was tried first, but it also saves the model as the default for every
 *  new session in the person's own ~/.claude/settings.json, which Wohn never changes. The room does the restart, as for a
 *  rename (main.ts), so the block stays in its place: a background session, idle, so no turn is cut. */
export const modelCan = (s: Session) => s.kind === "background" && !!s.id && s.status === "idle";
/** (not used: the room restarts it, byRestart) */
export async function setModel(_s: Session, _id: string): Promise<{ ok: boolean; out: string }> {
  return { ok: false, out: "Claude Code's model is switched by restarting the session (the room does it)" };
}
