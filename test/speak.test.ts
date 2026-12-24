// Hearing the reply (FUN-333): what of a reply is read aloud (server/speakable.ts), and the reading itself on a stand-in
// for ElevenLabs (never a real key): the key in the service's header only, v4 Turbo in the reply's language, a reading
// kept so again costs nothing, and the cache outside the room's folder.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync, readdirSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { speakableText, speechLanguage } from "../server/speakable.ts";
import { speak, readerId, READERS, SPEAK_MODEL, trimCache } from "../server/voice.ts";

test("the prose only: no code, tables, pictures, paths, addresses or hashes; links keep their words", () => {
  const reply = [
    "## What changed",
    "The **board** now shows one column at a time, see [the notes](https://example.com/x).",
    "",
    "```ts",
    "const x = 1;",
    "```",
    "| a | b |",
    "|---|---|",
    "| 1 | 2 |",
    "- It's in `web/src/ui/board.ts:12` and commit 3668d7e.",
    "- Run `bun test` to check.",
    "![a picture](shot.png)",
  ].join("\n");
  expect(speakableText(reply)).toBe("What changed\nThe board now shows one column at a time, see the notes.\n\nIt's in and commit.\nRun bun test to check.");
});

test("a long reply is cut at a sentence end; nothing but code reads as nothing", () => {
  const long = "This is a sentence. ".repeat(400);
  const t = speakableText(long, 300);
  expect(t.length).toBeLessThanOrEqual(300);
  expect(t.endsWith(".")).toBe(true);
  expect(speakableText("```\nonly code\n```")).toBe("");
});

test("the language: Mandarin when Chinese makes up a fifth of the letters", () => {
  expect(speechLanguage("測試都通過了，桌上還有兩個在等你回覆。")).toBe("zh");
  expect(speechLanguage("The tests passed: 測試")).toBe("en");
  expect(speechLanguage("看 FUN-333 的 board")).toBe("zh");
});

test("a reader by name or id; the first is the default", () => {
  expect(readerId("George")).toBe(READERS.george);
  expect(readerId(undefined)).toBe(Object.values(READERS)[0]);
  expect(readerId("AbCdEfGh1234567890")).toBe("AbCdEfGh1234567890");
  expect(readerId("no such")).toBe(Object.values(READERS)[0]);
});

const KEY = "sk_test_stand_in_reader_42";
const dir = mkdtempSync(join(tmpdir(), "wohn-speak-"));
const file = join(dir, "key"), cache = join(dir, "cache");
writeFileSync(file, KEY + "\n");
let calls: { path: string; key: string | null; body: any }[] = [];
let answer: () => Response = () => new Response(new Uint8Array(3000).fill(7), { headers: { "content-type": "audio/mpeg" } });
let stub: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  stub = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(req) {
    calls.push({ path: new URL(req.url).pathname, key: req.headers.get("xi-api-key"), body: await req.json() });
    return answer();
  } });
  process.env.WOHN_VOICE_TTS_URL = `http://127.0.0.1:${stub.port}/v1/text-to-speech`;
  process.env.WOHN_VOICE_CACHE = cache;
});
afterAll(() => { stub.stop(true); delete process.env.WOHN_VOICE_TTS_URL; delete process.env.WOHN_VOICE_CACHE; });

test("a reading: the key in the header, v4 Turbo, the language; kept, so again doesn't ask the service", async () => {
  const r = await speak(file, "测试都通过了。", "zh", "sarah");
  expect(r.status).toBe(200);
  expect(r.headers.get("content-type")).toBe("audio/mpeg");
  expect((await r.arrayBuffer()).byteLength).toBe(3000);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ path: `/v1/text-to-speech/${READERS.sarah}/stream`, key: KEY, body: { text: "测试都通过了。", model_id: SPEAK_MODEL, language_code: "zh" } });
  await Bun.sleep(50);                                  // (kept once whole, after the stream)
  expect(readdirSync(cache).filter((f) => f.endsWith(".mp3"))).toHaveLength(1);
  const again = await speak(file, "测试都通过了。", "zh", "sarah");
  expect(again.headers.get("x-wohn-kept")).toBe("1");
  expect((await again.arrayBuffer()).byteLength).toBe(3000);
  expect(calls).toHaveLength(1);
});

test("two asks at once share one reading; an ask with a range (Safari) gets a 206 of it, first time and kept", async () => {
  const before = calls.length;
  const bytes = new Uint8Array(4000).map((_, i) => i % 251);
  answer = () => new Response(bytes, { headers: { "content-type": "audio/mpeg" } });
  const [a, b, c] = await Promise.all([speak(file, "said once", "en"), speak(file, "said once", "en", undefined, "bytes=0-1"), speak(file, "said once", "en", undefined, "bytes=0-")]);
  expect(calls.length - before).toBe(1);
  expect((await a.arrayBuffer()).byteLength).toBe(4000);
  expect(b.status).toBe(206);
  expect(b.headers.get("content-range")).toBe("bytes 0-1/4000");
  expect(b.headers.get("accept-ranges")).toBe("bytes");
  expect([...new Uint8Array(await b.arrayBuffer())]).toEqual([0, 1]);
  expect(c.status).toBe(206);
  expect((await c.arrayBuffer()).byteLength).toBe(4000);
  await Bun.sleep(50);
  const kept = await speak(file, "said once", "en", undefined, "bytes=1000-1009");
  expect(kept.status).toBe(206);
  expect(kept.headers.get("content-range")).toBe("bytes 1000-1009/4000");
  expect([...new Uint8Array(await kept.arrayBuffer())]).toEqual([...bytes.subarray(1000, 1010)]);
  expect((await speak(file, "said once", "en", undefined, "bytes=9000-")).status).toBe(416);
  expect(calls.length - before).toBe(1);
});

test("Chrome's ask for all of it from the start (\"bytes=0-\") is streamed as it comes, not held for the whole (FUN-343)", async () => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  answer = () => new Response(new ReadableStream({ async start(c) { c.enqueue(new Uint8Array(500).fill(1)); await held; c.enqueue(new Uint8Array(500).fill(2)); c.close(); } }), { headers: { "content-type": "audio/mpeg" } });
  const r = await speak(file, "streamed to Chrome", "en", undefined, "bytes=0-");
  expect(r.status).toBe(200);
  const reader = r.body!.getReader();
  expect((await reader.read()).value!.byteLength).toBe(500);   // (while the service still holds the rest)
  release();
  let n = 500;
  for (let x = await reader.read(); !x.done; x = await reader.read()) n += x.value.byteLength;
  expect(n).toBe(1000);
});

test("the cache is trimmed to its size, the readings heard longest ago first", () => {
  const d = mkdtempSync(join(tmpdir(), "wohn-cache-"));
  for (const [i, n] of ["old", "mid", "new"].entries()) {
    writeFileSync(join(d, `${n}.mp3`), new Uint8Array(1000));
    utimesSync(join(d, `${n}.mp3`), new Date(Date.now() - (3 - i) * 60000), new Date(Date.now() - (3 - i) * 60000));
  }
  trimCache(d, 2500);
  expect(readdirSync(d).sort()).toEqual(["mid.mp3", "new.mp3"]);
});

test("no key: no reading; a refusal says why without the key, even if the service repeats it", async () => {
  expect((await speak(null, "hello", "en")).status).toBe(404);
  answer = () => Response.json({ detail: { message: `bad key ${KEY}` } }, { status: 401 });
  const r = await speak(file, "something new", "en");
  expect(r.status).toBe(502);
  const said = await r.text();
  expect(said).not.toContain(KEY);
  expect(said).toContain("ElevenLabs said");
});
