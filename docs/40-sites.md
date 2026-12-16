# 40 · The sites a session hosts (FUN-222)

2026-12-14. The person: "the hosted site should be accesible from here", as an earlier hub app had it. A session's game is at
https://<machine>.<tailnet>.ts.net:8137, and its window had no way to it.

## Found, not configured (`server/sites.ts`)

Once a minute, in the background, the server works out which folder each site runs from:
- **The tailnet:** `tailscale serve status --json` maps each https port to a local port (443→8787 a hub app, 7443→5173
  Wayside's dev server, 8137 the game, 8444→5180 Wohn itself, and so on).
- **Each local port:** `lsof` gives the process listening on it, and that process's working folder.
- **Pages on this Mac only:** a port not on the tailnet counts too if a GET of `/` answers with HTML. Ports from 49152
  up don't count, nor do Claude Code's own ports, nor an inspector.
- **Whose site it is:** a session, or a shelf project, owns a site when one folder is inside the other. That covers a
  server run from the project's `app/`, or a session in one of the project's worktrees. Both folders must be at least
  three levels under home, so a session in `~/Workspace` doesn't take every site.
- **Order:** the tailnet's address comes first. A localhost one shows only when the page itself is opened on this Mac.

The whole check takes about 0.15 s. Found today: the game :8137, wayside :7443, an app (and its ios folder)
:9443, the hub app :443, wohn :8444, another page on localhost:5174.

## Where it shows

- **The window's head:** "↗ my-mac:8137" on its status line, right after the person's own line. It opens in a new tab.
- **The hover card:** the same words in its foot. The card follows the pointer, so it only says it; it isn't a link.
- **The shelf plate's card:** "Open the site ↗" on its own line under what it is.
- **A site hosted elsewhere:** give the item a `site` in `~/.wohn/shelf.json`
  (`{"name": "…", "folder": "…", "site": "https://…"}`). It comes first.

## The stray tooltip

The tooltip "wayside-55 /Users/me/Workspace/Projects/wayside" over another session's window head wasn't the head's.
The head's own titles say "Rename it" and the folder with `~`. It was a row in the full window's session list, whose
title was `name\npath`.
- That list was made again on every refresh, every few seconds, with rows replaced under the pointer. A row's tooltip
  could be left hanging over the head.
- Now the list is made again only when something in it changed.
- The path is the tooltip of the row's own folder line only, not of the whole row.
