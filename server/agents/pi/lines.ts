// Lines over a Bun socket, both ways, whole (FUN-247: Pi 1.10's first agent_end, which carries its whole system prompt,
// was cut short by a socket that took only part of it, and the room never heard that Pi's turn was over).
// - Writing: Bun's socket.write sends what the socket takes now and returns how much; the rest is kept here and sent on
//   its drain, in order.
// - Reading: bytes decoded as a stream, so a character split across two chunks stays whole.

export function lineWriter() {
  const queued = new Map<any, Uint8Array>();
  const enc = new TextEncoder();
  const flush = (c: any) => {
    const b = queued.get(c);
    if (!b) return;
    let n = 0;
    try { n = c.write(b); } catch { queued.delete(c); return; }
    if (n >= b.length) queued.delete(c); else queued.set(c, b.subarray(Math.max(0, n)));
  };
  return {
    /** send a line (\n added); what the socket can't take now goes on its drain */
    send(c: any, line: string) {
      const b = enc.encode(line + "\n"), had = queued.get(c);
      if (had) { const all = new Uint8Array(had.length + b.length); all.set(had); all.set(b, had.length); queued.set(c, all); return; }
      queued.set(c, b); flush(c);
    },
    /** the socket's drain handler */
    drain: flush,
    /** a socket that's gone */
    drop(c: any) { queued.delete(c); },
  };
}

/** feed it a socket's chunks: it calls back once per whole, non-empty line */
export function lineReader(onLine: (line: string) => void) {
  const dec = new TextDecoder();
  let buf = "";
  return (chunk: Uint8Array) => {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) onLine(l); }
  };
}
