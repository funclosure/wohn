// What two Wohn servers say about the same sessions, side by side (FUN-244 step 2: "no behaviour change"). Run a
// baseline (a worktree at the commit before a move) and the moved code on two ports, each on a copy of the room's
// folder, never the room's service; then `bun test/compare.ts 5191 5192`. Prints every difference, times left out.
// Read only: it asks the API for the room, a page of what each session said (at the same offset on both), and what
// each is doing now. It never reads a dialog off a screen (that would attach to the person's own sessions).
export {};
const args = process.argv.slice(2);
const [A, B] = args.filter((x) => !x.startsWith("--")).map((p) => `http://localhost:${p}`);
if (!A || !B) { console.error("usage: bun test/compare.ts <baseline port> <moved port> [--expect=can,who,nokind]"); process.exit(2); }
// Changes made on purpose (FUN-244 step 4), applied to the baseline's answers so the rest still has to match exactly:
// - can: each session says its agent and what Wohn can do with it, by the rule `kind` stood for (docs/48 §4);
// - who: what the agent said is "agent", not "claude";
// - nokind: `kind` is gone from what the page reads.
const EXPECT = new Set((args.find((x) => x.startsWith("--expect="))?.slice(9) ?? "").split(",").filter(Boolean));
const canOf = (s: any) => s.kind === "background"
  ? { read: true, say: "typed", answer: "screen", terminal: !!s.id, rename: true, wake: true, stop: true }
  : { read: true, say: "message", answer: s.host === "Rex" || s.host === "Herdr" ? "screen" : false, terminal: false, rename: false, wake: false, stop: false };
function expected(x: any, where: "session" | "now" | "said"): any {
  if (!x || typeof x !== "object") return x;
  x = structuredClone(x);
  if (where === "session" && EXPECT.has("can") && x.kind) Object.assign(x, { agent: "claude", agentName: "Claude Code", can: canOf(x) });
  if (where === "now" && EXPECT.has("can") && x.kind) Object.assign(x, { agent: "claude", agentName: "Claude Code", can: canOf({ ...x, id: SESSION_IDS.get(x.key), host: SESSION_HOSTS.get(x.key) }) });
  if (EXPECT.has("who")) {
    if (where === "said") for (const it of x.items ?? []) if (it.who === "claude") it.who = "agent";
    if (where === "now" && x.step?.who === "claude") x.step.who = "agent";
  }
  if (EXPECT.has("nokind") && where !== "said") delete x.kind;
  return x;
}
const SESSION_IDS = new Map<string, string>(), SESSION_HOSTS = new Map<string, string>();

const get = async (base: string, path: string) => {
  const r = await fetch(base + path);
  return { status: r.status, body: (await r.json().catch(() => null)) as any };
};
// times, and what moves on its own between two reads a moment apart
const TIMEY = new Set(["at", "since", "ago", "startedAt", "activeAt", "build", "polled", "t", "updatedAt", "now"]);
function norm(x: any): any {
  if (Array.isArray(x)) return x.map(norm);
  if (x && typeof x === "object") {
    const o: any = {};
    for (const k of Object.keys(x).sort()) if (!TIMEY.has(k)) o[k] = norm(x[k]);
    return o;
  }
  // (each server has its own copy of the room's folder: home-a / home-b, main-a / main-b)
  return typeof x === "string" ? x.replace(/\/(home|main)-[ab]\b/g, "/$1-x") : x;
}
function diff(a: any, b: any, path = "", out: string[] = []): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${path}.${k}`, out);
    return out;
  }
  out.push(`${path || "."}: ${JSON.stringify(a)?.slice(0, 160)}  ≠  ${JSON.stringify(b)?.slice(0, 160)}`);
  return out;
}

const problems: string[] = [];
const check = (what: string, a: any, b: any) => { for (const d of diff(norm(a), norm(b))) problems.push(`${what} ${d}`); };

const [ra, rb] = await Promise.all([get(A, "/api/room"), get(B, "/api/room")]);
const byKey = (r: any) => new Map<string, any>((r.body?.sessions ?? []).map((s: any) => [s.key, s]));
const sa = byKey(ra), sb = byKey(rb);
for (const [k, x] of sa) { SESSION_IDS.set(k, x.id); SESSION_HOSTS.set(k, x.host); }
check("room (all but sessions)", { ...ra.body, sessions: undefined }, { ...rb.body, sessions: undefined });
for (const k of new Set([...sa.keys(), ...sb.keys()])) {
  const name = sa.get(k)?.name ?? sb.get(k)?.name;
  // (status flips as a session works: a difference there is reported apart, as it may be the moment, not the code)
  const x = { ...expected(sa.get(k), "session") }, y = { ...sb.get(k) };
  if (x.status !== y.status) problems.push(`~ ${name}: status ${x.status} / ${y.status} (moving, read again)`);
  delete x.status; delete y.status;
  check(`session ${name}:`, x, y);
}
let pages = 0;
for (const [k, s] of sa) {
  if (!sb.has(k)) continue;
  // the page that ends where the baseline's ends now, from both: the same bytes, whatever is written meanwhile
  const first = await get(A, `/api/said?key=${encodeURIComponent(k)}&limit=30`);
  const at = first.body?.next;
  const q = `/api/said?key=${encodeURIComponent(k)}&limit=30${typeof at === "number" ? `&before=${at}` : ""}`;
  const [pa, pb] = await Promise.all([get(A, q), get(B, q)]);
  const strip = (p: any) => (p ? { ...p, status: undefined, waitingFor: undefined, pending: undefined } : p);
  check(`said ${s.name}:`, { s: pa.status, b: strip(expected(pa.body, "said")) }, { s: pb.status, b: strip(pb.body) });
  const [na, nb] = await Promise.all([get(A, `/api/now?key=${encodeURIComponent(k)}`), get(B, `/api/now?key=${encodeURIComponent(k)}`)]);
  check(`now ${s.name}:`, { s: na.status, b: { ...expected(na.body, "now"), status: undefined } }, { s: nb.status, b: { ...nb.body, status: undefined } });
  pages++;
}
const moving = problems.filter((p) => p.startsWith("~"));
const real = problems.filter((p) => !p.startsWith("~"));
console.log(`${sa.size} / ${sb.size} sessions, ${pages} pages and nows compared`);
for (const p of [...real, ...moving]) console.log(p);
console.log(real.length ? `${real.length} difference(s)` : "no differences" + (moving.length ? ` (${moving.length} status moving)` : ""));
process.exit(real.length ? 1 : 0);
