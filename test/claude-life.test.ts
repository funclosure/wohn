// What a session Wohn starts is told (FUN-244): the wohn command it names must be this repo's own.
import { test, expect } from "bun:test";
import { existsSync } from "node:fs";
import { ASK_NOTE } from "../server/agents/claude/life.ts";

test("ASK_NOTE names this repo's bin/wohn", () => {
  const path = /`(?:WOHN_PORT=\d+ )?(\/\S+\/bin\/wohn) ask/.exec(ASK_NOTE)?.[1];
  expect(path).toBe(`${import.meta.dir.replace(/\/test$/, "")}/bin/wohn`);
  expect(existsSync(path!)).toBe(true);
});
