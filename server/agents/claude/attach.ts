// A background Claude Code session's screen, reached by attaching to it (FUN-244 step 3: `claude attach <id>` as a
// terminal adapter, beside Rex's and Herdr's in server/hosts.ts). Opening the pane attaches in a pty of Wohn's own and
// reads what it draws (server/screen.ts); closing it detaches, and the session keeps running. Keys go in as a terminal
// sends them. Moved from answer.ts (withAttach) and talk.ts (typeOnce), unchanged.
import { Screen } from "../../screen.ts";
import type { Pane } from "../../hosts.ts";
import { CLAUDE } from "./find.ts";

const RAW: Record<string, string> = { up: "\x1b[A", down: "\x1b[B", enter: "\r", tab: "\t", escape: "\x1b" };
/** the command that attaches a terminal to it (the window's Terminal tab runs it too) */
export const attachCommand = (id: string) => [CLAUDE, "attach", id];
/** attach to background session `id`: a pane to read and press keys in, until closed */
export function openAttach(id: string): Pane {
  const sc = new Screen(120, 40);
  const proc = Bun.spawn(attachCommand(id), {
    env: { ...process.env, TERM: "xterm-256color" },
    terminal: { cols: 120, rows: 40, data(_t: any, bytes: Uint8Array) { sc.write(bytes); } },
  } as any);
  const t: any = (proc as any).terminal;
  return {
    host: "claude-bg", id,
    read: async () => sc.text(),
    bright: async () => sc.bright(),
    key: async (k) => t.write(RAW[k] ?? k),
    text: async (x) => t.write(x),
    close() { try { t.close(); } catch {} proc.kill("SIGHUP"); },
    // (attaching draws the whole screen: give it a moment, read often, and let a dialog finish drawing)
    pace: { first: 700, every: 150, settle: 200 },
  };
}
