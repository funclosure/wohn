// A Markdown file you're shown, as a page (FUN-175; the person opened README.zh-TW.md from its slip and got raw text, and
// mojibake: it went out as text/markdown with no charset). The page's own renderer (web/src/ui/chat/md.ts) does the
// Markdown; on top of it, what a README uses that a chat reply doesn't:
// - the HTML GitHub allows in one, from a short list (p and div with align, a, img, picture and source, br, details,
//   summary, kbd, sub, sup), each rebuilt with only its safe attributes; anything else stays as text, comments go;
// - pictures shown, not made links, and links and pictures to files beside it (docs/x.png, README.zh-TW.md), which the
//   server serves from the file's own folder (main.ts, /api/shown/file/<id>/…).
// The page runs no script (its Content-Security-Policy has none), so nothing in a file can act in Wohn.
import { markdown } from "../web/src/ui/chat/md.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** a link's or a picture's address: the web, or a path beside the file (no scheme, not up and out by //) */
const okUrl = (u: string) => (/^(https?:|mailto:)/i.test(u) || (!/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith("//")) ? u : null);
const away = (u: string) => (/^https?:/i.test(u) ? ` target="_blank" rel="noopener noreferrer"` : "");

const TAGS: Record<string, string[]> = {
  p: ["align"], div: ["align"], a: ["href", "title"], img: ["src", "alt", "width", "height", "title"], picture: [],
  source: ["media", "srcset"], br: [], details: ["open"], summary: [], kbd: [], sub: [], sup: [], b: [], i: [], em: [], strong: [],
};
function tag(raw: string): string | null {
  const m = raw.match(/^<(\/?)([a-zA-Z]+)([^>]*)>$/);
  if (!m) return null;
  const [, close, name0, rest] = m, name = name0.toLowerCase(), allowed = TAGS[name];
  if (!allowed) return null;
  if (close) return `</${name}>`;
  let attrs = "";
  for (const a of rest.matchAll(/([a-zA-Z-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const k = a[1].toLowerCase(), v = a[3] ?? a[4] ?? a[5] ?? "";
    if (!allowed.includes(k)) continue;
    if (k === "href" || k === "src" || k === "srcset") { const u = okUrl(v.trim()); if (!u) continue; attrs += ` ${k}="${esc(u)}"`; if (k === "href") attrs += away(u); continue; }
    if (k === "align" && !/^(left|center|right)$/i.test(v)) continue;
    if ((k === "width" || k === "height") && !/^\d+%?$/.test(v)) continue;
    attrs += k === "open" ? " open" : ` ${k}="${esc(v)}"`;
  }
  return `<${name}${attrs}>`;
}

export function mdPage(text: string, title: string): string {
  const keep: string[] = [];
  const hold = (html: string) => `\uE000${keep.push(html) - 1}\uE001`;
  // outside fenced code and code spans only
  const body = text.replace(/<!--[\s\S]*?-->/g, "").split(/(^```[\s\S]*?^```[^\n]*$)/m).map((part, i) => i % 2 ? part : part
    .replace(/(`+)[\s\S]*?\1|<\/?[a-zA-Z]+[^>]*>|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
      (m, ticks, alt, src, label, href) => {
        if (ticks) return m;
        if (src !== undefined) { const u = okUrl(src); return u ? hold(`<img src="${esc(u)}" alt="${esc(alt)}">`) : m; }
        if (href !== undefined) {
          if (/^(https?:|mailto:)/i.test(href)) return m;                     // (md.ts makes those)
          const u = okUrl(href); return u ? hold(`<a href="${esc(u)}">`) + label + hold("</a>") : m;
        }
        const t = tag(m); return t ? hold(t) : m;
      })).join("");
  // (md.ts puts a reply's headings one level down, # as h2; a page has its own h1)
  const html = markdown(body).replace(/<(\/?)h([2-6])>/g, (_, c, n) => `<${c}h${Number(n) - 1}>`).replace(/\uE000(\d+)\uE001/g, (_, n) => keep[Number(n)]);
  return `<!DOCTYPE html><html lang="und"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><link rel="icon" type="image/svg+xml" href="/favicon.svg"><style>${CSS}</style></head><body><main class="md">${html}</main></body></html>`;
}

// GitHub's reading page, roughly, in Wohn's paper colours
const CSS = `
:root { color-scheme: light dark; --ink: #1f1c18; --quiet: #6b6359; --line: rgba(31,28,24,.14); --wash: rgba(31,28,24,.06); --link: #8d5a22; --paper: #fbf8f2; }
@media (prefers-color-scheme: dark) { :root { --ink: #ece6dc; --quiet: #a59c90; --line: rgba(236,230,220,.16); --wash: rgba(236,230,220,.08); --link: #e0a865; --paper: #1d1a17; } }
html { background: var(--paper); }
body { margin: 0; padding: 40px 20px 80px; color: var(--ink); font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Noto Sans TC", sans-serif; }
main { max-width: 860px; margin: 0 auto; }
main > :first-child { margin-top: 0; }
h1, h2, h3, h4, h5, h6 { line-height: 1.3; font-weight: 650; margin: 1.6em 0 .6em; }
h1, h2 { padding-bottom: .3em; border-bottom: 1px solid var(--line); }
h1 { font-size: 2em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
p, ul, ol, blockquote, .table, .code, details { margin: 0 0 1em; }
ul, ol { padding-left: 2em; } li { margin: .25em 0; } li.task { list-style: none; margin-left: -1.4em; }
a { color: var(--link); text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
code { font: .88em ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--wash); padding: .15em .4em; border-radius: 6px; }
.code { border-radius: 8px; background: var(--wash); }
pre { margin: 0; padding: 14px 16px; overflow-x: auto; font: 13.5px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
pre code { background: none; padding: 0; font-size: inherit; }
.lang, .code-copy { display: none; }
blockquote { padding: 0 1em; border-left: 4px solid var(--line); color: var(--quiet); }
hr { border: 0; border-top: 1px solid var(--line); margin: 1.6em 0; }
.table { overflow-x: auto; } table { border-collapse: collapse; }
th, td { padding: 6px 13px; border: 1px solid var(--line); } th { font-weight: 650; }
kbd { font: .85em ui-monospace, monospace; padding: .1em .4em; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 5px; }
[align="center"] { text-align: center; } [align="right"] { text-align: right; }
`;
