# 35 · The room's agent has a name (FUN-217)

The person, 2026-12-14: "can we rename the wohn-main session, so that it's more personal, it's like the agent of the room,
but in the future should be the Chief of Staff as well". On what to call it: "User can name it, for me, I would just use
Wohn". Then, on the same day: "now it's also some misalignment". The same agent showed as "wohn-main" on its block,
"Claude" in the chat, and "<their name> → Claude" in the talk bar.

## What it is now

- **One name, the person's.** `room.json` → `main.name`. A new room's agent is called **Wohn** until the person says
  otherwise. Its first words ask what they'd like to call it. `wohn setup name <name>` sets the name, or the person
  can ask the agent in words.
- **Shown everywhere by that name.** Its block's tag, the chat's speaker label, "Message …", the talk bar's "→ …", the
  hover and history cards, the sessions list, slips "from …", ink "by …", ⌘K, `wohn ls`. The menu row reads "The
  room's agent", with the name and state beside it. Working sessions still speak as "Claude" in their chats, with
  their name on hover.
- **The agent is the session in its own folder** (`~/.wohn/main`), whatever its process was started as. So a rename
  keeps its block, place, chat history and doing line: the server shows the folder's session under `main.name`.
- **Renaming carries it on.** The name is saved at once (a commit: "The room's agent's name: …"). Once the agent is
  between turns (idle, its reply in), the server stops it (`claude stop`) and resumes the same conversation under the
  new name. Then `claude agents` and other sessions' ListAgents find it by that name. If the server restarts mid-way,
  or room.json is edited by hand, the next poll does the same.
- **Old names still reach it.** `main.was` keeps the last five. `wohn say <old name>`, `wohn said <old name>`, and the
  API's `key` accept them.
- **The room's own notes** to a session were "[Wohn] …" and showed as from "Wohn". Now they're "[Room] …" and show as
  from "The room", so they aren't mistaken for the agent speaking. Old transcripts' "[Wohn]" lines read the same way.

## Later

The agent may grow into the person's chief of staff. Nothing the person
sees calls it "the main session" now, so a role can be added without renaming anything again.
