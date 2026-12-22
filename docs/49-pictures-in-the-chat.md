# 49 · Pictures in the chat

## Pictures an agent looked at, inline (FUN-256, 2026-12-17)

The person: "show images inline in the chat". When an agent reads a picture, or names one in its reply, the picture
shows in the conversation, instead of only a path you'd have to open yourself.

**What shows.**
- A tool step that read, viewed or wrote a picture (png, jpg, gif, webp) shows it as a thumbnail under its run of steps.
  That's Claude Code's Read and Write, Codex's View image, and Pi's read and write. It goes under the run, not under the
  single line, so it stays in sight when a run of more than three steps folds to one line.
- A reply that names a picture shows it under the reply. Named means: a path alone on its line (a list's mark allowed),
  in backticks, or as `![…](path)`. A path in running text, or a web address, isn't picked up.
- A tap opens it large, in the same viewer as the pictures you send.

**Which files, and why only those.** The page asks for a picture by its path (`/api/picture?path=`). The server serves
a path only if it gave it to a page in a conversation, as one of these pictures. It also has to be an image type, and a
file that's there (at most 40 MB). For a reply's path there's one more rule: it has to be under the session's folder or
the room's `pictures/`. A reply can name any path, but a tool step only names what the agent really opened. Nothing
else on the disk can be fetched by its path, and the test (`test/inline.test.ts`) checks that: another file, the same
file written another way (`a/../a/x.png`), a text file. The list is held in memory, up to the last 4,000 pictures, so
a restart forgets it until the conversation is read again.

**Where it's done.** Each agent's translator marks a tool step's picture as `file` (the path as the tool was given
it), using one shared rule (`imageOf` in `server/agents/claude/transcript.ts`). `server/inline.ts` then does the rest
for every agent at once, in `/api/said`: it makes paths absolute from the session's folder, checks them, and turns them
into `pics` URLs. The page draws them (`web/src/ui/chat/chat.ts`), and keeps the chat at its end when a picture loads
late and makes it taller.

## Dropping a picture or a video on the message box (FUN-257, 2026-12-17)

The person: "we should support dragging image or video in, at least for this area" (a session's window, full
screen). Pictures could already be dropped there, but nothing showed where a drop would land. And a file the page
didn't take, such as a video, fell through to the browser, which opened it and left the room.

- **Where:** anywhere over a session's window. The message box lights up while a file is over the window, and the
  file lands in the box wherever it's dropped. A file the page doesn't take gets a toast. Nothing dropped ever takes
  the browser away from the room.
- **Pictures:** as with the picture button.
- **Videos (mp4, mov, webm, up to 200 MB):** saved in the room's `pictures/` as soon as they're dropped
  (`POST /api/upload`). The thumbnail shows its first frame and pulses while the video goes up; Send waits for it.
  Then the thumbnail shows the video's length. The video goes in the message as one line, the same for every agent:

  `[video: <path> · 0:46 · 9.2 MB · you can't watch a video: to look at it, pull a few frames with ffmpeg (…), or open it]`

  An agent can't watch a video, so the line says how to look. The chat takes the line back out of what you said
  and shows the video there instead: its first frame, its length and size, and a tap plays it. The room serves it by
  its name from `pictures/` only, the same as a picture you sent (`/api/picture?file=`).
- **The talk bar:** pictures only, as before. A video dropped on the room with no window open gets a toast saying
  it goes in a session's window. The talk bar sends pictures with the message, so a video there would need its own
  upload step first.

## From the agents' temp folders, kept, side by side (FUN-275, 2026-12-22)

A reply listed three screenshots in backticks, under Claude Code's `/private/tmp/claude-<uid>/…/scratchpad/`, and the
chat showed only the paths. A reply's picture showed only from the session's folder or the room's pictures, and
agents save screenshots in their temp folder.

- **More places a reply's picture may come from (`server/inline.ts`):** checked by where the file really is, symlinks
  resolved first (a link in the session's folder to a file elsewhere doesn't count). Still images only, as before.
  - **Agents' temp folders:**
    - `$TMPDIR` (Codex and Pi save there);
    - the folders of Claude Code, Codex and Pi of their own in `/tmp` (`claude-<uid>/…`, `codex…`, `pi…`);
    - a background job's `~/.claude/jobs/<id>/tmp`.

    There only the person's own files: `/tmp` is shared with every user of the Mac.
  - **Tool steps:** any picture a tool step of the same conversation read or wrote, wherever it is.
- **Kept:** a picture from outside the session's folder and the room is copied when it's first shown, to
  `pictures/kept/<hash of its path>`. It still shows once its temp folder is cleaned, and is copied again when the file
  changes. The copies take 400 MB at most; the oldest go first. A test keeps them in `WOHN_KEPT`, never in a real
  room.
- **Gone:** a picture a reply names that's no longer there, and was never kept, says so quietly under the reply
  ("earlier.png: no longer there").
- **Side by side:**
  - Several pictures in one reply sit as thumbnails, in the reply's order, each with its file's name under it.
  - One alone keeps its own size, with its name.
  - A tap opens it large: ‹ › (or ← →) go to the reply's others, its name and "2 / 3" under it.
