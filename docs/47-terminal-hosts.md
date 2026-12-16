# 47 · The terminal a session runs in: Rex, Herdr, or none (FUN-242)

The person, 2026-12-16: "can Wohn also work with Herdr (instead of Rex) — I'm thinking herdr still popular, and have more users".

## What Wohn needs from a terminal app

Only for an interactive session waiting on a dialog: find the pane whose program is the session, read its screen, press
keys, type words (FUN-162). Everything else (the conversation, messages through the session's socket, the list) works the
same in any terminal, or none.

## How it's built

- `server/hosts.ts`: one adapter per app, each giving a `Pane` (`read`, `key`, `text`).
  - **Rex**: its `rex` CLI with `--autostart=false` (`block call … process`, `capture`, `send-key`, `send`).
  - **Herdr** (0.9.5): `herdr [--session S] pane process-info | read --source visible | send-keys | send-text`. Its
    control commands answer `server_not_running` and never start a server, so nothing extra is needed there. Key names:
    Herdr says `esc`; digits go as text.
- **Which app**: read from the session's process environment (`ps -E`, once per process, with the one-shot check):
  `HERDR_PANE_ID` + `HERDR_SESSION` (+ `HERDR_BIN_PATH`), or `REX_BLOCK`. Herdr wins when both are there (a Herdr server
  started from a Rex pane passes Rex's variables on). The pane named is then checked against the app (its foreground pid
  must be the session's); if it moved, that app's panes are looked through, at most every 20 s.
- A session with neither: Rex's blocks are looked through as before (throttled), else it's unreachable and its dialogs
  are answered where it runs. Its label comes from `TERM_PROGRAM` (Ghostty, Terminal, VS Code, tmux…), else "Terminal".
- Rex sessions are now found straight from `REX_BLOCK`, without walking every Rex session's blocks.
- The room gives each interactive session `host`; `ask.reach` is `"pane"` (was `"rex"`). The list's tag and every
  "runs in a Rex pane" read the host: "a Herdr pane", "a Ghostty pane", "a terminal".

## Tested (2026-12-16)

A throwaway Herdr session (`herdr --session wohntest server`, a scratch folder, a test config dir) with `claude` in a
pane, on the test room (5190): listed as Herdr, `reach: "pane"`; an AskUserQuestion read through Herdr and answered
"Blue" by pick, then "Green" by "Type something else" + text. The pane was closed and the Herdr session stopped and
deleted after. Live room (read only): 21 interactive sessions found as Rex, one Rex pane read by its `REX_BLOCK`.
