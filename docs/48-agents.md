# 48 · Agents: a common session model, with agent and terminal adapters (FUN-244)

The person, 2026-12-16: "how much we're tighting to Claude … or it's also can support Codex / Pi, etc", then "how to design
the architecture properly", and "no need quick win". So this isn't a screen-scraping shortcut for other tools. It is a
split of the server into three layers:

- **the room**: places, names, looks, topics, parents, asks, the page. It knows sessions only through one common model.
- **agents**: Claude Code, Codex, Pi. One adapter per tool. It finds that tool's sessions, reads their conversations,
  and talks to them.
- **terminals**: Rex, Herdr, Claude's own background attach, and later tmux. One adapter per terminal app. It finds a
  session's pane, reads its screen and presses keys.

This doc records what is Claude-specific today, file by file, and the interfaces that replace it. Step 2 moves today's
code behind them with no change in behaviour.

## 1 · Where Claude lives today

Every place the server or page assumes Claude Code, checked against the code on 2026-12-16 (branch
`room/fun-244-agents`, from 1cfd85e).

| What | Where | What's Claude-specific |
|---|---|---|
| Finding sessions | `sessions.ts` `listSessions` | `claude agents --json --all`: key = sessionId, `id` = bg short id, pid, kind background/interactive, status busy/waiting/idle, `waitingFor`; ended bg sessions kept as `ended` |
| One-shot calls hidden | `sessions.ts` `oneShots`, `SCRATCH` | `-p`/`--print`/`--no-session-persistence` in the command line; Claude's scratchpad folder |
| Sleep (retired) | `sessions.ts` `retired` | `~/.claude/daemon.log` "bg retire <id>" lines |
| Transcript location | `sessions.ts` `transcriptPath`, `activeAt`; `mainSession.ts` `projectDir`, `newest`, `hasTalk` | `~/.claude/projects/<cwd with non-alphanumerics as ->/<key>.jsonl`, glob fallback, worktree moves |
| Transcript format | `transcript.ts` (all) | Claude's JSONL records: user/assistant/tool_use/tool_result, `isMeta`, queue-operation, `<cross-session-message>`, `[Request interrupted…]`, `[Image #n]`, system reminders, compaction; `Who` has `"claude"` |
| What it waits on | `transcript.ts` `pendingAt`; `sessions.ts` `askOf`, `jobNeeds` | AskUserQuestion in the transcript; permission text from `~/.claude/jobs/<id>/state.json` `needs` |
| Its folder now | `sessions.ts` `lastCwd` | the last `"cwd"` in the transcript |
| Dialogs on screen | `screen.ts` `dialogOf` (+ `TYPED`: "tell Claude") | Claude Code's dialog drawing: numbered rows, ❯, hint line, Submit row, tabs, "tab to amend" |
| Answering | `sessions.ts` `answer`, `wordsInto`, `tickAll`, `dismiss` | key sequences for Claude's dialogs (digit picks, Tab opens to words, Up out of a typed row, Esc) |
| Reaching the screen | `sessions.ts` `withTerm`, `withAttach`; `hosts.ts` | background: `claude attach <id>` in a pty; interactive: Rex/Herdr pane (FUN-242) |
| Typing a line | `sessions.ts` `typeInto`, `typeOnce` | `claude attach`, Option+Enter for new lines, bracketed-paste picture paths |
| Messaging | `sessions.ts` `sendToSocket` | `~/.claude/sessions/<pid>.json` `messagingSocketPath`, `{type:"user",message}` line; arrives as a `<cross-session-message>` |
| Start / resume / stop | `sessions.ts` `startBackground`, `stopBackground` | `claude --bg -n <name> --append-system-prompt … [--resume <key>]`, `claude stop <id>` |
| The brief to sessions | `sessions.ts` `ASK_NOTE` | passed with `--append-system-prompt`; says "Claude sessions" and AskUserQuestion |
| Wake, rename, carry on | `main.ts` `carryOn`, `wake`, `settleStart`, `talkOf`, `renameWorking`, `renameSession` | resume gives a new key; `ended` + `retired` decide "asleep"; state `"failed"` means the resume didn't find its conversation; renaming = stop + resume under a new `-n` |
| Lines (identity) | `main.ts` `lineOf` | name + folder, with `.claude/worktrees/<n>` folded into the project |
| Trust | `trust.ts` (all), `main.ts` `mainTrusted`, `/api/new` | Claude's trust dialog text, `~/.claude.json` projects, `untrusted(out)` |
| The room's agent | `mainSession.ts` | `~/.wohn/main/CLAUDE.md` written per start; `.claude/settings.json` there; resume the newest transcript |
| Status line | `statusline.ts` | the person's `statusLine` from `~/.claude/settings.json`, fed Claude's JSON; model ids → names and context windows (`idOf`, `displayName`, `windowOf`) |
| Terminal tab | `main.ts` `/api/pty` | `claude attach <id>`; only for a background session |
| Play env | `play.ts` `start` | drops `CLAUDE_CODE_OAUTH_TOKEN` (the play is not a session; stays as it is) |
| The `wohn` CLI's caller | `bin/wohn` (ask, new, show, note, draw) | `CLAUDE_CODE_SESSION_ID`, `CLAUDE_PID` |
| Parentage | `main.ts` `/api/new`, `adoptChildren` | the caller's `CLAUDE_CODE_SESSION_ID` |
| The page | `api.ts` `Session.kind`, `Said.who: "claude"`, `Now.step.who`; `chat.ts`, `history.ts`, `talk.ts` (`who === "claude"`); `window.ts` `canTerm`, rename (`kind === "background"`); `common.ts` `inDialog`; `blocks.ts`, `miniblock.ts` (pale for interactive); `trust.ts` text; `menu.ts` | `kind` stands for two things at once: "Wohn can type into it and attach a terminal", and "Claude's --bg". `who: "claude"` is the agent's voice |

**What is already agent-neutral:** the room (`world.ts`: places by key, looks by name, parents by line), topics, doing,
`wohn ask`'s posed questions, the shelf, Play, ink, sites, projects, the whole 3D page.

## 2 · The common session model

This is what the page sees, and the only thing it sees. Adapters fill it in, and the room adds its own fields on top
(place, look, doing, posed, topic, parent, project, sites).

```ts
/** an agent tool Wohn knows: "claude" | "codex" | "pi" (an adapter's id) */
export type AgentId = string;
export type State = "busy" | "waiting" | "idle" | "asleep";

export interface AgentSession {
  key: string;                 // unique while it runs. Claude: its session id, as today. Others: "<agent>:<their id>"
  agent: AgentId;
  name: string;
  cwd: string;                 // where it started
  state: State;
  waitingFor?: string;         // the tool's own short words for what it waits on
  // where it runs: the terminal adapter that reaches it, and that pane, if any (none: Wohn can't see its screen)
  where?: { host: HostId; pane?: string; label: string };   // label: "Rex", "Herdr", "Ghostty", "background"
  pid?: number;
  startedAt?: number;
  can: Can;                    // what Wohn can do with it now (§4)
  model?: { id: string; name: string; context?: { used: number; window: number } };
  activeAt?: number;           // its conversation's last write
}
```

**Identity.** A session's *line* is what the room keys its person-made things by, so they outlive a session's new id
(wake, resume, rename). It becomes agent + name + folder:

```ts
lineOf(s) = s.agent === "claude" ? `${s.name}\0${project(s.cwd)}` : `${s.agent}\0${s.name}\0${project(s.cwd)}`
```

Claude's lines stay exactly as they are, so `state.json` (parents) and everything keyed by line carry over unchanged.
`project()` folds a worktree into its project folder. Each adapter says where its tool keeps worktrees (Claude:
`.claude/worktrees/<n>`). Keys likewise: Claude's stay bare UUIDs, so `placed` and `doing` in state.json don't move.

**The conversation.** One format for every agent: the one `transcript.ts` already produces, with `"claude"` renamed
to `"agent"` in step 4. The page then shows the agent's own name and mark beside it.

```ts
export type Who = "you" | "agent" | "peer" | "tool" | "note";
export interface Said {
  who: Who; text: string; at?: string;
  from?: string;               // peer: the other session's name
  pics?: string[];             // URLs the page can load (/api/picture?key=&ref=…)
  tid?: string; error?: boolean; cut?: boolean;
}
export interface QueueOp { op: "enqueue" | "dequeue" | "remove"; text: string; from?: string }
/** a cursor is the adapter's own: Claude's is a byte offset in the JSONL; an app-server's could be an item id */
export interface Page { items: Said[]; queue: QueueOp[]; older: Cursor | null; next: Cursor }
export interface Tail { items: Said[]; queue: QueueOp[]; next: Cursor; errors: string[]; more: boolean; restart?: true }
export type Cursor = number | string;
```

**What it waits on.** Two levels, as today. An `Ask` is short, for the slip, and comes from the conversation or the
tool's state. A `Dialog` is exact and answerable, and comes from the screen or from the tool's protocol.

```ts
export interface Ask {
  kind: "permission" | "question" | "input";
  text: string; tool?: string; detail?: string;
  options?: { label: string; description?: string }[]; multi?: boolean; questions?: number;
  reach?: "screen" | "protocol";   // how it can be answered: keys on its screen, or the tool's own API (e.g. Codex app-server)
}
export interface Dialog {            // as screen.ts has it now, made neutral
  title: string; lines: string[]; multi: boolean;
  choices: { n: number; label: string; description?: string; typed?: boolean; checked?: boolean }[];
  at?: number; onSubmit?: boolean; amend?: boolean; tabs?: string;
}
```

## 3 · Agent adapters

One file per tool under `server/agents/`: `claude.ts` first, then `codex.ts` and `pi.ts`. Each exports an
`AgentAdapter`. The room calls only these; nothing outside `server/agents/` spawns `claude` or reads `~/.claude`.

```ts
export interface AgentAdapter {
  id: AgentId;                       // "claude"
  name: string;                      // "Claude Code"
  available(): Promise<boolean>;     // its CLI is installed (never starts anything)

  // ---- finding ----
  list(): Promise<{ live: AgentSession[]; ended: Ended[] }>;   // ended: what can be woken (Claude: retired bg sessions)
  asleep?(e: Ended): { since: number; why: string } | null;   // Claude: from daemon.log
  hide?(s: AgentSession): boolean;   // one-shot calls and the like (Claude: -p, scratchpad)
  worktree?: RegExp;                 // folded into the project for lines (Claude: /\/\.claude\/worktrees\/[^/]+/)

  // ---- the conversation ----
  read(s: AgentSession, before: Cursor | null, limit?: number): Promise<Page>;
  tail(s: AgentSession, after: Cursor): Promise<Tail>;
  end(s: AgentSession): Promise<Cursor>;            // where it ends now (to read a reply from)
  picture?(s: AgentSession, ref: string): Promise<{ bytes: Buffer | Blob; type: string } | null>;
  cwdNow?(s: AgentSession): Promise<string | null>; // moved into a worktree (Claude: the transcript's last cwd)
  model?(s: AgentSession): Promise<AgentSession["model"] | null>;

  // ---- what it waits on ----
  ask(s: AgentSession): Promise<Ask | null>;
  dialogOf?(screen: string[]): Dialog | null;       // reading this tool's dialogs off a screen
  keys?: DialogKeys;                                // and how to answer them there (below)
  answer?(s: AgentSession, a: Answer): Promise<Answered>;   // through its own protocol, where it has one (Codex)

  // ---- talking ----
  say(s: AgentSession, text: string, pictures: string[]): Promise<{ how: "typed" | "message" | "queued" }>;

  // ---- its life ----
  start?(o: { name: string; cwd: string; prompt?: string; brief: string; resume?: string }): Promise<Started>;
  stop?(s: AgentSession): Promise<{ ok: boolean; out: string }>;
  trust?: TrustFlow;                                // a folder it must be told it may work in (Claude's dialog)

  // ---- the brief: how it gets Wohn's instructions ----
  brief: { file?: string;                           // the room's agent's folder: "CLAUDE.md" | "AGENTS.md"
           flag?: (text: string) => string[] };     // per start: ["--append-system-prompt", text]

  // ---- the bridge: which session a `wohn` command ran in, from its environment ----
  caller?(env: Record<string, string | undefined>): { key?: string; pid?: number } | null;   // Claude: CLAUDE_CODE_SESSION_ID, CLAUDE_PID
}

/** the keys that answer a dialog on this tool's screen (Claude's today: digits pick, Tab opens a choice to words,
 *  Up leaves a typed row, Enter sends, Esc puts it aside). The answering logic in sessions.ts (answer, wordsInto,
 *  tickAll, moveTo, landed) runs on these, unchanged for Claude. */
export interface DialogKeys { pick: (n: number) => string; amend?: string; up: string; down: string; send: string; dismiss: string }
export type Answer = { n: number; label: string; text?: string } | { picks: { n: number; label: string }[]; text?: string } | { dismiss: true };
export interface Answered { ok: boolean; error?: string; dialog?: Dialog | null; next?: Dialog | null }
```

**Status line.** It stays a room feature fed by the adapter's `model()`. Running the person's own `statusLine` command
with Claude's JSON is Claude's: it moves into `agents/claude.ts` as `statusLine?(s)`. Other agents get Wohn's own line
(model, context bar, branch).

### Claude Code (step 2: today's code, moved)

All of §1 above, behind the interface: `listSessions`, `oneShots`, `retired`, `transcriptPath` + `transcript.ts`,
`askOf`/`pendingAt`/`jobNeeds`, `screen.ts`'s `dialogOf` + Claude's keys, `typeInto`, `sendToSocket`,
`startBackground`/`stopBackground`, `ASK_NOTE`, `trust.ts`, `statusline.ts`'s Claude parts, `mainSession.ts`'s
transcript lookups. `say` picks typed (background, attached) or message (the socket), as today.

### Codex (step 5, from what codex-cli 0.159.2 offers on this machine)

- **Sessions:** `codex agents` lists sessions on the shared app-server daemon. `~/.codex/sessions/YYYY/MM/DD/*.jsonl`
  (rollouts) and `session_index.jsonl` hold the conversations. `codex app-server` speaks JSON-RPC with threads and turns.
- **Talking:** `codex queue --thread <id> --message <text>` puts a message in; `codex resume` resumes.
- **Answering:** approvals come through the app-server protocol as requests from the server to its client. This is
  checked: `codex app-server generate-ts` gives `ServerRequest` with `ExecCommandApproval` and `ApplyPatchApproval`,
  each answered with a `ReviewDecision`. So `answer` goes through the protocol (`reach: "protocol"`), with no screen
  reading. This is why `answer?` is on the agent and not only on the terminal.
- **Brief:** `AGENTS.md` in the room's agent's folder; per start, a `-c` override or developer instructions.
- To check when building it:
  - what the daemon's API gives for state and waiting, and the rollout record format;
  - **whether sessions the person starts in a terminal (plain `codex`, not through Wohn) show in `codex agents` / the
    app-server.** If they don't, the adapter also needs discovery from processes plus rollouts, with the terminal
    adapter for the screen, as Claude's interactive sessions have. This must be known before the interface is fixed
    for Codex.

### Pi (step 5, to verify: not installed here)

Pi keeps JSONL sessions and has an RPC mode. Its adapter would start sessions in RPC mode for full control, and read
the JSONL for the conversation. Its brief is `AGENTS.md`. Everything here needs checking against a real install first.

## 4 · What each session can do, and the page

The page stops reading `kind`. Each session carries `can`, and the page shows only what's there. A tool or terminal
that lacks something hides that part, and no adapter claims more than it can do.

```ts
export interface Can {
  read: boolean;          // its conversation (every adapter)
  say: "typed" | "message" | "queued" | false;   // how a line gets to it (composer hint follows)
  answer: "screen" | "protocol" | false;         // answer its dialogs from the room
  terminal: boolean;      // the Terminal tab: a live terminal on it (Claude: attach to a bg session)
  rename: boolean;        // from the room (Claude: bg only, by stop + resume)
  wake: boolean;          // asleep sessions come back (Claude: resume)
  stop: boolean;
}
```

Today's `kind` checks map one to one:

- `canTerm` → `can.terminal`
- rename → `can.rename`
- `inDialog` and "typeable" → `can.answer`
- the composer hint → `can.say`
- the pale block → `!can.say || can.say === "message"`, as interactive is now

`kind` stays in the API through step 3, so the page and server can change separately.

## 5 · Terminal adapters

`server/hosts.ts` already has the shape (FUN-242). It is generalised, and Claude's attach joins it.

```ts
export type HostId = "rex" | "herdr" | "claude-bg" | "tmux";
export interface TerminalAdapter {
  id: HostId; label: string;
  /** which pane a process runs in, from its environment (cheap), checked against the app (the pane's program is it) */
  paneOf(pid: number, env: string, s: AgentSession): Promise<Pane | null>;
}
export interface Pane { host: HostId; id: string; read(): Promise<string[]>; key(k: string): Promise<void>; text(t: string): Promise<void>; close?(): void }
```

- **Rex, Herdr:** as built. `env` is the `ps -E` read that `sessions.ts` already does once per process.
- **claude-bg (step 3):** `withAttach`'s `claude attach <id>` pty becomes this adapter's `Pane`, keyed by the bg id,
  not a pid. `withTerm` then has one path: `pane = terminalFor(s)`, and `typeOnce` writes through it.
- **The Terminal tab** (`/api/pty`) stays a separate thing: a live terminal for the person, which only `claude-bg`
  offers (`can.terminal`). A tmux adapter could offer it later by attaching to the pane.
- A terminal adapter is agent-neutral. Codex in Herdr would be read through Herdr. Whether its dialogs can be answered
  that way depends on the Codex adapter's `dialogOf`/`keys`.

## 6 · The bridge: `wohn` from any agent

`bin/wohn` needs to know which session ran it: who asks, whose child, whose note. Today that comes from
`CLAUDE_CODE_SESSION_ID` and `CLAUDE_PID`. It becomes:

1. `WOHN_SESSION=<key>` when Wohn starts the session itself (every adapter's `start` sets it), else
2. each adapter's `caller(env)` (Claude: `CLAUDE_CODE_SESSION_ID`), else
3. the server matches the caller's ancestor processes against the sessions' pids (`bin/wohn` sends its ppid chain).

The rest of the CLI is already agent-neutral: it only calls the HTTP API.

## 7 · The room's agent

`world.main` gains `agent: AgentId` (default `"claude"`). `mainSession.ts` asks that adapter for:

- its brief file (`CLAUDE.md` / `AGENTS.md`), written per start as now;
- its settings, if any (Claude's `.claude/settings.json` stays in the Claude adapter);
- `start({resume: newest})`. "The newest conversation in this folder" becomes the adapter's `newest?(cwd)`.

The room's agent always needs `can.say` and `can.wake`.

## 8 · Steps

1. **This doc.**
2. **Claude behind an adapter, no behaviour change.**
   - `server/agents/types.ts` holds the interfaces above, and `server/agents/claude.ts` holds today's code, moved.
   - `server/agents/index.ts` keeps the registry and merges sessions across adapters.
   - `sessions.ts` shrinks to the shared parts: picture saving, the per-session queue, the answering logic on
     `Dialog` + `DialogKeys`.
   - `main.ts` calls the registry. The API and page are unchanged: `kind`, `who: "claude"`, keys, lines.
   - **Contract tests** (`bun test`, built into Bun, no new dependency), in `test/`:
     - *recorded transcripts* (`test/fixtures/claude/*.jsonl`) → the `Said` items, queue and pending ask they must
       give;
     - *recorded screens* (`test/fixtures/claude/screens/*.txt`) → the `Dialog` each must give: a question, a
       multi-select, a permission prompt, the trust question, none;
     - *the answering logic* on a fake `Pane` that replays screens, checking the keys sent;
     - *the env reading* (`hintFrom`, one-shot detection).
   - The fixtures come only from test sessions (the scratch room, made-up conversations), never from the person's own,
     since the repo is meant to be public.
   - The same tests are the contract a Codex or Pi adapter must pass: the conversation format, the asks, `can`.
3. **claude-bg as a terminal adapter.** `withAttach` and `typeOnce` go through `Pane`.
4. **The page follows `can`.** `kind` goes, and `who: "claude"` becomes `"agent"` with the agent's name.
5. **Codex**, then **Pi**: adapters plus their fixtures; the room's agent can be either.

## 9 · Calls for the person

Decided 2026-12-16 (the person, through Wohn): keys `"<agent>:<id>"` with Claude's left bare: yes. Codex through its
app-server: yes. Pi: later, and nothing is installed without asking.

How step 2 proves "no behaviour change" (Wohn's notes):
- a baseline server at the commit before the move and the moved one, side by side on other ports, each on a copy of
  the room's folder, never the room's service;
- the API compared for every live session (the list, a page of what was said at the same offset, the asks); the diff
  must be empty except for times;
- small commits, one area at a time (finding, transcript, asks/dialogs, talking, life, trust, mainSession,
  statusline), each passing the tests;
- dialogs aren't read off live sessions (that would attach to the person's own); recorded screens test them instead;
- fixtures come from scratch-room sessions only, and a test fails if any holds a home path with a name, an email
  address or a tailnet host.

The calls as they were put:

- **Keys for other agents:** `"<agent>:<id>"`, while Claude's stay bare so nothing in state.json moves. Fine?
- **Codex through its app-server** (structured, answers by protocol), not by reading its screen. Recommended, and in
  line with "no quick win".
- **Pi** needs installing on the machine before its adapter is designed in detail.

## 10 · Step 2, as built (2026-12-16)

Claude Code's code now lives in `server/agents/claude/`, and the room reaches it only through the adapter
(`server/agents/types.ts` `AgentAdapter`, put together in `agents/claude/index.ts`). `server/agents/index.ts` is the
registry: `agentOf(s)` (every session is Claude's for now) and `defaultAgent`. `server/sessions.ts` is the room's thin
layer over the agents.

| Area | Moved to | Commit |
|---|---|---|
| contract tests, fixtures, compare tool | `test/` | 4f7f0eb |
| finding (list, ended, retired, one-shots, env) | `claude/find.ts` | 4b24e55 |
| the conversation (transcript.ts; paths, pages, tail, pictures) | `claude/transcript.ts`, `claude/conversation.ts` | 99b8016 |
| asks and dialogs (askOf, dialogOf, answering; `pickOne` taken out of `answer`) | `claude/asks.ts`, `claude/dialog.ts`, `claude/answer.ts`, `agents/queue.ts` | e37f3d8 |
| talking (attach typing, the socket) | `claude/talk.ts` | 84d8a46 |
| life (start, resume, stop, ASK_NOTE) | `claude/life.ts` | 1006b0e |
| trust | `claude/trust.ts` | bbdd799 |
| the room's agent (CLAUDE.md, settings, which conversation) | `claude/room-agent.ts` | 1d8cf42 |
| the status line | `claude/statusline.ts` | 3bab2c4 |
| the room's layer; worktree rule, attach command, hasTalk / carriedFrom | `sessions.ts`, adapter fields | 32ffacd |

- **How it was checked:**
  - after every area, 48 tests passed;
  - the API of a baseline server (b3bff98) and the moved one, side by side on copies of the room's folder, matched for
    all 25 live sessions: the list, a page of each conversation at the same offset, what each is doing, status lines
    and asks;
  - the room agent's CLAUDE.md and settings, as both servers write them, matched;
  - end to end on the test room: a typed line and its reply; reading and answering one choice, words, several; putting
    a question aside then a line; the Terminal tab's attach; a rename (stop + resume, same conversation); a start in an
    untrusted folder through the trust slip.
- **Not checked end to end:** a message through the socket to an interactive session. The test room has none that is
  logged in, and starting one would need a credential. The code moved unchanged.
- **Differences from §3:**
  - The answering logic stays Claude's (`claude/answer.ts`), not shared code on `DialogKeys`. That waits for a second
    agent answered by screen.
  - The page still sees `kind` and `who: "claude"` (step 4).
  - Step 3 (claude-bg as a terminal adapter) is not done: `withAttach` lives in `claude/answer.ts`, and the Terminal
    tab attaches by the adapter's `attach(id)`.
- **One bug caught by the move:** ASK_NOTE's path to `bin/wohn` was built from its file's folder. A test now checks
  that it names this repo's `bin/wohn`.

## 11 · Step 3, as built (2026-12-16)

`claude attach` is now a terminal adapter beside Rex and Herdr: `server/agents/claude/attach.ts`, `openAttach(id)`
gives a `Pane` (host `"claude-bg"`, keyed by the background id) that is opened by attaching and closed by detaching.
Every `claude attach` Wohn runs is there: answering, typing a line in, and the Terminal tab's command.

- **`Pane` in `server/hosts.ts`** gains `close?()` (a pane opened for the purpose is let go after) and `pace?` (how its
  screen is waited for). Attaching draws the whole screen, so claude-bg waits 700 ms, reads every 150 ms and lets a
  dialog settle 200 ms. Rex and Herdr read at once, every 250 ms (`PANE_PACE`). These are the waits each path had before.
- **One path for answering:** `withTerm` takes `terminalFor(s)` (claude-bg attached, else its terminal app's pane),
  waits by the pane's pace, and closes it after. `withAttach` is gone.
- **Typing a line in** (`typeOnce`) writes through the claude-bg pane: the text, Option+Enter between lines, pictures
  as a bracketed paste, then the enter key. Same bytes, same pauses.
- **Not done, on purpose:** the `TerminalAdapter` registry of §5 (`paneOf(pid, env, s)` per app). With one agent,
  `terminalFor` choosing between claude-bg and `paneOf` is all that's needed. It becomes a registry when a second
  agent can sit in a terminal app (Codex in Herdr, step 5). `reach` in the room's list (`attach` / `pane`) is unchanged.
- **How it was checked:**
  - Byte-level tests first, on the old code (2e29f88). A stand-in `claude` (`test/fake-claude.ts`, run through
    `WOHN_CLAUDE`) draws recorded screens and logs every byte it's sent. They cover typing a line in, reading a dialog,
    answering by digit, a changed question left alone, and Esc. They pass unchanged after each commit;
  - 53 tests pass;
  - the API matched a baseline server at 0a9c4d1 (step 2) for all live sessions;
  - end to end on the test room, real background sessions through the new pane: a typed line and its reply; reading
    and answering one choice, words, several; putting a question aside then a line; the Terminal tab; a rename. All
    passed (one first run read a reply before the session had started on it: the test's timing; the reply was there).

## 12 · Step 4, as built (2026-12-16)

The page reads what Wohn can do with a session, not what kind of Claude Code session it is.

- **The API:** each session in the room, and the now card, carries `agent` ("claude"), `agentName` ("Claude Code")
  and `can` (§4), from the adapter's `can(s)`. `kind` is gone from both; it stays the Claude adapter's own.
- **The page** reads it through two helpers in `web/src/api.ts`:
  - `typedIn(s)`: a line goes in typed, as you. Used for the composer's hint, the "background" word in the window's
    sub line, and a line that would land in a dialog.
  - `messaged(s)`: Wohn can only message it and read it. Used for the pale block and mini block, "runs in a pane"
    (the Terminal tab's title, its note, the side list's label) and "in a terminal" on the now card.
  - `can.terminal` decides the Terminal tab, and opening a waiting session there; `can.rename` decides renaming.
    A dialog answered from a slip or the composer is `ask.reach`, or an attached session (`can.terminal`).
- **who: "agent"** replaces "claude" in the conversation, the now card's step, and the page's chat, history and
  talk. `wohn said` still prints the agent's id (`claude:`), and `wohn ls` prints the same words from `can`.
- **Left Claude's:** CSS class names (`.c-m.claude`), the menu's row id, the history's fallback name "Claude", and
  ⌘K finding the room's agent by "claude". None is read as data.
- **How it was checked:**
  - 56 tests pass. New: the Claude adapter's `can` for a background session, one in Rex or Herdr, and one in another
    terminal. The transcript snapshots changed in the one word (22 lines).
  - The comparison takes the changes made on purpose (`--expect=can,who,nokind`) and applies them to the baseline's
    answers. Everything else matched for all 25 sessions (4 background, 21 in Rex). `wohn ls` is the same on both.
  - The page, before (9a588ee) and after, each served from its own build on a copy of the room, in a headless
    browser: the desk with its pale block, a background session's window, a Rex session's window (tabs, titles, sub
    line, composer hint), the made-up slips (`?asks=demo`) closed and open, the now card on the pale block, and the
    talk bubble. The text read off the page is the same; the pixels differ only in the figure's breathing and a
    terminal cursor.
- **A slip in the checking:** a background session's window opens on its Terminal tab, which attaches and takes the
  keyboard. Escape, pressed to close it, went in as one Esc to that session (one of the person's own, idle), once
  per run. Nothing reached its conversation. Screenshots of background sessions should use the test room's own.

## 13 · Step 5, Codex: what was checked (2026-12-16, before the adapter)

On codex-cli 0.159.2. The protocol was generated offline (`codex app-server generate-ts`) and read from Codex's source
at `rust-v0.159.2`. The runs used an isolated `CODEX_HOME` in a scratch folder, with a stand-in model server on
localhost (the Responses API, as in Codex's own tests), so no credential was used. Not yet rechecked on 0.178.0 (below).

### Where a session lives: daemon or embedded

- `codex` in a terminal joins the shared app-server **daemon** if one is running. Otherwise it runs an **embedded**
  app-server of its own (source: `tui/src/startup_orchestration.rs`; the daemon's README: "If an implicitly
  discovered daemon cannot initialize the connection, the TUI starts an embedded server instead").
- It starts the daemon itself when the feature `daemon_auto_start` is on. That's the default (`codex features list`:
  stable, true), but **the person's `~/.codex/config.toml` sets it to false**. No daemon runs on the machine now. So today
  their terminal Codex sessions are embedded.
- Seen in the runs:
  - Auto-start on: the first `codex` started a managed daemon. It copied the Codex package into
    `CODEX_HOME/packages/app-server-daemon/` and started an updater loop that checks for new versions.
  - Auto-start off, no daemon: the session ran embedded, and `codex app-server proxy` (stdio to the daemon's socket)
    failed: no socket. A separate app-server of Wohn's (`codex app-server`, its own) lists the session only as a
    stored thread: `status: notLoaded`, read from disk, never busy or waiting.
- **So the answer to Wohn's note 3:** terminal-started sessions show live in the app-server only when they're on the
  daemon. With the person's setting they don't. To see them live, Codex needs a daemon. Otherwise the adapter finds them
  as processes plus stored threads, and answers them through the terminal adapter (Rex, Herdr), as Claude's
  interactive sessions are.

### The protocol (what the adapter would use)

- Threads: `thread/list` (stored, newest first, by source kind), `thread/loaded/list` (the ones live in that server),
  `thread/read` (with turns), `thread/items/list`, `thread/start`, `thread/resume` (rejoins a running thread),
  `thread/name/set`, `thread/archive`. Turns: `turn/start` (input: text, local images by path), `turn/steer`,
  `turn/interrupt`.
- Status, per thread: `notLoaded` | `idle` | `systemError` | `active` with flags `waitingOnApproval` /
  `waitingOnUserInput`. Mapped to Wohn's: asleep (or ended), idle, idle with an error, busy, waiting.
  `thread/status/changed` notifies.
- Asks, as requests from the server to a client: `item/commandExecution/requestApproval`,
  `item/fileChange/requestApproval`, `item/permissions/requestApproval`, `item/tool/requestUserInput` (Codex's
  questions; the model has a `request_user_input` tool), `mcpServer/elicitation/request`. Each is answered with a
  decision (accept, decline …). So `can.answer` for Codex is "protocol".
- A thread carries its name, cwd, model, preview (the first prompt), source, parent thread (subagents) and fork.

### The conversation on disk

- `CODEX_HOME/sessions/YYYY/MM/DD/rollout-<time>-<thread id>.jsonl`, one record per line: `session_meta` (id, cwd,
  source, originator, cli_version, `history_mode`), `turn_context` (model, approval policy, sandbox),
  `response_item` (messages by role: developer, user, assistant; tool calls and outputs), `event_msg`
  (task_started, item_completed, token_count, task_complete), `token_usage_record`, `world_state`.
- The first user messages are Codex's own context (`<skills_instructions>`, `<environment_context>`), not the
  person's: the reader must skip them.
- Codex is moving the history: `history_mode: "paginated"` threads also go into `thread_history_1.sqlite`
  (`thread_items`, `thread_turns`), and `codex migrate-rollouts` moves old rollouts there. **So the adapter reads the
  conversation through the app-server (`thread/read`, `thread/items/list`), not the files.** A stored thread can be
  read by an app-server of Wohn's own, with no daemon.

### What this means for the adapter: one decision first (the person's)

1. **Codex with a daemon** (turn `daemon_auto_start` back on, or Wohn starts the daemon): every Codex session, from a
   terminal or from Wohn, lives on one server. Wohn is a second client and sees each one live: status, the
   conversation, its asks. This is the design in §3, and the simpler adapter. It changes their Codex setup, and the
   managed daemon keeps itself updated (its settings can turn that off).
2. **Codex as they have it** (auto-start off): sessions Wohn starts run on an app-server of Wohn's own. Terminal ones
   are found as `codex` processes plus their stored threads (by cwd and time), read from disk, with status guessed
   from the stored turn (started, not complete). Their asks are answered on their screen through Rex or Herdr, so
   the adapter also needs Codex's dialog reading and keys (`dialogOf`, as Claude's). More work, and less exact.

I'd recommend 1, with the updater off, if they're happy to have the daemon run.

### Still to check (after the decision; none of it changes the choice above)

- Whether a second client on the daemon receives the requests (approvals, questions) of a turn another client
  started, and can answer them, or only after `thread/resume`. The run that would have shown it was cut short.
- `item/tool/requestUserInput`'s shape (a question with options?), and how it maps to the room's dialogs.
- What the stored turn records while it waits (for option 2's status).
- Everything above, again on 0.178.0.

### Checked on 0.178.0 (2026-12-16, isolated home, stand-in model)

- **The daemon's socket** (`CODEX_HOME/app-server-control/app-server-control.sock`) speaks JSON-RPC in **WebSocket**
  text frames (`app-server-transport/src/transport/unix_socket.rs`); `codex app-server proxy` only relays bytes. Bun's
  own WebSocket connects to it as `ws+unix://<socket>`: no proxy process, no dependency.
- **Live, without subscribing:** every client on the daemon gets `thread/started` and `thread/status/changed` for
  every thread, the terminal's too (seen: active → active + waitingOnApproval → idle).
- **Asks go to subscribed clients only.** Wohn's client got the terminal turn's `item/commandExecution/requestApproval`
  only after `thread/resume` on that thread; the waiting request was then sent to it. Its answer (`accept`) went
  through: the terminal's own dialog closed (`serverRequest/resolved`) and the command ran. So Wohn subscribes to a
  thread when it starts waiting, and can unsubscribe after.
- **The approval request** carries the command, cwd, reason and `availableDecisions` (accept, accept with a rule for
  next time, decline …): enough for the room's dialog, with no screen reading.
- **Discovery:** `thread/loaded/list` also holds a TUI's hidden helper thread; `thread/list` (interactive sources
  only, by default) doesn't. So the room lists from `thread/list`, live status from the daemon.
- **Reading:** `includeTurns` is deprecated for paginated threads. `thread/items/list` gives `{turnId, item,
  startedAtMs, completedAtMs}` in order, tools included (the turn summaries leave them out), with opaque cursors.
- **A thread Wohn starts:** `thread/start {cwd}` then `turn/start {threadId, input: [{type: "text", …}]}` ran and
  replied; `thread/name/set` named it.
- **No daemon:** Wohn's own `codex app-server` (stdio, JSON lines) lists and reads the stored threads, the terminal's
  among them (`notLoaded`).
- **Questions** (`item/tool/requestUserInput`): the model wasn't offered a `request_user_input` tool by default on
  0.178.0, so none was seen. The adapter shows such a request as a question if it comes.
- **Updates:** `features.daemon_updates = false` in config.toml is ignored (a requirements-only gate). The daemon's
  updater stops with `CODEX_HOME/app-server-daemon/settings.json` `{"updater": {"autoUpdateEnabled": false}}`, also
  when written before the first start. A hard block is `/etc/codex/requirements.toml` (admin).

### An incident in the checking

The Codex terminal UI opened on its "update available" prompt, and the test's typed line plus Enter accepted it. It
ran `brew upgrade --cask codex`: **the person's Codex went from 0.159.2 to 0.178.0** (2026-12-16, 15:24), along with
Homebrew's own index update. The isolated home doesn't stop that: the upgrade is global. Since then every Codex home
a test uses sets `check_for_update_on_startup = false`, and the driver reads the screen and refuses to type unless
Codex's prompt is there (an update, login or trust screen stops it). The person decides whether to keep 0.178.0.

## 14 · The Codex adapter: the design (decided 2026-12-16, Wohn for the person)

Wohn goes public, and most people's Codex runs with the default: the daemon starts itself. **Wohn never asks anyone to
change their Codex settings, and never starts the daemon itself.** So:

- **Main path: the daemon.** When `CODEX_HOME/app-server-control/app-server-control.sock` is there, Wohn keeps one
  client on it, through `codex app-server proxy` (stdio to the socket, so the framing stays Codex's), and reconnects
  if it drops. Every session on the daemon, from a terminal or from Wohn, is live in the room.
- **Fallback, no daemon:**
  - sessions Wohn starts run on an app-server of Wohn's own (`codex app-server`, a child of Wohn's server, started
    only when first needed). They're live too, as Wohn is their client;
  - sessions started in a terminal are shown from their stored threads, read only, with no live state.
  - No screen reading for Codex dialogs (option 2 in §13 is left out).
- **Discovery** (each poll): the daemon's `thread/loaded/list`, with each thread's status, gives the live ones. Wohn's
  own server gives the ones it started. In the fallback, a terminal session is a `codex` process (its cwd) matched to
  the newest stored thread in that folder. `thread/list` gives recent stored ones, for waking.
- **Keys:** `codex:<thread id>` (§9). Lines: `codex\0<name>\0<project>`.
- **What Wohn can do** (`can`):

  | | say | answer | terminal | rename | wake | stop |
  |---|---|---|---|---|---|---|
  | on the daemon, or Wohn's own server | typed (`turn/start`) | protocol | no | yes (`thread/name/set`) | yes (`thread/resume`) | yes |
  | terminal-started, no daemon | no | no | no | no | no | no |

  "typed" means the line goes in as the person, which is what `turn/start` does. A Terminal tab (`codex resume <id>` in
  a pty) can come later.
- **Status:** `active` = busy, `active` + `waitingOnApproval` / `waitingOnUserInput` = waiting, `idle` = idle,
  `systemError` = idle with a note, `notLoaded` = asleep. It follows `thread/status/changed`.
- **The conversation:** `thread/read` / `thread/items/list`, mapped to the room's Said (you, agent, tool), skipping
  Codex's own context messages. A position is the item's place in the thread (the page treats positions as opaque
  numbers, as Claude's byte offsets are).
- **Asks:** the server's requests (command, file change and permission approvals; `requestUserInput` questions) are
  held by the adapter per thread, shown as the room's Ask and Dialog, and answered by replying to the request
  (`reach: "protocol"`). Whether Wohn receives the requests of a turn another client started is still to check. If it
  doesn't, Wohn shows the waiting but sends you to the terminal to answer, as it does for a Claude session it can't
  reach.
- **Pictures:** `turn/start` takes local images by path (`localImage`), so the room's saved pictures go straight in.
- **Out of this step:** Codex as the room's agent (later, with `AGENTS.md` as its brief), a Codex Terminal tab, and Pi.

Building waits for the person's answer on the Codex version. Tests then use only the isolated home with the stand-in model
and the safeguards in §13.

## 15 · Step 5, as built (2026-12-16)

`server/agents/codex/`, as §14 has it, with what §13's checks changed:

- **The connection** (`rpc.ts`): straight onto the daemon's socket with Bun's own WebSocket (`ws+unix://`), not
  through `codex app-server proxy`. With no daemon, an app-server of Wohn's own (`codex app-server`, stdio), started
  the first time a Codex session is started from the room, never by listing. Wohn tries the socket at most every 5 s
  and only when the file is there: it never starts the daemon.
- **Listing** (`index.ts`): `thread/list` (sources cli, vscode, appServer) for names and folders, `thread/loaded/list`
  for which are live; a loaded thread not in the list is read once and left out if it's a helper. Recent stored
  threads that aren't loaded are its ended ones, all "retired": one that's on the desk shows asleep and wakes by
  `thread/resume`. Its key stays the same when it wakes.
- **Status** follows `thread/status/changed`. When a thread starts waiting, Wohn subscribes (`thread/resume`,
  `excludeTurns`), which brings the request; once it's answered (here or in its terminal: `serverRequest/resolved`),
  Wohn lets go of a thread it didn't start.
- **Asks** (`asks.ts`): command and file-change approvals with the choices Codex offers (`availableDecisions`), and a
  single question with options (several questions, or a secret one, are answered in its terminal). Picking a choice
  checks its label, then replies. Putting it aside declines.
- **Saying**: `turn/start`, or `turn/steer` into the turn it's in (as typing into its terminal mid-turn does). Pictures
  go in as `localImage`. A line while it asks goes in beside the question, without asking first.
- **The conversation** (`said.ts`): `thread/items/list`, paged through, the items that are complete; read again when a
  note says the thread changed, or after a second.
- **No daemon, a terminal's Codex** (`stored.ts`): a running `codex` (not its app-server, exec or tools), its folder by
  `lsof`, and the newest rollout for that folder since it started. Its `item_completed` records are the same items in
  Codex's core shape, so the same mapping reads them. Busy or idle from `task_started` / `task_complete`. Read only:
  `can` is all false but read; the composer says to talk to it in its terminal, and `/api/say` refuses.
- **The room:** `/api/new` takes `agent: "codex"`; starting goes to the agent whose conversation is carried on, else
  the one asked for. Waking and the asleep blocks count Codex's live sessions (`kind: "protocol"`) as Wohn's own.
  Renaming is in place (`thread/name/set`). The room's agent stays Claude Code (`roomAgent` is optional now).
- **The page:** an ask answered by protocol has no "Open its terminal" and no "Reading its screen"; the window's line
  says "Codex" where a Claude Code one says "background", and each reply says "Codex" beside the session's name.
  - **A mark of its own, later:** in the reply's head, where "Codex" is now (`claudeHead` in `chat.ts`, `.c-agent`),
    and on the block itself: its name tag on the desk (beside the folder's letter), and maybe its face. Nothing on
    the block says Codex yet.
  - **"Typed into the session, as you"** stays as the composer's hint: a line from the room reaches the terminal's
    Codex as `› hello from the room`, the same as one typed there.
- **Fixed after Wohn's look at the shots:** a Codex session started from the room wasn't put on the desk (`onDesk`
  placed only `background` ones). A tool step showed twice: two reads of the window's tail overlapped and both added
  what came (Codex's reads are slower than a transcript's); now a read that another got ahead of is dropped. A reply
  still streaming in the turn that's on is held back until it's done.

How it was checked:

- `test/codex.test.ts` (8 tests) on fixtures recorded in the scratch folder: items to Said, paging, pictures, an
  approval's slip, dialog and replies, a question, `can`, the rollout reader.
- End to end on a test server (5193, a copy of the room) with the isolated home and the stand-in model:
  - with the daemon, 19 checks: started from the room, said to, asked, answered, ran, renamed in place, a line
    while it asks; a terminal Codex live in the room, its approval answered from the room (its terminal went on),
    said to from the room and its terminal showed it;
  - with no daemon (`daemon_auto_start = false` in a second isolated home), 10 checks: a terminal Codex shown read
    only from its rollout, gone when it closed; one started from the room on Wohn's own app-server, its ask answered;
    no daemon started;
  - the page built apart (`WOHN_DIST`): the slip and the window for a Codex ask, answered from the window.
- Claude Code: 68 tests; the API matches step 4's for all 25 sessions.

Not done: Codex as the room's agent, a Codex Terminal tab (`codex resume` in a pty), several questions at once, Pi.
On a machine where Codex runs with the daemon, Wohn's client stays connected to it; whether that keeps the daemon
from shutting down when idle isn't checked.

## 16 · Pi: what was checked (2026-12-16, before the adapter)

The person had Wohn install Pi (`@mariozechner/pi-coding-agent` 0.73.1, `npm -g` under mise's Node: `pi`). It isn't logged
in to any model, and that stays the person's. Checked against that install, in an isolated agent dir
(`PI_CODING_AGENT_DIR`) with the stand-in model (`models.json`: a provider on the Responses API at 127.0.0.1:5199),
with `PI_OFFLINE=1`. Their `~/.pi` was the same before and after (compared file by file).

**What Pi is, for Wohn**
- **No daemon, no shared server.** `pi --mode rpc` speaks JSON lines on stdin and stdout to the process that
  started it, and nothing else can reach a running Pi. So a Pi started in a terminal can only be read, from its
  session file; a Pi Wohn starts itself (in RPC mode) is fully live.
- **No permission popups**, on purpose (its docs: "no … permission popups, plan mode …"). Tools run without
  asking. A session asks only through an extension: `ctx.ui.select / confirm / input / editor`.
- **Updates and network:** Pi checks `pi.dev` for a newer version at startup and sends an install ping, unless
  `PI_OFFLINE=1` (all of it) or `PI_SKIP_VERSION_CHECK=1`. It doesn't update itself; `pi update` does. Wohn starts
  its Pi sessions with `PI_SKIP_VERSION_CHECK=1` and `PI_TELEMETRY=0` (so nothing prompts on a screen nobody sees),
  and never runs `pi update`.
- **Context:** Pi loads `~/.claude/CLAUDE.md` (and project `AGENTS.md` / `CLAUDE.md`) as context: its first screen
  listed `~/.claude/CLAUDE.md`.

**RPC** (checked, all as its `docs/rpc.md` says):
- `get_state` gives `isStreaming`, `sessionFile`, `sessionId`, `sessionName`, `messageCount`.
- `prompt {message, images?}`: accepted at once, then events: `agent_start`, `turn_start`,
  `message_start/update/end` (user, assistant, toolResult), `tool_execution_*`, `turn_end`, `agent_end`. While it
  works, a prompt needs `streamingBehavior: "steer"` (as typing into its terminal mid-turn does) or `"followUp"`.
  Pictures go as base64 (`{type: "image", data, mimeType}`), not paths.
- `set_session_name` names it (a `session_info` entry in its file); `abort` stops a turn.
- An extension's `select` came as `extension_ui_request {id, method, title, options}`; answering with
  `extension_ui_response {id, value: "Yes"}` let the command run. `isStreaming` stays true while it asks. Dialogs
  with a `timeout` answer themselves when it runs out.
- `--session <file>` in a new process carries the conversation on (same id, name and messages).

**The session file** (`~/.pi/agent/sessions/--<cwd, / as ->--/<time>_<uuid>.jsonl`, or `PI_CODING_AGENT_SESSION_DIR`):
- JSON lines, appended a whole message at a time (no half-written replies), created at the first message.
- A `session` header (`id`, `cwd`), then entries with `id` / `parentId` (a tree: branching stays in the same file;
  what's shown is the path back from the newest entry). Messages: `user` (text, images), `assistant` (text,
  thinking, `toolCall {id, name, arguments}`, `stopReason`, `errorMessage`), `toolResult` (`toolName`, `isError`),
  `bashExecution` (a `!` command), `custom`, summaries. `session_info` holds its name.
- So a byte offset can be a position, as with Claude Code's transcripts, and one reader serves every Pi session,
  live or not.

**The TUI**
- Its first screen asked nothing (no update, login or trust question) before the first line was typed.
- `ps` shows it as just `pi` (it sets its process title), with no child processes. Its folder comes from `lsof`.
- While its extension dialog waits, its file ends with an assistant `toolUse` and no result: the same as a tool
  still running. So in a terminal, waiting can't be told from busy.
- **No lock:** an RPC Pi opened the same session file while the terminal had it open. Two writers to one file would
  tangle it, so Wohn must never carry on a session that's open in a terminal.

**The adapter, as proposed** (for Wohn to agree before it's built)
- Keys `pi:<session id>`. Discovery: Wohn's own RPC sessions; a running `pi` in a terminal matched to the newest
  session file for its folder since it started (shown once it has one); recent files not open anywhere are its
  ended ones, asleep, to carry on with `--session`.
- `can`: Wohn's own: say typed (`prompt`, `steer` mid-turn), answer by protocol (extension dialogs), rename, wake,
  stop (`abort`, then the process ends; its file stays). In a terminal: read only, busy or idle.
- Status: busy from `agent_start` to `agent_end`, waiting while a dialog is open. In a terminal: busy while its file
  ends mid-turn.
- Asks: `select` and `confirm` as the room's choices, `input` / `editor` as a typed row; putting one aside sends
  `cancelled`.
- The conversation: from the file, for all of them.
- Pictures: the room's saved pictures read and sent as base64.

**For Wohn and the person to decide**
1. **A Wohn restart:** RPC sessions are children of Wohn's server, so restarting the service (which happens with
   each ship) ends them, and a turn under way is cut off. They'd come back asleep and wake on the next word. The
   alternative is a small relay per session, started apart from the server, that holds Pi's stdin and stdout and
   gives Wohn a socket to it, so they live through restarts (as Claude Code's background sessions do). More code,
   no new dependency. Recommended: the relay.
2. **Login:** until the person logs Pi in to a model, a Pi session started from the room will reply with an error; the
   room shows it.

## 17 · Pi, as built (2026-12-16)

Wohn's decision on §16: **the relay** (B), kept small and stable; and Wohn never carries on a session open in a
terminal, and sets `PI_SKIP_VERSION_CHECK=1` and `PI_TELEMETRY=0` on every Pi it starts. `server/agents/pi/`:

- **`relay.ts`**: `bun relay.ts <dir> <id> <cwd> <pi> --mode rpc [--session <file>]`, started detached (its own
  process group, so a restart of the service doesn't take it). It writes `<id>.sock` (mode 600) and `<id>.json`
  (its pid, its Pi's, the folder; mode 600) in `~/.wohn/run/pi/` (`run/` has its own `.gitignore`: never kept) and
  takes them away when it ends. Lines both ways; its own: a `relay` hello with `RELAY_VERSION` first, and
  `relay_stop`. It keeps the dialogs Pi has open and sends them again to a client that connects (a server that
  restarted). It ends when its Pi ends; its Pi ends when it does (Pi's stdin closes).
- **Version:** the server checks the hello. A relay of another version is reported and its session shown read only
  until it ends. Change `RELAY_VERSION` when what goes over the socket changes.
- **`said.ts`** reads the session file for every Pi session: the path back from the newest entry, a byte offset as
  the position, a line per tool call (an error result marks it), pictures from the file, a stop by error as a note
  (where "no API key" will show until Pi is logged in).
- **`index.ts`**, the adapter:
  - Keys `pi:<session id>`. Live: Wohn's own, through their relays (`kind: "protocol"`). A `pi` in a terminal
    (not under a relay), matched to the newest file for its folder since it started: read only, busy while its file
    ends mid-turn. The recent files not running anywhere: ended, so asleep when on the desk, and woken with
    `--session` under a new relay.
  - **Never carried on while open in a terminal:** checked by the terminal's process, not a lock (Pi takes none).
    A `pi` in the same folder that hasn't written yet also stops it, as it may have resumed that session.
  - Saying: `prompt`, with `streamingBehavior: "steer"` mid-turn; pictures as base64. Renaming:
    `set_session_name`. Stopping: `relay_stop` (both end).
  - Asks: an extension's `select` (its options), `confirm` (Yes / No), `input` / `editor` (a typed row); putting
    one aside sends `cancelled`.
  - **At start, leftovers are found, reported and stopped:** a relay whose Pi is gone, a Pi whose relay is gone (by
    its note), and a Pi marked `WOHN_PI_RELAY` with no note at all (found with `ps -E`, which shows the environment
    of Node processes). A note of neither is cleared, logged only.
- **What went wrong** goes to the log and to the room (`problems`, from any adapter's `problems()`); the page says
  each once, as a toast.
- The window and its replies say "Pi" as they say "Codex" (the agent's name, §15).

How it was checked, in an isolated agent dir with the stand-in model (`PI_OFFLINE=1` as well; their `~/.pi` the same
before and after):
- the relay alone, 11 checks: hello and version, its own process group, 600, Pi's environment, a prompt, a
  dialog sent again after a reconnect and not once answered, `relay_stop`, each end going when the other is killed;
- `test/pi.test.ts` (4 tests) on a recorded file: the conversation, pages and tail, a branch left behind, an error,
  a picture, `can`;
- end to end on a test server (5193), 25 checks: started from the room, a tool, the gate's dialog answered, renamed;
  the server restarted under it, back live and said to; a dialog open across a restart, answered; a terminal's Pi
  read only and not carried on while open; stopped (both end); asleep on the desk, woken, the conversation going on;
  each kind of leftover found, reported and stopped;
- Claude Code: 73 tests; the API matches step 4's for all 25 sessions.

Not done: Pi as the room's agent; several dialogs from one extension at once (one at a time, oldest first); a
"stop" in the room itself (the adapter can stop one, relay and Pi; no button in the room asks it yet).

### 17.1 · Checked again on Pi 1.10.0 (2026-12-16)

Wohn replaced Pi 0.73.1 with 1.10.0: the package moved from `@mariozechner/pi-coding-agent` (deprecated) to
`@earendil-works/pi-coding-agent`, the same maintainers, still `pi` under mise's Node. Checked against it, in the same
isolated agent dir with the stand-in model:
- **RPC:** the same commands and events (more were added: `get_entries`, `get_tree`, `clear_queue`, …); the gate's
  dialog the same. RPC check (e10): all of it as on 0.73.1.
- **The session file:** still version 3. New: a `system` message after the header, with no text, holding the whole
  system prompt in `sections` (the context files' contents too). It isn't shown, as before; a recorded 1.10 file is a
  test now, its `sections` emptied (it held a context file of the person's).
- **Environment:** `PI_SKIP_VERSION_CHECK`, `PI_OFFLINE`, `PI_CODING_AGENT_DIR`, `PI_CODING_AGENT_SESSION_DIR` as
  before. `PI_TELEMETRY` is gone, as is any telemetry setting: still set, harmless. Updating is only ever `pi update`
  (`PI_SELF_UPDATE_COMMAND`), never by itself. Pi fetches `fd` and `rg` from GitHub only when they aren't on the
  PATH; Homebrew's are on the service's.
- **New, useful:** Pi gives every command it runs `PI_SESSION_ID` and `PI_SESSION_FILE`: `wohn` can name its Pi caller
  directly (§18, A9).
- **Changed, and fixed:** Pi now sets its process title over its environment, so `ps -E` no longer shows the relay's
  `WOHN_PI_RELAY` mark. The start-time check for a Pi left with no note at all now uses a record Wohn keeps
  (`run/pi/started.json`: each Pi it started, by pid and start time). One still running with the same start and no
  relay is reported and stopped; a pid with another start, a different process, is left alone. Pi still exits when
  its input closes, so a Pi whose relay is killed ends by itself.
- **Context files:** `AGENTS.override.md` is read before `AGENTS.md` and `CLAUDE.md` now (§18, A3: still one per
  folder).
- End to end (e13), 27 checks, all pass on 1.10.0, including its commands getting the relay's environment and
  `PI_SESSION_ID`, and the new record. The relay alone (e12): all as before but its environment check, which
  `ps -E` can no longer read; e13 checks it through Pi's own commands instead. Once, a terminal Pi's first screen held a word
  the safeguard won't type past (update, install, log in, API key, trust); it stopped, as it should, and two runs
  since showed only the banner.
- Their `~/.pi` (logged in now, through their Claude subscription) holds only their own sessions: no test of mine wrote there.

## 18 · The room's agent on Codex or Pi (FUN-247): design, for Wohn's go-ahead (2026-12-16)

The person: "lets try to properly build Codex and Pi one". The goal: the person chooses Claude Code, Codex or Pi as the
room's agent, and talking to it with `/` works the same whichever they choose. Below is everything the room's agent
relies on today that only Claude Code has. It was checked against the code (`server/mainSession.ts`,
`server/agents/claude/room-agent.ts`, `server/main.ts`, `bin/wohn`), against what runs in `~/.wohn/main` (its
`CLAUDE.md`, `.claude/settings.json`), against the person's rules (`~/.wohn/brief.md`), and against the main session's
own memory (`~/.claude/projects/-Users-me--wohn-main/memory/`, 7 notes). For each, how it maps to Codex and to
Pi. Then what changes in Wohn, and the calls to make.

### 18.1 What's Claude-only, and how it maps

**A. How the room runs it (Wohn's code)**

| # | Today (Claude Code) | Codex | Pi |
|---|---|---|---|
| A1 | Started as `claude --bg -n <name> --append-system-prompt <ask note>` (`life.ts`) | `thread/start` through the adapter (daemon, or Wohn's own app-server) | under a relay, `pi --mode rpc` |
| A2 | The ask note (prefer `wohn ask`) goes in as an appended system prompt | `developerInstructions` on `thread/start` and `thread/resume` (both take it: generated types, 0.178.0) | `--append-system-prompt` (Pi has it) |
| A3 | Its brief: `CLAUDE.md` in `~/.wohn/main`, written on every start | `AGENTS.md`; Codex reads it from the git root down (`~/.wohn` is a git repo: `~/.wohn/AGENTS.md`, none, then `~/.wohn/main/AGENTS.md`) | `AGENTS.md`; Pi takes the first of AGENTS.md / CLAUDE.md in each folder from its own up to `/`, so in `~/.wohn/main` an AGENTS.md wins over the CLAUDE.md beside it (read in `dist/core/resource-loader.js`) |
| A4 | Uses `wohn` without asking: `Bash(<wohn>:*)` in `.claude/settings.json` | No per-folder allow list Wohn may write (rules live in their `CODEX_HOME`, not to touch). Instead its sandbox is set per thread: `sandbox: "workspace-write"` plus `config` overrides `sandbox_workspace_write.network_access = true` (`wohn` talks to 127.0.0.1:5180) and `writable_roots = [~/.wohn]` (the room folder is above its own). Anything else it asks, and its asks come to the room as slips (built in step 5). **Still to check live** (Codex won't start on this machine now: §18.4) | Nothing to allow: Pi runs any command without asking (no permission prompts). See D4 |
| A5 | Trust: a folder Claude Code hasn't trusted is asked about in the room (FUN-180/213) | Not needed: the app-server takes the policy we pass. `~/.wohn/main` isn't in their `[projects]` trust list, which doesn't matter when the thread states its own policy | None |
| A6 | Carries on: `main.last`, else the newest conversation in `~/.claude/projects/<folder>` | the newest thread with that `cwd` (`thread/list`), `thread/resume` | the newest session file in Pi's folder for that cwd, `--session <file>` |
| A7 | Which session is the room's agent: `inMain` = in its folder, and `mainNow`/`ensureMain` accept only `kind === "background"` | kind is `"protocol"`: both checks must take it | the same |
| A8 | Renamed (FUN-217): stopped and carried on under the new name once idle | `thread/name/set`, in place | `set_session_name`, in place |
| A9 | Its pid and session id tell the room who's calling: `wohn ask/new/show/note/draw` send `CLAUDE_CODE_SESSION_ID` and `CLAUDE_PID` | `CODEX_THREAD_ID` is in the environment of the commands Codex runs (the name is in the 0.178.0 binary, beside the env setup). **Still to check live.** One app-server runs every thread, so a pid can't tell | the relay sets `WOHN_PI_RELAY=<relay id>` on its Pi, and Pi's commands inherit it (built in FUN-244): the room maps it to the session |
| A10 | Survives a restart of the service: Claude's background sessions run apart | only with the daemon. Without it, the main runs in Wohn's own app-server and ends with each restart (its conversation is kept, and it's carried on at the next start, but a turn in progress is lost). See D3 | the relay (FUN-244) |
| A11 | "[Room]" notes, the answers to `wohn ask`, what the person says: typed in | `turn/start`, or `turn/steer` mid-turn | `prompt`, steered mid-turn |
| A12 | Its line under its name: "the room's agent" | the same, with "· Codex" | "· Pi" |

**B. What its brief and the person's rules ask it to use**

| # | Claude-only today | Codex and Pi |
|---|---|---|
| B1 | ListAgents (rules: "find it with ListAgents"; memory: find the builder by its folder) | `wohn ls`: every session with its folder. The brief gives the mapping, as the person's rules can't be changed by Wohn |
| B2 | SendMessage to the builder and other sessions, marked as from another session | `wohn say`. **But** a background Claude session gets `wohn say` as typing, as if the person wrote it. So `wohn say` from inside a session should mark the sender: `[From <its name>] …`. That's better for Claude too, and the brief can say so |
| B3 | `notify_when_idle` (memory "Watch the builder": told when the builder goes idle, to nudge it) | none in Wohn yet. New: `wohn watch <session>`: the room tells the caller "[Room] <session> is idle now" (with its last line) when it next goes idle |
| B4 | AskUserQuestion, as a fallback (brief), and as the main way to ask in its memory ("one question at a time") | `wohn ask`, the way already; the brief says AskUserQuestion only to Claude |
| B5 | Linear through the claude.ai connector (rules: the board, logging feedback as issues) | Codex: only through an MCP server in its config, and theirs has none (`~/.codex/config.toml`: no `mcp_servers`). Adding Linear's MCP and logging in to it is the person's. Pi 1.10 has MCP too: user-level servers in `~/.pi/agent/mcp.json` (`pi mcp add …`), and a folder's own in `.pi/mcp.json` (read only once that folder is trusted). Theirs has none. Until then, see D5 |
| B6 | Memory: Claude Code's own folder for `~/.wohn/main`, 7 notes, loaded by Claude Code itself | not seen by Codex or Pi. See D2 |
| B7 | `$CLAUDE_JOB_DIR/tmp` (memory "Board script": copy `fullboard.py` there) | `~/.wohn/main/tmp`, the brief says so |
| B8 | The person's global `~/.claude/CLAUDE.md` (how to reach them) | not loaded. Not needed by the room's agent: they're in the room. If they want one for Codex, `~/.codex/AGENTS.md` is theirs to write |
| B9 | "Claude Code sessions" and "a folder Claude Code hasn't trusted" in the brief | written per agent: "the person's sessions"; the trust line only for Claude |

**C. Also seen:** a notifier hook runs on Codex's `PermissionRequest` in their `~/.codex/hooks.json`, so an ask from the
room's agent on Codex will also go to that hook. Wohn leaves it as it is.

### 18.2 What changes in Wohn

1. **The choice:** `world.main.agent` (`claude` until set). `wohn setup agent claude|codex|pi`, and the same in
   `wohn setup`'s list. It's the person's call, like the board's source: the brief says so.
2. **The last conversation per agent:** `main.last` becomes one per agent (`main.lastOf.claude`, `.codex`, `.pi`;
   the old `main.last` read as Claude's). So switching back carries on that agent's own conversation.
3. **Switching never loses anything:** the running agent is stopped (its conversation is kept by its tool:
   Claude's stays resumable), the choice is saved, and the new one starts in the same folder: it carries on its own
   last conversation if it has one, else it hears a first word ("[Room] You're now the room's agent on Codex, taking
   over from Claude Code: your rules, topics and memory are in …; the conversation before this one isn't yours to
   see, so ask the person if you need it"). The room, its history, rules.md, the topics, the board: all untouched.
   Before switching, Wohn checks the agent can run: installed, and for Pi a model it can use (`get_available_models`
   over RPC, so "Pi isn't logged in: run `pi` and `/login`, then switch" instead of a dead agent).
4. **One folder, `~/.wohn/main`,** for all three (it's in the room's `.gitignore` already, `main/`). Each agent's
   brief file is written on its start: `CLAUDE.md` for Claude, `AGENTS.md` for Codex and Pi. `inMain` becomes "in
   its folder, and of the chosen agent", so the other agents' conversations there are neither taken as the room's
   agent nor woken as it.
5. **The adapter's `roomAgent` part** grows: `briefFile`; `prepare`; `allow` (Claude's settings file; nothing for
   the others); `carryOn(cwd, last)` (the newest in that folder, per agent); and what to pass on start (Codex: the
   sandbox, the config overrides, `developerInstructions`; Pi: `--append-system-prompt`). Starting goes through the
   adapter's `start` with those, not `claude` directly.
6. **The brief, per agent:** the same text, and for Codex and Pi a short section "Where the person's rules or your
   notes name a Claude Code tool": ListAgents → `wohn ls`; SendMessage → `wohn say` (it shows as from you);
   notify_when_idle → `wohn watch`; AskUserQuestion → `wohn ask`; Linear → what D5 decides; `$CLAUDE_JOB_DIR` →
   `~/.wohn/main/tmp`. The person's own rules still come last, unchanged, and still win.
7. **`wohn` knows its caller** by `CLAUDE_CODE_SESSION_ID`, else `CODEX_THREAD_ID`, else `WOHN_PI_RELAY`; the
   server maps each to the session.
8. **New in the CLI:** `wohn watch <session>`; `wohn say` from inside a session marks the sender.
9. **The page:** the room's agent shows its tool ("the room's agent · Codex"), as working sessions do (§15).
   `wohn setup` lists the agent.
10. **Codex specifics:** the sandbox opened per thread as A4 says, on start and on resume; renamed in place.
11. **Tests**, as before: unit tests on what can run without a model (the brief per agent, the mapping, `inMain`,
    `lastOf`); end to end in a test room with each agent on the stand-in model, in isolated homes: switch
    Claude → Pi → Claude (Claude's conversation carried on; with Claude, only up to its start, as a Claude session
    needs a credential: §18.4), `wohn` used from the agent (ask, say, doing, board), a restart under it, a rename.
    Codex the same once it starts again.

### 18.3 Calls to make

- **D1 · One folder for every agent** (`~/.wohn/main`), as in 18.2.4. Recommended: nothing moves, and the room's
  `.gitignore` covers it. (The other way, a folder per agent, needs `.gitignore` entries in a file that's the
  person's.)
- **D2 · Memory.** Recommended: one memory for the room's agent, whichever runs, in `~/.wohn/memory/` (a note per
  file, `MEMORY.md` as the index, the index put into the brief; kept in the room's git, never pushed). On the first
  switch away from Claude, Claude's 7 notes are copied in (copied: Claude's own stay where they are). Claude's brief
  then also points at `~/.wohn/memory/`, so the two don't drift. The other way: each agent keeps its own, and they
  drift.
- **D3 · Codex's daemon** (A10). For the room's agent on Codex to live through a restart of the service, their Codex
  daemon must run (updates are off already). Recommended: the person starts it themselves, or says Wohn may start it when they
  choose Codex. Without it, it still works, but each restart ends a turn in progress.
- **D4 · Pi asks nothing** (A4). The room's agent on Pi could push, delete, or anything else without a word. Recommended: Wohn passes
  Pi a small extension of its own, with `-e` (not installed into their `~/.pi`), that asks in the room before what
  the brief already says to ask about: a push, `rm -r`, anything written outside `~/.wohn` and the folders it works
  in. Its question comes to the room like any Pi dialog (built in FUN-244).
- **D5 · Linear without the connector** (B5). Recommended: on Codex and Pi the brief says Linear isn't reachable
  from here, and hands that part of the feedback loop (log the issue, refresh the board) to a Claude session that has
  it (the builder) with `wohn say`. Codex gets Linear itself once the person adds Linear's MCP to their Codex config and
  logs in (theirs: `codex mcp add …` and its OAuth). Pi the same way, through its MCP (`pi mcp add …`, in their
  `~/.pi/agent/mcp.json`). Wohn never adds either to their config itself.

### 18.4 Still to check, live

Codex won't start on this machine right now: every launch, even `codex --version`, stops before its own code runs
(`_dyld_start`; the binary has a quarantine flag; the person's call, asked by Wohn). So these two are taken from the
binary and its generated types, not seen yet:
- a command Codex runs has `CODEX_THREAD_ID` (A9);
- with `workspace-write`, the `config` overrides on `thread/start` let `wohn` reach 127.0.0.1 and write in
  `~/.wohn` (A4). The check is written (`e15.ts`: the same turn with and without them, through the stand-in model
  in an isolated home) and runs once Codex starts.

**Checked live, 2026-12-16 evening** (Codex starts again: Wohn swapped the stuck binary for a byte-identical copy).
`e15.ts`, an own app-server in the isolated home on the stand-in model, the same `workspace-write` turn twice:
- defaults: `CODEX_THREAD_ID` is the thread's id, `CODEX_SANDBOX=seatbelt`, `CODEX_SANDBOX_NETWORK_DISABLED=1`;
  127.0.0.1 not reached; writing in the folder above its own refused ("Operation not permitted"); its own folder
  written;
- with Wohn's `config` overrides (`network_access`, `writable_roots: [the room's folder]`): the stand-in server on
  127.0.0.1 reached, the room's folder written, no question asked;
- `developerInstructions` reach the model as a `developer` message on every request.
So A4 and A9 hold as designed.

**Codex as the room's agent, end to end** (`e19.ts`, the same steps as Pi's e18; the isolated home's own daemon, its
updater off, as their Codex runs with `daemon_auto_start`; the stand-in model; a stand-in `claude`): all 20 checks OK.
- Claude Code → Codex: the note copied, AGENTS.md with Codex's part, the mapping and the memory.
- From inside its sandbox, asking nothing: `wohn doing`, `ask`, `say` (marked), `watch`.
- A command outside its sandbox: Codex asks in the room ("Yes, proceed / Yes, and don't ask again… / No, and stop"),
  and No stops it.
- Renamed in place; the same thread after a server restart.
- Codex → Claude Code: `claude --bg … --resume <its last>` asked for; the Codex thread kept (`lastOf`). It isn't shown in
  the room meanwhile (another agent's conversation in the room's folder is hidden).
- Back to Codex: the same thread carried on; a Codex worker untouched.

Worth knowing: "Yes, and don't ask again" writes a lasting rule into Codex's own `rules/default.rules` (seen in the
isolated home, from a run where the test picked it by mistake). On their Codex that file is in `~/.codex`: the choice
lasts beyond the room.

Not tested, and won't be by me: the room's agent on a real model (Codex's login, Pi's), which uses credentials.

### 18.5 As built (2026-12-16)

Decided (Wohn for the person, 2026-12-16): D1 one folder, D2 `~/.wohn/memory` with Claude's notes copied in on the first
switch, D3 no extra daemon start, D4 the `-e` extension, D5 Linear handed to the builder; and `wohn say` from inside a
session marked `[From <name>]`. Three commits: ca94718 (step 1), and this one (steps 2 and 3).

**Switching.** `wohn setup agent claude|codex|pi` (or `POST /api/setup {agent, confirm}`), the person's call:
1. The chosen agent's `ready()` runs first. Codex: is `codex` on the PATH. Pi: one `pi --mode rpc --no-session` asked
   for its state and models. With no model, it says to log Pi in first. With an Anthropic model, it returns Pi's own
   warning (subscription use billed as extra usage) unless they have turned that warning off in Pi's settings
   (`warnings.anthropicExtraUsage: false`).
2. A warning stops the switch, and `wohn` prints it, to be told to the person word for word. `--yes` (`confirm`) goes
   on once they say yes. The brief tells the room's agent this.
3. On the first switch away from Claude Code, its notes for the main folder are copied into `~/.wohn/memory`
   (nothing overwritten; skipped once that folder exists).
4. The running room's agent is stopped through its own adapter: its tool keeps the conversation. `main.agent` is
   saved (room.json), and the chosen one starts in the same folder. It carries on its *own* last conversation
   (`lastOf`, Claude's still `main.last`), or, the first time, starts with "[Room] You're the room's agent now, on X,
   taking over from Y…". It never takes another conversation of that agent in the folder: that may be the person's own,
   from a terminal there (the person's Pi in the Shell tab is one).
5. The new block takes the old block's place on the desk. The switch holds the same lock as a start, so the room
   doesn't start one of its own in between.

**From inside a session.** `wohn` names its caller by the innermost id its tool gives commands:
`PI_SESSION_ID`, then `CODEX_THREAD_ID`, then `CLAUDE_CODE_SESSION_ID`. Pi started by Wohn gets no Claude ids in
its environment, should the server itself have them. So `wohn ask`, `doing`, `show`, `note`, `draw` and `new`
from a Pi or Codex session work as they do from Claude.
- `wohn say` from a session marks its words `[From <name>]` (not when it's said to itself).
- `wohn watch <session>`: the room tells the caller (or the room's agent) "[Room] X is idle now. Its last words: …"
  once X has worked and is idle again. Asleep or ended counts too. Work is seen by status, or by its transcript
  growing (a turn quicker than the 2 s look). A watch lasts a day at most.

**The page.** The window's line reads "the room's agent · Codex" (or Pi) when it isn't Claude Code.

**Checked** (test room on 5193; Pi in an isolated agent dir on the stand-in model; a stand-in `claude`, set with
`WOHN_CLAUDE`, that starts nothing and logs what it's asked; `e18.ts`), all 21 checks OK:
- Claude Code → Pi: the note copied, AGENTS.md with Pi's part, the mapping and the memory, taken in by Pi (its
  system prompt in the session file has both).
- From inside Pi: `wohn doing` over its block, `wohn ask` as its question, `wohn say` marked, `wohn watch` told.
- The gate asks before a push, and No stops it.
- Renamed in place; the same session after a server restart.
- Pi → Claude Code: Pi and its relay stopped, and `claude --bg … --resume <its last>` asked for.
- Back to Pi: its own conversation carried on, and a Pi worker untouched.

Also checked: Pi's `ready()` with no model, with an Anthropic model (the warning), and with that warning turned off,
each in its own isolated agent dir. Unit tests: the gate's patterns (77 tests in all).

Pi's project trust (1.10) guards `.pi/` settings, extensions and MCP in a folder, not AGENTS.md, so the brief loads
in `~/.wohn/main` without it.

Still not seen: Codex as the room's agent (18.4: Codex doesn't start on this machine yet), and either agent on a real
model.

### 18.6 After the person's first real switches (2026-12-16 evening)

They switched Claude Code → Codex → Pi → Claude Code. It went smoothly; Wohn read the transcripts and sent five things:
- **`wohn` on the PATH** of every session Wohn starts (Pi had looked for `wohn` and not found it). `server/agents/path.ts`:
  the repo's `bin` and bun's folder first. Pi gets it in its environment. Codex gets it as
  `shell_environment_policy.set.PATH` on the threads Wohn starts or carries on (its daemon's environment isn't
  Wohn's). Claude Code gets it through a SessionStart hook passed with `--settings`, which appends an export to
  `$CLAUDE_ENV_FILE`. Its sessions are run by its daemon, a pre-warmed spare, so they don't get Wohn's environment.
  Pi and Codex are checked (e18, e19). Claude Code's hook was checked without a credential (`claude -p` in an
  isolated config folder, a made-up key, an address where nothing listens): `--settings` is taken, and the hook writes
  the export into its session's env file, which Claude Code sources before each shell command.
- **Greeting:** the takeover words say to reply, not `wohn say`. `wohn say` to oneself is refused with that hint.
  (Pi had written the command into its reply as text; it hadn't run it.)
- **A switch asked by the room's agent itself:** answered first ("Switching to …: you'll be stopped in a moment"),
  then done 1.5 s later. Before, its own command was cut off ("Command aborted").
- **The agent coming back is told so:** a carried-on conversation after a switch starts with "[Room] You're the room's
  agent again, on X, back from Y…". A restart still says nothing. The person's first line was the first thing Claude Code
  heard after the switch back.
- **Pi's relay, whole lines:** Pi 1.10's first `agent_end` carries its whole system prompt. Bun's `socket.write` sent
  only part of it, the rest was lost, and the room never heard the turn was over: the block stayed "busy".
  `pi/lines.ts` keeps what a socket doesn't take and sends it on drain, both ways (relay → Wohn, Wohn → relay, a
  prompt with pictures), and decodes UTF-8 as a stream. Unit tests.

FUN-249, a line left "Sent" after the switch back:
- The page settled a sent line only against items read live. One that arrived in a page read (the conversation just
  resumed, the window just opened) stayed "Sent". Now any item from about when it was sent settles it.
- A window on the room's agent didn't follow it to another tool: the new session's `was` didn't list the old key.
  The room's agent's `was` now lists the keys it had on other tools, and a window that follows a key keeps its
  unsettled lines (`chat.follow`).
- e20 (a page in a test room: Pi → Codex → Pi with its window open, a line sent right after each switch): 8 checks OK.
  The page-read race itself depends on timing and isn't reproduced on demand.

Also seen: with no Codex daemon running (none had been started on this machine), the room's agent on Codex ran on an
app-server of Wohn's own. That app-server stays up after a switch away.

### 18.7 FUN-250: a handover note, and a test loop the room's agent runs itself (design, 2026-12-16)

The person wants the room's agent to run Claude Code → Codex → Pi → Claude Code on its own as a test, each agent picking
up where the last left off, and the room to fall back to Claude Code if a leg stalls. Their yes (through Wohn): Pi
stays on their Claude login, and the extra usage in the test loop is fine.

**The handover note, `~/.wohn/memory/handover.md`**, written by the room at every switch:
- the head: when, from whom on which tool, to which tool;
- the outgoing agent's own note, `wohn setup agent <x> --handover "<text>"` (or `--handover -`, from stdin): what was
  going on, what's waiting, what the person last asked;
- with no note: the last few lines of its conversation, read by the room through its adapter (what the person said,
  what it answered);
- during a test loop: the loop's plan and its legs so far.
It is overwritten at each switch. The room's memory folder is where every agent already looks.

**Its words to the incoming agent** (taking over, or back): "Read handover.md first, and carry on from it." With a loop
running: "run your leg of the plan now, without waiting for the person, and end it with the next switch (or
`wohn loop end`)". With no loop: carry on, or greet them in a line.

**The test loop**, its state kept in `state.json` (it outlives a restart of the room):
- `wohn loop start "<plan>" [--stall <minutes>] [--warned]`. `--warned` means the person has said yes, for this loop,
  to the warnings a switch can show (Pi on an Anthropic login). Without it, a switch in the loop stops at the warning,
  as any switch does, and the agent asks the person.
- Each switch while it runs is a leg, kept with its time and outcome. The room puts "Test loop · leg n: on <tool>" over
  the room's agent's block (its `doing` line).
- `wohn loop end "<result>"` ends it and records the result. `wohn loop` shows where it is.
- **Fall-back:** a leg that fails to start, or no switch and no end within the stall time (10 minutes unless set),
  and the room switches back to Claude Code by itself and ends the loop. It names why in the handover and in its
  words to Claude Code, and over the block. On Claude Code already: the loop just ends, marked stalled.
- `--yes` is refused during a loop not started with `--warned`, so an agent can't pass a warning on its own.

**What it doesn't do:** read another agent's conversation into the next (only the note and the last lines). Testing
here is with stand-ins only; the real loop on their agents is Wohn's to run.

**As built** (`server/loop.ts`, the switch in `server/main.ts`, `wohn loop` and `--handover` in `bin/wohn`):
- The handover is written before the outgoing agent stops, so its last lines can still be read. The loop lives in
  `state.json` (`loop`: the last one, running or ended), so it outlives a restart of the room. A leg past its time
  after a restart falls back at the first poll.
- A leg is recorded as its switch starts, right after the handover is written, with the outgoing agent's note (or,
  with none, the last lines the room read). So a loop ended before the new agent settles still lists it ("… starting"),
  and the whole chain of notes can be read afterwards in `wohn loop`, though handover.md keeps only the last. Once
  the new agent has settled (about 15 s), the leg gets its ✓ or ✗, and the line over the block and the leg's clock
  start again. (Changed after Wohn's first real loop, where the last leg was missing and Codex's note was lost.)
- In a loop, `--yes` changes nothing: a warning passes only if the loop was started with `--warned`. The refusal says
  why, so the agent can ask the person.
- With the room's agent on Claude Code when a leg stalls, the loop ends and Claude Code is told why, to tell the
  person.
- Also asked by Wohn: Wohn's own Codex app-server (used when no Codex daemon runs) ends a minute after no thread on
  it is in use. A stopped thread can stay loaded there, so "in use" means one Wohn started and hasn't stopped, or
  follows.

**Checked with stand-ins** (`e21.ts`: test room on 5193; Pi in an isolated agent folder whose stand-in model is labelled
"anthropic", so its warning shows; Codex on Wohn's own app-server, no daemon; a stand-in `claude`), all 21 checks OK:
- the person's yes to Pi's warning, then a loop started from inside Pi;
- leg 1 Pi → Codex from inside, with a note: the handover has the note, the plan and the legs. Codex is told to read
  it, do its leg, and end with a switch or `wohn loop end`. The leg is kept and shown over its block;
- a leg to Pi in a loop not started `--warned`: refused, even with `--yes`. The loop is ended from inside;
- a loop with `--warned`: the leg to Pi passes the warning. With no note, the room writes the last lines of Codex's
  conversation;
- Wohn's own Codex app-server ends once Codex is stopped (5 s idle in the test);
- the stall: no switch within the minute on Pi. The room switches back to Claude Code by itself, says why in the
  handover and to Claude Code, and `wohn loop` shows the legs and how it ended.

The real loop on their agents (their Codex login, Pi on their Claude login) is Wohn's to run.

## 19 · A session's model, chosen from its window (FUN-265, 2026-12-17)

The person, pointing at "Opus 5.5" in the room agent's window head: "can I select the model from here". Each adapter
has an optional `models`: `now(s)` (what it runs on, its effort, and what it will run on from its next turn), `can(s)`
(whether it can be switched from the room now), `list(s)` and `set(s, id, effort?)`. The room sends `model` with each
session; `/api/models?key=` lists, `POST /api/model {key, id, effort?}` switches. In the window's head, the model's
name is tappable where `can` says so: the part of Claude Code's status line that names it, or a chip of its own for a
tool with no status line. A tap lists its models, the one it runs on ticked (at the top if its tool doesn't list it),
its efforts under it where it has them.

- **Claude Code:** first built as `/model <id>` typed into the session. Tried on a live one by Wohn, it worked, but
  Claude Code answered "Set model to Sonnet 5.5 and saved as your default for new sessions": it wrote the model into
  the person's own `~/.claude/settings.json`, which changes every new session, and Wohn never edits it. It was pulled
  at once (`/model` has no session-only form; "session-only (nothing saved)" in Claude Code is about effort levels).
  Now: the session is carried on, restarted on the model, `claude --bg --resume <its session> -n <its name> --model
  <id>`, as a rename restarts it (`carryOnAs` in main.ts; `byRestart` on the adapter). `--model` is "for the current
  session": nothing is saved. Wohn checked that on the live playground session (settings.json byte-identical before and
  after, the reply on the new model, the block in its place). Only for a background session that's idle, never the
  room's agent (its own start brings its brief), and asked first: "Restart <it> on <model>? … Only this session".
  Meanwhile its block shows "switching to <model>…", pulsing as waking does. Tested in a scratch room with a stand-in
  `claude` that acts out stop and resume: `--resume <the old session> --model claude-opus-5-5`, the block in its place
  under its new key, no settings file written. The choices are a short list in `server/agents/claude/models.ts`.
- **The room's agent (2026-12-22):** the person wanted it on Opus 5.6. Setting Claude Code's default to it wasn't
  enough: Wohn found that `claude --bg --resume` keeps the resumed conversation's model, even on a fresh daemon with the
  new default. So the room's agent has a model of its own, `world.main.model` (room.json, with its name), set with
  `wohn setup model <id>` (or `default`, which stops passing one) or from the picker in its window (the same
  confirmation). The room's start passes `--model <it>` when it's set (startMain), and a change carries it on on it
  once it's between turns, as a rename does (`mainModelTo`, renameWhenIdle). Opus 5.6 is in the list now. Since a
  resumed conversation keeps its model, `default` doesn't take it back to Claude Code's default on its own. Tested
  in a scratch room with the stand-in `claude`: `setup model claude-opus-5-6` restarted it with `--resume <its
  conversation> --model claude-opus-5-6`, the picker with `--model claude-opus-5-5`, and a fresh start passes the
  kept one.
- **Pi:** its RPC: `get_available_models`, then `set_model {provider, modelId}` and `set_thinking_level` (off,
  minimal, low, medium, high, for a model that reasons). At once; `get_state` then gives the model the room shows.
  Tested on a scratch Pi with two stand-in models.
- **Codex:** `model/list` (its own, hidden ones left out, each with its efforts, its default first). Codex has no
  request that changes a thread's model by itself; `turn/start`'s `model` and `effort` set it "for this turn and
  subsequent turns". So the choice is held and goes with the next turn from the room, and the head says
  "→ <model> from its next turn" meanwhile. A thread's model is read from `thread/read`, `thread/start` and
  `thread/settings/updated`. Tested on a scratch Codex home with a stand-in model: Codex's own record has the new model
  after the next turn.

## 20 · A helper's report back (FUN-340, 2026-12-24)

The person, with a picture of the room's agent's conversation: "we need to improve the format of <agent-message …>
[Subagent hand-back]". A helper's report (a subagent the session started with Agent) stood at the right in a bubble of
the person's own, as if they had said it: the tag, the harness's frame of seven lines, then the report with its marks
unformatted.

- **How it comes:** Claude Code hands the report to the session as a line from the person: a queued command
  (`attachment` of type `queued_command`, `isMeta`, origin `peer`) while the session works, or a turn of its own. Its text
  is `<agent-message from="<the helper's id>">`, the frame ("[Subagent hand-back] The text below is the final report …
  The report follows:"), and the report with every line indented by two spaces.
- **Read as the helper's** (`server/agents/claude/transcript.ts`, `reportOf`): a line of its own kind, `report`, only
  when the tag starts the text and the frame follows it, so a message of the person's that quotes the tag stays
  theirs. The frame and the indent are left out. It's never the person's: not in the room's chat card, a handover's
  last lines, "last said", or the queue.
- **Named** by what the helper was asked to do: Claude Code keeps each helper's description, and the Agent step that
  started it, beside the transcript (`<session>/subagents/agent-<id>.meta.json`). Not there: "A helper".
- **Shown** on Claude's side, where it came in, as one line in the steps' type: "“Read the two voice pages”
  reported back · its first words"; opened, the report as a reply is drawn (markdown). It comes in where it arrived
  rather than under its Agent step, which for a helper in the background is often a turn or more above: there the
  person would miss it. The same in a window on the phone (a taller line to tap).
- **The Agent step's own result** ("Async agent launched …", or that the report was delivered as a message) was
  never shown: the chat shows tool calls, not their results.
- **Checked with it:** the lead-in "Another Claude session sent a message while you were working:" before a
  `<cross-session-message>` is now read as that session's message too, and a `<system-reminder id="…">` with an
  attribute is left out as the plain one is. A task notice marked meta still shows as its note.
- **Codex and Pi:** Codex's helpers are threads of their own, already left out of the room, and their results come
  back as tool output; Pi has none.

`test/handback.test.ts`, on a made-up transcript and meta file in Claude Code's shapes.

## 21 · Working lines saved as thinking (FUN-344, 2026-12-25)

On the newer Claude models, the words a session writes between its commands come back as progress updates, and
Claude Code saves them as a `thinking` block with words in it, not as `text`. The room left thinking out, so these
lines never showed in the conversation, and voice mode never read them as the session's first words (FUN-343). In
one session, 20 of 110 lines were saved this way.

Reasoning is saved with the same block type. What tells them apart, in Claude Code's records:

- A progress update has words, and its record carries `staysIfReplyIsCut: true`. The session shows thinking as
  updates (`thinkingDisplay: "updates"` on each record).
- Reasoning comes with no words (only its signature).
- If a person turns on summaries of the thinking, those blocks have words too, but neither mark.

So a thinking block with words is read as a working line when its record has `staysIfReplyIsCut: true` or
`thinkingDisplay: "updates"`; anything else in thinking stays out, rather than show reasoning as speech. Such a line
never ends a turn. Checked across four of the builder's own transcripts (1,076 thinking records): every one with words
carried both marks, and none without words did. `test/narration.test.ts` has both shapes, words made up.
