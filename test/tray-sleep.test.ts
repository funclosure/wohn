// A session Claude Code retired stays in the room, asleep, wherever it was ("tray-sleep", server/sleepers.ts): the rule
// on its own, then on a scratch server of its own (a stand-in `claude` that lists ended sessions, a made-up daemon.log
// that says which it retired), never a real room.
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { keepsAsleep, TRAY_SLEEP_MS, FIRST_LOOK_BACK_MS } from "../server/sleepers.ts";

const H = 3600_000, D = 24 * H;

test("the rule: kept where it was; in the tray for a week; nothing from before the first start's look back", () => {
  const now = Date.now(), base = { placed: false, main: false, arriving: false, asking: false, retiredAt: now - H, sleepFrom: now - 30 * D, now };
  expect(keepsAsleep(base)).toBe(true);                                             // in the tray, an hour ago
  expect(keepsAsleep({ ...base, retiredAt: now - TRAY_SLEEP_MS - H })).toBe(false);  // in the tray, over a week ago
  for (const k of ["placed", "main", "arriving", "asking"] as const)                 // these, however long ago
    expect(keepsAsleep({ ...base, [k]: true, retiredAt: now - 40 * D })).toBe(true);
  expect(keepsAsleep({ ...base, sleepFrom: now - FIRST_LOOK_BACK_MS, retiredAt: now - 20 * H })).toBe(false);
  expect(keepsAsleep({ ...base, sleepFrom: now - FIRST_LOOK_BACK_MS, retiredAt: now - 3 * H })).toBe(true);
});

/** a scratch server over these ended sessions (and the ones Claude Code retired), with this state.json; the room it shows */
async function roomOf(rows: { name: string; id: string; key: string; retired?: number }[], state: Record<string, unknown> | null) {
  const d = mkdtempSync(join(tmpdir(), "wohn-traysleep-")), home = join(d, "room"), cc = join(d, "cc"), work = join(d, "work");
  for (const x of [home, cc, work, join(d, "home"), join(d, "dist")]) mkdirSync(x, { recursive: true });
  writeFileSync(join(d, "dist", "index.html"), "<!doctype html>");
  const now = Date.now();
  writeFileSync(join(d, "rows.json"), JSON.stringify(rows.map((r) => ({ sessionId: r.key, id: r.id, name: r.name, cwd: work, kind: "background", startedAt: now - 50 * D, state: "stopped" }))));
  writeFileSync(join(cc, "daemon.log"), rows.filter((r) => r.retired !== undefined)
    .map((r) => `[${new Date(r.retired!).toISOString()}] [bg] bg retire ${r.id}: idle-prompt, idle 61m\n`).join(""));
  writeFileSync(join(d, "claude"), `#!/bin/sh\n[ "$1" = agents ] && cat ${join(d, "rows.json")}\nexit 0\n`); chmodSync(join(d, "claude"), 0o755);
  if (state) writeFileSync(join(home, "state.json"), JSON.stringify(state));
  const port = 5300 + Math.floor(Math.random() * 600);
  const proc = Bun.spawn(["bun", "run", join(import.meta.dir, "../server/main.ts")], {
    env: { ...process.env, HOME: join(d, "home"), WOHN_HOME: home, WOHN_KEPT: join(d, "kept"), CLAUDE_CONFIG_DIR: cc, CODEX_HOME: join(d, "codex"),
      PI_CODING_AGENT_DIR: join(d, "pi"), PI_OFFLINE: "1", WOHN_CLAUDE: join(d, "claude"), WOHN_REX_BIN: "/usr/bin/false", WOHN_HERDR_BIN: "/usr/bin/false",
      WOHN_DIST: join(d, "dist"), WOHN_PORT: String(port), USER: "you" },
    stdout: "ignore", stderr: "ignore",
  });
  try {
    let room: any = null;
    for (const t0 = Date.now(); Date.now() - t0 < 30_000;) {
      await Bun.sleep(500);
      room = await fetch(`http://127.0.0.1:${port}/api/room`).then((r) => r.json()).catch(() => null);
      if (room?.sessions?.length) { await Bun.sleep(1500); room = await fetch(`http://127.0.0.1:${port}/api/room`).then((r) => r.json()); break; }
    }
    const st = JSON.parse(readFileSync(join(home, "state.json"), "utf8"));
    return { names: Object.fromEntries((room?.sessions ?? []).map((s: any) => [s.name, s])), state: st };
  } finally { proc.kill(); await proc.exited; }
}
const uuid = () => crypto.randomUUID();

test("on a scratch server: retired at the tray's edge, in the tray, on the desk, asking; not stopped ones or old ones", async () => {
  const now = Date.now(), k = { arr: uuid(), tray: uuid(), desk: uuid(), ask: uuid(), stop: uuid(), old: uuid() };
  const { names, state } = await roomOf([
    { name: "arriving", id: "a0000001", key: k.arr, retired: now - 2 * H },
    { name: "in-tray", id: "a0000002", key: k.tray, retired: now - 3 * H },
    { name: "on-desk", id: "a0000003", key: k.desk, retired: now - 20 * D },
    { name: "asking", id: "a0000004", key: k.ask, retired: now - 10 * D },
    { name: "stopped", id: "a0000005", key: k.stop },                         // (stopped by the person: never retired)
    { name: "old-tray", id: "a0000006", key: k.old, retired: now - 8 * D },
  ], {
    placed: { [k.desk]: { x: 0.2, z: -0.6 } },
    arrivals: { [k.arr]: { at: now - 3 * H } },
    posed: [{ id: "q1", key: k.ask, text: "Which colour?", at: now - 10 * D }], posedN: 1,
    sleepFrom: now - 30 * D,
  });
  expect(Object.keys(names).sort()).toEqual(["arriving", "asking", "in-tray", "on-desk"]);
  for (const n of ["arriving", "asking", "in-tray", "on-desk"]) expect(names[n].status).toBe("asleep");
  expect(names["arriving"].arriving).toBeTruthy();                           // (still waiting to be placed)
  expect(state.arrivals?.[k.arr]).toBeTruthy();
  expect(names["on-desk"].place).toEqual({ x: 0.2, z: -0.6 });
  expect(names["in-tray"].place ?? null).toBeNull();
  expect(names["asking"].posed?.[0]?.id).toBe("q1");                        // (its question still up)
}, 60_000);

test("the first start with the rule brings back only the last 12 hours' tray sleepers, and notes when it began", async () => {
  const now = Date.now();
  const { names, state } = await roomOf([
    { name: "recent", id: "b0000001", key: uuid(), retired: now - 3 * H },
    { name: "yesterday", id: "b0000002", key: uuid(), retired: now - 20 * H },
    { name: "last-week", id: "b0000003", key: uuid(), retired: now - 5 * D },
  ], { placed: {} });
  expect(Object.keys(names)).toEqual(["recent"]);
  expect(Math.abs(state.sleepFrom - (now - FIRST_LOOK_BACK_MS))).toBeLessThan(60_000);
}, 60_000);
