# 51 · What the server accepts (FUN-277, 2026-12-22)

The server listens on 127.0.0.1 only, and it gives its page a lot: the room, every session's conversation, terminals
and a shell. So it answers only Wohn's own page and the tools on this Mac, and every request passes one check before
any route or WebSocket: `server/guard.ts`, called first in `server/main.ts`. A new route can't be reached without it.

## What it accepts

- **Host:** one of these, or the request is refused (403), with the host named in the server's log:
  - `localhost`, `127.0.0.1` or `[::1]` on Wohn's port;
  - in dev mode (`--dev`), also on Vite's port (`WOHN_VITE_PORT`, 5173): Vite passes the page's Host on;
  - this Mac's Tailscale serve name, for the serve ports that lead to Wohn's port only. The name is accepted with
    or without that port, in case serve passes it either way. A page another app serves on the same name, on another
    port, doesn't count.
  - hosts the person allowed: `WOHN_HOSTS` (comma-separated; `host` for any port, `host:port` for one).
- **Origin**, when a request has one, must be exactly one of them: `http://localhost:<port>` and the other loopback
  names, `https://<serve name>:<serve port>`, or a host allowed in `WOHN_HOSTS`.
- **Sec-Fetch-Site** cross-site or same-site is refused, except a plain visit: a top-level GET of the page from a link
  elsewhere (not of `/api/`).
- **WebSockets** (the room's events, the whiteboard's, a terminal, Play): the same checks. Their Origin must be the
  page's. One with no Origin comes from a tool on this Mac (a browser always sends one).
- **Methods:**
  - GET and HEAD read. Nothing changes on a GET.
  - POST changes, and its body is JSON (`content-type: application/json`): a text/plain or a form post is refused
    (415).
  - An upload (`/api/upload`) takes a video type only.
  - Any other method: 405.
  - The whiteboard's picture is written somewhere else than the room's pictures only by a POST (`{out}`).

## Tailscale serve

- **Where the names come from:** `tailscale serve status --json`, the entries whose proxy leads to `127.0.0.1` or
  `localhost` on Wohn's port.
  - It is read again once a minute, so a mapping added later works without a restart.
  - When tailscale isn't there, or doesn't answer, there are no tailnet names: closed, not open.
  - The service runs without a PATH, so the command is looked for where Homebrew and the app put it
    (`WOHN_TAILSCALE` names another).
- **Tested** with two stand-ins for serve in front of a scratch server: one keeps the Host, one rewrites it to
  `127.0.0.1:<port>`, both passing the Origin on (`test/guard.test.ts`). The page, its calls and its WebSocket work
  through both. A page from another serve port of the same name is refused.

## The Playground's needs

The index used to give a command for each need, run to check it. Now it only names a tool, and Wohn runs its own check
for the tools it knows (`docs/50-the-playground.md`). Nothing from the index runs before Try, and the card shows the
run command before Try is pressed.
