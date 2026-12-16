# 45 · Questions that don't stop a session: `wohn ask`

2026-12-15. The person: a Wohn session that asks something stops in Claude Code's
AskUserQuestion, with the dialog on its screen, and anything they say to it lands in that dialog. They can't talk to the
session until they answer or press Esc. They like seeing the question; they want that and to keep talking, the way
an assistant session asks them through a hub app: the ask returns at once, and the answer arrives later as an ordinary message.

Plan sent the same day; their answer: **"Build, prefer only"**. Sessions are asked to prefer `wohn ask`;
AskUserQuestion isn't turned off, and stays as a fallback.

## How it works

- **Asking.** A session runs `wohn ask "Tea or coffee?" -o Tea -o Coffee` (`--multi` when several may be picked; no
  `-o` for an open question). It prints an id (`q2`) at once, and the session carries on or ends its turn.
  - The command knows which session it runs in from Claude Code's own `CLAUDE_CODE_SESSION_ID`, which is Wohn's key
    for a session (`CLAUDE_PID` as a second way); `--session <name>` asks for another one.
  - `wohn ask --done q2` takes a question back.
- **In the room.** The question shows as a slip at the bottom left, beside the slips of dialogs. Its options are
  numbered, with a line to type something else (only the line, open, for an open question). The session's block
  waits on you (amber) while it's idle, as `wohn doing --waiting` does, and it shows under "Needs you" in the tray,
  ⌘K and the window's list.
- **The answer** goes to the session as a line, like anything said to it: `Answer to your question q2 ("Tea or
  coffee?"): Coffee`. Typed in for a background session, sent as a message for one in a Rex pane, held until woken
  for one asleep. The slip goes then.
- **Kept** in `state.json` (`posed`, with the last number in `posedN`) until it's answered or taken back.

## Which sessions are told

Every session Wohn starts gets an extra instruction (`--append-system-prompt`, `ASK_NOTE` in `server/sessions.ts`):
those it starts (`wohn new`, the menu), the main session, and those it wakes or carries on. A session that's already
running gets it the next time Wohn wakes or carries it on. The note gives the full path to `bin/wohn`, which
sessions don't have on their PATH, with `WOHN_PORT=` in front when the server isn't on 5180, so a test room's
sessions ask there. Wohn's own brief lists `wohn ask` too.

Sessions Wohn didn't start (Rex panes, `claude --bg` from elsewhere) aren't told, and keep asking with the dialog.

## When a session is in a dialog anyway

Any background session in a dialog (a question, a permission prompt), Wohn's own included:

- **The window's composer** stays open. Enter asks first: "It's asking you something. Send this anyway?", with
  **Answer it** (to the question's card above) and **Skip the question and send**. Skipping presses Esc on its screen
  (the question goes unanswered; a permission prompt becomes a no), then types the line in.
- **The talk bar's hint** says "It's asking you something · Tab answers it · ⌘⏎ skips it and sends". Enter alone is
  held, with a toast saying the same.
- **The server** holds it too: `/api/say` to a background session in a dialog answers 409 unless `skip` is set.
  `wohn say <session> --skip <text>` sets it.
- A session in a Rex pane isn't held: what's said to it arrives as a message, not typed into its dialog.

## Tried (2026-12-15, the test room on 5190)

1. A new background session, asked to put a question to me, used `wohn ask` by itself (the note's command, with
   the test port) and ended its turn. The slip showed Tea, Coffee and a line. Tapping Coffee sent `Answer to your
   question q2 ("Would you like tea or coffee?"): Coffee`, and it replied "Coffee it is".
2. Told to use AskUserQuestion, it waited in the dialog. `wohn say` was held ("asking you something"); with
   `--skip` the dialog was put aside (Interrupted) and the line went in, and it answered.
3. The same through the window: Enter showed the two buttons, and Skip sent it.

Code: `server/sessions.ts` (`ASK_NOTE`, `dismiss`), `server/main.ts` (`/api/posed`, `/posed/answer`, `/posed/done`,
the guard in `/api/say`), `bin/wohn ask`, `web/src/ui/asks.ts` (the slips), `ui/chat/composer.ts` and `ui/talk.ts`
(skipping), `needsYou` in `ui/common.ts`.
