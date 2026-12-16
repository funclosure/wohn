// References in what you say (FUN-251, docs/44): "#Social media post" names a topic, "@yun" a session. Nothing is sent
// to them; the room adds a block at the end of the message, a line each, so the one you talk to can read them itself.

/** something a reference can name: the names it's found by, and its line in the block */
export interface Referable { kind: "topic" | "session"; id: string; names: string[]; line: string }

const BEFORE = /[\s([{"'“‘,;:]/;           // (what may stand before a # or @: else it's an email, a URL, "a#b")
const WORD = /[\p{L}\p{N}_-]/u;              // (what may not follow a name: "@yunx" isn't @yun)

/** the references in a text, in the order they're written, each once: the longest known name after each # and @ */
export function findRefs(text: string, all: Referable[]): { token: string; to: Referable }[] {
  const out: { token: string; to: Referable }[] = [], seen = new Set<string>();
  const low = text.toLowerCase();
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ((c !== "#" && c !== "@") || (i > 0 && !BEFORE.test(text[i - 1]))) continue;
    const kind = c === "#" ? "topic" : "session";
    let best: { name: string; to: Referable } | null = null;
    for (const r of all) {
      if (r.kind !== kind) continue;
      for (const n of r.names) {
        if (!n || (best && n.length <= best.name.length)) continue;
        if (!low.startsWith(n.toLowerCase(), i + 1)) continue;
        const after = text[i + 1 + n.length];
        if (after !== undefined && WORD.test(after) && WORD.test(n[n.length - 1])) continue;
        best = { name: n, to: r };
      }
    }
    if (!best) continue;
    const token = c + text.slice(i + 1, i + 1 + best.name.length);
    if (!seen.has(`${kind}:${best.to.id}`)) { seen.add(`${kind}:${best.to.id}`); out.push({ token, to: best.to }); }
    i += best.name.length;
  }
  return out;
}

export const REFS_HEAD = "[Wohn: what the person referred to above, for context. Nothing was sent to them; read them yourself if it helps]";
/** the text with its references' block after it (or as it was, with none) */
export function withRefs(text: string, all: Referable[]): string {
  const refs = findRefs(text, all);
  if (!refs.length) return text;
  return `${text.replace(/\s+$/, "")}\n\n${REFS_HEAD}\n${refs.map((r) => `${r.token} · ${r.to.line}`).join("\n")}`;
}
