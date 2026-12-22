# 41 · A session's project (FUN-225)

2026-12-15. The person: "the current session didn't show which Project it is (it's optional but I think thinking in
projects is easier for me)". Their example was a session working in a project that isn't on the shelf.

Groundwork for topics later. The person hasn't decided where topics live, so none are built.

## Which project (`server/projects.ts`)

- **On the shelf:** the shelf project whose folder holds the session's folder (the deepest one if more than one).
- **Otherwise, its git repository:** found by walking up from the session's folder. A worktree counts as the repository
  it was made from, so my-app's `.claude/worktrees/native-spike` is My App. If that repository is
  on the shelf, it's the shelf's project.
- **Named from its folder, as a person would write it:** llm-docs-site becomes "LLM Docs Site"; short words like
  LLM, iOS-style acronyms, API and MCP are capitalised; MyApp stays MyApp. It's marked as not on the shelf.
- **None:** a folder in no repository (`~`, `~/Workspace`), and the room's own agent.
- Found once per folder and kept; the shelf is read at most once a second.

## Where it shows

- **A block's tag:** the project's small icon before the name. Under the name, quietly, the project's name, unless the
  session's name already says it: wayside-55, llm-docs-site-f2 and my-app don't repeat it;
  one called kickstart does.
- **The window's head and the chat card's:** "Project › session", with the icon. A tap on the project opens its shelf
  card. For one not on the shelf, it opens a small card offering "Put it on the shelf".
  - The window's second line leaves out the folder when it's the project's own.
- **`wohn ls`:** `{Project}` at the end of each line, or `{Project · not on the shelf}`.
- **`wohn look`:** carries `project` ({name, folder, shelf?, icon?}).

## Its icon, off the shelf too (same day)

The person, of a project off the shelf: it does have an icon.
- **Off the shelf:** a project that isn't on the shelf now gets its icon the way the shelf's are found (`folderIcon`),
  served at `/api/project/icon?folder=`. Only a folder that is some session's project is served.
- **The scorer:** it had taken one project's `reference/<template>/public/favicon/apple-touch-icon.png`, the
  icon of a template kept for reference. Pictures under reference, vendor, template, example, design, draft, docs, or
  build and dist folders now count for much less. A step deeper costs a little. Below a floor, there's no icon and the
  initial shows instead.
- **What changed, across every project on this Mac:**
  - That project: `public/favicon.svg`. Its `public/icons/<company>.svg`, a company logo, was never a
    candidate.
  - Another: `public/icon-512.png`, not the build's copy in `dist-own/`.
  - The six on the shelf are unchanged.

## From its work, when its folder is in none (FUN-274, 2026-12-22)

A session started in the home folder and working in a project showed no project: its window said only "~ · in a
Rex pane", and the person couldn't tell which project it was about. The room takes the project from its folder, and
the home folder is in none.

- **The guess (`server/workproject.ts`):** each agent's adapter gives the folders and files its session worked in,
  oldest first (`workPaths`):
  - Claude Code: each step's `cwd` in its transcript's last 1.5 MB, the files its tools read and wrote, and the
    folder a Bash command `cd`s into (`server/agents/claude/work.ts`).
  - Codex: each command's folder and where it went; each file it changed.
  - Pi: its folder for each tool call, and the paths the call names.

  Each path is taken to its project, if it's in one. The paths in no project (the home folder's 272 entries, say)
  don't count either way. Of the last 400 paths, the most recent count three times the oldest.
- **When a project wins:** at least five hits and 60% of the weight. With no clear winner, none.
- **Steady:** the one shown stays while it keeps 30% of the weight, so one look into another repository doesn't change
  it; another takes over only with the clear lead.
- **When it runs:** worked out in the room's loop every 20 s, only for sessions whose folder is in no project; the
  transcript is read again only when it has grown.
- **Showing it:** the session's `project` carries `from: "work"`, and shows wherever a project does: the window's head,
  the block's tag, the sessions list, the hover card, ⌘K, `wohn ls` ("· from its work"). In the head its name is
  underlined, dotted, as a guess. The status line names the project's folder instead of the start folder, and its
  hover says "started in ~, working in <project> (<folder>)".
- **The person's word wins:** a tap on the head's chip opens a menu:
  - the projects its work went into, most first, then the others the room knows;
  - None;
  - "As the room finds it", which takes their choice back;
  - the project's card.

  A session with no project shows "+ Project" there instead. The choice is kept per session line in `state.json`
  (`projectFor`: a folder or "none"), set with `POST /api/project {key, folder}` (null takes it back), and it wins
  over the guess.
- **Not in the room's agent's window:** its project is the room's own.
