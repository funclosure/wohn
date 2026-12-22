// The books on the shelf (FUN-192, 12-13: "the book shelf no need to be filled up, I will put the books I want
// to add, also the projects … for adding books, you migjt be able to check how wayside cafe support it"). Only the ones
// they put up, kept in ~/.wohn/books.json (`wohn shelf book`), never the repo.
//
// As in Wayside (its app/worker/covers.ts): a book by its ISBN first, its title, who wrote it and that edition's cover
// from Open Library; by hand if Open Library doesn't know it (its cover then found by its title). All of it through this
// server: the page loads nothing from Open Library, and all that goes there is an ISBN, or a title and author. Covers
// are kept in ~/.wohn/covers.
//
//   GET  /api/book-isbn?isbn=            { book: { title, author, cover } | null, failed? }
//   GET  /api/book-cover?title=&author=  { cover: n | null }
//   GET  /api/cover/<n>                  that cover (a JPEG), kept
//   POST /api/books {add: {isbn?, title, author?, line?, link?, cover?}} | {remove: id or title}
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { WOHN_HOME } from "./world.ts";
import { readJson, writeSafe } from "./store.ts";
import { isbnOf, cleanLine, cleanLink, BOOK_TITLE, BOOK_AUTHOR, BOOK_LINE } from "../web/src/isbn.ts";

const FILE = `${WOHN_HOME}/books.json`;
const COVERS = `${WOHN_HOME}/covers`;
export const BOOKS_MAX = 60;

export interface Book { id: string; title: string; author: string; line?: string; link?: string; isbn?: string; cover?: number; at: number }

const cleanCover = (n: unknown): number | null => (typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n < 1e10 ? n : null);

export function booksNow(): Book[] {
  // (one that can't be read is moved aside and told: FUN-278, store.ts)
  const r = readJson(FILE);
  if (!r.ok) return [];
  try {
    const j = r.value;
    const out: Book[] = [];
    for (const b of Array.isArray(j.books) ? j.books : []) {
      const title = cleanLine(b?.title, BOOK_TITLE);
      if (!title || typeof b.id !== "string") continue;
      const line = cleanLine(b.line, BOOK_LINE), link = cleanLink(b.link), isbn = isbnOf(b.isbn), cover = cleanCover(b.cover);
      out.push({ id: b.id.slice(0, 16), title, author: cleanLine(b.author, BOOK_AUTHOR), ...(line ? { line } : {}), ...(link ? { link } : {}),
        ...(isbn ? { isbn } : {}), ...(cover ? { cover } : {}), at: Number(b.at) || 0 });
    }
    return out.slice(0, BOOKS_MAX);
  } catch { return []; }
}
function write(list: Book[]) {
  writeSafe(FILE, JSON.stringify({ books: list }, null, 2) + "\n");
}

/** put one up: an ISBN Open Library knows fills what isn't given; a book without a cover gets one found by its title */
export async function bookAdd(b: any): Promise<{ ok: true; book: Book } | { error: string }> {
  const list = booksNow();
  if (list.length >= BOOKS_MAX) return { error: `the shelf holds ${BOOKS_MAX} books: take one down first` };
  const isbn = isbnOf(b?.isbn);
  if (b?.isbn && !isbn) return { error: "that isn't an ISBN: a digit may be off" };
  let title = cleanLine(b?.title, BOOK_TITLE), author = cleanLine(b?.author, BOOK_AUTHOR), cover = cleanCover(b?.cover);
  if (isbn && (!title || !cover)) {
    const r = await byIsbn(isbn);
    if (r.book) { title ||= r.book.title; author ||= r.book.author; cover ||= r.book.cover; }
  }
  if (!title) return { error: isbn ? "Open Library doesn't know that ISBN: give its title too" : "a book needs its title (or its ISBN)" };
  if (isbn && list.some((x) => x.isbn === isbn)) return { error: "that book is on the shelf already" };
  if (!cover) cover = await coverByTitle(title, author);
  const line = cleanLine(b?.line, BOOK_LINE), link = cleanLink(b?.link);
  const book: Book = { id: crypto.randomUUID().slice(0, 8), title, author, ...(line ? { line } : {}), ...(link ? { link } : {}),
    ...(isbn ? { isbn } : {}), ...(cover ? { cover } : {}), at: Date.now() };
  write([...list, book]);
  return { ok: true, book };
}
/** take one down: by its id, or its title (as the CLI gives it) */
export function bookRemove(which: string): { ok: true; book: Book } | { error: string } {
  const list = booksNow(), w = String(which ?? "").trim().toLowerCase();
  const hit = list.find((b) => b.id === which) ?? list.find((b) => b.title.toLowerCase() === w) ?? list.find((b) => b.isbn && b.isbn === isbnOf(which))
    ?? (w.length >= 3 ? list.find((b) => b.title.toLowerCase().startsWith(w)) : undefined);
  if (!hit) return { error: `no such book on the shelf: ${which}` };
  write(list.filter((b) => b !== hit));
  return { ok: true, book: hit };
}

// ---------- Open Library ----------
const isbnCache = new Map<string, { book: { title: string; author: string; cover: number | null } | null; at: number }>();
const titleCache = new Map<string, { cover: number | null; at: number }>();
const DAY = 86_400_000;

/** one edition by its ISBN, as Open Library knows it; failed: it didn't answer (not "doesn't know") */
export async function byIsbn(raw: string): Promise<{ book: { title: string; author: string; cover: number | null } | null; failed?: boolean }> {
  const isbn = isbnOf(raw);
  if (!isbn) return { book: null };
  const hit = isbnCache.get(isbn);
  if (hit && Date.now() - hit.at < (hit.book ? 30 : 1) * DAY) return { book: hit.book };
  try {
    const q = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
    const r = await fetch(q, { headers: { accept: "application/json", "user-agent": "Wohn (a desk for Claude sessions)" }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) return { book: null, failed: true };
    const book = bookOf(await r.json());
    isbnCache.set(isbn, { book, at: Date.now() });
    return { book };
  } catch { return { book: null, failed: true }; }
}
/** What Open Library's answer (api/books, jscmd=data) says of the one book asked for (Wayside's bookOf). */
function bookOf(data: unknown): { title: string; author: string; cover: number | null } | null {
  if (!data || typeof data !== "object") return null;
  const one = Object.values(data as Record<string, any>)[0];
  if (!one || typeof one !== "object") return null;
  const title = cleanLine(one.title, BOOK_TITLE);
  if (!title || isbnOf(title)) return null;                 // (an edition whose title is only its ISBN says nothing)
  const names = (Array.isArray(one.authors) ? one.authors : []).map((a: any) => cleanLine(a?.name, BOOK_AUTHOR)).filter(Boolean);
  const author = cleanLine(names.length > 2 ? names[0] + " …" : names.join(", "), BOOK_AUTHOR);
  const c = one.cover && typeof one.cover === "object" ? one.cover : {};
  const m = [c.medium, c.large, c.small].map((u: unknown) => (typeof u === "string" ? u.match(/^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d{1,10})-[SML]\.jpg$/) : null)).find(Boolean);
  return { title, author, cover: m ? cleanCover(Number(m[1])) : null };
}
/** a cover found by title and author: the first edition with one */
export async function coverByTitle(title: string, author = ""): Promise<number | null> {
  title = cleanLine(title, BOOK_TITLE); author = cleanLine(author, BOOK_AUTHOR);
  if ([...title].length < 2) return null;
  const k = `${title.toLowerCase()}\u0000${author.toLowerCase()}`;
  const hit = titleCache.get(k);
  if (hit && Date.now() - hit.at < 7 * DAY) return hit.cover;
  try {
    const q = new URL("https://openlibrary.org/search.json");
    q.searchParams.set("title", title);
    if (author) q.searchParams.set("author", author.replace(/\s*…$/, ""));
    q.searchParams.set("fields", "cover_i"); q.searchParams.set("limit", "10");
    const r = await fetch(q, { headers: { accept: "application/json", "user-agent": "Wohn (a desk for Claude sessions)" }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    const docs = ((await r.json()) as any)?.docs ?? [];
    let cover: number | null = null;
    for (const d of docs) if ((cover = cleanCover(d?.cover_i))) break;
    titleCache.set(k, { cover, at: Date.now() });
    return cover;
  } catch { return null; }
}
/** a cover, medium size, kept on this Mac after the first time */
export async function coverFile(n: number): Promise<Response> {
  if (!cleanCover(n)) return new Response("no such cover", { status: 404 });
  const path = `${COVERS}/${n}.jpg`;
  const f = Bun.file(path);
  const headers = { "content-type": "image/jpeg", "cache-control": "public, max-age=2592000, immutable" };
  if (await f.exists()) return new Response(f, { headers });
  try {
    const r = await fetch(`https://covers.openlibrary.org/b/id/${n}-M.jpg?default=false`, { signal: AbortSignal.timeout(10000) });
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(jpeg|png|gif|webp)\b/.test(type)) return new Response("no such cover", { status: 404 });
    const body = await r.arrayBuffer();
    if (body.byteLength > 500_000 || body.byteLength < 100) return new Response("no such cover", { status: 404 });
    mkdirSync(COVERS, { recursive: true });
    await Bun.write(path, body);
    return new Response(body, { headers: { ...headers, "content-type": type.split(";")[0] } });
  } catch { return new Response("Open Library didn't answer", { status: 502 }); }
}
