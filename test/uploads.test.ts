// Files sent in pieces (FUN-315, server/uploads.ts): what's written goes on from where a cut left it, the same bytes at
// the end; too big, or a disk that would be left with too little, refused before a byte is sent; what was never
// finished taken away after a day, not before; and the transfer apart from what the file is: another kind of file,
// added in this test alone, ends up in a folder of its own with nothing in the transfer changed. Run in a process of its
// own, on a scratch room (the room's folder is read once, when the server's code is loaded), never a real one.
import { test, expect } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = `
import { addKind, startUpload, putPiece, uploadAt, clearGoing } from ${JSON.stringify(join(import.meta.dir, "../server/uploads.ts"))};
import { readFileSync, existsSync, readdirSync, utimesSync } from "node:fs";
import { createHash } from "node:crypto";
const out = {}, home = process.env.WOHN_HOME, elsewhere = process.env.ELSEWHERE;
const sha = (b) => createHash("sha256").update(b).digest("hex");
// (handed over a bit at a time, as a connection does; cut off after so much, it errors there)
const stream = (b, cutAfter) => { let i = 0; return new ReadableStream({ pull(c) {
  if (cutAfter !== undefined && i >= cutAfter) { c.error(new Error("cut")); return; }
  if (i >= b.length) { c.close(); return; }
  c.enqueue(b.subarray(i, i + 65536)); i += 65536; } }); };
// a kind of this test's own: notes, up to 1 MB, into a folder of their own
addKind("note", { accept: ({ name, type }) => type === "text/plain" ? { dir: elsewhere, file: name.replace(/[^\\w.-]/g, "-"), max: 30_000_000, what: "notes" } : { error: "only text" } });

const MB = 1024 * 1024;
const data = new Uint8Array(20 * MB); for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24;
out.tooBig = await startUpload({ kind: "note", name: "big.txt", type: "text/plain", size: 40 * MB });
// three pieces (8, 8 and 4 MB), sent out of order, one cut off half way
const n = await startUpload({ kind: "note", name: "a note.txt", type: "text/plain", size: data.length });
out.started = { piece: n.piece, have: n.have };
const part = (k) => data.subarray(k * 8 * MB, Math.min(data.length, (k + 1) * 8 * MB));
out.last = await putPiece(n.id, 2, stream(part(2)), part(2).length);
out.cut = await putPiece(n.id, 0, stream(part(0), 3 * MB), part(0).length);            // (cut off after 3 MB)
out.afterCut = await uploadAt(n.id);                                                           // (piece 0 isn't noted)
out.wrongLength = await putPiece(n.id, 1, stream(part(1).subarray(0, 10)), 10);
out.noSuchPiece = await putPiece(n.id, 3, stream(part(1).subarray(0, 10)), 10);
out.first = await putPiece(n.id, 0, stream(part(0)), part(0).length);
out.again = await putPiece(n.id, 0, stream(part(0)), part(0).length);                    // (sent twice: one is enough)
out.whole = await putPiece(n.id, 1, stream(part(1)), part(1).length);
out.sameBytes = sha(readFileSync(out.whole.path)) === sha(data);
out.inItsFolder = out.whole.path === elsewhere + "/a-note.txt";
out.saysWhereAfter = await uploadAt(n.id);                                                     // (an answer lost on the way: asked again)
out.onlyItsRecord = readdirSync(home + "/uploads");
out.notAKind = await startUpload({ kind: "nothing", name: "x", type: "text/plain", size: 10 });
out.notItsType = await startUpload({ kind: "note", name: "x.png", type: "image/png", size: 10 });
out.empty = await startUpload({ kind: "note", name: "x.txt", type: "text/plain", size: 0 });
// unfinished: kept while it may go on, taken away once a day has gone by without a piece
const u = await startUpload({ kind: "note", name: "half.txt", type: "text/plain", size: 9 * MB });
await putPiece(u.id, 1, stream(data.subarray(0, MB)), MB);
clearGoing();
out.keptWhileItMayGoOn = await uploadAt(u.id);
const old = (Date.now() - 25 * 3600_000) / 1000;
for (const f of [u.id, u.id + ".json", u.id + ".have"]) utimesSync(home + "/uploads/" + f, old, old);
clearGoing();
await Bun.sleep(100);
out.afterADay = await uploadAt(u.id);
console.log(JSON.stringify(out));
`;

const run = (env: Record<string, string>) => {
  const d = mkdtempSync(join(tmpdir(), "wohn-uploads-"));
  const r = Bun.spawnSync([process.execPath, "-e", SCRIPT], { env: { ...process.env, WOHN_HOME: join(d, "room"), ELSEWHERE: join(d, "elsewhere", "notes"), HOME: join(d, "home"), ...env } });
  const text = r.stdout.toString().trim().split("\n").pop() ?? "";
  if (!text.startsWith("{")) throw new Error(r.stderr.toString());
  return JSON.parse(text);
};

test("in pieces, in any order; one cut off isn't kept, and is sent again; the same bytes, in its kind's own folder; cleared after a day", () => {
  const o = run({});
  expect(o.tooBig).toEqual({ error: "it's 42 MB: notes up to 30 MB", status: 413 });
  expect(o.started).toEqual({ piece: 8 * 1024 * 1024, have: [] });
  expect(o.last).toEqual({ have: 2 });
  expect(o.cut.status).toBe(400);
  expect(o.afterCut).toEqual({ size: 20 * 1024 * 1024, piece: 8 * 1024 * 1024, have: [2] });
  expect(o.wrongLength.status).toBe(400);
  expect(o.noSuchPiece.status).toBe(400);
  expect(o.first).toEqual({ have: 0 });
  expect(o.again).toEqual({ have: 0 });
  expect(o.sameBytes).toBe(true);
  expect(o.inItsFolder).toBe(true);
  expect(o.saysWhereAfter.done.path).toBe(o.whole.path);
  expect(o.onlyItsRecord.filter((f: string) => !f.endsWith(".json"))).toEqual([]);    // (the pieces gone; where it went, for a day)
  expect(o.notAKind.status).toBe(400);
  expect(o.notItsType).toEqual({ error: "only text", status: 415 });
  expect(o.empty.status).toBe(400);
  expect(o.keptWhileItMayGoOn).toEqual({ size: 9 * 1024 * 1024, piece: 8 * 1024 * 1024, have: [1] });
  expect(o.afterADay).toBeNull();
});

test("all its pieces noted, and the server stopped before it was moved: made whole when it's next asked about", () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-uploads-")), env = { ...process.env, WOHN_HOME: join(d, "room"), HOME: join(d, "home"), ELSEWHERE: join(d, "notes") };
  const head = `import { addKind, startUpload, putPiece, uploadAt } from ${JSON.stringify(join(import.meta.dir, "../server/uploads.ts"))};
    import { readFileSync, writeFileSync, appendFileSync, openSync, writeSync, closeSync } from "node:fs";
    import { createHash } from "node:crypto";
    addKind("note", { accept: () => ({ dir: process.env.ELSEWHERE, file: "n.txt", max: 1e9, what: "notes" }) });
    const MB = 1024 * 1024, data = new Uint8Array(9 * MB); for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24;`;
  // (the first server: piece 0 as usual; piece 1 written and noted, and it stops there, before the move)
  const one = Bun.spawnSync([process.execPath, "-e", `${head}
    const n = await startUpload({ kind: "note", name: "n.txt", type: "text/plain", size: data.length });
    const stream = (b) => new ReadableStream({ start(c) { c.enqueue(b); c.close(); } });
    await putPiece(n.id, 0, stream(data.subarray(0, 8 * MB)), 8 * MB);
    const f = openSync(process.env.WOHN_HOME + "/uploads/" + n.id, "r+"); writeSync(f, data.subarray(8 * MB), 0, MB, 8 * MB); closeSync(f);
    appendFileSync(process.env.WOHN_HOME + "/uploads/" + n.id + ".have", "1\\n");
    console.log(JSON.stringify({ id: n.id, sha: createHash("sha256").update(data).digest("hex") }));`], { env });
  const a = JSON.parse(one.stdout.toString().trim().split("\n").pop() ?? "{}");
  // (the next one: asked about it, it finishes it)
  const two = Bun.spawnSync([process.execPath, "-e", `${head}
    const r = await uploadAt(${JSON.stringify(a.id ?? "")});
    console.log(JSON.stringify({ r, sha: r?.done ? createHash("sha256").update(readFileSync(r.done.path)).digest("hex") : null }));`], { env });
  const b = JSON.parse(two.stdout.toString().trim().split("\n").pop() ?? "{}");
  expect(b.r?.done?.path).toBe(join(d, "notes", "n.txt"));
  expect(b.sha).toBe(a.sha);
});

test("a disk that would be left with less than it keeps free: refused before a byte, in plain words", () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-uploads-"));
  const r = Bun.spawnSync([process.execPath, "-e", `
    import { addKind, startUpload } from ${JSON.stringify(join(import.meta.dir, "../server/uploads.ts"))};
    import { existsSync } from "node:fs";
    addKind("note", { accept: () => ({ dir: process.env.WOHN_HOME + "/notes", file: "n.txt", max: 1e12, what: "notes" }) });
    const r = await startUpload({ kind: "note", name: "n.txt", type: "text/plain", size: 5e9 });
    console.log(JSON.stringify({ r, nothing: !existsSync(process.env.WOHN_HOME + "/uploads") }));`],
    { env: { ...process.env, WOHN_HOME: join(d, "room"), HOME: join(d, "home"), WOHN_DISK_KEEP: String(1e18) } });
  const o = JSON.parse(r.stdout.toString().trim().split("\n").pop() ?? "{}");
  expect(o.r.status).toBe(507);
  expect(o.r.error).toMatch(/^it's 5 GB, and the Mac has [\d.]+ (GB|MB) free: sent, it would leave less than the 1000000000 GB it keeps free$/);
  expect(o.nothing).toBe(true);                                               // (nothing was made for it)
});
