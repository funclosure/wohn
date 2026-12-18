// How long answering takes against a screen that answers like a terminal pane (FUN-271): each command to the pane costs
// `cost` ms, and the screen shows a key `lag` ms after it's pressed. Run: bun test/answer-pace.ts
import { dialogOf } from "../server/agents/claude/dialog.ts";
import { wordsInto, tickAll, pickOne } from "../server/agents/claude/answer.ts";
import { ClaudeDialog } from "./claude-sim.ts";

const cost = Number(process.env.COST ?? 15), lag = Number(process.env.LAG ?? 60);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function paced(sim: ClaudeDialog) {
  return {
    read: async () => { await sleep(cost); return sim.lines(); },
    key: async (k: string) => { await sleep(cost); setTimeout(() => sim.key(k), lag); },
    text: async (t: string) => { await sleep(cost); setTimeout(() => sim.text(t), lag); },
  };
}
const fruit = () => new ClaudeDialog("question", "Which fruit?", [{ label: "Apple" }, { label: "Pear" }, { label: "Plum" }, { label: "Type something else", typed: true }]);
const colours = () => new ClaudeDialog("multi", "Which colours?", [{ label: "Red" }, { label: "Green" }, { label: "Blue" }, { label: "Type something else", typed: true }]);
async function time(name: string, sim: ClaudeDialog, go: (d: any, t: any) => Promise<{ ok: boolean; error?: string }>) {
  const t0 = performance.now(), r = await go(dialogOf(sim.lines()), paced(sim));
  console.log(`${name.padEnd(34)} ${String(Math.round(performance.now() - t0)).padStart(5)} ms  ${r.ok ? "ok" : "NOT: " + r.error}  ${JSON.stringify(sim.done)}`);
}
console.log(`each command ${cost} ms, the screen ${lag} ms behind a key`);
await time("a choice (2 of 4)", fruit(), (d, t) => pickOne(d, t, 2, "Pear"));
await time("words in row 4 (cursor on 1)", fruit(), (d, t) => wordsInto(d, t, 4, "Type something else", "just visually"));
await time("two ticks and words, then Submit", colours(), (d, t) => tickAll(d, t, [{ n: 1, label: "Red" }, { n: 3, label: "Blue" }], "teal"));
