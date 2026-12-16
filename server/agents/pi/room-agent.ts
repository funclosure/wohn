// What the room's agent needs that's Pi's own (FUN-247, docs/48 §18). Its brief is AGENTS.md in its folder (Pi reads
// the first of AGENTS.override.md, AGENTS.md, CLAUDE.md in each folder, its own first). Nothing to allow: Pi asks
// nothing, so Wohn's gate (gate.ts) goes with it. Before it's chosen: is it installed, and has it a model; and Pi's own
// warning when that model is Anthropic's (a Claude subscription used by Pi is billed per token as extra usage).
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

export const briefFile = "AGENTS.md";
export const GATE = `${import.meta.dir}/gate.ts`;
const AGENT_DIR = () => process.env.PI_CODING_AGENT_DIR || `${homedir()}/.pi/agent`;
export async function prepare(cwd: string, _wohn: string) { mkdirSync(cwd, { recursive: true }); }
export async function allow(_cwd: string, _wohn: string) {}

/** Pi's own words (1.10, interactive-mode.js), shown before the room's agent starts on an Anthropic model */
export const ANTHROPIC_WARNING = "Anthropic subscription auth is active. Third-party harness usage draws from extra usage and is billed per token, not your Claude plan limits. Manage extra usage at https://claude.ai/settings/usage.";

/** ask a Pi (started for the question alone, no session kept) what it would run with: its model and the ones it has */
async function askPi(bin: string): Promise<{ model: any; models: any[] } | null> {
  const p = Bun.spawn([bin, "--mode", "rpc", "--no-session"], { stdin: "pipe", stdout: "pipe", stderr: "ignore",
    env: { ...process.env, PI_SKIP_VERSION_CHECK: "1", PI_TELEMETRY: "0" } });
  const out: any = {};
  const done = (async () => {
    let buf = "";
    const d = new TextDecoder();
    for await (const c of p.stdout as any) {
      buf += d.decode(c, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const l = buf.slice(0, i); buf = buf.slice(i + 1);
        try { const m = JSON.parse(l); if (m.type === "response" && m.id) out[m.id] = m.data ?? {}; } catch {}
        if (out.s && out.m) return;
      }
    }
  })();
  p.stdin.write(JSON.stringify({ id: "s", type: "get_state" }) + "\n" + JSON.stringify({ id: "m", type: "get_available_models" }) + "\n");
  p.stdin.flush();
  await Promise.race([done, Bun.sleep(15000)]);
  p.stdin.end(); p.kill();
  return out.s && out.m ? { model: out.s.model ?? null, models: out.m.models ?? [] } : null;
}
export async function ready(): Promise<{ ok: boolean; why?: string; warn?: string }> {
  const bin = process.env.WOHN_PI || Bun.which("pi");
  if (!bin) return { ok: false, why: "Pi isn't installed here" };
  const r = await askPi(bin);
  if (!r) return { ok: false, why: "Pi didn't answer when asked which model it has" };
  if (!r.models.length) return { ok: false, why: "Pi has no model it can use: log it in first (run pi, then /login), and choose again" };
  const provider = r.model?.provider ?? r.models[0]?.provider;
  let warnOff = false;
  try { warnOff = JSON.parse(readFileSync(`${AGENT_DIR()}/settings.json`, "utf8"))?.warnings?.anthropicExtraUsage === false; } catch {}
  return { ok: true, ...(provider === "anthropic" && !warnOff ? { warn: `Pi will use an Anthropic model. If that's a Claude Pro/Max login, Pi says: "${ANTHROPIC_WARNING}"` } : {}) };
}
