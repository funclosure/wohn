# Asks as slips, as Wayside's orders (2026-12-13)

The person's idea, relayed by Wohn's main session: when a session needs a permission answer, the ask
should come to them the way Wayside Cafe's orders come to its owner. A slip at the bottom left,
one click away. They keep the amber button and the "permission prompt · Open" bubble on the block.

## What was built

- **The slips:** one per waiting session, at the bottom left, in Wayside's ticket style:
  - an amber dot, the name, what it wants ("Bash · git push", or the question), and a button;
  - the one waiting longest on top;
  - the old "‹name› needs you" pill over your tag is gone.
- **Background sessions:** the slip opens to show the real choices, read from the session's
  screen (`server/screen.ts`, a small terminal reader).
  - A click, or keys 1–9, answers it.
  - Choices that need typing ("No, and tell Claude…", "Type something else") open the terminal.
- **Rex sessions:** the button opens the session's window. You answer in its Rex pane.

## Found by testing (Claude Code 2.1.346, in wohn-term)

- **Keys:** in the permission dialog, `1` alone picks Yes. In a single AskUserQuestion, a
  number alone picks that option.
- **A safety check:** the server re-reads the screen and presses only if the choice still has
  the label the page showed. If not, it answers 409.
- **Where a pending permission prompt comes from:** it isn't in the transcript while it waits,
  because Claude Code writes the tool call only after it runs.
  - For a background session, it comes from `~/.claude/jobs/<id>/state.json` (`needs`).
  - For an interactive session there's only "It asks to go ahead".

## Not covered

- Typing a note ("No, and tell Claude…") from the slip.
- Asks with several choices allowed, or several questions: they open the terminal.
- The phone.

## What Claude shows you, in the same stack (FUN-157, 2026-12-13)

The person, in the room: "just like the permission can shows on bttom left, can we give you the tool for presenting
something, links or something, also stacking on the bottom left, like, Linear link, or YouTube link, or a page".

- **The command:** `wohn show <link or file> [title]`. Its slip goes above the asks. The slip shows where the
  link is from (Linear, YouTube, GitHub, Claude, File, or the site's name), the title, who sent it, Open and ×.
- **Who sent it:** the server works this out from the calling session's id (`CLAUDE_CODE_SESSION_ID`). The main
  session reads as "Claude".
- **Open and ×:** Open takes the link to a new tab, and the slip goes. × puts it away unopened. Otherwise a slip
  stays; the room keeps the last twelve. `wohn unshow [id | --all]` takes slips back.
- **Files on the Mac:** the page gets one only through its slip's id, `/api/shown/file?id=…`. The path never
  reaches the page, and no other path can be asked for.
- **Not yet:** playing a YouTube video on a screen in the room, which the issue says would be lovely. For now it
  opens in a new tab.

### After the slip goes: its file, a Download, and a card in the chat (FUN-259, FUN-260, 2026-12-17)

The person, on a MacBook, looking at the room on the mini: "I cannot download". Opening a slip took it out of the
room's list, and its file's link only worked while the slip was there, so the new tab got a 404 straight away. Then:
"when we posting the slip, the one in the history should also serve as the entry as well".

- **A log of slips:** every slip also goes into `shownLog` in `state.json`, which keeps the last 300. A slip's file is
  found by its id in either list, so it stays reachable after the slip is opened or put away. It's still only by id:
  no path ever reaches the page.
- **Download:** `?download` on a file's link sends it as an attachment, by its own name. A file's slip has ↓ for it,
  next to Open, and it leaves the slip up.
- **A card in the chat:** a tool step that ran `wohn show` gets a card under its run of steps for each slip it made.
  The card shows the kind (Picture, Video, File, Linear, …), the title, who sent it, Open, and Download for a file.
  Pictures and videos get a thumbnail. Opening from the card puts the slip away too, if it's still up. Each agent
  writes its tool output differently, so the card isn't found from the output. It's matched by the session (the
  slip now records which session sent it, `by`) and by the time: the first slips that session made from just before
  the step was written. Slips from before this change have no `by`, so their steps get no card.
- **Who put a slip away:** the service log now has a line for each, from a page or from a command. Open or × on any
  page the room is open in takes the slip off every page, and a bare `wohn unshow` takes them all.

## Answering a session in a Rex pane (FUN-162, 2026-12-13)

The person, twice on 12-13 with wayside-55's questions: "how to answer from here", then "actually, I need to way to interact".
Until now a slip could only answer a background session (by `claude attach`). A session in a Rex pane said
"answer it there".

- **How:** Rex's own CLI, the way an earlier hub app drives it. It ships inside Rex's server bundle
  (`~/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex`,
  or `WOHN_REX_BIN`). Always with `--autostart=false`: starting Rex again would end every session in it.
- **Which pane:** the terminal block whose foreground program is the session's process id (`block call -b … process`).
  Found by walking `session.list` / `session.list_blocks`, at most every 20 s, and kept per pid.
- **Reading:** `rex capture -b <block> --format text`, then the same `dialogOf` as for a background session.
- **Answering:** `rex send-key -b <block> <n>`, checking first that choice n still has the label the page showed.
- **A question in parts:** each part is answered in turn in the same slip. The answer comes back with the next part
  (`next`), up to the review ("Send these answers?" with what was picked, Submit or Cancel). Two layouts are read:
  `←  ☐ A  ☐ B  ✔ Submit  →` and `Ask  A ✔   B   Submit`.
- **The cursor in a typed row** (you began typing an answer in its pane): a digit would be typed into that row. The hint
  line then says "enter to submit". Wohn first presses Up to leave the row, checks, then sends the number.
- Room asks carry `reach: "attach" | "rex"`; a slip with either can be answered. Typed answers and several picks at
  once still go to the pane.

Tested 12-13 on a throwaway Rex session (Haiku): a two-part question answered part by part, then submitted (it replied
"Coffee, Evening"). Then a single question with "ah" typed in its free-text row: Wohn left the row and picked Rain.

## "New version · Reload" (FUN-166, 2026-12-13)

The person, 12-13: "how to have you to remind me that I can refresh" (they had asked about reloading three times that day).

- A build is named by its script (`web/dist/index.html` → `assets/index-<hash>.js`). The server reads it on each poll
  (by the file's mtime) and the room carries it as `build`. A page knows its own from its script tag.
- They differ: a slip over the asks and links, with the soft note (FUN-165): "Wohn · New version", the tickets since
  this page's build, and Reload. It never reloads by itself, so it can't cut in while you type. It stays until you reload.
- What's new: each new build is noted with git HEAD (`~/.wohn/builds.json`, the last 60), and `/api/news?since=<build>`
  lists the commits after it, by their `(FUN-n)`. So **commit before you build**. A build made before its commit is
  noted at the commit before, and its own ticket shows up again in the next slip.
- Reload keeps your view: `?view=&yaw=&pitch=&zoom=&open=&tab=&full=&resumed=1`. Six seconds after the page reads them,
  they're taken back out of the address.
- Nothing shows under Vite (`bun run web`): that page has no built script.
- Tested 12-13 on a scratch server: a rebuild under an open page showed the slip, and Reload came back at the same turn.

## The slip at the foot of the full-screen list (FUN-263, 2026-12-17)

In a full-screen window the slips sit at the foot of the sessions list (FUN-248). The person, with a picture of the
trust slip there: the path broke mid-word ("wohn-pl / ayground"), the list's rows showed through the card, and the
open card covered the rows instead of the list making room. Now:
- **As wide as the list** (252px inside its 276), every slip, open or not.
- **A folder's path breaks only after a "/"** (trust.ts puts the line breaks there), and one longer than about 34
  characters is shortened in the middle, its first part and its last two kept ("~/…/Projects/wohn-playground"). The
  whole path is the title, on hover.
- **Solid:** the paper colour of day or night with a soft shadow, nothing showing through.
- **The list ends above the slips,** by their height as it is: asks.ts measures it as they open and close
  (`--asks-h`), and the list scrolls, so no row is ever under a slip.
- In a slip that narrow, the sender's name gives way before the title does.

## In full screen, each question in its own thread (FUN-264, 2026-12-17)

The person, on the slip at the foot of the sessions list: "if it's a long question, it's hard to read, and also, If
I'm already in this thread, why showing the slip there", then "can the slip take me to the session?" This replaces
the full slip cards at the foot of the full-screen list (FUN-248, FUN-263).
- **A question from the thread you're in** is at the foot of its conversation, full width, above the line you write
  in, open and ready to answer: a `wohn ask` question, and a folder to trust that this session's `wohn new` asked for
  (the room notes which session asked, `by`). A dialog the session waits on, the chat already shows there itself, so
  its slip stands aside. The slip is the same one, moved into the chat (asks.ts `placeSlips`, the chat's `#chat-dock`).
- **A question from another session** is one line in the sidebar: a dot, who, its first words, Answer. A tap anywhere
  on it goes to that session's thread, full screen, with the question at its foot. "← <the one you were in>" before
  the name takes you back, and so do ⌥← and Esc.
- **Links and files shown** are a line each there too, as they were; Open opens them.
- **A question with no thread** (a folder to trust that the room itself asked for) stays a card in the sidebar.
- **Outside full screen** the slips are as they were. A `wohn ask` slip's "Open its chat" now opens it full screen, so
  the question is there at the foot of its thread.

### A long name in that notice (FUN-269, 2026-12-17)

A session with a long name filled its notice in the full-screen sidebar: its Answer stood out past the card, over the
chat, and none of the question's words showed. The name couldn't shrink. Now the name and the words share what's left
of the button (`rowWords` in asks.ts, for a dialog, a `wohn ask` and a folder to trust alike): the words keep at least
7em, a name too long for the rest shortens with "…" (whole on hover), and in the sidebar the words go to a second line
when they don't fit beside the name. The same row in the room, 440px at most, stays one line. Measured with names of
3 to 57 characters and short and long questions, day and night: Answer inside every card.

## A picture or a video shown opens in the room (FUN-289, 2026-12-23)

The person, with a picture slip circled at the foot of the full-screen list: "I should be able to just preview it, would
be better". Four pictures shown read "Picture · <title cut to nothing> · Open" there, and Open sent each to a
new tab.

- The slip of a picture or a video shows it small (40 × 30, a video's frame with ▶) where the word "Picture" was, and the
  title gets the room. Who sent it stands aside in the narrow full-screen list and at phone width.
- A tap anywhere on the slip (or Enter on its thumbnail) opens it large in the room's viewer (`ui/chat/viewer.ts`),
  over the room or the full-screen window: its title under it, with Download and Open in a tab. A video plays there.
  ← → go through the other pictures and videos up. Esc, ×, or a tap outside closes it.
- The ones seen go once the viewer closes, as on Open before; those not reached stay. The keyboard goes back where it
  was, or to the nearest slip still up if that one went.
- The card in the chat for something shown (FUN-260) opens the same way (View). Links and other files keep Open, to a
  new tab.
- Found on the way: with a window open on its conversation, Enter anywhere jumped to the message line, even on a
  focused button, so no slip could be opened by keyboard there. Enter now stays with a focused button or link.

Checked in a scratch room with four pictures, a video and a link: on the desk view, in the full-screen list, and at
390 px; by mouse, by tap, and by keyboard (Enter, → , Esc).
