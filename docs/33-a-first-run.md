# 33 · A first run (FUN-213, stage 6 of FUN-179)

The last stage of FUN-179 checks that a new person can own their room from start to finish. On 2026-12-14 I tested it
as that person:

- a throwaway HOME and its own Claude Code config;
- a fresh clone of the repo, then `bun install` and `bun run start`;
- then everything done by talking to the main session, never by touching the repo.

## What they did, and what happened

| They did | What happened |
|---|---|
| Started Wohn | `~/.wohn` was made: a git repo, the Study, a starter `rules.md`, `shelf.json` with Wohn on it |
| Opened the room | A slip asked to trust `~/.wohn/main` (Yes / No). They tapped Yes |
| Waited | The main session started and greeted them: who it is, what they can ask, that rules.md is theirs |
| "Dress the room as a cabin; the sofa in brown leather, a bit longer" | "Look: Cabin", "Made yours: the sofa", "Part: sofa edited". The sofa came out 2.7 m with three cushions, and `wohn parts` said it overlaps the bookshelf |
| "A cat sleeping on the windowsill; the whiteboard by the bookshelf" | "Moved: the whiteboard", "Part: cat added". Both built, and `wohn see` framed them |
| "The board as a simple list here, with two to-dos and one done" | "Board: from board.md", "Board edited". Wohn reads the file itself |
| "Take the cat back off" | "Part: cat removed" |
| `wohn undo` | "Undo: Part: cat removed", and the cat was back |
| `git pull` in the repo, then a restart | The room was untouched: the same commit, nothing pending |

## Where they had to touch the repo

Nowhere. Everything they wanted was in `~/.wohn`, through the main session or `wohn`.

## What the run found, and what was fixed

- **Trusting the main session's folder.** A new person's `~/.wohn/main` isn't trusted, and the old message sent them to
  a terminal ("run claude there once, accept, quit, and reload"). Now the room asks with the same slip `wohn new` uses
  (FUN-180), and the main session starts on Yes. Nothing else shows beside the slip. Trust is also read from
  `CLAUDE_CONFIG_DIR` when that's set.
- **No hello.** A main session starting with no conversation before now gets a first word from Wohn: greet the person,
  say what they can ask for, say that rules.md is theirs, change nothing yet.
- **Wohn's words showed as the person's.** "[Wohn] …" turns (that first word, and every note Wohn sends the main
  session) were shown in the chat under the person's name. They now show as from Wohn.
- **No rules.md.** A new room now starts one: headings to fill (who I am, how I like to work, my board, my sessions),
  each with a comment saying what goes there.
- **The builder's name.** The talk bar fell back to the builder's first name; it now falls back to "You". The name a room starts with comes
  from `$USER`. The seed of the default look is still that first name, since changing it would change the builder's own
  figure; it's never shown.
- **The shelf's +** said "Find a folder in ~/Workspace/Projects". It now names the folder it really looks in: the one
  Wohn's clone sits in.
- **README:** a "Your room" section (in both languages), what to install first, and the new commands.

## What a person needs first (now in the README)

- Bun, plus Node (Vite builds the page with it).
- git. Without it, Wohn says the room's changes aren't kept.
- Claude Code, signed in **and run once**. A brand-new Claude Code config shows its own first-run screens (the theme
  picker) before any trust question, and no app outside it can answer those.
- Chrome (or `WOHN_CHROME`) only for `wohn page`, the page no one's at.

## Not fixed

- **The trust question is answered by Wohn pressing keys on Claude Code's screen.** If Claude Code redraws that
  question differently, the slip falls back to the terminal message.
- **The cat's tail hung below the sill, and the 2.7 m sofa ran into the bookshelf.** Both were said (`wohn parts`),
  not stopped, as designed. The main session can't see a part until a page is open. It told the person so; it could
  run `wohn page` itself.
- **The whiteboard "by the bookshelf"** stood in front of the shelf's books. The layout keeps it clear of the shelf's
  case, not of the space in front of it.
- **`room.json` keeps the main session's folder as a full path,** so a room moved to another Mac would need it fixed.

## The first-start note, out of the chat (FUN-258, 2026-12-17)

A room agent with no conversation yet starts with the room's note "[Room] You've just started…" (`FIRST_WORDS`,
server/mainSession.ts). It holds the room folder's path. On Pi and Codex it showed in the chat as the person's own
bubble, because only Claude Code's reader knew that "[Room]" lines are the room's. Now one rule serves every agent
(`roomWord`, server/agents/claude/transcript.ts):
- a "[Room]" line shows as a note from "The room";
- the first-start note doesn't show at all. It's an instruction, and its answer, the greeting, is what the person sees.
