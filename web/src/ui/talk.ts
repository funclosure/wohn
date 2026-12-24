// `/` to talk, as in Wayside (its main.ts openSay and world.typeIn; the person, 12-13, of the big bar Wohn had: "this is too
// heavy, should be similar to how wayside have it ... or the larger version if needed, can have our option").
//
// You type in your own name tag, over your figure's head: "● Your name → Claude Hello", the name held still over you and
// the words growing to its right, a thin lamp ring while you type. Beside it, to its left, two small round buttons: a
// picture, and ⤢ for a longer message. Enter says the line and keeps you talking; Enter on an empty line, or Esc, is
// done (what isn't sent stays as a draft). Shift+Enter, or pasting several lines, takes what you wrote to the longer
// card. In first person you are the eye: the tag comes to the foot of the screen while you type, as Wayside's does.
//
// Whom you talk to: Claude (the main session) by default, shown lightly in the tag after your name. Tap a block (FUN-221:
// talking or not; it never opens a window), or type @, to talk to another (its tag gets the lamp ring); Backspace on an
// empty line goes back to Claude. Esc closes the @ list if it's open, else you're out, and whom you talk to goes back to
// Claude too, unless what you wrote waits unsent: then it stays with the one it was for.
// When the one you talk to waits for you, the "→ name" in your tag takes the lamp's colour; what it asks is on its slip
// at the bottom left (ui/asks.ts), which answers it.
//
// The longer card (Wayside's #long-card, FUN-42): several lines, Enter is a new line, ⌘↵ or Send sends it, Esc or ×
// closes it and keeps what's in it (a small lamp dot on ⤢ says so). While it's open your tag says "writing…".
// Pictures: paste, drop, or the picture button; they wait by your tag (or in the card) with their × until sent.
//
// What's said: your line rises into a bubble over your head (Wayside's bubble over whoever speaks) and fades after a
// while; the session's card over its block shows three dots while it works, then the gist of its reply
// (ui/chat/bubbles.ts). No column of what was said (the person, 12-13): F opens the full chat.
//
// URL switches for screenshots, without sending anything: ?talk=<session> opens the tag to it and shows its last line
// and reply as if just said (&working=1: as if it were still working; &draft=…: something typed; &long=1: the card).
import { api } from "../api.ts";
import { blocks } from "../scene/blocks.ts";
import { $, el, state, sessionOf, mainKey, toast, inDialog } from "./common.ts";
import { topicHooks, topicOf, sessionOfTopic, sortedTopics, projectOfTopic, shortProject, whoChip } from "./topics.ts";
import { projIcon } from "./projicon.ts";
import type { Topic } from "../api.ts";
import { tokenAt, candidates, candRow, tokenFor, mentionHint } from "./mention.ts";
import { wakeIfAsleep } from "./wake.ts";
import { heldOut } from "./history.ts";
import { openSession, chatShown, chat, windowOpen, closeWindow, windowShows, goToThread, switchToChat } from "./window.ts";
import { readPicture, picThumbs, grow, PIC_TYPES, MAX_PICS, type Pic } from "./chat/composer.ts";
import { miniBlock, drawMini } from "./miniblock.ts";
import { bubbleSay, bubbleWorking, bubbleNote, bubbleClear, onBubbleOpen, replyHeight } from "./chat/bubbles.ts";
import { pictures } from "./chat/chat.ts";
import { said, type Item } from "./chat/data.ts";
import { sending, sendingDone } from "./history.ts";
import { screenFoot } from "../edges.ts";
import { voiceHooks, voiceSent, voiceReply, voiceLead } from "./voice.ts";
import { micButton, canSpeak } from "./speech.ts";
import { insertWords } from "../speech-model.ts";

const PIC_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3.2" y="4.6" width="13.6" height="10.8" rx="2.2"/><circle cx="7.6" cy="8.6" r="1.3"/><path d="M3.6 13.9l3.9-3.3 2.9 2.4 2.2-1.8 3.8 3.1"/></svg>`;
const LONG_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11.8 3.5h4.7v4.7M16.5 3.5l-5 5M8.2 16.5H3.5v-4.7M3.5 16.5l5-5"/></svg>`;
const X_SVG = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>`;
const mac = /Mac|iPhone|iPad/.test(navigator.platform);

// ---------- the parts: your tag (#say), what's over it, the two buttons, the pictures waiting; the longer card ----------
// (#say is the tag itself: ui/chat/bubbles.ts keeps the replies clear of "#say.open")
const tag = $("#say") ?? el("div");
tag.id = "say"; tag.className = "t-tag";
const meEl = el("div", "t-me");                         // holds the tag; the rest hang off it, as Wayside's do
const above = el("div", "t-above"), saidEl = el("div", "t-said"), atEl = el("div", "t-at");
const nm = el("span", "t-nm"), toEl = el("button", "t-to"), words = el("span", "t-words");
const picB = el("button", "t-pic"), longB = el("button", "t-long"), picsEl = el("div", "t-pics");
const file = el("input");
// (under your tag, quietly: Tab opens the window of the one you're talking to, as a tap on a block no longer does,
// FUN-221; a tap on it does too, for a phone with no Tab)
const openHint = el("button", "t-open");
// (in the tag's right end, after what you type: a faint ⇥, how Tab opens the window when the hint under it is away;
// "⇥ open" on a hover or with ⌥, "Tab ⇥ to open" for a moment when you turn to another. A tap does what Tab does.
// FUN-229, on the bar without its hint: "how to user how that tab opens")
const keyB = el("button", "t-key");
keyB.type = "button";
keyB.innerHTML = '<span class="t-key-tab">Tab&nbsp;</span><kbd>⇥</kbd><span class="t-key-to">&nbsp;to</span><span class="t-key-open">&nbsp;open</span>';
keyB.onclick = (e) => { e.stopPropagation(); draft = typed(); openFullChat(true); };
let announceT: ReturnType<typeof setTimeout> | undefined;
function announceKey() {
  clearTimeout(announceT);
  keyB.classList.add("announce");
  announceT = setTimeout(() => keyB.classList.remove("announce"), 2000);
}
tag.replaceChildren(nm, toEl, words, keyB);
above.append(saidEl);
// (while you type in your line, a microphone there too: its words go in where the caret is, to read and send: FUN-332)
const micB = micButton({ key: "tag", mode: "write", words: (w) => putInLine(w) }, "t-mic");
meEl.append(above, atEl, picsEl, micB, picB, longB, tag, openHint);
document.body.append(meEl);
try { words.contentEditable = "plaintext-only"; } catch { words.contentEditable = "true"; }
words.spellcheck = false;
words.setAttribute("role", "textbox"); words.setAttribute("enterkeyhint", "send"); words.setAttribute("autocapitalize", "sentences");
picB.innerHTML = PIC_SVG; picB.title = "Add a picture"; picB.setAttribute("aria-label", "Add a picture");
longB.innerHTML = LONG_SVG; longB.title = "A longer message"; longB.setAttribute("aria-label", "A longer message");
file.type = "file"; file.accept = "image/png,image/jpeg,image/gif,image/webp"; file.multiple = true; file.className = "t-file"; file.tabIndex = -1;
meEl.append(file);

const card = el("div", "t-long-card"), longText = el("textarea", "t-long-text"), foot = el("div", "t-long-foot");
const longPic = el("button", "t-pic in-long"), hint = el("span", "t-long-hint"), go = el("button", "t-long-go", "Send");
const longX = el("button", "t-long-x"), longPics = el("div", "t-pics in-long");
longText.rows = 5; longText.placeholder = "Write a longer message…"; longText.setAttribute("aria-label", "A longer message");
longPic.innerHTML = PIC_SVG; longPic.title = "Add a picture";
hint.innerHTML = `<kbd>${mac ? "⌘" : "Ctrl"}</kbd><kbd>↵</kbd> to send`;
longX.innerHTML = X_SVG; longX.title = "Close (what you wrote stays)"; longX.setAttribute("aria-label", longX.title);
foot.append(longPic, hint, go);
card.append(longText, longPics, foot, longX);
card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "A longer message");
card.hidden = true;
document.body.append(card);
// our own buttons never take the focus from where you type
for (const b of [picB, longB, toEl, openHint, keyB, longPic, longX, go]) b.addEventListener("mousedown", (e) => e.preventDefault());

// ---------- spoken (FUN-332, FUN-333) ----------
/** words heard for your line: in where the caret is (at the end when it's away), as if typed there */
function putInLine(w: string) {
  if (longOpen()) {
    const r = insertWords(longText.value, longText.selectionStart, longText.selectionEnd, w);
    longText.value = r.value; longText.setSelectionRange(r.caret, r.caret); longDraft = longText.value; renderLong(); return;
  }
  if (!talking) openSay();
  const before = beforeCaret(), at = before === null ? typed().length : before.length;
  const r = insertWords(typed(), at, at, w);
  words.textContent = r.value; draft = typed();
  const n = words.firstChild;
  if (n && document.activeElement === words) { const rg = document.createRange(); rg.setStart(n, Math.min(r.caret, n.textContent!.length)); rg.collapse(true); const sel = getSelection()!; sel.removeAllRanges(); sel.addRange(rg); }
  checkAt(); placeMe();
}
const spokenTo = new Map<string, string>();              // sessions a spoken message went to (and its words): their next reply is read aloud
/** Talk in voice mode: the words go at once to whom Talk is turned to. Never into a question or a permission that waits
 *  for an answer: then they stay in your line, unsent, and a line says why */
function saySpoken(w: string) {
  const key = targetKey(), s = sessionOf(key);
  if (!key || !s) { putInLine(w); toast("The main session isn't running: your words are in your line, unsent"); return; }
  if (s.status === "waiting") { putInLine(w); toast(`${label(key)} is waiting for an answer first: your words are in your line, unsent`); return; }
  mine(w, [], s.main ? null : key);
  spokenTo.set(key, w);
  voiceSent(key);
  void deliver(key, w, [], false, aimedTopic, true);
}
voiceHooks.say = saySpoken;
voiceHooks.type = () => { if (!talking) openSay(); };
voiceHooks.draft = () => talking && (longOpen() ? longText.value : typed()).trim().length > 0;
voiceHooks.write = putInLine;
voiceHooks.follow = (key, from, words) => { spokenTo.set(key, words); follow(key, from); };

// ---------- whom you talk to ----------
export let talking = false;                             // the tag is open to type in, or the longer card is
let target: string | null = null;                       // a session key; null means the main session
// a topic (FUN-228): what you say goes to its session (target), named, and lands in its log; any other aim clears it
let aimedTopic: string | null = null;
const targetKey = () => target ?? mainKey();
const label = (key: string | null) => sessionOf(key)?.name ?? "Claude";   // (the main one by its own name: FUN-217)
const longOpen = () => !card.hidden;
const typed = () => words.textContent ?? "";
/** the full chat with whom you're talking to (or the main session), as F does */
export function openFullChat(fromTag = false) { const k = targetKey(); if (k) openTo(k, fromTag); }
/** a session's window, as "Read all" and Tab open it: one waiting for you where it waits, else its whole conversation.
 *  From your tag (Tab, the hint), closing it brings you back to your tag, turned to it, with what you'd typed (FUN-221) */
function openTo(key: string, fromTag = false) {
  const s = sessionOf(key);
  if (!s) return;
  endSay(false, fromTag);
  const back = fromTag ? () => { if (!talking) openSay(); } : undefined;
  if (s.status === "waiting") openSession(s, { tab: s.can.terminal ? "terminal" : "conversation", back });
  else openSession(s, { full: true, tab: "conversation", back });
}
onBubbleOpen((key) => openTo(key));
openHint.onclick = () => openFullChat(true);
/** a tap on a block (FUN-221: "when I tap on the session, it should not show the popup window directly, instead,
 *  should be like when I'm typing"): always the one thing, whatever is open: your tag, turned to it, ready to type */
export function aimAt(key: string) {
  const was = talking ? targetKey() : null;
  aimedTopic = null;
  if (windowOpen()) closeWindow();
  target = key !== mainKey() ? key : null;
  if (!talking) openSay();
  setTarget(target);
  if (targetKey() !== was) announceKey();                // (a block tapped: how to open it, a moment)
}
/** whom you're talking to, for what you see (sight.ts) */
export const talkingTo = () => (talking ? targetKey() : null);
/** whom your talk goes to, typing or not: the one you picked, or the main session (the history at the bottom right shows it) */
export const talkTarget = () => targetKey();

/** talk about a topic (# in your tag, the spike's card, a project's card, ⌘K's Talk): to its session, or the main
 *  session for one with none */
export function aimAtTopic(t: Topic) {
  const s = sessionOfTopic(t);
  // (in a session's window, FUN-266: "when I click the topic in full screen, it jump back out to scene". It stays: its
  // own topic goes into the window's line, focused; another session's switches the window to that thread, the way
  // back with it. One with no session: the room's agent, through the talk bar, as before)
  if (windowOpen() && s) {
    const ws = windowShows();
    if (ws?.key !== s.key) goToThread(s);
    if (!chatShown()) switchToChat();
    chat.aboutTopic(t);
    return;
  }
  if (windowOpen()) closeWindow();
  if (!talking) openSay();
  setTarget(s?.key ?? null, t.id);
}
topicHooks.aim = aimAtTopic;
export function setTarget(key: string | null, topic: string | null = null) {
  const was = targetKey();
  aimedTopic = topic;
  target = key && key !== mainKey() ? key : null;
  wakeIfAsleep(targetKey());                              // (asleep: it wakes as you turn to it, FUN-206)
  const s = sessionOf(targetKey());
  if (s) { const b = blocks.get(s.key); if (b) b.press = 1; }
  drawTag();
  if (talking && targetKey() !== was) announceKey();     // (turned to another: how to open it, a moment)
  for (const b of blocks.values()) b.tag.classList.toggle("target", talking && !!target && b.s.key === target);
  focusHere();
}
let toMb: HTMLElement | null = null;
function drawTag() {
  const s = sessionOf(targetKey());
  nm.textContent = state.room?.me?.name || "You";
  // (→, its block, small, and its name: which is which at a glance, FUN-218)
  toMb ??= miniBlock(null, "s");
  drawMini(toMb, s ?? null);
  const tp = topicOf(aimedTopic);
  if (aimedTopic && !tp) aimedTopic = null;               // (done, or gone: back to the session)
  // (a topic: "→ Docs Site · Release notes", its project's icon; to whom it goes, in the hint under it)
  // (the arrow, with your name before it, only with ⌥ held: FUN-229)
  if (tp) toEl.replaceChildren(el("span", "t-arrow", "→ "), projIcon(projectOfTopic(tp), "pj-ic t-tp-ic"), el("span", "t-topic", `${shortProject(tp.project)} · ${tp.title}`));
  else toEl.replaceChildren(el("span", "t-arrow", "→ "), toMb, el("span", "t-label", label(targetKey())));
  toEl.className = "t-to" + (target ? " other" : "") + (s ? "" : " gone") + (s?.status === "waiting" ? " waiting" : "");
  toEl.title = target ? `To ${label(target)} · back to ${label(mainKey())} (Esc)` : s ? "To Claude · tap a block or type @ to talk to another" : "The main session isn't running: type @ to talk to another";
  words.setAttribute("aria-label", `Say something to ${label(targetKey())}`);
  // (in a dialog on its screen: Tab answers it there; ⌘Enter puts it aside and sends)
  openHint.innerHTML = inDialog(s) ? (coarse() ? "It's asking you something · Answer it ›" : "It's asking you something · <kbd>Tab ⇥</kbd> answers it · <kbd>⌘⏎</kbd> skips it and sends")
    : tp ? `${coarse() ? "" : "<kbd>Tab ⇥</kbd> "}goes to ${escapeHtml(label(targetKey()))} · added to the topic's log`
    : coarse() ? "Open the session ›" : '<kbd>Tab ⇥</kbd> to open the session';
  openHint.title = `Open ${label(targetKey())}'s window`;
  openHint.hidden = !s;
  keyB.hidden = !s;
  keyB.title = `Open ${label(targetKey())}'s window (Tab)`;
  openHint.classList.toggle("urgent", inDialog(s) || !!tp);  // (shown without ⌥: what it's asking, or where a topic's line goes)
}
const coarse = () => matchMedia("(pointer: coarse)").matches;
const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
toEl.onclick = () => { if (target) setTarget(null); else focusHere(); };

// (the one you talk to waiting for you: the "Answer ›" note that was over your tag gave way to the slips, ui/asks.ts)
// the room changed: names, states, and whether the one you talk to is still there
export function refreshTalk() {
  meEl.classList.toggle("can-speak", canSpeak());
  // (woken, a session has a new key: the one you talk to is still it)
  if (target && !sessionOf(target)) target = state.room?.sessions.find((s) => s.was?.includes(target!))?.key ?? null;
  drawTag();
  demo();
}

// ---------- opening and closing ----------
function caretToEnd(n: HTMLElement) {
  const r = document.createRange(); r.selectNodeContents(n); r.collapse(false);
  const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r);
}
function focusHere() {
  if (longOpen()) { longText.focus(); return; }
  if (!talking) return;
  if (document.activeElement !== words) { words.focus(); caretToEnd(words); }
}
export function openSay() {
  if (chatShown()) { chat.focus(); return; }            // a conversation is open: its own line is the one to use
  if (!state.room?.main.key && !target) toast("The main session isn't running yet: type @ to talk to another, or see the note at the top");
  talking = true;
  tag.classList.add("open"); meEl.classList.add("typing");
  words.textContent = draft;
  setTarget(target);
  renderPics(); renderLongB(); placeMe();
  focusHere();                                           // straight into your tag: no tap needed
}
/** sayIt: what's in your tag goes (a tap elsewhere, as in Wayside); the longer card only ever closes, keeping its words.
 *  Leaving, whom you talk to goes back to the main session (FUN-221: "wohn is like the default when I didn't
 *  specify"), so a plain / starts with it: unless something you wrote waits unsent, which keeps the one it was for, or
 *  you're only stepping into its window (keep: Tab, the hint), from which you come back to it */
export function endSay(sayIt: boolean, keep = false) {
  if (!talking) return;
  if (longOpen()) closeLong();
  else if (sayIt && (typed().trim() || pics.length || refs.length) && !held()) { send(typed()); words.textContent = ""; }
  draft = typed();
  if (!keep && !draft.trim() && !longDraft.trim() && !pics.length && !refs.length) { target = null; aimedTopic = null; drawTag(); }
  talking = false;
  tag.classList.remove("open"); meEl.classList.remove("typing");
  closeAt();
  if (document.activeElement === words) words.blur();
  words.textContent = "";
  for (const b of blocks.values()) b.tag.classList.remove("target");
  placeMe();
}
let draft = "";                                         // what you typed and didn't send, for the next /
/** Esc, a layer at a time (FUN-221: "in some case, ESC cannot cancel selection"): out of typing first, what you
 *  typed and whom to kept; then, with the bar shut, whom to back to the main session, what you typed still kept. True
 *  if it did something */
export function escTalk(): boolean {
  if (talking) { endSay(false); return true; }
  if (!target && !aimedTopic) return false;
  target = null; aimedTopic = null; drawTag();
  return true;
}

// a tap on the room while talking is main.ts's (another block, or done): it mustn't take the focus from your tag first
addEventListener("mousedown", (e) => { if (talking && (e.target as HTMLElement)?.tagName === "CANVAS") e.preventDefault(); }, true);
// leaving for another field (your menu, a window's line): done, keeping what you wrote
words.addEventListener("blur", () => setTimeout(() => {
  const a = document.activeElement;
  if (!talking || longOpen() || !document.hasFocus() || a === words || (a && (meEl.contains(a) || card.contains(a)))) return;
  endSay(false);
}));

// ---------- typing in your tag ----------
words.addEventListener("input", () => {
  draft = typed();
  // (an editable left with only a <br> in it reads as empty but shows a blank line)
  if (!draft && words.firstChild) words.replaceChildren();
  checkAt();
  placeMe();
});
words.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229) return;    // the Enter that picks a word in 中文 or 日本語 is the input method's
  const rows = atRows();
  if (e.key === "Escape") {
    e.preventDefault();
    if (rows.length) closeAt();
    else endSay(false);                                  // (one Esc and you're out: whom you talk to goes back to the main session)
    return;
  }
  if (rows.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); atPick = (atPick + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length; markAt(); return; }
  if (rows.length && (e.key === "Tab" || (e.key === "Enter" && (mentioning || /^[@#]\S*$/.test(typed()))))) { e.preventDefault(); rows[atPick]?.click(); return; }
  if (e.key === "Backspace" && !typed() && (target || aimedTopic)) { e.preventDefault(); setTarget(aimedTopic ? target : null); return; }
  // Tab: the full chat with whom you're talking to (F outside your tag; here F is a letter); what you typed stays
  if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); draft = typed(); openFullChat(true); return; }
  // ⌘Enter, to a session in a dialog: its question put aside (Esc), then this sent
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && inDialog(sessionOf(targetKey())) && (typed().trim() || pics.length || refs.length)) {
    e.preventDefault(); send(typed(), true); words.textContent = ""; draft = ""; closeAt(); placeMe(); return;
  }
  if (e.key === "Enter" && (e.shiftKey || e.altKey)) { e.preventDefault(); openLong(); return; }
  if (e.key === "Enter") {
    e.preventDefault();
    if (!typed().trim() && !pics.length && !refs.length) return endSay(false);
    if (held()) return;
    send(typed()); words.textContent = ""; draft = ""; closeAt(); placeMe();
  }
});
words.addEventListener("paste", (e) => {
  e.preventDefault();
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => PIC_TYPES.test(f.type));
  if (files.length) { addPics(files); return; }
  const text = e.clipboardData?.getData("text/plain") ?? "";
  // several lines (code, a log): they go to the longer card, where lines are lines
  if (/\n/.test(text.trim())) { openLong(text); return; }
  document.execCommand("insertText", false, text.replace(/\s+/g, " "));
});
// a click on the tag, anywhere on it, is a click where you type
tag.addEventListener("mousedown", (e) => { if (talking && e.target !== words && e.target !== toEl) { e.preventDefault(); focusHere(); } });

// ---------- @: pick another ----------
let atPick = 0, mentioning = false;
const atRows = () => [...atEl.querySelectorAll<HTMLButtonElement>(".t-at-row")];
function closeAt() { atEl.replaceChildren(); atEl.classList.remove("on"); mentioning = false; }
/** what's typed before the caret, in your tag */
function beforeCaret(): string | null {
  const sel = getSelection();
  if (!sel?.rangeCount || !words.contains(sel.anchorNode) || !sel.isCollapsed) return null;
  const r = document.createRange(); r.selectNodeContents(words); r.setEnd(sel.anchorNode!, sel.anchorOffset);
  return r.toString();
}
/** # or @ in your words, not as the first character (FUN-251): a topic or a session named, not aimed at */
function checkMention(): boolean {
  const before = beforeCaret();
  const tok = before === null ? null : tokenAt(before);
  if (!tok || tok.start === 0) return false;
  const cs = candidates(tok.sign, tok.q);
  if (!cs.length) return false;
  cs.forEach((c) => atEl.append(candRow(c, "t-at-row", () => {
    const all = typed(), ins = tokenFor(c) + " ", after = all.slice(before!.length).replace(/^ /, "");
    words.textContent = all.slice(0, tok.start) + ins + after;
    const n = words.firstChild, at = tok.start + ins.length;
    if (n) { const r = document.createRange(); r.setStart(n, Math.min(at, n.textContent!.length)); r.collapse(true); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); }
    draft = typed(); closeAt(); placeMe();
  })));
  atEl.append(mentionHint(tok.sign));
  mentioning = true; atPick = 0; markAt();
  atEl.classList.add("on");
  return true;
}
function markAt() { atRows().forEach((r, i) => r.classList.toggle("on", i === atPick)); }
function checkAt() {
  closeAt();
  if (checkMention()) return;
  // # and a few letters: your open topics (FUN-228: "right, # is good, and I can still ask inline")
  const h = /^#(\S*)$/.exec(typed());
  if (h) {
    const q = h[1].toLowerCase();
    for (const t of sortedTopics().filter((x) => `${x.title} ${x.project} ${x.session ?? ""}`.toLowerCase().includes(q)).slice(0, 8)) {
      const b = el("button", "t-at-row t-at-topic");
      b.append(projIcon(projectOfTopic(t), "pj-ic t-tp-ic"), el("b", "", t.title), el("span", "t-at-sub", shortProject(t.project)), whoChip(t));
      b.onmousedown = (ev) => ev.preventDefault();
      b.onclick = () => { words.textContent = ""; draft = ""; closeAt(); aimAtTopic(t); };
      atEl.append(b);
    }
    if (!atEl.firstChild) atEl.append(el("div", "t-at-none", sortedTopics().length ? `No open topic with "${h[1]}"` : "No open topics yet"));
    // (first in your tag, # aims; elsewhere it names one: FUN-251)
    atEl.append(el("div", "t-at-none mn-hint", "↵ talks about it · a word first, and # only names one"));
    atPick = 0; markAt();
    atEl.classList.add("on");
    return;
  }
  const m = /^@(\S*)$/.exec(typed());
  if (!m) return;
  const q = m[1].toLowerCase();
  const rank = { waiting: 0, busy: 1, idle: 2, asleep: 3 } as const;
  const list = (state.room?.sessions ?? []).filter((s) => s.key !== targetKey() && (s.name.toLowerCase().includes(q) || (s.main && "claude".includes(q))))
    .sort((a, b) => Number(b.main) - Number(a.main) || Number(!!b.place) - Number(!!a.place) || rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
  for (const s of list.slice(0, 8)) {
    const b = el("button", "t-at-row");
    b.append(el("span", "t-dot " + s.status), el("b", "", s.name),
      el("span", "t-at-sub", s.status === "waiting" ? "needs you" : s.status === "busy" ? "working" : s.place ? "on the desk" : "in the tray"));
    b.onmousedown = (ev) => ev.preventDefault();
    b.onclick = () => { words.textContent = ""; draft = ""; closeAt(); setTarget(s.key); };
    atEl.append(b);
  }
  if (atEl.firstChild) atEl.append(el("div", "t-at-none mn-hint", "↵ talks to it · a word first, and @ only names one"));
  atPick = 0; markAt();
  atEl.classList.toggle("on", !!atEl.firstChild);
}

// ---------- the longer card ----------
let longDraft = "";
function renderLongB() { longB.classList.toggle("has-draft", !!longDraft.trim()); }
function renderLong() { go.disabled = !longText.value.trim() && !pics.length && !refs.length; renderLongB(); grow(longText, Math.min(330, innerHeight * 0.42)); }
/** carry: more to put at its end (pasted lines) */
function openLong(carry = "") {
  // what was typed in your tag comes along
  const here = [typed().trim(), carry.trim()].filter(Boolean).join("\n");
  if (here) longDraft = longDraft.trim() ? `${longDraft.replace(/\s+$/, "")}\n${here}` : here;
  words.textContent = ""; draft = ""; closeAt();
  if (!talking) { talking = true; tag.classList.add("open"); meEl.classList.add("typing"); setTarget(target); }
  meEl.classList.add("writing");
  card.hidden = false;
  longText.value = longDraft;
  drawTag(); renderPics(); renderLong(); placeMe();
  longText.focus();
  longText.setSelectionRange(longText.value.length, longText.value.length);
  longText.scrollTop = longText.scrollHeight;
}
function closeLong() {
  if (!longOpen()) return;
  longDraft = longText.value;
  longText.blur();
  card.hidden = true;
  meEl.classList.remove("writing");
  drawTag(); renderPics(); renderLongB();
}
function sendLong() {
  const text = longText.value.replace(/\s+$/, "").replace(/^\s*\n/, "");
  if ((!text.trim() && !pics.length && !refs.length) || held()) return;
  send(text);
  longText.value = ""; longDraft = "";
  closeLong();
  endSay(false);
}
longText.addEventListener("input", () => { longDraft = longText.value; renderLong(); });
longText.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendLong(); }
  else if (e.key === "Escape") { e.preventDefault(); closeLong(); endSay(false); }
});
longText.addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => PIC_TYPES.test(f.type));
  if (files.length) { e.preventDefault(); addPics(files); }
});
go.onclick = sendLong;
longX.onclick = () => { closeLong(); endSay(false); };
longB.onclick = () => openLong();

// ---------- a card from the board, to talk about (FUN-171): a chip by your tag, and its id and title go with what you say ----------
export interface Ref { id: string; title: string; url?: string }
let refs: Ref[] = [];
/** talk about this card: your tag opens with it beside, as a chip with its × */
export function talkAbout(r: Ref) {
  if (!refs.some((x) => x.id === r.id)) refs.push(r);
  if (!talking) openSay(); else { renderPics(); focusHere(); }
}
function refChips(): HTMLElement[] {
  return refs.map((r, i) => {
    const d = el("div", "t-ref"), x = el("button", "t-ref-x");
    d.title = r.title;
    d.append(el("b", "", r.id), el("span", "", r.title));
    x.innerHTML = X_SVG; x.title = "Remove"; x.setAttribute("aria-label", `Don't refer to ${r.id}`);
    x.onmousedown = (e) => e.preventDefault();
    x.onclick = () => { refs.splice(i, 1); renderPics(); focusHere(); };
    d.append(x);
    return d;
  });
}
/** what goes to the session: the cards first, a line each, then your words */
const withRefs = (text: string, rs: Ref[]) =>
  rs.length ? `${rs.map((r) => `[About ${r.id}: ${r.title}${r.url ? ` (${r.url})` : ""}]`).join("\n")}${text.trim() ? `\n\n${text}` : ""}` : text;

// ---------- pictures ----------
let pics: Pic[] = [];
async function addPics(files: File[]) {
  for (const f of files.slice(0, MAX_PICS - pics.length)) { const p = await readPicture(f); if (p && pics.length < MAX_PICS) pics.push(p); }
  renderPics(); focusHere();
}
function renderPics() {
  const host = longOpen() ? longPics : picsEl, other = longOpen() ? picsEl : longPics;
  other.replaceChildren();
  picThumbs(host, pics, (i) => { pics.splice(i, 1); renderPics(); focusHere(); });
  host.prepend(...refChips());
  for (const b of [picB, longPic]) b.classList.toggle("has-pic", pics.length > 0);
  if (longOpen()) renderLong();
}
const pickPictures = () => file.click();
picB.onclick = pickPictures; longPic.onclick = pickPictures;
file.onchange = () => { addPics([...(file.files ?? [])]); file.value = ""; };
export function dropPictures(files: File[]) {
  // (a session's window open: its message box takes pictures and videos, FUN-257)
  if (chatShown()) return chat.addPictures(files);
  const imgs = files.filter((f) => PIC_TYPES.test(f.type));
  if (!imgs.length) {
    if (files.some((f) => f.type.startsWith("video/"))) { toast("A video goes in a session's window: open one, and drop it on its message box"); return true; }
    return false;
  }
  if (!talking) openSay();
  addPics(imgs);
  return true;
}
export function dragOverPictures(on: boolean) {
  chat.dropping(on && chatShown());
  const yes = on && !chatShown();
  meEl.classList.toggle("drop", yes && !longOpen()); card.classList.toggle("drop", yes && longOpen());
}

// ---------- where it all is: over your head (second person), or at the foot of the screen (first person) ----------
let over: { x: number; y: number } | null = null;
/** where the top of your head is on screen, each frame (main.ts), or null when it isn't in view */
export function mineOver(p: { x: number; y: number } | null) { over = p; placeMe(); }
// (FUN-229: "make this on the bottom in this condition", the camera close behind you and the tag pushed to the
// top edge, what's over it cut off) over your head only while all of it sits well on screen; else docked at the foot
// of the screen, in the middle, where "/ talk ? keys" is. It glides between the two, and a margin keeps it from
// flipping back and forth as the camera moves
let docked = false, glideT = 0;
const DOCK_AT = 0.1, UNDOCK_AT = 0.1 + 0.06;   // (of the screen's height, from its top: the top of the tag and what's over it)
function dock(on: boolean) {
  if (on === docked) return;
  docked = on;
  meEl.classList.toggle("docked", on);
  meEl.classList.add("glide"); clearTimeout(glideT);
  glideT = window.setTimeout(() => meEl.classList.remove("glide"), 380);
}
function placeMe() {
  const shown = talking || saidEl.childElementCount > 0;
  meEl.classList.toggle("on", shown);
  if (!shown) return;
  meEl.classList.toggle("pinned", !over);
  const withTag = talking;
  // (the top of it all, over your head: the tag, and what's over the tag, your lines said)
  if (over) {
    const top = over.y - (withTag ? tag.offsetHeight : 0) - (above.offsetHeight ? above.offsetHeight + 5 : 0);
    // (a narrow screen: the replies over your lines count too, and it docks when they won't fit under your name's
    // button, so the column has the screen's height: FUN-322)
    const reply = innerWidth <= 560 ? replyHeight() : 0;
    const at = reply ? 56 / innerHeight : DOCK_AT;
    dock(top - (reply ? reply + 6 : 0) < innerHeight * (docked ? at + 0.06 : at));
  } else dock(false);
  // (Wayside: typing while your figure is out of view, the tag comes to the foot of the screen, its foot 64 px up;
  // docked, where the keys' hint is, which hides while you type. The foot is above a phone's keyboard: FUN-322)
  // (over a phone's home bar: FUN-330)
  const foot = screenFoot();
  let x = over && !docked ? over.x : innerWidth / 2;
  let y = over && !docked ? Math.min(over.y, foot - 14) : docked && withTag ? foot - 14 : foot - 64;
  // the middle of your name is over you; the words grow to its right, so nothing moves as you type
  const lead = withTag ? nm.offsetLeft + nm.offsetWidth / 2 : 0;
  const side = withTag && !longOpen() ? (micB.hidden ? 58 : 84) + (picsEl.childElementCount ? picsEl.offsetWidth + 6 : 0) : 8;
  let left = Math.max(side, x - lead);
  const room = Math.round(Math.max(150, Math.min(340, innerWidth - 10 - left)));
  if (tag.style.maxWidth !== room + "px") tag.style.maxWidth = room + "px";
  if (withTag) y = Math.max(y, tag.offsetHeight + 12);
  // (all of it inside the screen, 12 px from each side, your lines over the tag included: on a phone they ran off the
  // right edge, over a reply, FUN-322)
  const wide = Math.max(withTag ? tag.offsetWidth : 0, above.offsetWidth);
  if (withTag) left = Math.max(12, Math.min(left, innerWidth - 12 - wide));
  if (!withTag) left = Math.max(12 + above.offsetWidth / 2, Math.min(innerWidth - 12 - above.offsetWidth / 2, x));
  meEl.style.transform = `translate(${left.toFixed(1)}px, ${y.toFixed(1)}px) translateY(-100%)`;
}
addEventListener("resize", placeMe);
visualViewport?.addEventListener("resize", placeMe);

// your lines said: bubbles over your tag, the newest at its foot, each fading up and out after a while
function mine(text: string, urls: string[], to: string | null) {
  const d = el("div", "tm");
  if (to) d.append(el("div", "tm-to", "→ " + label(to)));
  if (urls.length) d.append(pictures(urls, "tm-pics"));
  if (text.trim()) d.append(el("div", "tm-text", text.trim()));
  saidEl.append(d);
  while (saidEl.children.length > 3) saidEl.firstChild!.remove();
  placeMe();
  setTimeout(() => { d.classList.add("going"); setTimeout(() => { d.remove(); placeMe(); }, 400); }, 12000);
}

// ---------- saying it, and following the reply ----------
// A background session that waits on a question would take a typed line as its answer: hold the line, say where to go.
function held() {
  const s = sessionOf(targetKey());
  if (!inDialog(s)) return false;
  toast(`${label(s!.key)} is asking you something: Tab answers it · ⌘Enter skips it and sends`);
  return true;
}
async function send(text: string, skip = false, topic = aimedTopic) {
  const key = targetKey(), s = sessionOf(key);
  if (!key || !s) { toast("No one to talk to: the main session isn't running"); return; }
  const images = pics, about = refs; pics = []; refs = []; renderPics();
  text = withRefs(text, about);
  mine(text, images.map((p) => p.url), s.main ? null : key);
  await deliver(key, text, images, skip, topic);
}
/** to the session, shown in the history card at once (FUN-194); Try again there sends it again */
async function deliver(key: string, text: string, images: typeof pics, skip = false, topic: string | null = null, spoken = false) {
  const out = sending(key, text, images.map((p) => p.url));
  bubbleWorking(key, true);
  let from: number, how: string;
  try { ({ from, how } = await api.say(key, text, images.map((p) => ({ type: p.type, data: p.data })), skip, topic ?? undefined, spoken)); }
  catch (e) {
    toast(`Couldn't reach ${label(key)}: ${(e as Error).message}`); bubbleWorking(key, false);
    if (spokenTo.delete(key)) voiceReply(key, "");
    sendingDone(out, false, () => void deliver(key, text, images, skip, topic));
    return;
  }
  sendingDone(out, true);
  if (how === "held") heldOut(out);                      // (asleep: it goes in once it's woken, FUN-206)
  follow(key, from);
}
// what the session says after this, until it's quiet again: each reply to its card over its block
const following = new Map<string, number>();
function follow(key: string, from: number) {
  const id = (following.get(key) ?? 0) + 1;
  following.set(key, id);
  const t0 = Date.now();
  let seenBusy = false, got = 0, last = "";
  // (a spoken message: its first words read at once, and the answer as soon as its record says the turn ended, not
  // once the session is seen idle; looked at more often meanwhile: FUN-343)
  const spoken = () => spokenTo.has(key);
  // (and its first line from the session's screen, a background one's, seconds before the disk has it: asked one look
  // at a time, until a whole line, the disk's first line, or 60 s: FUN-343)
  const words = spokenTo.get(key);
  if (words !== undefined) void (async () => {
    while (following.get(key) === id && spoken() && !got && Date.now() - t0 < 60e3) {
      const r = await api.firstLine(key, words).catch(() => null);
      if (r?.none) return;
      if (r?.line && r.whole) { if (following.get(key) === id && spoken() && !got) voiceLead(key, r.line); return; }
      await new Promise((ok) => setTimeout(ok, 250));
    }
  })();
  const tick = async () => {
    if (following.get(key) !== id) return;
    let wait = spoken() ? 500 : 1500;
    try {
      const r = await said.tail(key, from);
      from = r.next;
      for (const x of r.items) {
        if (x.who !== "agent") continue;
        got++; last = x.text;
        bubbleSay(key, x.text);
        if (!spoken()) continue;
        if (x.ends) { spokenTo.delete(key); voiceReply(key, x.text); }
        else if (got === 1) voiceLead(key, x.text);
      }
      if (r.status === "busy") seenBusy = true;
      if (r.status === "waiting") {
        const what = r.pending ? (r.pending.questions ? r.pending.text : `It wants to use ${r.pending.tool}.`) : r.waitingFor ?? "It needs you.";
        bubbleNote(key, what);
        wait = 3000;
      } else bubbleWorking(key, r.status === "busy" || (!got && !seenBusy && Date.now() - t0 < 8000));
      const quiet = r.status === "idle" && (seenBusy || got > 0 || Date.now() - t0 > 8000);
      if (quiet || Date.now() - t0 > 15 * 60e3) {
        following.delete(key); bubbleWorking(key, false); if (!got) bubbleClear(key);
        if (spokenTo.delete(key)) voiceReply(key, last);   // (spoken to: the reply that ends its turn, read aloud: FUN-333)
        return;
      }
    } catch {}
    setTimeout(tick, wait);
  };
  setTimeout(tick, 1200);
}

// ---------- ?talk=<session>: your tag and a reply, for screenshots ----------
let demoDone = false;
async function demo() {
  const q = new URLSearchParams(location.search), name = q.get("talk");
  if (demoDone || !name || !state.room) return;
  const s = state.room.sessions.find((x) => x.name === name || x.key === name);
  if (!s) return;
  demoDone = true;
  openSay(); setTarget(s.key);
  if (q.get("draft")) { words.textContent = q.get("draft")!; draft = typed(); caretToEnd(words); placeMe(); }
  if (q.get("long")) openLong();
  const p = await said.page(s.key, null, 12).catch(() => null);
  if (!p) return;
  const lastYou = [...p.items].reverse().find((x: Item) => x.who === "you" && x.pics?.length) ?? [...p.items].reverse().find((x: Item) => x.who === "you");
  const lastClaude = [...p.items].reverse().find((x: Item) => x.who === "agent");
  if (lastYou) mine(lastYou.text, lastYou.pics ?? [], s.main ? null : s.key);
  if (q.get("working")) { bubbleWorking(s.key, true); return; }
  if (lastClaude) bubbleSay(s.key, lastClaude.text);
}
