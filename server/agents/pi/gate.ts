// Wohn's gate for Pi as the room's agent (FUN-247, docs/48 §18 D4). Pi asks nothing before it acts, so this extension,
// passed with -e when Wohn starts it (never installed into the person's ~/.pi), asks first where the brief says to ask
// the person: a push, deleting a tree, rewriting git history, sudo, and writing a file outside the room's folder. The
// question comes to the room as a slip (an extension's dialog, answered over RPC: FUN-244); No stops that step.
import { resolve } from "node:path";
import { tmpdir } from "node:os";

const RISKY: [RegExp, string][] = [
  [/\bgit\s+push\b/, "push"],
  [/\brm\s+(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\b/, "delete a folder and what's in it"],
  [/\bgit\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f|branch\s+-D|checkout\s+--\s|restore\s)/, "throw away git work"],
  [/\bsudo\b/, "run as root"],
];
/** what a shell command would do that needs the person's yes, if anything */
export const risky = (cmd: string) => RISKY.find(([re]) => re.test(cmd))?.[1] ?? null;
const roots = () => [process.env.WOHN_GATE_HOME, tmpdir(), "/tmp", "/private/tmp"].filter(Boolean).map((r) => resolve(r!) + "/");
const inside = (p: string) => roots().some((r) => (p + "/").startsWith(r));

export default function (pi: any) {
  pi.on("tool_call", async (event: any, ctx: any) => {
    let why: string | null = null, what = "";
    if (event.toolName === "bash") {
      what = String(event.input?.command ?? "");
      why = risky(what);
    } else if (event.toolName === "write" || event.toolName === "edit") {
      const p = resolve(ctx.cwd ?? process.cwd(), String(event.input?.path ?? ""));
      if (!inside(p)) { why = "change a file outside the room's folder"; what = p; }
    }
    if (!why) return undefined;
    if (!ctx.hasUI) return { block: true, reason: `Wohn's gate: ${why} needs the person's yes, and no one can be asked` };
    const choice = await ctx.ui.select(`Pi wants to ${why}:\n${what}\nAllow it?`, ["Yes", "No"]);
    return choice === "Yes" ? undefined : { block: true, reason: "The person said no (Wohn's gate)" };
  });
}
