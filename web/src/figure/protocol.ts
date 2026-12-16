// How you look, and your laptop's lid: Wayside's shared/protocol.ts (Fig, Lid and their lists), as Wohn keeps them.
// Plain TypeScript with no DOM, so the server (server/main.ts) checks a look with the same lists the page draws from.
//
// Every part is optional: what you haven't picked is the owner's look in Wayside (figure.js lookOf, role owner: the
// mustard zip jacket over navy, short hair). The numbers are places in the figure's lists (util.js PICK_SKINS,
// PICK_HAIRS, PICK_COLOURS); the hair's style is one of nine.

export const FIG_FITS = ['jacket', 'hood', 'shirt', 'knit', 'cardigan', 'chore', 'puffer', 'turtle', 'overalls', 'breton'] as const;
export type Fit = (typeof FIG_FITS)[number];
export const FIG_ACCS = ['none', 'cap', 'beanie', 'scarf'] as const;
export type Acc = (typeof FIG_ACCS)[number];
export const FIG_BUILDS = ['slim', 'regular', 'broad'] as const;
export type Build = (typeof FIG_BUILDS)[number];
export const FIG_HEIGHTS = [0.88, 1, 1.13] as const;
export type Height = (typeof FIG_HEIGHTS)[number];
export const FIG_STYLES = ['short', 'bun', 'bob', 'tail', 'curly', 'long', 'buzz', 'buns', 'quiff'] as const;
export const FIG_N = { skin: 7, hair: 8, style: FIG_STYLES.length, colour: 13 } as const;

export const LID_SHELLS = ['silver', 'grey', 'midnight', 'sand', 'sage', 'blush'] as const;
export type Shell = (typeof LID_SHELLS)[number];
export const LID_STICKERS = ['cup', 'roadside', 'leaf', 'star', 'cat', 'heart', 'moon', 'sun', 'wave', 'flower', 'mountain', 'kana'] as const;
export type Sticker = (typeof LID_STICKERS)[number];
export const LID_MAX = 4;
export interface LidSticker { id: Sticker; x: number; y: number }
export interface Lid { shell: Shell; stickers: LidSticker[] }

export interface Fig {
  skin?: number;
  hair?: number;
  style?: number;
  fit?: Fit;
  colour?: number;
  acc?: Acc;
  build?: Build;
  height?: Height;
  lid?: Lid;
}

const pick = (v: unknown, n: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;
const share = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 100) / 100 : null);

/** a lid as sent, checked: a shell from the list and the first four stickers that are ones; null with no shell */
export function cleanLid(raw: unknown): Lid | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { shell?: unknown; stickers?: unknown };
  if (typeof r.shell !== 'string' || !(LID_SHELLS as readonly string[]).includes(r.shell)) return null;
  const stickers: LidSticker[] = [];
  for (const s of Array.isArray(r.stickers) ? r.stickers.slice(0, 16) : []) {
    if (stickers.length >= LID_MAX) break;
    if (!s || typeof s !== 'object') continue;
    const { id, x, y } = s as { id?: unknown; x?: unknown; y?: unknown };
    const sx = share(x), sy = share(y);
    if (typeof id === 'string' && (LID_STICKERS as readonly string[]).includes(id) && sx != null && sy != null) stickers.push({ id: id as Sticker, x: sx, y: sy });
  }
  return { shell: r.shell as Shell, stickers };
}
/** a look as sent, checked and trimmed to its known parts (an empty look: the default) */
export function cleanFig(raw: unknown): Fig {
  const out: Fig = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (pick(r.skin, FIG_N.skin)) out.skin = r.skin;
  if (pick(r.hair, FIG_N.hair)) out.hair = r.hair;
  if (pick(r.style, FIG_N.style)) out.style = r.style;
  if (pick(r.colour, FIG_N.colour)) out.colour = r.colour;
  if (typeof r.fit === 'string' && (FIG_FITS as readonly string[]).includes(r.fit)) out.fit = r.fit as Fit;
  if (typeof r.acc === 'string' && (FIG_ACCS as readonly string[]).includes(r.acc)) out.acc = r.acc as Acc;
  if (typeof r.build === 'string' && (FIG_BUILDS as readonly string[]).includes(r.build)) out.build = r.build as Build;
  if (typeof r.height === 'number' && (FIG_HEIGHTS as readonly number[]).includes(r.height)) out.height = r.height as Height;
  const lid = cleanLid(r.lid);
  if (lid) out.lid = lid;
  return out;
}
