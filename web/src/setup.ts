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
export interface Setup { board: BoardSource; keys: Partial<Record<KeyAction, string>>; playground?: string; arrivals?: "auto" }

/** the room's keys, and what each does by default (the person's own `keys` in room.json win) */
export const KEYS_DEFAULT = { fullChat: "f", whiteboard: "w", menu: "e", dress: "d", zen: "z", sofa: "s", read: "r", snap: "p", shelf: "b", view: "v" } as const;
export type KeyAction = keyof typeof KEYS_DEFAULT;
export const KEY_SAYS: Record<KeyAction, string> = {
  fullChat: "the chat, full screen", whiteboard: "the whiteboard up close", menu: "your menu", dress: "dress the room", zen: "zen: just the room",
  sofa: "the sofa", read: "read a book", snap: "snap and mark", shelf: "the shelf up close", view: "first person / second person",
};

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
  return { board, keys, ...(playground ? { playground } : {}), ...(r.arrivals === "auto" ? { arrivals: "auto" as const } : {}) };
}
export const keyFor = (s: Setup | undefined, a: KeyAction) => s?.keys?.[a] ?? KEYS_DEFAULT[a];
