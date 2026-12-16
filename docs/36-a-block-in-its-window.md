# 36 · A session's block in its window, and its own name and look (FUN-218)

2026-12-14. The person (via Wohn): "when I'm seeing this conversation, I want to see the device representation as well, so
that mentally, I know which is which, and potentially I can rename and customize it there"; then, for the chat card at
the bottom right: "we can have the selected target, and you as default showing here, so that I know who I'm talking to".

## What it does

- **Its block, small** (`web/src/ui/miniblock.ts`): the felt colour, the white screen with its mark (or the spark for
  the room's agent), the light on top (off, warm when working, amber when it needs you). It sits in three places:
  - the window's header, in place of the grey dot;
  - beside each of its replies, with its own name instead of "Claude";
  - at the top of the chat card at the bottom right, with the name and state of whoever the talk bar is talking to
    (Wohn unless it's turned to another), following the talk bar.
- **Its look:** a tap on the block in the header opens a small card (`web/src/ui/lookcard.ts`) with Wohn's palette, any
  colour, and its screen (a letter or two, or an emoji), plus "Wohn's own" to go back. The desk block changes at once.
- **Its name:** a tap on the name in the header edits it in place; Enter keeps it, Esc puts it back. For a working
  (background) session it carries on under the new name once its turn is over, the same conversation, the way the room's
  agent does (doc 35). Renaming the room's agent here goes through that same path. A Rex pane is renamed there, with
  `/rename`.

One module, `web/src/scene/look.ts`, holds the colour and mark rules, so the desk block and the small one always match.

## Where it's kept

In `room.json`, with what else the person made (the dress, the room), so they're in the room's history, come along when
the room is moved or shared, and `wohn undo` takes them back (Wohn's follow-up, the same day). By name, not session key,
so they outlast a session's new ids:
- `blocks`: session name → `{ color?, mark? }`; the room's agent's is `main.look`. A change is committed as
  "Block: my-app plum, N" (the palette's colours by name, any other as its hex).
- `renamed`: old name → new name, committed as "Name: lk-b → tea". The old name still finds it (`wohn said <old>`), and
  a session that wakes from its old record wakes under the new name. Its block's look moves to the new name with it.
- Undoing a rename puts the session back under its old name (the same carry-on, the same conversation).

## How the rename works

`POST /api/rename {key, name}` queues it. Once the session is idle the server stops it (`claude stop`) and starts it
again with `--resume` under the new name, in the same folder; its place, look and doing line move to the new key. In
between, the room shows it as "waking…" under its new name, so its window and block don't flicker to "(ended)". An
asleep session just wakes under the new name. A session that was never spoken to has no conversation to resume, so it
starts fresh (nothing is lost).

Checked in a test room: a session told "remember teapot" was renamed from its window, came back under the new name with
a new id, kept its place and look, and answered "teapot".

## From a terminal

`wohn rename <session> <name>`, `wohn block <session> [#rrggbb | own] [mark]`. The room's agent's brief mentions both.

## The rename field (2026-12-15)

The person: "some wrong coloring here".
- **What was wrong:** the field ran the full width of the header. Its ring was the clay colour, and the name's own box
  (`overflow: hidden`) clipped the ring to a pinkish-red sliver at the right.
- **Now:**
  - the field is only as wide as the name (measured as you type), on the header's own paper;
  - its border and ring are in the lamp's amber, all round and unclipped;
  - its selection is the same amber;
  - the name's hover highlight hugs the name, and goes while you type.
- **Opening by itself:** checked opening the window with Tab, the hint and F. It never opens in rename mode by itself;
  only a click on the name does.
