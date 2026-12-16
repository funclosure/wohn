// Throwaway: serve prototype/ on localhost. `bun prototype/serve.ts` (PORT=5180 by default).
//
// Also, for the live-terminal experiment (docs/04-prototypes.md):
//   GET /agents        → `claude agents --json` (the sessions on this machine and their state)
//   POST /say {id,text,images?} → type a line into a background session as real typing (a short `claude attach`),
//                        so it arrives as the user's words; returns the transcript's length before it. Images
//                        ({type, data: base64}) are saved to $TMPDIR/wohn-images and pasted in as their paths, which
//                        Claude Code takes as attached images, as it does a file dragged into the terminal
//   GET /tail?id=&from=n → the session's replies (assistant text) after line n of its transcript, and its status
//   WS  /pty?id=<id>   → a real terminal (Bun.Terminal) running `claude attach <id>`, for a background
//                        session only. Binary frames carry terminal bytes both ways; a text frame
//                        {"cols","rows"} resizes. Closing the socket detaches; the session keeps running.
const dir = import.meta.dir;
const port = Number(process.env.PORT ?? 5180);

async function agents(): Promise<any[]> {
  const p = Bun.spawn(["claude", "agents", "--json"], { stdout: "pipe", stderr: "ignore" });
  const text = await new Response(p.stdout).text();
  try { return JSON.parse(text); } catch { return []; }
}

async function bgSession(id: string) {
  if (!/^[0-9a-f]{8}$/.test(id)) return null;
  return (await agents()).find((x) => x.id === id && x.kind === "background") ?? null;
}
async function transcriptOf(sessionId: string): Promise<string | null> {
  const glob = new Bun.Glob(`*/${sessionId}.jsonl`);
  for await (const f of glob.scan({ cwd: `${process.env.HOME}/.claude/projects`, absolute: true })) return f;
  return null;
}
async function linesOf(path: string | null): Promise<string[]> {
  if (!path) return [];
  return (await Bun.file(path).text()).split("\n").filter(Boolean);
}
// type into a background session for a moment, as a person at its keyboard would, then let go
const IMG_DIR = `${process.env.TMPDIR ?? "/tmp"}/wohn-images`;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
async function saveImages(images: any[]): Promise<string[]> {
  const paths: string[] = [];
  for (const im of (Array.isArray(images) ? images : []).slice(0, 6)) {
    const ext = EXT[im?.type]; if (!ext || typeof im.data !== "string") continue;
    const bytes = Buffer.from(im.data, "base64"); if (bytes.length > 20 * 1024 * 1024) continue;
    const path = `${IMG_DIR}/${Date.now()}-${paths.length}.${ext}`;
    await Bun.write(path, bytes); paths.push(path);
  }
  return paths;
}
async function typeInto(id: string, text: string, images: string[] = []) {
  const proc = Bun.spawn(["claude", "attach", id], {
    env: { ...process.env, TERM: "xterm-256color" },
    terminal: { cols: 120, rows: 40, data() {} },
  } as any);
  const t: any = (proc as any).terminal;
  await Bun.sleep(1500);                                   // let the prompt draw
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (i) t.write("\x1b\r");                              // a new line in the prompt (as Option+Enter)
    t.write(lines[i]);
    await Bun.sleep(30);
  }
  for (const path of images) {                               // pasted, as a dragged-in file is
    t.write(" \x1b[200~" + path + "\x1b[201~");
    await Bun.sleep(400);
  }
  await Bun.sleep(250);
  t.write("\r");
  await Bun.sleep(700);
  try { t.close(); } catch {}
  proc.kill("SIGHUP");
}

type PtyData = { id: string; cols: number; rows: number; proc?: ReturnType<typeof Bun.spawn> };

Bun.serve<PtyData, {}>({
  port,
  hostname: "127.0.0.1",
  async fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === "/agents") return Response.json(await agents());
    if (url.pathname === "/say" && req.method === "POST") {
      const { id, text, images } = await req.json();
      const a = await bgSession(String(id));
      const paths = await saveImages(images);
      if (!a || typeof text !== "string" || (!text.trim() && !paths.length)) return new Response("no", { status: 400 });
      const from = (await linesOf(await transcriptOf(a.sessionId))).length;
      typeInto(a.id, text.slice(0, 4000), paths);
      return Response.json({ from });
    }
    if (url.pathname === "/tail") {
      const a = await bgSession(url.searchParams.get("id") ?? "");
      if (!a) return new Response("no", { status: 404 });
      const all = await linesOf(await transcriptOf(a.sessionId));
      const from = Number(url.searchParams.get("from")) || 0;
      const replies: string[] = [];
      for (const l of all.slice(from)) {
        try {
          const d = JSON.parse(l);
          if (d.type !== "assistant" || d.isSidechain) continue;
          const c = d.message?.content;
          const text = typeof c === "string" ? c : (c ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("\n");
          if (text.trim()) replies.push(text.trim());
        } catch {}
      }
      return Response.json({ lines: all.length, replies, status: a.status });
    }
    if (url.pathname === "/pty") {
      const id = url.searchParams.get("id") ?? "";
      // only a background session that exists right now
      if (!/^[0-9a-f]{8}$/.test(id)) return new Response("bad id", { status: 400 });
      const a = (await agents()).find((x) => x.id === id && x.kind === "background");
      if (!a) return new Response("no such background session", { status: 404 });
      const cols = Number(url.searchParams.get("cols")) || 100, rows = Number(url.searchParams.get("rows")) || 30;
      return server.upgrade(req, { data: { id, cols, rows } }) ? undefined : new Response("upgrade failed", { status: 400 });
    }
    const path = url.pathname;
    const file = Bun.file(dir + (path === "/" ? "/index.html" : path));
    return !path.includes("..") && (await file.exists()) ? new Response(file) : new Response("not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      const d = ws.data;
      d.proc = Bun.spawn(["claude", "attach", d.id], {
        cwd: dir,
        env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" },
        terminal: { cols: d.cols, rows: d.rows, data(_t: any, bytes: Uint8Array) { ws.sendBinary(bytes); } },
      } as any);
      d.proc.exited.then(() => { try { ws.close(1000, "attach ended"); } catch {} });
    },
    message(ws, msg) {
      const t: any = (ws.data.proc as any)?.terminal;
      if (!t) return;
      if (typeof msg === "string") {
        try { const m = JSON.parse(msg); if (m.cols && m.rows) t.resize(m.cols, m.rows); } catch {}
      } else t.write(msg);
    },
    close(ws) {
      // closing the attach detaches from the session; the session itself keeps running
      try { (ws.data.proc as any)?.terminal?.close(); } catch {}
      try { ws.data.proc?.kill("SIGHUP"); } catch {}
    },
  },
});
console.log(`Wohn prototype: http://localhost:${port}`);
