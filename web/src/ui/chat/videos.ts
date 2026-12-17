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

export interface Vid { name: string; size: number; seconds?: number; url: string; path?: string; file?: string; failed?: string }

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

/** save a video in the room's pictures/ (it may take a while: the thumbnail shows it going) */
export async function uploadVideo(file: File, v: Vid): Promise<void> {
  const [seconds, r] = await Promise.all([
    lengthOf(v.url),
    fetch(`/api/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", headers: { "content-type": file.type }, body: file }),
  ]);
  v.seconds = seconds;
  const j = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.path !== "string") { v.failed = j.error ?? `it didn't upload (${r.status})`; return; }
  v.path = j.path; v.file = j.file;
}

/** the line a video is sent as */
export function videoLine(v: Vid): string {
  const what = [v.seconds !== undefined ? clock(v.seconds) : "", mb(v.size)].filter(Boolean).join(" · ");
  return `[video: ${v.path} · ${what} · you can't watch a video: to look at it, pull a few frames with ffmpeg ` +
    `(for example ffmpeg -i "${v.path}" -vf fps=1 -frames:v 8 /tmp/frame-%02d.png, then read them), or open it]`;
}

const LINE = /^\s*\[video: (?:\S*\/)?([\w.-]+\.(?:mp4|mov|webm))((?: · [^·\]]*)*)\]\s*$/;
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

/** a video in the message box, before it's sent: its first frame, going up, how long; × takes it off */
export function videoThumb(v: Vid, onRemove: () => void) {
  const d = el("div", "thumb vthumb" + (v.path ? "" : v.failed ? " failed" : " going")), video = el("video"), x = el("button", "thumb-x");
  video.src = `${v.url}#t=0.1`; video.preload = "metadata"; video.muted = true;
  d.title = v.failed ? `${v.name}: ${v.failed}` : `${v.name} · ${mb(v.size)}`;
  x.innerHTML = ICON.close; x.title = "Remove";
  x.onmousedown = (e) => e.preventDefault();
  x.onclick = onRemove;
  d.append(video, el("span", "vthumb-t", v.failed ? "!" : v.path ? (v.seconds !== undefined ? clock(v.seconds) : "▶") : "…"), x);
  return d;
}
