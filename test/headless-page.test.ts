// wohn page's headless page (FUN-300): it goes by the Chrome that holds its profile folder, whatever its process id; one
// page at a time; one that closes early is said, with why. A stand-in Chrome (it keeps its arguments in its command line,
// as Chrome does, and stays until it's ended) and a stand-in room: no real Chrome, no real room.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, realpathSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";

const tmp = realpathSync(mkdtempSync(`${tmpdir()}/wohn-page-test-`));
const room = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (r) => new URL(r.url).pathname === "/api/view" ? Response.json({ view: null, headless: 0 }) : new Response("", { status: 404 }) });
const chrome = `${tmp}/chrome`, quitter = `${tmp}/quits`;
writeFileSync(chrome, `#!/usr/bin/env bun\nsetInterval(() => {}, 1000);\n`); chmodSync(chrome, 0o755);
writeFileSync(quitter, `#!/usr/bin/env bun\nconsole.error("[1:2:ERROR:gpu] could not make a context for the page");\nsetTimeout(() => process.exit(3), 300);\n`); chmodSync(quitter, 0o755);
const dir = `${tmp}/wohn-page-${room.port}`;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function wohn(args: string[], env: Record<string, string> = {}) {
  const r = Bun.spawnSync(["bun", "bin/wohn", "page", ...args], {
    env: { ...process.env, TMPDIR: tmp, WOHN_PORT: String(room.port), WOHN_CHROME: chrome, WOHN_PAGE_WAIT_MS: "1500", ...env },
  });
  return { out: r.stdout.toString() + r.stderr.toString(), code: r.exitCode };
}
const pidNow = () => Number(readFileSync(`${dir}/pid`, "utf8"));

afterAll(() => { wohn(["stop"]); room.stop(true); });

test("a stale pid file with a Chrome still on the profile: status, a second page and stop all go by that Chrome", async () => {
  const a = wohn([]);
  expect(a.code).toBe(0);
  const first = pidNow();
  expect(alive(first)).toBe(true);
  writeFileSync(`${dir}/pid`, "99999");                  // (Chrome relaunched itself: the pid file names a dead one)
  expect(wohn(["status"]).out).toContain(`a headless page is open (pid ${first}, not the one wohn page last opened`);
  // (a second wohn page: the one open is closed first, so pages don't pile up)
  const b = wohn([]);
  expect(b.out).toContain(`closed the headless page that was open (pid ${first})`);
  expect(alive(first)).toBe(false);
  const second = pidNow();
  expect(second).not.toBe(first);
  expect(alive(second)).toBe(true);
  writeFileSync(`${dir}/pid`, "99999");
  expect(wohn(["stop"]).out).toContain(`closed the headless page (pid ${second})`);
  await Bun.sleep(100);
  expect(alive(second)).toBe(false);
  expect(wohn(["status"]).out.trim()).toBe("no headless page open");
}, 30_000);

test("one that closes early is said at once, with what it said, and status says so later", () => {
  const r = wohn([], { WOHN_CHROME: quitter });
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/the headless page closed by itself after \d+ s \(Chrome exited with code 3\)/);
  expect(r.out).toContain("could not make a context for the page");
  const s = wohn(["status"]).out;
  expect(s).toContain("has closed by itself");
  expect(s).toContain("could not make a context for the page");
}, 30_000);

test("one the room closed (unused) is said as that, not as closing by itself", () => {
  wohn([]);
  const pid = pidNow();
  process.kill(pid, "SIGTERM");
  writeFileSync(`${dir}/closed`, "the room closed it: unused for 120 min\n");
  Bun.sleepSync(200);
  expect(wohn(["status"]).out.trim()).toBe("no headless page open: the room closed it: unused for 120 min");
}, 30_000);

test("nothing but a headless browser on its own profile folder is taken for it", () => {
  // (the same stand-in on another profile, or a helper process of it, is left alone)
  const other = Bun.spawn([chrome, "--headless=new", `--user-data-dir=${dir}/profile-other`], { stdio: ["ignore", "ignore", "ignore"] });
  const helper = Bun.spawn([chrome, "--type=renderer", "--headless=new", `--user-data-dir=${dir}/profile`], { stdio: ["ignore", "ignore", "ignore"] });
  const shown = Bun.spawn([chrome, `--user-data-dir=${dir}/profile`], { stdio: ["ignore", "ignore", "ignore"] });
  Bun.sleepSync(300);
  try {
    expect(wohn(["stop"]).out.trim()).toBe("no headless page open");
    for (const p of [other, helper, shown]) expect(alive(p.pid)).toBe(true);
  } finally { for (const p of [other, helper, shown]) p.kill(); }
}, 30_000);
