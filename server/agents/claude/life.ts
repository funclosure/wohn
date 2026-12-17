// A Claude Code session's life as Wohn drives it (FUN-244: moved from server/sessions.ts, unchanged): started in the
// background (or carried on from a conversation, which gives it a new id), stopped, and the words it's started with
// besides its own brief (ASK_NOTE: ask the person with `wohn ask`).
import { claudePathSettings } from "../path.ts";
import { CLAUDE } from "./find.ts";

// Start a background session in a folder. The folder must be one Claude Code already trusts.
/** stop a background session (its conversation is kept, to carry on): `claude stop <id>` */
export async function stopBackground(id: string): Promise<{ ok: boolean; out: string }> {
  const p = Bun.spawn([CLAUDE, "stop", id], { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { ok: (await p.exited) === 0, out: (out + err).trim() };
}
// What a session Wohn starts (or wakes, or carries on) is told besides its own brief: to ask the person with `wohn ask`,
// which returns at once, rather than Claude Code's AskUserQuestion, which stops it in a dialog until it's answered, with
// everything typed to it landing in that dialog. The person: "prefer only": the dialog stays there,
// as a fallback, and the composer offers to put it aside (docs/45-wohn-ask.md).
// (the command as it reaches this server: its port, when it isn't the usual one, so a test room's sessions ask there)
const WOHN = `${process.env.WOHN_PORT && process.env.WOHN_PORT !== "5180" ? `WOHN_PORT=${process.env.WOHN_PORT} ` : ""}${import.meta.dir.replace(/\/server\/agents\/claude$/, "")}/bin/wohn`;
export const ASK_NOTE = `You are running in Wohn, a room where the person sees their Claude sessions as blocks on a desk and talks to them from there.
When you need the person's answer or decision, prefer asking with \`${WOHN} ask "<question>" -o "<option>" -o "<option>"\` (\`--multi\` if several may be picked; no -o for an open question) over the AskUserQuestion tool. It shows your question in their room and returns at once with an id (q1, q2…), so they can keep talking to you meanwhile. Their answer comes later as an ordinary message that starts "Answer to your question q1". Carry on with what doesn't depend on it, or end your turn. \`${WOHN} ask --done <id>\` takes a question back once it no longer matters. Use AskUserQuestion only if that command fails.
A message from the person may end with a block that starts "[Wohn: what the person referred to above": the topics (#) and sessions (@) they named, a line each. It is context, not a request to message them: read a topic with \`wohn topic show <id>\` or a session with \`wohn said "<name>"\` if it helps.`;
export async function startBackground(name: string, cwd: string, prompt?: string, resume?: string, model?: string): Promise<{ ok: boolean; out: string }> {
  // (it goes on claude's command line: one starting with "-" would be read as an option, and "--help" never returns)
  if (name.startsWith("-")) return { ok: false, out: `${name} can't be a name: it starts with -` };
  const args = [CLAUDE, "--bg", "-n", name, "--append-system-prompt", ASK_NOTE, "--settings", claudePathSettings(), ...(resume ? ["--resume", resume] : []), ...(model ? ["--model", model] : []), ...(prompt ? [prompt.startsWith("-") ? ` ${prompt}` : prompt] : [])];   // (a prompt starting with - isn't an option)
  const p = Bun.spawn(args, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  const code = await p.exited;
  return { ok: code === 0, out: (out + err).trim() };
}
