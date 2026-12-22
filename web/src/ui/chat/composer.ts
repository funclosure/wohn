// The line you write in, as an earlier hub app's composer: it grows with what you type (up to a third of the height), Enter sends,
// Shift+Enter (or Option+Enter) is a new line, the Enter that picks a word in an input method stays the input
// method's. Pictures: paste them, drop them, or pick them with the picture button; each shows as a thumbnail with an
// × until it is sent. Videos the same way (FUN-257): saved in the room as they're dropped, sent as a line (videos.ts). What isn't sent stays as a draft, per session.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";
import { TextMentions } from "../mention.ts";
import { toast } from "../common.ts";
import { SAY_MAX, tooLong } from "../../say.ts";
import { VIDEO_TYPES, MAX_VIDEO, MAX_VIDEO_WORDS, uploadVideo, videoLine, videoThumb, type Vid } from "./videos.ts";
import { Drafts, type Draft } from "./drafts.ts";

// (what's written and not sent, per session: it follows the session to a new key, and is kept across a reload. FUN-278)
const drafts = new Drafts<Pic, Vid>();
const KEPT = "wohn:drafts";
try { drafts.in(JSON.parse(sessionStorage.getItem(KEPT) ?? "null")); sessionStorage.removeItem(KEPT); } catch {}
/** whether anything is written and not sent, in any session's box (an automatic reload waits for it) */
export const anyDraft = () => drafts.any();
/** keep the drafts for the page that a reload brings: the words, the pictures if they fit, uploaded videos by their
 *  file (one still going up can't be kept) */
export function keepDrafts() {
  const vid = (v: Vid): Vid => ({ name: v.name, size: v.size, seconds: v.seconds, path: v.path, file: v.file, url: `/api/picture?file=${encodeURIComponent(v.file ?? "")}` });
  const out = (pics: boolean) => drafts.out((d) => ({ text: d.text, pics: pics ? d.pics : [], vids: d.vids.filter((v) => v.path && v.file).map(vid) }));
  try { sessionStorage.setItem(KEPT, JSON.stringify(out(true))); }
  catch { try { sessionStorage.setItem(KEPT, JSON.stringify(out(false))); } catch {} }
}

export interface Pic { type: string; url: string; data: string }   // url: a data URL to show; data: its base64
export const PIC_TYPES = /^image\/(png|jpeg|gif|webp)$/;
export const MAX_PICS = 6;

export function readPicture(file: File): Promise<Pic | null> {
  if (!PIC_TYPES.test(file.type) || file.size > 20 * 1024 * 1024) return Promise.resolve(null);
  return new Promise((done) => {
    const r = new FileReader();
    r.onload = () => { const url = String(r.result); done({ type: file.type, url, data: url.split(",")[1] }); };
    r.onerror = () => done(null);
    r.readAsDataURL(file);
  });
}
export function picThumbs(host: HTMLElement, pics: Pic[], onRemove: (i: number) => void) {
  host.replaceChildren(...pics.map((p, i) => {
    const d = el("div", "thumb"), im = el("img"), x = el("button", "thumb-x");
    im.src = p.url; im.alt = "";
    x.innerHTML = ICON.close; x.title = "Remove";
    x.onmousedown = (e) => e.preventDefault();
    x.onclick = () => onRemove(i);
    d.append(im, x);
    return d;
  }));
}
export function grow(t: HTMLTextAreaElement, maxPx: number) {
  // empty, it is one line, as tall as the buttons beside it (measured, the placeholder could wrap and make it two)
  if (!t.value) { t.style.height = ""; t.style.overflowY = "hidden"; return; }
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, maxPx) + "px";
  t.style.overflowY = t.scrollHeight > maxPx ? "auto" : "hidden";
}

export class Composer {
  el = el("div", "c-compose");
  input = el("textarea");
  private picsEl = el("div", "c-thumbs");
  private sendB = el("button", "c-send ib");
  private hintEl = el("div", "c-hint");
  private file = el("input");
  private d: Draft<Pic, Vid> = { text: "", pics: [], vids: [] };
  get pics() { return this.d.pics; }
  set pics(v: Pic[]) { this.d.pics = v; }
  get vids() { return this.d.vids; }
  set vids(v: Vid[]) { this.d.vids = v; }
  private key: string | null = null;
  private blocked: string | null = null;
  private placeholder = "";
  // (its session is in a dialog on its screen, so a line would land in it: Enter asks first, Answer it or Skip the
  // question and send)
  private asking = false;
  private askEl = el("div", "c-asking");
  private mentions: TextMentions;
  onSend: (text: string, pics: Pic[], skip?: boolean) => void = () => {};
  onAnswerIt: () => void = () => {};
  onEscape: () => void = () => {};

  constructor() {
    const row = el("div", "c-row"), add = el("button", "c-add ib");
    add.innerHTML = ICON.picture; add.title = `Add a picture or a video (or paste, or drop it here; videos up to ${MAX_VIDEO_WORDS})`;
    add.onclick = () => this.file.click();
    this.file.type = "file"; this.file.accept = "image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm"; this.file.multiple = true; this.file.hidden = true;
    this.file.onchange = () => { this.addFiles([...(this.file.files ?? [])]); this.file.value = ""; };
    this.sendB.innerHTML = ICON.send; this.sendB.title = "Send (Enter)";
    this.sendB.onclick = () => this.send();
    this.input.rows = 1;
    this.input.spellcheck = true;
    row.append(add, this.input, this.sendB);
    this.askEl.hidden = true;
    const answerB = el("button", "c-ask-b", "Answer it"), skipB = el("button", "c-ask-b skip", "Skip the question and send");
    answerB.type = skipB.type = "button";
    answerB.onmousedown = skipB.onmousedown = (e) => e.preventDefault();
    answerB.onclick = () => { this.askEl.hidden = true; this.onAnswerIt(); };
    skipB.onclick = () => { this.askEl.hidden = true; this.send(true); };
    this.askEl.append(el("span", "c-ask-t", "It's asking you something. Send this anyway?"), answerB, skipB);
    // (# a topic, @ a session, named anywhere in it: a list at the caret, FUN-251)
    this.mentions = new TextMentions(this.input, () => { this.saveDraft(); this.refresh(); });
    this.el.append(this.mentions.box, this.askEl, this.picsEl, row, this.hintEl, this.file);
    this.input.addEventListener("input", () => { this.saveDraft(); this.refresh(); });
    let width = 0;
    new ResizeObserver(() => { if (this.el.clientWidth !== width) { width = this.el.clientWidth; this.refresh(); } }).observe(this.el);
    this.input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (this.mentions.key(e)) return;
      if (e.key === "Enter" && !e.shiftKey && !e.altKey) { e.preventDefault(); this.send(); }
      else if (e.key === "Escape") { e.preventDefault(); if (!this.askEl.hidden) this.askEl.hidden = true; else this.onEscape(); }
    });
    this.input.addEventListener("paste", (e) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); this.addFiles(files); }
    });
    // (the drop highlight: on while a file is over the box, off only when it leaves the box, not a child of it)
    this.el.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; this.el.classList.add("drop"); } });
    this.el.addEventListener("dragleave", (e) => { if (!this.el.contains(e.relatedTarget as Node | null)) this.el.classList.remove("drop"); });
    this.el.addEventListener("drop", (e) => {
      this.el.classList.remove("drop");
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault(); e.stopPropagation();          // (never the browser opening the file instead of the room)
      if (!this.addFiles([...(e.dataTransfer.files ?? [])])) toast("Only pictures (png, jpg, gif, webp) and videos (mp4, mov, webm) go in a message");
    });
  }
  /** A session's line: its draft back (its words, pictures and videos; one its earlier keys left, `was`, if it was
   *  woken, carried on on another model or renamed), its own placeholder and note. */
  use(key: string, placeholder: string, hint: string, was?: readonly string[]) {
    if (this.key !== key) {
      this.key = key;
      this.d = drafts.take(key, was);
      this.input.value = this.d.text;
      this.renderPics();
    }
    this.placeholder = placeholder;
    this.input.placeholder = this.blocked ?? (this.asking ? "It's asking you something above: answer it there, or type here" : placeholder);
    this.hintEl.textContent = hint;
    this.refresh();
  }
  /** While a session can't take a line (it waits on a question), say why and hold the line. */
  block(why: string | null) {
    if (why === this.blocked) return;
    this.blocked = why;
    this.el.classList.toggle("blocked", !!why);
    this.input.disabled = !!why;
    this.input.placeholder = why ?? this.placeholder;
    this.refresh();
  }
  /** Its session is in a dialog (true): Enter asks before sending, Answer it, or Skip the question and send. */
  ask(on: boolean) {
    if (on === this.asking) return;
    this.asking = on;
    if (!on) this.askEl.hidden = true;
    this.el.classList.toggle("asking", on);
    this.input.placeholder = this.blocked ?? (on ? "It's asking you something above: answer it there, or type here" : this.placeholder);
  }
  addFiles(files: File[]): boolean {
    const imgs = files.filter((f) => PIC_TYPES.test(f.type)), vids = files.filter((f) => VIDEO_TYPES.test(f.type));
    if ((!imgs.length && !vids.length) || this.blocked) return false;
    for (const f of vids) {
      if (f.size > MAX_VIDEO) { toast(`${f.name} is too big to send: videos up to ${MAX_VIDEO_WORDS}`); continue; }
      if (this.vids.length >= MAX_PICS) break;
      const v: Vid = { name: f.name, size: f.size, url: URL.createObjectURL(f) };
      this.vids.push(v);
      uploadVideo(f, v).catch((e) => { v.failed = String(e); }).finally(() => { if (v.failed) toast(`${f.name}: ${v.failed}`); this.renderPics(); });
    }
    this.renderPics();
    if (!imgs.length) { this.input.focus(); return true; }
    const d = this.d;                                    // (read while the window may move on: they go to the draft they were added to)
    Promise.all(imgs.slice(0, MAX_PICS - d.pics.length).map(readPicture)).then((ps) => {
      for (const p of ps) if (p && d.pics.length < MAX_PICS) d.pics.push(p);
      if (d === this.d) { this.renderPics(); this.input.focus(); }
    });
    return true;
  }
  focus() { this.refresh(); if (!this.blocked) { this.input.focus(); const n = this.input.value.length; this.input.setSelectionRange(n, n); } }
  private renderPics() {
    picThumbs(this.picsEl, this.pics, (i) => { this.pics.splice(i, 1); this.renderPics(); this.input.focus(); });
    this.picsEl.append(...this.vids.map((v) => videoThumb(v, () => { this.vids = this.vids.filter((x) => x !== v); URL.revokeObjectURL(v.url); this.renderPics(); this.input.focus(); })));
    this.refresh();
  }
  private refresh() {
    grow(this.input, Math.max(120, innerHeight * 0.32));
    const going = this.vids.some((v) => !v.path && !v.failed);   // (a video still going up: Send waits for it)
    this.sendB.disabled = !!this.blocked || going || (!this.input.value.trim() && !this.pics.length && !this.vids.some((v) => v.path));
    this.sendB.title = going ? "The video is still going up" : "Send (Enter)";
  }
  private saveDraft() { this.d.text = this.input.value; }
  private send(skip = false) {
    if (this.blocked) return;
    if (this.vids.some((v) => !v.path && !v.failed)) return;
    const ready = this.vids.filter((v) => v.path);
    const text = [this.input.value.replace(/\s+$/, ""), ...ready.map(videoLine)].filter(Boolean).join("\n");
    if (!text.trim() && !this.pics.length) return;
    if (this.asking && !skip) { this.askEl.hidden = false; return; }
    // (too long: not sent, and still in the box, FUN-278)
    if (text.length > SAY_MAX) { toast(tooLong(text.length)); return; }
    const pics = this.pics;
    this.d = this.key ? drafts.clear(this.key) : { text: "", pics: [], vids: [] };
    this.input.value = ""; this.renderPics();
    this.onSend(text.replace(/\s+$/, ""), pics, this.asking && skip);
  }
}
