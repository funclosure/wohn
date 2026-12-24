// What the page knows of the room right now, and small things every part of the UI uses.
import type { Room, Session } from "../api.ts";

export const state: { room: Room | null } = { room: null };
export const sessionOf = (key: string | null | undefined): Session | null =>
  (key && state.room?.sessions.find((s) => s.key === key)) || null;
export const mainKey = () => state.room?.main.key ?? null;
/** it needs you: a dialog on its screen, or a question it asked with `wohn ask` (and carries on meanwhile) */
export const needsYou = (s: Session) => s.status === "waiting" || !!s.posed?.length;
/** a session whose lines are typed in, in a dialog on its screen: a line typed to it now would land in that dialog */
export const inDialog = (s: Session | null | undefined) => !!s && s.can.say === "typed" && s.status === "waiting";

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
export function chips<K>(host: HTMLElement, entries: readonly (readonly [K, string])[], isOn: (k: K) => boolean, onPick: (k: K) => void) {
  host.replaceChildren(...entries.map(([k, label]) => {
    const b = el("button", "chip" + (isOn(k) ? " on" : ""), label);
    b.onclick = () => onPick(k);
    return b;
  }));
}

const toastEl = $("#toast");
let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string) {
  toastEl.textContent = text;
  // (over the windows, and clear of an open window's header and its buttons when that sits at the top: a full window,
  // or the phone's; FUN-343)
  const head = document.querySelector("#win.open .w-head")?.getBoundingClientRect();
  const strip = document.querySelector<HTMLElement>("#win.open .tp-strip:not([hidden])")?.getBoundingClientRect();
  const under = Math.max(head?.bottom ?? 0, strip?.height ? strip.bottom : 0);   // (under its topic strip too)
  toastEl.style.top = head && head.height && head.top < 40 ? `${Math.round(under + 8)}px` : "";
  toastEl.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 2800);
}

export const typingInField = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable || !!a.closest(".xterm"));
};

// Claude's replies are Markdown; on a small strip over a block, show them as plain words
export function plain(md: string) {
  return md.replace(/```[\s\S]*?```/g, "[code]").replace(/`([^`]*)`/g, "$1").replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/^#+\s*/gm, "").replace(/^\s*[-*]\s+/gm, "· ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\n{2,}/g, "\n").trim();
}
