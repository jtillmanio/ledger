// The books dashboard: Now, the quarter's shelf, On deck, the year so far and what to keep going (6.80, D-282).
import { sql } from "./index";
import type { FollowKind } from "./follow-writes";
import { bookWords } from "./query-parts";
import { STILL_TO_READ } from "./library-queries";
import type { Precision } from "@/lib/format";
import { today } from "@/lib/finish-date";

/* ── The books dashboard (task 2.2, F-22, D-40) ─────────────────────────────────────────
 * Its five slots: the book in hand or the last finish (Now), the quarter's shelf (Up next),
 * the quarter's strip (This quarter), On deck, and the year so far. The year and the quarter
 * are the caller's, from the Eastern day, so a test can fix them. */

/** A book being read or listened to, for Now. `words` is the stated count, else its pages at
 * your words per page (as plan_book_words estimates), else null; never 0. */
export type InHandBook = {
  id: string; title: string; author: string | null; pages: number | null; words: number | null;
  cover_url: string | null; status: "reading" | "listening";
  started_on: string | null; started_on_precision: Precision;
  /** It has a listen in the log (task 1.23), for the status control's headphones glyph (task 1.17b). */
  listened: boolean;
  /** *Next in* (task 2.2d): the next book in what this one is in and you follow as Reading. */
  next_in: NextIn | null;
  /** Where it sits (task 2.2g): one row per level it belongs to, outermost first; `[]` when none. */
  levels: Level[];
};

/** One of Now's *where the book sits* rows (task 2.2g): the level's name and how far along it is. */
export type Level = { kind: "universe" | "author" | "series" | "subseries"; id: string; name: string; read: number; total: number };

/** Now's *Next in {name}: {title}* (task 2.2d). */
export type NextIn = {
  id: string; title: string; kind: FollowKind; name: string;
  /** The followed thing's own id, so its name links to its page (task 5.9b, TASK-140). */
  entityId: string;
};

/** The kinds a reason can name, narrowest first: a subseries before its series, and so on. */
const REASON_ORDER = ["subseries", "series", "universe", "author", "shelf"];

/**
 * What is in hand, the hero first: the most recently started, Reading before Listening on
 * the same day, an undated start last (task 2.2's rule). Empty is *Between books*.
 * Each carries its *Next in* (task 2.2d), in the same query so the dashboard stays one wave:
 * of the things the book is in and you follow as Reading, the narrowest with a book still
 * unread (subseries, series, universe, then author; never a shelf), and that one's
 * lowest-ranked unread book (`follow_queue`), or null.
 * And its `levels` (task 2.2g, D-119), in the same query: how far along it is in its universe (or,
 * with none, its author when followed as Reading), series and subseries, read from the progress
 * views whether or not the level is followed: position is a fact, not a follow (D-108). A
 * series' total is its stated `total_books`, the others the books listed, as `bookGroupings`
 * reads them. A level with no books draws nothing.
 */
export async function booksInHand(userId: string) {
  return sql<InHandBook[]>`
    WITH hand AS (
      SELECT b.id, b.title, a.name AS author, b.page_count AS pages, b.cover_url,
             ${bookWords()} AS words,
             st.status, st.started_on, st.started_on_precision,
             EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = st.user_id AND e.book_id = b.id AND e.format = 'audio') AS listened,
             b.series_id, b.subseries_id, b.author_id, b.universe_id
      FROM book_status st
      JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN reading_settings rs ON rs.user_id = st.user_id
      WHERE st.user_id = ${userId} AND st.status IN ('reading', 'listening')
    ), fq AS MATERIALIZED (
      SELECT * FROM follow_queue WHERE user_id = ${userId}
    ), next_in AS (
      SELECT DISTINCT ON (h.book_id) h.book_id AS hand_id,
             json_build_object('id', n.book_id, 'title', nb.title, 'kind', n.kind, 'name', n.name, 'entityId', n.entity_id) AS next_in
      FROM fq h
      JOIN fq n ON n.kind = h.kind AND n.entity_id = h.entity_id
      JOIN books nb ON nb.id = n.book_id
      WHERE h.book_id IN (SELECT id FROM hand) AND h.kind <> 'shelf'
        AND (n.status IS NULL OR n.status IN ('to_read', 'unlisted'))
      ORDER BY h.book_id, array_position(${REASON_ORDER}::text[], h.kind), n.rank
    ), levels AS (
      SELECT h.id AS hand_id,
             json_agg(json_build_object('kind', l.kind, 'id', l.id, 'name', l.name, 'read', l.read, 'total', l.total)
                      ORDER BY l.ord, l.name, l.id) AS levels
      FROM hand h
      CROSS JOIN LATERAL (
        SELECT 'universe' AS kind, p.universe_id AS id, p.name, p.books_read::int AS read, p.books_listed::int AS total, 1 AS ord
        FROM universe_progress p WHERE p.user_id = ${userId} AND p.universe_id = h.universe_id
        UNION ALL
        -- The author stands in for a universe only when followed as Reading (the entry shows it so).
        SELECT 'author', p.author_id, p.name, p.books_read::int, p.books_listed::int, 1
        FROM author_progress p
        WHERE p.user_id = ${userId} AND p.author_id = h.author_id AND h.universe_id IS NULL AND p.follow_state = 'reading'
        UNION ALL
        SELECT 'series', p.series_id, p.name, p.books_read::int, p.total_books::int, 2
        FROM series_progress p WHERE p.user_id = ${userId} AND p.series_id = h.series_id
        UNION ALL
        SELECT 'subseries', p.subseries_id, p.name, p.books_read::int, p.books_listed::int, 3
        FROM subseries_progress p WHERE p.user_id = ${userId} AND p.subseries_id = h.subseries_id
      ) l
      WHERE l.total > 0
      GROUP BY h.id
    )
    SELECT hand.id, hand.title, hand.author, hand.pages, hand.cover_url, hand.words, hand.status,
           hand.started_on::text AS started_on, hand.started_on_precision, hand.listened, x.next_in,
           COALESCE(lv.levels, '[]'::json) AS levels
    FROM hand
    LEFT JOIN next_in x ON x.hand_id = hand.id
    LEFT JOIN levels lv ON lv.hand_id = hand.id
    ORDER BY hand.started_on DESC NULLS LAST, (hand.status = 'listening'), hand.title, hand.id
  `;
}

/** A book on the dashboard's shelf or in On deck. */
export type ShelfBook = {
  id: string; title: string; author: string | null; pages: number | null; words: number | null;
  cover_url: string | null; ordinal: number | null;
  /** Where it belongs, for the row's second line (`bookSub`; task 2.2j, D-134). */
  series: string | null; series_position: number | null; universe: string | null;
  /** The ids of its author, series and universe, so the line's names link to their pages (task 5.9, TASK-125). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
};

/** A book on the shelf or *On deck* with `reread`: a Read book's planned reread there (tasks 5.32, 5.39; D-206,
 * D-218), which the row tags. */
export type PlannedShelfBook = ShelfBook & { reread: boolean };

/** *Up next in Qn* (task 2.2, D-37): the quarter's books still to read, in your order, a Read book's planned
 * reread in its place, flagged (task 5.32). The first is *Between books*' offer, so one read there is skipped.
 * `period` is `2026-Q4`. */
export async function quarterShelf(userId: string, period: string) {
  return sql<PlannedShelfBook[]>`
    SELECT b.id, b.title, a.name AS author, b.page_count AS pages, b.word_count AS words, b.cover_url, pp.ordinal,
           s.name AS series, b.series_position, u.name AS universe, a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           (st.status = 'read') AS reread
    FROM plan_period pp
    JOIN book_status st ON st.user_id = pp.user_id AND st.book_id = pp.book_id AND ${sql.unsafe(STILL_TO_READ)}
    JOIN books b ON b.id = pp.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE pp.user_id = ${userId} AND pp.period = ${period}
    ORDER BY pp.ordinal, b.title, b.id
  `;
}

/** *On deck* (D-37): the `to_read` books with no year, and each Read book's reread On deck (task 5.39,
 * `listed_level`), in their rank (task 5.33, D-210), each with its ordinal, the first `limit`, and how many in all. */
export async function onDeck(userId: string, limit: number): Promise<{ rows: PlannedShelfBook[]; total: number }> {
  const rows = await sql<(PlannedShelfBook & { total: number })[]>`
    SELECT b.id, b.title, a.name AS author, b.page_count AS pages, b.word_count AS words, b.cover_url,
           l.ordinal, s.name AS series, b.series_position, u.name AS universe,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id, l.reread, COUNT(*) OVER ()::int AS total
    FROM listed_level l
    JOIN books b ON b.id = l.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE l.user_id = ${userId} AND l.level = 'on_deck'
    ORDER BY l.ordinal, b.id
    LIMIT ${limit}
  `;
  const total = rows[0]?.total ?? 0;
  for (const r of rows) delete (r as Partial<typeof r>).total;
  return { rows, total };
}

/** The read *Between books* names. `days_taken` only between two exact days (task 1.17). */
export type LastFinish = {
  id: string; title: string; author: string | null; pages: number | null; cover_url: string | null;
  finished_on: string | null; finished_on_precision: Precision; days_taken: number | null; listened: boolean;
};

/** The last finish (task 2.2, §14.2): the latest dated read, else the latest undated one, over
 * every read `book_reads` counts (the log, and a `read` status with none). Null when nothing is
 * finished: *Between books* then omits its finished line. */
export async function lastFinish(userId: string): Promise<LastFinish | null> {
  const [row] = await sql<LastFinish[]>`
    SELECT b.id, b.title, a.name AS author, b.page_count AS pages, b.cover_url,
           r.finished_on::text AS finished_on, r.finished_on_precision,
           CASE WHEN r.started_on_precision = 'exact' AND r.finished_on_precision = 'exact'
                THEN r.finished_on - r.started_on END AS days_taken,
           r.format = 'audio' AS listened
    FROM (
      SELECT e.id, e.book_id, e.finished_on, e.finished_on_precision, e.started_on, e.started_on_precision, e.format
      FROM read_events e WHERE e.user_id = ${userId} AND e.book_id IS NOT NULL
      UNION ALL
      SELECT 0, s.book_id, s.finished_on, s.finished_on_precision, NULL, 'none', 'text'
      FROM book_status s
      WHERE s.user_id = ${userId} AND s.status = 'read'
        AND NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = s.user_id AND e.book_id = s.book_id)
    ) r
    JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    ORDER BY r.finished_on DESC NULLS LAST, r.id DESC
    LIMIT 1
  `;
  return row ?? null;
}

/** *2026 so far*: three counts, all of one year. */
export type YearSoFar = { books: number; listened: number; pages: number; newAuthors: number };

/**
 * *2026 so far* (task 2.2, §14.1): the year's reads from `book_reads` (D-65: a reread counts
 * again), how many were listens (D-85), their pages summed, and the new authors: an author with a
 * read this year and none dated before it or undated. Nothing from another year counts.
 */
export async function yearSoFar(userId: string, year: number): Promise<YearSoFar> {
  const [row] = await sql<YearSoFar[]>`
    WITH r AS (
      SELECT r.finished_on, r.format, b.author_id, b.page_count
      FROM book_reads r JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
      WHERE r.user_id = ${userId}
    ), y AS (
      SELECT r.*, NOT EXISTS (
        SELECT 1 FROM r o WHERE o.author_id = r.author_id
          AND (o.finished_on IS NULL OR o.finished_on < make_date(${year}, 1, 1))) AS fresh
      FROM r WHERE extract(year FROM r.finished_on) = ${year}
    )
    SELECT COUNT(*)::int AS books, COUNT(*) FILTER (WHERE format = 'audio')::int AS listened,
           COALESCE(SUM(page_count), 0)::int AS pages,
           COUNT(DISTINCT author_id) FILTER (WHERE fresh)::int AS "newAuthors"
    FROM y
  `;
  return row;
}

/* ── Next in what you follow as Reading (task 2.2d, F-68, D-108) ─────────────────────────
 * Read from follow_next (etl/views.sql), each follow's next book. Now's *Next in* is
 * booksInHand's, from follow_queue. A book's reason names the narrowest thing it is next in. */

/** One level of a keep-going reason's path: a thing the book is in, named so it links to its page. */
export type KeepLevel = { kind: FollowKind; id: string; name: string };

/** One *Or keep going* row: a book next in something you follow as Reading, and why. */
export type KeepGoing = {
  id: string; title: string; author: string | null;
  /** Its status now, which an undo of **Start** goes back to; null with no status row. `read` only in a reread pass
   * (task 5.51), where **Start** is 1.5's *Read again*. */
  status: "to_read" | "unlisted" | "read" | null;
  /** Its follow is in a reread pass (tasks 5.50, 5.51): `read` and `total` are the pass's, and the line says *reread*. */
  pass: boolean;
  /** The reason: the narrowest follow the book is next in, and that follow's count. */
  kind: FollowKind; name: string; read: number; total: number;
  /** The followed thing's own id, so its name links to its page (task 5.9b, TASK-140). */
  entityId: string;
  /** The reason's whole path, outermost first, ending with the reason (task 5.42, D-224): a series
   * reason under its book's universe, a subseries under its book's universe and series. */
  path: KeepLevel[];
};

/**
 * *Or keep going* (task 2.2d): up to `limit` of `follow_next`'s books, one row per book with its
 * narrowest reason, the follow most recently read in first (its latest dated finish; none last),
 * then by name. The offer above it, the top of `period`'s plan, is never listed again: found
 * here by `quarterShelf`'s own rule, so the dashboard reads both in one wave. Each reason carries
 * its path (task 5.42, D-224): every wider level the book is in, followed or not (D-119), then the
 * reason; nothing narrower than the reason. An author or a shelf stands alone. A follow whose next book
 * isn't out on `day` offers nothing, never the book after it (`books_not_out`, D-280).
 */
export async function keepGoing(userId: string, period: string, limit: number, day = today()): Promise<KeepGoing[]> {
  const rows = await sql<(Omit<KeepGoing, "path"> & {
    universeId: string | null; universeName: string | null; seriesId: string | null; seriesName: string | null;
  })[]>`
    WITH offer AS (
      -- quarterShelf's first row: the quarter's lowest-ordinal book still to read, a planned reread too (task 5.32).
      SELECT pp.book_id
      FROM plan_period pp
      JOIN book_status st ON st.user_id = pp.user_id AND st.book_id = pp.book_id AND ${sql.unsafe(STILL_TO_READ)}
      JOIN books b ON b.id = pp.book_id
      WHERE pp.user_id = ${userId} AND pp.period = ${period}
      ORDER BY pp.ordinal, b.title, b.id
      LIMIT 1
    ), n AS (
      SELECT DISTINCT ON (f.book_id) f.*
      FROM follow_next f
      WHERE f.user_id = ${userId} AND f.book_id NOT IN (SELECT book_id FROM offer)
        AND f.book_id NOT IN (SELECT book_id FROM books_not_out(${userId}, ${day}::date))
      -- Two followed shelves can hold one book: the reason is then the first by name, every time.
      ORDER BY f.book_id, array_position(${REASON_ORDER}::text[], f.kind), f.name, f.entity_id
    )
    SELECT n.book_id AS id, b.title, a.name AS author, st.status, n.kind, n.name, n.read, n.total, n.pass,
           n.entity_id AS "entityId",
           bu.id AS "universeId", bu.name AS "universeName", bs.id AS "seriesId", bs.name AS "seriesName"
    FROM n
    JOIN books b ON b.id = n.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_status st ON st.user_id = n.user_id AND st.book_id = n.book_id
    -- The levels above the reason: a series' universe (the book's), a subseries' universe and the series
    -- that holds the subseries.
    LEFT JOIN book_universes bu ON n.kind IN ('series', 'subseries') AND bu.id = b.universe_id
    LEFT JOIN book_subseries ss ON n.kind = 'subseries' AND ss.id = n.entity_id
    LEFT JOIN book_series bs ON bs.id = ss.series_id
    ORDER BY n.last_read_on DESC NULLS LAST, n.name, n.kind, n.book_id
    LIMIT ${limit}
  `;
  return rows.map(({ universeId, universeName, seriesId, seriesName, ...row }) => ({
    ...row,
    path: [
      ...(universeId ? [{ kind: "universe" as const, id: universeId, name: universeName! }] : []),
      ...(seriesId ? [{ kind: "series" as const, id: seriesId, name: seriesName! }] : []),
      { kind: row.kind, id: row.entityId, name: row.name },
    ],
  }));
}
