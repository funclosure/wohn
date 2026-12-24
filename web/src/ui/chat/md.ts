// Markdown, as Claude writes it, to HTML that is safe to put in the page. An earlier hub app renders with marked + DOMPurify
// (gfm, breaks); Wohn takes no new dependency, so this is a small renderer of its own for the same subset: fenced
// code, headings, lists (nested, ordered, tasks), quotes, tables, rules, paragraphs with line breaks; inline code,
// bold, italic, strikethrough, links and bare URLs. Everything is escaped first, and only these tags are made, so
// nothing in a reply can run in the page. Links open in a new tab; pictures in Markdown become links (no remote
// loads from a reply).

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeUrl = (u: string) => (/^(https?:|mailto:)/i.test(u) ? u : null);

// ---------- inline ----------
// (what's put aside is one list for the whole line, a link's label included: a label's code is put aside before the
// label is read, so a list of its own couldn't find it again and showed "undefined", FUN-291)
export const inline = (src: string): string => line(src, []);
function line(src: string, keep: string[]): string {
  const hold = (html: string) => `\u0000${keep.push(html) - 1}\u0000`;
  // code spans first: nothing inside them is Markdown
  let s = codeSpans(src, (code) => hold(`<code>${esc(code.replace(/^ (.*) $/, "$1"))}</code>`))
    .replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, (_, c) => hold(esc(c)))
    // pictures, as links; then links
    // (a label or an address doesn't run over another bracket: from each "[" of "[[[…" or "[a](" many times, one that
    // could took time growing with the square of the line's length, FUN-307)
    .replace(/!\[([^\][]*)\]\(([^)\s[\]]+)(?:\s+"[^"]*")?\)/g, (m, alt, url) => {
      const u = safeUrl(url);
      return u ? hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(alt || "picture")}</a>`) : m;
    })
    .replace(/\[([^\][]+)\]\(([^)\s[\]]+)(?:\s+"[^"]*")?\)/g, (m, label, url) => {
      const u = safeUrl(url);
      return u ? hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${line(label, keep)}</a>`) : m;
    })
    // (an address in <…> doesn't run over another "<": "<http://a" many times took time growing with the square of the
    // line's length, FUN-307)
    .replace(/<(https?:\/\/[^\s<>]+)>/g, (_, u) => hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`))
    // (bare ones too, inside bold, italic or struck through: FUN-221: "the link is not tappable?")
    .replace(/(^|[\s(*_~|])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"*_~])/g, (_, pre, u) => pre + hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`));
  s = pairs(pairs(esc(s), "*", "strong"), "_", "strong", true)
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/g, "$1<em>$2</em>")
    .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, "$1<em>$2</em>");
  s = pairs(s, "~", "del");
  const back = (t: string): string => t.replace(/\u0000(\d+)\u0000/g, (_, i) => back(keep[Number(i)] ?? ""));
  return back(s);
}

// Bold ("**", or "__" between words) and struck through ("~~"), as the patterns /\*\*(?=\S)([\s\S]*?\S)\*\*/g,
// /(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g and /~~(?=\S)([\s\S]*?\S)~~/g found them, in time growing with the line's
// length: from each "**" of "**a **a…", never closed, they looked through the rest of the line (FUN-307). A closing
// pair doesn't depend on where it opened, so each opening pair takes the first closing one at least a character on,
// and when there's none, no later one has any either.
function pairs(s: string, c: string, tag: string, words = false): string {
  const space = (ch: string | undefined) => ch === undefined || /\s/.test(ch);
  const word = (ch: string | undefined) => ch !== undefined && /\w/.test(ch);
  const closing: number[] = [];
  for (let q = 1; q + 1 < s.length; q++) if (s[q] === c && s[q + 1] === c && !space(s[q - 1]) && !(words && word(s[q + 2]))) closing.push(q);
  let out = "", from = 0, k = 0;
  for (let p = 0; p + 2 < s.length; p++) {
    if (s[p] !== c || s[p + 1] !== c || space(s[p + 2])) continue;
    if (words && p > 0 && (p - 1 < from || word(s[p - 1]))) continue;   // ("__" after a word, or right after the last pair: not one)
    while (k < closing.length && closing[k] < p + 3) k++;
    if (k === closing.length) break;
    const q = closing[k];
    out += `${s.slice(from, p)}<${tag}>${s.slice(p + 2, q)}</${tag}>`;
    from = q + 2;
    p = q + 1;
  }
  return out + s.slice(from);
}

/** Code spans, as the pattern /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g found them, in time growing with the line's length
 *  (from each "`" of a long run, that pattern looked through the rest of the run: 13 s for 100,000, FUN-307). A run of
 *  backticks opens a span closed by the next run just as long; with none, the run's last backticks may (its first ones
 *  stay as they are), the longest that can. */
function codeSpans(src: string, onCode: (code: string) => string): string {
  const runs: { at: number; n: number }[] = [];
  for (let i = 0; i < src.length;) {
    if (src[i] !== "`") { i++; continue; }
    let j = i;
    while (src[j] === "`") j++;
    runs.push({ at: i, n: j - i });
    i = j;
  }
  if (runs.length < 2) return src;
  const ofLength = new Map<number, number[]>();               // a run's length → the runs that long, in order
  runs.forEach((run, k) => { const l = ofLength.get(run.n); if (l) l.push(k); else ofLength.set(run.n, [k]); });
  const nextOf = (n: number, after: number): number => {      // the first run n long after this one, or -1
    const l = ofLength.get(n);
    if (!l) return -1;
    let lo = 0, hi = l.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (l[mid] <= after) lo = mid + 1; else hi = mid; }
    return lo < l.length ? l[lo] : -1;
  };
  let out = "", from = 0;
  for (let k = 0; k < runs.length;) {
    const { at, n } = runs[k];
    let m = n, close = -1;
    for (; m >= 1 && close < 0; m--) close = nextOf(m, k);
    if (close < 0) { k++; continue; }
    m++;                                                        // (the length that closed)
    out += src.slice(from, at + n - m) + onCode(src.slice(at + n, runs[close].at));
    from = runs[close].at + m;
    k = close + 1;
  }
  return out + src.slice(from);
}

// ---------- blocks ----------
// (a fence and a table's separator line in plain code too: their patterns, /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/ and
// /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, took time growing with the square of a line's length on "```", spaces
// and a "`", or "- ", spaces and a word, FUN-307. The same answers, in time growing with the length only.)
function fence(line: string): { mark: string; lang: string } | null {
  const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
  if (!m) return null;
  const rest = line.slice(m[0].length);
  if (rest.includes("`")) return null;
  return { mark: m[1], lang: /^\s*([\w+#.-]*)/.exec(rest)![1] };
}
function tableSep(line: string): boolean {
  let r = line.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|")) r = r.slice(0, -1);
  return r.split("|").every((c) => /^:?-+:?$/.test(c.trim()));
}
// (a heading's opening marks by a pattern, its end in plain code: one pattern for both, /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
// took time growing with the cube of a line's length, so "# a", 8,000 spaces and a word froze the page for a minute,
// and again on every reload, FUN-307. The same headings as that pattern, in time growing with the length only.)
const HEADING_OPEN = /^ {0,3}(#{1,6})\s+/;
function heading(line: string): { level: number; text: string } | null {
  const m = HEADING_OPEN.exec(line);
  if (!m) return null;
  let t = line.slice(m[0].length).trimEnd(), k = t.length;
  while (k > 0 && t[k - 1] === "#") k--;               // (the closing marks, then the spaces before them)
  t = t.slice(0, k).trimEnd();
  return { level: m[1].length, text: t };
}
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}>\s?/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const indentOf = (l: string) => l.match(/^\s*/)![0].replace(/\t/g, "    ").length;

function cells(row: string): string[] {
  let r = row.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|") && !r.endsWith("\\|")) r = r.slice(0, -1);
  const out: string[] = [];
  let cur = "", code = false;
  for (let i = 0; i < r.length; i++) {
    const c = r[i];
    if (c === "`") code = !code;
    if (c === "\\" && r[i + 1] === "|") { cur += "|"; i++; continue; }
    if (c === "|" && !code) { out.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}

// (quotes and lists nest NEST deep at most; deeper, their lines are words: 100,000 ">" in a line nested past the
// page's stack, and 3,000 items each indented one more took 18 s, FUN-307)
const NEST = 16;
function blocks(lines: string[], depth = 0): string {
  const out: string[] = [];
  let i = 0;
  const para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    out.push(`<p>${para.map((l) => inline(l.trim())).join("<br>")}</p>`);
    para.length = 0;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { flush(); i++; continue; }
    let m: RegExpExecArray | null;
    const f = fence(line);
    if (f) {
      flush();
      const { mark, lang } = f, ind = indentOf(line), body: string[] = [];
      const closing = new RegExp(`^ {0,3}${mark[0]}{${mark.length},}\\s*$`), lead = new RegExp(`^ {0,${ind}}`);
      i++;
      while (i < lines.length && !closing.test(lines[i])) {
        body.push(lines[i].replace(lead, ""));
        i++;
      }
      i++;
      out.push(`<div class="code">${lang ? `<span class="lang">${esc(lang)}</span>` : ""}<pre><code>${esc(body.join("\n"))}</code></pre></div>`);
      continue;
    }
    const h = heading(line);
    if (h) { flush(); const n = Math.min(h.level + 1, 6); out.push(`<h${n}>${inline(h.text)}</h${n}>`); i++; continue; }
    if (RULE.test(line)) { flush(); out.push("<hr>"); i++; continue; }
    if (depth < NEST && QUOTE.test(line)) {
      flush();
      const body: string[] = [];
      while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || body.length)) {
        if (!QUOTE.test(lines[i]) && (ITEM.test(lines[i]) || fence(lines[i]))) break;
        body.push(lines[i].replace(QUOTE, "")); i++;
      }
      out.push(`<blockquote>${blocks(body, depth + 1)}</blockquote>`);
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && tableSep(lines[i + 1]) && lines[i + 1].includes("-")) {
      flush();
      const head = cells(line), align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) { rows.push(cells(lines[i])); i++; }
      const td = (tag: string, c: string, j: number) => `<${tag}${align[j] ? ` style="text-align:${align[j]}"` : ""}>${inline(c)}</${tag}>`;
      out.push(`<div class="table"><table><thead><tr>${head.map((c, j) => td("th", c, j)).join("")}</tr></thead><tbody>${
        rows.map((r) => `<tr>${head.map((_, j) => td("td", r[j] ?? "", j)).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (depth < NEST && (m = ITEM.exec(line)) && (!para.length || !/^\s/.test(line))) {
      flush();
      const base = indentOf(line), ordered = /\d/.test(m[2]);
      const start = ordered ? parseInt(m[2], 10) : 1;
      const items: string[][] = [];
      while (i < lines.length) {
        const l = lines[i], im = ITEM.exec(l);
        if (im && indentOf(l) === base && /\d/.test(im[2]) === ordered) { items.push([im[3]]); i++; continue; }
        if (!l.trim()) {
          // a blank line: the list goes on if the next line is indented under it or is the next item
          const nx = lines[i + 1];
          if (nx !== undefined && nx.trim() && (indentOf(nx) > base || (ITEM.test(nx) && indentOf(nx) === base))) { items[items.length - 1].push(""); i++; continue; }
          break;
        }
        if (indentOf(l) > base) { items[items.length - 1].push(l); i++; continue; }
        if (!im && !fence(l) && !heading(l) && !QUOTE.test(l) && items.length && items[items.length - 1].at(-1)?.trim()) { items[items.length - 1].push(l); i++; continue; }
        break;
      }
      const lis = items.map((body) => {
        const head = [body[0]];
        let k = 1;
        while (k < body.length && body[k].trim() && !ITEM.test(body[k]) && !fence(body[k])) head.push(body[k++].trim());
        let task = "";
        const t = /^\[([ xX])\]\s+/.exec(head[0]);
        if (t) { task = `<input type="checkbox" disabled${t[1] !== " " ? " checked" : ""}> `; head[0] = head[0].slice(t[0].length); }
        const rest = body.slice(k);
        while (rest.length && !rest[rest.length - 1].trim()) rest.pop();
        const nested = rest.some((l) => l.trim()) ? blocks(dedent(rest), depth + 1) : "";
        const first = head.map(inline).join("<br>");
        return `<li${task ? ' class="task"' : ""}>${task}${rest.length && !rest[0].trim() ? `<p>${first}</p>` : first}${nested}</li>`;
      });
      out.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ""}>${lis.join("")}</ol>` : `<ul>${lis.join("")}</ul>`);
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return out.join("");
}
function dedent(lines: string[]): string[] {
  const n = lines.reduce((n, l) => (l.trim() ? Math.min(n, indentOf(l)) : n), Infinity);   // (not Math.min(...): a long list overflows it)
  return lines.map((l) => l.replace(/\t/g, "    ").slice(Math.min(n, indentOf(l))));
}

export function markdown(text: string): string {
  return blocks(String(text ?? "").replace(/\r\n?/g, "\n").split("\n"));
}

// A short, plain version for a strip over the scene: no code blocks or tables, one paragraph's worth of words.
/** a line cut short mid-way: close what the cut left open (bold, italics, code, struck through) and unwrap a link it
 *  went into, so it renders, not shows its marks (FUN-194: '… and **"No, and tell…') */
function closeCut(l: string): string {
  l = l.replace(/\[([^\]]*)\]\([^)]*$/, "$1").replace(/\[([^\]]*)$/, "$1").replace(/[*_~`]+$/, "").trimEnd();
  const odd = (re: RegExp, t: string) => ((t.match(re) ?? []).length % 2 === 1);
  let tail = "";
  const code = odd(/`/g, l);
  if (code) tail = "`" + tail;
  const bare = l.replace(/`[^`]*`?/g, "");                 // (marks inside code don't count)
  if (odd(/\*\*/g, bare)) tail = "**" + tail;
  if (odd(/~~/g, bare)) tail = "~~" + tail;
  if (odd(/(?<![*\w])\*(?!\*)|(?<!\*)\*(?![*\w])/g, bare.replace(/\*\*/g, ""))) tail = "*" + tail;
  return l + tail;
}
/** a message as plain words on one line, for a short version of it (the chat card, FUN-148): no list dashes, headings,
 *  quote marks, bold or code marks, a mark without its other half included; list items apart by " · " */
export function plainLine(text: string): string {
  const out: string[] = [];
  for (const raw of String(text ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    if (fence(raw)) continue;
    const item = /^\s*([-*+•]|\d+[.)])\s+/.test(raw);
    const l = (heading(raw)?.text ?? raw).replace(QUOTE, "").replace(/^\s*([-*+•]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "")
      .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2").replace(/\*\*|__/g, "").replace(/`([^`]*)`/g, "$1").replace(/`/g, "").trim();
    if (l) out.push((item && out.length ? "· " : "") + l);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}
export function gist(text: string, max = 220): { html: string; more: boolean } {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const words: string[] = [];
  let more = false, inCode = false, len = 0;
  for (const raw of lines) {
    if (fence(raw)) { inCode = !inCode; if (inCode) { words.push("⟨code⟩"); more = true; } continue; }
    if (inCode) continue;
    if (tableSep(raw)) { more = true; continue; }
    let l = (heading(raw)?.text ?? raw).replace(QUOTE, "").replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "· ").trim();
    if (!l) { if (words.length) words.push("\n"); continue; }
    if (l.includes("|") && /^\|/.test(l)) { more = true; continue; }
    if (len + l.length > max) { l = closeCut(l.slice(0, Math.max(0, max - len)).replace(/\s+\S*$/, "")) + "…"; words.push(l); more = true; break; }
    words.push(l); len += l.length;
  }
  if (!more && lines.length > 8) more = true;
  const joined = words.join("\n").replace(/\n{2,}/g, "\n").trim();
  return { html: joined.split("\n").map(inline).join("<br>"), more };
}
