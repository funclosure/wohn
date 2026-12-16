# 09 · The logo (FUN-170)

The person picked it on 2026-12-13, from round 6 of wohn-main's logo page: "this is it!! it's good".

Plain "wohn" with one amber dot above the o: the block's button, a light left on.

- **Wordmark:** Nunito 900, letter-spacing -0.02em, ink #2A2622. The amber dot is #F2A93B, 0.17em across, centred over the o's box. Its top sits 0.06em above that box, which is the o's line box at line-height 1 (in Nunito, 0.829em over the baseline). So the dot's top is 0.889em over the baseline.
- **Night:** letters #F3EADB on #2A2724, the dot #FFC56A with a soft glow.
- **Mark / app icon:** the o and its dot. Use `wohn-mark.svg` for day and `wohn-mark-night.svg` for night. At 16 px use `wohn-favicon.svg`, which has a thicker ring and a bigger dot.

## Where it is in Wohn

- `web/public/brand/` holds the files: the mark, night mark and favicon copied from wohn-main's `~/.wohn/main/logo/`, plus the two wordmarks made here.
- `web/public/favicon.svg` is the tab icon: the 16 px mark, switching to the night colours in a dark browser. `web/public/apple-touch-icon.png` is the 180 px mark on cream, for a home screen.
- `web/src/logo.ts` has the wordmark as one SVG path, with `wordmarkSvg()` for the page and `drawWordmark()` for a canvas. The menu's title uses it.
- In the room, a small cream enamel plate on the back wall beside the door, at eye height, where a house has its name. The dot is a bead of its own that glows a little.

## How the wordmark was made

The page carries no font. The letters are outlines, made once:

1. Nunito's variable font (OFL), from google/fonts.
2. Instanced at wght 900 with fontTools.
3. "wohn" shaped with HarfBuzz (its kerning on), with -20 units of letter-spacing after each letter.
4. The outlines written as one path, cropped to the ink. The dot is placed as the round-6 CSS places it.

Both tools ran through `uvx` and stayed out of the project. Turning letters into a logo's outlines is fine under the OFL; the font itself isn't shipped.
