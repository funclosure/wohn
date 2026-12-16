// A connection to a Codex app-server (FUN-244 step 5, docs/48 §13–14): JSON-RPC, either on the shared daemon's control
// socket (WebSocket text frames over a Unix socket, which Bun's WebSocket opens as ws+unix://) or on an app-server of
// Wohn's own (`codex app-server`, JSON lines on stdio). Requests from the server (approvals, questions) and its
// notifications go to the handlers; nothing here knows what a thread is.
export interface Msg { id?: number | string; method?: string; params?: any; result?: any; error?: any }
export interface Handlers { note(m: Msg): void; request(m: Msg): void; closed(): void }
export interface Rpc {
  where: "daemon" | "own";
  call<T = any>(method: string, params?: any, ms?: number): Promise<T>;
  reply(id: number | string, result: any): void;
  close(): void;
  readonly open: boolean;
}

function wire(where: Rpc["where"], send: (s: string) => void, stop: () => void, h: Handlers) {
  let n = 0, open = true;
  const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  const rpc: Rpc = {
    where,
    get open() { return open; },
    call(method, params = {}, ms = 15000) {
      if (!open) return Promise.reject(new Error("codex app-server: closed"));
      const id = ++n;
      return new Promise((ok, no) => {
        const t = setTimeout(() => { waiting.delete(id); no(new Error(`codex ${method}: no answer`)); }, ms);
        waiting.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, no: (e) => { clearTimeout(t); no(e); } });
        send(JSON.stringify({ id, method, params }));
      });
    },
    reply(id, result) { if (open) send(JSON.stringify({ id, result })); },
    close() { if (open) { open = false; stop(); } },
  };
  return {
    rpc,
    take(line: string) {
      let m: Msg;
      try { m = JSON.parse(line); } catch { return; }
      if (m.id !== undefined && m.method) h.request(m);
      else if (m.id !== undefined) {
        const w = waiting.get(Number(m.id)); waiting.delete(Number(m.id));
        if (m.error) w?.no(new Error(`codex: ${m.error.message ?? JSON.stringify(m.error)}`)); else w?.ok(m.result);
      } else if (m.method) h.note(m);
    },
    ended() { if (open) { open = false; } for (const w of waiting.values()) w.no(new Error("codex app-server: closed")); waiting.clear(); h.closed(); },
  };
}

const HELLO = { clientInfo: { name: "wohn", title: "Wohn", version: "1" }, capabilities: null };

/** onto the shared daemon, by its control socket */
export async function openDaemon(sock: string, h: Handlers): Promise<Rpc> {
  const ws = new WebSocket(`ws+unix://${sock}`);
  const w = wire("daemon", (s) => ws.send(s), () => ws.close(), h);
  await new Promise<void>((ok, no) => {
    const t = setTimeout(() => no(new Error("codex daemon: no answer on its socket")), 5000);
    ws.onopen = () => { clearTimeout(t); ok(); };
    ws.onerror = () => { clearTimeout(t); no(new Error("codex daemon: its socket refused")); };
  });
  ws.onmessage = (e) => w.take(String(e.data));
  ws.onclose = () => w.ended();
  await w.rpc.call("initialize", HELLO);
  ws.send(JSON.stringify({ method: "initialized" }));
  return w.rpc;
}

/** an app-server of Wohn's own, for when there's no daemon */
export async function openOwn(codex: string, h: Handlers): Promise<Rpc> {
  const p = Bun.spawn([codex, "app-server"], { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  const w = wire("own", (s) => { p.stdin.write(s + "\n"); p.stdin.flush(); }, () => p.kill(), h);
  (async () => {
    let buf = "";
    const dec = new TextDecoder();
    for await (const chunk of p.stdout as any) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) w.take(line); }
    }
    w.ended();
  })();
  await w.rpc.call("initialize", HELLO);
  p.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
  return w.rpc;
}
