# 50 · The Playground: things to try, from inside the room (FUN-262, 2026-12-17)

The person: "I want to share more tools that the user can try out … that they can see the entry point from here".
Decided with them: the things to try live outside Wohn, so a room stays clean ("those are just inspiration"). Each is
a repo of its own, listed in an index, the `playground.json` of `funclosure/wohn-playground`. Wohn knows only where the
index is. Its design, and what's in it, are in that repo (its `docs/design.md`), not here.

## Where the index comes from

`wohn setup playground <owner/name> | <git address> | <folder> | none`, kept in `room.json`'s setup. Unset, it's
`funclosure/wohn-playground`, read from GitHub (its raw `playground.json`, once an hour; the repo has to be public). A
folder is read straight from disk, which is how it's tested before anything is on GitHub. `none`: no Playground.

## The index (playground.json)

```json
{ "entries": [ { "id": "…", "name": "…", "about": "one line", "repo": "owner/name", "folder": "",
  "kind": "terminal", "run": "bin/…", "url": "http://localhost:…",
  "needs": [ { "what": "…", "tool": "nvim", "min": "1.2", "os": "darwin", "how": "brew install …", "optional": true } ] } ] }
```

- `repo`: where it's cloned from: owner/name on GitHub, a git address, or a folder. `folder`: where in it it runs
  ("" or left out: its top).
- `kind`: `terminal` plays in its session's Play tab (FUN-241); `web` runs a server there, and its page is opened from a
  slip.
- `needs`: each is checked on this Mac, never installed.
  - `tool` names a tool Wohn knows how to check: its own list (`TOOLS` in `server/playground.ts`: nvim, node, swiftc,
    swiftlint, claude, git, go and others), each with the command Wohn runs to read its version. The index never
    supplies a command (FUN-277). An older index's `check` is read for its first word only, as the tool's name.
  - A tool Wohn doesn't know shows as "not checked" (?), and doesn't stop Try.
  - A need is met when the tool answers and, with `min`, when the first x.y[.z] it prints is at least that (a bare "22"
    works too).
  - `os` is compared with the platform, and `how` is shown when a need is missing. A missing `optional` one doesn't
    stop Try.
- **Try shows what it runs first:** the card says "Try copies it and runs `<run>`", and so does `wohn playground`.

## In the room

- **On the shelf:** a row of its own, the second from the bottom, labelled "Playground" on its edge. Each thing to try
  is a plate, lighter and a little see-through until it's been tried. Taken out, its card shows what it is, what it
  needs (✓, or ✗ with how to get it), and **Try**. Once its session is there, the button is **Open it**.
- **⌘K:** a "Playground · things to try" group after the rest, for those not tried yet. ↵ takes its plate off the shelf.
- **The room's agent** knows `wohn playground` and `wohn try`. In its first-run greeting, if there are things to try, it
  says so in a line.

## What Try does (`POST /api/playground/try`, `wohn try <id> [--dir <folder>]`)

1. **Its needs, first.** One that's missing stops it, with how to get it, before anything is copied.
2. **Where things tried go:** asked the first time, with `~/Wohn/playground` ready, and kept in `state.json` (it's this
   Mac's). Each one goes in a folder of its own there, `<that folder>/<id>`.
3. **Its repo, cloned there** (`git clone --depth 1`). On a later Try it's brought up to date with `git pull --ff-only`,
   and only when nothing in it was changed; otherwise it's left as it is, and Try says so.
4. **Its run, for Play** (`room.json` `runs`, by its folder). A page gets a free port: its own, or the next one after it
   if something already uses it (an older copy of the same game, say). The run command gets `PORT=<it>`, and the slip
   opens the page at that port. A session's run is now found by its own folder first, then by its project's.
5. **A session there,** to keep the person company: it's told what's being tried and where it runs, reads its README,
   and says hello. If Claude Code hasn't trusted the folder yet, the question comes up in the room first.
6. **Its window opens on Play** once the session is in the room.
