# Verify: talking to a session without Rex or a channel (2026-12-12)

The "verify first" step from `02-plan.md`. On this machine, Claude Code
2.1.346. Done with a throwaway background session named `wohn-probe`,
since stopped and removed.

## Result: it works

1. **Start:** run `claude --bg -n wohn-probe "<prompt>"`.
   - It prints a short id (`c11a65f6`).
   - The folder must already be trusted. A new folder fails with
     "Workspace not trusted", and `claude` has to be run there once
     first.
2. **List and state:** `claude agents --json` gives the session as:

   ```json
   {"pid":19664,"id":"c11a65f6","cwd":"…/wohn","kind":"background",
    "sessionId":"c11a65f6-…","name":"wohn-probe",
    "status":"busy","state":"working"}
   ```

   Over the run, `status` / `state` went from `busy` / `working` to
   `idle` / `done`. While it asked a question (AskUserQuestion), it was
   `waiting` / `blocked` with `waitingFor: "input needed"`.
   `~/.claude/sessions/<pid>.json` showed the same `status` and
   `waitingFor`, plus `messagingSocketPath`.
3. **Send a line in:** one JSON line on the session's socket, from a
   plain shell. No auth line was needed.

   ```sh
   printf '%s\n' '{"type":"user","message":{"role":"user","content":"…"}}' \
     | nc -U -w 3 /tmp/cc-socks/<pid>.sock
   ```

   - The session got it as "Another Claude session sent a message: …",
     with the peer framing: not the user, can't grant permissions.
   - It answered normally ("pong. It's 18:05:52 …").
   - We found the format in the Claude Code binary, next to its example
     of posting to the socket. The public docs don't give it.
4. **Read the reply:** in the transcript at
   `~/.claude/projects/<cwd with / as ->/<sessionId>.jsonl`. It held the
   `user` record with the peer message, then `assistant` records (the
   thinking, a tool call, and the text "pong …").
5. **Stop:** `claude stop <id>`, then `claude rm <id>`.

## What this means for the plan

- A stranger's Wohn can list, show state, start, talk and read replies
  with Claude Code alone, and nothing to install in the session.
- "Needs you" is visible as `waiting` plus `waitingFor`, so no hook is
  needed for the first slice.
- The line arrives as a peer message. This is the cost noted in the
  plan: the session won't take it as the person's approval. Rex's paste
  is the way to type as the person where Rex runs.

## Still open

- **Interactive sessions.** The probe was a background session. In
  `claude agents --json`, interactive sessions show `status` but no
  `id` / `state`. Check that `waiting` appears for them too; the
  session file has the field.
- **Which question was waiting.** `waitingFor` only says "input needed",
  not which question or which tool permission. Showing the question in
  Wohn means reading the transcript (the pending tool call) or Rex's
  screen.
- **Answering a question or permission from Wohn.** Not tried. A peer
  message can't answer a dialog. This needs `claude attach`, or Rex keys.
  (Done since: `claude attach` for background sessions, FUN-140; Rex's CLI for
  sessions in a Rex pane, FUN-162. See `08-asks.md`.)
- **The message format.** It isn't in the public docs, so it may change
  between versions. Keep it in one small module.
