// The relay between Wohn and one Pi session (FUN-244, docs/48 §16–17). Pi's RPC mode talks only to the process that
// started it, so each Pi that Wohn starts runs under one of these, started apart from Wohn's server (its own process
// group): it holds Pi's stdin and stdout and gives Wohn a socket to them, so the session lives through a restart of
// the server, as Claude Code's background sessions do. It ends when its Pi ends; stopping it ends its Pi.
//
// Kept small and standalone (no imports from the server), with a version the server checks: change RELAY_VERSION
// when what goes over the socket changes.
//
//   bun relay.ts <dir> <id> <cwd> <pi> [pi args…]
//
// It writes <dir>/<id>.sock (the socket, mode 600) and <dir>/<id>.json (who it is: its pid, its Pi's, its folder), and
// takes both away when it ends. Over the socket, lines both ways: what Pi writes goes to every client; what a client
// writes goes to Pi, except its own two:
//   → {"type":"relay", v, id, relay, pi, cwd}     first, to each client
//   ← {"type":"relay_stop"}                        end Pi (and so this relay)
// A dialog Pi opens (an extension's select / confirm / input / editor) is kept until answered or timed out, and sent
// again to a client that connects meanwhile (a server that restarted).
import { spawn } from "node:child_process";
import { lineWriter, lineReader } from "./lines.ts";
import { chmodSync, writeFileSync, unlinkSync, existsSync } from "node:fs";

export const RELAY_VERSION = 1;

if (import.meta.main) {
  const [dir, id, cwd, ...cmd] = process.argv.slice(2);
  const sock = `${dir}/${id}.sock`, meta = `${dir}/${id}.json`;
  if (existsSync(sock)) unlinkSync(sock);
  const pi = spawn(cmd[0], cmd.slice(1), {
    cwd, stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, PI_SKIP_VERSION_CHECK: "1", PI_TELEMETRY: "0", WOHN_PI_RELAY: id },
  });
  const clients = new Set<any>();
  const open = new Map<string, { line: string; until: number }>();   // dialogs waiting on an answer, by id
  const DIALOGS = ["select", "confirm", "input", "editor"];
  const out_ = lineWriter(), send = out_.send;       // (whole lines, however long: lines.ts)
  let ending = false;
  const end = (code = 0) => {
    if (ending) return; ending = true;
    for (const c of clients) try { c.end(); } catch {}
    try { server.stop(true); } catch {}
    for (const f of [sock, meta]) try { unlinkSync(f); } catch {}
    process.exit(code);
  };
  const stopPi = () => {
    try { pi.stdin!.write(JSON.stringify({ type: "abort" }) + "\n"); } catch {}
    setTimeout(() => pi.kill("SIGTERM"), 300);
    setTimeout(() => pi.kill("SIGKILL"), 5000);
  };
  // what Pi writes: to every client (lines on \n only: Pi's own framing)
  let out = "";
  const dec = new TextDecoder();
  pi.stdout!.on("data", (b: Buffer) => {
    out += dec.decode(b, { stream: true });
    let i;
    while ((i = out.indexOf("\n")) >= 0) {
      const line = out.slice(0, i); out = out.slice(i + 1);
      if (!line) continue;
      try {
        const m = JSON.parse(line);
        if (m.type === "extension_ui_request" && DIALOGS.includes(m.method)) open.set(m.id, { line, until: m.timeout ? Date.now() + m.timeout : Infinity });
      } catch {}
      for (const c of clients) send(c, line);
    }
  });
  pi.on("exit", (code) => end(code ?? 0));
  pi.on("error", () => end(1));
  process.on("SIGHUP", () => {});                      // (its terminal, if any, going away isn't its end)
  process.on("SIGTERM", () => { stopPi(); setTimeout(() => end(0), 6000); });

  // what a client writes: to Pi, except the relay's own two
  const fromClient = (line: string) => {
    let m: any = null;
    try { m = JSON.parse(line); } catch {}
    if (m?.type === "relay_stop") { stopPi(); return; }
    if (m?.type === "extension_ui_response") open.delete(m.id);
    try { pi.stdin!.write(line + "\n"); } catch {}
  };
  const server = Bun.listen<{ read: (b: Uint8Array) => void }>({
    unix: sock,
    socket: {
      open(c) {
        c.data = { read: lineReader((line) => fromClient(line)) };
        clients.add(c);
        send(c, JSON.stringify({ type: "relay", v: RELAY_VERSION, id, relay: process.pid, pi: pi.pid, cwd }));
        for (const [k, d] of open) if (d.until > Date.now()) send(c, d.line); else open.delete(k);
      },
      data(c, b) { c.data.read(b); },
      drain(c) { out_.drain(c); },
      close(c) { clients.delete(c); out_.drop(c); },
      error(c) { clients.delete(c); out_.drop(c); },
    },
  });
  chmodSync(sock, 0o600);
  writeFileSync(meta, JSON.stringify({ v: RELAY_VERSION, id, relay: process.pid, pi: pi.pid, cwd, started: Date.now() }), { mode: 0o600 });
}
