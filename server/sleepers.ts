// Which sessions Claude Code retired stay in the room, asleep ("tray-sleep", found by the room's agent on 2026-12-23:
// a session waiting at the tray with a question open vanished when it was retired after an hour idle). Before, only one
// on the desk (or the room's agent) was kept; since FUN-279 a new session waits at the tray, so most weren't.
//
// A retired session (Claude Code put it to sleep for idling; one stopped by hand or that crashed isn't retired, and
// stays gone) is kept, asleep, where it was:
// - on the desk, or the room's agent: always, as before;
// - waiting at the tray's edge to be placed, or with a question open (`wohn ask`): always, while that holds;
// - in the tray: for 7 days after it went to sleep; then it's gone from view.
// The first start with this rule looks back 12 hours only (`sleepFrom`, kept in state.json), so old ones in the tray
// don't all come back at once.

export const TRAY_SLEEP_MS = 7 * 24 * 3600_000;
export const FIRST_LOOK_BACK_MS = 12 * 3600_000;

export interface SleeperCase {
  placed: boolean;          // on the desk
  main: boolean;            // the room's agent
  arriving: boolean;        // at the tray's edge, waiting to be placed (FUN-279)
  asking: boolean;          // a question of its open, for the person
  retiredAt: number;        // when Claude Code retired it
  sleepFrom: number;        // the room keeps tray sleepers that went to sleep from this time on
  now: number;
}

/** whether a retired session stays in the room, asleep */
export function keepsAsleep(c: SleeperCase): boolean {
  if (c.placed || c.main || c.arriving || c.asking) return true;
  return c.retiredAt >= c.sleepFrom && c.now - c.retiredAt < TRAY_SLEEP_MS;
}
