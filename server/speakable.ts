// What a reply sounds like read aloud (FUN-333): its prose only. Code, tables, pictures, paths, addresses and commit
// hashes are for the eye; markdown's marks are dropped, links keep their words. And the language to read it in.

/** the most characters one reading sends; a longer reply is cut at the last sentence end before it */
export const READ_MAX = 5000;

const CJK = /[㐀-鿿豈-﫿]/g;
const LETTER = /\p{L}/gu;

/** "zh" when Chinese characters make up a fifth of the letters, else "en": the language the voice is told to read */
export function speechLanguage(text: string): "en" | "zh" {
  const cjk = text.match(CJK)?.length ?? 0, letters = text.match(LETTER)?.length ?? 0;
  return letters > 0 && cjk / letters >= 0.2 ? "zh" : "en";
}

/** something only an eye wants: a path, an address, a commit hash, a file name with its line */
const forTheEye = (s: string) =>
  /^(~|\.{0,2}\/)\S*$|^[\w.-]+\/[\w./-]+(:\d+)?$|^https?:\/\/\S+$|^[0-9a-f]{7,40}$|^[\w-]+\.(ts|tsx|js|json|md|css|html|swift|py|go|sh|toml|yaml|yml)(:\d+)?$/i.test(s);

/** the reply's prose, plain, at most `max` characters, cut at a sentence end; empty when nothing in it is prose */
export function speakableText(body: string, max = READ_MAX): string {
  const prose = String(body ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?(?:^\1[ \t]*$|(?![\s\S]))/gm, "\n")      // fences, closed or running to the end
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")                                           // pictures
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")                                        // links keep their words
    .replace(/`([^`\n]+)`/g, (_, c: string) => (forTheEye(c.trim()) ? "" : c))
    .replace(/^[ \t]*\|.*\|[ \t]*$/gm, "")                                          // tables, row by row
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/gm, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(?<![\w*])[*_](?!\s)(.+?)(?<!\s)[*_](?![\w*])/g, "$1")
    .replace(/^[-*_]{3,}\s*$/gm, "")
    .replace(/\S+/g, (w) => { const bare = w.replace(/^[(“"']+|[)”"',.;:!?]+$/g, ""); return bare && forTheEye(bare) ? w.replace(bare, "") : w; })
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([,.;:!?，。；：！？])/g, "$1")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (prose.length <= max) return prose;
  const cut = prose.slice(0, max);
  const end = Math.max(...[". ", "? ", "! ", "。", "？", "！", "\n"].map((s) => cut.lastIndexOf(s)));
  return (end > max / 2 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "")).trim();
}
