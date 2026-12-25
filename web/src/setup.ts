// The room's setup, the person's own (FUN-212, stage 5 of FUN-179): where the board's cards come from, and their own keys.
// It lives in room.json under "setup"; anything left out is Wohn's default. Shared by the server and the page.
export type BoardSource =
  | { source: "posted" }                              // whatever the main session posts with `wohn board` (as it always was)
  | { source: "linear"; project: string }             // a Linear project: the main session fetches it and posts it
  | { source: "github"; repo: string }                // GitHub issues (owner/name): the same, with gh
  | { source: "file"; file: string }                  // a plain Markdown file in the room's folder, which Wohn reads itself
  | { source: "none" };                               // no board: it isn't on the wall
// playground: where the room's things to try come from (FUN-262): owner/name on GitHub, a git address, a folder, or
// "none"; unset, Wohn's own (server/playground.ts)
/** arrivals (FUN-279): "ask", a new session waits at the tray's edge for you to place it (the default); "auto", it's
 *  put on the desk at a free spot by itself, as before */
/** voice (FUN-332): the file the person's ElevenLabs key is in, a path (never the key itself); read by the server only,
 *  and never sent to the page */
/** languages (FUN-355): the ones the person speaks to the room, as ISO 639-1 codes ("en", "zh"), theirs first; unset,
 *  any. A line heard as another is written down again with theirs named */
export interface Setup { board: BoardSource; keys: Partial<Record<KeyAction, string>>; playground?: string; arrivals?: "auto"; voice?: string; reader?: string; languages?: string[] }

/** the room's keys, and what each does by default (the person's own `keys` in room.json win) */
export const KEYS_DEFAULT = { fullChat: "f", whiteboard: "w", menu: "e", dress: "d", zen: "z", sofa: "s", read: "r", snap: "p", shelf: "b", view: "v", board: "t" } as const;
export type KeyAction = keyof typeof KEYS_DEFAULT;
export const KEY_SAYS: Record<KeyAction, string> = {
  fullChat: "the chat, full screen", whiteboard: "the whiteboard up close", menu: "your menu", dress: "dress the room", zen: "zen: just the room",
  sofa: "the sofa", read: "read a book", snap: "snap and mark", shelf: "the shelf up close", view: "first person / second person",
  board: "the board up close (O there: where its cards are from)",
};

// ---------- where the board's cards are from (FUN-294) ----------
// Its name and address come with the cards (`wohn board` takes {"issues": [...], "from": {"name", "url"}}), so Wohn
// names no tracker of its own; a board from GitHub or Linear has them from what's known already. No address: no button.
export interface BoardFrom { name: string; url?: string }
/** what a post says it's from, made safe: a short name; an address only if it's http or https */
export function cleanFrom(raw: unknown): BoardFrom | undefined {
  const r = (raw && typeof raw === "object" ? raw : {}) as { name?: unknown; url?: unknown };
  const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
  if (!name) return undefined;
  let url: string | undefined;
  if (typeof r.url === "string") { try { const u = new URL(r.url.trim()); if (u.protocol === "https:" || u.protocol === "http:") url = u.href; } catch {} }
  return url ? { name, url } : { name };
}
/** where the board's cards are from, and its page: as posted, or as the room's setup and the cards' own links say */
export function boardFrom(setup: Setup | undefined, board: { from?: BoardFrom; cards?: { url?: string }[] } | null | undefined): BoardFrom & { file?: boolean } {
  const s = setup?.board;
  if (s?.source === "file") return { name: s.file, file: true };
  const posted = board?.from ? cleanFrom(board.from) : undefined;
  if (posted) return posted;
  const link = board?.cards?.find((c) => c.url)?.url ?? "";
  if (s?.source === "github") return { name: "GitHub", url: `https://github.com/${s.repo}/issues` };
  const gh = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\//.exec(link);
  if (gh) return { name: "GitHub", url: `https://github.com/${gh[1]}/issues` };
  const ln = /^https:\/\/linear\.app\/([\w-]+)\//.exec(link);
  if (s?.source === "linear" || ln) return ln ? { name: "Linear", url: `https://linear.app/${ln[1]}` } : { name: "Linear" };
  return { name: "the main session" };
}

export function cleanSetup(raw: unknown): Setup {
  const r = (raw && typeof raw === "object" ? raw : {}) as any, b = r.board ?? {};
  const str = (v: unknown, n = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "");
  let board: BoardSource = { source: "posted" };
  if (b.source === "none") board = { source: "none" };
  else if (b.source === "linear" && str(b.project)) board = { source: "linear", project: str(b.project) };
  else if (b.source === "github" && /^[\w.-]+\/[\w.-]+$/.test(str(b.repo))) board = { source: "github", repo: str(b.repo) };
  else if (b.source === "file") board = { source: "file", file: /^[\w.-]+\.md$/.test(str(b.file)) ? str(b.file) : "board.md" };
  // keys: a letter each, none taken twice (a clash: that action keeps its default)
  const keys: Partial<Record<KeyAction, string>> = {};
  const want = Object.entries(r.keys ?? {}).filter(([k, v]) => k in KEYS_DEFAULT && typeof v === "string" && /^[a-z]$/.test(v)) as [KeyAction, string][];
  const count = new Map<string, number>();
  for (const a of Object.keys(KEYS_DEFAULT) as KeyAction[]) { const v = want.find(([k]) => k === a)?.[1] ?? KEYS_DEFAULT[a]; count.set(v, (count.get(v) ?? 0) + 1); }
  for (const [k, v] of want) if (count.get(v) === 1 && v !== KEYS_DEFAULT[k]) keys[k] = v;
  const pg = typeof r.playground === "string" ? r.playground.trim() : "";
  const playground = pg === "none" || /^[\w.-]+\/[\w.-]+$/.test(pg) || /^(https:\/\/|git@)\S+$/.test(pg) || /^(~|\/)/.test(pg) ? pg.slice(0, 300) : undefined;
  const vc = typeof r.voice === "string" ? r.voice.trim() : "";
  const voice = /^(~|\/)[^\0\n]{0,299}$/.test(vc) ? vc : undefined;
  // (reader, FUN-333: the voice that reads replies aloud, by name or an ElevenLabs voice id)
  const reader = typeof r.reader === "string" && /^[A-Za-z0-9]{2,32}$/.test(r.reader.trim()) ? r.reader.trim() : undefined;
  const languages = cleanLanguages(r.languages);
  return { board, keys, ...(playground ? { playground } : {}), ...(r.arrivals === "auto" ? { arrivals: "auto" as const } : {}), ...(voice ? { voice } : {}), ...(reader ? { reader } : {}), ...(languages ? { languages } : {}) };
}
/** the person's languages: "en,zh", or a list; two or three letters each, up to six, each once; none, undefined */
export function cleanLanguages(raw: unknown): string[] | undefined {
  const list = (Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[\s,]+/) : []).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z]{2,3}$/.test(x));
  const once = [...new Set(list)].slice(0, 6);
  return once.length ? once : undefined;
}
export const keyFor = (s: Setup | undefined, a: KeyAction) => s?.keys?.[a] ?? KEYS_DEFAULT[a];
