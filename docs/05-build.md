# The real build, first slice (2026-12-12)

The person, after the prototypes: "we can start the real build, and we
iterate from there, otherwise I don't know if the issue is prototype or
the actual one we need to fix". So the prototype stops here. Anything
that still feels wrong gets fixed in the real thing.

## Stack and dependencies (the person's yes, 12-12)

- **Page:** Vite, TypeScript, three.js (current), and `@xterm/xterm`
  with `@xterm/addon-fit` for the live terminal.
- **Server:** Bun, built-ins only (`Bun.serve`, `Bun.Terminal`,
  `Bun.spawn`), and one package since 2026-12-24: `opencc-js` 1.4.2, pinned, which
  turns the Chinese the speech service writes in Simplified into Traditional
  (`docs/62-speaking-to-the-room.md`, FUN-332; the person's yes, q45). Its licence:
  MIT for the code, Apache-2.0 for OpenCC's character tables.
- **Packages:** installed with Bun (`bun.lock`). The Bun version is
  pinned in `mise.toml`.

## Layout

```
server/        the local server (Bun): sessions, the world, the terminal
  main.ts      HTTP + WebSocket; in production it also serves web/dist
  sessions.ts  claude agents, transcripts, the socket, typing through attach
  world.ts     the room's data, kept in ~/.wohn/world.json
web/           the page (Vite)
  src/         scene/, ui/, api.ts, main.ts
bin/wohn       the command Claude (or you) uses to inspect and change the room
```

The room's data lives in the user's home (`~/.wohn/`), not in the repo.
Each person's room belongs to them.

## What the first slice does

1. **The room from prototype 03:**
   - the room with three windows, the back wall, and an open door
     to the living room;
   - the sun and city presets;
   - the bare desk and the lamp;
   - the felt figure;
   - first-person and second-person views, using Wayside's camera.
2. **Real sessions, all of them:**
   - Every session in `claude agents --json` is a block.
   - Sessions you haven't placed wait in the tray at the desk's edge.
     Put one on the desk from there, and drag a block to move it.
   - Places are kept in `~/.wohn/world.json`.
   - The status button shows busy, waiting or idle.
3. **Two kinds of session:**
   - **Background** (`claude --bg`): full control from Wohn.
   - **Interactive**, still running in a Rex pane: message and read
     only. These have paler felt and a cord off the desk (the person:
     "Both").
4. **The main session is Wohn's own.** If it isn't running, the server
   starts it in the background (`claude --bg -n wohn-main`) in
   `~/.wohn/main/`. A `CLAUDE.md` there tells it about the `wohn`
   command. It is the bigger, softer block.
5. **One tap opens the session's window.**
   - Terminal tab: background sessions only.
   - Conversation tab: the real transcript, with a line to send from.
6. **`/` to talk:**
   - It talks to the main session by default. Tap a block or type `@`
     to pick another; the × or Esc goes back to the main session.
   - Pictures work for background sessions.
7. **`wohn`, the command:**
   - `wohn ls`: list the sessions and where they are.
   - `wohn look`: the whole room as JSON.
   - `wohn place <session> <x> <z>`: put a session at a spot on the desk.
   - `wohn tray <session>`: send it back to the tray.
   - `wohn say <session> <text>`: talk to it.
   - `wohn new <name> [dir]`: start a background session.

   The page shows each change as it happens.

Later, not in this slice: Claude's hand, the drawer, the painting and
the motto, the phone, and the visual fixes to the talk bar noted at the
end of `04-prototypes.md`.

## First run (2026-12-12)

**Checked:**
- `wohn ls` lists all 24 sessions on this machine: 23 interactive and 1
  background (`wohn-term`), with their states.
- `wohn place` puts `wohn-term`, `wayside-55` and a third session
  on the desk, and the page moves them at once. The two interactive
  ones are paler and have a cord. The other 21 are in the tray, whose
  tag reads "Tray · 21".
- **Terminal tab:** `wohn-term` opens its live terminal.
- **Conversation tab:** `wayside-55` shows its real transcript, with a
  note that what you send arrives as a message.
- **The tray's list:** waiting and busy sessions come first; each row
  has Put on desk.
- Typecheck and build pass. The page shows no console errors.

**Not tried yet:**
- Dragging a block, or a row from the tray, with a real pointer.
- The `/` talk bar against the real server.
- Sending to an interactive session through its socket. I didn't want
  test messages landing in the person's working sessions.

**Blocked:** the main session can't start yet. Claude Code doesn't
trust `~/.wohn/main`, and the page says so. The person needs to run
`claude` in that folder once and accept.

**Choices made while building:**
- `@types/bun` was added as a dev dependency for the server's types.
  It wasn't in the list the person approved.
- The main session's folder holds `.claude/settings.json`, which
  allows the `wohn` command without asking. A background session has
  no one at its prompt to say yes.
- Pictures are saved to `~/.wohn/pictures/`. Nothing cleans them up
  yet.
- The Conversation tab shows Markdown as plain text. Rendering it is
  for later.

## The door, by a click (FUN-199, 2026-12-13)

The person: "click on the door should open/close the door". A click on the door swings it open or shut, as the menu's
"Door open" switch and `wohn room door open|closed` do, and the room keeps it (world.json). Pointed at, its wood
warms a little and the pointer says it can be clicked; a drag that starts on it still turns the view. While it stands
between the camera and you, faded to a ghost (occlude.ts), a click goes past it. The door has its own brass now, so
the warmth stays on the door. Code: `web/src/scene/room.ts` (`doorParts`, `lightDoor`), `web/src/main.ts`.
