// Speaking to the room (FUN-332, server/voice.ts): a recording's words from the speech service, on a stand-in for
// ElevenLabs (never a real key). The key goes to the service in its header and nowhere else: not in what's said back,
// even when the service repeats it; no key, or an unreadable file, and the room can't hear.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hear, canHear, keyFile, MAX_BYTES, traditional } from "../server/voice.ts";

const KEY = "sk_test_stand_in_0123456789";
const dir = mkdtempSync(join(tmpdir(), "wohn-voice-"));
const file = join(dir, "key");
writeFileSync(file, KEY + "\n");
let seen: { key: string | null; model: string | null; type: string; size: number } | null = null;
let answer: () => Response = () => Response.json({ text: " hello 你好 ", language_code: "eng" });
let stub: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  stub = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(req) {
    const form = await req.formData(), f = form.get("file") as File;
    seen = { key: req.headers.get("xi-api-key"), model: form.get("model_id") as string, type: f.type, size: f.size };
    return answer();
  } });
  process.env.WOHN_VOICE_URL = `http://127.0.0.1:${stub.port}/v1/speech-to-text`;
});
afterAll(() => { stub.stop(true); delete process.env.WOHN_VOICE_URL; });

test("the words come back; the key goes in the service's header, the recording as a file of its kind", async () => {
  const r = await hear(file, new Uint8Array(2000), "audio/mp4");
  expect("text" in r && r.text).toBe("hello 你好");
  expect("language" in r && r.language).toBe("eng");
  expect(seen).toMatchObject({ key: KEY, model: "scribe_v3", size: 2000 });
  expect(seen!.type).toMatch(/^audio\/(mp4|x-m4a)$/);   // (an .m4a file: its type as the form names it)
});

test("no key, an empty or unreadable file: the room can't hear, and says how to give it one", async () => {
  expect(canHear(file)).toBe(true);
  expect(canHear(null)).toBe(false);
  expect(canHear(join(dir, "missing"))).toBe(false);
  writeFileSync(join(dir, "empty"), "\n");
  expect(canHear(join(dir, "empty"))).toBe(false);
  const r = await hear(null, new Uint8Array(10), "audio/mp4");
  expect("error" in r && r.status).toBe(404);
  expect("error" in r && r.error).toContain("wohn setup voice");
});

test("too long, or nothing: refused before the service is asked", async () => {
  seen = null;
  expect(await hear(file, new Uint8Array(MAX_BYTES + 1), "audio/mp4")).toMatchObject({ status: 413 });
  expect(await hear(file, new Uint8Array(0), "audio/mp4")).toMatchObject({ status: 400 });
  expect(seen).toBeNull();
});

test("the service's refusal in its own words, and never the key, even if it repeats it", async () => {
  answer = () => Response.json({ detail: { status: "invalid_api_key", message: `Invalid API key: ${KEY}` } }, { status: 401 });
  const r = await hear(file, new Uint8Array(100), "audio/webm");
  expect("error" in r && r.error).toContain("ElevenLabs said: Invalid API key");
  expect(JSON.stringify(r)).not.toContain(KEY);
  answer = () => new Response("", { status: 429 });
  expect(await hear(file, new Uint8Array(100), "audio/webm")).toMatchObject({ status: 429, error: "the speech service is busy: try again in a moment" });
});

test("the key file's path: the setup's, ~ for the home folder; none, then the environment's", () => {
  expect(keyFile("~/k")).toMatch(/\/k$/);
  expect(keyFile("~/k")!.startsWith("~")).toBe(false);
  delete process.env.WOHN_VOICE_KEY_FILE;
  expect(keyFile(undefined)).toBeNull();
  expect(keyFile("none")).toBeNull();
  process.env.WOHN_VOICE_KEY_FILE = "/x/y";
  expect(keyFile(undefined)).toBe("/x/y");
  delete process.env.WOHN_VOICE_KEY_FILE;
});

test("Chinese comes back in Traditional, character by character; English, kana and words stay as they were", async () => {
  expect(await traditional("测试都通过了，桌上还有两个在等你回复。")).toBe("測試都通過了，桌上還有兩個在等你回覆。");
  expect(await traditional("软件")).toBe("軟件");                 // (not 軟體: his word, not Taiwan's)
  expect(await traditional("打开 the board 看看")).toBe("打開 the board 看看");
  expect(await traditional("hello there")).toBe("hello there");
  expect(await traditional("东京へ行きます")).toBe("东京へ行きます");   // (Japanese keeps its own kanji)
});

test("what's heard in Simplified is given back in Traditional", async () => {
  answer = () => Response.json({ text: " 你说的话 ", language_code: "cmn" });
  const r = await hear(file, new Uint8Array(100), "audio/webm");
  expect("text" in r && r.text).toBe("你說的話");
});
