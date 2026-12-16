# Plan: Wohn, first version (2026-12-12)

For the person to read and answer: yes, change, or no. It builds on
`01-direction.md`, which records their words. Facts and sources are at the
end. Nothing is built yet.

## The person's answers (2026-12-12, in the pane)

- Stack: current three.js + Bun, as suggested.
- Look: Wayside's family.
- Mac / laptop first; the phone gets a subset later.
- Placement: tray and drawer, as suggested.
- Status light: prototype it so they can eyeball it.
- Order: verify the session plumbing, then prototype.
- Recorded in `01-direction.md`.

## The picture

A room in 3D. You sit at a desk by a window.

- **Near, the desk top:** what you're working on. Claude sessions are
  objects on it, and thinking tools will be other objects later.
- **Middle, the room:** a painting, a motto, things you put up to speak to
  yourself.
- **Far, out of the window:** a mountain, the goal.
- **Light:** follows the time of day of a chosen city. A few presets
  switch it quickly, for example to a colleague's city. Only the light
  changes; nothing on the desk moves.
- **Hands:** your cursor is your hand. When Claude changes the world, you
  see Claude's hand do it.

## Decisions I recommend (say yes or change)

**1. How Wohn reaches sessions: Claude Code's own features, Rex when
present, no channel.** You chose "Claude Code core, Rex optional". The
research sharpened what "core" means:

| Need | Anyone (Claude Code only) | Extra with Rex |
|---|---|---|
| Which sessions exist, busy / waiting / idle | `claude agents --json` (documented for scripts) | blocked on a dialog, exactly |
| Send a line in | the session's messaging socket (how sessions talk to each other) | paste into the prompt as if typed |
| See what it says | read its transcript (an earlier hub app already does this) | the live screen |
| Start a new one | `claude --bg` | a new Rex pane running claude |
| Answer a permission prompt | no: shown, answered in the terminal | yes, keys |

Channels are left out. A channel only works for a session that was
started with it, so it can't reach your existing sessions. A custom
channel also needs a "dangerous" flag that asks for confirmation on every
launch. And channels are still a research preview.

The cost: a line sent through the socket arrives in the session as a
message from a peer, not from you. The session won't treat it as your
approval. For talking and asking that's fine. Where Rex runs, it can paste
your words as real typing when that matters.

**2. The world is plain data, and Claude edits it the same way you do.**
A small local server holds the world: what is in it, where it sits, what
it is linked to. The 3D page draws it. A `wohn` command (and the same
verbs as MCP tools) lets any Claude session list, inspect, place, move,
start and talk. Each change appears in the scene, with Claude's hand.

**3. One desk to start, and you choose what's on it.** You have 23
sessions running right now, which is too many to put on a desk
automatically. A new session waits in a tray at the desk's edge. You or
Claude put it somewhere. A session that ends goes into a drawer, and can
be resumed from there later.

**4. Quiet status.** Each session object carries a small light, like
Wayside's lantern (ideation 25). Dim when idle, brighter while it
works, warm amber when it's waiting on you. No motion at all.

**5. Talking: Wayside's panel, a hub app's chat.** Tap an object and a
see-through panel rises over the scene, as a DOM layer like Wayside's.
Inside it: the session's recent conversation, read from the transcript
the way the hub app reads it, and a line to type into. Close it and you're back
at the desk.

## What I need you to choose

1. **Stack.** My suggestion:
   - **Page:** Vite + TypeScript + current three.js. I'd port Wayside's
     sun model (`sun.ts`) and its drag-to-look controls; that's code, not
     a shared package.
   - **Local server:** Bun, as in the hub app. A single process, and Bun is
     already on this machine.

   The alternative is three.js r128, to reuse Wayside's scene kit as it
   is. It would be quicker to start, but an old version for a new repo.
2. **Look.** Wayside is procedural geometry with felt and oak, calm and
   airy. Start Wohn in that family, or try another first? A throwaway
   sketch in `prototype/` can show it.
3. **Phone.** Localhost on the Mac first, with `tailscale serve` for the
   iPhone? Or does the phone matter from day one?

## First slice (to show the idea end to end on this machine)

1. A room: the desk, a window, a far mountain, and light following now in
   your city, with two presets.
2. Your live sessions in the tray. Drag three onto the desk, and they
   stay there after a reload.
3. Each object's light shows busy / waiting / idle from
   `claude agents --json`.
4. Tap one: the panel shows its recent conversation. Type a line, it
   reaches the session, and the reply appears.
5. From this pane, I run `wohn place …` and you watch my hand move an
   object.
6. One motto on the wall, as the first "middle" thing.

There are no thinking tools beyond that yet. The first one is your
choice, once the slice feels right.

**Verify first** (a day's work, before any scene): post a message to a
running session's socket from a script. The docs don't give the message
format after the auth line. Also check what `claude agents --json`
reports for interactive sessions while one waits on a permission prompt.

## For someone else installing it

Needs Claude Code (v2.1.224 or later, for messaging) and Bun. Then:
`git clone`, `bun install`, `bun run wohn`, and open the link it prints.
There's no plugin and no flag. Optionally, `wohn hooks install` adds
hooks that report "needs a permission" more exactly. Wohn itself makes
no model calls, so it costs nothing beyond the sessions already running.

## Facts behind this (checked 2026-12-12)

- **`claude agents --json`**, on this machine, Claude Code 2.1.346: 23
  sessions, each with pid, cwd, kind, name, sessionId, status (`busy`,
  `idle`; the docs add `waiting` with `waitingFor`). The docs
  (agent-view) say to poll this from scripts rather than read
  `~/.claude/jobs/`.
- **`~/.claude/sessions/<pid>.json`** has the same data, plus
  `messagingSocketPath` and a `shell` status. It is internal, so it's a
  fallback only.
- **Messaging socket** (docs: cross-session-messaging, "The session's
  inbox socket"):
  - One Unix socket per session. Scripts may post to it; the auth line is
    optional on macOS.
  - Messages from outside a session go through the session's inbound
    controls. A session that bypasses permissions holds them for
    approval.
  - Needs v2.1.224 or later. Bare-mode `-p` sessions have no socket.
- **Channels** (docs: channels, channels-reference):
  - A research preview.
  - The session spawns the channel as an MCP server over stdio, so it
    can't attach to a session that is already running.
  - A custom channel needs `--dangerously-load-development-channels`,
    which asks for confirmation every launch and is ignored under `-p`.
  - A channel can relay tool-permission prompts. An earlier hub app uses
    a channel for one session, and works around the confirmation with a
    watcher.
- **Hooks** for state:
  - Busy: UserPromptSubmit, PreToolUse.
  - Needs you: Notification `permission_prompt`, PermissionRequest.
  - Idle: Stop, and Notification `idle_prompt`.
  - Start and end: SessionStart, SessionEnd.
- **Transcripts:** `~/.claude/projects/<cwd>/<sessionId>.jsonl`. The docs
  call the format internal. The hub app's `hub/transcript.ts` already turns
  it into chat, so read it as a reference.
- **Rex** (the hub app's `hub/panes.ts`):
  - `session.list`, `list_blocks`, then `program_status` (idle, working
    or blocked), `capture`, a paste event, and `send-key`.
  - Always pass `--autostart=false`, and unset `REX_BLOCK` / `REX_SERVER`
    when calling from inside a pane.
  - Rex can start a plain shell (`rex new`) and then type `claude` into
    it.
- **Wayside, worth porting as ideas or code:**
  - The sun model: `app/src/sky/sun.ts`, NOAA, ported from Jiyu, with the person's DAY
    and EVENING tuning.
  - Light easing: `shop.js` 2302–2338.
  - Drag-to-look with overshoot: `world.js` 18–44.
  - Picking with invisible larger hit meshes: `world.js` 744–800.
  - Tags as a DOM overlay projected each frame: `world.js` 477–500.
  - Phone limits: pixel ratio 2, merged static meshes, LOD.
- **Wayside lessons that apply:**
  - Calm, airy, natural materials and a big window (ideation 27).
  - Open on a sunny day; evening is a switch, not the theme (31).
  - No faces (48).
  - A panel must read at a glance, not as sections of equal weight (57).
  - No scene full of comings and goings (31).
