# Sending big files: in pieces, going on after a cut (FUN-315, 2026-12-24)

The person: "for the file over 250MB, can I still send as message?" A video in a message was at most 200 MB, sent in
one request, and one that stopped half way started again from nothing. The size doesn't matter to the session: it
only gets the file's path on the Mac.

## What it does now

- **Up to 4 GB a video**, in pieces of 8 MB. Each piece is read from the file as it's sent (the page holds none of
  it) and written to disk at its own place as it comes (the server holds none of it either).
- **Four pieces on their way at once.** The person's MacBook reaches the mini from another line, about 90 ms away; one
  piece after another, each would wait that long for the last. Through a stand-in line of 90 ms, a 1 GB file took 23 s
  four at a time and 55 s one at a time.
- **A cut goes on by itself.** A piece is noted once it's all there; after a dropped connection, only the pieces not
  noted are sent again (at most 8 MB each), soon while the page is in view, then less often (up to every 30 s), and
  again once the page is back in view or online. Dropping the same file again after a reload (same name, size and
  date) goes on from the pieces already there, for a day.
- **Refused before a byte is sent**, in words: "it's 5 GB: videos up to 4 GB", or "it's 3 GB, and the Mac has 21 GB
  free: sent, it would leave less than the 20 GB it keeps free".
- **The strip** says how far it is, and how long is left once that can be told (after 3 s): "Sending · 62% · about 3
  min left". Sending while it goes up works as before (docs/55).
- **What was never finished** is taken away once a day has gone by without a piece: a laptop closed overnight can still
  go on in the morning.
- **The other requests keep their limit** (210 MB, for pictures in a message): a piece is 8 MB, and the server takes
  at most 32 MB in one.

## How: the transfer apart from what the file is

The transfer knows nothing of videos or of pictures/. What a file may be, how big, and where it ends up is a kind's:
`addKind("video", …)` in `server/sessions.ts` says mp4, mov or webm, up to 4 GB, into the room's pictures/ under the
name the old way gave it. Another kind of file, into another folder, is another `addKind()`; `test/uploads.test.ts`
adds one of its own that way, with nothing in the transfer changed.

- `server/uploads.ts`: `POST /api/upload/start {kind, name, type, size}` checks it and makes `<room>/uploads/<id>`
  (with `<id>.json`, what it is and where it goes, and `<id>.have`, the pieces there); `POST /api/upload/<id>?piece=k`
  (`application/octet-stream`) writes piece k at its place; `GET /api/upload/<id>` says which pieces are there, or,
  all there, where it ended up (kept a day, for an answer lost on the way). The piece that makes it whole moves it
  where its kind said (copied if that's another disk). If the server stops between noting the last piece and the
  move, every piece is there and nothing would be sent again: it's moved when it's next asked about, or when any
  piece comes (found by Wohn, reading it). `uploads/` is not one of the room's tracked files, and new rooms
  ignore it.
- `web/src/upload.ts`: the page's side, for any kind; `web/src/ui/chat/videos.ts` sends a video as the kind "video".
- The guard (`server/guard.ts`) takes a piece only at a piece's address and only as `application/octet-stream`, a
  type a page elsewhere can't send without asking first.
- The old way, `POST /api/upload` all at once up to 200 MB, stays for a page from before this, until it's reloaded.

## Checked

- `test/uploads.test.ts`: pieces out of order; one cut half way isn't kept and is sent again; the same bytes at the
  end, in its kind's own folder; too big, not its type, no such kind, and a disk that would be left too full, each
  refused before a byte; kept while it may go on, gone after a day; all its pieces noted and the server stopped
  before the move, then made whole by the next one when asked. `test/guard.test.ts`: pieces only so.
- In a scratch room, from the page, a made-up 1 GB video through a stand-in for the line that drops every connection
  at 300 MB and again at 700 MB: the same SHA-256 at the end, each time.
  - With no delay: 25 s; the room answered within 146 ms at the slowest while it went up.
  - Through 90 ms (45 ms each way, 4 MB on the line per connection, as TCP would hold): 23 s four at once, 55 s one
    at a time.
  - The room's server: 79 MB before the first, at most 174 MB, 141 MB after three of them: it doesn't grow with the
    file.
  - A reload at 30%, the same file dropped again: it went on from 32%.
  - A 5 GB file: the page said "huge-5g.mp4 is too big to send: videos up to 4 GB" and asked the room nothing; the
    room, asked, says "it's 5 GB: videos up to 4 GB".
- Not over the real tailnet: through it, the only room is the person's own, where a test file would land in its
  pictures/.
