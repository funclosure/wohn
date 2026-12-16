#!/usr/bin/env bun
// A stand-in for `claude attach <id>` (FUN-244 step 3 tests): it draws a recorded screen (FAKE_SCREEN) as Claude Code
// would, logs every byte it's sent (FAKE_LOG, JSON lines), and on a digit (a dialog answered) draws FAKE_AFTER instead.
// Wohn runs it in place of claude through WOHN_CLAUDE, so its real attach code is what's tested.
import { appendFileSync, readFileSync } from "node:fs";
const [cmd] = process.argv.slice(2);
if (cmd !== "attach") process.exit(2);
const draw = (f?: string) => {
  const t = f ? readFileSync(f, "utf8") : "";
  process.stdout.write("\x1b[2J\x1b[H" + t.replace(/\n/g, "\r\n"));
};
process.stdin.setRawMode?.(true);
draw(process.env.FAKE_SCREEN);
process.stdin.on("data", (b: Buffer) => {
  if (process.env.FAKE_LOG) appendFileSync(process.env.FAKE_LOG, JSON.stringify(b.toString("latin1")) + "\n");
  if (/[1-9]/.test(b.toString()) && process.env.FAKE_AFTER) draw(process.env.FAKE_AFTER);
});
process.on("SIGHUP", () => process.exit(0));
setTimeout(() => process.exit(0), 20000);
