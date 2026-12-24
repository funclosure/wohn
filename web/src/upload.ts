// Sending a file to the room, of any practical size (FUN-315; the server's side is server/uploads.ts). The transfer
// only, for any kind of file: what a kind is, and where it ends up, is the server's to say. The file goes up in
// numbered pieces, each read from the file as it's sent (Blob.slice: nothing of it is held in the page), with
// XMLHttpRequest, whose upload says how far it is; four at once, so a connection some 90 ms long (his MacBook, from
// another line) isn't waited out between one piece and the next. A connection that drops goes on with the pieces the
// server doesn't have yet, by itself: soon while the page is in view, and again once it's back in view or online. A
// reload that sends the same file again (same name, size and date) goes on from there too, for a day.

export interface Upload {
  file: File; kind: string;
  id?: string;
  at: number;                          // (what the server has: its pieces, in bytes)
  sent: number;                        // (that, and what's gone of the piece on its way)
  done?: { path: string; file: string };
  failed?: string;                     // (refused: it won't go; or the connection: `net`, it goes on by itself)
  net?: boolean;
  tries: number;
  samples: [number, number][];         // (when, how much sent: for how fast it goes)
}

const KEEP = "wohn:upload:";
const keyOf = (u: Upload) => `${KEEP}${u.kind}:${u.file.name}:${u.file.size}:${u.file.lastModified}`;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
  drop: (k: string) => { try { localStorage.removeItem(k); } catch {} },
};

const AT_ONCE = Number(store.get("wohn:upload-at-once")) || 4;          // (another number only to test with)
const live = new Map<Upload, { xs: Set<XMLHttpRequest>; on: (u: Upload) => void; timer?: ReturnType<typeof setTimeout>; run: number }>();

/** a file, on its way: `on` is told of each step (how far, up, failed) */
export function upload(file: File, kind: string, on: (u: Upload) => void): Upload {
  const u: Upload = { file, kind, at: 0, sent: 0, tries: 0, samples: [] };
  live.set(u, { xs: new Set(), on, run: 0 });
  go(u);
  return u;
}
/** (again, after a failure) */
export function again(u: Upload) {
  const l = live.get(u);
  if (!l || u.done) return;
  u.tries = 0;
  go(u);
}
/** not wanted any more: it stops (what the server has is cleared there in a day) */
export function stop(u: Upload) {
  const l = live.get(u);
  if (!l) return;
  live.delete(u);
  clearTimeout(l.timer);
  l.run++;
  for (const x of l.xs) x.abort();
}

/** how fast it goes, bytes a second, over the last 20 s (undefined until 3 s of it) */
export function rateOf(u: Upload): number | undefined {
  const s = u.samples;
  if (s.length < 2) return undefined;
  const [t0, n0] = s[0], [t1, n1] = s[s.length - 1];
  return t1 - t0 >= 3000 && n1 > n0 ? ((n1 - n0) / (t1 - t0)) * 1000 : undefined;
}
function sample(u: Upload) {
  const now = performance.now();
  u.samples.push([now, u.sent]);
  while (u.samples.length > 2 && now - u.samples[0][0] > 20_000) u.samples.shift();
}

/** one request, as a promise: its status and what it said (0: the connection) */
function ask(u: Upload, method: string, url: string, body?: Blob | string, progress?: (n: number) => void): Promise<{ status: number; j: any }> {
  return new Promise((done) => {
    const l = live.get(u);
    if (!l) { done({ status: -1, j: {} }); return; }
    const x = new XMLHttpRequest();
    l.xs.add(x);
    x.open(method, url);
    if (body !== undefined) x.setRequestHeader("content-type", typeof body === "string" ? "application/json" : "application/octet-stream");
    if (progress) x.upload.onprogress = (e) => progress(e.loaded);
    x.onload = () => { l.xs.delete(x); let j: any = {}; try { j = JSON.parse(x.responseText); } catch {} done({ status: x.status, j }); };
    x.onerror = x.ontimeout = x.onabort = () => { l.xs.delete(x); done({ status: 0, j: {} }); };
    x.send(body ?? null);
  });
}

async function go(u: Upload) {
  const l = live.get(u);
  if (!l) return;
  clearTimeout(l.timer);
  for (const x of l.xs) x.abort();
  const run = ++l.run, mine = () => live.get(u)?.run === run;
  u.failed = undefined; u.net = undefined;
  const tell = () => { if (mine()) l.on(u); };
  const refused = (why: string) => { u.failed = why; u.net = false; store.drop(keyOf(u)); tell(); };
  const cut = () => { if (mine()) netFail(u); };
  const finish = (done: { path: string; file: string }) => {
    u.at = u.sent = u.file.size; u.done = done; u.tries = 0;
    store.drop(keyOf(u)); live.delete(u);
    l.on(u);
  };
  tell();
  // the pieces the server has: of the one this page started, or of the same file sent before a reload; or a new one
  let piece = 8 * 1024 * 1024, here = new Set<number>();
  u.id ??= store.get(keyOf(u)) ?? undefined;
  if (u.id) {
    const r = await ask(u, "GET", `/api/upload/${u.id}`);
    if (!mine()) return;
    if (r.status === 200 && r.j.size === u.file.size && r.j.done?.path) return finish(r.j.done);
    if (r.status === 200 && r.j.size === u.file.size && Array.isArray(r.j.have)) { piece = r.j.piece; here = new Set(r.j.have); }
    else if (r.status === 0 || r.status >= 500) return cut();
    else { u.id = undefined; store.drop(keyOf(u)); }
  }
  if (!u.id) {
    const r = await ask(u, "POST", "/api/upload/start", JSON.stringify({ kind: u.kind, name: u.file.name, type: u.file.type, size: u.file.size }));
    if (!mine()) return;
    if (r.status === 200 && typeof r.j.id === "string") { u.id = r.j.id; piece = r.j.piece; here = new Set(); store.set(keyOf(u), r.j.id); }
    else if (r.status === 0 || (r.status >= 500 && r.status !== 507)) return cut();
    else return refused(typeof r.j.error === "string" ? r.j.error : `it didn't go up (${r.status})`);
  }
  const count = Math.ceil(u.file.size / piece), sizeOf = (k: number) => Math.min(piece, u.file.size - k * piece);
  const todo = [...Array(count).keys()].filter((k) => !here.has(k)), onWay = new Map<number, number>();
  const measure = () => { u.at = [...here].reduce((n, k) => n + sizeOf(k), 0); u.sent = u.at + [...onWay.values()].reduce((a, b) => a + b, 0); sample(u); };
  measure(); tell();
  let paintAt = 0, stopped = false;
  // (four at once, each taking the next piece not here yet; the first that's cut off, or refused, stops them all)
  const worker = async (): Promise<void> => {
    while (!stopped && mine() && todo.length) {
      const k = todo.shift()!;
      onWay.set(k, 0);
      const r = await ask(u, "POST", `/api/upload/${u.id}?piece=${k}`, u.file.slice(k * piece, k * piece + sizeOf(k)), (n) => {
        onWay.set(k, n); measure();
        const now = performance.now();
        if (now - paintAt > 150) { paintAt = now; tell(); }
      });
      onWay.delete(k);
      if (stopped || !mine()) return;
      if (r.status === 200 && r.j.path) { stopped = true; finish({ path: r.j.path, file: r.j.file }); return; }
      if (r.status === 200) { here.add(k); u.tries = 0; measure(); continue; }
      stopped = true;
      for (const x of l.xs) x.abort();
      if (r.status === 404) { u.id = undefined; store.drop(keyOf(u)); go(u); return; }        // (cleared there: from the start)
      if (r.status === 0 || r.status >= 500 || r.status === 400 || r.status === 409) { measure(); cut(); return; }
      refused(typeof r.j.error === "string" ? r.j.error : `it didn't go up (${r.status})`);
      return;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  // (all sent and none of them was the last to arrive: ask where it is)
  if (!stopped && mine() && !u.done) l.timer = setTimeout(() => { if (mine()) go(u); }, 1000);
}

function netFail(u: Upload) {
  const l = live.get(u);
  if (!l) return;
  u.failed = "the connection dropped"; u.net = true; u.sent = u.at; u.samples = [];
  l.on(u);
  // (in view and online: again soon, then less often, by itself; out of view, it waits to be back: below)
  if (!document.hidden && navigator.onLine !== false) {
    const wait = Math.min(30_000, 1500 * 2 ** Math.min(u.tries, 5));
    u.tries++;
    l.timer = setTimeout(() => { if (live.has(u) && u.net) go(u); }, wait);
  }
}
const back = () => { if (document.hidden) return; for (const u of live.keys()) if (u.net && u.failed) { u.tries = 0; go(u); } };
document.addEventListener("visibilitychange", back);
addEventListener("online", back);
addEventListener("pageshow", back);
