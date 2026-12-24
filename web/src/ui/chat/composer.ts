// The line you write in, as an earlier hub app's composer: it grows with what you type (up to a third of the height), Enter sends,
// Shift+Enter (or Option+Enter) is a new line, the Enter that picks a word in an input method stays the input
// method's. Pictures: paste them, drop them, or pick them with the picture button; each shows as a thumbnail with an
// × until it is sent. Videos the same way (FUN-257): saved in the room as they're dropped, sent as a line (videos.ts). What isn't sent stays as a draft, per session.
// Send works while a video is still going up (FUN-293): the message waits in the conversation (outbox.ts) and goes by
// itself once they're up; the box is free at once for the next one.
import { el } from "../common.ts";
import { ICON } from "./icons.ts";
import { TextMentions } from "../mention.ts";
import { toast } from "../common.ts";
import { SAY_MAX, tooLong } from "../../say.ts";
import { VIDEO_TYPES, MAX_VIDEO, MAX_VIDEO_WORDS, newVid, forget, onVid, anyGoing, videoLine, videoThumb, type Vid } from "./videos.ts";
import { Drafts, type Draft } from "./drafts.ts";
import { anyOut, allOuts, keyNow } from "./outbox.ts";
import { micButton, speakBoxes, canSpeak, onSpeech } from "../speech.ts";
import { insertWords } from "../../speech-model.ts";
let boxN = 0;

// (what's written and not sent, per session: it follows the session to a new key, and is kept across a reload. FUN-278)
const drafts = new Drafts<Pic, Vid>();
const KEPT = "wohn:drafts";
try { drafts.in(JSON.parse(sessionStorage.getItem(KEPT) ?? "null")); sessionStorage.removeItem(KEPT); } catch {}
/** whether anything is written and not sent, in any session's box (an automatic reload waits for it) */
export const anyDraft = () => drafts.any();
/** keep the drafts for the page that a reload brings: the words, the pictures if they fit, uploaded videos by their
 *  file (one still going up can't be kept) */
const keptVid = (v: Vid): Vid => ({ name: v.name, size: v.size, seconds: v.seconds, path: v.path, file: v.file, url: `/api/picture?file=${encodeURIComponent(v.file ?? "")}` });
export function keepDrafts() {
  const out = (pics: boolean) => drafts.out((d) => ({ text: d.text, pics: pics ? d.pics : [], vids: d.vids.filter((v) => v.path && v.file).map(keptVid) }));
  try { sessionStorage.setItem(KEPT, JSON.stringify(out(true))); }
  catch { try { sessionStorage.setItem(KEPT, JSON.stringify(out(false))); } catch {} }
}

// ---------- a message back in its box (FUN-293) ----------
const boxes = new Set<Composer>();
/** what was on its way, back in its session's box (× on it, or the page closing): its words first, then what was
 *  typed since; its pictures and videos (still going up, if they were) */
export function putBack(key: string, d: { text: string; pics: Pic[]; vids: Vid[] }, o: { inPrompt?: boolean } = {}) {
  const k = keyNow(key), cur = drafts.take(k);
  if (o.inPrompt) inPrompt.add(k);
  cur.text = [d.text.replace(/\s+$/, ""), cur.text].filter((t) => t.trim()).join("\n");
  cur.pics.push(...d.pics); cur.vids.push(...d.vids);
  for (const c of boxes) c.redraw(k);
}
// (the page closing with a message on its way, or a video going up: kept with the drafts, in the browser's storage so
// it outlasts a closed tab, the videos already up included; the ones that weren't are named, to add again)
const UNSENT = "wohn:unsent";
const readd = new Map<string, string[]>();
// (taken back while its words are still in the session's own prompt, where a try left them: said in the box, FUN-299)
const inPrompt = new Set<string>();
// (brought back after a close: kept again at the next close too, until it's sent or cleared, as it would have been)
const restored = new Set<string>();
addEventListener("beforeunload", (e) => { if (anyOut() || anyGoing()) { e.preventDefault(); e.returnValue = ""; } });
addEventListener("pagehide", () => {
  // (a copy, nothing changed: a page the browser keeps to come back to carries on as it was, below)
  const keep: Record<string, { d: Draft<Pic, Vid>; readd: string[] }> = {};
  const add = (k: string, d: { text: string; pics: Pic[]; vids: Vid[] }) => {
    const x = keep[k] ??= { d: { text: "", pics: [], vids: [] }, readd: [...(readd.get(k) ?? [])] };
    x.d.text = [x.d.text, d.text.replace(/\s+$/, "")].filter((t) => t.trim()).join("\n");
    x.d.pics.push(...d.pics);
    x.d.vids.push(...d.vids.filter((v) => v.path && v.file).map(keptVid));
    x.readd.push(...d.vids.filter((v) => !v.path).map((v) => v.name));
  };
  for (const o of allOuts()) add(keyNow(o.key), o);
  drafts.each((k, d) => { if (d.vids.some((v) => v.src) || keep[k] || restored.has(k)) add(k, d); });   // (a draft of words only: a reload keeps it)
  for (const [k, x] of Object.entries(keep)) if (!x.d.text.trim() && !x.d.pics.length && !x.d.vids.length && !x.readd.length) delete keep[k];
  if (!Object.keys(keep).length) { localStorage.removeItem(UNSENT); return; }
  try { localStorage.setItem(UNSENT, JSON.stringify(keep)); }
  catch { for (const x of Object.values(keep)) x.d.pics = []; try { localStorage.setItem(UNSENT, JSON.stringify(keep)); } catch {} }
});
addEventListener("pageshow", (e) => { if (e.persisted) localStorage.removeItem(UNSENT); });
try {
  const u = JSON.parse(localStorage.getItem(UNSENT) ?? "null") as Record<string, { d: Draft<Pic, Vid>; readd: string[] }> | null;
  for (const [k, x] of Object.entries(u ?? {})) {
    if (!x?.d || typeof x.d.text !== "string") continue;
    // (a reload kept the same draft as it was: this one stands for it)
    const cur = drafts.take(k);
    cur.text = x.d.text; cur.pics = Array.isArray(x.d.pics) ? x.d.pics : []; cur.vids = Array.isArray(x.d.vids) ? x.d.vids : [];
    if (x.readd?.length) readd.set(k, x.readd);
    restored.add(k);
  }
} catch {}

/** a touch screen with no keyboard brought to it (touchonly.ts) */
const touchOnly = () => document.documentElement.classList.contains("touch-only");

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
  private mic: HTMLButtonElement;
  private placeholder = "";
  // (its session is in a dialog on its screen, so a line would land in it: Enter asks first, Answer it or Skip the
  // question and send)
  private asking = false;
  private askEl = el("div", "c-asking");
  private mentions: TextMentions;
  private readdEl = el("div", "c-readd");
  // (where the room can hear, on a keyboard: FUN-339)
  private speakHint = (() => { const h = el("span", "keys-only c-speak-hint", "hold right ⌥ to speak · "); const p = () => { h.hidden = !canSpeak(); }; onSpeech(p); p(); return h; })();
  private promptEl = el("div", "c-readd");
  onSend: (text: string, pics: Pic[], skip?: boolean) => void = () => {};
  /** sent while a video is still going up: it waits in the conversation (outbox.ts) */
  onPost: (text: string, pics: Pic[], vids: Vid[], skip: boolean) => void = () => {};
  onAnswerIt: () => void = () => {};
  /** words spoken with right ⌥ into this box while it's empty: sent at once, as voice mode (chat.ts); by default, in */
  onSpeak: (w: string) => void = (w) => this.putWords(w);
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
    // (a microphone beside the picture: its words go into the box where the caret is, and wait for Send: FUN-332)
    const micKey = `box${++boxN}`;
    this.mic = micButton({ key: micKey, mode: "write", words: (w) => this.putWords(w) }, "c-mic ib");
    // (right ⌥ held speaks here too: empty, sent at once; with a draft (words, a picture, a video) or while it can't take
    // a line, the words join it and wait for Send: FUN-339)
    const drafted = () => !!this.blocked || !!this.input.value.trim() || this.pics.length > 0 || this.vids.length > 0;
    speakBoxes.add({ el: this.el, key: micKey, hasDraft: drafted, write: (w) => this.putWords(w), send: (w) => this.onSpeak(w) });
    row.append(add, this.mic, this.input, this.sendB);
    this.askEl.hidden = true;
    const answerB = el("button", "c-ask-b", "Answer it"), skipB = el("button", "c-ask-b skip", "Skip the question and send");
    answerB.type = skipB.type = "button";
    answerB.onmousedown = skipB.onmousedown = (e) => e.preventDefault();
    answerB.onclick = () => { this.askEl.hidden = true; this.onAnswerIt(); };
    skipB.onclick = () => { this.askEl.hidden = true; this.send(true); };
    this.askEl.append(el("span", "c-ask-t", "It's asking you something. Send this anyway?"), answerB, skipB);
    // (# a topic, @ a session, named anywhere in it: a list at the caret, FUN-251)
    this.mentions = new TextMentions(this.input, () => { this.saveDraft(); this.refresh(); });
    this.readdEl.hidden = true;
    this.promptEl.hidden = true;
    this.el.append(this.mentions.box, this.askEl, this.readdEl, this.promptEl, this.picsEl, row, this.hintEl, this.file);
    boxes.add(this);
    // (a video in this box up, or failed: Send and its title say so; refused, a note)
    onVid((v) => {
      if (!this.vids.includes(v) || (!v.path && !v.failed)) return;
      if (v.failed && !v.net) toast(`${v.name}: ${v.failed}`);
      this.refresh();
    });
    this.input.addEventListener("input", () => { this.saveDraft(); this.refresh(); });
    this.input.addEventListener("focus", () => { this.input.enterKeyHint = touchOnly() ? "enter" : "send"; });
    let width = 0;
    new ResizeObserver(() => { if (this.el.clientWidth !== width) { width = this.el.clientWidth; this.refresh(); } }).observe(this.el);
    this.input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (this.mentions.key(e)) return;
      // (a touch screen with no keyboard: Return is a new line, the arrow sends; a real keyboard sends with Enter: FUN-338)
      if (e.key === "Enter" && !e.shiftKey && !e.altKey && !touchOnly()) { e.preventDefault(); this.send(); }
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
      this.drawReadd();
    }
    this.placeholder = placeholder;
    this.input.placeholder = this.blocked ?? (this.asking ? "It's asking you something above: answer it there, or type here" : placeholder);
    // (its keys, a part of its own: a touch screen with no keyboard leaves them out, FUN-320)
    const keys = "Enter to send · Shift+Enter for a new line · ";
    if (hint.startsWith(keys)) this.hintEl.replaceChildren(el("span", "keys-only", keys), this.speakHint, hint.slice(keys.length)); else this.hintEl.textContent = hint;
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
  /** its draft changed from outside (a message taken back into it) */
  redraw(key: string) {
    if (this.key !== key) return;
    this.input.value = this.d.text;
    this.renderPics(); this.saveDraft(); this.drawReadd();
  }
  /** the videos to add again, after the page closed while they went up */
  private drawReadd() {
    // (still in its prompt too: sent unchanged, Wohn sends it from there with Enter; changed, it'd refuse)
    const ip = !!this.key && inPrompt.has(this.key);
    this.promptEl.hidden = !ip;
    if (ip) {
      const x = el("button", "c-readd-x"); x.innerHTML = ICON.close; x.title = "Done"; x.ariaLabel = "Done";
      x.onmousedown = (e) => e.preventDefault();
      x.onclick = () => { if (this.key) inPrompt.delete(this.key); this.drawReadd(); };
      this.promptEl.replaceChildren(el("span", "c-readd-t", "These words are also in the session's own typing box. Send them as they are, or clear that box in Terminal first."), x);
    } else this.promptEl.replaceChildren();
    const names = this.key ? readd.get(this.key) : undefined;
    this.readdEl.hidden = !names?.length;
    if (!names?.length) { this.readdEl.replaceChildren(); return; }
    const x = el("button", "c-readd-x"); x.innerHTML = ICON.close; x.title = "Done"; x.ariaLabel = "Done";
    x.onmousedown = (e) => e.preventDefault();
    x.onclick = () => { if (this.key) readd.delete(this.key); this.drawReadd(); };
    const pick = el("button", "c-readd-b", "Add it");
    pick.type = "button"; pick.onclick = () => this.file.click();
    this.readdEl.replaceChildren(el("span", "c-readd-t", `The page closed before ${names.length > 1 ? "these were" : "this was"} up: add ${names.length > 1 ? "them" : "it"} again · ${names.join(", ")}`), pick, x);
  }
  addFiles(files: File[]): boolean {
    const imgs = files.filter((f) => PIC_TYPES.test(f.type)), vids = files.filter((f) => VIDEO_TYPES.test(f.type));
    if ((!imgs.length && !vids.length) || this.blocked) return false;
    for (const f of vids) {
      if (f.size > MAX_VIDEO) { toast(`${f.name} is too big to send: videos up to ${MAX_VIDEO_WORDS}`); continue; }
      if (this.vids.length >= MAX_PICS) break;
      this.vids.push(newVid(f));
      // (one named to add again, now added: off the list)
      const names = this.key ? readd.get(this.key) : undefined;
      if (names && this.key) { const left = names.filter((n) => n !== f.name); if (left.length) readd.set(this.key, left); else readd.delete(this.key); this.drawReadd(); }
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
    this.picsEl.append(...this.vids.map((v) => videoThumb(v, () => { this.vids = this.vids.filter((x) => x !== v); forget(v); this.renderPics(); this.input.focus(); })));
    this.refresh();
  }
  private refresh() {
    grow(this.input, touchOnly() ? 124 : Math.max(120, innerHeight * 0.32));   // (on a phone: five lines, then it scrolls)
    // (a video still going up: Send works, and the message goes once it's up, FUN-293)
    const going = this.vids.some((v) => !v.path);
    this.sendB.disabled = !!this.blocked || (!this.input.value.trim() && !this.pics.length && !this.vids.length);
    this.mic.disabled = !!this.blocked;
    this.sendB.title = going ? "Send (Enter): it goes once the videos are up" : "Send (Enter)";
  }
  private saveDraft() { this.d.text = this.input.value; }
  /** words heard: in at the caret, as if typed (its draft kept, the box grown, Send ready); never sent by themselves */
  putWords(w: string) {
    if (this.blocked) { this.d.text = insertWords(this.d.text, null, null, w).value; this.input.value = this.d.text; this.refresh(); return; }
    const r = insertWords(this.input.value, this.input.selectionStart, this.input.selectionEnd, w);
    this.input.value = r.value;
    this.input.setSelectionRange(r.caret, r.caret);
    this.input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  private send(skip = false) {
    if (this.blocked) return;
    const words = this.input.value.replace(/\s+$/, ""), vids = this.vids;
    // (a video not up yet is counted at the length its line will have once it is)
    const text = [words, ...vids.map((v) => videoLine(v.path ? v : { ...v, path: `${"x".repeat(96)}.mp4` }))].filter(Boolean).join("\n");
    if (!text.trim() && !this.pics.length) return;
    if (this.asking && !skip) { this.askEl.hidden = false; return; }
    // (too long: not sent, and still in the box, FUN-278)
    if (text.length > SAY_MAX) { toast(tooLong(text.length)); return; }
    const pics = this.pics;
    if (this.key && inPrompt.delete(this.key)) this.drawReadd();
    this.d = this.key ? drafts.clear(this.key) : { text: "", pics: [], vids: [] };
    this.input.value = ""; this.renderPics();
    if (vids.some((v) => !v.path)) this.onPost(words, pics, vids, this.asking && skip);
    else this.onSend(text.replace(/\s+$/, ""), pics, this.asking && skip);
  }
}
