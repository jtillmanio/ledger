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
 *
 * A book's release date (task 5.57, D-252) is asked the same way and cached as
 * `release:<id>`, for the weekly check of Coming out.
 *
 * A whole series, or everything by an author (task 5.55, D-250):
 * `listHardcover`, for `POST /api/books/search/list`, asks once by the id a
 * result carries and caches the answer as `series:<id>` or `author:<id>`.
 */
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db, hardcoverCache } from "@/db";
import { cleanKey, partOrAdaptation } from "./book-match";
import { isDay } from "./finish-date";

export const HARDCOVER_API = "https://api.hardcover.app/v1/graphql";
/** Where Hardcover's covers live: the add saves no cover from anywhere else. */
export const COVERS = "https://assets.hardcover.app/";
/** A cached answer is served this long, then asked again (D-62, as D-53). */
export const FRESH_DAYS = 7;
/** The 429's row. Every other key starts with `search:`, `isbn:`, `book:`, `release:`, `series:` or `author:`. */
export const HOLD_KEY = "hold";
/** Results a search asks for. */
export const LIMIT = 10;
/** Books a whole series or author lists at most: an author's most read (D-250). One more is asked for, to know there are more. */
export const LIST_LIMIT = { series: 200, author: 100 } as const;
const TIMEOUT_MS = 10_000;
const USER_AGENT = "Ledger/1.0 (personal reading ledger; add flow)";

const SEARCH_QUERY = `query Search($query: String!, $per_page: Int!) {
  search(query: $query, query_type: "Book", per_page: $per_page) { results }
}`;
// `contribution` is `Author` (or null, on older records) for an author, and names any other role (Illustrator, Narrator).
const EDITIONS_QUERY = `query Edition($isbn13: [String!], $isbn10: [String!]) {
  editions(where: {_or: [{isbn_13: {_in: $isbn13}}, {isbn_10: {_in: $isbn10}}]}, limit: ${LIMIT}) {
    pages release_date image { url }
    book {
      id title subtitle pages release_date release_year compilation users_count image { url }
      contributions { contribution author { id name } }
      book_series { position featured series { id name } }
    }
  }
}`;
// What a list never shows, left out by the request so its limit counts real books: Hardcover has 285 entries for
// Discworld, most of them translations that name the record they repeat (`canonical_id`). `is_partial_book` can be null.
const REAL_BOOK = "compilation: {_eq: false}, canonical_id: {_is_null: true}, _or: [{is_partial_book: {_is_null: true}}, {is_partial_book: {_eq: false}}]";
const LISTED = `id title subtitle pages release_date release_year users_count compilation is_partial_book canonical_id image { url }
      contributions { contribution author { id name } }`;
/** A series' entries, in order (the fields of both lists checked against the API on 2026-12-18). */
const SERIES_QUERY = `query Series($id: Int!, $limit: Int!) {
  series(where: {id: {_eq: $id}}) {
    id name
    book_series(where: {compilation: {_eq: false}, book: {${REAL_BOOK}}},
      order_by: [{position: asc_nulls_last}, {book: {users_count: desc}}], limit: $limit) {
      position compilation
      book { ${LISTED} }
    }
  }
}`;
/** The books an author wrote, most read first. */
const AUTHOR_QUERY = `query Author($id: Int!, $limit: Int!) {
  authors(where: {id: {_eq: $id}}) { id name }
  books(where: {${REAL_BOOK},
      contributions: {author_id: {_eq: $id}, _or: [{contribution: {_is_null: true}}, {contribution: {_eq: "Author"}}]}},
    order_by: [{users_count: desc}, {id: asc}], limit: $limit) {
    ${LISTED}
    book_series { position featured series { id name } }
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
/** Each book's release date (task 5.57), for the weekly check of Coming out: the book's, not an edition's. */
export const BOOK_RELEASE_QUERY = `query BookRelease($ids: [Int!]) {
  books(where: {id: {_in: $ids}}) { id release_date }
}`;
/** Books one request about many asks for at most. */
export const FACT_BATCH = 50;

/** One book, as Add books shows and saves it. */
export type HardcoverBook = {
  hardcoverId: number;
  title: string;
  /** Kept apart from the title, and not saved (D-89, D-99: `title: subtitle` is the same book). */
  subtitle: string | null;
  /** Every author Hardcover names, at least one; the add saves the first (D-61). */
  authors: string[];
  /** Each author's Hardcover id, in `authors`' order; null for a narrator a search names, or where the answer has none (cached before task 5.55). */
  authorIds: (number | null)[];
  series: string | null;
  /** The id of `series`; null with no series, or where the answer has none. */
  seriesId: number | null;
  position: number | null;
  year: number | null;
  /**
   * The day Hardcover gives (task 5.57; the field checked against the API on 2026-12-22), an ISBN's edition's before
   * its book's; null for none, or for an answer cached before 5.57. A 1 January or 31 December often stands for the
   * year alone, and is kept as given.
   */
  releaseDate: string | null;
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
  users_count?: unknown; release_date?: unknown; release_year?: unknown; pages?: unknown; contributions?: unknown;
  featured_series?: { position?: unknown; series?: { id?: unknown; name?: unknown } | null } | null; series_names?: unknown;
};
type Contribution = { contribution?: unknown; author?: { id?: unknown; name?: unknown } | null };
type EditionBook = Img & {
  id?: unknown; title?: unknown; subtitle?: unknown; pages?: unknown; release_date?: unknown; release_year?: unknown;
  compilation?: unknown; users_count?: unknown; is_partial_book?: unknown; canonical_id?: unknown;
  contributions?: Contribution[] | null;
  book_series?: { position?: unknown; featured?: unknown; series?: { id?: unknown; name?: unknown } | null }[] | null;
};
type Edition = Img & { pages?: unknown; release_date?: unknown; book?: EditionBook | null };

const whole = (v: unknown) => {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null;
};
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
/** A real calendar day, or null: a malformed date counts as none. */
const day = (v: unknown) => (isDay(v) ? v : null);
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

/** The authors among a book's contributions, with their ids. */
const authorsOf = (contributions: Contribution[] | null | undefined) => (contributions ?? []).flatMap((c) => {
  const name = isAuthor(c?.contribution) ? str(c?.author?.name) : null;
  return name ? [{ name, id: whole(c.author?.id) }] : [];
});

function fromSearch(d: SearchDoc): Ranked | null {
  const hardcoverId = whole(d.id);
  const title = str(d.title);
  if (!hardcoverId || !title) return null;
  const featured = str(d.featured_series?.series?.name);
  const named = Array.isArray(d.series_names) ? d.series_names.map(str).find(Boolean) ?? null : null;
  const authors = Array.isArray(d.author_names) ? d.author_names.flatMap((a) => str(a) ?? []) : [];
  const wrote = authorsOf(Array.isArray(d.contributions) ? d.contributions : []);
  return {
    hardcoverId, title, subtitle: subtitleOf(title, d.subtitle),
    authors, authorIds: authors.map((name) => wrote.find((a) => a.name === name)?.id ?? null),
    series: featured ?? named, seriesId: featured ? whole(d.featured_series?.series?.id) : null,
    position: featured ? position(d.featured_series?.position) : null,
    year: whole(d.release_year), releaseDate: day(d.release_date), pages: whole(d.pages), coverUrl: image(d),
    readers: whole(d.users_count) ?? 0, compilation: d.compilation === true,
  };
}

/** A book record, with the series Hardcover features for it, else its first. */
function fromBook(b: EditionBook | null | undefined): Ranked | null {
  const hardcoverId = whole(b?.id);
  const title = str(b?.title);
  if (!b || !hardcoverId || !title) return null;
  const series = [...(b.book_series ?? [])].sort((x, y) => Number(y.featured === true) - Number(x.featured === true))
    .find((s) => str(s.series?.name));
  const authors = authorsOf(b.contributions);
  return {
    hardcoverId, title, subtitle: subtitleOf(title, b.subtitle),
    authors: authors.map((a) => a.name), authorIds: authors.map((a) => a.id),
    series: str(series?.series?.name), seriesId: whole(series?.series?.id), position: series ? position(series.position) : null,
    year: whole(b.release_year), releaseDate: day(b.release_date), pages: whole(b.pages), coverUrl: image(b),
    readers: whole(b.users_count) ?? 0, compilation: b.compilation === true,
  };
}

/**
 * A book an ISBN found. Its page count is the book's (its default edition's,
 * usually print), else the edition's: an ISBN is often an ebook edition's,
 * whose count runs high (1.14c, D-130). The cover and the release date are
 * the edition's first: the ISBN names the copy you are waiting for.
 */
function fromEdition(e: Edition): Ranked | null {
  const book = fromBook(e.book);
  return book && { ...book, pages: book.pages ?? whole(e.pages), coverUrl: image(e) ?? book.coverUrl,
    releaseDate: day(e.release_date) ?? book.releaseDate };
}

/** A book as it is shown: without what only ranks and filters it. */
const shown = (r: Ranked): HardcoverBook => ({
  hardcoverId: r.hardcoverId, title: r.title, subtitle: r.subtitle, authors: r.authors, authorIds: r.authorIds,
  series: r.series, seriesId: r.seriesId, position: r.position, year: r.year,
  releaseDate: r.releaseDate, pages: r.pages, coverUrl: r.coverUrl,
});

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
  return kept.sort((a, b) => b.readers - a.readers).map(shown);
}

export type ListKind = keyof typeof LIST_LIMIT;

/** A whole series, or everything by an author (task 5.55, D-250). */
export type HardcoverList = {
  /** The series' or author's name; null when Hardcover has no such id. */
  name: string | null;
  /** A series' main books (whole-number positions) in order; an author's books by year, a missing year last. */
  books: HardcoverBook[];
  /** A series' novellas and extras: a fractional position, then none. Always empty for an author. */
  extras: HardcoverBook[];
  /** Hardcover has more than LIST_LIMIT: these are the first of a series, the most read of an author. */
  more: boolean;
};

type SeriesRow = { id?: unknown; name?: unknown; book_series?: { position?: unknown; compilation?: unknown; book?: EditionBook | null }[] | null };
type AuthorData = { authors?: { id?: unknown; name?: unknown }[] | null; books?: EditionBook[] | null };

/** A record a list may show: one whole book, with an author, and not a second record Hardcover has tied to the first. */
function listed(b: EditionBook | null | undefined): Ranked | null {
  const book = fromBook(b);
  if (!book || book.compilation || b?.is_partial_book === true || b?.canonical_id != null) return null;
  return book.authors.length && !partOrAdaptation(book.title) ? book : null;
}

/** Ascending, what has no number last. The sort is stable, so ties stay most read first. */
const lastIfNone = (a: number | null, b: number | null) => (a ?? Infinity) === (b ?? Infinity) ? 0 : (a ?? Infinity) - (b ?? Infinity);

/** A title as two records of one book share it (D-61); one with no Latin letter or digit has no key of its own. */
const titleKey = (b: Ranked) => cleanKey(b.title) || b.title.toLowerCase();

/** The first book of each key, so the most read of a list in readers order; none whose key is `taken`. */
function firstOfEach<K>(books: Ranked[], key: (b: Ranked) => K, taken: K[] = []): Ranked[] {
  const seen = new Set(taken);
  return books.filter((b) => !seen.has(key(b)) && seen.add(key(b)));
}

/**
 * The list a cached `series:` or `author:` body holds. Two records at one
 * whole-number position of a series are one book, the most read kept (a
 * translation Hardcover hasn't tied to its book yet); anywhere else, two of
 * one title are.
 */
export function toList(kind: ListKind, body: unknown): HardcoverList {
  const limit = LIST_LIMIT[kind];
  const byReaders = (books: (Ranked | null)[]) => books.flatMap((b) => b ?? []).sort((a, b) => b.readers - a.readers);
  if (kind === "author") {
    const { authors, books } = body as AuthorData;
    const mine = byReaders((books ?? []).slice(0, limit).map(listed));
    return {
      name: str(authors?.[0]?.name), extras: [], more: (books ?? []).length > limit,
      books: firstOfEach(mine, titleKey).sort((a, b) => lastIfNone(a.year, b.year)).map(shown),
    };
  }
  const series = (body as { series: SeriesRow[] }).series[0];
  const name = str(series?.name);
  const entries = series?.book_series ?? [];
  const all = byReaders(entries.slice(0, limit).map((e) => {
    const book = e.compilation === true ? null : listed(e.book);
    return book && { ...book, series: name, seriesId: whole(series.id), position: position(e.position) };
  }));
  const isMain = (b: Ranked) => Number.isInteger(b.position);
  const main = firstOfEach(all.filter(isMain), (b) => b.position);
  const extras = firstOfEach(all.filter((b) => !isMain(b)), titleKey, main.map(titleKey));
  const order = (a: Ranked, b: Ranked) => lastIfNone(a.position, b.position);
  return {
    name, more: entries.length > limit,
    books: main.sort(order).map(shown), extras: extras.sort(order).map(shown),
  };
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
  const d = data as { search?: { results?: unknown }; editions?: unknown; series?: unknown; authors?: unknown; books?: unknown } | null;
  if (key.startsWith("isbn:")) return Array.isArray(d?.editions) ? d.editions : undefined;
  if (key.startsWith("series:")) return Array.isArray(d?.series) ? d : undefined;
  if (key.startsWith("author:")) return Array.isArray(d?.authors) && Array.isArray(d.books) ? d : undefined;
  let results = d?.search?.results;
  if (typeof results === "string") {
    try { results = JSON.parse(results); } catch { return undefined; }
  }
  return Array.isArray((results as { hits?: unknown })?.hits) ? results : undefined;
}

type Failed = Exclude<HardcoverAnswer, { status: "ok" }>;

/** The body a key holds: from the cache when it is fresh, else asked once and kept. */
async function bodyFor(
  key: string, request: { query: string; variables: Record<string, unknown> },
): Promise<{ status: "ok"; body: unknown; cached: boolean } | Failed> {
  const auth = authorization();
  if (!auth) return { status: "unconfigured" };

  const [cached] = await db.select({ body: hardcoverCache.body }).from(hardcoverCache)
    .where(and(eq(hardcoverCache.key, key),
      gt(hardcoverCache.fetchedAt, sql`now() - make_interval(days => ${FRESH_DAYS})`)));
  if (cached) return { status: "ok", body: cached.body, cached: true };

  const held = await heldFor();
  if (held > 0) return { status: "rate_limited", retryIn: held };

  const answer = await post(auth, request);
  if (answer.status !== "ok") return answer;
  const body = bodyOf(key, answer.data);
  if (body === undefined) return { status: "error" };
  await keep(key, body);
  return { status: "ok", body, cached: false };
}

/** Hardcover's books for a query. */
export async function searchHardcover(q: string): Promise<HardcoverAnswer> {
  const key = queryKey(q);
  const isbn = isbnOf(q);
  const request = isbn
    ? { query: EDITIONS_QUERY, variables: { isbn13: isbn.length === 13 ? [isbn] : [], isbn10: isbn.length === 10 ? [isbn] : [] } }
    : { query: SEARCH_QUERY, variables: { query: key.slice("search:".length), per_page: LIMIT } };
  const answer = await bodyFor(key, request);
  return answer.status === "ok" ? { status: "ok", books: toBooks(key, answer.body), cached: answer.cached } : answer;
}

/** A whole series, or everything by an author, by its Hardcover id (task 5.55). */
export async function listHardcover(kind: ListKind, id: number): Promise<({ status: "ok" } & HardcoverList) | Failed> {
  const answer = await bodyFor(`${kind}:${id}`, {
    query: kind === "series" ? SERIES_QUERY : AUTHOR_QUERY, variables: { id, limit: LIST_LIMIT[kind] + 1 },
  });
  return answer.status === "ok" ? { status: "ok", ...toList(kind, answer.body) } : answer;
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

export type FactAnswer<T> =
  /** `cached`: every book was served from `hardcover_cache`, no request made. */
  | { status: "ok"; byBook: Map<number, T>; cached: boolean }
  | Failed;

type BookRecord = { id?: unknown; book_series?: unknown; release_date?: unknown };

/** One thing Hardcover says of a book, asked for many books at once and cached for each (`<key>:<id>`). */
export type BookFact<T> = {
  key: "book" | "release";
  query: string;
  /** What is cached; for a book Hardcover lacks, what stands for nothing. */
  body: (book: BookRecord | undefined) => unknown;
  read: (body: unknown) => T;
};

/** The series a book is in (task 5.43). */
export const SERIES_FACT: BookFact<HardcoverSeries[]> = {
  key: "book", query: BOOK_SERIES_QUERY, read: seriesOf,
  body: (b) => (Array.isArray(b?.book_series) ? b.book_series : []),
};

/** A book's release date (task 5.57), kept as given; null for none, a malformed one, or a book Hardcover lacks. */
export const RELEASE_FACT: BookFact<string | null> = {
  key: "release", query: BOOK_RELEASE_QUERY,
  body: (b) => ({ date: day(b?.release_date) }),
  read: (body) => day((body as { date?: unknown } | null)?.date),
};

/**
 * What the cache holds fresh of a fact for these books (one read, no
 * request), and `todo`, the books to ask for. The backfill reads it first so
 * a run whose books are all cached asks, and waits, for nothing.
 */
export async function cachedFact<T>(fact: BookFact<T>, ids: number[]): Promise<{ byBook: Map<number, T>; todo: number[] }> {
  const wanted = [...new Set(ids)];
  const byBook = new Map<number, T>();
  if (!wanted.length) return { byBook, todo: [] };
  const keyOf = (id: number) => `${fact.key}:${id}`;
  const fresh = await db.select({ key: hardcoverCache.key, body: hardcoverCache.body }).from(hardcoverCache)
    .where(and(inArray(hardcoverCache.key, wanted.map(keyOf)),
      gt(hardcoverCache.fetchedAt, sql`now() - make_interval(days => ${FRESH_DAYS})`)));
  const cachedBody = new Map(fresh.map((r) => [r.key, r.body]));
  const todo: number[] = [];
  for (const id of wanted) {
    if (cachedBody.has(keyOf(id))) byBook.set(id, fact.read(cachedBody.get(keyOf(id))));
    else todo.push(id);
  }
  return { byBook, todo };
}

/**
 * A fact of each book, by Hardcover id: from the cache while a book's row is
 * fresh (7 days, so each book is asked about at most once a week), the rest
 * in one request (callers send at most FACT_BATCH). Each book is cached on
 * its own, a book Hardcover lacks as none.
 */
export async function factOfBooks<T>(fact: BookFact<T>, ids: number[]): Promise<FactAnswer<T>> {
  const auth = authorization();
  if (!auth) return { status: "unconfigured" };
  const { byBook, todo } = await cachedFact(fact, ids);
  if (!todo.length) return { status: "ok", byBook, cached: true };

  const held = await heldFor();
  if (held > 0) return { status: "rate_limited", retryIn: held };
  const answer = await post(auth, { query: fact.query, variables: { ids: todo } });
  if (answer.status !== "ok") return answer;
  const list = (answer.data as { books?: unknown } | null)?.books;
  if (!Array.isArray(list)) return { status: "error" };
  const raw = new Map((list as (BookRecord | null)[]).map((b) => [whole(b?.id), b ?? undefined]));
  for (const id of todo) {
    const body = fact.body(raw.get(id));
    await keep(`${fact.key}:${id}`, body);
    byBook.set(id, fact.read(body));
  }
  return { status: "ok", byBook, cached: false };
}

/** The series of each book, by Hardcover id (task 5.43). */
export const seriesOfBooks = (ids: number[]) => factOfBooks(SERIES_FACT, ids);
