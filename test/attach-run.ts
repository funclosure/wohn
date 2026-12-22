// Run inside a test with WOHN_CLAUDE=test/fake-claude.ts (FUN-244 step 3): what Wohn does through `claude attach` for
// a background session, by the adapter's own calls. Prints the result as JSON.
import { claude } from "../server/agents/claude/index.ts";
const s = { key: "k-test", id: "abcd1234", pid: 1, name: "t", cwd: "/tmp", kind: "background" as const, status: "waiting" as const };
const [what, ...args] = process.argv.slice(2);
let r: unknown;
if (what === "say") { r = await claude.say(s, args[0], args.slice(1)).catch((e) => ({ error: (e as Error).message })); await Bun.sleep(1000); }
else if (what === "message") r = await claude.say({ ...s, kind: "interactive" as any, id: null as any, pid: Number(process.env.FAKE_PID) }, args[0], []).catch((e) => ({ error: (e as Error).message }));
else if (what === "dialog") r = await claude.dialog(s);
else if (what === "answer") r = await claude.answer(s, Number(args[0]), args[1]);
else if (what === "dismiss") r = await claude.dismiss(s);
console.log(JSON.stringify(r));
process.exit(0);
