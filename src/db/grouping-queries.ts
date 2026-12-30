// The series, author and universe pages, and the lists of series and universes (6.80, D-282).
import { sql } from "./index";
import type { FollowState } from "./follow-writes";
import { latestRead } from "./query-parts";
import { bookListOrder, listOrder } from "./library-queries";
import { type FollowPassCount, PASS_JSON } from "./follow-queries";
import type { Precision } from "@/lib/format";
import type { Dir } from "@/lib/library-sort";
import type { ListSort } from "@/lib/list-sort";

/** The book a series names next (task 5.9): its id, title and `series_position` (NULL when it has none). */
export type SeriesNext = { id: string; title: string; position: number | null };

/** A series on the Series list (task 5.9): how far through it you are and the next book to read. */
export type SeriesSummary = {
  id: string; name: string; author: string | null;
  /** `series_progress`'s counts: live books only; `total` is the stated total, else the live books listed. */
  read: number; total: number;
  /** The lowest-position live book you have neither read, started nor set aside; none once it is complete. */
  next: SeriesNext | null;
};

/**
 * Every series you have a live book in (task 5.9; mockup `series`), in progress first, then not started,
 * then complete, each by name. Counts come from `series_progress` (a NULL stated total counts the books
 * listed; a removed book is on no count, hard rule 4). The next unread is `follow_next`'s status set (NULL,
 * `to_read` or `unlisted`) at the lowest `series_position`, a book with none after every positioned one.
 * Unlike `follow_next`, a book in hand (reading, listening) or a DNF is skipped, not blocking: the next
 * eligible book is named (task 5.9 decision 3). A complete series has none. A series with more read than its
 * stated total (4 / 3) is complete. All derived here, never stored (hard rule 2). The only list that reads
 * `series_progress` now: the Library's own Series section and its `seriesProgress` were removed in task 5.9's
 * third part (TASK-125).
 *
 * `sort` and `dir` are the list's *Sort* (task 5.47, D-227 (2); `listOrder`): *In progress first* (the order above,
 * the default), *Recently read* (the latest dated finish over its live books, `book_reads`), *Name*, *Most read*
 * (read ÷ total) or *Fewest left* (total less read), on the row's own `read / total`.
 */
export async function seriesList(
  userId: string, show: SeriesShow = "all", sort: ListSort = "in-progress", dir: Dir = "asc",
): Promise<SeriesSummary[]> {
  const order = listOrder(sort, dir, {
    read: "p.books_read", total: "p.total_books", last: "lr.last_on",
    name: [`lower(p.name COLLATE "default")`, "p.series_id"],
    bucket: "CASE WHEN p.books_read >= p.total_books THEN 2 WHEN p.books_read = 0 THEN 1 ELSE 0 END",
    tie: `lower(p.name COLLATE "default"), p.series_id`,
  });
  return sql<SeriesSummary[]>`
    SELECT p.series_id AS id, p.name, p.author, p.books_read::int AS read, p.total_books::int AS total,
           CASE WHEN p.books_read >= p.total_books THEN NULL ELSE n.next END AS next
    FROM series_progress p
    -- The latest dated finish over its live books, read only for *Recently read*.
    LEFT JOIN LATERAL (
      SELECT MAX(r.finished_on) AS last_on
      FROM books lb JOIN book_reads r ON r.book_id = lb.id AND r.user_id = ${userId}
      WHERE ${sort === "recent"}::boolean AND lb.series_id = p.series_id AND lb.deleted_at IS NULL
    ) lr ON true
    LEFT JOIN LATERAL (
      SELECT json_build_object('id', b.id, 'title', b.title, 'position', b.series_position) AS next
      FROM books b
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE b.series_id = p.series_id AND b.deleted_at IS NULL
        AND (st.status IS NULL OR st.status IN ('to_read', 'unlisted'))
      ORDER BY b.series_position NULLS LAST, b.title, b.id
      LIMIT 1
    ) n ON true
    WHERE p.user_id = ${userId} AND p.books_listed > 0
      AND (${show === "all"}::boolean OR p.follow_state IN ('tracking', 'reading') OR EXISTS (
        SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
        WHERE sb.series_id = p.series_id AND sb.deleted_at IS NULL
          AND ss.status IN ('read', 'reading', 'listening', 'dnf')))
    ORDER BY ${sql.unsafe(order)}`;
}

/** The Series list's two cuts (task 5.9c): *Started* (the default) or *All*. */
export type SeriesShow = "started" | "all";

/** `?show=`: only `all` is All; anything else, an array or nothing is Started, so a hand-typed value never breaks the page. */
export function parseSeriesShow(raw: string | string[] | undefined): SeriesShow {
  return raw === "all" ? "all" : "started";
}

/**
 * How many series each cut of the Series list holds, for the chips (task 5.9c): one aggregate over the same
 * rows. A series is *started* (D-26 keeps "read" meaning the book) when you follow it (`tracking` or `reading`;
 * a stored `off` already reads NULL in `series_progress`) or a live book in it is read, in hand (reading,
 * listening) or a DNF; to-read, unlisted, parked and unmarked books alone do not start it. The same test is
 * `seriesList`'s cut, written out in both because the query-budget harness counts a nested `sql` fragment as a
 * query. Derived here, never stored (hard rule 2); a removed book counts for nothing (hard rule 4).
 */
export async function seriesCounts(userId: string): Promise<{ started: number; all: number; universes: number }> {
  const [row] = await sql<{ started: number; all: number; universes: number }[]>`
    SELECT COUNT(*) FILTER (WHERE p.follow_state IN ('tracking', 'reading') OR EXISTS (
             SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
             WHERE sb.series_id = p.series_id AND sb.deleted_at IS NULL
               AND ss.status IN ('read', 'reading', 'listening', 'dnf')))::int AS started,
           COUNT(*)::int AS "all",
           (SELECT COUNT(*)::int FROM universe_progress up
            WHERE up.user_id = ${userId} AND up.books_listed > 0) AS universes
    FROM series_progress p
    WHERE p.user_id = ${userId} AND p.books_listed > 0`;
  return row;
}

/** A universe on the Universes list (task 5.11b): how far through it you are, its follow and how many series it holds. */
export type UniverseSummary = {
  id: string; name: string;
  /** `universe_progress`'s counts: live books only; a universe has no stated total, so `total` is the live books listed. */
  read: number; total: number;
  /** `follow_state`: null for no follow and for a stored `off` (D-117). */
  followState: FollowState | null;
  /** Its live books neither read nor DNF: *On hold* (D-118) reads this, as the universe's own page does. */
  unread: number;
  /** The distinct series its live books are in; a book in none counts for nothing. */
  series: number;
};

/**
 * Every universe you have a live book in (task 5.11b; mockup `universes`): *Started* (the page's own address) or
 * *All*, in progress first, then not started, then complete, each by name, as `seriesList`. Counts and the
 * follow come from `universe_progress` (a removed book is on neither count, hard rule 4), `unread` as
 * `universePage` reads it. A universe is *started* when you follow it (`tracking` or `reading`; a stored `off`
 * already reads NULL) or a live book in it is read, in hand (reading, listening) or a DNF, the cut `seriesList`
 * makes of a series; Calibre's `#superseries` alone says which books are in one (D-90). All derived here,
 * never stored (hard rule 2). `sort` and `dir` are the list's *Sort*, as `seriesList`'s (task 5.47).
 */
export async function universesList(
  userId: string, show: SeriesShow = "all", sort: ListSort = "in-progress", dir: Dir = "asc",
): Promise<UniverseSummary[]> {
  const order = listOrder(sort, dir, {
    read: "p.books_read", total: "p.books_listed", last: "lr.last_on",
    name: [`lower(p.name COLLATE "default")`, "p.universe_id"],
    bucket: "CASE WHEN p.books_read >= p.books_listed THEN 2 WHEN p.books_read = 0 THEN 1 ELSE 0 END",
    tie: `lower(p.name COLLATE "default"), p.universe_id`,
  });
  return sql<UniverseSummary[]>`
    SELECT p.universe_id AS id, p.name, p.books_read::int AS read, p.books_listed::int AS total,
           p.follow_state AS "followState",
           (SELECT COUNT(*)::int FROM books k
            LEFT JOIN book_status ks ON ks.book_id = k.id AND ks.user_id = ${userId}
            WHERE k.universe_id = p.universe_id AND k.deleted_at IS NULL
              AND (ks.status IS NULL OR ks.status NOT IN ('read', 'dnf'))) AS unread,
           (SELECT COUNT(DISTINCT k.series_id)::int FROM books k
            WHERE k.universe_id = p.universe_id AND k.deleted_at IS NULL) AS series
    FROM universe_progress p
    LEFT JOIN LATERAL (
      SELECT MAX(r.finished_on) AS last_on
      FROM books lb JOIN book_reads r ON r.book_id = lb.id AND r.user_id = ${userId}
      WHERE ${sort === "recent"}::boolean AND lb.universe_id = p.universe_id AND lb.deleted_at IS NULL
    ) lr ON true
    WHERE p.user_id = ${userId} AND p.books_listed > 0
      AND (${show === "all"}::boolean OR p.follow_state IN ('tracking', 'reading') OR EXISTS (
        SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
        WHERE sb.universe_id = p.universe_id AND sb.deleted_at IS NULL
          AND ss.status IN ('read', 'reading', 'listening', 'dnf')))
    ORDER BY ${sql.unsafe(order)}`;
}

/**
 * How many universes each cut of the Universes list holds, for the chips, and how many series the Series tab
 * names (task 5.11b): one statement, the same rows as `universesList`, the test written out in both for the
 * query-budget harness's sake (as `seriesCounts`). A removed book counts for nothing (hard rule 4).
 */
export async function universeCounts(userId: string): Promise<{ started: number; all: number; series: number }> {
  const [row] = await sql<{ started: number; all: number; series: number }[]>`
    SELECT COUNT(*) FILTER (WHERE p.follow_state IN ('tracking', 'reading') OR EXISTS (
             SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
             WHERE sb.universe_id = p.universe_id AND sb.deleted_at IS NULL
               AND ss.status IN ('read', 'reading', 'listening', 'dnf')))::int AS started,
           COUNT(*)::int AS "all",
           (SELECT COUNT(*)::int FROM series_progress sp
            WHERE sp.user_id = ${userId} AND sp.books_listed > 0) AS series
    FROM universe_progress p
    WHERE p.user_id = ${userId} AND p.books_listed > 0`;
  return row;
}

/** A live book on one series' page (task 5.9): where it sits, your status for it and the dates the Library row shows. */
export type SeriesBook = {
  id: string; title: string; position: number | null; coverUrl: string | null;
  /** The raw `book_status.status`; null with no row (not on your list). */
  status: string | null;
  /** `to_read_level`'s level and period, for the status tag (*Q1 2027*, *Someday*); null unless the book is to-read. */
  level: string | null; period: string | null;
  /** The start shown (the read in progress's, or the latest read's once Read) and the finish stored on the status, with their precisions, as `listBooks` reads them (task 1.17). */
  started_on: string | null; started_on_precision: Precision;
  finished_on: string | null; finished_on_precision: Precision;
  days_taken: number | null;
};

/** One series' page (task 5.9): its counts and follow, its live books in order, the gap positions and the next unread. */
export type SeriesPageData = {
  id: string; name: string; author: string | null;
  /** `series_progress`'s counts, as the list shows them. */
  read: number; total: number;
  /** Its live books neither read nor DNF: the follow control's *On hold* reads this (task 2.2h, D-118). */
  unread: number;
  /** `follow_state`: null for no follow and for a stored `off`. */
  followState: FollowState | null;
  /** Its reread pass's count (task 5.50), null with no pass: the follow control reads it. */
  pass: FollowPassCount | null;
  /** Live books by `series_position`, a book with none after every positioned one, then title, then id. */
  books: SeriesBook[];
  /** The whole numbers 1…the stated total no live book holds, ascending; empty with no stated total. */
  gaps: number[];
  /** The book the page marks *Next up*: `seriesList`'s rule; null for a complete series. */
  nextId: string | null;
};

/**
 * One series' page (task 5.9; mockup `series`), or null when there is no such series. One read: the counts
 * and follow from `series_progress` (your own row, since it is one per user), the live books with their
 * status and dates as `listBooks` reads them (a soft-deleted book is on no list and leaves its position a
 * gap, hard rule 4), and the gaps, which are derived here and never stored (hard rule 2): each whole number
 * from 1 to the *stated* `total_books` that no live book sits at exactly. A fractional position (*2.5*) is
 * a book, never a gap, and with no stated total there are no gaps. The next unread is `seriesList`'s rule
 * (task 5.9 decision 3): the first book in order with no status, `to_read` or `unlisted`; a book in hand or
 * a DNF is skipped; a complete series (`read >= total`) has none. A series with no live books answers its
 * name and empty lists, which the page draws as an empty state.
 */
export async function seriesPage(userId: string, seriesId: string): Promise<SeriesPageData | null> {
  const [row] = await sql<(Omit<SeriesPageData, "nextId">)[]>`
    SELECT p.series_id AS id, p.name, p.author, p.books_read::int AS read, p.total_books::int AS total,
           p.follow_state AS "followState", ${sql.unsafe(PASS_JSON)} AS pass,
           (SELECT COUNT(*)::int FROM books k
            LEFT JOIN book_status ks ON ks.book_id = k.id AND ks.user_id = ${userId}
            WHERE k.series_id = p.series_id AND k.deleted_at IS NULL
              AND (ks.status IS NULL OR ks.status NOT IN ('read', 'dnf'))) AS unread,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', b.id, 'title', b.title, 'position', b.series_position, 'coverUrl', b.cover_url,
               'status', st.status, 'level', tl.level, 'period', tl.period,
               'started_on', (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text,
               'started_on_precision',
                 COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none'),
               'finished_on', st.finished_on::text,
               'finished_on_precision', COALESCE(st.finished_on_precision, 'none'),
               'days_taken', CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
                                  THEN lr.finished_on - lr.started_on END)
               ORDER BY b.series_position NULLS LAST, b.title, b.id)
             FROM books b
             LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
             LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
             -- A Read book's latest read: its start and days taken (task 1.17), as the Library row.
             ${latestRead(userId)}
             WHERE b.series_id = p.series_id AND b.deleted_at IS NULL), '[]'::json) AS books,
           COALESCE((
             SELECT json_agg(g ORDER BY g)
             FROM generate_series(1, bs.total_books) g
             WHERE NOT EXISTS (SELECT 1 FROM books k
                               WHERE k.series_id = p.series_id AND k.deleted_at IS NULL AND k.series_position = g)
           ), '[]'::json) AS gaps
    FROM series_progress p
    JOIN book_series bs ON bs.id = p.series_id
    WHERE p.series_id = ${seriesId} AND p.user_id = ${userId}`;
  if (!row) return null;
  const inHand = (b: SeriesBook) => b.status === null || b.status === "to_read" || b.status === "unlisted";
  const nextId = row.read >= row.total ? null : (row.books.find(inHand)?.id ?? null);
  return { ...row, nextId };
}

/** A live book on an author's or a universe's page (task 5.11): a series page's row, and where else it sits. */
export type GroupingBook = SeriesBook & {
  /** `published_year`: an author's page orders by it and prints it where a series page prints `#n`. */
  year: number | null;
  seriesId: string | null; series: string | null; seriesPosition: number | null;
  universe: string | null;
};

/**
 * An author's or a universe's page (task 5.11; D-42, D-43): its counts and follow, its live books in order,
 * and the next unread. `position` on each book is its `universe_position` on a universe's page and null on an
 * author's.
 */
export type GroupingPageData = {
  kind: "author" | "universe";
  id: string; name: string;
  /** `author_progress`'s or `universe_progress`'s counts: neither has a stated total, so the total is the live books. */
  read: number; total: number;
  /** Its live books neither read nor DNF: the follow control's *On hold* reads this (task 2.2h, D-118). */
  unread: number;
  /** `follow_state`: null for no follow, and for a universe's stored `off` (D-117, D-127). */
  followState: FollowState | null;
  /** A universe's reread pass's count (task 5.50), null with no pass; always null for an author, who has none. */
  pass: FollowPassCount | null;
  books: GroupingBook[];
  /** The book the page marks *Next up*; null when everything is read. */
  nextId: string | null;
};

/**
 * The next unread (task 5.11): `seriesPage`'s rule, the first book in the page's order with no status, to read
 * or Unlisted, a book in hand or a DNF passed over. `follow_next` differs while you are mid-book: it names
 * nothing when the first open book is in hand, where the page marks the next one after it.
 */
function groupingNext(row: Omit<GroupingPageData, "nextId">): GroupingPageData {
  const unread = (b: GroupingBook) => b.status === null || b.status === "to_read" || b.status === "unlisted";
  return { ...row, nextId: row.read >= row.total ? null : (row.books.find(unread)?.id ?? null) };
}

/**
 * One author's page (task 5.11; mockup `author`), or null when there is no such author. One read, as
 * `seriesPage`: the counts and follow from `author_progress` (your row), and the live books in
 * `follow_queue`'s order for an author, `published_year` (none last), then title, then id. A soft-deleted
 * book is on no count and no list (hard rule 4). Everything is derived; nothing is stored (hard rule 2). `sort` and
 * `dir` are the page's *Sort* (task 5.48; `bookListOrder`): with none, *By year*, the order above; the next unread
 * is the first unread in the order drawn.
 */
export async function authorPage(userId: string, authorId: string, sort?: unknown, dir?: unknown): Promise<GroupingPageData | null> {
  const order = bookListOrder("author", "b.published_year NULLS LAST, b.title, b.id", sort, dir);
  const [row] = await sql<(Omit<GroupingPageData, "nextId">)[]>`
    SELECT 'author' AS kind, p.author_id AS id, p.name, p.books_read::int AS read, p.books_listed::int AS total,
           p.follow_state AS "followState", NULL::json AS pass,
           (SELECT COUNT(*)::int FROM books k
            LEFT JOIN book_status ks ON ks.book_id = k.id AND ks.user_id = ${userId}
            WHERE k.author_id = p.author_id AND k.deleted_at IS NULL
              AND (ks.status IS NULL OR ks.status NOT IN ('read', 'dnf'))) AS unread,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', b.id, 'title', b.title, 'position', NULL, 'coverUrl', b.cover_url,
               'year', b.published_year, 'seriesId', b.series_id, 'series', s.name,
               'seriesPosition', b.series_position, 'universe', u.name,
               'status', st.status, 'level', tl.level, 'period', tl.period,
               'started_on', (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text,
               'started_on_precision',
                 COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none'),
               'finished_on', st.finished_on::text,
               'finished_on_precision', COALESCE(st.finished_on_precision, 'none'),
               'days_taken', CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
                                  THEN lr.finished_on - lr.started_on END)
               ORDER BY ${sql.unsafe(order)})
             FROM books b
             LEFT JOIN book_series s     ON s.id = b.series_id
             LEFT JOIN book_universes u  ON u.id = b.universe_id
             LEFT JOIN book_status st    ON st.book_id = b.id AND st.user_id = ${userId}
             LEFT JOIN to_read_level tl  ON tl.book_id = b.id AND tl.user_id = ${userId}
             ${latestRead(userId)}
             WHERE b.author_id = p.author_id AND b.deleted_at IS NULL), '[]'::json) AS books
    FROM author_progress p
    WHERE p.author_id = ${authorId} AND p.user_id = ${userId}`;
  return row ? groupingNext(row) : null;
}

/**
 * One universe's page (task 5.11; mockup `author`), or null when there is no such universe. As `authorPage`,
 * from `universe_progress`, the books in `follow_queue`'s order for a universe: `universe_position` (none
 * last), then title, then id. Which books are in a universe is Calibre's `#superseries` alone (D-90), set by
 * 4.4's sync; a universe with none answers its name and no books, drawn as an empty state.
 */
export async function universePage(userId: string, universeId: string): Promise<GroupingPageData | null> {
  const [row] = await sql<(Omit<GroupingPageData, "nextId">)[]>`
    SELECT 'universe' AS kind, p.universe_id AS id, p.name, p.books_read::int AS read, p.books_listed::int AS total,
           p.follow_state AS "followState", ${sql.unsafe(PASS_JSON)} AS pass,
           (SELECT COUNT(*)::int FROM books k
            LEFT JOIN book_status ks ON ks.book_id = k.id AND ks.user_id = ${userId}
            WHERE k.universe_id = p.universe_id AND k.deleted_at IS NULL
              AND (ks.status IS NULL OR ks.status NOT IN ('read', 'dnf'))) AS unread,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', b.id, 'title', b.title, 'position', b.universe_position, 'coverUrl', b.cover_url,
               'year', b.published_year, 'seriesId', b.series_id, 'series', s.name,
               'seriesPosition', b.series_position, 'universe', p.name,
               'status', st.status, 'level', tl.level, 'period', tl.period,
               'started_on', (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text,
               'started_on_precision',
                 COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none'),
               'finished_on', st.finished_on::text,
               'finished_on_precision', COALESCE(st.finished_on_precision, 'none'),
               'days_taken', CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
                                  THEN lr.finished_on - lr.started_on END)
               ORDER BY b.universe_position NULLS LAST, b.title, b.id)
             FROM books b
             LEFT JOIN book_series s     ON s.id = b.series_id
             LEFT JOIN book_status st    ON st.book_id = b.id AND st.user_id = ${userId}
             LEFT JOIN to_read_level tl  ON tl.book_id = b.id AND tl.user_id = ${userId}
             ${latestRead(userId)}
             WHERE b.universe_id = p.universe_id AND b.deleted_at IS NULL), '[]'::json) AS books
    FROM universe_progress p
    WHERE p.universe_id = ${universeId} AND p.user_id = ${userId}`;
  return row ? groupingNext(row) : null;
}
