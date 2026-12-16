# 10 · The sky: Wayside's city picker (FUN-172)

The person, 2026-12-13: "the time and city should be on the bottom right like wayside, and I need the clock on the wall",
and once they had both side by side, "I want the fully feature from wayside to here".

What came over from Wayside (`wayside/app/src/sky/`), as it is:

- `web/src/sky/cities.ts`, `curated.ts`: the ~150 hand-picked cities with 中文 names and nicknames, the search
  (English, 中文, a country, SF, NYC …), and the city a browser starts on from its time zone.
- `web/src/sky/world-cities.ts`: ~1,250 more cities from **GeoNames** (CC BY 4.0; credited under the list, as in
  Wayside). Loaded only when the search first opens.
- `web/src/sky/globe.ts`, `land*.ts`: the globe of dots beside the list, day and night on it, zoom + and −. Land is
  from **Natural Earth** (public domain), credited too.
- `web/src/ui/sky.ts` is a port of Wayside's `control.ts`; `sky.css` is Wayside's CSS for it. The parts that are a
  shop's are left out: no owner and guests, no suggestions, English only.
- Wayside's three skies: the sun over the city now, **Day** and **Evening** (`DAY`, `EVENING` in `scene/sun.ts`).

The room keeps it in `~/.wohn/world.json`: `room.city` is the city's id (or a name, as `wohn room city Kyoto`
sets it), `room.place` keeps one of GeoNames' cities whole so a page needn't load the list to start, and `room.sky`
is now, day or evening. The flip clock on the right wall (`scene/clock.ts`) shows the city's time whatever the sky.
