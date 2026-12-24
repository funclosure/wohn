// Talking to Wohn's local server (server/main.ts).
export type Status = "busy" | "waiting" | "idle" | "asleep";
/** a session's project (FUN-225): the shelf's (shelf: its id), or its git repository's, not on the shelf */
// from: where the room took it from, when not its folder: its work (FUN-274), or the person's own choice
export interface Project { name: string; folder: string; shelf?: string; icon?: boolean; from?: "work" | "you" }
/** What Wohn can do with a session (server/agents/types.ts Can, docs/48 §4): the page shows only what's here. */
export interface Can {
  read: boolean;
  say: "typed" | "message" | false;      // how a line gets to it: typed in, as you; or a message from Wohn
  answer: "screen" | "protocol" | false; // its dialogs answered from the room
  terminal: boolean;                     // the Terminal tab
  rename: boolean; wake: boolean; stop: boolean;
}
/** a session's model (FUN-265): its effort where its tool has one; next: chosen, taken from its next turn (Codex) */
// restart: switched by restarting the session on the model, its conversation carried on (Claude Code)
export interface SessionModel { id: string; name: string; effort?: string; next?: { id: string; name: string; effort?: string }; can: boolean; restart?: boolean }
export interface ModelChoice { id: string; name: string; efforts?: string[] }
export interface Session {
  key: string; id: string | null; pid: number; name: string; cwd: string;
  agent: string; agentName: string;      // the tool that runs it: "claude", "Claude Code"
  model?: SessionModel;                  // what it runs on, and whether it can be switched from its window now (FUN-265)
  can: Can; status: Status; waitingFor?: string;
  host?: string;              // the terminal app an interactive one runs in: Rex, Herdr, Ghostty… (FUN-242)
  main: boolean; place: { x: number; z: number } | null;
  /** new, waiting at the tray's edge for the person to place it (FUN-279): since when, and the spot the room suggests
   *  (an agent's, by `wohn place`, or a free one) */
  arriving?: { at: number; suggest: { x: number; z: number }; by?: "agent" };
  /** its block's own colour and screen mark, the person's (FUN-218) */
  look?: { color?: string; mark?: string };
  /** its status line (FUN-219): the person's statusLine command run on it, its colours as data */
  statusline?: StatusLine;
  sites?: string[];
  project?: Project;
  projectNone?: true;                    // its project set to none by the person (FUN-274)
  projectsSeen?: Project[];              // the projects its work went into, most first (FUN-274)                                    // (what it hosts, the tailnet's first: FUN-222)
  ask?: Ask;                     // what it waits on, while it waits (server/sessions.ts askOf)
  posed?: Posed[];               // what it asks with `wohn ask`, and carries on meanwhile (ui/asks.ts)
  doing?: Doing;                 // its own line of what it's doing (FUN-181, `wohn doing`)
  /** retired by Claude Code for idling (FUN-206): since when, and whether it's waking now */
  asleep?: { since: number; why: string; waking?: boolean; to?: string };   // (why "switching": to another model, `to`: FUN-265)
  was?: string[];                // the keys it had before it was woken (newest first)
  /** who started it (FUN-229): the key of that session as it is now, if it's in the room, and its name */
  parent?: { key?: string; name: string };
  /** what its project runs, to play from the room (FUN-241, `wohn run`) */
  run?: string;
  active?: number;               // in the tray: when it last did anything (its transcript's last write), ms
}
/** a session's own line of what it's doing now, and whether that waits on you (server/world.ts) */
export interface Doing { text: string; at: number; waiting?: boolean }
/** what a session is doing now, for the card when you point at its block (FUN-184; /api/now) */
export interface Now {
  key: string; name: string; status: Status; cwd: string; agent: string; agentName: string; can: Can;
  step: { who: "tool" | "agent"; text: string; at?: string } | null; turn: string | null; last: string | null;
  doing: Doing | null; ask: Ask | null;
}
/** What a waiting session waits on, short: a permission prompt, a question, or just "input" when nothing says which. */
/** a question a session asks with `wohn ask`: it doesn't stop; the answer goes to it as a line (server/world.ts) */
export interface Posed { id: string; text: string; options?: string[]; multi?: boolean; at: number }
export interface Ask {
  kind: "permission" | "question" | "input"; text: string; tool?: string; detail?: string;
  options?: { label: string; description?: string }[]; multi?: boolean; questions?: number;
  reach?: "attach" | "pane" | "protocol";  // how Wohn can answer it: attached (a background session), or through its terminal's pane (Rex, Herdr)
}
/** The dialog on a session's screen (server/screen.ts): its numbered choices; `typed` ones are rows you type in;
 *  `checked` a multi-select's ticks; tabs: a question in parts, its row of parts; amend: a permission prompt that takes
 *  words with a choice (No, and tell Claude…) */
export interface Dialog {
  title: string; lines: string[]; multi: boolean; tabs?: string; amend?: boolean;
  choices: { n: number; label: string; description?: string; typed?: boolean; checked?: boolean }[];
}
import type { Fig } from "./figure/protocol.ts";
import type { Answer } from "./ui/answering.ts";
import type { Design } from "./design.ts";
/** a city kept with the room: one of GeoNames' world cities (FUN-172; server/world.ts) */
export interface SkyPlace { id: string; name: string; zh: string; country: string; countryZh: string; cc?: string; lat: number; lon: number; tz: string }
/** Wayside's three: the sun over the city now, or a fixed day or evening */
export type SkyMode = "now" | "day" | "evening";
/** a thread of work the room carries (FUN-228; server/topics.ts): who it waits on, what's next */
export interface Topic { id: string; title: string; project: string; session?: string; waiting: "you" | "session" | "wohn"; next: string; state: "open" | "done"; opened: string; updated: string }
export interface Room {
  sessions: Session[];
  problems?: string[];                   // what went wrong with an agent lately (a Pi relay left without its Pi…)
  topics?: Topic[];                      // the open ones, newest change first (FUN-228)
  room: { city: string | null; place?: SkyPlace; sky?: SkyMode; door: "open" | "closed"; motto: string; spike?: { x: number; z: number } };
  main: { name: string; key: string | null; note: string | null; off?: boolean };
  parts?: { name: string; v: number }[];
  interior?: unknown;
  voice?: boolean;                       // the room can write down what is said (FUN-332): a key on the server
  setup?: unknown;                       // where the board's cards come from, the person's own keys (FUN-212: web/src/setup.ts)
  interiorNotes?: string[];                    // the room itself as the person has it (FUN-211: web/src/interior.ts)   // the person's own parts, in the room's folder (FUN-209)
  me?: { look?: Fig; name?: string };
  shown?: Shown[];
  /** what was said to a sleeper: held until it's up, or not sent and why (FUN-299); pics: their files in pictures/ */
  held?: { id: string; key: string; text: string; pics: string[]; at: number; state: "held" | "going" | "failed"; why?: string }[];
  board?: { at: number; cards: Card[]; from?: { name: string; url?: string } } | null;
  dress?: Design;             // how the room is dressed (FUN-176)
  trusts?: Trust[];
  books?: Book[];             // his books on the shelf (FUN-192)
  playground?: Playground;    // things to try, a row of their own on the shelf (FUN-262)
  shelf?: ShelfItem[];        // the apps and projects on the shelf (FUN-189)           // folders waiting for you to trust them before a session starts there (FUN-180)
  build?: string | null;      // the page's build that's out now (FUN-166): a page running an older one offers a reload
  home: string;
}
/** an app or project on the shelf (FUN-189; server/shelf.ts): its icon at /api/shelf/icon?id= when it has one */
export interface ShelfItem { id: string; name: string; folder: string; about: string; icon: boolean; sites?: string[] }
/** the room's Playground (FUN-262): things to try, from their own repo; what each needs, checked on this Mac */
export interface PlayNeed { what: string; ok: boolean | null; found?: string; how?: string; optional?: boolean }
export interface PlayEntry { id: string; name: string; about: string; repo: string; folder: string; kind: "terminal" | "web"; run: string; url?: string;
  needs: PlayNeed[]; ready: boolean; path: string | null; tried: boolean }
export interface Playground { source: string | null; dir: string | null; error?: string; entries: PlayEntry[] }
/** a book on the shelf (FUN-192; server/books.ts): its cover at /api/cover/<cover> when it has one */
export interface Book { id: string; title: string; author: string; line?: string; link?: string; isbn?: string; cover?: number; at: number }
export interface Found { title: string; author: string; cover: number | null }
/** a folder Claude Code hasn't trusted yet, where a session is to start: a slip with Yes and No (FUN-180) */
export interface Trust { id: string; name: string; cwd: string; at: number; by?: string }   // by: the session that asked for it (FUN-264)
/** a ticket on the kanban on the wall (FUN-159) */
export interface Card { id: string; title: string; status: string; url: string; at: number; desc?: string }
/** something a session shows you (`wohn show`, FUN-157): a slip at the bottom left until you open it or put it away */
export interface StatusLine { segs: { t: string; c?: string; b?: true }[]; level: "ok" | "amber" | "red"; pct: number; model: string; branch?: string; own?: true }
export interface Shown { id: string; url: string; title: string; from: string; at: number }
export interface Said { who: "you" | "agent" | "peer"; text: string; at?: string; from?: string; images?: number }

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch("/api" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? j.out ?? `HTTP ${r.status}`);
  return j as T;
}
export const api = {
  place: (key: string, at: { x: number; z: number } | "tray" | "anywhere") =>
    call<{ ok: boolean }>("/place", at === "tray" ? { key, tray: true } : at === "anywhere" ? { key } : { key, ...at }),
  room: (b: Partial<Room["room"]> & { look?: Fig }) => call<Room>("/room", b),
  trust: (id: string, yes: boolean) => call<{ ok: boolean }>("/trust", { id, yes }),
  /** a session's own look, and its name (FUN-218): null clears a part back to Wohn's own */
  look: (key: string, look: { color?: string | null; mark?: string | null }) => call<{ ok: boolean }>("/look", { key, look }),
  stop: (key: string) => call<{ ok: boolean }>("/stop", { key }),
  rename: (key: string, name: string) => call<{ ok: boolean; later?: boolean }>("/rename", { key, name }),
  /** start a background session in a folder (on the desk): {ok, trust?} when its folder waits to be trusted (a slip) */
  // the shelf (FUN-192): books by ISBN or by hand, through Open Library on the server; projects from their folders
  bookIsbn: (isbn: string) => call<{ book: Found | null; failed?: boolean }>(`/book-isbn?isbn=${encodeURIComponent(isbn)}`),
  bookCover: (title: string, author: string) => call<{ cover: number | null }>(`/book-cover?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}`),
  bookAdd: (b: { isbn?: string; title: string; author?: string; line?: string; link?: string; cover?: number | null }) => call<{ ok: boolean; book: Book }>("/books", { add: b }),
  bookRemove: (id: string) => call<{ ok: boolean }>("/books", { remove: id }),
  folders: () => call<{ folders: { folder: string; name: string; about: string }[]; root?: string }>("/shelf/folders"),
  shelfAdd: (folder: string, name: string, about: string) => call<{ ok: boolean }>("/shelf", { add: folder, name, about }),
  shelfRemove: (id: string) => call<{ ok: boolean }>("/shelf", { remove: id }),
  tryIt: (id: string, dir?: string) => call<{ ok: boolean; path?: string; kind?: string; name?: string | null; trust?: string; missing?: { what: string; how?: string }[] }>("/playground/try", { id, ...(dir ? { dir } : {}) }),
  models: (key: string) => call<{ now: SessionModel | null; can: boolean; models: ModelChoice[] }>(`/models?key=${encodeURIComponent(key)}`),
  setModel: (key: string, id: string, effort?: string) => call<{ ok: boolean; out: string; next?: boolean; restart?: boolean }>("/model", { key, id, ...(effort ? { effort } : {}) }),
  setProject: (key: string, folder: string | null) => call<{ ok: boolean; project: Project | null }>("/project", { key, folder }),
  start: (name: string, cwd: string) => call<{ ok: boolean; trust?: string; out?: string; where?: string }>("/new", { name, cwd }),
  dress: (b: Record<string, string>) => call<{ design: Design; bad: string[] }>("/dress", b),
  startMain: () => call<{ ok: boolean; note?: string }>("/main/start", {}),
  /** skip: a background session in a dialog has it put aside first (Esc), so the line isn't taken as its answer */
  say: (key: string, text: string, pictures: { type: string; data: string }[] = [], skip = false, topic?: string, spoken = false) =>
    call<{ from: number; how: "typed" | "message" | "held"; held?: string }>("/say", { key, text, pictures, ...(skip ? { skip: true } : {}), ...(topic ? { topic } : {}), ...(spoken ? { spoken: true } : {}) }),
  /** a spoken message's first reply line, from a background session's screen before the disk has it (FUN-343) */
  firstLine: (key: string, words: string) => call<{ line?: string; whole?: boolean; none?: boolean }>("/firstline", { key, words }),
  /** a topic and its log (FUN-228) */
  topic: (id: string) => call<{ topic: Topic; log: string }>(`/topic?id=${encodeURIComponent(id)}`),
  /** every topic, closed ones too (FUN-252: ⌘K finds them) */
  allTopics: () => call<{ topics: Topic[] }>("/topics?all"),
  /** close a topic, or open it again, from the room: its log says you did (FUN-252) */
  topicState: (id: string, op: "done" | "open") => call<{ ok: true; topic: Topic }>("/topic", { op, id, by: "you" }),
  /** answer a `wohn ask` question: what's picked, and any words; it goes to the session as a line */
  answerPosed: (id: string, picks: string[], text?: string) => call<{ ok: boolean; how: string; session: string }>("/posed/answer", { id, picks, text }),
  /** wake a session that's asleep (FUN-206) */
  wake: (key: string) => call<{ ok: boolean; note?: string }>("/wake", { key }),
  ask: (key: string) => call<{ dialog: Dialog | null }>(`/ask?key=${encodeURIComponent(key)}`),
  now: (key: string) => call<Now>(`/now?key=${encodeURIComponent(key)}`),
  news: (since: string) => call<{ build: string | null; news: { id: string | null; text: string }[] }>(`/news?since=${encodeURIComponent(since)}`),
  shownDone: (id: string) => call<{ ok: boolean }>("/shown/done", { id }),
  held: (id: string, op: "retry" | "drop") => call<{ ok: boolean }>("/held", { id, op }),
  /** one choice {n, label}; with words in its row {n, label, text}; several {picks, text?} (FUN-190) */
  answer: (key: string, a: Answer) => call<{ ok: boolean; error?: string; next?: Dialog | null }>("/answer", { key, ...a }),
  said: (key: string, from: number | null) =>
    call<{ items: Said[]; next: number; status: Status }>(`/said?key=${encodeURIComponent(key)}${from === null ? "" : `&from=${from}`}`),
};

// the room, pushed by the server whenever it changes; reconnects if the server restarts
let events: WebSocket | null = null;
/** send on the events socket (what you see, a picture asked for); dropped while the server is away */
export function tell(m: object) { if (events?.readyState === WebSocket.OPEN) events.send(JSON.stringify(m)); }
let asked: (m: any) => void = () => {};
/** the server asking this page for something (a picture of the view: {type: "see", id}) */
export function onAsk(cb: (m: any) => void) { asked = cb; }
export function onRoom(cb: (r: Room) => void, onDown: (down: boolean) => void) {
  let ws: WebSocket;
  const open = () => {
    ws = events = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/events`);
    ws.onopen = () => onDown(false);
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === "room") cb(m); else asked(m); };
    ws.onclose = () => { onDown(true); setTimeout(open, 1500); };
  };
  open();
}

/** its lines go in typed, as you would (Claude Code: a background session, attached) */
export const typedIn = (s: { can: Can }) => s.can.say === "typed";
/** Wohn can only message it and read it: paler on the desk, "runs in a pane" (Claude Code: one in a terminal app) */
export const messaged = (s: { can: Can }) => s.can.say !== "typed";
/** where an interactive session runs, in words: "a Rex pane", "a Herdr pane", or "a terminal" when its app isn't known
 *  (FUN-242: once always Rex) */
export const paneName = (s: { host?: string }) => (s.host ? `a ${s.host} pane` : "a terminal");
