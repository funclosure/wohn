// The page's first script (FUN-304). index.html has already painted the room as it was last seen, blurred, or warm
// paper; a frame of that is let through to the screen before the room's own code (main.ts) runs, as building the room
// keeps the page busy for a second or two.
// The figure's wool, if this browser kept it (FUN-306), is read meanwhile: the room is built with it, not drawn anew.
import { loadKept } from "./figure/kept.ts";
const kept = loadKept();
requestAnimationFrame(() => setTimeout(async () => {
  await kept;
  import("./main.ts").catch((e) => {
    const b = (window as unknown as { __wohnBoot?: { say(t: string): void } }).__wohnBoot;
    const m = e instanceof Error ? e.message : String(e);
    // (a file that didn't come, said plainly: the browser's own words name an address)
    b?.say(/dynamically imported module|Failed to fetch|Importing a module script failed|Load failed/i.test(m)
      ? "The room couldn't start: one of its files didn't load. Is Wohn's server running?" : `The room couldn't start: ${m}`);
  });
}, 0));
