# Wohn

A 3D room for your coding-agent sessions (Claude Code, Codex, Pi). Instead of a list, each session is a felt block with
its own place on a desk, so you get spatial context: where things are, what sits next to what, what is busy or waiting.
Tap one and its window opens over the room; you talk to that session there, and close it to be back at the desk. The
room has its own agent, the room's agent, that you talk to with `/`.

The name is German for dwelling (wohnen, Wohnung), close in sound to 窩; the story is in `docs/naming.md`. Licence: MIT.

If a `CLAUDE.local.md` sits next to this file, read it too: it holds notes particular to the machine you're on (it's
not in git).

## Run it

- `bun install` once, then `bun run start`: builds the page and serves it at http://localhost:5180.
- **Dev:** `bun run server -- --dev` (the API only) and `bun run web` (Vite on 5173, with hot reload).
- **A second Wohn for testing:** another port and room, `WOHN_PORT=5190 WOHN_HOME=/tmp/test-room bun run start`.
  Never test against someone's real room, and don't run a second server on a port that's in use.
- `server/*.ts` runs straight from the working tree, so keep it compiling before any restart.
- After a change to the page, `bun run build`; after one to the server, restart it. Commit before you build: each build
  is noted with the commit it went out at (`~/.wohn/builds.json`), and an open page's "New version · Reload" slip lists
  what was committed since its own build.

## Checks

- `bun run typecheck` (the page and the server), and `bun test`.
- `test/privacy.test.ts` keeps personal details out of the repo: no one's home folder, email address or tailnet host in
  any tracked file. Add `WOHN_PRIVATE_WORDS="word,word"` to forbid more on your own machine.
- Fixtures come from scratch-room sessions, scrubbed by `test/record.ts`; never from a real person's sessions.
- Visual changes: check them in a page (`wohn view`, `wohn see <thing>`, or a headless browser), not by reading code.

## Where things are

- `server/`: the Bun server. `main.ts` (the API and the room's loop), `world.ts` (the room's data), `sessions.ts` and
  `agents/` (one adapter per agent: `claude/`, `codex/`, `pi/`; `docs/48-agents.md`), `topics.ts`, `shelf.ts`, …
- `web/`: the page (TypeScript, three.js, xterm.js, Vite). `scene/` is the room, `ui/` what's laid over it, `figure/`
  the felt figures.
- `bin/wohn`: the command that looks at the room and changes it. Run it with no arguments for the list.
- `docs/`: the record. One numbered file per decision or study, so the next session can pick up where the last one
  stopped. `docs/first-run.md` is the guide for someone new.
- `prototype/`: early static mock-ups, kept as a record and not developed further.

## The room's data

A person's room lives in `~/.wohn` (or `WOHN_HOME`), never in the repo: `room.json` (committed there), `state.json`,
`rules.md` (theirs: the room's agent follows it), `parts/`, `topics/`, `memory/`. `~/.wohn` is its own git repository;
every change is a commit there. The room's agent runs in `~/.wohn/main`, and its brief there is rewritten by Wohn on
every start, so changes to it belong in `server/mainSession.ts`.

## Working rules

- Ask before adding a dependency or changing the stack; write the choice and the reasons down in `docs/`.
- Keep `docs/` as the record: a new numbered file for a new decision, or a section in the one it belongs to.
- The person decides. Wohn's own word for whoever uses it is "the person": write the brief, the docs and the UI
  for them, in plain words.
- Wohn installs nothing and signs in to nothing on anyone's behalf: agents' CLIs and logins are the person's.
- Don't read or act on another person's sessions or files beyond what Wohn shows them; test with scratch sessions.
