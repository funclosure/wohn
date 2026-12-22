// What the room knows of a session, whatever tool runs it (FUN-244, docs/48-agents.md). Every agent adapter gives its
// sessions in this shape; the room and the page see nothing else. Step 2 moves Claude Code's own code behind an adapter
// with no change in behaviour, so these are the shapes the room has always used; the model of docs/48 §2 (agent, where,
// can) comes in with the page's own change (step 4).
import type { HostHint, Pane } from "../hosts.ts";
import type { Page, Tail, Pending } from "./claude/transcript.ts";
export type { Said, Who, QueueOp, Page, Tail, Pending, Question } from "./claude/transcript.ts";

export type Kind = "background" | "interactive" | "protocol";   // Claude Code: attached, or in a terminal; protocol: reached by its tool's own API (Codex)
export type Status = "busy" | "waiting" | "idle" | "asleep";
export interface Session {
  key: string;            // the session id (a UUID); stays the same for the life of the session
  id: string | null;      // a background session's short id, for `claude attach`
  pid: number;
  name: string;
  cwd: string;
  kind: Kind;
  status: Status;
  waitingFor?: string;
  host?: string;          // the terminal app it runs in (FUN-242): Rex, Herdr, or what its TERM_PROGRAM names; none for a background one
}

/** What Wohn can do with a session (docs/48 §4): the page shows only what's here, and no agent claims more than it can. */
export interface Can {
  read: boolean;                                   // its conversation
  say: "typed" | "message" | false;               // how a line gets to it: typed in, as you; or a message from Wohn
  answer: "screen" | "protocol" | false;          // its dialogs answered from the room (keys on its screen, or the tool's API)
  terminal: boolean;                               // the Terminal tab: a live terminal on it
  rename: boolean;                                 // from the room
  wake: boolean;                                   // asleep, it comes back
  stop: boolean;
}

/** a session's model as the room shows it (FUN-265): what it runs on, its effort where the tool has one, and what it
 *  will run on from its next turn, if that's been chosen and not yet taken */
export interface ModelNow { id: string; name: string; effort?: string; next?: { id: string; name: string; effort?: string } }
/** a model it could switch to: its efforts where it has them, the default one first */
export interface ModelChoice { id: string; name: string; efforts?: string[] }

/** a session that has ended and could be carried on (Claude Code: a background session it retired, or one stopped) */
export interface Ended { key: string; id: string; name: string; cwd: string; startedAt: number; state: string; kind?: Kind }   // kind: as it wakes (background, unless said)

/** One tool's sessions, as the room uses them (grows area by area through step 2: docs/48 §3). */
export interface AgentAdapter {
  id: string;                        // "claude"
  name: string;                      // "Claude Code"
  /** what Wohn can do with one of its sessions */
  can(s: Session): Can;
  /** the sessions running now (one-shot calls left out) */
  list(): Promise<Session[]>;
  /** a worktree's tail in a folder, folded into its project for a session's line (Claude Code: .claude/worktrees/<n>) */
  worktree: RegExp;
  /** the command that attaches a live terminal to a background session, by its id (the window's Terminal tab) */
  attach?(id: string): string[];
  /** the ones that have ended, as of the last list() */
  ended(): Ended[];
  /** of those, the ones the tool put to sleep (Claude Code retires an idle background session), by short id */
  retired?(): Map<string, { at: number; why: string }>;
  /** what a session's process environment says of the terminal it runs in (server/hosts.ts) */
  hostHint?(pid: number): HostHint | null;

  // ---- the conversation (a cursor is the tool's own: Claude Code's is a byte offset in its transcript) ----
  /** a page of what was said, going back from `before` (null: the end) */
  read(s: Session, before: number | null, limit?: number): Promise<Page>;
  /** what was said after `after`, live */
  tail(s: Session, after: number): Promise<Tail>;
  /** where the conversation ends now: what a reply is read from */
  end(s: Session): Promise<number>;
  /** what it waits on, from its conversation (a question, a tool asking to go ahead) */
  pending(s: Session): Promise<Pending | null>;
  /** the folder it works in now (it may have moved into a worktree since it started) */
  cwdNow(s: Session): Promise<string | null>;
  /** when its conversation last changed */
  activeAt(s: Session): number | null;
  /** a picture in its conversation, by where it is */
  picture(s: Session, at: number, i: number): Promise<{ bytes: Buffer | Blob; type: string } | null>;
  /** whether it has a conversation of its own yet (one just carried on writes none until it's spoken to) */
  hasTalk(s: Session): Promise<boolean>;
  /** what to read while it has none: the room says which session it carries on (main.ts, by its line) */
  carriedFrom?(f: (s: Session) => Promise<Session | null>): void;

  // ---- what it waits on, and answering it ----
  /** short, for its slip */
  ask(s: Session): Promise<Ask | null>;
  /** the dialog its screen shows now, exactly (null: none) */
  dialog(s: Session): Promise<Dialog | null>;
  /** put the dialog aside (a question unanswered, a permission refused) */
  dismiss(s: Session): Promise<{ ok: boolean; error?: string }>;
  answer(s: Session, n: number, label: string): Promise<Answered>;
  answerTyped(s: Session, n: number, label: string, words: string): Promise<Answered>;
  answerMany(s: Session, picks: { n: number; label: string }[], words?: string): Promise<Answered>;
  /** the terminal pane it runs in, if Wohn can reach one (an interactive session's Rex or Herdr pane) */
  pane(s: Session): Promise<Pane | null>;

  // ---- talking ----
  /** a line to it, with pictures (files Wohn saved): how it went in, typed as the person or as a message */
  say(s: Session, text: string, pictures: string[]): Promise<"typed" | "message">;

  // ---- its life ----
  /** rename it in place, where the tool can (Codex: thread/name/set); without it, a background session is carried on
   *  under the new name (Claude Code: stop, then resume) */
  rename?(s: Session, name: string): Promise<{ ok: boolean; error?: string }>;
  /** start one in the background in `cwd`, under `name`; carrying on conversation `resume` if given; `prompt` its first line */
  start(o: StartOptions): Promise<{ ok: boolean; out: string }>;
  /** stop one (by the id the tool gives it: Claude Code's short id); its conversation is kept, to carry on */
  stop(id: string): Promise<{ ok: boolean; out: string }>;
  /** a folder the tool must be told it may work in, asked in the room (Claude Code's trust question: FUN-180) */
  trust?: TrustFlow;
  /** what went wrong that the person should hear of (Pi: a relay left without its Pi), lately */
  problems?(): string[];
  /** what the room's agent needs of this tool when it runs it (docs/48 §7) */
  /** its model, and choosing another from its window's head (FUN-265). Each tool its own way: Claude Code's /model typed
   *  into it, Pi's set_model, Codex's model for its next turn. None: its model isn't shown as a choice */
  models?: {
    now(s: Session): ModelNow | null;
    /** whether it can be switched from the room now (Claude Code: a background session, idle) */
    can(s: Session): boolean;
    list(s: Session): Promise<ModelChoice[]>;
    /** next: it takes effect from its next turn (Codex), not at once */
    set(s: Session, id: string, effort?: string): Promise<{ ok: boolean; out: string; next?: boolean }>;
    /** switched by carrying it on, restarted on the model (Claude Code: --resume with --model): the room does that, as for a
     *  rename, so its block stays; set() isn't used */
    byRestart?: boolean;
  };
  /** the folders and files its session worked in, oldest first: its project when it started in none (FUN-274) */
  workPaths?(s: Session): Promise<string[]>;
  /** a line under each session, as the person's own status line has it (Claude Code's statusLine: FUN-219) */
  statusLines?: {
    step(list: Session[], onChange: () => void): Promise<void>;
    of(key: string): unknown;
  };
  roomAgent?: {
    briefFile: string;                                      // the file in its folder it reads as its brief
    prepare(cwd: string, wohn: string): Promise<void>;      // its folder made ready, before the brief is written
    allow(cwd: string, wohn: string): Promise<void>;        // the wohn command allowed without asking
    carryOn(cwd: string, last?: string): string | undefined;   // the conversation to carry on (a key to resume)
    /** whether it can run as the room's agent now (installed; for Pi, a model it can use), and what the person should
     *  know first (Pi on an Anthropic login: billed as extra usage, FUN-247) */
    ready?(): Promise<{ ok: boolean; why?: string; warn?: string }>;
    /** what its brief adds for this tool: where the person's rules name a Claude Code tool, what to use instead */
    briefNotes?(wohn: string, home: string): string;
  };
}
/** how a session is started (or carried on: resume, a session's key); `room` when it's the room's agent (FUN-247):
 *  the note it's given besides its brief, and the room's folder it may write in */
// model: the model it starts on, for this session only (FUN-265: Claude Code's --model; nothing saved)
export interface StartOptions { name: string; cwd: string; prompt?: string; resume?: string; room?: { note: string; home: string }; model?: string }
/** asking the person, in the room, whether the tool may work in a folder; then starting the session there */
export interface TrustFlow {
  /** whether a start's output says the folder isn't trusted */
  untrusted(out: string): boolean;
  /** put the question to the person (it waits in the room as a slip); `changed` when its state moves */
  ask(name: string, cwd: string, prompt: string | undefined, changed: () => void): Promise<{ ok: boolean; id?: string; out: string }>;
  /** the person's answer; `started` once the session is up (or failed to) */
  answer(id: string, yes: boolean, changed: () => void, started: (p: { id: string; name: string; cwd: string; at: number }, ok: boolean, out: string) => Promise<void>): Promise<{ ok: boolean; error?: string }>;
  state(id: string): { state: string; name: string; cwd: string; out: string } | null;
  /** the questions waiting now */
  now(): { id: string; name: string; cwd: string; at: number }[];
  /** whether a page is watching it */
  watched(id: string): boolean;
}
/** how an answer went: taken (and the next part of a question in parts), or why not, with the dialog as it is now */
export interface Answered { ok: boolean; error?: string; dialog?: Dialog | null; next?: Dialog | null }

/** one row of a dialog on a session's screen */
export interface Choice {
  n: number;                    // its number: the key that picks it
  label: string;
  description?: string;
  typed?: boolean;              // a row you type in (Type something else; No, and tell Claude…): the cursor goes there, then words
  checked?: boolean;            // in a multi-select: ticked
}
/** what a dialog on a session's screen asks, read off it: its choices, which the cursor is on, whether it takes several */
export interface Dialog { title: string; lines: string[]; choices: Choice[]; multi: boolean; tabs?: string; at?: number; onSubmit?: boolean; amend?: boolean }

/** what a waiting session waits on, short, for its slip in the room */
export interface Ask {
  kind: "permission" | "question" | "input";
  text: string;                       // a question: the question; a permission: what it wants to do, in a line
  tool?: string;                      // a permission: the tool (Bash, Edit, an MCP tool's own name)
  detail?: string;                    // a permission: the command, or the file
  options?: { label: string; description?: string }[];   // a single question's options, as it gave them
  multi?: boolean;                    // more than one may be picked
  questions?: number;                 // how many questions it asks (in parts: each answered in turn)
  reach?: "attach" | "pane" | "protocol";          // how Wohn can answer it: attached (a background session), or through its terminal's pane (Rex, Herdr)
}
