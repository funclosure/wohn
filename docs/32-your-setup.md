# 32 · Your setup: the board's source, your keys (FUN-212, stage 5 of FUN-179)

The person's principle for FUN-179 is that the repo keeps the affordances and `~/.wohn` keeps their own interior and
setup. Stage 5 moves the setup to their side. Until now, Wohn's brief assumed a Linear project for the board, and the
keys were fixed in the code. Both are now the person's, in room.json under `"setup"`. Anything left out falls back to
Wohn's default, so a room with no setup works exactly as before.

```json
"setup": {
  "board": { "source": "file", "file": "board.md" },
  "keys": { "sofa": "x" }
}
```

## The board's source

No tracker is built in. The setup says where the cards come from, and the main session's brief says how to fill the
board for that source:

| source | what Wohn does | what the main session does |
|---|---|---|
| `posted` (default) | shows what was posted | posts whatever the person's own rules say (ours: the Linear project Wohn) |
| `linear` + `project` | shows what was posted | fetches that project with its Linear tools, posts it with `wohn board` |
| `github` + `repo` | shows what was posted | `gh issue list --repo … --json … \| wohn board` |
| `file` + `file` (default board.md) | reads the Markdown file in the room's folder itself | edits the file; a post is refused |
| `none` | no board on the wall | leaves it be; a post is refused |

- **The file:** each heading is a column and each list line is a card. `- [x]` means done, and a `[text](url)` link
  becomes the card's link. The file is kept in the room's git like the rest ("Board edited").
- **Posting:** `wohn board` takes Linear's `list_issues`, GitHub's `gh issue list --json` (open/closed; a label with
  "progress" in it makes In Progress), or plain `{id, title, status, url}`.
- **The card up close** says where the cards are from ("from Linear", "from board.md") and opens its link "in Linear"
  or "in GitHub".

## Your keys

The defaults live in `web/src/setup.ts`: F chat, W whiteboard, E menu, D dress, Z zen, S sofa, R read, P snap,
B shelf, V view. The person can give any of these actions a letter of their own. If the letter clashes with another
action's, that action keeps its default and `wohn setup` says so. The page, the menu and the ? keys list all show the
person's letters.

## How to set it

- `wohn setup` shows the board's source, the line saying how to fill it, and the keys.
- `wohn setup board linear <project> | github <owner/repo> | file [board.md] | none | posted` sets the source.
- `wohn setup key <action> [letter]` sets a key; with no letter, the action goes back to Wohn's own.
- room.json can also be edited by hand, as with the interior. It's read back, cleaned and committed.
- Each change is a commit in the room's history ("Board: from board.md", "Keys: x for sofa") and can be undone with
  `wohn undo`.

The main session's brief is written afresh when the session starts. `wohn setup` prints the new board line, so a
running session that changed the source knows it at once. The written brief also gets rewritten, ready for the next
start.

## The brief

The repo's brief no longer assumes a tracker. It says what `wohn board` takes, gives the line for this room's source,
and leaves the person's way of working to their own rules (`rules.md`, or `brief.md` until there is one).

## The board says where its cards are from, and opens it (FUN-294, 2026-12-23)

The person, with the board up close: "should have the entry point to open the web". The header said "from the main
session · 4 min ago", and nothing on it opened the tracker the cards came from; the wall shows one project, so the
tracker's own page is the way to the others.

- The name and the address come with the cards, so Wohn names no tracker: `wohn board` takes
  `{"issues": [...], "from": {"name": "...", "url": "https://..."}}` (`cleanFrom` in `web/src/setup.ts`: a name of 40
  characters at most, an address only if it's http or https). A post with `--merge` that says nothing keeps what was said.
- A board from GitHub gets its issues page, from the setup's repo or a card's link; from Linear, the workspace's page
  from a card's link. With no address, no button.
- The header: "from <name> · 4 min ago", and "Open <name> ↗" in a new tab (taller on a touch screen).
- T brings the board up close from anywhere in the room and puts it away again (not while typing, not with a
  session's window open, as F); it's in the keys (?) and can be another letter (`wohn setup key board <letter>`).
  With the board up, O opens where its cards are from.

`test/board-from.test.ts`.
