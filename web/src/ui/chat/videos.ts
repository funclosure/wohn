// Videos in a message (FUN-257): dropped or picked like a picture, saved in the room's pictures/ as it's dropped
// (POST /api/upload), and sent as one line the agent can read, whichever agent it is:
//   [video: <path> · 0:22 · 9.2 MB · <how to look at it>]
// An agent can't watch a video, so the line says how to look: pull a few frames with ffmpeg, or open it. The chat
// takes the line back out of what you said and shows the video instead, from its first frame; a tap plays it.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";

export const VIDEO_TYPES = /^video\/(mp4|quicktime|webm)$/;
export const MAX_VIDEO = 200 * 1024 * 1024;
export const MAX_VIDEO_WORDS = "200 MB";

export interface Vid {
  name: string; size: number; seconds?: number; url: string; path?: string; file?: string; failed?: string;
  // (going up, FUN-293: its own number, for the rings that show it; the file itself, to start again from; how much is up;
  // whether it failed for the connection, which comes back by itself, or was refused)
  id?: number; src?: File; loaded?: number; net?: boolean; tries?: number;
  line?: string;                       // (its line as it was sent, for one taken back from what was held: FUN-299)
}

const mb = (n: number) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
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

// ---------- going up (FUN-293) ----------
// A video goes up with XMLHttpRequest, whose upload tells how far it is (fetch doesn't), and belongs to the page, not to
// the window it was dropped in: it carries on while you're in another session or in the room. Cut off by the
// connection (a phone locked, a train in a tunnel), it starts again by itself once the page is back in view or online.
let nextId = 1;
const live = new Set<Vid>(), xhrs = new Map<Vid, XMLHttpRequest>(), measured = new WeakMap<Vid, Promise<void>>();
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
  xhrs.get(v)?.abort();
  v.failed = undefined; v.net = undefined; v.loaded = 0;
  if (!measured.has(v)) measured.set(v, lengthOf(v.url).then((s) => { v.seconds = s; }));
  const x = new XMLHttpRequest();
  xhrs.set(v, x);
  x.open("POST", `/api/upload?name=${encodeURIComponent(v.name)}`);
  x.setRequestHeader("content-type", v.src.type);
  let paintAt = 0;
  x.upload.onprogress = (e) => {
    v.loaded = e.loaded;
    const now = performance.now();
    if (now - paintAt > 120 || e.loaded >= v.size) { paintAt = now; tell(v); }
  };
  x.onload = async () => {
    if (xhrs.get(v) !== x) return;
    xhrs.delete(v);
    let j: { path?: unknown; file?: unknown; error?: unknown } = {};
    try { j = JSON.parse(x.responseText); } catch {}
    if (x.status >= 200 && x.status < 300 && typeof j.path === "string") {
      await measured.get(v);
      v.path = j.path; v.file = typeof j.file === "string" ? j.file : undefined; v.loaded = v.size; v.tries = 0;
    } else if (x.status === 0 || x.status >= 500) netFail(v);
    else v.failed = typeof j.error === "string" ? j.error : `it didn't go up (${x.status})`;
    tell(v);
  };
  x.onerror = x.ontimeout = () => { if (xhrs.get(v) === x) { xhrs.delete(v); netFail(v); tell(v); } };
  x.onabort = () => { if (xhrs.get(v) === x) { xhrs.delete(v); netFail(v); tell(v); } };
  x.send(v.src);
  tell(v);
}
function netFail(v: Vid) {
  v.failed = "the connection dropped"; v.net = true;
  // (in view: once more, a moment later; out of view, it waits to be back: below)
  if (!document.hidden && (v.tries ?? 0) < 1 && navigator.onLine !== false) { v.tries = (v.tries ?? 0) + 1; setTimeout(() => { if (live.has(v) && v.net) startUpload(v); }, 1500); }
}
/** taken off (or sent without it): it stops going up */
export function forget(v: Vid) {
  live.delete(v);
  const x = xhrs.get(v); xhrs.delete(v); x?.abort();
  if (v.src) URL.revokeObjectURL(v.url);
}
/** any video going up, anywhere on the page */
export const anyGoing = () => [...live].some(going);
const again = () => { if (document.hidden) return; for (const v of live) if (v.net && v.failed) { v.tries = 0; startUpload(v); } };
document.addEventListener("visibilitychange", again);
addEventListener("online", again);
addEventListener("pageshow", again);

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
