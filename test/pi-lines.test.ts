// Whole lines over a socket that takes only part of each write (FUN-247: Pi's first agent_end was cut short).
import { test, expect } from "bun:test";
import { lineWriter, lineReader } from "../server/agents/pi/lines.ts";

test("what the socket doesn't take goes on its drain, in order, and the reader gets every line whole", () => {
  const got: string[] = [], read = lineReader((l) => got.push(l));
  const sock = { room: 7, write(b: Uint8Array) { const n = Math.min(this.room, b.length); read(b.subarray(0, n)); return n; } };
  const w = lineWriter(), long = JSON.stringify({ type: "agent_end", text: "é—🙂".repeat(5000) });
  w.send(sock, long); w.send(sock, '{"type":"agent_settled"}');
  for (let i = 0; i < 100000 && got.length < 2; i++) w.drain(sock);
  expect(got).toEqual([long, '{"type":"agent_settled"}']);
});
test("a character split across two chunks stays whole", () => {
  const got: string[] = [], read = lineReader((l) => got.push(l));
  const b = new TextEncoder().encode("héllo 🙂\n");
  read(b.subarray(0, 2)); read(b.subarray(2, 8)); read(b.subarray(8));
  expect(got).toEqual(["héllo 🙂"]);
});
