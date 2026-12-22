// Claude Code as one agent among others (FUN-244, docs/48-agents.md §3): its adapter, put together from the parts in
// this folder. Step 2 moves today's code here area by area, with no change in behaviour.
import { workPaths } from "./work.ts";
import { CLAUDE_MODELS, modelNow, modelCan, setModel } from "./models.ts";
import type { AgentAdapter } from "../types.ts";
import { listSessions, ended, retired, hintOf } from "./find.ts";
import { attachCommand } from "./attach.ts";
import { askOf } from "./asks.ts";
import { sayTo } from "./talk.ts";
import { startBackground, stopBackground } from "./life.ts";
import * as roomAgent from "./room-agent.ts";
import { stepStatusLines, statusLineOf } from "./statusline.ts";
import { askTrust, answerTrust, trustState, trustsNow, untrusted, watched } from "./trust.ts";
import { dialog, dismiss, answer, answerTyped, answerMany, paneOfSession } from "./answer.ts";
import { readPage, readTail, transcriptEnd, pending, lastCwd, activeAt, pictureIn, hasTalk, carriedFrom } from "./conversation.ts";

export const claude: AgentAdapter = {
  id: "claude",
  name: "Claude Code",
  // A background session is attached (typed into, answered on its screen, a terminal, renamed by stop + resume); one in
  // a terminal app gets messages, and its dialogs are answered through Rex's or Herdr's pane when Wohn finds it (ask.reach)
  can: (s) => s.kind === "background"
    ? { read: true, say: "typed", answer: "screen", terminal: !!s.id, rename: true, wake: true, stop: true }
    : { read: true, say: "message", answer: s.host === "Rex" || s.host === "Herdr" ? "screen" : false, terminal: false, rename: false, wake: false, stop: false },
  list: listSessions,
  worktree: /\/\.claude\/worktrees\/[^/]+(\/.*)?$/,
  attach: attachCommand,
  ended: () => ended,
  retired,
  hostHint: hintOf,
  read: readPage,
  tail: readTail,
  end: transcriptEnd,
  pending,
  cwdNow: lastCwd,
  activeAt,
  picture: pictureIn,
  hasTalk,
  carriedFrom,
  ask: askOf,
  dialog,
  dismiss,
  answer,
  answerTyped,
  answerMany,
  pane: paneOfSession,
  say: sayTo,
  start: (o) => startBackground(o.name, o.cwd, o.prompt, o.resume, o.model),
  stop: stopBackground,
  trust: { untrusted, ask: askTrust, answer: answerTrust, state: trustState, now: trustsNow, watched },
  statusLines: { step: stepStatusLines, of: statusLineOf },
  workPaths,                                       // (FUN-274)
  models: { now: modelNow, can: modelCan, list: async () => CLAUDE_MODELS, set: (s, id) => setModel(s, id), byRestart: true },   // (FUN-265)
  roomAgent: { briefFile: roomAgent.briefFile, prepare: roomAgent.prepare, allow: roomAgent.allow, carryOn: roomAgent.carryOn, ready: roomAgent.ready },
};
