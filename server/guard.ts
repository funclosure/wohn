// Who may talk to the server (FUN-277): one check ahead of every route and every WebSocket upgrade, so no route can be
// reached without it. The server listens on 127.0.0.1 only; this decides which requests that arrive there it serves.
//
// - Host: localhost, 127.0.0.1 or [::1] on Wohn's port (in dev mode also on Vite's); this Mac's Tailscale serve name,
//   for the serve ports that lead to Wohn's port (read from `tailscale serve status --json`, again every minute, so a
//   mapping added later works without a restart; none when tailscale isn't there); and hosts the person allowed with
//   WOHN_HOSTS.
// - Origin, when there is one: one of those exactly (http:// for the loopback names, https:// for the serve ones).
// - Sec-Fetch-Site cross-site or same-site: refused, except a plain visit (a top-level GET of a page, not of /api/).
// - A WebSocket: its Origin must be one of those; one with no Origin comes from a tool on this Mac, not a page.
// - Methods: GET and HEAD read; POST changes, and its body is JSON (application/json), except an upload: a video type.
import { existsSync } from "node:fs";

export interface GuardOptions {
  port: number;                 // (Wohn's own)
  vitePort?: number;            // (dev mode: Vite's, which passes the page's Host and Origin on)
  extra?: string[];             // (WOHN_HOSTS: host or host:port, as the person allowed them)
  tailscale?: string | null;    // (the tailscale command; null: none)
}

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
const TAILSCALE_AT = ["/opt/homebrew/bin/tailscale", "/usr/local/bin/tailscale", "/Applications/Tailscale.app/Contents/MacOS/Tailscale"];
/** the tailscale command on this Mac, if any: its PATH's, else where it's usually installed (launchd gives no PATH) */
export const findTailscale = (): string | null => process.env.WOHN_TAILSCALE ?? Bun.which("tailscale") ?? TAILSCALE_AT.find((p) => existsSync(p)) ?? null;

/** the serve entries ("name:port") whose proxy leads to one of `ports` on this Mac, from `tailscale serve status --json` */
export function serveEntries(status: any, ports: number[]): string[] {
  const out: string[] = [];
  for (const [hostPort, web] of Object.entries<any>(status?.Web ?? {})) {
    const handlers = Object.values<any>(web?.Handlers ?? {});
    const leads = handlers.some((h) => {
      try { const u = new URL(String(h?.Proxy ?? "")); return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) && ports.includes(Number(u.port || 80)); }
      catch { return false; }
    });
    if (leads) out.push(hostPort.toLowerCase());
  }
  return out;
}

export function makeGuard(o: GuardOptions) {
  const ports = [o.port, ...(o.vitePort ? [o.vitePort] : [])];
  let served: string[] = [], readAt = 0, reading: Promise<void> | null = null;
  const tailscale = o.tailscale === undefined ? findTailscale() : o.tailscale;
  async function readServe() {
    if (!tailscale) { served = []; return; }
    try {
      const p = Bun.spawn([tailscale, "serve", "status", "--json"], { stdout: "pipe", stderr: "ignore", stdin: "ignore" });
      const t = setTimeout(() => p.kill(), 4000);
      const text = await new Response(p.stdout).text(); clearTimeout(t);
      served = (await p.exited) === 0 ? serveEntries(JSON.parse(text || "{}"), ports) : [];
    } catch { served = []; }         // (fail closed: no tailnet names)
  }
  /** the serve names, read again once a minute (at most one read at a time) */
  async function fresh() {
    if (Date.now() - readAt > 60_000 && !reading) { readAt = Date.now(); reading = readServe().finally(() => { reading = null; }); }
    if (reading && !served.length) await reading;      // (the first time, wait for it)
  }

  const extraHosts = (o.extra ?? []).map((h) => h.trim().toLowerCase()).filter(Boolean);
  function hostOk(host: string): boolean {
    const h = host.toLowerCase();
    if (LOOPBACK.some((n) => ports.some((p) => h === `${n}:${p}`))) return true;
    // (a serve name: with its serve port, or without one, in case serve passes the name alone)
    for (const e of served) { if (h === e || h === e.replace(/:\d+$/, "") || h === e.replace(/:443$/, "")) return true; }
    return extraHosts.some((x) => h === x || (!x.includes(":") && h.replace(/:\d+$/, "") === x));
  }
  function originOk(origin: string): boolean {
    let u: URL; try { u = new URL(origin); } catch { return false; }
    if (u.pathname !== "/" || u.search || u.username) return false;
    const host = u.host.toLowerCase();
    if (u.protocol === "http:" && LOOPBACK.some((n) => ports.some((p) => host === `${n}:${p}`))) return true;
    if (u.protocol === "https:" && served.some((e) => host === e.replace(/:443$/, "") || host === e)) return true;
    return extraHosts.some((x) => host === x || (!x.includes(":") && u.hostname === x));
  }

  const no = (why: string, status = 403) => Response.json({ error: why }, { status });
  /** null: serve it; else the answer that refuses it */
  return async function guard(req: Request, url: URL): Promise<Response | null> {
    await fresh();
    const host = req.headers.get("host") ?? "";
    if (!hostOk(host)) {
      console.log(`wohn: refused a request for host ${JSON.stringify(host).slice(0, 80)} (${req.method} ${url.pathname}); to allow it: WOHN_HOSTS (docs/first-run.md)`);
      return no(`Wohn doesn't answer for the host "${host.slice(0, 80)}". If it's yours, allow it: WOHN_HOSTS=${host.slice(0, 80)} (see docs/first-run.md).`);
    }
    const origin = req.headers.get("origin");
    if (origin !== null && !originOk(origin)) return no("Wohn answers only its own page.");
    const ws = (req.headers.get("upgrade") ?? "").toLowerCase() === "websocket";
    const site = req.headers.get("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") {
      // (a plain visit: the page, opened from a link elsewhere; never /api/, never an upgrade)
      const visit = !ws && (req.method === "GET" || req.method === "HEAD") && req.headers.get("sec-fetch-mode") === "navigate"
        && req.headers.get("sec-fetch-dest") === "document" && !url.pathname.startsWith("/api/");
      if (!visit) return no("Wohn answers only its own page.");
    }
    if (ws) return req.method === "GET" ? null : no("an upgrade is a GET", 405);
    if (req.method === "GET" || req.method === "HEAD") return null;
    if (req.method !== "POST") return no("GET or POST only", 405);
    const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (url.pathname === "/api/upload") return /^video\//.test(type) ? null : no("a video only", 415);
    // (a recording to write down, FUN-332: sound only)
    if (url.pathname === "/api/hear") return /^audio\//.test(type) ? null : no("a recording only (audio/…)", 415);
    // (a piece of a file going up, FUN-315: its bytes as they are; a type a page elsewhere can't send without asking)
    if (/^\/api\/upload\/[0-9a-f]{24}$/.test(url.pathname)) return type === "application/octet-stream" ? null : no("a piece's bytes only (application/octet-stream)", 415);
    return type === "application/json" ? null : no("send JSON (content-type: application/json)", 415);
  };
}
