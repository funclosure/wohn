// What the chat reads from Wohn's server: pages of what was said in a session, going back from the end of its
// transcript, and the live tail after a byte offset (server/transcript.ts).
import type { Status } from "../../api.ts";
import type { ShownCard } from "../shown-card.ts";

export type Who = "you" | "agent" | "peer" | "tool" | "note" | "report";   // agent: the session's own; report: a helper's, back (FUN-340)
export interface Item { who: Who; text: string; at?: string; from?: string; pics?: string[]; gone?: string[]; tid?: string; error?: boolean; cut?: boolean; ends?: boolean; cards?: ShownCard[] }
export interface QueueOp { op: "enqueue" | "dequeue" | "remove"; text: string; from?: string }
export interface Question { header?: string; question: string; multi?: boolean; options: { label: string; description?: string }[] }
export interface Pending { tool: string; text: string; detail?: string; questions?: Question[] }
interface Common { items: Item[]; queue: QueueOp[]; next: number; status: Status; waitingFor: string | null; pending: Pending | null }
export interface Page extends Common { older: number | null }
export interface Tail extends Common { more: boolean; errors: string[]; restart?: boolean }

async function get<T>(path: string): Promise<T> {
  const r = await fetch("/api" + path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as T;
}
// an older server answers without some of the fields: take what's there
const fill = <T extends Common>(j: any): T => ({ queue: [], waitingFor: null, pending: null, older: null, more: false, errors: [], ...j }) as T;
export const said = {
  page: async (key: string, before: number | null = null, limit = 30) =>
    fill<Page>(await get(`/said?key=${encodeURIComponent(key)}&limit=${limit}${before === null ? "" : `&before=${before}`}`)),
  tail: async (key: string, from: number) => fill<Tail>(await get(`/said?key=${encodeURIComponent(key)}&from=${from}`)),
};
