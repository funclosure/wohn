// A link whose label is code (FUN-291): the label's code was put aside in a list the label's own reading couldn't see,
// and showed as "undefined".
import { expect, test } from "bun:test";
import { inline, plainLine } from "../web/src/ui/chat/md.ts";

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

// The chat card's short version of a message (FUN-148): seen on a phone as "- **Hit size:** 44 px" and "**When it
// presses ...": plain words on one line, no list dashes or marks, a mark that lost its other half dropped too.
test("a message on one line without its marks, for the chat card", () => {
  expect(plainLine("What changed on a touch screen:\n- **Hit size:** 44 px\n- **Talk:** a button")).toBe("What changed on a touch screen: · Hit size: 44 px · Talk: a button");
  expect(plainLine("**When it presses the key it")).toBe("When it presses the key it");
  expect(plainLine("## Title\n> quoted `code` here\n1. one\n2. two")).toBe("Title quoted code here · one · two");
  expect(plainLine("a * b and 2*3, snake_case_name")).toBe("a * b and 2*3, snake_case_name");
});
