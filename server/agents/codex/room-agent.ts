// What the room's agent needs that's Codex's own (FUN-247, docs/48 §18). Its brief is AGENTS.md in its folder (Codex
// reads it from the git root down: the room's folder is one). Nothing to write to let it use `wohn`: its thread is
// started with a sandbox that reaches the room's server and may write in the room's folder (startParams), and anything
// else it asks, in the room. It carries on only its own last thread (never another in its folder: it may be the person's).
import { mkdirSync } from "node:fs";

export const briefFile = "AGENTS.md";
export async function prepare(cwd: string, _wohn: string) { mkdirSync(cwd, { recursive: true }); }
export async function allow(_cwd: string, _wohn: string) {}

/** what thread/start and thread/resume are given for the room's agent: its note, and a sandbox that lets `wohn` work */
export const startParams = (room: { note: string; home: string }) => ({
  approvalPolicy: "on-request",
  sandbox: "workspace-write",
  config: { "sandbox_workspace_write.network_access": true, "sandbox_workspace_write.writable_roots": [room.home] },
  developerInstructions: room.note,
});

export async function ready(): Promise<{ ok: boolean; why?: string }> {
  return Bun.which("codex") ? { ok: true } : { ok: false, why: "Codex isn't installed here" };
}
