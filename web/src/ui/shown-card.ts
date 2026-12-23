// What a session showed you, as a card in its chat where it ran `wohn show` (FUN-260: "the one in the history should
// also serve as the entry"): where it's from, its title, who sent it, Open, and for a file Download; a picture or a
// video gets a thumbnail. It keeps working after the slip at the bottom left goes: the room keeps the slip's file
// reachable by its id (FUN-259). Opening it here also puts that slip away, if it's still up.
// A picture or a video opens large in the room's viewer, not in a tab (FUN-289).
import { api } from "../api.ts";
import { el, state } from "./common.ts";
import { openViewer, type ViewItem } from "./chat/viewer.ts";

export interface ShownCard { id: string; url: string; title: string; from: string; at: number; download?: string }

/** where it's from, in a word, and its colour */
export function sourceOf(url: string): { name: string; tone: string } {
  if (url.startsWith("/api/shown/file")) {
    if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(url)) return { name: "Picture", tone: "file" };
    if (/\.(mp4|webm|mov)$/i.test(url)) return { name: "Video", tone: "file" };
    return { name: "File", tone: "file" };
  }
  let h = "";
  try { h = new URL(url).hostname.replace(/^www\./, ""); } catch { return { name: "Link", tone: "page" }; }
  if (/(^|\.)linear\.app$/.test(h)) return { name: "Linear", tone: "linear" };
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return { name: "YouTube", tone: "youtube" };
  if (/(^|\.)github\.com$/.test(h)) return { name: "GitHub", tone: "github" };
  if (/(^|\.)claude\.ai$/.test(h)) return { name: "Claude", tone: "claude" };
  return { name: h, tone: "page" };
}

/** a picture or a video shown as a file: seen in the room's viewer (FUN-289) */
export const isMedia = (url: string) => { const n = sourceOf(url).name; return n === "Picture" || n === "Video"; };
/** what the viewer shows of it: its title, Download, and Open in a tab */
export const viewItemOf = (x: { url: string; title: string }): ViewItem =>
  ({ url: x.url, title: x.title, video: sourceOf(x.url).name === "Video", download: `${x.url}?download`, tab: true });
/** a small picture of it, for a slip or a card: the picture itself, or a video's frame with ▶ over it */
export function thumbOf(url: string, title: string, cls: string, eager = false): HTMLElement {
  const t = el("span", cls);
  if (sourceOf(url).name === "Picture") { const i = el("img") as HTMLImageElement; i.src = url; i.alt = ""; i.loading = eager ? "eager" : "lazy"; i.decoding = "async"; t.append(i); }
  else { const v = el("video") as HTMLVideoElement; v.src = `${url}#t=0.5`; v.muted = true; v.preload = "metadata"; v.playsInline = true; v.setAttribute("aria-hidden", "true"); t.append(v, el("span", "shown-play", "▶")); }
  t.title = title;
  return t;
}

/** a Download link for a file shown (?download: sent as an attachment, by its own name: FUN-259) */
export function downloadLink(url: string, cls: string): HTMLAnchorElement {
  const a = el("a", cls, "Download") as HTMLAnchorElement, name = decodeURIComponent(url.split("/").pop() || "file");
  a.href = `${url}?download`; a.download = name; a.title = `Download ${name}`;
  return a;
}

export function shownCard(c: ShownCard): HTMLElement {
  const card = el("div", "c-shown");
  const src = sourceOf(c.url);
  const putAway = () => { if (state.room?.shown?.some((x) => x.id === c.id)) api.shownDone(c.id).catch(() => {}); };
  const media = src.name === "Picture" || src.name === "Video";
  // (a picture or a video: large in the room's viewer; its slip goes once it's been seen, as on Open)
  const view = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) { putAway(); return; } e.preventDefault(); openViewer([viewItemOf(c)], 0, { closed: putAway }); };
  if (media) {
    const a = el("a", "c-shown-thumb") as HTMLAnchorElement;
    a.href = c.url; a.target = "_blank"; a.rel = "noopener"; a.onclick = view; a.ariaLabel = `View ${c.title}`;
    if (src.name === "Picture") { const i = el("img") as HTMLImageElement; i.src = c.url; i.alt = c.title; i.loading = "lazy"; a.append(i); }
    else { const v = el("video") as HTMLVideoElement; v.src = `${c.url}#t=0.5`; v.muted = true; v.preload = "metadata"; v.playsInline = true; a.append(v, el("span", "c-shown-play", "▶")); }
    card.append(a);
  }
  const row = el("div", "c-shown-row");
  const title = el("b", "shown-title", c.title); title.title = c.title;
  const open = el("a", "c-shown-go", media ? "View" : "Open") as HTMLAnchorElement;
  open.href = c.url; open.target = "_blank"; open.rel = "noopener"; open.onclick = media ? view : putAway;
  row.append(el("span", `shown-src s-${src.tone}`, src.name), title, el("span", "c-shown-from", c.from), open);
  if (c.download) row.append(downloadLink(c.url, "c-shown-go quiet"));
  card.append(row);
  return card;
}
