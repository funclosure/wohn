# 27 · Asleep, not off: Wohn wakes the sessions Claude Code retires (FUN-206)

The person, 2026-12-14, in the morning: "why you was turned off", "wohn build seems also off", "your response also not in
the chat, why is that", then "we need to be able to handle this behavior sophisticately, as it's can be a known
behavior".

## What happens

Claude Code's background daemon retires a background session after about an hour idle. `~/.claude/daemon.log` says
so: "bg retire 63f737f3: settled, idle 61m" (or "idle-prompt" when it was waiting at its prompt). It's normal, so Wohn
takes it as **asleep**, and waking it is Wohn's job.

- **Which are asleep:** `claude agents --json --all` lists the ended background sessions too. One that has a retire
  line in the daemon log is asleep when all of these hold:
  - it's the latest of its line (its name and folder);
  - nothing of that line is running;
  - it was on the desk, or it is the main session.
- **Stopped is different:** one stopped by hand (`claude stop`, state "stopped") or crashed has no retire line. It
  stays gone, as before. So does one sent to the tray.
- **Waking:** `claude --bg -n <name> --resume <its id>`, in its folder. This carries the conversation on (checked: both
  test sessions remembered a word they'd been given), under a new id with a new transcript that holds the
  conversation so far.
  - A session is its name and folder in the room, so its block, its place and its doing line move to the new id. This
    also happens when it's woken by hand.
  - If the resume fails (no conversation under that id: "source session … not found"), it starts afresh in its place.
  - The main session's "last conversation" is only ever one that has a transcript.
- **When it wakes:**
  - The main session wakes when the room's page opens or comes to the front, with no "Start it". If it isn't there at
    all, it's started.
  - Any session wakes when its block is tapped (or it's opened from ⌥ number or ⌘K), when you turn the talk bar to it,
    or when something is said to it (`wohn say`, the talk bar).
- **Held words:** what's said to a sleeper is held, shown in the chat card as "· waits for it to wake", and typed in
  once, when it's up and ready (or after 20 s).
- **How it looks:** an asleep block is a shade greyer, its button unlit, with a small "z" after its name on its tag.
  Pointed at, its card says "Asleep since 09:39 · wakes when you talk to it". While it wakes, its button pulses.
  There's no banner.
- **The window:** a sleeper's terminal tab waits. Attaching (`claude attach`) to a retired id brings that old id back
  as a second copy beside the one being woken, so Wohn never attaches to a sleeper. The window follows the session to
  its new id, and opens its terminal then.

## After the first try (the same day)

The person opened an asleep session: it woke (cc285164, with its conversation), but the window said "This
session has ended", still on the old id. It had also been woken in the project's root, though it was working in a
worktree.

- **The window, the talk field and `wohn said` follow the woken session:**
  - While it's asleep the window says "· waking…", and its conversation says "Waking… what you send goes in once
    it's up".
  - The terminal tab waits for it, as before.
  - When it's up, the window goes to it: its terminal, or its conversation and the field you type in.
  - Any lookup by an id it had before (`wohn said <old id>`) finds the session it is now, even after Wohn restarts:
    it goes by the old id's name and folder.
- **Back in its folder:** a session can move into a worktree (`.claude/worktrees/<name>`) after it starts, and
  Claude Code's list still gives the folder it started in. Wohn wakes it in the folder it was last working in (the
  last `cwd` in its transcript), and a worktree counts as its project, so the block still finds it.
- **One that was woken but never spoken to:** it hasn't written a transcript of its own yet, so its id can't be
  resumed ("source session … not found"). Found in testing, and that session could end up like this.
  - Wohn wakes it from the newest conversation of its line instead.
  - Its chat reads that conversation until its own appears, then switches over, read afresh.
  - A wake that fails no longer makes the block vanish: it stays asleep, under the id before.
  - Wohn watches 20 s for a failed resume before starting it afresh.

## Not done, and why

- **Keeping them awake:** no setting for the idle timeout turned up in Claude Code 2.1.346 (`claude --help`, the
  agents and respawn help, the binary's strings). Waking on demand is the answer, since an asleep session costs
  nothing.
- **`claude respawn <id>`:** it does keep the id, but it starts the conversation afresh (checked: the session didn't
  remember). So Wohn doesn't use it.
- **Messages sent to a sleeper's socket** by another session (SendMessage) can't be held, because Wohn doesn't see
  them. A question a session was waiting on when it was retired isn't brought back as a slip: the resumed session
  starts at its prompt.
- **A daemon restart or a binary respawn** leaves no retire line. Those sessions show as gone, as a stopped one does.

## The chat after a resume (the first part, shipped first)

The main session's replies after its resume were missing from the chat card. They had reached the server, and showed
in the bubble. The person's page had read the card at the moment the resumed session started, before its new transcript
existed, and got nothing. The card never read again while it had nothing, so only their own outgoing messages showed. It
now keeps reading until there's something there (commit 2fe0440).

Code: `server/sessions.ts` (`ended`, `retired`), `server/main.ts` (`carryOn`, `wake`, `settleStart`, `wakeMain`, held
words in `/api/say`, `/api/wake`, `from=-1` in `/api/said`), `server/mainSession.ts` (`hasTalk`), `web/src/ui/wake.ts`,
and the asleep look in `web/src/scene/blocks.ts`, `ui/now.ts`, `ui/history.ts`, `ui/window.ts`, `ui/talk.ts`.
