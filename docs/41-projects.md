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
