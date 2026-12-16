// Playing from the room (FUN-241: "for the TUI games like this, how to access from here as well"). A project
// can have a run command (`wohn run <session|project> "<command>"`, kept in room.json `runs` by the project's folder);
// a session's window then has a Play tab, its program in a terminal the server owns, in the session's own folder (a
// worktree's build is what you play). Without one, a quiet Shell tab: a login shell there.
// A play outlives its tab: with nobody watching it carries on for five minutes, so you can switch tabs, close the
// window or come back from another device, and find it as you left it. What it wrote is kept (the last 512 KB) and
// played back to whoever opens it again; then the size is nudged, so a full-screen program (Neovim) draws itself anew.
// What's kept is made to replay right (a game session's notes on FUN-241): the screen modes the program set before the kept
// part (the alternate screen, the cursor, the mouse, bracketed paste…) are said first, and on the alternate screen
// nothing before its last full clear is kept, so a reopened tab gets that frame and what followed, not 512 KB of
// partial redraws over a frame it no longer has.
import type { ServerWebSocket } from "bun";

export type PlayMode = "run" | "shell";
export interface PlayWs { kind: "play"; id: string; cmd: string | null; cwd: string; cols: number; rows: number }
interface Chunk { b: Uint8Array; modes: [string, boolean][] }
interface Play {
  proc: any; buf: Chunk[]; size: number;
  socks: Set<ServerWebSocket<any>>; timer: ReturnType<typeof setTimeout> | null;
  base: Map<string, boolean>; cur: Map<string, boolean>; carry: string;   // modes where the kept part starts, and now
  cmd: string | null; cols: number; rows: number;
}
const plays = new Map<string, Play>();   // by "<session key>|run" or "<session key>|shell"
const KEEP = 512 * 1024, IDLE = 5 * 60_000;
const SHELL = process.env.SHELL || "/bin/zsh";

// ---------- screen modes, and full clears ----------
// A mode is "?<n>" (DEC private: 1049 the alternate screen, 25 the cursor, 1000… the mouse, 2004 bracketed paste) or
// "kp" (the keypad, ESC = / ESC >). As a terminal starts, all are off but the cursor (25) and line wrap (7).
const ON_FIRST = new Set(["?25", "?7"]);
const ALT = ["?1049", "?1047", "?47"];
const SEQ = /\x1b\[\?([\d;]+)([hl])|\x1b([=>])|\x1b\[2J|\x1b\[(?:1;1)?H\x1b\[0?J/g;
const altOn = (m: Map<string, boolean>) => ALT.some((k) => m.get(k));
/** what a chunk changes (in order), and whether it clears the alternate screen whole; `cur` is moved along */
function scan(p: Play, b: Uint8Array): { modes: [string, boolean][]; clears: boolean } {
  // (latin1: one char a byte, so an escape reads the same whatever the bytes around it; one cut at a chunk's end
  // is carried to the next)
  const text = p.carry + Buffer.from(b).toString("latin1");
  const tail = /\x1b(?:\[[\d;?]*)?$/.exec(text.slice(-24));
  p.carry = tail ? tail[0] : "";
  const modes: [string, boolean][] = [];
  let clears = false;
  for (const m of text.matchAll(SEQ)) {
    if (m[1]) for (const n of m[1].split(";")) {
      const k = "?" + n, on = m[2] === "h";
      modes.push([k, on]); p.cur.set(k, on);
      if (on && ALT.includes(k)) clears = true;                  // (entering it starts a clean screen)
    } else if (m[3]) { modes.push(["kp", m[3] === "="]); p.cur.set("kp", m[3] === "="); }
    else if (altOn(p.cur)) clears = true;
  }
  return { modes, clears };
}
/** the modes to say before the kept part: those it starts in that a new terminal doesn't */
function preface(p: Play): Uint8Array {
  let out = "";
  for (const [k, on] of p.base) {
    if (on === ON_FIRST.has(k)) continue;
    out += k === "kp" ? (on ? "\x1b=" : "\x1b>") : `\x1b[${k}${on ? "h" : "l"}`;
  }
  return new TextEncoder().encode(out);
}
function drop(p: Play) {
  const c = p.buf.shift()!;
  p.size -= c.b.length;
  for (const [k, on] of c.modes) p.base.set(k, on);
}

/** what plays now, for the room: by play id, whether something watches it */
export const playing = () => [...plays.entries()].map(([id, p]) => ({ id, watched: p.socks.size > 0, cmd: p.cmd }));

function start(id: string, cmd: string | null, cwd: string, cols: number, rows: number): Play {
  const p: Play = { proc: null, buf: [], size: 0, base: new Map(), cur: new Map(), carry: "", socks: new Set(), timer: null, cmd, cols, rows };
  const env: Record<string, string | undefined> = { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" };
  delete env.CLAUDE_CODE_OAUTH_TOKEN; delete env.WOHN_PORT;          // (not the room's own)
  p.proc = Bun.spawn(cmd ? [SHELL, "-lc", cmd] : [SHELL, "-l"], {
    cwd, env,
    terminal: {
      cols, rows,
      data(_t: any, bytes: Uint8Array) {
        const b = bytes.slice();
        const { modes, clears } = scan(p, b);
        // (the alternate screen cleared whole: what came before it shows nowhere now)
        if (clears) while (p.buf.length) drop(p);
        p.buf.push({ b, modes }); p.size += b.length;
        while (p.size > KEEP && p.buf.length > 1) drop(p);
        for (const ws of p.socks) ws.sendBinary(b);
      },
    },
  } as any);
  p.proc.exited.then((code: number) => {
    if (plays.get(id) === p) plays.delete(id);
    if (p.timer) clearTimeout(p.timer);
    for (const ws of p.socks) { try { ws.send(JSON.stringify({ type: "exit", code })); ws.close(1000, "ended"); } catch {} }
  });
  plays.set(id, p);
  return p;
}
function stop(id: string) {
  const p = plays.get(id);
  if (!p) return;
  plays.delete(id);
  try { p.proc.terminal?.close(); } catch {}
  try { p.proc.kill("SIGHUP"); } catch {}
  setTimeout(() => { try { p.proc.kill("SIGKILL"); } catch {} }, 3000);
}
function resize(p: Play, cols: number, rows: number) {
  p.cols = cols; p.rows = rows;
  try { p.proc.terminal?.resize(cols, rows); } catch {}
}

export function playOpen(ws: ServerWebSocket<PlayWs>) {
  const d = ws.data;
  let p = plays.get(d.id);
  // (another command now than the one playing: that one goes, this one starts)
  if (p && p.cmd !== d.cmd) { stop(d.id); p = undefined; }
  const fresh = !p;
  if (!p) p = start(d.id, d.cmd, d.cwd, d.cols, d.rows);
  if (p.timer) { clearTimeout(p.timer); p.timer = null; }
  p.socks.add(ws);
  ws.send(JSON.stringify({ type: "hello", fresh, cmd: d.cmd }));
  if (!fresh) {
    const pre = preface(p);
    if (pre.length) ws.sendBinary(pre);
    for (const c of p.buf) ws.sendBinary(c.b);
    // (the size nudged: a full-screen program draws itself again, at this window's size)
    // (to the size the page says last: it sends its own as it opens, FUN-241)
    resize(p, d.cols, Math.max(2, d.rows - 1));
    setTimeout(() => resize(p!, d.cols, d.rows), 80);
  }
}
export function playMessage(ws: ServerWebSocket<PlayWs>, msg: string | Buffer) {
  const d = ws.data, p = plays.get(d.id);
  if (typeof msg === "string") {
    let m: any; try { m = JSON.parse(msg); } catch { return; }
    if (m.type === "restart") {
      stop(d.id);
      const q = start(d.id, d.cmd, d.cwd, p?.cols ?? d.cols, p?.rows ?? d.rows);
      q.socks.add(ws);
      ws.send(JSON.stringify({ type: "hello", fresh: true, cmd: d.cmd }));
      return;
    }
    if (m.cols > 0 && m.rows > 0) { d.cols = Math.min(500, m.cols); d.rows = Math.min(300, m.rows); if (p) resize(p, d.cols, d.rows); }
    return;
  }
  try { p?.proc.terminal?.write(msg); } catch {}
}
export function playClose(ws: ServerWebSocket<PlayWs>) {
  const d = ws.data, p = plays.get(d.id);
  if (!p) return;
  p.socks.delete(ws);
  if (!p.socks.size) p.timer = setTimeout(() => stop(d.id), IDLE);
}
