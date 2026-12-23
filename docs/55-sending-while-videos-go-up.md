# Send while a video is still going up (FUN-293, 2026-12-23)

The person, sending four videos to a session: "for sending video, can I press send and prepare the sending async? or
whats the best UX". Each video started going up as it was dropped, but Send stayed off until the last one was in, with
only "…" on them. His four took 19, 20, 88 and 88 seconds: a minute and a half with a finished message and a grey
button.

## What it does now

- **Send works at once.** The message moves into the conversation, below everything else, and the message box is
  empty for the next one. Each video shows a ring that fills with how much of it is up, in the box before Send too; the
  message says "Sending · 62%" (by bytes, so a big one weighs more), then "Sent".
- **Once, whole.** The session gets the message when all its videos are up, as one line each (FUN-257's
  `[video: …]`), never without one he put in.
- **Nothing waits behind it.** A line sent after it goes at once ("stop" must arrive at once), so the one on its way
  stays at the bottom until it's sent: the order on screen is the order the session got them.
- **× takes it back** into the message box: its words first, then anything typed since, and its videos, still going up.
- **A video that fails** stops only its own message: "One video didn't go up · Try again · Send without it". A
  connection that drops (a phone locked, a tunnel) isn't a failure: the message says "Waiting for the connection", and
  the video starts again by itself once the page is in view or online (once at once, then on `visibilitychange`,
  `online`, `pageshow`).
- **It belongs to the page, not the window.** In another session, or back in the room, it carries on. Its session's
  row in the full-screen list says "Sending · 38%"; its block's tag says it over its name, and for one in the tray, the
  tray's tag does ("Screens · Sending · 56%").
- **Closing or reloading** while one is on its way, or a video is going up, asks first. If the page goes anyway, its
  words and the videos already up are back in that session's message box (kept in the browser's local storage, so a
  closed tab keeps them too, until they're sent or cleared), with a line naming each video to add again.
- **Where it goes.** To the session it was sent to; if that one was woken under a new key meanwhile, to that key
  (`was`); asleep, it's held for it and it's woken, as any line to a sleeper; ended, it isn't sent and stays, for × to
  take back. Never to another session.

## How

- `web/src/ui/chat/videos.ts`: a video goes up with XMLHttpRequest, whose `upload.onprogress` says how far (fetch
  doesn't). Each has a number; its rings, wherever they show, are painted by it (`paintVid`).
- `web/src/ui/chat/outbox.ts`: the messages on their way, for the whole page. The chat draws those of its session
  (`.c-outs`, after `.c-sending`); once sent, one becomes an ordinary "Sent" line that settles when the transcript has it.
- `web/src/ui/chat/composer.ts`: Send hands a message with a video not up yet to the outbox; `putBack` brings one back
  into its box; `pagehide` keeps a copy (nothing changed, so a page the browser keeps to come back to carries on).
- `server/sessions.ts` `saveVideo`: written under `<name>.part` until it's whole, checked against its Content-Length,
  then renamed; a page that goes away half way leaves nothing that looks whole, and what's left is cleared after an hour.

## The talk bar

It takes pictures, not videos: a video dropped in the room says to open a session's window. So there, "the same" is
the block's and the tray's tag carrying on while you're in the room.

## Found on the way

Waking a sleeper was started without waiting and without a catch (`void wake(s)`), so a wake that failed was an
unhandled rejection, and Bun stopped the whole server. It did in the scratch room (a stand-in with no transcripts). Now
`wakeQuietly` says it in the log instead.

## Checked

In a scratch room, uploads slowed to 120 to 800 KB/s by Chrome's own throttling and `/api/say` caught in the browser
(stand-in sessions can't take a line), so what went, to which key and in which order was seen exactly: Send at once,
"stop" first and the video one once after it, whole; a refused video (Try again; Send without it); × back into the box;
another session open, the row, the room, the tray's tag; a reload (asked first, the words and the video that was up
back, the other named, still there a load later); a cut connection (it started again by itself); a session put to
sleep meanwhile (held for it, under its own key, and woken); at 390 px. A cut-off upload left no file, and no `.part`.
