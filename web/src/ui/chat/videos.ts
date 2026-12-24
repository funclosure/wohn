// Videos in a message (FUN-257): dropped or picked like a picture, saved in the room's pictures/ as it's dropped
// (POST /api/upload), and sent as one line the agent can read, whichever agent it is:
//   [video: <path> · 0:22 · 9.2 MB · <how to look at it>]
// An agent can't watch a video, so the line says how to look: pull a few frames with ffmpeg, or open it. The chat
// takes the line back out of what you said and shows the video instead, from its first frame; a tap plays it.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";
import { upload, again as uploadAgain, stop as stopUpload, rateOf, type Upload } from "../../upload.ts";

export const VIDEO_TYPES = /^video\/(mp4|quicktime|webm)$/;
// (in pieces that go on after a cut, FUN-315: web/src/upload.ts; the server also says no to more than this, and to a
// video that would leave its disk with less than 20 GB, before anything is sent)
export const MAX_VIDEO = 4 * 1000 ** 3;
export const MAX_VIDEO_WORDS = "4 GB";

export interface Vid {
  name: string; size: number; seconds?: number; url: string; path?: string; file?: string; failed?: string;
  // (going up, FUN-293: its own number, for the rings that show it; the file itself, to start again from; how much is up;
  // whether it failed for the connection, which comes back by itself, or was refused)
  id?: number; src?: File; loaded?: number; net?: boolean; tries?: number;
  rate?: number;                       // (how fast it goes, bytes a second, once that can be told: FUN-315)
  line?: string;                       // (its line as it was sent, for one taken back from what was held: FUN-299)
}

const mb = (n: number) => n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** how long a video is, from its own metadata (undefined if the browser can't read it) */
function lengthOf(url: string): Promise<number | undefined> {
  return new Promise((done) => {
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true;
    const t = setTimeout(() => done(undefined), 8000);
    v.onloadedmetadata = () => { clearTimeout(t); done(Number.isFinite(v.duration) ? v.duration : undefined); };
    v.onerror = () => { clearTimeout(t); done(undefined); };
    v.src = url;
  });
}

// ---------- going up (FUN-293, FUN-315) ----------
// A video belongs to the page, not to the window it was dropped in: it carries on while you're in another session or in
// the room. It goes up in pieces (web/src/upload.ts, a "video" for the server): cut off by the connection (a phone
// locked, a train in a tunnel), it goes on from where it stopped, by itself.
let nextId = 1;
const live = new Set<Vid>(), ups = new Map<Vid, Upload>(), measured = new WeakMap<Vid, Promise<void>>();
const heard = new Set<(v: Vid) => void>();
/** told of each step of each video going up: how far, up, failed */
export function onVid(f: (v: Vid) => void) { heard.add(f); return () => heard.delete(f); }
const tell = (v: Vid) => { paintVid(v); for (const f of heard) f(v); };
/** how much of it is up, 0 to 1 */
export const upOf = (v: Vid) => v.path ? 1 : Math.min(1, (v.loaded ?? 0) / Math.max(1, v.size));
export const going = (v: Vid) => !v.path && !v.failed;

/** a video dropped or picked: start it going up */
export function newVid(f: File): Vid {
  const v: Vid = { name: f.name, size: f.size, url: URL.createObjectURL(f), src: f, id: nextId++ };
  startUpload(v);
  return v;
}
/** (again) */
export function startUpload(v: Vid) {
  if (!v.src || v.path) return;
  v.id ??= nextId++;
  live.add(v);
  if (!measured.has(v)) measured.set(v, lengthOf(v.url).then((s) => { v.seconds = s; }));
  const was = ups.get(v);
  if (was) { uploadAgain(was); return; }
  ups.set(v, upload(v.src, "video", async (u) => {
    if (ups.get(v) !== u) return;
    v.loaded = u.sent; v.rate = rateOf(u); v.failed = u.failed; v.net = u.net;
    if (u.done) {
      await measured.get(v);
      v.path = u.done.path; v.file = u.done.file; v.loaded = v.size; v.tries = 0; v.rate = undefined;
    }
    tell(v);
  }));
}
/** taken off (or sent without it): it stops going up */
export function forget(v: Vid) {
  live.delete(v);
  const u = ups.get(v); ups.delete(v); if (u) stopUpload(u);
  if (v.src) URL.revokeObjectURL(v.url);
}
/** any video going up, anywhere on the page */
export const anyGoing = () => [...live].some(going);
/** how long is left for these, in words, once that can be told ("about 3 min left") */
export function leftOf(vs: Vid[]): string | null {
  const going = vs.filter((v) => !v.path && !v.failed);
  if (!going.length || going.some((v) => !v.rate)) return null;
  const rest = going.reduce((n, v) => n + Math.max(0, v.size - (v.loaded ?? 0)), 0), rate = going.reduce((n, v) => n + (v.rate ?? 0), 0);
  const s = rest / rate;
  if (s < 50) return `${Math.max(5, Math.round(s / 5) * 5)} s left`;
  if (s < 3600) return `about ${Math.round(s / 60)} min left`;
  return `about ${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min left`;
}

/** the rings and words of a video wherever it shows (the message box, the message on its way) */
export function paintVid(v: Vid) {
  if (v.id === undefined) return;
  for (const d of document.querySelectorAll<HTMLElement>(`[data-vid="${v.id}"]`)) {
    d.classList.toggle("going", going(v)); d.classList.toggle("failed", !!v.failed); d.classList.toggle("up", !!v.path);
    d.style.setProperty("--p", String(Math.round(upOf(v) * 100)));
    const t = d.querySelector(".vthumb-t");
    if (t) t.textContent = v.failed ? "!" : v.path ? (v.seconds !== undefined ? clock(v.seconds) : "▶") : `${Math.floor(upOf(v) * 100)}%`;
    d.title = v.failed ? `${v.name}: ${v.failed}` : going(v) ? `${v.name} · going up, ${Math.floor(upOf(v) * 100)}% of ${mb(v.size)}` : `${v.name} · ${mb(v.size)}`;
  }
}

/** the line a video is sent as */
export function videoLine(v: Vid): string {
  if (v.line) return v.line;
  const what = [v.seconds !== undefined ? clock(v.seconds) : "", mb(v.size)].filter(Boolean).join(" · ");
  return `[video: ${v.path} · ${what} · you can't watch a video: to look at it, pull a few frames with ffmpeg ` +
    `(for example ffmpeg -i "${v.path}" -vf fps=1 -frames:v 8 /tmp/frame-%02d.png, then read them), or open it]`;
}

const LINE = /^\s*\[video: (?:\S*\/)?([\w.-]+\.(?:mp4|mov|webm))((?: · [^·\]]*)*)\]\s*$/;
/** a message's video lines taken back out, as videos for its message box again (what was held and not sent: FUN-299) */
export function vidsOf(text: string): { text: string; vids: Vid[] } {
  const vids: Vid[] = [];
  const kept = text.split("\n").filter((l) => {
    const m = LINE.exec(l);
    if (m) vids.push({ name: m[1], size: 0, url: `/api/picture?file=${encodeURIComponent(m[1])}`, path: /^\s*\[video: (\S+)/.exec(l)?.[1], file: m[1], line: l.trim() });
    return !m;
  });
  return { text: kept.join("\n").trim(), vids };
}
/** a message's video lines taken out, as videos to show */
export function videoLines(text: string): { text: string; videos: { url: string; about: string }[] } {
  const videos: { url: string; about: string }[] = [];
  const kept = text.split("\n").filter((l) => {
    const m = LINE.exec(l);
    if (m) videos.push({ url: `/api/picture?file=${encodeURIComponent(m[1])}`, about: m[2].split(" · ").slice(1, 3).join(" · ") });
    return !m;
  });
  return { text: videos.length ? kept.join("\n").trim() : text, videos };
}

/** videos in a message: the first frame, how long, and a tap plays it there */
export function videoBox(vs: { url: string; about: string }[]) {
  const box = el("div", "c-pics c-vids");
  for (const v of vs) {
    const b = el("div", "c-vid"), video = el("video"), play = el("button", "c-vid-play"), about = el("span", "c-vid-about", v.about);
    video.src = `${v.url}#t=0.1`; video.preload = "metadata"; video.muted = true; video.playsInline = true;
    video.onerror = () => { b.classList.add("gone"); b.replaceChildren(el("span", "c-vid-about", "Video not found")); };
    play.innerHTML = ICON.play; play.title = "Play"; play.ariaLabel = "Play";
    play.onclick = (e) => { e.stopPropagation(); video.controls = true; video.muted = false; play.remove(); about.remove(); video.play().catch(() => {}); };
    b.append(video, play, about); box.append(b);
  }
  return box;
}

/** a video in the message box, before it's sent, or in a message on its way: its first frame, a ring that fills as it
 *  goes up, how long; × takes it off (in the box) */
export function videoThumb(v: Vid, onRemove?: () => void) {
  const d = el("div", "thumb vthumb"), video = el("video"), ring = el("span", "vring");
  v.id ??= nextId++;                                   // (one kept across a reload has none yet)
  d.dataset.vid = String(v.id);
  video.src = `${v.url}#t=0.1`; video.preload = "metadata"; video.muted = true; video.playsInline = true;
  d.append(video, ring, el("span", "vthumb-t"));
  if (onRemove) {
    const x = el("button", "thumb-x");
    x.innerHTML = ICON.close; x.title = "Remove"; x.ariaLabel = `Remove ${v.name}`;
    x.onmousedown = (e) => e.preventDefault();
    x.onclick = onRemove;
    d.append(x);
  }
  // (painted now and as it goes: paintVid finds it by its number)
  queueMicrotask(() => paintVid(v));
  return d;
}
