// The person's languages (FUN-355, server/voice.ts): a short line heard as another language ("Tá bien, gracias" for a
// few English words) is written down once more with theirs named, the likeliest first; a line in one of theirs, or no
// languages set, is asked once, as before. On a stand-in for the service (never a real key).
import { test, expect, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hear, langOf, likeliest } from "../server/voice.ts";
import { cleanSetup, cleanLanguages } from "../web/src/setup.ts";

const dir = mkdtempSync(join(tmpdir(), "wohn-langs-"));
const file = join(dir, "key");
writeFileSync(file, "sk_test_stand_in_0123456789\n");
// (each ask: the language named, and the others that may be in it; the answers given in turn)
let asks: { language: string | null; also: string[]; size: number }[] = [];
let answers: { text: string; language_code: string }[] = [];
let stub: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  stub = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(req) {
    const form = await req.formData();
    asks.push({ language: form.get("language_code") as string | null, also: form.getAll("secondary_language_codes") as string[], size: (form.get("file") as File).size });
    const a = answers.shift();
    return a ? Response.json(a) : Response.json({ detail: { message: "no more" } }, { status: 500 });
  } });
  process.env.WOHN_VOICE_URL = `http://127.0.0.1:${stub.port}/v1/speech-to-text`;
});
afterAll(() => { stub.stop(true); delete process.env.WOHN_VOICE_URL; });
const say = (...a: [string, string][]) => { asks = []; answers = a.map(([text, language_code]) => ({ text, language_code })); };

test("heard as Spanish, the person speaks English and Chinese: written down again with English named, Chinese as may be", async () => {
  say(["Tá bien, gracias.", "spa"], ["That's fine, thanks.", "eng"]);
  const r = await hear(file, new Uint8Array(1200), "audio/webm", ["en", "zh"]);
  expect(r).toMatchObject({ text: "That's fine, thanks.", language: "eng", again: "es" });
  expect(asks).toEqual([{ language: null, also: [], size: 1200 }, { language: "en", also: ["zh"], size: 1200 }]);
});

test("heard as Japanese in Han characters: Chinese named first", async () => {
  say(["好、ありがとう", "jpn"], ["好，謝謝", "cmn"]);
  // (kana in it, and the person doesn't speak Japanese: Han first, so Chinese)
  const r = await hear(file, new Uint8Array(100), "audio/webm", ["en", "zh"]);
  expect(asks[1]).toMatchObject({ language: "zh", also: ["en"] });
  expect("text" in r && r.text).toBe("好，謝謝");
});

test("a line in one of theirs, a mixed one, or no languages set: asked once, as before", async () => {
  say(["yes", "eng"]);
  expect(await hear(file, new Uint8Array(100), "audio/webm", ["en", "zh"])).toMatchObject({ text: "yes" });
  say(["幫我看一下 the build log", "cmn"]);
  expect(await hear(file, new Uint8Array(100), "audio/webm", ["en", "zh"])).toMatchObject({ text: "幫我看一下 the build log" });
  expect(asks.length).toBe(1);
  say(["Tá bien, gracias.", "spa"]);
  expect(await hear(file, new Uint8Array(100), "audio/webm")).toMatchObject({ text: "Tá bien, gracias.", language: "spa" });
  expect(asks.length).toBe(1);
  expect((await hear(file, new Uint8Array(100), "audio/webm", [])) ).toMatchObject({ status: 502 });   // (none left: the stand-in refuses)
});

test("the second ask fails: the first words still come back", async () => {
  say(["Tá bien, gracias.", "spa"]);
  const r = await hear(file, new Uint8Array(100), "audio/webm", ["en"]);
  expect(r).toMatchObject({ text: "Tá bien, gracias.", language: "spa" });
  expect(asks.length).toBe(2);
});

test("codes: three letters, regions and case come to two letters; the likeliest by the letters", () => {
  expect(["eng", "en-US", "EN", "cmn", "zho", "spa", "yue"].map(langOf)).toEqual(["en", "en", "en", "zh", "zh", "es", "yue"]);
  expect(likeliest(["en", "zh"], "Tá bien")).toBe("en");
  expect(likeliest(["zh", "en"], "Tá bien")).toBe("en");
  expect(likeliest(["en", "zh"], "好的")).toBe("zh");
  expect(likeliest(["zh"], "ok")).toBe("zh");
});

test("the setting: two or three letters each, each once, up to six; nothing else", () => {
  expect(cleanLanguages("en, zh")).toEqual(["en", "zh"]);
  expect(cleanLanguages(["EN", "zh", "en"])).toEqual(["en", "zh"]);
  expect(cleanLanguages("english")).toBeUndefined();
  expect(cleanLanguages("")).toBeUndefined();
  expect(cleanSetup({ languages: ["en", "zh"] }).languages).toEqual(["en", "zh"]);
  expect("languages" in cleanSetup({})).toBe(false);
});
