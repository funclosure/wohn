# 28 · Your room is yours, kept in git (FUN-208, stage 1 of FUN-179)

The person, 2026-12-14: "we can provide the enough affordances between the room and the person, but for interio and some
setup, they can have the most control without changing our repo". The room's folder (`~/.wohn`) becomes the person's
room, a git repository. This first stage is the folder itself. Parts as code, owning a built-in, the room's shape,
the setup and a first run come in FUN-209 to FUN-213.

## What's kept, and what isn't

- **Kept** (in git):
  - `room.json`: the interior and its setup: how it's dressed, the city, sky, door and motto, the person's figure and
    name, the main session's name, folder and whether it starts by itself.
  - `rules.md`: the main session's rules. `brief.md`, the old name, is still read when there's no `rules.md`. Wohn
    doesn't rename the person's file.
  - `books.json`, `shelf.json`, `parts/` (from stage 2), and `.gitignore`.
- **Not kept** (`.gitignore`), because it changes as they work:
  - `state.json`: where the blocks sit, the doing lines, the slips, the board's cards, the main session's last
    conversation;
  - `ink.json`, `pictures/`, `covers/`, `builds.json`, `main/`, `mocks/`, `try/`;
  - `world.json`, the old single file.

## How it works

- **Moving in:** the first time, `world.json` is read and split into `room.json` and `state.json`. `world.json` is
  left as it was. The folder becomes a repository, with one commit: "Moved in: the room as it was".
- **One change, one commit,** with a plain message: "Walls: Clay; Floor: Dark boards", "Door: closed", "Look:
  Garden", "Books: put up “The AGI Chronicles”".
  - A change the server makes commits only its own file, and each commit waits its turn. So a hand edit elsewhere is
    never swept into it, and each commit holds exactly the change it names. (Both happened in testing before this.)
  - Edits made to the files themselves (the person editing `rules.md`, the main session writing a part) are seen and
    committed after a moment's quiet: "Rules edited", "Part: sofa edited".
- **The same part picked again within 10 s** (the sofa tried in rust, then oat) is one change, with the last pick's words. Going back to where it began leaves no change at all.
- **`wohn undo`** takes back the last change not taken back yet, as a new commit ("Undo: Door: closed"), so nothing
  is lost. Saying it again goes one further back. The room reloads at once. **`wohn history [n]`** lists the changes.
- **`wohn home`** says where the room's folder is, and whether it's shared.
  - `wohn home <folder>` carries the room there (a clone of what's kept, plus where the blocks sit and the
    whiteboard) and points Wohn at it from its next start.
  - The pointer lives in `~/.wohn-home`. `WOHN_HOME`, when set, still wins.
- **Sharing** is theirs: `git remote add` and push. Wohn never pushes, and the main session is told not to.
- The commits carry the person's own git name. Without one, they're by "Wohn".

Code: `server/home.ts` (the repository, commits, the watcher, history, undo), `server/world.ts` (`room.json` and
`state.json`, `whatChanged`, the pointer), `server/mainSession.ts` (`rules.md` or `brief.md`; the main session told
about it), `bin/wohn` (`history`, `undo`, `home`).

## After wohn-main's test (the same day)

- **The shelf is kept.** It used to start from our own list of projects, written into the repo, until something
  was put up. Now, the first time, the shelf as it stands is written to `shelf.json` ("Shelf: as it was"). A new
  person's shelf starts with just Wohn itself, and its + lists the folders beside wherever Wohn lives.
- **Picks fold:** the same part picked again within 10 s folds into one commit, as above.
- **At each start:** after moving in, only what changed while Wohn wasn't running is committed ("Changed while Wohn
  was off").
