// (a message that's slow to go, or gone and not yet taken, says so as it waits, so it doesn't look stuck: FUN-369.
// One stayed on "Sending…" while the room was held up for seconds. It isn't failed by a time limit: the room may
// still take it, and "Try again" would then send it twice)
const SLOW_SEND_S = 3, NOT_TAKEN_S = 20;
export function sendingWords(state: "sending" | "sent", now: number, at: number, sentAt?: number): string {
  const s = Math.floor((now - at) / 1000);
  if (state === "sending") return s >= SLOW_SEND_S ? `Sending… ${s} s: the room is slow to answer` : "Sending…";
  const t = Math.floor((now - (sentAt ?? at)) / 1000);
  return t >= NOT_TAKEN_S ? "Sent · not in its conversation yet" : "Sent";
}
