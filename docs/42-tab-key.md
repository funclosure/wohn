# Ctrl+` turns a window between its conversation and its terminal (FUN-226)

2026-12-15. The person: "how to create a way to toggle the mode with hotkey" (about the Conversation / Terminal switch in
a session's window).

- **Ctrl+`** (the key above Tab) switches the open window between Conversation and Terminal. It works from the
  message box and from inside the terminal. A capture listener on the window takes it first, and xterm's own key
  handler drops it as well, so the shell never sees the key.
- **Each side keeps its place:**
  - The conversation comes back scrolled to where you were reading, or at the bottom if you were following along.
  - The terminal stays attached while the conversation shows, so its screen, its input and its fit are as you left
    them. It closes only when the window closes or turns to another session. Before this, the terminal closed every
    time you went back to the conversation.
- **Focus:** in the terminal, the terminal gets the focus; back in the conversation, the message box does.
- **No terminal:** for a session that runs in a Rex pane, or one that isn't running, the key leaves the window alone
  and says why on its status line.
- **Shown:**
  - a tooltip on both switch buttons ("Terminal · Ctrl+` switches");
  - a "⌃`" line in the keys sheet (?).
- **Not rebindable:** `wohn setup key` rebinds single-letter room keys (F, W, E…). A Ctrl chord that has to work
  inside a terminal doesn't fit that list, so it stays fixed.

The bug I hit while building it: the conversation's scroll position was read after its pane was hidden, and a hidden
pane always reads 0. Now it's saved before the pane hides.
