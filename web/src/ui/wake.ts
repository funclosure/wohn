// Waking a session that's asleep (FUN-206): Claude Code retired it for idling, and Wohn resumes it when it's wanted.
// A tap on its block, talking to it, opening it: each wakes it (the server holds anything said to it till it's up).
import { api } from "../api.ts";
import { sessionOf, toast } from "./common.ts";

const asked = new Map<string, number>();
export function wakeIfAsleep(key: string | null | undefined) {
  const s = key ? sessionOf(key) : null;
  if (!s || s.status !== "asleep" || s.asleep?.waking) return;
  if (Date.now() - (asked.get(s.key) ?? 0) < 20_000) return;
  asked.set(s.key, Date.now());
  api.wake(s.key).then((r) => { if (r.note) toast(`${s.name} didn't wake: ${r.note}`); }).catch((e) => toast(`${s.name} didn't wake: ${(e as Error).message}`));
}
