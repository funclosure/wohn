// While the room loads (FUN-304, FUN-329): index.html paints warm paper with Wohn's mark, dark at night, before any of
// the room's code runs. The person first picked the room as last seen, blurred (FUN-304's A); on his iPhone he chose
// the plain paper instead (FUN-329: "I think I like the plain one instead of blurry one"), on every device, every time.
// This keeps what the paper needs, on this device only (localStorage): whether the room was dark at each ten minutes
// of the day, so the first paint is in the right light. And it says when the room is drawn, so the cover fades.
// (The small pictures the blurred room was made from, wohn:still:day and :night, are taken away.)

type Boot = { ready(): void; say(text: string): void; done: boolean };
const boot = () => (window as unknown as { __wohnBoot?: Boot }).__wohnBoot;

let roomIn = false, readied = false, night = false, lastMark = "";
/** the room's data has come: the next frame drawn is the room */
export function roomArrived() { roomIn = true; }
/** the room's server isn't answering yet: said over the cover, which stays */
export function bootSay(text: string) { const b = boot(); if (b && !b.done) b.say(text); }

/** after each frame is drawn: the cover goes once the room is in it; the light is noted */
export function afterFrame(isNight: boolean) {
  night = isNight;
  if (roomIn && !readied) { readied = true; boot()?.ready(); }
  markLight();
}
/** whether the room is dark now, at this ten minutes of the day, as this device shows it */
function markLight() {
  const d = new Date(), slot = Math.floor((d.getHours() * 60 + d.getMinutes()) / 10), mark = `${slot}:${night}`;
  if (mark === lastMark) return;
  lastMark = mark;
  try {
    const was = (localStorage.getItem("wohn:nights") ?? "").padEnd(144, "?");
    localStorage.setItem("wohn:nights", was.slice(0, slot) + (night ? "1" : "0") + was.slice(slot + 1));
    localStorage.setItem("wohn:night", night ? "1" : "0");
  } catch {}
}
// (the blurred room's pictures, from before FUN-329: gone from this device)
try { localStorage.removeItem("wohn:still:day"); localStorage.removeItem("wohn:still:night"); } catch {}
