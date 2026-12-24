// Speaking to the room (FUN-332, step 1 of FUN-331): a recording's words, written down by ElevenLabs' speech-to-text
// (Scribe v3), with the person's own key.
// The key: read here, on the server, from the file the room's setup names (`wohn setup voice <file>`, or
// WOHN_VOICE_KEY_FILE), each time it's needed. It's never copied into the room's folder (kept in git), and never sent
// to the page, written to a log, or put in an error. No key: no voice, and the page shows nothing of it.
// The recording: held in memory for its one request, sent on, and let go; never written. It's up to MAX_BYTES.
// Tests use a stand-in for the service (WOHN_VOICE_URL), never a real key.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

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

export type Heard = { text: string; language: string | null; ms: number } | { error: string; status: number };

/** a recording's words: its bytes, in memory, to the service and back */
export async function hear(file: string | null, audio: Uint8Array, type: string): Promise<Heard> {
  const key = readKey(file);
  if (!key) return { error: "no voice here: the room has no speech key (wohn setup voice <file>)", status: 404 };
  if (!audio.length) return { error: "nothing was recorded", status: 400 };
  if (audio.length > MAX_BYTES) return { error: "too long a recording", status: 413 };
  const kind = audioKind(type);
  const form = new FormData();
  form.append("model_id", HEAR_MODEL);
  form.append("tag_audio_events", "false");                  // ("(laughter)" isn't the person's words)
  form.append("file", new Blob([audio], { type: kind }), `said.${AUDIO_EXT[kind] ?? "webm"}`);
  const t0 = performance.now();
  let res: Response;
  try { res = await fetch(STT(), { method: "POST", headers: { "xi-api-key": key }, body: form, signal: AbortSignal.timeout(60_000) }); }
  catch (e) { return { error: scrub(`the speech service couldn't be reached (${(e as Error).name})`, key), status: 502 }; }
  if (!res.ok) return { error: scrub(await refusal(res), key), status: res.status === 401 ? 502 : res.status === 429 ? 429 : 502 };
  const body = (await res.json().catch(() => ({}))) as { text?: unknown; language_code?: unknown };
  return { text: typeof body.text === "string" ? body.text.trim() : "", language: typeof body.language_code === "string" ? body.language_code : null, ms: Math.round(performance.now() - t0) };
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
