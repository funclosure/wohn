# A question answered in the chat, and no looks on a tap (2026-12-13, FUN-186, FUN-187)

## FUN-186: "why I need to answer from Terminal, not from here"

The main session asked the person with AskUserQuestion (12:24:01). They answered in
its terminal a minute later, because the chat window, the thing they had open,
told them to: its question card listed the options and offered only "Answer
in the terminal", and the composer said "Answer its question first (in the
terminal)". The room's slip, which answers with one tap, sits at the bottom
left, under the window. (The main session isn't left out of slips; a probe
session asking the same way got its slip at once.)

Now the chat's question card answers it in place, as the slip does:

- it reads the question from the session's screen (`/api/ask`) and shows its
  choices as buttons; until that's read, a single question's own options;
- a tap answers (`/api/answer`: one key, and only if that choice is still
  the one on screen); a question in parts goes on to its next part in the
  same card; a permission prompt's choices work the same way;
- what can't be tapped (several picks at once, a choice that needs typing)
  still points to its terminal, which stays a button under the choices;
- the composer now says "Answer its question above first".

Code: `web/src/ui/chat/chat.ts` (drawWait, readScreen, answer), `chat.css`.

Zen still hides the slips. While zen is on, a question rings the bell and
shows the "waiting for you" mark; a click brings the slips back.

## FUN-187: a tap on yourself opens nothing

The person: "I don't need to edit my avatar on tapping my avatar, it's a bit too
easy to mistap". Their figure fills much of the view. A tap on it now does
nothing, and the pointer doesn't change over it. "How you look" stays in
your menu (E).
