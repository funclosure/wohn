// Claude Code's dialogs as a screen shows them → the room's Dialog (FUN-244 contract), from recorded screens.
import { test, expect } from "bun:test";
import { dialogOf } from "../server/agents/claude/dialog.ts";

const dir = `${import.meta.dir}/fixtures/claude/screens`;
const read = async (n: string) => (await Bun.file(`${dir}/${n}.txt`).text()).replace(/\s+$/, "").split("\n");
test("a question", async () => {
  const d = dialogOf(await read("question"))!;
  expect(d.multi).toBe(false);
  expect(d.choices.map((c) => c.label)).toEqual(["Apple", "Pear", "Plum", "Type something else"]);
  expect(d.choices[3].typed).toBe(true);
  expect(d.at).toBe(1);
  expect(d).toMatchSnapshot();
});
test("a multi-select", async () => {
  const d = dialogOf(await read("multi"))!;
  expect(d.multi).toBe(true);
  expect(d.choices.map((c) => c.label)).toEqual(["Red", "Green", "Blue", "Type something else"]);
  expect(d).toMatchSnapshot();
});
test("a permission prompt", async () => {
  const d = dialogOf(await read("permission"))!;
  expect(d.amend).toBe(true);
  expect(d.choices.length).toBe(3);
  expect(d.choices[2].label).toBe("No");
  expect(d).toMatchSnapshot();
});
test("the trust question (no numbers: not a dialog for answering)", async () => expect(dialogOf(await read("trust"))).toMatchSnapshot());
test("a numbered list in what Claude wrote is not a dialog", async () => expect(dialogOf(await read("none"))).toBeNull());
