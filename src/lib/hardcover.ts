/**
 * Hardcover, live, for Add books' *Search* (task 1.4f, data model 2.15, D-94,
 * D-62). Called from `POST /api/books/search` when the user submits or pauses typing,
 * never from a page render. Server-only: it reads and writes the database, and
 * it alone reads `HARDCOVER_API_TOKEN`, which never leaves the server.
 *
 * Every answer is kept in `hardcover_cache`, one row per search or ISBN, and a
 * row younger than 7 days is served without a call. Hardcover allows 60
 * requests a minute; its 429 is the guard: the `Retry-After` is written as the
 * `hold` row, and nothing calls until it ends. A failure writes nothing.
 *
 * A query that is an ISBN (10 or 13 characters once hyphens go) asks for that
 * edition and lists its book alone; anything else is Hardcover's title search.
 * A compilation is never listed (D-94, D-99), nor a book with no author (a book
 * is its title and author, D-61). Books list by readers, most first, as the ETL
 * ranks them (`etl/enrich_books.py`); ties keep Hardcover's order.
 *
 * The series a book is in (task 5.43, D-224): `seriesOfBooks` asks for books by
 * their Hardcover id, each series with its count of main books and whether
 * Hardcover calls it complete, and caches each book as `book:<id>`. The
 * backfill refreshes `book_series` from it (`src/db/backfill.ts`), and
 * `etl/enrich_books.py` reads the same fields with the same pick rule.
 */
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db, hardcoverCache } from "@/db";

export const HARDCOVER_API = "https://api.hardcover.app/v1/graphql";
/** Where Hardcover's covers live: the add saves no cover from anywhere else. */
export const COVERS = "https://assets.hardcover.app/";
/** A cached answer is served this long, then asked again (D-62, as D-53). */
export const FRESH_DAYS = 7;
/** The 429's row. Every other key starts with `search:`, `isbn:` or `book:`. */
export const HOLD_KEY = "hold";
/** Results a search asks for. */
export const LIMIT = 10;
const TIMEOUT_MS = 10_000;
const USER_AGENT = "Ledger/1.0 (personal reading ledger; add flow)";

const SEARCH_QUERY = `query Search($query: String!, $per_page: Int!) {
  search(query: $query, query_type: "Book", per_page: $per_page) { results }
}`;
// `contribution` is `Author` (or null, on older records) for an author, and names any other role (Illustrator, Narrator).
const EDITIONS_QUERY = `query Edition($isbn13: [String!], $isbn10: [String!]) {
  editions(where: {_or: [{isbn_13: {_in: $isbn13}}, {isbn_10: {_in: $isbn10}}]}, limit: ${LIMIT}) {
    pages image { url }
    book {
      id title subtitle pages release_year compilation users_count image { url }
      contributions { contribution author { name } }
      book_series { position featured series { name } }
    }
  }
}`;
/**
 * Each book's series with its count of main books (whole-number positions,
 * announced ones included) and whether Hardcover calls it complete (task 5.43;
 * the fields checked against the API on 2026-12-11). A book Hardcover lacks
 * is missing from the answer.
 */
export const BOOK_SERIES_QUERY = `query BookSeries($ids: [Int!]) {
  books(where: {id: {_in: $ids}}) {
    id book_series { position featured series { id name primary_books_count is_completed } }
  }
}`;
/** Books one series request asks for at most. */
export const SERIES_BATCH = 50;

/** One book, as Add books shows and saves it. */
export type HardcoverBook = {
  hardcoverId: number;
  title: string;
  /** Kept apart from the title, and not saved (D-89, D-99: `title: subtitle` is the same book). */
  subtitle: string | null;
  /** Every author Hardcover names, at least one; the add saves the first (D-61). */
  authors: string[];
  series: string | null;
  position: number | null;
  year: number | null;
  pages: number | null;
  coverUrl: string | null;
};

export type HardcoverAnswer =
  /** `cached`: served from `hardcover_cache`, no request made (the backfill paces only real ones, task 4.2). */
  | { status: "ok"; books: HardcoverBook[]; cached: boolean }
  | { status: "rate_limited"; retryIn: number }
  | { status: "error" }
  /** No `HARDCOVER_API_TOKEN`: nothing was asked. */
  | { status: "unconfigured" };

/** The ISBN a query is, without its hyphens, or null: 13 digits, or 9 and a digit or X. */
export function isbnOf(q: string): string | null {
  const s = q.trim().replace(/-/g, "").toUpperCase();
  return /^(\d{13}|\d{9}[\dX])$/.test(s) ? s : null;
}

/** The cache key a query asks under: one search is one key however it was typed. */
export function queryKey(q: string): string {
  const isbn = isbnOf(q);
  return isbn ? `isbn:${isbn}` : `search:${q.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

type Ranked = HardcoverBook & { readers: number; compilation: boolean };
type Img = { image?: { url?: unknown } | null };
type SearchDoc = Img & {
  id?: unknown; title?: unknown; subtitle?: unknown; author_names?: unknown; compilation?: unknown;
  users_count?: unknown; release_year?: unknown; pages?: unknown;
  featured_series?: { position?: unknown; series?: { name?: unknown } | null } | null; series_names?: unknown;
};
type EditionBook = Img & {
  id?: unknown; title?: unknown; subtitle?: unknown; pages?: unknown; release_year?: unknown;
  compilation?: unknown; users_count?: unknown;
  contributions?: { contribution?: unknown; author?: { name?: unknown } | null }[] | null;
  book_series?: { position?: unknown; featured?: unknown; series?: { name?: unknown } | null }[] | null;
};
type Edition = Img & { pages?: unknown; book?: EditionBook | null };

const whole = (v: unknown) => {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null;
};
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const position = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
/** The subtitle, unless the title already ends with it (Hardcover sometimes has *Piranesi: The Complete Etchings* as both). */
const subtitleOf = (title: string, v: unknown) => {
  const sub = str(v);
  return sub && !title.toLowerCase().endsWith(sub.toLowerCase()) ? sub : null;
};
const isAuthor = (role: unknown) => role == null || (typeof role === "string" && role.trim().toLowerCase() === "author");
const image = (o: Img | null | undefined) => {
  const url = str(o?.image?.url);
  return url && url.startsWith(COVERS) ? url : null;
};

function fromSearch(d: SearchDoc): Ranked | null {
  const hardcoverId = whole(d.id);
  const title = str(d.title);
  if (!hardcoverId || !title) return null;
  const featured = str(d.featured_series?.series?.name);
  const named = Array.isArray(d.series_names) ? d.series_names.map(str).find(Boolean) ?? null : null;
  return {
    hardcoverId, title, subtitle: subtitleOf(title, d.subtitle),
    authors: Array.isArray(d.author_names) ? d.author_names.flatMap((a) => str(a) ?? []) : [],
    series: featured ?? named, position: featured ? position(d.featured_series?.position) : null,
    year: whole(d.release_year), pages: whole(d.pages), coverUrl: image(d),
    readers: whole(d.users_count) ?? 0, compilation: d.compilation === true,
  };
}

/**
 * A book an ISBN found. Its page count is the book's (its default edition's,
 * usually print), else the edition's: an ISBN is often an ebook edition's,
 * whose count runs high (1.14c, D-130). The cover is the edition's first.
 */
function fromEdition(e: Edition): Ranked | null {
  const b = e.book;
  const hardcoverId = whole(b?.id);
  const title = str(b?.title);
  if (!b || !hardcoverId || !title) return null;
  const series = [...(b.book_series ?? [])].sort((x, y) => Number(y.featured === true) - Number(x.featured === true))
    .find((s) => str(s.series?.name));
  return {
    hardcoverId, title, subtitle: subtitleOf(title, b.subtitle),
    authors: (b.contributions ?? []).flatMap((c) => (isAuthor(c.contribution) ? str(c.author?.name) ?? [] : [])),
    series: str(series?.series?.name), position: series ? position(series.position) : null,
    year: whole(b.release_year), pages: whole(b.pages) ?? whole(e.pages), coverUrl: image(e) ?? image(b),
    readers: whole(b.users_count) ?? 0, compilation: b.compilation === true,
  };
}

/**
 * The books a cached body holds, by its key: a search's `results` (its
 * `hits[].document`) or an ISBN's editions. A compilation, a book with no
 * title or no author, and a second record of one book are dropped; the rest
 * list by readers, most first.
 */
export function toBooks(key: string, body: unknown): HardcoverBook[] {
  const hits = (body as { hits?: unknown } | null)?.hits;
  const records = key.startsWith("isbn:")
    ? (Array.isArray(body) ? body as Edition[] : []).map(fromEdition)
    : (Array.isArray(hits) ? hits as { document?: SearchDoc }[] : []).map((h) => fromSearch(h?.document ?? {}));
  const seen = new Set<number>();
  const kept = records.filter((r): r is Ranked => {
    if (!r || r.compilation || r.authors.length === 0 || seen.has(r.hardcoverId)) return false;
    seen.add(r.hardcoverId);
    return true;
  });
  // Array.prototype.sort is stable: equal readers keep Hardcover's order.
  return kept.sort((a, b) => b.readers - a.readers).map((r) => ({
    hardcoverId: r.hardcoverId, title: r.title, subtitle: r.subtitle, authors: r.authors,
    series: r.series, position: r.position, year: r.year, pages: r.pages, coverUrl: r.coverUrl,
  }));
}

/** One series a book is in, as Hardcover gives it (task 5.43, D-224). */
export type HardcoverSeries = {
  seriesId: number;
  name: string;
  /** The book's position in it. */
  position: number | null;
  featured: boolean;
  /** Its main books (whole-number positions), announced ones included; null when Hardcover gives none. */
  mainBooks: number | null;
  /** Hardcover calls it complete. Its `is_completed` is true or null, never false: a series it knows is false unless it says so. */
  complete: boolean;
};

type SeriesEntry = { position?: unknown; featured?: unknown; series?: {
  id?: unknown; name?: unknown; primary_books_count?: unknown; is_completed?: unknown } | null };

/** The series one book's `book_series` names; an entry with no series id or name is dropped. */
function seriesOf(entries: unknown): HardcoverSeries[] {
  return (Array.isArray(entries) ? entries as SeriesEntry[] : []).flatMap((e) => {
    const seriesId = whole(e?.series?.id);
    const name = str(e?.series?.name);
    if (!seriesId || !name) return [];
    return [{
      seriesId, name, position: position(e.position), featured: e.featured === true,
      mainBooks: whole(e.series?.primary_books_count), complete: e.series?.is_completed === true,
    }];
  });
}

/** Each book's series, by its Hardcover id, from a books-by-id answer's `data` (BOOK_SERIES_QUERY). */
export function seriesByBook(data: unknown): Map<number, HardcoverSeries[]> {
  const list = (data as { books?: unknown } | null)?.books;
  const out = new Map<number, HardcoverSeries[]>();
  for (const b of Array.isArray(list) ? list as { id?: unknown; book_series?: unknown }[] : []) {
    const id = whole(b?.id);
    if (id) out.set(id, seriesOf(b.book_series));
  }
  return out;
}

/**
 * A series name as the pick compares it when the names aren't the same:
 * lower case, accents and punctuation gone, `&` as *and*, a leading *The* and
 * a trailing *Saga*, *Series* or *Trilogy* dropped. `etl/enrich_books.py`'s
 * `series_key` is the same.
 */
export function seriesKey(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "").replace(/ (saga|series|trilogy)$/, "");
}

/**
 * Which of a book's Hardcover series is the Ledger series `name`: the one of
 * that name (case aside), else the one whose `seriesKey` is the same; when
 * two series qualify, the featured one, else none. Never the featured series
 * alone: a book is in its universe and its reading orders too (*The Final
 * Empire* is in The Mistborn Saga, its Original Trilogy and The Cosmere).
 */
export function pickBookSeries(name: string, series: HardcoverSeries[]): HardcoverSeries | null {
  const exact = series.filter((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase());
  const key = seriesKey(name);
  const named = exact.length ? exact : key ? series.filter((s) => seriesKey(s.name) === key) : [];
  if (new Set(named.map((s) => s.seriesId)).size === 1) return named[0];
  const featured = named.filter((s) => s.featured);
  return featured.length === 1 ? featured[0] : null;
}

/** A Ledger series' Hardcover series: the one most of its books picked; a tie, or none picked, is none. */
export function pickSeries(picks: (HardcoverSeries | null)[]): HardcoverSeries | null {
  const counts = new Map<number, { s: HardcoverSeries; n: number }>();
  for (const p of picks) {
    if (p) counts.set(p.seriesId, { s: counts.get(p.seriesId)?.s ?? p, n: (counts.get(p.seriesId)?.n ?? 0) + 1 });
  }
  const ranked = [...counts.values()].sort((a, b) => b.n - a.n);
  return ranked.length && (ranked.length === 1 || ranked[0].n > ranked[1].n) ? ranked[0].s : null;
}

/** Seconds until a 429's hold ends, or 0 when there is none. */
async function heldFor(): Promise<number> {
  const [row] = await db.select({
    left: sql<number>`ceil(extract(epoch FROM ${hardcoverCache.fetchedAt}
      + (${hardcoverCache.body}->>'retryAfter')::numeric * interval '1 second' - now()))::int`,
  }).from(hardcoverCache).where(eq(hardcoverCache.key, HOLD_KEY));
  return Math.max(0, row?.left ?? 0);
}

async function keep(key: string, body: unknown) {
  await db.insert(hardcoverCache).values({ key, body })
    .onConflictDoUpdate({ target: hardcoverCache.key, set: { body, fetchedAt: sql`now()` } });
}

/** Whether `HARDCOVER_API_TOKEN` is set: without it nothing is asked. */
export function hardcoverConfigured(): boolean {
  return authorization() !== null;
}

/** `HARDCOVER_API_TOKEN` as an Authorization header (Hardcover's API page shows it with `Bearer ` already), or null. */
function authorization(): string | null {
  const token = process.env.HARDCOVER_API_TOKEN?.trim();
  if (!token) return null;
  return /^bearer\s/i.test(token) ? token : `Bearer ${token}`;
}

/** What one answer's `data` holds for its key, or undefined when it isn't that. */
function bodyOf(key: string, data: unknown): unknown {
  const d = data as { search?: { results?: unknown }; editions?: unknown } | null;
  if (key.startsWith("isbn:")) return Array.isArray(d?.editions) ? d.editions : undefined;
  let results = d?.search?.results;
  if (typeof results === "string") {
    try { results = JSON.parse(results); } catch { return undefined; }
  }
  return Array.isArray((results as { hits?: unknown })?.hits) ? results : undefined;
}

/** Hardcover's books for a query: from the cache when it is fresh, else asked once. */
export async function searchHardcover(q: string): Promise<HardcoverAnswer> {
  const auth = authorization();
  if (!auth) return { status: "unconfigured" };

  const key = queryKey(q);
  const [cached] = await db.select({ body: hardcoverCache.body }).from(hardcoverCache)
    .where(and(eq(hardcoverCache.key, key),
      gt(hardcoverCache.fetchedAt, sql`now() - make_interval(days => ${FRESH_DAYS})`)));
  if (cached) return { status: "ok", books: toBooks(key, cached.body), cached: true };

  const held = await heldFor();
  if (held > 0) return { status: "rate_limited", retryIn: held };

  const isbn = isbnOf(q);
  const request = isbn
    ? { query: EDITIONS_QUERY, variables: { isbn13: isbn.length === 13 ? [isbn] : [], isbn10: isbn.length === 10 ? [isbn] : [] } }
    : { query: SEARCH_QUERY, variables: { query: key.slice("search:".length), per_page: LIMIT } };
  const answer = await post(auth, request);
  if (answer.status !== "ok") return answer;
  const body = bodyOf(key, answer.data);
  if (body === undefined) return { status: "error" };
  await keep(key, body);
  return { status: "ok", books: toBooks(key, body), cached: false };
}

type Posted = { status: "ok"; data: unknown } | { status: "rate_limited"; retryIn: number } | { status: "error" };

/** One request to Hardcover. A 429 writes the `hold` row; a failure or an `errors` answer is `error`. */
async function post(auth: string, request: { query: string; variables: Record<string, unknown> }): Promise<Posted> {
  let res: Response;
  try {
    res = await fetch(HARDCOVER_API, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json", accept: "application/json", "user-agent": USER_AGENT },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { status: "error" };
  }
  if (res.status === 429) {
    const retryAfter = Math.max(1, Math.ceil(Number(res.headers.get("Retry-After")) || 60));
    await keep(HOLD_KEY, { retryAfter });
    return { status: "rate_limited", retryIn: retryAfter };
  }
  const answer = res.ok ? await res.json().catch(() => null) as { data?: unknown; errors?: unknown } | null : null;
  if (!answer || answer.errors) return { status: "error" };
  return { status: "ok", data: answer.data };
}

export type SeriesAnswer =
  /** `cached`: every book was served from `hardcover_cache`, no request made. */
  | { status: "ok"; byBook: Map<number, HardcoverSeries[]>; cached: boolean }
  | { status: "rate_limited"; retryIn: number }
  | { status: "error" }
  | { status: "unconfigured" };

const bookKey = (id: number) => `book:${id}`;

/**
 * What the cache holds fresh for these books (one read, no request): their
 * series, and `todo`, the books to ask for. The backfill reads it first so a
 * run whose books are all cached asks, and waits, for nothing.
 */
export async function cachedSeriesOfBooks(ids: number[]): Promise<{ byBook: Map<number, HardcoverSeries[]>; todo: number[] }> {
  const wanted = [...new Set(ids)];
  const byBook = new Map<number, HardcoverSeries[]>();
  if (!wanted.length) return { byBook, todo: [] };
  const fresh = await db.select({ key: hardcoverCache.key, body: hardcoverCache.body }).from(hardcoverCache)
    .where(and(inArray(hardcoverCache.key, wanted.map(bookKey)),
      gt(hardcoverCache.fetchedAt, sql`now() - make_interval(days => ${FRESH_DAYS})`)));
  const cachedBody = new Map(fresh.map((r) => [r.key, r.body]));
  const todo: number[] = [];
  for (const id of wanted) {
    if (cachedBody.has(bookKey(id))) byBook.set(id, seriesOf(cachedBody.get(bookKey(id))));
    else todo.push(id);
  }
  return { byBook, todo };
}

/**
 * The series of each book, by Hardcover id (task 5.43): from the cache while a
 * book's row is fresh (7 days, so each series is refreshed at most once a
 * week), the rest in one request (callers send at most SERIES_BATCH). Each
 * book is cached on its own, a book Hardcover lacks as none.
 */
export async function seriesOfBooks(ids: number[]): Promise<SeriesAnswer> {
  const auth = authorization();
  if (!auth) return { status: "unconfigured" };
  const { byBook, todo } = await cachedSeriesOfBooks(ids);
  if (!todo.length) return { status: "ok", byBook, cached: true };

  const held = await heldFor();
  if (held > 0) return { status: "rate_limited", retryIn: held };
  const answer = await post(auth, { query: BOOK_SERIES_QUERY, variables: { ids: todo } });
  if (answer.status !== "ok") return answer;
  const list = (answer.data as { books?: unknown } | null)?.books;
  if (!Array.isArray(list)) return { status: "error" };
  const raw = new Map<number, unknown>();
  for (const b of list as { id?: unknown; book_series?: unknown }[]) {
    const id = whole(b?.id);
    if (id) raw.set(id, Array.isArray(b.book_series) ? b.book_series : []);
  }
  for (const id of todo) {
    const entries = raw.get(id) ?? [];
    await keep(bookKey(id), entries);
    byBook.set(id, seriesOf(entries));
  }
  return { status: "ok", byBook, cached: false };
}
