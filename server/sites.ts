// The sites a session or a shelf project hosts (FUN-222: "the hosted site should be accesible from here", as in
// an earlier hub app). Found, not configured: what `tailscale serve` puts on the tailnet (its https port → a local port), and any
// page served on this Mac; each local port's listener, and the folder it runs in. A session or a project owns a site
// when one folder is inside the other (a server run from the project's app/, a session in one of its worktrees).
// The tailnet address first, as sites are reached that way from a phone; else localhost (the page shows that only on this
// Mac). Looked again every minute, in the background.
import { homedir } from "node:os";

export interface Site { url: string; port: number; cwd: string; tailnet: boolean }
let sites: Site[] = [], at = 0, running = false;

const HOME = homedir();
/** deep enough to mean a project: three folders under home at least (~/Workspace/Projects/wayside), never home itself */
const deep = (p: string) => p.startsWith(HOME + "/") && p.slice(HOME.length + 1).split("/").filter(Boolean).length >= 3;
const within = (a: string, b: string) => a === b || a.startsWith(b.replace(/\/$/, "") + "/");

async function run(cmd: string[], ms = 4000): Promise<string> {
  try {
    const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore" });
    const t = setTimeout(() => p.kill(), ms);
    const out = await new Response(p.stdout).text();
    clearTimeout(t);
    return out;
  } catch { return ""; }
}
const TAILSCALE = ["tailscale", "/opt/homebrew/bin/tailscale", "/usr/local/bin/tailscale", "/Applications/Tailscale.app/Contents/MacOS/Tailscale"];

/** local port → its https address on the tailnet */
async function served(): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  for (const bin of TAILSCALE) {
    const txt = await run([bin, "serve", "status", "--json"]);
    if (!txt.trim()) continue;
    try {
      const j = JSON.parse(txt);
      for (const [hostPort, w] of Object.entries<any>(j.Web ?? {})) {
        const proxy = String(w?.Handlers?.["/"]?.Proxy ?? "");
        const m = proxy.match(/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\/?$/);
        if (!m) continue;
        const [host, port] = hostPort.split(":");
        out.set(Number(m[1]), port === "443" ? `https://${host}` : `https://${host}:${port}`);
      }
    } catch {}
    break;
  }
  return out;
}

/** what listens on this Mac, each port with its process and that process's folder */
async function listeners(): Promise<{ port: number; pid: number; cmd: string; host: string; cwd: string }[]> {
  const raw = await run(["/usr/sbin/lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"]);
  const found: { port: number; pid: number; cmd: string; host: string }[] = [];
  let pid = 0, cmd = "";
  for (const line of raw.split("\n")) {
    if (line[0] === "p") pid = Number(line.slice(1));
    else if (line[0] === "c") cmd = line.slice(1);
    else if (line[0] === "n") {
      const m = line.slice(1).match(/^(.*):(\d+)$/);
      if (m && !found.some((x) => x.port === Number(m[2]))) found.push({ port: Number(m[2]), pid, cmd, host: m[1] });
    }
  }
  const pids = [...new Set(found.map((x) => x.pid))];
  if (!pids.length) return [];
  const cwdRaw = await run(["/usr/sbin/lsof", "-a", "-d", "cwd", "-p", pids.join(","), "-Fpn"]);
  const cwds = new Map<number, string>();
  for (const line of cwdRaw.split("\n")) {
    if (line[0] === "p") pid = Number(line.slice(1));
    else if (line[0] === "n") cwds.set(pid, line.slice(1));
  }
  return found.map((x) => ({ ...x, cwd: cwds.get(x.pid) ?? "" })).filter((x) => x.cwd);
}

/** a page, to a browser: a quick GET of / answers with HTML */
async function isPage(host: string, port: number): Promise<boolean> {
  const h = host === "*" || host === "0.0.0.0" || host === "127.0.0.1" ? "127.0.0.1" : host === "[::]" || host === "[::1]" ? "[::1]" : null;
  if (!h) return false;
  try {
    const r = await fetch(`http://${h}:${port}/`, { signal: AbortSignal.timeout(1200), redirect: "manual" });
    await r.body?.cancel();
    return /html/i.test(r.headers.get("content-type") ?? "") || (r.status >= 300 && r.status < 400);
  } catch { return false; }
}

/** look again, at most once a minute; onChange when what was found changed */
export async function stepSites(onChange: () => void) {
  if (running || Date.now() - at < 60_000) return;
  running = true; at = Date.now();
  try {
    const [tail, ls] = await Promise.all([served(), listeners()]);
    const next: Site[] = [];
    for (const l of ls) {
      if (!deep(l.cwd)) continue;
      const url = tail.get(l.port);
      if (url) { next.push({ url, port: l.port, cwd: l.cwd, tailnet: true }); continue; }
      // (not served on the tailnet: only what a browser would open, not Claude Code's own ports, an inspector, or a
      // tool's ports picked at random high up)
      if (l.port >= 49152 || /^\d+\.\d+\.\d+$/.test(l.cmd) || /^claude$/i.test(l.cmd)) continue;
      if (await isPage(l.host, l.port)) next.push({ url: `http://localhost:${l.port}`, port: l.port, cwd: l.cwd, tailnet: false });
    }
    next.sort((a, b) => Number(b.tailnet) - Number(a.tailnet) || a.port - b.port);
    if (JSON.stringify(next) !== JSON.stringify(sites)) { sites = next; onChange(); }
  } finally { running = false; }
}

/** a folder's sites, the tailnet's first (addresses only) */
export function sitesFor(folder: string | undefined): string[] {
  if (!folder || !deep(folder)) return [];
  return sites.filter((s) => within(s.cwd, folder) || within(folder, s.cwd)).map((s) => s.url);
}
