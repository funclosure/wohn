// ⌘K finds the board's tickets (FUN-295): by number ("293", "#293", "FUN-293") or by a few of their words. Only the
// cards the board has; no DOM here (nor api.ts, which brings it), so it can be tested.
type Card = { id: string; title: string; status: string };

const numOf = (id: string) => /(\d+)\s*$/.exec(id)?.[1] ?? "";
/** how well q finds the card: 0 not at all; an exact id or number above a number begun, above words */
export function cardScore(c: Card, q: string): number {
  q = q.trim().toLowerCase();
  if (!q) return 0;
  const id = c.id.toLowerCase(), n = numOf(id);
  const asNum = /^(?:[a-z][a-z0-9]*-|#)?(\d+)$/.exec(q);
  if (asNum) {
    if (id === q || id === q.replace(/^#/, "")) return 5;           // (FUN-293, as it's written)
    if (n && n === asNum[1] && (!/^[a-z]/.test(q) || id.startsWith(q.replace(/\d+$/, "")))) return 4;
    if (n && asNum[1].length >= 2 && n.startsWith(asNum[1]) && (!/^[a-z]/.test(q) || id.startsWith(q.replace(/\d+$/, "")))) return 1.5;
    return 0;
  }
  // (words: each of them, two letters or more, in its title; its title begun with them first. Not its id: "fun" would
  // find every ticket)
  const t = c.title.toLowerCase(), words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return 0;
  if (t.startsWith(q)) return 3;
  return words.every((w) => t.includes(w)) ? 2 : 0;
}
/** the cards q finds, best first, those not done before those done, the newest first; at most a few */
export function findCards<C extends Card>(cards: C[], q: string, most = 6): C[] {
  return cards.map((c) => ({ c, k: cardScore(c, q) })).filter((x) => x.k > 0)
    .sort((a, b) => b.k - a.k || Number(a.c.status === "Done") - Number(b.c.status === "Done") || (Number(numOf(b.c.id)) - Number(numOf(a.c.id))))
    .slice(0, most).map((x) => x.c);
}
