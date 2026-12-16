// Parts as code (FUN-209, stage 2 of FUN-179): the person's own things, ~/.wohn/parts/<name>.ts, each built from the
// kit (web/src/parts/kit.ts) and loaded live into the open room. Here they're read, checked and served to the page as
// plain JavaScript; the page builds them, and says how that went (partState), which `wohn parts` shows.
//
// What a part may do: draw. So it may import nothing but the kit's types, and it may not reach the network, files,
// storage or the page (fetch, WebSocket, document, localStorage, eval and their like are refused, with a line saying
// which). Every loop is guarded, so one that runs on and on stops with an error rather than freezing the room. This is a
// guard against mistakes in the person's own files, not a sandbox for strangers' code.
import { readdirSync, statSync, readFileSync, existsSync } from "node:fs";
import { WOHN_HOME } from "./world.ts";

export const PARTS = `${WOHN_HOME}/parts`;
export const partName = (n: string) => /^[a-z0-9][a-z0-9-]{0,40}$/.test(n);
/** the parts in the folder, each with its version (when it was last saved) */
export function partsNow(): { name: string; v: number }[] {
  if (!existsSync(PARTS)) return [];
  const out: { name: string; v: number }[] = [];
  for (const f of readdirSync(PARTS)) {
    const m = /^([a-z0-9][a-z0-9-]{0,40})\.ts$/.exec(f);
    if (!m) continue;
    try { out.push({ name: m[1], v: Math.round(statSync(`${PARTS}/${f}`).mtimeMs) }); } catch {}
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** how each part last went when the page built it */
export const partState = new Map<string, { v: number; ok: boolean; error?: string; at: number; standsIn?: string; overlaps?: string[] }>();

const tr = new Bun.Transpiler({ loader: "ts", target: "browser" });
const REFUSED = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "require", "eval", "Function", "localStorage", "sessionStorage", "indexedDB", "document", "window", "globalThis", "navigator", "location", "Worker", "postMessage", "opener"];
/** a part as the page can run it, or what's wrong with it */
export function partJs(name: string): { js: string } | { error: string } {
  if (!partName(name)) return { error: "a part's name is small letters, digits and dashes" };
  let src: string;
  try { src = readFileSync(`${PARTS}/${name}.ts`, "utf8"); } catch { return { error: `no part called ${name}` }; }
  let js: string;
  try { js = tr.transformSync(src); } catch (e) { return { error: `it doesn't read as TypeScript: ${String((e as Error).message ?? e).split("\n")[0]}` }; }
  // imports: the kit's types are gone by now; the kit itself comes as the build's argument, so any import left is refused
  js = js.replace(/^\s*import\s[^;]*?from\s*["']wohn\/kit["'];?\s*$/gm, "");
  const imp = /^\s*(import|export\s[^;]*\sfrom)\b.*$/m.exec(js) ?? /\bimport\s*\(/.exec(js);
  if (imp) return { error: `a part imports nothing: the kit comes to it as its build's argument ("${imp[0].trim().slice(0, 60)}")` };
  const code = stripStrings(js);
  for (const w of REFUSED) if (new RegExp(`(^|[^.\\w$])${w}\\b`).test(code)) return { error: `a part can only draw: "${w}" isn't allowed in one` };
  return { js: guardLoops(js) };
}
// (the code with its strings, template strings and comments blanked, for the checks above)
function stripStrings(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => " ".repeat(m.length));
}
/** every loop counts its turns; past two million in one build, it stops with an error */
function guardLoops(js: string): string {
  const code = stripStrings(js);
  const ins: { at: number; text: string }[] = [];
  const re = /\b(for|while)\s*\(|\bdo\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (m[0].startsWith("do")) { ins.push({ at: m.index + m[0].length, text: "__wohnTurn();" }); continue; }
    // the condition's closing bracket, then the body: a block (the guard first in it), or one statement (put in a block)
    let i = m.index + m[0].length, depth = 1;
    for (; i < code.length && depth; i++) { if (code[i] === "(") depth++; else if (code[i] === ")") depth--; }
    let j = i; while (j < code.length && /\s/.test(code[j])) j++;
    if (code[j] === "{") { ins.push({ at: j + 1, text: "__wohnTurn();" }); continue; }
    let k = j, d = 0;
    for (; k < code.length; k++) { const c = code[k]; if ("([{".includes(c)) d++; else if (")]}".includes(c)) { if (d === 0) break; d--; } else if (c === ";" && d === 0) { k++; break; } }
    ins.push({ at: j, text: "{__wohnTurn();" }, { at: k, text: "}" });
  }
  let out = js;
  for (const x of ins.sort((a, b) => b.at - a.at)) out = out.slice(0, x.at) + x.text + out.slice(x.at);
  return `let __wohnTurns = 0; const __wohnTurn = () => { if (++__wohnTurns > 2e6) throw new Error("it runs on and on (a loop that doesn't end?)"); };\n${out}`;
}

// ---------- making a built-in yours (FUN-210): `wohn own sofa` copies it into parts/, `wohn unown sofa` goes back ----------
// A built-in written as a part on the kit (web/src/parts/builtin/<name>.ts) is copied as its code, with the colours the
// room is dressed in written into it. Any other built-in is copied as a part that starts from it as it's dressed
// (k.builtin). Beside the copy, parts/.builtin/<name>.ts keeps the built-in as it was copied, so that when Wohn's own
// changes in an update, `wohn parts` can say so, and show what changed.
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { OWNABLE, builtinLook } from "../web/src/parts/builtin/looks.ts";
import type { Design } from "../web/src/design.ts";

const BUILTINS = `${import.meta.dir}/../web/src/parts/builtin`;
const KEPT = `${PARTS}/.builtin`;
const hex = (v: unknown) => (typeof v === "number" ? "0x" + v.toString(16).padStart(6, "0") : JSON.stringify(v));
/** the built-in's own text, as Wohn has it now ("" for one that starts from the built-in as it's dressed) */
function builtinText(name: string): string {
  if (!OWNABLE[name]?.source) return "";
  try { return readFileSync(`${BUILTINS}/${name}.ts`, "utf8"); } catch { return ""; }
}
export function own(name: string, dress: Design | undefined): { ok: true; file: string; label: string } | { error: string } {
  const o = OWNABLE[name];
  if (!o) return { error: `"${name}" isn't one that can be made yours (these can: ${Object.keys(OWNABLE).join(", ")})` };
  const file = `${PARTS}/${name}.ts`;
  if (existsSync(file)) return { error: `${o.label} is yours already: ${file}` };
  mkdirSync(PARTS, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  let text: string;
  const src = builtinText(name);
  if (src) {
    const look = builtinLook(name, dress);
    text = src
      .replace(/^import type \{ Kit \} from "[^"]+";$/m, 'import type { Kit } from "wohn/kit";')
      .replace(/^export const look\b[^=]*=\s*\{.*\};$/m, (line) => (look ? `export const look = { ${Object.entries(look).map(([k, v]) => `${k}: ${hex(v)}`).join(", ")} };` : line));
    text = `// Made yours from Wohn's built-in ${name}, ${day}, as the room was dressed then. Change anything here: the room\n// rebuilds it when you save. \`wohn unown ${name}\` goes back to the built-in. (Writing a part: docs/29-writing-a-part.md)\n${text}`;
    mkdirSync(KEPT, { recursive: true });
    writeFileSync(`${KEPT}/${name}.ts`, src);
  } else {
    text = `// Made yours from Wohn's built-in ${name}, ${day}. It starts from the built-in as the room is dressed (k.builtin); change it
// here (k.paint to recolour, k.size to resize, or build your own from the kit instead). The room rebuilds it when you
// save. \`wohn unown ${name}\` goes back to the built-in. (Writing a part: docs/29-writing-a-part.md)
import type { Kit } from "wohn/kit";

export const kit = 1;

export default function (k: Kit) {
  const it = k.builtin("${name}");
  return it;
}
`;
  }
  writeFileSync(file, text);
  return { ok: true, file, label: o.label };
}
export function unown(name: string): { ok: true; label: string } | { error: string } {
  const o = OWNABLE[name], file = `${PARTS}/${name}.ts`;
  if (!existsSync(file)) return { error: `${o?.label ?? name} isn't yours: there's no ${file}` };
  rmSync(file);
  rmSync(`${KEPT}/${name}.ts`, { force: true });
  return { ok: true, label: o?.label ?? name };
}
/** for a built-in made yours: whether Wohn's own has changed since it was copied */
export function ownedState(name: string): { owned: string; moved?: true } | null {
  const o = OWNABLE[name];
  if (!o) return null;
  const now = builtinText(name);
  let then = "";
  try { then = readFileSync(`${KEPT}/${name}.ts`, "utf8"); } catch {}
  return { owned: o.label, ...(now && then && now !== then ? { moved: true as const } : {}) };
}
/** what changed in Wohn's built-in since it was made yours */
export async function builtinDiff(name: string): Promise<string> {
  if (!existsSync(`${KEPT}/${name}.ts`) || !builtinText(name)) return "";
  const p = Bun.spawn(["git", "diff", "--no-index", "--no-color", `${KEPT}/${name}.ts`, `${BUILTINS}/${name}.ts`], { stdout: "pipe", stderr: "pipe" });
  return (await new Response(p.stdout).text()).trim();
}
