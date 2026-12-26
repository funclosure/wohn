// Whether the server was held up (FUN-369): a tick every quarter second that should come on time; one that comes more
// than a second late means something kept the server's one thread to itself, and nothing else was served meanwhile.
// That's written to the log with what the server was doing just then (the marks it passed since the last tick: the
// request it was answering, the step of the room's poll), so the next time is proved rather than guessed.

const TICK_MS = 250, HELD_MS = Number(process.env.WOHN_HELD_MS) || 1000;
let marks: { what: string; at: number }[] = [];
let last: { what: string; at: number } | null = null;
/** what the server is doing now (a request, a step): named in the log if the server is held up meanwhile */
export function mark(what: string) {
  const m = { what, at: performance.now() };
  marks.push(m); last = m;
  if (marks.length > 40) marks.splice(0, marks.length - 40);
}
/** the log's line for a hold of `ms`: what it was doing (the marks since the tick before, else the last one before it) */
export function heldLine(ms: number, since: { what: string; at: number }[], before: { what: string; at: number } | null): string {
  const doing = (since.length ? since : before ? [before] : []).map((m) => m.what);
  const said = [...new Set(doing)].slice(-6).join(", ");
  return `wohn: the server was held up for ${(ms / 1000).toFixed(1)} s${said ? `, while: ${said}` : ""}`;
}
let at = performance.now(), before: { what: string; at: number } | null = null;
setInterval(() => {
  const now = performance.now(), late = now - at - TICK_MS;
  if (late > HELD_MS) console.error(heldLine(late + TICK_MS, marks, before));
  before = last; marks = []; at = now;
}, TICK_MS).unref?.();
