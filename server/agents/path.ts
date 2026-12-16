// `wohn` on the PATH of every session Wohn starts (FUN-247: the room's agent on Pi looked for `wohn` and didn't find it).
// Each tool takes it its own way: Pi in its environment, Codex as a setting for its commands, Claude Code through a
// SessionStart hook (its sessions are run by its daemon, so they don't get Wohn's environment).
import { dirname, resolve } from "node:path";

/** the folder `wohn` is in, and the one its bun is in (it runs on bun) */
export const WOHN_BIN_DIR = resolve(import.meta.dir, "../../bin");
const BUN_DIR = dirname(process.execPath);

/** a PATH with `wohn` and bun first, then the rest of base, each once */
export function withWohn(base = process.env.PATH ?? ""): string {
  const head = [WOHN_BIN_DIR, BUN_DIR];
  return [...head, ...base.split(":").filter((p) => p && !head.includes(p))].join(":");
}

/** Claude Code: a SessionStart hook (passed with --settings) that puts them first for its shell commands */
export function claudePathSettings(): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const line = `export PATH=${q(`${WOHN_BIN_DIR}:${BUN_DIR}`)}:"$PATH"`;
  return JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: `[ -n "$CLAUDE_ENV_FILE" ] && printf '%s\\n' ${q(line)} >> "$CLAUDE_ENV_FILE"; true` }] }] } });
}
