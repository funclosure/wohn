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

/** voice mode reads the first part of a reply by itself (FUN-333): about this many characters, to a sentence end */
export const FIRST_PART = 600;

/** where the first part of a reading ends: at a sentence end near `max` characters; the whole when little would be
 *  left over. Listen carries on from there. */
export function firstPartEnd(prose: string, max = FIRST_PART): number {
  if (prose.length <= max * 1.3) return prose.length;
  const ends = /[.?!](?=\s)|[。？！]|\n/g;
  let best = -1, after = -1;
  for (let m; (m = ends.exec(prose)); ) {
    const at = m.index + 1;
    if (at <= max) best = at;
    else { after = at; break; }
  }
  if (best > max / 3) return best;
  if (after > 0 && after <= max * 2) return after;
  const cut = prose.slice(0, max).replace(/\s+\S*$/, "");
  return cut.length || max;
}

/** the room's note before a message the person spoke in voice mode (FUN-332/333): the session answers for the ear;
 *  one short line first, read aloud as soon as it's written (FUN-343) */
export const SPOKEN_NOTE = "[Spoken in Wohn: the person said this aloud, and your reply will be read aloud to them. Before looking anything up, write one short line first: what you'll do, or the answer. It's read aloud as soon as your message is saved, and that waits for every command written in the same message, so follow it with one short command at most, or none. Then keep the answer short and plain. Speech recognition can mishear words: check with them before doing anything hard to undo.]";
/** the note, as it reads now or read before (its words change; an old message keeps the old ones) */
const NOTE = /^\[Spoken in Wohn:[^\]]*\][ \t]*\n?/;
/** your line as the chat shows it: the room's note on a spoken message left out, and the line marked spoken */
export function unSpoken<T extends { items: { who: string; text: string; spoken?: boolean }[]; queue?: { text: string }[] }>(read: T): T {
  for (const it of read.items) if (it.who === "you" && NOTE.test(it.text)) { it.text = it.text.replace(NOTE, ""); it.spoken = true; }
  for (const q of read.queue ?? []) if (NOTE.test(q.text)) q.text = q.text.replace(NOTE, "");
  return read;
}
/** the first line of a spoken turn, read aloud at once: its first sentence or two, about 200 letters (FUN-343) */
export const LEAD_PART = 200;
