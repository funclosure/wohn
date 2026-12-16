// FUN-250 (docs/48 §18.7): the handover note the room writes at every switch of the room's agent, and the test loop the
// room's agent can run itself (Claude Code → Codex → Pi → Claude Code), with a fall-back to Claude Code if a leg stalls.

/** one switch in a test loop: kept when it starts (ok unset until the new agent has settled), with the outgoing agent's
 *  note, or the last lines the room read when it left none, so the whole chain can be read afterwards */
export interface Leg { from: string; to: string; at: number; ok?: boolean; why?: string; note?: string; noted?: "agent" | "room" }
export interface Loop {
  id: string;
  plan: string;
  by: string;                 // who started it (the room's agent's name, or "the person")
  at: number;
  stall: number;              // minutes a leg may take: no switch or end by then, and the room falls back
  warned: boolean;            // the person said yes, for this loop, to the warnings a switch can show
  legs: Leg[];
  deadline: number;
  ended?: { at: number; how: "done" | "stopped"; text: string };
}
export const running = (l?: Loop | null): l is Loop => !!l && !l.ended;

export function newLoop(plan: string, by: string, stall = 10, warned = false): Loop {
  const at = Date.now(), m = Math.min(Math.max(Math.round(stall) || 10, 1), 120);
  return { id: `loop-${new Date(at).toISOString().slice(0, 16).replace(/[-:T]/g, "")}`, plan, by, at, stall: m, warned, legs: [], deadline: at + m * 60_000 };
}

const hm = (t: number) => new Date(t).toTimeString().slice(0, 5);
const toolName = (id: string) => ({ claude: "Claude Code", codex: "Codex", pi: "Pi" } as Record<string, string>)[id] ?? id;

/** the loop as a few lines: for the handover, and `wohn loop` */
export function loopText(l: Loop): string {
  const state = (g: Leg) => g.ok === undefined ? "… starting" : g.ok ? "✓" : `✗ ${g.why ?? ""}`;
  const note = (g: Leg) => !g.note ? "" : `\n   ${g.noted === "room" ? `(no note: the last lines, read by the room) ` : `${toolName(g.from)}'s note: `}${g.note.replace(/\n+/g, "\n   ")}`;
  const legs = l.legs.length
    ? l.legs.map((g, i) => `${i + 1}. ${toolName(g.from)} → ${toolName(g.to)}, ${hm(g.at)} ${state(g)}${note(g)}`).join("\n")
    : "none yet";
  return [
    `Plan: ${l.plan}`,
    `Started ${hm(l.at)} by ${l.by}. A leg has ${l.stall} min: with no switch or end by then, the room switches back to Claude Code.`,
    `Warnings (Pi on an Anthropic login): ${l.warned ? "the person said yes for this loop" : "not cleared: a switch that shows one stops, and the person is asked"}.`,
    `Legs:\n${legs}`,
    ...(l.ended ? [`Ended ${hm(l.ended.at)} (${l.ended.how}): ${l.ended.text}`] : []),
  ].join("\n");
}

/** ~/.wohn/memory/handover.md: what the outgoing agent leaves the incoming one */
export function handoverText(o: {
  at: number; name: string; from: string; to: string; note?: string;
  last?: { who: string; text: string }[]; loop?: Loop | null; why?: string;
}): string {
  const parts = [`# Handover · ${new Date(o.at).toISOString().slice(0, 16).replace("T", " ")} UTC`, "",
    `From ${o.name} on ${toolName(o.from)}, to ${toolName(o.to)}. Written by the room at the switch; the next switch writes over it.`];
  if (o.why) parts.push("", "## Why the room switched", "", `The test loop stopped: ${o.why}. The room switched back to Claude Code by itself.`);
  if (o.note?.trim()) parts.push("", `## ${toolName(o.from)}'s note`, "", o.note.trim());
  else if (o.last?.length) parts.push("", `## No note was left: the last of the conversation on ${toolName(o.from)}, read by the room`, "",
    ...o.last.map((x) => `- ${x.who === "you" ? "The person" : toolName(o.from)}: ${x.text}`));
  else parts.push("", `No note was left, and nothing of the conversation on ${toolName(o.from)} could be read.`);
  if (o.loop) parts.push("", `## The test loop (${o.loop.id})`, "", loopText(o.loop));
  return parts.join("\n") + "\n";
}
