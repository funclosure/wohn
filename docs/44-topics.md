# 44 · Topics, step 1: the structure (FUN-228)

2026-12-15. The person wants topics in Wohn as an earlier hub app has them: the threads of work they and the room carry (a post to
write, a bug to chase, a choice they owe a session), each saying who it waits on and what comes next. They want Wohn
standalone, so the room keeps its own; nothing reads the hub's files.

Step 1 is the structure, with no UI yet.

## A file each

`~/.wohn/topics/<id>.md`, kept in the room's git. The id is a slug of the title (`social-post`, then `social-post-2`).

```
---
title: Social post
project: Docs Site
session: docs-site
waiting: you            # you (the person) | session (its session) | wohn (the main session)
next: the person picks one of the three drafts
state: open             # open | done
opened: 2026-12-15T11:40
updated: 2026-12-15T12:05
---

- 2026-12-15 11:40 · opened, with docs-site
- 2026-12-15 12:05 · three drafts in docs/social.md
```

- **The body** is a dated log, newest last. Each command adds its line, so the log says when the topic began to wait
  on them and when its next step changed.
- **The project** is named as the room knows it: its shelf plate, a session's project (FUN-225) or an earlier topic's,
  matched loosely (`docs-site`, `docs site` → Docs Site). Otherwise it's kept as given.
- **Each change is its own commit,** in plain words ("Topic: Docs Site · Social post waits on you"). The
  command returns only once it's kept, so changes made one after another don't fold into one commit. A hand edit
  of a topic file is kept too, as "Topics edited", as the room's other files are.

## The commands

`wohn topic new <project> <title> [--session s]` · `ls [--project p] [--all]` (`wohn topics` too) · `show <id>` ·
`next <id> <text>` · `log <id> <text>` · `wait <id> you|session|wohn` · `session <id> <s>` · `done <id>` ·
`open <id>` (back from done).

`wohn look` (the room's JSON) carries the open topics, newest change first, under `topics`, and the page gets them
the same way for step 2. Wohn's brief lists the commands, with one line on when to open one: work that will outlive
the conversation, or waits on someone.

Code: `server/topics.ts` (the files), `/api/topics` and `/api/topic` in `server/main.ts`, `bin/wohn topic`.

## Step 2: where they could show (2026-12-15)

A page of lettered options at `/try/topics/` (copy in `prototype/03-topics/`), with the room's real topics read
live. Wohn added a panel to it for picking and copying an answer.

## Step 3: in the room (2026-12-15)

The person's picks, through Wohn: shelf card **B**, block **B**, window **B** ("we might need to adjust the UI": a first
pass), waits-on-you **2** (the spike), and talking **C** ("right, # is good, and I can still ask inline"). On ⌘K
they said "oh, we can think about if ⌘K can do, it's interesting entry point", so ⌘K lists topics too.

- **A project's card**, on the shelf or not on it (the FUN-225 card), says "What's going on". Each open topic shows
  with who it waits on and what's next, and its session sits under it. Sessions with no topic follow under "No
  topic". A project with no open topic lists its sessions as before.
- **A block's hover card** shows its topic, who it waits on, and what's next. It also shows any question the session
  asked with `wohn ask` (docs/45).
- **A session's window** has a strip under its head with the topic, who it waits on, what's next, and "Log ▾",
  which shows its last lines (`/api/topic?id=`). Tapping the title aims the talk bar at it.
- **The spike of notes** (`scene/spike.ts`) stands on the desk with a note on it for each topic that waits on you,
  up to eight. It takes the first clear spot from a list round the desk's edge, clear of the blocks, lamp, keyboard
  and tray, and keeps it while it stays clear. Blocks set down keep clear of it. Tapping it opens a card listing what
  waits on you, then what's in the works. A tap on a topic aims the talk bar at it; "Open <session> ›" opens that
  session's window, with the strip.
- **⌘K** lists the open topics above the sessions, those waiting on you first, found by title, project or session.
  ↵ opens the topic's session window, and "Talk" aims the talk bar at it.
- **# in the talk bar** lists your open topics as you type. ↵ or Tab aims at the one picked, so the bar reads
  "→ My App · App Store screenshots", with "goes to my-app · added to the topic's log" under it.
  Backspace on an empty line goes back to the session. Typing without # works as before.
- **Talking to a topic:** what you say goes to its session (to the main session for a topic with none), led by a line
  `[Topic: App Store screenshots (app-store-screenshots), My App]`. The topic's log gets `<their name> to
  my-app: "…"`, committed as its other changes are (`/api/say` with `topic`).

A topic's session is matched by name. A topic's project is matched to a session's project or a shelf plate, by
name, ignoring case and punctuation.

Tried on the test room (5190) with three topics: the spike with two notes and its card; the hover card; the strip
and its log; ⌘K; # then Enter, then a line. The session got it with the topic named and answered, and the log line
landed. Also a shelf card, with a topic held by Wohn ("no session: Wohn holds it").

### The spike moved by hand (2026-12-15)

The person: "can I move it around?" Press and hold it, as a block, and it lifts and follows you over the desk. Let go and
it settles clear of the blocks, the lamp and the keyboard, and stays there: `room.spike` in world.json, committed as
"Spike moved". Esc while holding it puts it back. From a terminal: `wohn room spike <x> <z>`, or `wohn room spike
auto` to let it pick again.

## Closing one from the room (FUN-252, 2026-12-16)

The person: "how to archive the topic". Closing was `wohn topic done` only; now it's in the room too.
- **Close** sits at the end of a topic wherever the room shows one: the window's topic strip, after Log; each row of
  the spike's card and of a project's card; each topic in ⌘K, after Talk. It asks first in its place ("Close this
  topic?"), as going back to the tray does.
- A closed topic leaves the lists. Its file and log stay in `~/.wohn/topics`. Its log says who closed it and when
  (`done: closed by you, in the room`, or by a session's name when a session ran `wohn topic done`). The change is its
  own commit in the room's git, as every topic change is.
- ⌘K finds closed topics as you type, under **Closed** after the sessions, with their project and when they closed.
  Reopen (or ↵, or a tap) opens one again, and its log says so. With nothing typed, ⌘K doesn't list them, so they
  don't crowd it.
- Not built: the lifecycle proposed on 12-15 (sessions keeping their topic up to date, closing agreed by both sides, a
  weekly sweep). Each part is the person's call.

## References while typing: # a topic, @ a session (FUN-251, design, 2026-12-16)

The person: "how can I use # to auto complete and reference the topic? also, I should be able to use @ to reference peer
session as well (no necessary to message them but referencing them)".

**Aiming and referring, side by side in the talk bar.** One rule, by where you type it:
- `#` or `@` as the **first character** of the talk bar **aims** it, as now. `#` aims at a topic: the line goes to its
  session and into its log. `@` aims at another session.
- `#` or `@` **anywhere else**, in the talk bar or a window's composer, **refers**. A list opens at the caret, and
  picking one writes its name into your text. Nothing is sent to what you refer to.
- To start a line with a reference (not an aim), type a word first. The aim list says so in its last line: "↵ talks
  about it · a word first, and # only mentions one". A window's composer has no aiming, so there `#` and `@` always
  refer, even as the first character.
Why: aiming stays where the person's fingers know it, and it needs no new key or mode. The cost is the rare line that
starts with a reference, and the list's own hint covers it.

**What's written.** Picking puts the name in the text as it reads: `#Social media post`, `@docs-site`,
`@Story/full visualization redesign`. Most session names have spaces, so a short id would be unreadable, and quotes or
brackets would be noise. The room finds the longest known name after a `#` or `@` (a topic's title or id, open or
closed; a session's name, or a name it had), so the words that follow aren't taken for part of it. A `#` or `@` that
names nothing stays plain text (an email address, "#1"). It's text, not a chip, while you type. The textarea can't
hold chips, and a plain token survives drafts, paste and undo. The chip is shown once it's sent.

**What goes with it.** The room (`/api/say`, so every way in gets it) adds a block at the end of the message, after
your words, a line per reference:
`[Wohn: what the person referred to above, for context. Nothing was sent to them; read them yourself if it helps]`
(worded to stand on its own: a session Wohn didn't start has no brief to explain it)
- a topic: its title, id, project, who it waits on, its session, what's next, its file, and `wohn topic show <id>`;
- a session: its name, agent, folder, state, and `wohn said "<name>"` to read it, `wohn say "<name>" …` to write.
The brief tells every session what such a block is: context to read on its own if it helps, never a request to
message them.

**In the chat.** Your line is shown without the block. Each reference in it is a chip: a topic's opens its session's
window (or aims the talk bar at it, with no session), and a session's opens its window.

**Not now:** a highlight of references in the field while typing. That's a later polish if the person wants it.

**As built** (`server/refs.ts`, `web/src/ui/mention.ts`, 2026-12-16): as designed above. Also: the list shows closed topics
after the open ones, marked "closed"; a queued line and the history card leave the block out too. Checked in a test
page with the room's agent on Pi and the stand-in model (e23, 11/11): # and @ in a window's composer (↵ and ⇥ pick,
"#1" and "a@b.c" stay text), the block as the session got it, the chips in the chat (a topic's chip with no session
running aims the talk bar), and in the talk bar, # first aims (with its hint) while # later names one.

## A topic tapped in a session's window stays there (FUN-266, 2026-12-17)

The person: "when I click the topic in full screen, it jump back out to scene, while, should it?" Tapping a topic
("Talk about it") closed the window and aimed the room's talk bar at it, though its session was the very thread open.
Now, in a window (full screen or not), the topic goes over that window's line, "About <its title> · added to its log",
the line focused: what you send goes to this session about it and into the topic's log, as the talk bar's does (`topic`
on `/api/say`). × takes it off; it's off once the window turns to another session. Another session's topic, tapped from
a window (⌘K's Talk, a topic chip in the chat), switches the window to that thread, "← the one you were in" with it,
and puts the topic over its line there. Outside a window, and for a topic with no session, it aims the talk bar as
before (`aimAtTopic`, talk.ts).
