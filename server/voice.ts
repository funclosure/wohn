// Speaking to the room (FUN-332, step 1 of FUN-331): a recording's words, written down by ElevenLabs' speech-to-text
// (Scribe v3), with the person's own key.
// The key: read here, on the server, from the file the room's setup names (`wohn setup voice <file>`, or
// WOHN_VOICE_KEY_FILE), each time it's needed. It's never copied into the room's folder (kept in git), and never sent
// to the page, written to a log, or put in an error. No key: no voice, and the page shows nothing of it.
// The recording: held in memory for its one request, sent on, and let go; never written. It's up to MAX_BYTES.
// Tests use a stand-in for the service (WOHN_VOICE_URL), never a real key.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const HEAR_MODEL = "scribe_v3";
/** the most a recording may be: about two minutes of speech as a page records it, with room to spare */
export const MAX_BYTES = 6 * 1024 * 1024;
const STT = () => process.env.WOHN_VOICE_URL || "https://api.elevenlabs.io/v1/speech-to-text";

/** the key file's path: the room's setup's, else WOHN_VOICE_KEY_FILE; "~" is the home folder */
export function keyFile(setupPath: string | undefined): string | null {
  const p = (setupPath && setupPath !== "none" ? setupPath : "") || process.env.WOHN_VOICE_KEY_FILE || "";
  return p ? p.replace(/^~(?=\/|$)/, homedir()) : null;
}
/** the key, read now, or null (no file, unreadable, empty) */
function readKey(file: string | null): string | null {
  if (!file) return null;
  try { const k = readFileSync(file, "utf8").trim(); return k && k.length < 400 && !/\s/.test(k) ? k : null; } catch { return null; }
}
/** whether the room can hear (a readable key): for the page, which learns only that */
export const canHear = (file: string | null) => !!readKey(file);

const AUDIO_EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a" };
export const audioKind = (type: string) => type.split(";")[0].trim().toLowerCase();
export const isAudio = (type: string) => audioKind(type) in AUDIO_EXT;

export type Heard = { text: string; language: string | null; ms: number; again?: string } | { error: string; status: number };

// ---------- the person's languages (FUN-355) ----------
// A short line gives the service little to guess its language by ("Tá bien, gracias" for a few English words). When the
// room knows the languages the person speaks (`wohn setup languages en,zh`) and a line comes back in another, it's
// written down once more with theirs named: the likeliest first (by the letters the first try came back in), the
// others as ones that may be in it too. Only then: the usual line costs one ask, as before; a mixed line (English words
// in a Chinese sentence) comes back as one of theirs, and stays. The recording is still the same bytes in memory.
const LANG3: Record<string, string> = { eng: "en", cmn: "zh", zho: "zh", chi: "zh", spa: "es", fra: "fr", fre: "fr", deu: "de", ger: "de", jpn: "ja", kor: "ko", por: "pt", ita: "it", rus: "ru", nld: "nl", dut: "nl", vie: "vi", tha: "th", ind: "id", tur: "tr", pol: "pl", ara: "ar", hin: "hi", glg: "gl", cat: "ca" };
/** a language code as two letters where there are two ("eng", "en-US", "EN" → "en"; "cmn", "zho" → "zh") */
export const langOf = (code: string | null | undefined) => { const c = (code ?? "").trim().toLowerCase().split(/[-_]/)[0]; return LANG3[c] ?? c; };
/** which of the person's languages to name first, from the letters the first try came back in */
export function likeliest(mine: string[], text: string): string {
  const has = (l: string) => mine.includes(l) ? l : null;
  if (/\p{Script=Han}/u.test(text)) return has("zh") ?? has("ja") ?? mine[0];
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return has("ja") ?? mine[0];
  if (/\p{Script=Hangul}/u.test(text)) return has("ko") ?? mine[0];
  if (/\p{Script=Cyrillic}/u.test(text)) return has("ru") ?? has("uk") ?? mine[0];
  // (Latin letters, or none: the first of theirs written in them, else their first)
  return mine.find((l) => !["zh", "ja", "ko", "ru", "uk", "ar", "hi", "th"].includes(l)) ?? mine[0];
}

/** a recording's words: its bytes, in memory, to the service and back; once more with the person's languages named
 *  when it came back as another (FUN-355) */
export async function hear(file: string | null, audio: Uint8Array, type: string, languages?: string[]): Promise<Heard> {
  const first = await hearOnce(file, audio, type);
  const mine = (languages ?? []).map(langOf).filter(Boolean);
  if ("error" in first || !mine.length || !first.text || !first.language || mine.includes(langOf(first.language))) return first;
  const named = likeliest(mine, first.text);
  const again = await hearOnce(file, audio, type, { language: named, also: mine.filter((l) => l !== named) });
  // (the second try failed: the first is still words, said as heard)
  if ("error" in again) return first;
  return { ...again, ms: first.ms + again.ms, again: langOf(first.language) };
}

async function hearOnce(file: string | null, audio: Uint8Array, type: string, lang?: { language: string; also: string[] }): Promise<Heard> {
  const key = readKey(file);
  if (!key) return { error: "no voice here: the room has no speech key (wohn setup voice <file>)", status: 404 };
  if (!audio.length) return { error: "nothing was recorded", status: 400 };
  if (audio.length > MAX_BYTES) return { error: "too long a recording", status: 413 };
  const kind = audioKind(type);
  const form = new FormData();
  form.append("model_id", HEAR_MODEL);
  form.append("tag_audio_events", "false");                  // ("(laughter)" isn't the person's words)
  if (lang) { form.append("language_code", lang.language); for (const l of lang.also) form.append("secondary_language_codes", l); }
  form.append("file", new Blob([audio], { type: kind }), `said.${AUDIO_EXT[kind] ?? "webm"}`);
  const t0 = performance.now();
  let res: Response;
  try { res = await fetch(STT(), { method: "POST", headers: { "xi-api-key": key }, body: form, signal: AbortSignal.timeout(60_000) }); }
  catch (e) { return { error: scrub(`the speech service couldn't be reached (${(e as Error).name})`, key), status: 502 }; }
  if (!res.ok) return { error: scrub(await refusal(res), key), status: res.status === 401 ? 502 : res.status === 429 ? 429 : 502 };
  const body = (await res.json().catch(() => ({}))) as { text?: unknown; language_code?: unknown };
  const text = typeof body.text === "string" ? await traditional(body.text.trim()) : "";
  return { text, language: typeof body.language_code === "string" ? body.language_code : null, ms: Math.round(performance.now() - t0) };
}

// The service writes Mandarin in Simplified characters, whatever was said; the person reads Traditional. So words with
// Han characters and no kana (Japanese keeps its own kanji) are turned into Traditional (Taiwan) with OpenCC's cn → tw,
// character by character and never word by word, so the words stay the person's own (软件 becomes 軟件, not 軟體).
// English in among them stays as it was. The person's yes to opencc-js: 2026-12-24 (FUN-332). The tables load with the
// first one.
const HAN = /\p{Script=Han}/u, KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
let toTraditional: ((text: string) => string) | null = null;
export async function traditional(text: string): Promise<string> {
  if (!HAN.test(text) || KANA.test(text)) return text;
  const convert = toTraditional ?? (toTraditional = (await import("opencc-js/cn2t")).Converter({ from: "cn", to: "tw" }));
  return convert(text);
}

/** why the service said no: its own words where it gave any, else what its status means */
async function refusal(res: Response): Promise<string> {
  let said = "";
  try {
    const b = (await res.json()) as { detail?: unknown; message?: unknown };
    const first = Array.isArray(b.detail) ? b.detail[0] : b.detail;
    const d = first as { message?: unknown; msg?: unknown } | string | undefined;
    const s = typeof d === "string" ? d : d?.message ?? d?.msg ?? b.message;
    said = typeof s === "string" ? s.trim().slice(0, 300) : "";
  } catch {}
  if (said) return `ElevenLabs said: ${said}`;
  if (res.status === 401) return "the speech service refused the key";
  if (res.status === 429) return "the speech service is busy: try again in a moment";
  return `the speech service answered ${res.status}`;
}
/** (the key never goes out in what's said back, even if a service were to repeat it) */
const scrub = (s: string, key: string) => s.split(key).join("[key]");

// ---------- hearing the reply (FUN-333, step 2) ----------
// A reply read aloud by ElevenLabs' text-to-speech, v4 Turbo: under a second to the first sound, and Mandarin as well
// as English (Flash reads Mandarin badly). Each reading streams to the page as it comes and is kept whole in a cache
// outside the room's folder (that one is kept in git), by what was read, in which voice and language: again costs
// nothing. Tests use a stand-in (WOHN_VOICE_TTS_URL), never a real key.
export const SPEAK_MODEL = "eleven_v4_turbo";
/** the voices offered, by name; the person picks one (`wohn setup reader <name>`), the first is the default */
export const READERS: Record<string, string> = { matilda: "XrExE9yKIg1WjnnlVkGX", sarah: "EXAVITQu4vr4xnSDxMaL", george: "JBFqnCBsd6RMkjVDRZzb" };
/** the most one reading sends, in characters */
export const SPEAK_MAX = 5000;
const TTS = () => process.env.WOHN_VOICE_TTS_URL || "https://api.elevenlabs.io/v1/text-to-speech";
/** where readings are kept: WOHN_VOICE_CACHE, else the system's cache folder */
export function voiceCache(): string {
  if (process.env.WOHN_VOICE_CACHE) return process.env.WOHN_VOICE_CACHE;
  if (process.platform === "darwin") return join(homedir(), "Library", "Caches", "wohn", "voice");
  return join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "wohn", "voice");
}
/** a voice's id by its name, or the id itself; the default when it's neither */
export const readerId = (name: string | undefined) => {
  const n = (name ?? "").trim().toLowerCase();
  return READERS[n] ?? (/^[A-Za-z0-9]{16,32}$/.test(name ?? "") ? name! : Object.values(READERS)[0]);
};
const MP3 = { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=31536000, immutable" };
/** how much of the cache is kept: the most recently heard, up to this many bytes (each new reading trims the rest) */
export const CACHE_BYTES = 200 * 1024 * 1024;

// A reading on its way: its pieces so far, and every ask for it shares them, so two asks at once pay for one reading
// (Safari asks for media more than once). Kept whole in the cache once it has all come.
class Reading {
  chunks: Uint8Array[] = []; ended = false; failed = false;
  probed = false;   // (asked for its first two bytes: Safari, which then wants its ranges from the whole)
  private wake: (() => void)[] = [];
  whole: Promise<Uint8Array | null>;
  constructor(body: ReadableStream<Uint8Array>, kept: string) {
    this.whole = (async () => {
      try { for await (const c of body) { this.chunks.push(c); this.poke(); } }
      catch { this.failed = true; this.ended = true; this.poke(); return null; }
      this.ended = true; this.poke();
      const all = Buffer.concat(this.chunks);
      try { mkdirSync(dirname(kept), { recursive: true }); writeFileSync(kept + ".part", all); renameSync(kept + ".part", kept); trimCache(dirname(kept)); } catch {}
      return new Uint8Array(all);
    })();
  }
  private poke() { const w = this.wake; this.wake = []; w.forEach((f) => f()); }
  /** the reading as it comes: what's here already, then the rest */
  stream(): ReadableStream<Uint8Array> {
    let i = 0;
    return new ReadableStream({
      pull: async (ctl) => {
        while (i >= this.chunks.length && !this.ended) await new Promise<void>((r) => this.wake.push(r));
        if (i < this.chunks.length) ctl.enqueue(this.chunks[i++]);
        else if (this.failed) ctl.error(new Error("the reading broke off"));
        else ctl.close();
      },
    });
  }
}
const onTheWay = new Map<string, Promise<Reading | Response>>();

/** a text read aloud, as an mp3 response. Kept: from the cache, whole or the byte range asked for. Else from the
 *  service: streamed as it comes to an ask with no range, or for all of it from the start ("bytes=0-", Chrome); an ask
 *  for a range after a probe of its first two bytes (Safari, which wants 206) waits for it whole, then gets its range.
 *  Asks at once share one reading. */
export async function speak(file: string | null, text: string, language: "en" | "zh", reader?: string, range?: string | null): Promise<Response> {
  const key = readKey(file);
  if (!key) return Response.json({ error: "no voice here: the room has no speech key (wohn setup voice <file>)" }, { status: 404 });
  text = text.trim().slice(0, SPEAK_MAX);
  if (!text) return Response.json({ error: "nothing to read" }, { status: 400 });
  const voice = readerId(reader), dir = voiceCache();
  const kept = join(dir, createHash("sha256").update(`${SPEAK_MODEL}\n${voice}\n${language}\n${text}`).digest("hex") + ".mp3");
  if (existsSync(kept)) {
    try { const t = new Date(); utimesSync(kept, t, t); } catch {}                    // (heard again: kept longer)
    return keptReading(new Uint8Array(readFileSync(kept)), range, { "X-Wohn-Kept": "1" });
  }
  let way = onTheWay.get(kept);
  if (!way) {
    way = (async (): Promise<Reading | Response> => {
      let res: Response;
      try {
        res = await fetch(`${TTS()}/${voice}/stream?output_format=mp3_44100_128`, {
          method: "POST", signal: AbortSignal.timeout(120_000),
          headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
          body: JSON.stringify({ text, model_id: SPEAK_MODEL, language_code: language }),
        });
      } catch (e) { return Response.json({ error: scrub(`the voice service couldn't be reached (${(e as Error).name})`, key) }, { status: 502 }); }
      if (!res.ok || !res.body) return Response.json({ error: scrub(await refusal(res), key) }, { status: res.status === 429 ? 429 : 502 });
      return new Reading(res.body, kept);
    })();
    onTheWay.set(kept, way);
    void way.then(async (r) => { if (r instanceof Reading) await r.whole; onTheWay.delete(kept); });
  }
  const r = await way;
  if (!(r instanceof Reading)) return r.clone() as Response;
  // (Chrome asks "bytes=0-", the whole from the start: streamed as it comes, as to no range, unless Safari's probe for
  // the first two bytes came first. Waiting for the whole cost Chrome about a second per 10 s of sound: FUN-343)
  if (range && /^bytes=0-1$/.test(range.trim())) r.probed = true;
  if (range && !(/^bytes=0-$/.test(range.trim()) && !r.probed)) {
    const whole = await r.whole;
    return whole ? keptReading(whole, range) : Response.json({ error: "the reading broke off: try again" }, { status: 502 });
  }
  return new Response(r.stream(), { headers: MP3 });
}

/** a kept reading, whole or the one byte range asked for (Safari asks "bytes=0-1" first, and plays only after a 206) */
function keptReading(bytes: Uint8Array, range?: string | null, more: Record<string, string> = {}): Response {
  const all: Record<string, string> = { ...MP3, ...more, "Accept-Ranges": "bytes" };
  const size = bytes.length, m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (!m || (m[1] === "" && m[2] === "")) return new Response(bytes, { headers: { ...all, "Content-Length": String(size) } });
  const start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...all, "Content-Range": `bytes */${size}` } });
  return new Response(bytes.subarray(start, end + 1), { status: 206, headers: { ...all, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
}

/** the cache, trimmed to CACHE_BYTES: the readings heard longest ago go first */
export function trimCache(dir = voiceCache(), max = CACHE_BYTES) {
  let files: { f: string; size: number; at: number }[];
  try { files = readdirSync(dir).filter((f) => f.endsWith(".mp3")).map((f) => { const st = statSync(join(dir, f)); return { f, size: st.size, at: st.mtimeMs }; }); }
  catch { return; }
  let total = files.reduce((n, x) => n + x.size, 0);
  for (const x of files.sort((a, b) => a.at - b.at)) {
    if (total <= max) break;
    try { unlinkSync(join(dir, x.f)); total -= x.size; } catch {}
  }
}
