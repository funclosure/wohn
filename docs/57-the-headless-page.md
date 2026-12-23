# The headless page: one, kept, and never left behind (FUN-300, 2026-12-23)

`wohn page` opens a page of the room in headless Chrome, so parts build and `wohn see` works when no one has the room
open. On 2026-12-23 it said it had opened one, and the page was gone seconds later.

## What happened

A headless Chrome had held `wohn-page-5180/profile` since the day before. Chrome had updated itself that morning and,
as Chrome does after an update, relaunched itself (`--restart`) with a new process id. The pid file still named the
old one. So:

- each new `wohn page` started a Chrome on a profile already in use; that Chrome handed over to the one holding it and
  exited;
- `wohn page stop` went by the pid file, found nothing alive, and closed nothing;
- the one left behind kept a dozen pages from before open: 20 processes, about 9.5 GB.

The first guess, that a debugging port kept Chrome open, was wrong: the Chrome that stayed had a profile of its own.
No debugging port is used.

## What it does now

- **It goes by the Chrome on its profile, not by the pid file.** `wohn page`, `stop` and `status` look for a process
  whose command line is a headless browser (not one of its helpers, no `--type=`) on exactly
  `$TMPDIR/wohn-page-<port>/profile`. Nothing else is ever stopped: not another profile, not a Chrome with a window,
  not the person's own.
- **One page at a time.** `wohn page` closes the one open first, and says so. The room also asks any older headless
  page to close when a new one says hello, so a Chrome that reopens its pages after a relaunch doesn't keep two.
- **None left behind.** A headless page nobody has used (`wohn see` counts as use) for two hours is asked to close, and
  its Chrome is ended with it; headless Chrome 159 stays up with no tab, so closing the tab alone isn't enough. The room
  notes that beside the pid file, and `wohn page status` says "the room closed it: unused for 120 min".
- **A page that closes early is said, with why.** Chrome's output goes to `chrome.log` beside the pid file. `wohn page`
  watches Chrome while it waits for the room to hear from the page (its own: `/api/view` now counts headless pages, so
  the person's open page no longer passes for it). If Chrome exits, it says after how long, how, and the last lines it
  wrote, without Chrome's usual noise; if it handed over to another Chrome on its profile, it says that. `status` says
  the same later.

`WOHN_HEADLESS_IDLE_MS` and `WOHN_PAGE_WAIT_MS` shorten the two waits for a test. `test/headless-page.test.ts` uses a
stand-in Chrome and a stand-in room: a stale pid file with a live Chrome on the profile, a second `wohn page` while one
is open, one that exits early, one the room closed, and what isn't taken for it.
