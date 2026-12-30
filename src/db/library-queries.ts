// The Library's list, its chips and the orders every book list shares (6.80, D-282).
import { sql } from "./index";
import type { OwnedFormat } from "./book-copy-writes";
import { type WithTotal, likeText, latestRead } from "./query-parts";
import type { ToReadLevel } from "./book-status-queries";
import type { Precision } from "@/lib/format";
import { parseBookListSort, parseSort, type BookList, type Dir, type Sort } from "@/lib/library-sort";
import type { ListSort } from "@/lib/list-sort";

export type BookRow = {
  id: string; title: string; author: string | null; series: string | null;
  series_position: number | null;
  /** Its universe's name (task 2.2j, D-134); null when it is in none. */
  universe: string | null;
  /** The ids of its author, series and universe, so the row's names link to their pages (task 5.9, TASK-125). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  /** The last segment of its deepest Calibre genre (task 4.5, D-98): `Romantasy`; null for a book Calibre gives none. */
  genre: string | null; word_count: number | null;
  /** `estimated` is pages × words per page, shown with a `~` (task 2.2b). */
  word_count_source: "stated" | "estimated" | null;
  status: string;
  /** The earliest year the book is planned in, from `plan_period` (task 1.7); null when none (On deck, Someday). */
  plan_year: number | null;
  /** The year a `read` book was finished, from `finished_on` (D-21); null otherwise. */
  read_year: number | null;
  /** The latest read's date and precision, for the finish-date control (task 1.5). */
  finished_on: string | null; finished_on_precision: "exact" | "approximate" | "none";
  /** The start shown (task 1.17): the read in progress's, or once Read the latest read's. */
  started_on: string | null; started_on_precision: Precision;
  /** The latest read's finish minus its start in days, when both are exact days; null otherwise. */
  days_taken: number | null;
  rating: number | null; cover_url: string | null;
  /** No external record yet (no Hardcover id; 6.19, D-94): *metadata pending* (task 1.4c). */
  pending: boolean;
  /** Its reads by eye and its listens (task 1.23, D-85), from book_reads: *Read 2× · Listened 1×*. */
  reads: number; listens: number;
  /** What you own of it (task 5.17, D-132), in this order: `physical` and `audio` from
   * the copies you own (book_copies, 5.53; once each, however many), `ebook` when Calibre has it (`calibre_id`,
   * D-90); empty for none. */
  owned: OwnedKind[];
  /** How many copies of each format you own (task 5.53): the row's `⋯` can toggle a format with one, not with two. */
  copies: Record<OwnedFormat, number>;
  /** A Read book with its reread On deck (task 5.39, D-218), which the row tags; the plan sort ranks it there. */
  reread: boolean;
};

/** The Library's *Owned* filter (task 5.17, D-132): *Physical · Audiobook · Ebook · Not owned*. */
export const OWNED_FILTERS = ["physical", "audio", "ebook", "none"] as const;
export type OwnedFilter = (typeof OWNED_FILTERS)[number];
export type OwnedKind = Exclude<OwnedFilter, "none">;

/** The Library's list. It has no year filter: a year's reading, and the reads
 * with no finish date, are Top books' (`topBooksYear`, task 3.4b, D-122, R2-08).
 * An Unlisted book (task 1.21, D-83) is listed only by a
 * search or `status: "unlisted"`, its own chip: *Everything* and the genre
 * chips leave it out. `genre` is a whole path at any level, any case: a
 * book is under it when `book_genre_levels` puts it there (task 4.5, D-98), so
 * `Fantasy` finds a book tagged only `Fantasy.Epic Fantasy`. `owned` is what you
 * own of it (task 5.17, D-132): `physical` and `audio` read the copies you own (book_copies,
 * never a wanted one, D-249), `ebook` is a `calibre_id`, `none` is none of the three; anything else filters nothing.
 * Physical, Audiobook and Ebook list Unlisted books too, as a search does (they
 * are books you have); Not owned leaves them out, as *Everything* does (owner, at
 * TASK-092's plan gate). A Parked book (task 5.15, D-105) is listed as an
 * Unlisted one is: under `status: "parked"`, its own chip, a search and the
 * three owned filters, never *Everything*, a genre chip or Not owned (owner, at
 * TASK-108's plan gate). */
export async function listBooks(
  userId: string,
  opts: {
    status?: string; genre?: string; q?: string; level?: ToReadLevel;
    /** The Library's order (task 2.2e, D-110): a name from `SORTS` and `asc` or `desc`; anything else is Series. */
    sort?: string; dir?: string;
    owned?: OwnedFilter;
  } = {},
): Promise<WithTotal<BookRow>[]> {
  const { status = null, genre = null, level = null } = opts;
  const owned = (OWNED_FILTERS as readonly string[]).includes(opts.owned ?? "") ? opts.owned! : null;
  const ownedHasUnlisted = owned !== null && owned !== "none";
  // An empty search box is no search: it must not bring the Unlisted books in.
  const q = opts.q?.trim() ? likeText(opts.q) : null;
  const { sort, dir } = parseSort(opts.sort, opts.dir);
  return sql<WithTotal<BookRow>[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           -- The row's genre (task 4.5): the last segment of its deepest direct path, ties by the path.
           (SELECT l.name FROM book_genre_levels l WHERE l.book_id = b.id AND l.direct
            ORDER BY l.depth DESC, l.genre LIMIT 1) AS genre,
           b.word_count, b.word_count_source, b.cover_url,
           (b.hardcover_id IS NULL) AS pending,
           COALESCE(st.status, 'to_read') AS status,
           CASE WHEN st.status = 'read' THEN extract(year FROM st.finished_on)::int END AS read_year,
           st.finished_on::text AS finished_on, COALESCE(st.finished_on_precision, 'none') AS finished_on_precision,
           -- The start shown (task 1.17): the read in progress's, or once Read the
           -- latest read's, since finishing moves it off book_status (data model
           -- 2.18). Days taken is computed here, never stored (Hard rule 2), and
           -- only between two exact days.
           (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text AS started_on,
           COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none')
             AS started_on_precision,
           CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
                THEN lr.finished_on - lr.started_on END AS days_taken,
           st.rating,
           pl.plan_year,
           COALESCE(rc.reads, 0) AS reads, COALESCE(rc.listens, 0) AS listens,
           array_remove(ARRAY[CASE WHEN own.physical THEN 'physical' END,
                              CASE WHEN own.audio THEN 'audio' END,
                              CASE WHEN b.calibre_id IS NOT NULL THEN 'ebook' END], NULL) AS owned,
           json_build_object('physical', own.physicals, 'audio', own.audios) AS copies,
           -- Its reread On deck (task 5.39): a probe on the plan's key, whatever the sort.
           (st.status = 'read' AND EXISTS (SELECT 1 FROM reading_plan p
             WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.period = 'on_deck' AND p.reread)) IS TRUE AS reread,
           COUNT(*) OVER ()::int AS total
    FROM books b
    LEFT JOIN authors a      ON a.id = b.author_id
    LEFT JOIN book_series s  ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    -- Joined for the search (task 5.40): a subseries' name finds its books. One row per book, like the other two.
    LEFT JOIN book_subseries ss ON ss.id = b.subseries_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    -- Plan order reads where a to-read book sits, from the view, never by parsing the period (D-37), and a Read
    -- book's reread On deck in its place there (task 5.39, listed_level).
    -- Joined for that sort only: any other, the parameter makes the join match nothing.
    LEFT JOIN listed_level tl ON ${sort === "plan"}::boolean AND tl.book_id = b.id AND tl.user_id = ${userId}
    -- A Read book's latest read: its start and days taken (task 1.17).
    ${latestRead(userId)}
    -- Its reads and listens (task 1.23): derived from the log, never stored (Hard rule 2).
    LEFT JOIN LATERAL (
      SELECT (COUNT(*) FILTER (WHERE r.format = 'text'))::int AS reads,
             (COUNT(*) FILTER (WHERE r.format = 'audio'))::int AS listens
      FROM book_reads r
      WHERE r.user_id = ${userId} AND r.book_id = b.id
    ) rc ON true
    -- A book can be planned in two years (Light Bringer: 2026 and 2027), so
    -- collapse to the earliest to keep one row per book (R2-06). The year is
    -- plan_period's, never parsed from the period here (task 1.7).
    LEFT JOIN LATERAL (
      SELECT MIN(pp.year) AS plan_year FROM plan_period pp
      WHERE pp.book_id = b.id AND pp.user_id = ${userId}
    ) pl ON true
    -- What you own on paper and by ear (tasks 5.17, 5.53): index probes, one answer per format, never stored on the book.
    LEFT JOIN LATERAL (
      SELECT COALESCE(bool_or(oc.format = 'physical'), false) AS physical,
             COALESCE(bool_or(oc.format = 'audio'), false) AS audio,
             (COUNT(*) FILTER (WHERE oc.format = 'physical'))::int AS physicals,
             (COUNT(*) FILTER (WHERE oc.format = 'audio'))::int AS audios
      FROM book_copies oc
      WHERE oc.book_id = b.id AND oc.state = 'own'
    ) own ON true
    WHERE b.deleted_at IS NULL
      -- The Reading chip is every read in progress, by eye or by ear (task 1.23).
      AND (${status}::text IS NULL OR COALESCE(st.status,'to_read') = ${status}
           OR (${status} = 'reading' AND st.status = 'listening'))
      -- Unlisted and Parked are off your list (tasks 1.21, 5.15): only their chip, a search or an owned filter lists them.
      AND (${status}::text IS NOT NULL OR ${q}::text IS NOT NULL OR ${ownedHasUnlisted}::boolean
           OR st.status IS NULL OR st.status NOT IN ('unlisted', 'parked'))
      AND (${genre}::text  IS NULL
           OR EXISTS (SELECT 1 FROM book_genre_levels l
                      WHERE l.book_id = b.id AND lower(l.genre COLLATE "default") = lower(${genre})))
      -- The search matches the title and the author, and the series', the subseries' and the universe's name
      -- (task 5.40, D-218), so a series' books list together, in the Library's sort.
      AND (${q}::text     IS NULL OR b.title ILIKE '%' || ${q} || '%'
                                   OR a.name  ILIKE '%' || ${q} || '%'
                                   OR s.name  ILIKE '%' || ${q} || '%'
                                   OR ss.name ILIKE '%' || ${q} || '%'
                                   OR u.name  ILIKE '%' || ${q} || '%')
      -- The To read filter's level (task 1.9): the level to_read_level assigns, Someday included.
      AND (${level}::text  IS NULL
           OR EXISTS (SELECT 1 FROM to_read_level l
                      WHERE l.user_id = ${userId} AND l.book_id = b.id AND l.level = ${level}))
      -- The Owned filter (task 5.17, D-132): the ebook is Calibre's, never a row.
      AND (${owned}::text IS NULL
           OR (${owned} = 'physical' AND own.physical)
           OR (${owned} = 'audio' AND own.audio)
           OR (${owned} = 'ebook' AND b.calibre_id IS NOT NULL)
           OR (${owned} = 'none' AND NOT own.physical AND NOT own.audio AND b.calibre_id IS NULL))
    ORDER BY ${sql.unsafe(libraryOrder(sort, dir))}
    LIMIT 500
  `;
}

/**
 * The Library's ORDER BY (task 2.2e, D-110). Each key is `(key IS NULL), key
 * <dir>`, so a book with no value is last in either direction, and `b.id`
 * closes the order so a reversal is exact. The text is built from this table
 * and a two-valued direction: nothing the user typed reaches it.
 */
const LIBRARY_KEYS: Record<Sort, { lead?: string; keys: string[] }> = {
  series: { keys: ["s.name", "b.series_position", "b.title"] },
  title: { keys: ["b.title"] },
  author: { keys: ["a.name", "b.title"] },
  length: { keys: ["b.word_count", "b.title"] },
  published: { keys: ["b.published_year", "b.title"] },
  finished: { keys: ["st.finished_on", "b.title"] },
  // A book that is not to read is after every planned one whichever way it runs, but for a Read book's reread
  // On deck, ranked there (task 5.39, `listed_level`). Then year by
  // year (On deck and Someday have no year, so they close the list): a year's quarters by quarter
  // and ordinal, its bare-year books after Q4, then On deck in its rank (task 5.33) before Someday
  // (reversed with the direction, so *Last to first* has Someday before On deck; both stay after
  // every dated book). Someday's key comes before the ordinal, which a NULL would put last either way.
  plan: {
    lead: "(tl.book_id IS NULL)",
    keys: ["tl.year", "COALESCE(tl.quarter, 5)", "(tl.level = 'someday')", "tl.ordinal", "b.title"],
  },
};

function libraryOrder(sort: Sort, dir: Dir): string {
  const { lead, keys } = LIBRARY_KEYS[sort];
  const d = dir === "asc" ? "ASC" : "DESC";
  return [...(lead ? [lead] : []), ...keys.map((k) => `(${k} IS NULL), ${k} ${d}`), `b.id ${d}`].join(", ");
}

/**
 * A book list's ORDER BY (task 5.48, D-227 (2)): its own order (`own`, the query's `ORDER BY` today) with no sort
 * named, else the Library's for the sort chosen (`libraryOrder`, the same keys, so each list reads `b`, `a`, `s` and,
 * where it offers *Finished*, `st`). `parseBookListSort` passes only the list's own sorts, so a sort the list doesn't
 * offer, or an unknown direction, is `own`; nothing the user typed reaches the text.
 */
export function bookListOrder(list: BookList, own: string, sort?: unknown, dir?: unknown): string {
  const order = parseBookListSort(list, sort, dir);
  return order ? libraryOrder(order.sort, order.dir) : own;
}

/** What a group list's rows are sorted on (task 5.47): its columns as SQL, from the query itself, never typed. */
type GroupCols = {
  read: string; total: string;
  /** The latest dated read, NULL with none. */
  last: string;
  /** *Name*'s keys, each run in the chosen direction. */
  name: string[];
  /** *In progress first*'s bucket (Series and Universes): 0 in progress, 1 not started, 2 complete. */
  bucket?: string;
  /** The list's tie-break today, after every other sort's key: its exact order with no sort named. */
  tie: string;
};

/**
 * A group list's ORDER BY (task 5.47, D-227 (2)), built as `libraryOrder` is: from the list's columns and a
 * two-valued direction, so nothing the user typed reaches it. A key that can be NULL is `(key IS NULL), key <dir>`,
 * so a row never read (or with nothing on it) is last in either direction; then the list's tie-break, A to Z
 * whichever way the key runs. *Recently read* descending and *In progress first* ascending are each list's order
 * today, key for key. `parseListSort` passes only the list's own sorts, so *In progress first* never reaches a
 * list with no bucket; if it did, it would read as *Recently read*.
 */
export function listOrder(sort: ListSort, dir: Dir, c: GroupCols): string {
  const d = dir === "asc" ? "ASC" : "DESC";
  const nullable = (k: string) => `(${k} IS NULL), ${k} ${d}`;
  switch (sort) {
    case "in-progress": return c.bucket ? `${c.bucket} ${d}, ${c.tie}` : listOrder("recent", "desc", c);
    case "name": return c.name.map((k) => `${k} ${d}`).join(", ");
    case "most-read": return `${nullable(`${c.read}::numeric / NULLIF(${c.total}, 0)`)}, ${c.tie}`;
    case "fewest-left": return `GREATEST(${c.total} - ${c.read}, 0) ${d}, ${c.tie}`;
    default: return `${nullable(c.last)}, ${c.tie}`;
  }
}

/**
 * Whether a plan row is a book still to read there (task 5.32): a To read book's, or a Read book's planned reread
 * (`reading_plan.reread`, D-206). A Read book's other rows are where it was planned and read. Needs the plan row as
 * `pp` (`plan_period`) and its book's status as `st`.
 */
export const STILL_TO_READ = "(st.status = 'to_read' OR (st.status = 'read' AND pp.reread))";

/** How many live books are Parked, as a piece of `listCounts`' statement and of `parkedReview`'s (6.82): `parkedBooks`' own rule. */
export const parkedBookCount = (userId: string) => sql`(SELECT COUNT(*)::int
       FROM book_status st
       JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
       WHERE st.user_id = ${userId} AND st.status = 'parked')`;

/** A Library genre chip (task 4.5): a top-level genre and how many listed books are under it. */
export type GenreChip = { genre: string; books: number };

/**
 * The Library's chips, in one query (the page's budget, task 0.9): `unlisted`,
 * the live books that are Unlisted (task
 * 1.21), for the *Unlisted · N* chip, hidden at zero; and `genres`, the
 * top-level genres of the books *Everything* lists, from `book_genre_levels`
 * (task 4.5, D-98: Calibre's; a book with none makes no chip), most books first, one chip
 * per genre whatever its case. An Unlisted book makes no chip, as the genre
 * filter would not list it. `parked` (task 5.15) counts the live Parked books,
 * for TASK-109's *Parked · N* chip; a Parked book makes no genre chip either.
 */
export async function listCounts(userId: string): Promise<{ unlisted: number; parked: number; genres: GenreChip[] }> {
  const [row] = await sql<{ unlisted: number; parked: number; genres: GenreChip[] }[]>`
    SELECT
      (SELECT COUNT(*)::int
       FROM book_status st
       JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
       WHERE st.user_id = ${userId} AND st.status = 'unlisted') AS unlisted,
      ${parkedBookCount(userId)} AS parked,
      (SELECT COALESCE(json_agg(json_build_object('genre', c.genre, 'books', c.books)
                                ORDER BY c.books DESC, lower(c.genre COLLATE "default"), c.genre), '[]'::json)
       FROM (SELECT min(l.genre) AS genre, COUNT(DISTINCT l.book_id)::int AS books
             FROM book_genre_levels l
             LEFT JOIN book_status st ON st.book_id = l.book_id AND st.user_id = ${userId}
             WHERE l.depth = 1 AND (st.status IS NULL OR st.status NOT IN ('unlisted', 'parked'))
             GROUP BY lower(l.genre COLLATE "default")) c) AS genres
  `;
  return row;
}
