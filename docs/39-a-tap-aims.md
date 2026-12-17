# 39 · A tap on a block aims your talk, never opens a window (FUN-221)

2026-12-14. The person: "when I tap on the session, it should not show the popup window directly, instead, should be like
when I'm typing, so if I wasn't in `/` mode, shoud enter the mode, and we shuold have a hint say "tab ->| to open the
session" or something", and then: "so in this case, when I'm tapping the session device, there is no surprise of it's
open chat ui or popup".

- **A tap on a block always does one thing, in every state:** it opens your tag (`/`) if it isn't open, turns it to that
  block ("<their name> → [W] wayside-55"), and puts the caret in it. A window that was open closes first.
  `aimAt` in `web/src/ui/talk.ts`, called from `letGo` in `web/src/main.ts`.
- **Under the tag, a quiet hint:** "Tab ⇥ to open the session". Tab opens the window of the one you're talking to.
  - It's the same opener as the chat card's "Read all · Tab": one waiting for you opens where it waits, anything else
    opens its whole conversation. So the two Tabs are one, with no clash.
  - On a touch screen the hint reads "Open the session ›", and a tap on it opens the window. A tap on the hint works with
    a mouse too.
- No double tap: no tap opens a window. Tab, the hint, ⌘K, and the card's Read all do.
- Holding a block to pick it up now works while you're talking too. Before, a tap could leave you in `/` with no way to
  move a block until Esc.

## Back to your tag (same day)

The person: "when I enter with tab, and ESC out, I want to see the typing mode, can we try".

- A window opened from your tag, with Tab or the hint, goes back to your tag when it closes. That's Esc or its ×. The tag
  is turned to the same session, keeps what you'd typed, and has the caret in it. `back` in `openSession`
  (`web/src/ui/window.ts`) runs in `closeWindow`.
- Windows opened any other way close to the room, as before: F, ⌘K, the chat card's Read all, the tray.

## Esc goes back to Wohn (same day)

The person: "when I'm pressing ESC from this state, Im thinking if we don't need to back to Wohn, or what you think, wohn is
like the default when I didn't specify".

- One Esc leaves `/`. It used to take two: one to step back to Wohn, then one to leave.
- On leaving, whom you talk to goes back to the main session, so a plain `/` always starts with Wohn. Only a tap on a
  block, or @, aims elsewhere.
- **The exception:** if what you wrote waits unsent (words, a longer message, pictures, a card), it stays with the one
  it was for. The next `/` shows "→ my-app" and the draft, so half a message never goes to the wrong one.
  Once it's sent or emptied, the next leave goes back to Wohn.
- Stepping into a window with Tab or the hint isn't leaving: you come back to the same one (`endSay(false, keep)`).

## A tap on the chat card while typing (same day)

The person: "somehow tapping here shows Wohn". They were talking to another session and tapped the chat card's header.

- **The cause:** a press on the card took the focus from the tag. The tag's blur handler ended `/`, and the reset above
  aimed the talk back at Wohn. Nothing fell through to the room: the card isn't over the canvas.
- **Now, while typing:**
  - A press anywhere on the card keeps the focus in the tag.
  - A tap on its header, or on one of its lines, opens that session's window as Tab does, and closing it brings you
    back to typing at it.
  - Out of `/`, the card opens the window as before.
- One cost: while typing, a drag across the card no longer selects text.

## The card stuck on another session (same day)

The person: "why I cannot cancel the selection", then "with ESC". They were out of `/`, yet the chat card still showed
my-app, and Esc did nothing.

- **The cause:** leaving `/` with a draft keeps the draft's target, by design, so your next `/` goes back to it. The
  card followed that target even outside `/`, so it looked chosen and nothing would clear it.
- **Now:**
  - Out of `/`, the card always shows the main session's. The draft keeps its own "→ name", and the next `/` shows it.
  - While you type, the card shows whom you talk to, as before.
  - A quiet × on the card puts it away until something new is said, you turn to another, or you open `/` again. It's
    hidden while you type.
  - Esc with nothing else open puts the card away too. The Esc that ends `/` only ends `/`, so leaving takes one Esc
    and putting the card away a second.

## The caret in the message box when a window opens (FUN-261, 2026-12-17)

The person: "when I enter the full conversation view with tab, the input field is not focused?" Until now, a window
opened with nothing focused, so its keys (F, [ and ]) were free until you pressed Enter to write. Now a window that
opens on its conversation puts the caret in the message box, by every way in: Tab from your tag, ⌘K, a click, a
session down the side, and F. Esc there closes the window and goes back to your tag, as before. The cost is that F, [
and ] type in the box while it has the caret: click outside it first. ⌥↑/↓ still steps between sessions from anywhere.
On a touch screen it isn't focused, so the keyboard doesn't come up over the conversation each time.
