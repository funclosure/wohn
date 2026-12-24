// A long line in a message can't freeze the page (FUN-307): every shape that once took time growing faster than the
// line's length (a heading's spaces, a fence, a table's separator, a run of backticks, unclosed links, bold or
// struck-through words, deep quotes and lists), at 100,000 characters, through the message's renderer and its short
// version. Each took from 0.6 s to hours (or overflowed the stack) before; now a few ms. And what they render is still
// the same.
//
// (How it's timed: each at a quarter of its length and at its whole, the best of five runs each, the two lengths taken
// in turn so a busy moment falls on both. Quick on its own (under 150 ms), or growing with the length (less than 8 times
// as long for 4 times the length: the old ones grew 16 times or more), and never past 3 s. Growing too fast, it's
// measured again, up to three times: a Mac busy with something else (a load of 50, 2026-12-24; the whole suite run at
// once, 2026-12-25) passes on a quieter try, and one that really grows faster than its length fails every time. Past
// 3 s it fails at once.)
import { expect, test } from "bun:test";
import { markdown, gist, inline } from "../web/src/ui/chat/md.ts";

const N = 100_000;
const SHAPES: Record<string, (n: number) => string> = {
  "a heading: '# a', spaces, a word": (n) => "# a" + " ".repeat(n) + "x",
  "a heading: spaces, closing marks, spaces, a word": (n) => "# a" + " ".repeat(n) + "#".repeat(n) + " ".repeat(n) + "x",
  "a fence: '```', spaces, a '`'": (n) => "```" + " ".repeat(n) + "`",
  "a table's separator: '- ', spaces, a word": (n) => "- " + " ".repeat(n) + "x",
  "a table's separator: '| -' many times": (n) => "a|b\n" + "| -".repeat(n / 3) + "x",
  "code: a run of backticks": (n) => "`".repeat(n),
  "code: a word, then a run of backticks (not a fence)": (n) => "a " + "`".repeat(n),
  "code: runs of backticks, each one longer": (n) => Array.from({ length: Math.round(Math.sqrt(2 * n)) }, (_, i) => "`".repeat(i + 1) + "a").join(""),
  "links: '<http://a' many times": (n) => "<http://a".repeat(n / 9),
  "links: '[' many times": (n) => "[".repeat(n),
  "links: '[a](' many times": (n) => "[a](".repeat(n / 4),
  "pictures: '![a](' many times": (n) => "![a](".repeat(n / 5),
  "bold: '**a ' many times, never closed": (n) => "**a ".repeat(n / 4),
  "bold: ' __a' many times": (n) => " __a".repeat(n / 4),
  "bold: '****a' many times": (n) => "****a".repeat(n / 5),
  "struck through: '~~a ' many times": (n) => "~~a ".repeat(n / 4),
  "quotes: '>' many times": (n) => ">".repeat(n),
  "lists: items, each indented one more": (n) => Array.from({ length: Math.round(Math.sqrt(2 * n)) }, (_, i) => " ".repeat(i) + "- a").join("\n"),
};

const took = (f: () => unknown) => { const t0 = performance.now(); f(); return performance.now() - t0; };
/** the best of five at each length, the runs in turn */
function times(f: (t: string) => unknown, quarter: string, whole: string) {
  let a = Infinity, b = Infinity;
  for (let k = 0; k < 5; k++) { a = Math.min(a, took(() => f(quarter))); b = Math.min(b, took(() => f(whole))); }
  return { a, b };
}
const grows = ({ a, b }: { a: number; b: number }) => b >= 150 && b / Math.max(a, 1) >= 8;
for (const [name, make] of Object.entries(SHAPES)) {
  test(`${name}: quick`, () => {
    const quarter = make(N / 4), whole = make(N);
    for (const f of [markdown, (t: string) => gist(t).html, inline]) {
      let t = times(f, quarter, whole);
      for (let again = 0; again < 2 && t.b < 3000 && grows(t); again++) t = times(f, quarter, whole);
      expect(t.b).toBeLessThan(3000);
      if (t.b >= 150) expect(t.b / Math.max(t.a, 1)).toBeLessThan(8);
    }
  }, 60_000);
}

test("headings read as before: closing marks, spaces, levels", () => {
  expect(markdown("# Title")).toBe("<h2>Title</h2>");
  expect(markdown("### Title ###")).toBe("<h4>Title</h4>");
  expect(markdown("## a # b ##  ")).toBe("<h3>a # b</h3>");
  expect(markdown("# Title#")).toBe("<h2>Title</h2>");
  expect(markdown("#Title")).toBe("<p>#Title</p>");
  expect(markdown("#      ")).toBe("<h2></h2>");               // (only spaces after it: an empty heading, as before)
  expect(gist("# Long" + " ".repeat(50) + "title").html).toBe("Long" + " ".repeat(50) + "title");
});

test("fences, tables, bold and links read as before", () => {
  expect(markdown("```ts\nconst a = 1;\n```")).toBe('<div class="code"><span class="lang">ts</span><pre><code>const a = 1;</code></pre></div>');
  expect(markdown("``` a`b")).not.toContain('class="code"');   // (a "`" after the marks: not a fence, as before)
  expect(markdown("~~~~\nx\n~~~~")).toBe('<div class="code"><pre><code>x</code></pre></div>');
  expect(markdown("| a | b |\n|:-|-:|\n| 1 | 2 |")).toContain('<th style="text-align:right">b</th>');
  expect(markdown("| a | b |\n| a | b |")).not.toContain("<table>");
  expect(inline("**bold** and __bold__ and ~~gone~~")).toBe("<strong>bold</strong> and <strong>bold</strong> and <del>gone</del>");
  expect(inline("**a *b* c**")).toBe("<strong>a <em>b</em> c</strong>");
  expect(inline("**a **b**")).toBe("<strong>a **b</strong>");
  expect(inline("``a`` and `b` and ```c` d```")).toBe("<code>a</code> and <code>b</code> and <code>c` d</code>");
  expect(inline("``a`")).toBe("`<code>a</code>");                    // (no "``" to close it: the run's last "`" opens)
  expect(inline("<https://example.com/a>")).toBe('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">https://example.com/a</a>');
  expect(inline("[the docs](https://example.com/a)")).toBe('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">the docs</a>');
  expect(inline("![a picture](https://example.com/p.png)")).toBe('<a href="https://example.com/p.png" target="_blank" rel="noopener noreferrer">a picture</a>');
});

test("quotes and lists nest 16 deep; deeper, their lines are words", () => {
  expect(markdown("> a\n> > b")).toBe("<blockquote><p>a</p><blockquote><p>b</p></blockquote></blockquote>");
  const deep = markdown(">".repeat(40) + " deep");
  expect(deep.split("<blockquote>").length - 1).toBe(16);
  expect(deep).toContain("deep");
});
