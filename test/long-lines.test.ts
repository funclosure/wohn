// A long line in a message can't freeze the page (FUN-307): every shape that once took time growing faster than the
// line's length (a heading's spaces, a fence, a table's separator, a run of backticks, unclosed links, bold or
// struck-through words, deep quotes and lists), at 100,000 characters, through the message's renderer and its short
// version. Each took from 0.6 s to hours (or overflowed the stack) before; now a few ms. (The best of three runs is
// timed, so a busy machine doesn't fail it.) And what they render is still the same.
import { expect, test } from "bun:test";
import { markdown, gist, inline } from "../web/src/ui/chat/md.ts";

const N = 100_000, sp = " ".repeat(N);
const SHAPES: Record<string, string> = {
  "a heading: '# a', spaces, a word": "# a" + sp + "x",
  "a heading: spaces, closing marks, spaces, a word": "# a" + sp + "#".repeat(N) + sp + "x",
  "a fence: '```', spaces, a '`'": "```" + sp + "`",
  "a table's separator: '- ', spaces, a word": "- " + sp + "x",
  "a table's separator: '| -' many times": "a|b\n" + "| -".repeat(N / 3) + "x",
  "code: a run of backticks": "`".repeat(N),
  "code: a word, then a run of backticks (not a fence)": "a " + "`".repeat(N),
  "code: runs of backticks, each one longer": Array.from({ length: 440 }, (_, i) => "`".repeat(i + 1) + "a").join(""),
  "links: '<http://a' many times": "<http://a".repeat(N / 9),
  "links: '[' many times": "[".repeat(N),
  "links: '[a](' many times": "[a](".repeat(N / 4),
  "pictures: '![a](' many times": "![a](".repeat(N / 5),
  "bold: '**a ' many times, never closed": "**a ".repeat(N / 4),
  "bold: ' __a' many times": " __a".repeat(N / 4),
  "bold: '****a' many times": "****a".repeat(N / 5),
  "struck through: '~~a ' many times": "~~a ".repeat(N / 4),
  "quotes: '>' many times": ">".repeat(N),
  "lists: 3,000 items, each indented one more": Array.from({ length: 3000 }, (_, i) => " ".repeat(i) + "- a").join("\n"),
};

for (const [name, text] of Object.entries(SHAPES)) {
  test(`${name}: quick`, () => {
    for (const f of [markdown, (t: string) => gist(t).html, inline]) {
      let best = Infinity;
      for (let k = 0; k < 3 && best > 50; k++) { const t0 = performance.now(); f(text); best = Math.min(best, performance.now() - t0); }
      expect(best).toBeLessThan(name.startsWith("lists") ? 1500 : 150);
    }
  });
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
