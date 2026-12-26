// What's running on the Mac, asked of `ps` and `lsof` without holding the server (FUN-369). Asked with Bun.spawnSync,
// nothing else was served until they ended: at a load of 80 the room didn't answer for 6.5 s, and a message looked
// stuck. Now each is awaited, one at a time, with a time limit, and what it said last is kept meanwhile: the room's
// polls read the kept answer at once (a few seconds old at most), and a fresh one is asked for in the background. What
// acts on the answer (carrying a session on, stopping a process left over) waits for a fresh one, without holding
// anyone else.

/** a program's output, awaited; null if it fails, or doesn't end within `ms` (it's ended then). `anyExit`: what it
 *  wrote counts whatever it exits with (ps -p exits 1 when none of the processes is running) */
export async function output(cmd: string[], ms = 5000, anyExit = false): Promise<string | null> {
  let p: ReturnType<typeof Bun.spawn>;
  try { p = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore", stdin: "ignore" }); } catch { return null; }
  let late = false;
  const timer = setTimeout(() => { late = true; try { p.kill(); } catch {} }, ms);
  try {
    const [text, code] = await Promise.all([new Response(p.stdout as ReadableStream).text(), p.exited]);
    return !late && (code === 0 || anyExit) ? text : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

// ---------- every process: pid, parent, start, command ----------
export interface Proc { pid: number; ppid: number; start: string; started: number; args: string }
const LSTART = /^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/;
export function parsePs(text: string): Proc[] {
  const out: Proc[] = [];
  for (const l of text.split("\n")) {
    const m = LSTART.exec(l);
    if (m) out.push({ pid: Number(m[1]), ppid: Number(m[2]), start: m[3].replace(/\s+/g, " "), started: new Date(m[3]).getTime() || 0, args: m[4].trim() });
  }
  return out;
}
const EVERY_MS = 3000;
let procs: Proc[] = [], procsAt = 0, asking: Promise<Proc[]> | null = null;
/** ask `ps` now (one ask at a time: a second caller waits for the same one); the last list if it fails */
export function freshProcesses(): Promise<Proc[]> {
  return asking ??= (async () => {
    try {
      const t = await output(["ps", "-axo", "pid=,ppid=,lstart=,args="]);
      if (t !== null) { procs = parsePs(t); procsAt = Date.now(); }
      return procs;
    } finally { asking = null; }
  })();
}
/** every process, as `ps` said within the last few seconds: at once, never waiting (a fresh list is asked for in the
 *  background when this one is older than 3 s) */
export function processes(): Proc[] {
  if (Date.now() - procsAt > EVERY_MS && !asking) void freshProcesses();
  return procs;
}
/** a process's start as ps writes it ("Fri Dec 26 09:38:01 2026"), from a fresh list; "" when it isn't running */
export async function startOf(pid: number): Promise<string> {
  return (await freshProcesses()).find((p) => p.pid === pid)?.start ?? "";
}
/** the same, from the list kept (for a process already listed: a start doesn't change) */
export const keptStartOf = (pid: number) => procs.find((p) => p.pid === pid)?.start ?? "";

// ---------- a process's folder (lsof), once for each process: it's kept by its pid and start ----------
const cwds = new Map<string, string | null>();
const toFind: { pid: number; start: string }[] = [];
let finding = false;
/** the folder `p` runs in, if it's known yet; if not, it's looked up in the background (null meanwhile) */
export function cwdOf(p: { pid: number; start: string }): string | null {
  const k = `${p.pid}@${p.start}`;
  if (cwds.has(k)) return cwds.get(k)!;
  if (!toFind.some((x) => x.pid === p.pid && x.start === p.start)) toFind.push(p);
  void findCwds();
  return null;
}
/** the folders asked for, one lsof at a time */
async function findCwds() {
  if (finding) return;
  finding = true;
  try {
    while (toFind.length) {
      const p = toFind.shift()!;
      const t = await output(["lsof", "-a", "-p", String(p.pid), "-d", "cwd", "-Fn"]);
      cwds.set(`${p.pid}@${p.start}`, t?.split("\n").find((x) => x.startsWith("n"))?.slice(1) || null);
    }
    // (those that ended are forgotten)
    if (cwds.size > 200) { const live = new Set(procs.map((p) => `${p.pid}@${p.start}`)); for (const k of cwds.keys()) if (!live.has(k)) cwds.delete(k); }
  } finally { finding = false; }
}
/** a process's folder, waited for (for what acts on it) */
export async function cwdNow(p: { pid: number; start: string }): Promise<string | null> {
  const k = `${p.pid}@${p.start}`;
  if (!cwds.has(k)) { const t = await output(["lsof", "-a", "-p", String(p.pid), "-d", "cwd", "-Fn"]); cwds.set(k, t?.split("\n").find((x) => x.startsWith("n"))?.slice(1) || null); }
  return cwds.get(k)!;
}
