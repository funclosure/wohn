// What the room's agent needs that is Claude Code's own (FUN-244: moved from server/mainSession.ts, unchanged): its
// brief is the CLAUDE.md in its folder; it may use the wohn command without asking, by its folder's
// .claude/settings.json; and it carries on the newest conversation Claude Code keeps for that folder.
import { mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";

// the newest conversation Claude Code keeps for a folder (~/.claude/projects/<the folder, non-alphanumerics as ->/)
const projectDir = (cwd: string) => `${process.env.CLAUDE_CONFIG_DIR || `${homedir()}/.claude`}/projects/${cwd.replace(/[^a-zA-Z0-9]/g, "-")}`;
/** whether there's a conversation to carry on under this id (a start that failed left none: FUN-206) */
const hasTalk = (cwd: string, id: string) => existsSync(`${projectDir(cwd)}/${id}.jsonl`);
function newest(cwd: string): string | undefined {
  const dir = projectDir(cwd);
  try {
    return readdirSync(dir).filter((f) => f.endsWith(".jsonl"))
      .map((f) => ({ id: f.slice(0, -6), t: statSync(`${dir}/${f}`).mtimeMs })).sort((a, b) => b.t - a.t)[0]?.id;
  } catch { return undefined; }
}


export const briefFile = "CLAUDE.md";
/** Claude Code's own memory for a folder (copied into the room's on the first switch to another agent: FUN-247) */
export const memoryDir = (cwd: string) => `${projectDir(cwd)}/memory`;
export async function ready(): Promise<{ ok: boolean; why?: string }> {
  return Bun.which("claude") || existsSync(`${homedir()}/.local/bin/claude`) ? { ok: true } : { ok: false, why: "Claude Code isn't installed here" };
}
/** its folder made ready before the brief is written there */
export async function prepare(cwd: string, _wohn: string) {
  mkdirSync(`${cwd}/.claude`, { recursive: true });
}
/** the wohn command allowed in its folder's settings (a background session has no one at its prompt to say yes) */
export async function allow(cwd: string, wohn: string) {
  const settings = `${cwd}/.claude/settings.json`;
  const cur = await Bun.file(settings).json().catch(() => ({}));
  const allow = new Set<string>(cur?.permissions?.allow ?? []);
  allow.add(`Bash(${wohn}:*)`);
  allow.add("Bash(wohn:*)");
  await Bun.write(settings, JSON.stringify({ ...cur, permissions: { ...cur?.permissions, allow: [...allow] } }, null, 2) + "\n");
}
/** the conversation to carry on: the one it had last, if it's there, else the newest in its folder */
export const carryOn = (cwd: string, last?: string) => (last && hasTalk(cwd, last) ? last : newest(cwd));
