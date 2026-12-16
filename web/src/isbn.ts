// An ISBN, as typed or pasted (FUN-192), taken from Wayside's (its shared/protocol.ts, FUN-46 and FUN-102): ten digits
// or thirteen, with hyphens or spaces as printed, "ISBN-13 :" before them, full-width digits; the check digit has to be
// right, so a title that happens to be a number isn't taken for one. Used by the server (server/books.ts) and the page.

/** the ISBN-13 an ISBN as typed stands for, or null */
export function isbnOf(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const v = s.normalize("NFKC").replace(/\p{Pd}/gu, "-").replace(/\s+/g, " ").trim().replace(/^isbn(?:[ -]?1[03])?\s*:?\s*/i, "");
  if (!/^[0-9][0-9 -]{8,15}[0-9Xx]$/.test(v)) return null;
  const d = v.replace(/[ -]/g, "").toUpperCase();
  const thirteen = (twelve: string) => {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(twelve[i]) * (i % 2 ? 3 : 1);
    return twelve + ((10 - (sum % 10)) % 10);
  };
  if (/^[0-9]{9}[0-9X]$/.test(d)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (d[i] === "X" ? 10 : Number(d[i])) * (10 - i);
    return sum % 11 === 0 ? thirteen("978" + d.slice(0, 9)) : null;
  }
  if (/^97[89][0-9]{10}$/.test(d)) return thirteen(d.slice(0, 12)) === d ? d : null;
  return null;
}
/** how far an ISBN being typed has come: nothing yet, too few digits, as many as one but a digit off, or one */
export function isbnTyped(s: unknown): "empty" | "short" | "bad" | "ok" {
  if (isbnOf(s)) return "ok";
  if (typeof s !== "string") return "empty";
  const d = s.normalize("NFKC").trim().replace(/^isbn(?:[ -]?1[03])?\s*:?/i, "").replace(/[^0-9Xx]/g, "");
  if (!d) return "empty";
  if (d.length < 10 || (d.length === 10 && /^97[89]/.test(d) && !/X/i.test(d)) || (d.length > 10 && d.length < 13)) return "short";
  return "bad";
}
/** one line of words, as typed: tidied, cut to its length */
export function cleanLine(s: unknown, max: number): string {
  if (typeof s !== "string") return "";
  return Array.from(s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()).slice(0, max).join("").trim();
}
/** a link: an http(s) address (a bare "example.com/x" gets https://), else "" */
export function cleanLink(s: unknown): string {
  if (typeof s !== "string" || !s.trim()) return "";
  let v = s.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || !u.hostname.includes(".") || u.username || u.password) return "";
    return u.href.length <= 300 ? u.href : "";
  } catch { return ""; }
}
export const BOOK_TITLE = 80, BOOK_AUTHOR = 60, BOOK_LINE = 200;
/** Goodreads: that edition by its ISBN, else a search for its title and author */
export const goodreads = (b: { isbn?: string; title: string; author?: string }) =>
  b.isbn ? `https://www.goodreads.com/book/isbn/${b.isbn}` : `https://www.goodreads.com/search?q=${encodeURIComponent([b.title, b.author].filter(Boolean).join(" "))}`;
