# 37 · Each session's status line, in the room (FUN-219)

2026-12-14. The person: "right, i want to reuse that rules and rebuild it for the sessions, so that we can utilize the
statusline", and of the window's header, "and it can show here".

Their `statusLine` (in ~/.claude/settings.json) is a shell command. Claude Code pipes it a JSON and draws what it prints
under the prompt: the model, a ten-cell bar of the context with its percentage (green, amber from 50%, red from 80%),
and the git branch, or the short hash. A background session never draws it, and the room never saw it.

## How the room makes it (`server/statusline.ts`)

- For each session, Wohn builds the JSON Claude Code would give the command, from the session's transcript. The last
  reply's model gives `model.id` and `display_name` ("Opus 5.5"). Its usage (input + cache read + cache made) gives
  `context_window.used_percentage`. The JSON also carries `session_id`, `cwd`, `workspace.current_dir` and
  `transcript_path`.
- The percentage is of the model's whole context window, as Claude Code's own status line shows it (checked against
  wayside-55's terminal: 473,899 tokens on Opus 5.5 read 47%). The 5.x models and Opus 4.6 to 4.8 have 1M; the rest have
  200K, unless `[1m]` is chosen. The transcript doesn't record the window, so the sizes come from the docs
  (code.claude.com model-config, December 2026). The docs also say the percentage is taken against the auto-compact
  window (about 400K); that's what the first build did, and it read 100% where the terminal read 47%.
- Wohn runs their command on that JSON, with a 4 s timeout, one at a time. It runs only when a session's transcript
  changed, and at most every 8 s for a busy one. Wohn keeps the first line it printed: the ANSI colours are read into
  data (`segs: {t, c, b}`), and the level comes from the colours it chose (red or amber). When they change their command,
  the room follows.
- `rate_limits` is left out of the JSON, so their command's rate-limit file isn't written by the room.
- With no command, or one that fails, Wohn's own does the same three things (`own: true`).
- Their settings.json is only read.

## Where it shows

- **A session's window header**, the second line: "Sonnet 5.5 · ▮▮▮▮▮▮ 61% · scratch · background". The folder shows
  by its last name, with the whole path on hover, and is left out when the branch already ends with it (a worktree).
- **The chat card at the bottom right**, under the name of whom you talk to.
- **The block's hover card.**
- **On the desk**, at amber or red only: a thin gauge along the foot of the block's screen.
- **`wohn ls`** (the line without colours, `!` amber, `!!` red) and **`wohn look`** (`statusline` in the room's JSON).

The bar's █ ░ are drawn as cells, not left to the font (some fonts show them as boxes). The same goes for any run of
them in a bubble or the chat card.

## Alongside it (FUN-218, after the person)

- **The talk bar** shows the block of whom you talk to before its name: "<their name> → [block] Wohn".
- **The chat card's header** has its block in its colour, the name and state on one line, and the status line under
  them.
- **The chat card fades** after 45 s with nothing new, as the bubbles do. Something said, a hover, turning the talk bar
  or opening it to type brings it back.
