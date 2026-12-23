<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/brand/wohn-wordmark-night.svg">
    <img src="web/public/brand/wohn-wordmark.svg" alt="wohn" width="220">
  </picture>
</p>

<p align="center">English · <a href="README.zh-TW.md">繁體中文</a></p>

<p align="center"><img src="docs/readme/wohn-room.png" alt="The room: a desk by a big window, felt blocks for agent sessions on it, a kanban board on the wall, a whiteboard on an easel, a flip clock"></p>
<p align="center"><img src="docs/readme/wohn-conversation.png" alt="A session full screen: the sessions down the side (sub-sessions under the one that started them; working, on the desk, in the tray; Rex tags) and a conversation with the room's agent, with its tool steps, a numbered list and a link"></p>

https://github.com/user-attachments/assets/d03bfe66-d264-4194-8a5b-dadf094ce657

Wohn is a 3D room for your coding-agent sessions: Claude Code, Codex and Pi. Each session is a felt block on your desk, so you can see at a glance where things are, what sits next to what, and what's busy or waiting for you. Tap a block and its window opens over the room. Close it and you're back at your desk.

The room has its own agent, the room's agent (the main session): Wohn, until you give it a name of your own. It runs on Claude Code unless you switch it to Codex or Pi. Press `/` anywhere to talk to it: it can arrange the room, start new sessions, pin notes and draw on the whiteboard, and keep the kanban on the wall up to date.

*Wohn* is German for dwelling (as in *wohnen*, *Wohnung*). Say "vohn". It also echoes 窩 (wō), Chinese for a nest: a small, warm place that is yours.


## What it does today

- **Every session is a block.** Sessions you haven't placed wait in a tray at the desk's edge. Drag one onto the desk. To move a block, hold it for a moment: it lifts and follows you, shows where it will land (clear of the other blocks, the lamp and your keyboard), and goes back to the tray if you drop it there. The button on each block shows its state from across the desk: gold and breathing while it works, amber and blinking when it waits for you, unlit when idle. Point at a block and a small card says what it's doing now: its latest step, for how long, its folder, and what it asks if it waits on you. A session can also put a line over its block saying what it's doing (`wohn doing`).
- **Open a session.** Tap a block to see its conversation and send to it. Background sessions (`claude --bg`) also get a live terminal. Interactive sessions you run in a terminal can be read and messaged.
- **Talk with `/`.** It goes to the main session, or `@` picks any other. Background sessions take pictures too.
- **Answer from the room.** When a session asks for permission or asks a question, a slip comes up at the bottom left, with a soft bell. Answer it there: pick a choice, tick several and Submit, or type your own answer ("Type something else", or "No, and tell Claude what to do differently"). Wohn presses the keys on the session's screen and reads it back; if the answer didn't land, it says so, and its terminal is a click away.
- **Things a session shows you.** Links, pages and files a session wants you to see arrive as slips too.
- **The whiteboard.** Pin sticky notes. The room's agent can pin its own and draw arrows, boxes and words between them.
- **The kanban on the wall.** The main session pins your tickets there. Tap a card to read it, or to bring it into the chat.
- **The keyboard on the desk.** It types along with you, key by key.
- **The light outside.** It follows the sun over any city you choose: search ~1,400 cities, with a globe. A flip clock on the wall shows that city's time.
- **You at the desk.** A felt figure you can dress (press `E`). See the room through your own eyes or from behind your shoulder.
- **Into a session quickly.** Hold `⌥` and each block on the desk shows a number, left to right; `⌥` and that number opens it. `⌘K` lists every session, on the desk and in the tray, with how it is: type a few letters, ↑↓, Enter opens it (Shift+Enter brings one from the tray to the desk).
- **Zen.** Press `⌘.` (or `Z`) and everything laid over the room goes: the name tags, the buttons, the slips, what was said. Press it again, or Esc, to bring it back. What needs you still gets through: the bell, the blinking button, and a small mark counting what waits.
- **Snap and mark.** Press `P` (or pick it in your menu): a picture of just what you see, the room and everything over it, opens to draw on with the whiteboard's marker: free hand, a box, a circle, an arrow, words, in red, blue or black. Attach (or Enter) puts it in your talk bar, or in the open chat's line, as a pasted picture: write there and send. Snap again for another. Esc throws it away.
- **Your shelf.** On the left wall: a plate for each app or project (its icon and its name), and the books you put there, nothing else. Point at a plate for its name; tap it for what it is, its folder and its sessions (bring one from the tray to the desk, or start one there). Point at a book and it turns to show its cover; tap it for your line on it and More on Goodreads. A tap on the shelf, `B`, or "The shelf" in your menu opens it up close, where "Add a book" puts one up (by its ISBN, which fills in the title, the author and the cover from Open Library, or typed in) and "Add a project" one from your folders. From a terminal: `wohn shelf add <folder>`, `wohn shelf book add <ISBN or title>`, and `rm` for either.
- **The sofa.** Along the back wall, behind you. Tap it (or press `S`) to sit on it; again to lie down, on your back with your head on the pillow. Press `R` (or tap one of your books, from the sofa) to read a book from your shelf: you walk over, take it down and read it on the sofa; `Esc` puts it back. A tap on the chair, or `Esc`, takes you back to the desk. The view looks over your shoulder from up by the wall, so the desk and its blocks stay in sight.
- **Dress the room.** Press `D`: every part that can change wears a small mark. Point at one and pick what it should be (the wood, the walls, the floor, the desk, the chair, a desk lamp and a floor lamp and their light, the season outside, a plant, the picture, the name plate, the clock, the sofa), or take one of seven ready-made looks along the foot.

## Run it

You need:

- [Bun](https://bun.sh) 1.4 or later (the version is pinned in `mise.toml`), Node 22 or later (Vite builds the page with it), and git.
- [Claude Code](https://claude.com/claude-code), signed in and run once, so its first-run questions are behind you. The room's agent runs on it by default.
- Optionally, [Codex](https://github.com/openai/codex) or [Pi](https://pi.dev), for sessions on them or for the room's agent (see Agents below).

Wohn has been built and used on macOS. Other systems may work, but haven't been tried.

```sh
git clone https://github.com/funclosure/wohn.git
cd wohn
bun install
bun run start        # builds the page and serves it at http://localhost:5180
```

Open http://localhost:5180. On first start Wohn makes your room's folder, `~/.wohn`, and starts its main session there in the background. If Claude Code hasn't trusted that folder yet, a slip in the room asks you (Yes or No). Once it's started, the main session says hello and what you can ask it for.

To have it as an app, in its own window with its own icon: in Safari, File › Add to Dock; in Chrome, the install button in the address bar (or ⋮ › Cast, save and share › Install page as app); on an iPhone, Share › Add to Home Screen. It still needs Wohn's server running, so it's the same room as in the browser.

New to it? [docs/first-run.md](docs/first-run.md) walks through the first hour: the room's folder, your first agent, and how to tell the room what you'd change.

## Agents

Wohn shows sessions from three coding agents side by side. Each is found from its own CLI; Wohn installs nothing and never signs you in.

| Agent | What it needs | What you get |
|---|---|---|
| **Claude Code** | `claude` on your PATH, signed in | Every session, background (`claude --bg`) or in a terminal. Background ones get a live terminal, pictures, and their questions answered from the room. |
| **Codex** | `codex` on your PATH (`npm i -g @openai/codex` or `brew install --cask codex`), signed in with `codex login`. Checked with 0.178. | Sessions Wohn starts, through Codex's app-server (its daemon if one runs, else one of Wohn's own that ends when nothing needs it). Their approvals come up as slips. Sessions you run in a terminal show read only. |
| **Pi** | `pi` on your PATH (`npm i -g @earendil-works/pi-coding-agent`), with a model set up in Pi. Checked with 1.10. | Sessions Wohn starts, each behind a small relay so they outlive a restart of the server. |

- **Start a session on one:** `wohn new <name> [folder] --agent codex` (or `--agent pi`), or ask the room's agent.
- **Switch the room's agent:** `wohn setup agent codex` (or `pi`, or `claude`). It carries on from its memory (`~/.wohn/memory`) and a handover note the room writes at each switch. If a switch needs your say first (Pi on a Claude Pro/Max login, for one), Wohn shows the warning and waits for `--yes`.
- **`docs/48-agents.md`** is the record of how each is wired, and what was checked.

## Your room

Wohn's repo holds what the room can do. Your room is yours, and it lives in `~/.wohn`, never in the repo. Updating Wohn (`git pull`, then `bun run start` again) leaves your room as it is.

- **`~/.wohn` is a git repository.** Every change you or the main session make is a commit with a plain message ("Look: Cabin", "Part: cat added"). `wohn history` lists them and `wohn undo` takes the last one back. You can also edit the files by hand: Wohn sees the edit and commits it.
- **`room.json`** holds how the room is dressed, your name and look, the motto and the city. It also holds the room itself (its size, its windows, where the board, whiteboard, shelf and door stand) and your setup (where the board's cards come from, your own keys).
- **`rules.md`** is how you work with the main session: who you are, how you like to be asked, what the board shows, which sessions do what. Wohn adds it to the end of the main session's brief every time that session starts, and where the two differ, yours wins. A new room starts it with headings to fill in.
- **`parts/`** holds furniture and things of your own, each a small file of three.js code (`docs/29-writing-a-part.md`). Ask the main session to "make the sofa leather" and it copies Wohn's sofa into `parts/sofa.ts` and changes it there. Ask for "a cat on the windowsill" and it writes `parts/cat.ts`.
- **The board** shows what you choose: a Linear project, GitHub issues, a `board.md` in this folder, or nothing (`wohn setup board …`).
- **`shelf.json` and `books.json`** hold your shelf.

The main session's own brief (`~/.wohn/main/CLAUDE.md`) is written by Wohn on every start. Don't edit it there; your rules go in `rules.md`.

For development, run `bun run server -- --dev` (the API only) and `bun run web` (Vite with hot reload on port 5173). `bun run typecheck` checks both halves.

## The `wohn` command

`bin/wohn` looks at the room and changes it from a terminal. The main session uses it, and so can you. Every change shows in the room straight away.

```sh
wohn ls                       # the sessions, their state and where they sit
wohn view                     # what the open page is looking at
wohn place <session> [x z]    # put a session on the desk
wohn tray <session>           # back to the tray
wohn say <session> <text>     # talk to a session
wohn doing <text>             # a line over the main session's block: what it's doing
wohn new <name> [folder]      # start a background session
wohn room city Kyoto          # the city whose sun lights the room
wohn dress look cabin         # dress the room (alone: every part's choices)
wohn show <link or file>      # put a slip in front of you
wohn note <text>              # a sticky note on the whiteboard
wohn draw arrow <from> <to>   # draw between notes
wohn board                    # pin cards on the kanban (JSON on stdin)
wohn setup                    # where the board's cards come from, your keys
wohn setup name <name>        # what the room's agent is called (it carries on under it, the same conversation)
wohn rename <session> <name>  # a working session's name (the same: it carries on under it once its turn is over)
wohn block <session> [#rrggbb] [mark]   # its block's colour and screen (a letter or two, or an emoji); own for Wohn's own
wohn history · wohn undo      # your room's changes, and taking the last one back
wohn parts · wohn own sofa    # your own parts; make a built-in piece yours to change
wohn room shape width 5       # the room itself: its size, windows, where things stand
wohn page · wohn see <thing>  # a page no one's at, and a picture of a part or thing in it
```

Run `wohn` with no arguments for the full list.

## How it's made

- **The page:** TypeScript, [three.js](https://threejs.org) and [xterm.js](https://xtermjs.org), built with Vite.
- **The server:** Bun's built-ins only. It finds your sessions through each agent's own CLI (`claude agents`, Codex's app-server, Pi's sessions), attaches to background sessions, and keeps your room in `~/.wohn` (see Your room).
- **Where it comes from:** the look and much of the feel come from Wayside, a small 3D coffee shop by the same author.
- **City data:** cities from [GeoNames](https://www.geonames.org/) (CC BY 4.0); the globe's map from [Natural Earth](https://www.naturalearthdata.com/).
- **The record:** `docs/` keeps each decision and study, numbered, from the first sketch on.

## Licence

[MIT](LICENSE).
