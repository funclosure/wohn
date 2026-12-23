// Wohn as an app (FUN-310, docs/59): the manifest and its icons are in the page's build, and the server sends the
// manifest as one, a file that isn't there as missing (not the page, which a browser took for an icon), and any other
// address as the page. On a scratch server of its own, over a made-up build; never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PUBLIC = join(import.meta.dir, "../web/public");

test("the manifest: Wohn, standalone at /, in the room's paper, with its three icons there", () => {
  const m = JSON.parse(readFileSync(join(PUBLIC, "manifest.webmanifest"), "utf8"));
  expect(m).toMatchObject({ id: "/", name: "Wohn", start_url: "/", scope: "/", display: "standalone", background_color: "#efe6d6", theme_color: "#efe6d6" });
  expect(m.icons.map((i: any) => `${i.sizes} ${i.purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  for (const i of m.icons) {
    const png = readFileSync(join(PUBLIC, i.src));
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];             // (a PNG's own size, from its header)
    expect(`${w}x${h}`).toBe(i.sizes);
  }
  const html = readFileSync(join(import.meta.dir, "../web/index.html"), "utf8");
  expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest">');
  expect(html).toContain('<meta name="theme-color"');
});

test("on a scratch server: the manifest as a manifest, a missing file missing, any other address the page", async () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-app-")), dist = join(d, "dist");
  for (const x of [join(d, "room"), join(d, "cc"), join(d, "home"), dist]) mkdirSync(x, { recursive: true });
  writeFileSync(join(dist, "index.html"), "<!doctype html><title>the page</title>");
  writeFileSync(join(dist, "manifest.webmanifest"), readFileSync(join(PUBLIC, "manifest.webmanifest")));
  writeFileSync(join(dist, "icon-192.png"), readFileSync(join(PUBLIC, "icon-192.png")));
  const port = 5300 + Math.floor(Math.random() * 600);
  const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "../server/main.ts")], {
    env: { ...process.env, HOME: join(d, "home"), WOHN_HOME: join(d, "room"), WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: join(d, "cc"),
      CODEX_HOME: join(d, "codex"), PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: "/usr/bin/false",
      WOHN_REX_BIN: "/usr/bin/false", WOHN_HERDR_BIN: "/usr/bin/false", WOHN_DIST: dist, WOHN_PORT: String(port), USER: "you" },
    stdout: "ignore", stderr: "ignore",
  });
  try {
    const at = (p: string) => fetch(`http://127.0.0.1:${port}${p}`);
    for (const t0 = Date.now(); Date.now() - t0 < 30_000 && !(await at("/").then((r) => r.ok, () => false));) await Bun.sleep(300);
    const m = await at("/manifest.webmanifest");
    expect(m.status).toBe(200);
    expect(m.headers.get("content-type")).toBe("application/manifest+json");
    expect(((await m.json()) as { name: string }).name).toBe("Wohn");
    const icon = await at("/icon-192.png");
    expect([icon.status, icon.headers.get("content-type")]).toEqual([200, "image/png"]);
    for (const p of ["/manifest.json", "/icon-1024.png", "/assets/main-gone.js"]) expect((await at(p)).status).toBe(404);
    for (const p of ["/", "/some/room/address"]) {
      const r = await at(p);
      expect([r.status, await r.text()]).toEqual([200, "<!doctype html><title>the page</title>"]);
    }
  } finally { proc.kill(); await proc.exited; }
}, 60_000);
