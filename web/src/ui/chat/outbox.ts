// Messages on their way (FUN-293: "for sending video, can I press send and prepare the sending async?"). Sent while
// one of its videos is still going up, a message waits here, not in the message box: the box is free for the next
// one, and a line sent after it goes at once ("stop" must arrive at once). It goes by itself, once and whole, when all
// its videos are up; never without one he put in: a video that fails stops only its own message, which then waits
// for Try again or Send without it. It belongs to the page, not to the window: it carries on in another session or
// in the room, and its session's block and row say so.
//
// The key it goes to is the one it was sent to; if that session was woken under a new key meanwhile, it goes there
// (the room lists its earlier keys as `was`, and the server follows them too); if the session ended, it isn't sent and
// stays here, for × to take it back into the message box.
import { api } from "../../api.ts";
import { state } from "../common.ts";
import type { Pic } from "./composer.ts";
import { onVid, startUpload, forget, upOf, going, videoLine, type Vid } from "./videos.ts";

export type OutState = "going" | "stuck" | "sending" | "failed";
export interface Out {
  id: number; key: string; text: string; pics: Pic[]; vids: Vid[]; skip: boolean; about?: string; at: number;
  state: OutState; why?: string;
}
/** what's heard: a step of a video (progress), a change of state, gone (sent: `text`, as it was sent; or taken back) */
export type OutNews = { o: Out; what: "progress" | "state" | "sent" | "gone"; text?: string; held?: string };

const outs: Out[] = [];
const heard = new Set<(n: OutNews) => void>();
let nextId = 1;
export function onOut(f: (n: OutNews) => void) { heard.add(f); return () => heard.delete(f); }
const tell = (o: Out, what: OutNews["what"], text?: string, held?: string) => { for (const f of heard) f({ o, what, text, held }); };

/** the session it goes to now: its own key, or the one that session has now if it was woken under a new one */
export function keyNow(key: string): string {
  const ss = state.room?.sessions ?? [];
  if (ss.some((s) => s.key === key)) return key;
  return ss.find((s) => s.was?.includes(key))?.key ?? key;
}
/** the messages on their way to the session at `key` (or to one of its earlier keys) */
export const outsFor = (key: string | null) => key ? outs.filter((o) => keyNow(o.key) === key) : [];
/** any message on its way, anywhere on the page */
export const anyOut = () => outs.length > 0;
export const allOuts = (): readonly Out[] => outs;

/** how much of its videos is up, 0 to 99 until all are (a byte count: a big one weighs more) */
export function pctOf(o: Out): number {
  const total = o.vids.reduce((n, v) => n + v.size, 0) || 1;
  const up = o.vids.reduce((n, v) => n + upOf(v) * v.size, 0);
  return o.vids.every((v) => v.path) ? 100 : Math.min(99, Math.floor((up / total) * 100));
}
/** a word for it on its session's block or row */
export function noteFor(key: string): string | null {
  const os = outsFor(key);
  if (!os.length) return null;
  if (os.some((o) => o.state === "stuck" || o.state === "failed")) return "Not sent: see its window";
  const goingUp = os.filter((o) => o.state === "going");
  return goingUp.length ? `Sending · ${Math.min(...goingUp.map(pctOf))}%` : "Sending…";
}

/** Send: it waits here until its videos are up, then goes */
export function post(o: Omit<Out, "id" | "state" | "at">): Out {
  const out: Out = { ...o, id: nextId++, state: "going", at: Date.now() };
  outs.push(out);
  check(out);
  tell(out, "state");
  return out;
}
function check(o: Out) {
  if (o.state !== "going" && o.state !== "stuck") return;
  const was = o.state;
  if (o.vids.some((v) => v.failed && !v.net)) o.state = "stuck";
  // (cut off by the connection: it starts again by itself; while it's down, the message says so but isn't stuck)
  else if (o.vids.every((v) => v.path)) { deliver(o); return; }
  else o.state = "going";
  if (o.state !== was) tell(o, "state");
}
onVid((v) => {
  for (const o of outs) if (o.vids.includes(v)) { check(o); tell(o, "progress"); }
});

async function deliver(o: Out) {
  o.state = "sending"; o.why = undefined;
  tell(o, "state");
  const text = [o.text.replace(/\s+$/, ""), ...o.vids.map(videoLine)].filter(Boolean).join("\n");
  try {
    const r = await api.say(keyNow(o.key), text, o.pics.map((p) => ({ type: p.type, data: p.data })), o.skip, o.about);
    const i = outs.indexOf(o);
    if (i >= 0) outs.splice(i, 1);
    tell(o, "sent", text, r.held);
  } catch (e) {
    o.state = "failed"; o.why = (e as Error).message;
    tell(o, "state");
  }
}

/** Try again: the videos that failed go up again; or, all up, it's sent again */
export function retry(o: Out) {
  if (o.state === "failed") { deliver(o); return; }
  for (const v of o.vids) if (v.failed) startUpload(v);
  o.state = "going"; check(o); tell(o, "state");
}
/** Send without it: the videos that failed are left out */
export function withoutFailed(o: Out) {
  const off = o.vids.filter((v) => v.failed);
  off.forEach(forget);
  o.vids = o.vids.filter((v) => !v.failed);
  if (!o.vids.length && !o.text.trim() && !o.pics.length) { take(o); return; }
  o.state = "going"; check(o); tell(o, "state");
}
/** × : out of here (to go back into its message box, videos still going up) */
export function take(o: Out): Out | null {
  const i = outs.indexOf(o);
  if (i < 0 || o.state === "sending") return null;
  outs.splice(i, 1);
  tell(o, "gone");
  return o;
}
/** the page going away: everything here, out of here (what's up is kept in the message boxes by the caller) */
export function takeAll(): Out[] { const all = outs.splice(0); return all; }
export { going };
