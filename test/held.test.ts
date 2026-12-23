// What's said to a sleeper is held until it's up, then typed in once (FUN-299). Before, it was lost without a word if it
// didn't wake, or didn't go in; and a restart lost it too. On a scratch server of its own, never a real room: a stand-in
// `claude` that lists sessions, wakes one (or fails to), and attaches through test/fake-claude.ts.
import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const H = 3600_000, here = import.meta.dir;
afterAll(() => { for (const f of scratches) for (const p of pidsOf(f)) { try { process.kill(p); } catch {} } });
const scratches: string[] = [];
const pidsOf = (d: string) => existsSync(join(d, "pids")) ? readFileSync(join(d, "pids"), "utf8").split("\n").filter(Boolean).map(Number) : [];

/** a scratch room with one session asleep on the desk ("notes", retired an hour ago) */
function scratch(o: { noProjects?: boolean; wakeFails?: boolean; fake?: Record<string, string> } = {}) {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "wohn-held-"))), home = join(d, "room"), cc = join(d, "cc"), work = join(d, "work");
  scratches.push(d);
  for (const x of [home, cc, work, join(d, "home"), join(d, "dist")]) mkdirSync(x, { recursive: true });
  if (!o.noProjects) mkdirSync(join(cc, "projects"), { recursive: true });
  writeFileSync(join(d, "dist", "index.html"), "<!doctype html>");
  const key = crypto.randomUUID(), now = Date.now();
  writeFileSync(join(d, "rows.json"), JSON.stringify([{ sessionId: key, id: "a0000001", name: "notes", cwd: work, kind: "background", startedAt: now - 2 * H, state: "stopped" }]));
  writeFileSync(join(cc, "daemon.log"), `[${new Date(now - H).toISOString()}] [bg] bg retire a0000001: idle-prompt, idle 61m\n`);
  // the stand-in claude: `agents` lists the rows; `--bg -n <name>` starts one (a row with a process of its own), or
  // fails; `attach <id>` is test/fake-claude.ts
  writeFileSync(join(d, "claude"), `#!/usr/bin/env bun
import { readFileSync, writeFileSync, appendFileSync, readdirSync, mkdirSync } from "node:fs";
const d = ${JSON.stringify(d)}, a = process.argv.slice(2);
// (each one started has a file of its own: two started at once don't write over each other)
mkdirSync(d + "/started", { recursive: true });
if (a[0] === "agents") { process.stdout.write(JSON.stringify([...JSON.parse(readFileSync(d + "/rows.json", "utf8")), ...readdirSync(d + "/started").map((f) => JSON.parse(readFileSync(d + "/started/" + f, "utf8")))])); process.exit(0); }
if (a[0] === "attach") { const p = Bun.spawn(["bun", ${JSON.stringify(join(here, "fake-claude.ts"))}, ...a], { stdio: ["inherit", "inherit", "inherit"] }); process.exit(await p.exited); }
if (a[0] === "--bg") {
  ${o.wakeFails ? `console.log("Error: that conversation can't be carried on"); process.exit(1);` : ""}
  const name = a[a.indexOf("-n") + 1];
  const p = Bun.spawn(["sleep", "600"], { stdio: ["ignore", "ignore", "ignore"] }); p.unref();
  appendFileSync(d + "/pids", p.pid + "\\n");
  const id = "b" + Math.random().toString(16).slice(2, 9);
  writeFileSync(d + "/started/" + id + ".json", JSON.stringify({ sessionId: crypto.randomUUID(), id, pid: p.pid, name, cwd: process.cwd(), kind: "background", status: "idle", startedAt: Date.now() }));
  console.log("started " + name); process.exit(0);
}
process.exit(0);
`);
  chmodSync(join(d, "claude"), 0o755);
  writeFileSync(join(home, "state.json"), JSON.stringify({ placed: { [key]: { x: 0.2, z: 0.1, r: 0 } }, sleepFrom: now - 30 * 24 * H }));
  return { d, home, key, work, line: `notes\u0000${work}`, submitted: () => existsSync(join(d, "submitted")) ? readFileSync(join(d, "submitted"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [],
    state: () => JSON.parse(readFileSync(join(home, "state.json"), "utf8")), env: o.fake ?? {} };
}
type Scratch = ReturnType<typeof scratch>;
/** its server, while `f` runs */
async function serve<T>(sc: Scratch, f: (api: (p: string, body?: unknown) => Promise<any>) => Promise<T>): Promise<T> {
  const port = 5300 + Math.floor(Math.random() * 600), d = sc.d;
  const proc = Bun.spawn(["bun", "run", join(here, "../server/main.ts")], {
    env: { ...process.env, HOME: join(d, "home"), WOHN_HOME: sc.home, WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: join(d, "cc"), CODEX_HOME: join(d, "codex"),
      PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: join(d, "claude"), WOHN_REX_BIN: "/usr/bin/false", WOHN_HERDR_BIN: "/usr/bin/false",
      WOHN_DIST: join(d, "dist"), WOHN_PORT: String(port), USER: "you", WOHN_DRAW_MS: "2500", WOHN_SHOW_MS: "3000", WOHN_TAKE_MS: "3000",
      FAKE_SCREEN: join(here, "fixtures/claude/screens/none.txt"), FAKE_SUBMITTED: join(d, "submitted"), ...sc.env },
    stdout: Bun.file(join(d, "server.log")), stderr: Bun.file(join(d, "server.err")),
  });
  const api = (p: string, body?: unknown) => fetch(`http://127.0.0.1:${port}/api/${p}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, ...((await r.json().catch(() => ({}))) as Record<string, unknown>) }) as any);
  try {
    for (const t0 = Date.now(); Date.now() - t0 < 30_000; await Bun.sleep(400)) {
      const r = await api("room").catch(() => null);
      if (r?.sessions?.some((s: any) => s.name === "notes")) break;
    }
    return await f(api);
  } finally { proc.kill(); await proc.exited; }
}
/** the room's held lines, once `ok` says so (or after `ms`) */
async function heldWhen(api: (p: string) => Promise<any>, ok: (h: any[]) => boolean, ms = 40_000) {
  let h: any[] = [];
  for (const t0 = Date.now(); Date.now() - t0 < ms; await Bun.sleep(400)) { h = (await api("room")).held ?? []; if (ok(h)) break; }
  return h;
}
const sleeper = async (api: (p: string) => Promise<any>) => (await api("room")).sessions.find((s: any) => s.name === "notes");

test("a wake that fails: held, then not sent, with why; Try again, and taken back", async () => {
  const sc = scratch({ wakeFails: true });
  await serve(sc, async (api) => {
    const s = await sleeper(api);
    expect(s.status).toBe("asleep");
    const r = await api("say", { key: s.key, text: "while you slept" });
    expect(r.how).toBe("held");
    const h = await heldWhen(api, (h) => h[0]?.state === "failed");
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ id: r.held, text: "while you slept", state: "failed" });
    expect(h[0].why).toMatch(/didn't wake.*can't be carried on/);
    expect(sc.state().held[0].text).toBe("while you slept");          // (kept in the room's state)
    expect((await api("held", { id: r.held, op: "retry" })).ok).toBe(true);
    expect((await heldWhen(api, (h) => h[0]?.state === "failed")).length).toBe(1);   // (fails again: said again)
    expect((await api("held", { id: r.held, op: "drop" })).ok).toBe(true);
    expect((await api("room")).held).toBeUndefined();
  });
  expect(sc.submitted()).toEqual([]);
}, 90_000);

test("a wake that throws: not sent, with why, the server still up", async () => {
  const sc = scratch({ noProjects: true });
  await serve(sc, async (api) => {
    const s = await sleeper(api);
    const r = await api("say", { key: s.key, text: "into the void" });
    expect(r.how).toBe("held");
    const h = await heldWhen(api, (h) => h[0]?.state === "failed");
    expect(h[0]?.why).toMatch(/didn't wake/i);
    expect((await api("room")).sessions.length).toBeGreaterThan(0);   // (still answering)
  });
}, 90_000);

test("it wakes, but the line doesn't go in: not sent, with why, and not typed again by itself", async () => {
  const sc = scratch({ fake: { FAKE_NEVER: "1" } });
  await serve(sc, async (api) => {
    const s = await sleeper(api);
    const r = await api("say", { key: s.key, text: "after you woke" });
    expect(r.how).toBe("held");
    const h = await heldWhen(api, (h) => h[0]?.state === "failed", 60_000);
    expect(h[0]).toMatchObject({ id: r.held, text: "after you woke", state: "failed" });
    expect(h[0].why).toMatch(/couldn't reach it/);
    await Bun.sleep(3500);                                              // (two rounds of the room's loop, every 1.5 s)
    expect((await api("room")).held?.[0]?.state).toBe("failed");      // (still: never tried again by itself)
  });
  expect(sc.submitted()).toEqual([]);
}, 120_000);

test("a restart while words are held: they go in once it's up, once; one that was going in isn't sent again", async () => {
  const sc = scratch();
  const st = sc.state();
  st.held = [
    { id: "hgoing", key: sc.key, line: sc.line, text: "was going in", pics: [], at: Date.now() - 60_000, state: "going" },
    { id: "hheld", key: sc.key, line: sc.line, text: "still held", pics: [], at: Date.now() - 30_000, state: "held" },
  ];
  writeFileSync(join(sc.home, "state.json"), JSON.stringify(st));
  await serve(sc, async (api) => {
    const h = await heldWhen(api, (h) => !h.some((x) => x.id === "hheld"), 60_000);
    expect(h.map((x) => x.id)).toEqual(["hgoing"]);
    expect(h[0].state).toBe("failed");
    expect(h[0].why).toMatch(/restarted/);
  });
  expect(sc.submitted()).toEqual(["still held"]);
  // (and once more: nothing typed twice)
  await serve(sc, async (api) => { await Bun.sleep(3500); expect((await api("room")).held?.map((x: any) => x.id)).toEqual(["hgoing"]); });
  expect(sc.submitted()).toEqual(["still held"]);
}, 150_000);
