// A link whose label is code (FUN-291): the label's code was put aside in a list the label's own reading couldn't see,
// and showed as "undefined".
import { expect, test } from "bun:test";
import { inline } from "../web/src/ui/chat/md.ts";

const A = (href: string, body: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${body}</a>`;

test("a link whose label is code shows the code, and links", () => {
  expect(inline("see [`server/main.ts`](https://example.com/a)")).toBe(`see ${A("https://example.com/a", "<code>server/main.ts</code>")}`);
});

test("two code labels in one line, and code beside a label", () => {
  expect(inline("[`a.ts`](https://example.com/a) and [`b.ts`](https://example.com/b), then `c`"))
    .toBe(`${A("https://example.com/a", "<code>a.ts</code>")} and ${A("https://example.com/b", "<code>b.ts</code>")}, then <code>c</code>`);
});

test("a code label next to a plain link", () => {
  expect(inline("[`x`](https://example.com/x) [plain](https://example.com/p)"))
    .toBe(`${A("https://example.com/x", "<code>x</code>")} ${A("https://example.com/p", "plain")}`);
});

test("code inside bold or italic in a label, and words around it", () => {
  expect(inline("[**`x`** in *`y`* too](https://example.com/z)"))
    .toBe(A("https://example.com/z", "<strong><code>x</code></strong> in <em><code>y</code></em> too"));
});

test("code in a link's label stays code: no Markdown or HTML inside it", () => {
  expect(inline("[`<b>*no*</b>`](https://example.com/q)")).toBe(A("https://example.com/q", "<code>&lt;b&gt;*no*&lt;/b&gt;</code>"));
  expect(inline("[`a`](https://example.com/a)")).not.toContain("undefined");
});
