// Who may talk to the server (FUN-277, server/guard.ts), on a scratch server of its own: the guard ahead of every
// request, as in server/main.ts, a made-up tailscale that lists this Mac's serve names, and two stand-ins for Tailscale
// serve in front of it, one that keeps the Host and one that rewrites it to 127.0.0.1:<port>, both passing Origin on.
// Requests are written by hand, so each header is exactly what's tested.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeGuard, serveEntries } from "../server/guard.ts";

const NAME = "box.tailnet.example";
let port = 0, keepPort = 0, rewritePort = 0;
let server: ReturnType<typeof Bun.serve>;
const proxies: { stop(): void }[] = [];

/** a stand-in for Tailscale serve: bytes passed through both ways; `rewrite`, the Host line of each request changed */
function tcpProxy(to: number, rewrite?: string) {
  return Bun.listen<{ up?: Awaited<ReturnType<typeof Bun.connect>>; held: Buffer[] }>({
    hostname: "127.0.0.1", port: 0,
    socket: {
      open(down) {
        down.data = { held: [] };
        void Bun.connect({ hostname: "127.0.0.1", port: to, socket: {
          data(_u, b) { down.write(b); }, close() { down.end(); },
        } }).then((up) => { down.data.up = up; for (const b of down.data.held) up.write(b); down.data.held = []; });
      },
      data(down, b) {
        const out = rewrite ? Buffer.from(b.toString("latin1").replace(/^Host: .*$/im, `Host: ${rewrite}`), "latin1") : b;
        if (down.data.up) down.data.up.write(out); else down.data.held.push(out);
      },
      close(down) { down.data.up?.end(); },
    },
  });
}

/** a request as written, to a port; its status code */
async function ask(to: number, head: Record<string, string>, { method = "GET", path = "/api/room", body = "" } = {}): Promise<number> {
  const lines = [`${method} ${path} HTTP/1.1`, ...Object.entries(head).map(([k, v]) => `${k}: ${v}`), `Content-Length: ${Buffer.byteLength(body)}`, "Connection: close", "", body];
  return await new Promise<number>((done) => {
    let got = "";
    void Bun.connect({ hostname: "127.0.0.1", port: to, socket: {
      open(s) { s.write(lines.join("\r\n")); },
      data(s, b) { got += b.toString(); const m = /^HTTP\/1\.1 (\d{3})/.exec(got); if (m) { done(Number(m[1])); s.end(); } },
      close() { done(Number(/^HTTP\/1\.1 (\d{3})/.exec(got)?.[1] ?? 0)); },
    } });
  });
}
const ws = { Upgrade: "websocket", Connection: "Upgrade", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==" };

beforeAll(async () => {
  const bin = mkdtempSync(join(tmpdir(), "wohn-guard-"));
  server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(req, srv) {
      const url = new URL(req.url);
      const refused = await guard(req, url);
      if (refused) return refused;
      if (url.pathname === "/api/events") return srv.upgrade(req, { data: undefined }) ? undefined : new Response("no", { status: 400 });
      return new Response("ok");
    },
    websocket: { message() {} },
  });
  port = server.port!;
  // (the made-up tailscale: one serve port leads to this server, another to some other app on this Mac)
  writeFileSync(join(bin, "tailscale"), `#!/bin/sh\ncat <<'EOF'\n${JSON.stringify({ Web: {
    [`${NAME}:9444`]: { Handlers: { "/": { Proxy: `http://127.0.0.1:${port}` } } },
    [`${NAME}:443`]: { Handlers: { "/": { Proxy: "http://127.0.0.1:8787" } } },
  } })}\nEOF\n`);
  chmodSync(join(bin, "tailscale"), 0o755);
  guard = makeGuard({ port, tailscale: join(bin, "tailscale") });
  const keep = tcpProxy(port), re = tcpProxy(port, `127.0.0.1:${port}`);
  keepPort = keep.port; rewritePort = re.port; proxies.push(keep, re);
});
afterAll(() => { server?.stop(true); for (const p of proxies) p.stop(); });
let guard: ReturnType<typeof makeGuard>;

const local = () => ({ Host: `127.0.0.1:${port}` });
const page = () => ({ Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}` });
const tail = { Host: `${NAME}:9444`, Origin: `https://${NAME}:9444` };
const json = { "Content-Type": "application/json" };

test("serve entries: only the ones that lead to Wohn's port", () => {
  expect(serveEntries({ Web: {
    "a.tailnet.example:8444": { Handlers: { "/": { Proxy: "http://127.0.0.1:5180" } } },
    "a.tailnet.example:7443": { Handlers: { "/": { Proxy: "http://localhost:5173" } } },
    "a.tailnet.example:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:8787" } } },
  } }, [5180])).toEqual(["a.tailnet.example:8444"]);
  expect(serveEntries({}, [5180])).toEqual([]);
  expect(serveEntries(null, [5180])).toEqual([]);
});

test("the wohn command (no Origin), and the page on localhost, 127.0.0.1 and [::1]", async () => {
  expect(await ask(port, local())).toBe(200);
  expect(await ask(port, { ...local(), ...json }, { method: "POST", body: "{}" })).toBe(200);
  for (const h of ["localhost", "127.0.0.1", "[::1]"]) {
    expect(await ask(port, { Host: `${h}:${port}`, Origin: `http://${h}:${port}`, "Sec-Fetch-Site": "same-origin" })).toBe(200);
  }
});

test("a foreign Origin or Host is refused, a foreign port too", async () => {
  expect(await ask(port, { ...local(), Origin: "https://elsewhere.example" })).toBe(403);
  expect(await ask(port, { ...local(), Origin: "https://elsewhere.example", ...json }, { method: "POST", body: "{}" })).toBe(403);
  expect(await ask(port, { ...local(), Origin: "null" })).toBe(403);
  expect(await ask(port, { Host: "elsewhere.example" })).toBe(403);
  expect(await ask(port, { Host: `elsewhere.example:${port}` })).toBe(403);
  expect(await ask(port, { Host: "127.0.0.1:1" })).toBe(403);
  expect(await ask(port, { ...local(), Origin: "http://127.0.0.1:1" })).toBe(403);
});

test("through serve: the page, its calls and its WebSocket work, whether serve keeps the Host or rewrites it", async () => {
  for (const via of [keepPort, rewritePort]) {
    expect(await ask(via, { ...tail, "Sec-Fetch-Site": "none" }, { path: "/" })).toBe(200);
    expect(await ask(via, { ...tail, "Sec-Fetch-Site": "same-origin" })).toBe(200);
    expect(await ask(via, { ...tail, ...json, "Sec-Fetch-Site": "same-origin" }, { method: "POST", body: "{}" })).toBe(200);
    expect(await ask(via, { ...tail, ...ws }, { path: "/api/events" })).toBe(101);
  }
  expect(await ask(port, { Host: NAME, Origin: `https://${NAME}:9444` })).toBe(200);        // (the name without its port)
});

test("through serve: a page served on another port of the same name is refused, its WebSocket too", async () => {
  for (const via of [keepPort, rewritePort]) {
    expect(await ask(via, { ...tail, Origin: `https://${NAME}` })).toBe(403);
    expect(await ask(via, { ...tail, Origin: `https://${NAME}:8443` })).toBe(403);
    expect(await ask(via, { ...tail, Origin: `https://${NAME}`, ...ws }, { path: "/api/events" })).toBe(403);
    expect(await ask(via, { ...tail, Origin: "https://elsewhere.example", ...ws }, { path: "/api/events" })).toBe(403);
  }
});

test("each WebSocket: its Origin must be the page's; none at all is a tool on this Mac", async () => {
  expect(await ask(port, { ...page(), ...ws }, { path: "/api/events" })).toBe(101);
  expect(await ask(port, { ...local(), ...ws }, { path: "/api/events" })).toBe(101);
  for (const path of ["/api/events", "/api/pty?key=x", "/api/play?key=x&mode=shell", "/api/ink/events"])
    expect(await ask(port, { ...local(), Origin: "https://elsewhere.example", ...ws }, { path })).toBe(403);
});

test("a change needs POST and JSON: text/plain and form posts are refused; an upload takes a video only", async () => {
  expect(await ask(port, { ...page(), "Content-Type": "text/plain" }, { method: "POST", body: "{}" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "application/x-www-form-urlencoded" }, { method: "POST", body: "a=1" })).toBe(415);
  expect(await ask(port, page(), { method: "POST", body: "{}" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "application/json; charset=utf-8" }, { method: "POST", body: "{}" })).toBe(200);
  expect(await ask(port, { ...page(), "Content-Type": "text/plain" }, { method: "POST", path: "/api/upload", body: "x" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "video/mp4" }, { method: "POST", path: "/api/upload", body: "x" })).toBe(200);
  // (a piece of a file going up, FUN-315: its bytes as they are, only at a piece's own address; a form post can't send it)
  const piece = "/api/upload/0123456789abcdef01234567?piece=0";
  expect(await ask(port, { ...page(), "Content-Type": "application/octet-stream" }, { method: "POST", path: piece, body: "x" })).toBe(200);
  expect(await ask(port, { ...page(), "Content-Type": "text/plain" }, { method: "POST", path: piece, body: "x" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "application/octet-stream" }, { method: "POST", path: "/api/say", body: "x" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "application/octet-stream" }, { method: "POST", path: "/api/upload/../say", body: "x" })).toBe(415);
  // (a recording to write down, FUN-332: sound only, from the room's own page)
  expect(await ask(port, { ...page(), "Content-Type": "audio/mp4" }, { method: "POST", path: "/api/hear", body: "x" })).toBe(200);
  expect(await ask(port, { ...page(), "Content-Type": "application/json" }, { method: "POST", path: "/api/hear", body: "{}" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "text/plain" }, { method: "POST", path: "/api/hear", body: "x" })).toBe(415);
  expect(await ask(port, { ...page(), "Content-Type": "audio/mp4" }, { method: "POST", path: "/api/say", body: "x" })).toBe(415);
  expect(await ask(port, page(), { method: "DELETE" })).toBe(405);
  expect(await ask(port, page(), { method: "PUT", body: "{}" })).toBe(405);
});

test("from another site: a plain visit to the page opens it; anything else is refused", async () => {
  const visit = { "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" };
  expect(await ask(port, { ...local(), ...visit }, { path: "/" })).toBe(200);
  expect(await ask(port, { ...local(), ...visit })).toBe(403);                                // (/api/, even as a visit)
  expect(await ask(port, { ...local(), ...visit, "Sec-Fetch-Site": "same-site" }, { path: "/api/room" })).toBe(403);
  expect(await ask(port, { ...local(), "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "image" }, { path: "/" })).toBe(403);
  expect(await ask(port, { ...local(), ...visit, ...json }, { method: "POST", path: "/", body: "{}" })).toBe(403);
});

test("dev mode: the page through Vite (its Host and Origin on Vite's port) only with --dev", async () => {
  const devGuard = makeGuard({ port: 5180, vitePort: 5173, tailscale: null });
  const plain = makeGuard({ port: 5180, tailscale: null });
  const req = () => new Request("http://127.0.0.1:5180/api/room", { headers: { host: "localhost:5173", origin: "http://localhost:5173" } });
  expect(await devGuard(req(), new URL("http://127.0.0.1:5180/api/room"))).toBeNull();
  expect((await plain(req(), new URL("http://127.0.0.1:5180/api/room")))?.status).toBe(403);
});

test("no tailscale: no tailnet names (closed), and a host the person allowed", async () => {
  const g = makeGuard({ port: 5180, tailscale: null, extra: ["wohn.lan:8080"] });
  const at = (host: string, origin?: string) => g(new Request("http://127.0.0.1:5180/", { headers: { host, ...(origin ? { origin } : {}) } }), new URL("http://127.0.0.1:5180/"));
  expect((await at(`${NAME}:9444`))?.status).toBe(403);
  expect(await at("wohn.lan:8080", "http://wohn.lan:8080")).toBeNull();
  expect((await at("wohn.lan:9090"))?.status).toBe(403);
});
