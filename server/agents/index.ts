// The agents Wohn knows (FUN-244, docs/48-agents.md): one adapter per tool. Claude Code, Codex and Pi.
// The room asks here, never a tool's own files or commands.
import { mark } from "../held.ts";
import type { AgentAdapter, Session, Ended } from "./types.ts";
import { claude } from "./claude/index.ts";
import { codex } from "./codex/index.ts";
import { pi } from "./pi/index.ts";

// (Codex shows only when its daemon is running, or a session was started from the room: docs/48 §14)
export const agents: AgentAdapter[] = [claude, codex, pi];
/** the agent a new session runs, unless asked for another (`wohn new`, the room's agent): Claude Code */
export const defaultAgent: AgentAdapter = claude;
/** the adapter a session belongs to: by its key, "<agent>:<id>", Claude Code's bare (docs/48 §9) */
export const agentOf = (s: Pick<Session, "key">): AgentAdapter => {
  const i = s.key.indexOf(":");
  return (i > 0 && agents.find((a) => a.id === s.key.slice(0, i))) || claude;
};

/** every agent's sessions running now */
export async function listSessions(): Promise<Session[]> {
  return (await Promise.all(agents.map((a) => { mark(`poll: ${a.name}'s sessions`); return a.list(); }))).flat();
}
/** what went wrong, by any agent, lately (each said once by the page) */
export const agentProblems = (): string[] => agents.flatMap((a) => (a.problems?.() ?? []).map((p) => `${a.name}: ${p}`));
/** every agent's ended sessions, as of the last list */
export const endedSessions = (): Ended[] => agents.flatMap((a) => a.ended());
/** the ones put to sleep, by short id */
export function retiredSessions(): Map<string, { at: number; why: string }> {
  const m = new Map<string, { at: number; why: string }>();
  for (const a of agents) for (const [k, v] of a.retired?.() ?? []) m.set(k, v);
  return m;
}
