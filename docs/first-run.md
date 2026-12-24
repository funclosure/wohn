# Your first hour in Wohn

A walk through from a fresh clone to a room that's yours, and to changing Wohn itself by talking to it. The README
has the reference; this is the order to do things in.

## 1. Install and start

You need Bun 1.4+, Node 22+, git, and Claude Code signed in and run once. Then:

```sh
git clone https://github.com/funclosure/wohn.git
cd wohn
bun install
bun run start
```

Open http://localhost:5180. The server keeps running in that terminal; stop it with Ctrl+C and start it again with
`bun run start`. To keep it running on its own, run `bun run server` under whatever runs your services (a launchd job on
macOS, for one).

Put the `wohn` command on your PATH, so you and your sessions can use it anywhere: link `bin/wohn` into a folder that's
on it, for example `ln -s "$PWD/bin/wohn" ~/.local/bin/wohn`. (Sessions Wohn starts get it on their PATH either way.)

## 2. The room's folder

On its first start Wohn makes `~/.wohn`. That's your room, kept apart from the repo:

- `room.json`: how it's dressed, your name and look, the city whose sun lights it, the room's shape.
- `rules.md`: how you work. The room's agent reads it at every start, and where it differs from Wohn's own brief,
  yours wins. Fill in the headings when you know what you want.
- `parts/`: furniture and things of your own, small three.js files.
- `topics/`: the threads of work the room keeps track of, one file each.
- `memory/`: what the room's agent keeps, whichever agent it runs on.

`~/.wohn` is a git repository. Every change is a commit with a plain message, so `wohn history` lists them and
`wohn undo` takes the last one back. Updating Wohn (`git pull` in the repo, then start it again) never touches it.

Want it elsewhere? Set `WOHN_HOME=/path/to/room` before starting.

## 3. The room's agent

The room starts its own agent, the room's agent, in `~/.wohn/main`, as a background Claude Code session. If Claude
Code hasn't trusted that folder yet, a slip at the bottom left asks you first.

Once it's up, it says hello in the room. Press `/` to talk to it:

- "Dress the room as a cabin." "Make the sofa leather." "A cat on the windowsill."
- "Show my GitHub issues for owner/repo on the board", or "keep a simple to-do list on the board".
- "What's waiting on me?"
- "Call yourself Ada." (It keeps the same conversation under the new name.)

It answers in the chat over its block. Press `F` (or Tab while typing) for the whole conversation.

## 4. Your sessions

Every Claude Code session on the machine shows up in the tray at the desk's edge. Drag the ones you care about onto
the desk. A block's button tells you its state from across the room: gold and breathing while it works, amber and
blinking when it needs you.

- Tap a block to open its window: its conversation, and for background sessions a live terminal.
- `⌘K` finds any session by a few letters. Hold `⌥` and press a block's number to jump to it.
- When a session asks a question or wants a permission, a slip comes up with a soft bell. Answer it there.
- Start new ones by asking the room's agent ("start a session in ~/code/my-app to fix the tests"), or with
  `wohn new <name> [folder]`.
- To speak instead of typing, give the room your own ElevenLabs key's file: `wohn setup voice <file>`
  (`docs/62-speaking-to-the-room.md`). The key stays on the server. With it, hold Talk on a phone, or right ⌥
  anywhere on a Mac, and what you say is sent when you let go, its reply read aloud (with a draft in the box, your
  words join it instead). A microphone in each message box writes your words in for you to send. Listen on a reply reads it aloud (`wohn setup reader <voice>`
  picks who reads).

Codex and Pi work too, once their CLIs are installed and signed in: `wohn new <name> [folder] --agent codex`. You can
also run the room's agent itself on one: `wohn setup agent codex`. See the README's Agents section.

## 5. The feedback loop

Wohn is meant to be changed by talking to it. There are two kinds of change, and they go to different places.

**Your room** (how it looks, what's on the board, your rules, your own parts): just ask the room's agent. It changes
`~/.wohn`, each change a commit, and the room shows it at once. Nothing in the repo changes.

**Wohn itself** (a new feature, a bug, something that should work differently for everyone): that's code in the repo.
The loop that has worked well:

1. **Keep a builder session in the repo.** Start one there: `wohn new wohn-builder ~/path/to/wohn`, or run Claude
   Code in the repo yourself. The repo's `CLAUDE.md` tells it how the project works: `docs/` as the record, a typecheck
   and the tests before each commit.
2. **Say what you'd change, where you notice it.** Tell the room's agent in a line, and in the same breath name the
   builder: "@wohn-builder the tray should list the newest first". (`@` names a session, `#` a topic; nothing is sent
   to what you name, it's context.) Or point at it: press `P` to snap the room and mark what you mean.
3. **The room's agent passes it on**, with `wohn say wohn-builder …`, and keeps a topic for it (`wohn topic`), so it
   shows on the spike on your desk while it waits on you.
4. **The builder builds, commits, and rebuilds** (`bun run build`; a restart of the server for server changes).
   Your open page then shows "New version · Reload", listing what changed since your page was built.
5. **Try it, and say what's next.** Close the topic when it's done (its Close button, or `wohn topic done <id>`).

If you track work in an issue tracker, the board on the wall can show it (`wohn setup board linear <project>` or
`github <owner/repo>`), and the room's agent and the builder can keep it current.

## 6. When something's off

- The server prints what it does in its terminal. `wohn ls` shows what the room sees: every session, its state and its
  place.
- `wohn view` and `wohn see <thing>` take a picture of the open page, or of a thing in the room, for a session to look
  at.
- `bun run typecheck` and `bun test` check the code after a change.
- Run a second Wohn for testing on another port and room: `WOHN_PORT=5190 WOHN_HOME=/tmp/test-room bun run start`.
- **"Wohn doesn't answer for the host …"**: the server answers only its own page. It accepts these addresses:
  - `localhost`, `127.0.0.1` or `[::1]` on its port;
  - this Mac's Tailscale serve name, on a serve port that leads to Wohn's port. It reads them from
    `tailscale serve status --json` and again every minute, so `tailscale serve --bg --https=8444 5180` works without
    a restart.
  - In dev mode (`bun run server -- --dev`), Vite's port too.

  To open it at another address (a name on your network, say), allow it: `WOHN_HOSTS=wohn.lan:8080` (a comma-separated
  list) where the server starts. The server's log names each host it refused. More in `docs/51-what-the-server-accepts.md`.
