// One book, for its sheet and its page: its facts, its reads and the copies you own (6.80, D-282).
import { sql } from "./index";
import type { BookCopy } from "./book-copy-writes";
import { ownedFormats, latestRead } from "./query-parts";
import type { OwnedKind } from "./library-queries";
import type { ToReadLevel } from "./book-status-queries";
import { type NameDifference, bookNameDifferences } from "./collection-queries";
import type { Precision } from "@/lib/format";

/** One finished read of a book, as the status control's *All reads* lists it (task 1.17b). */
export type BookRead = {
  id: number;
  /** `audio` is a listen (task 1.23, D-85). */
  format: "text" | "audio";
  started_on: string | null; started_on_precision: Precision;
  finished_on: string | null; finished_on_precision: Precision;
  /** Which of your copies a listen was (task 5.53, D-249); null when not said, and for a text read. */
  copy_id: number | null;
};

/**
 * A book's reads, oldest first (task 1.17b, D-131): its `read_events` rows by
 * finish, an undated read first and two on one day in the order they were
 * logged, so the last is the latest read `book_status` keeps in step with
 * (`latestRead`'s order reversed, task 1.17c). A past read logged today sorts by
 * its own finish, and a re-date can reorder them. A read the
 * status holds with no log row (the workbook's) is not listed: it has no row to
 * re-date, and a book with it has only that one read. Empty for a removed book.
 */
export async function bookReads(userId: string, bookId: string): Promise<BookRead[]> {
  return sql<BookRead[]>`
    SELECT e.id, e.format,
           e.started_on::text AS started_on, e.started_on_precision,
           e.finished_on::text AS finished_on, e.finished_on_precision, e.copy_id
    FROM read_events e
    JOIN books b ON b.id = e.book_id AND b.deleted_at IS NULL
    WHERE e.user_id = ${userId} AND e.book_id = ${bookId}
    ORDER BY e.finished_on ASC NULLS FIRST, e.id
  `;
}

/** The audiobook copies you own of a live book, as its sheet orders them (task 5.53): what a listen can name. */
export async function bookAudiobooks(bookId: string): Promise<OwnedBookCopy[]> {
  return sql<OwnedBookCopy[]>`
    SELECT oc.id, oc.format, oc.name
    FROM book_copies oc
    JOIN books b ON b.id = oc.book_id AND b.deleted_at IS NULL
    WHERE oc.book_id = ${bookId} AND oc.format = 'audio' AND oc.state = 'own'
    ORDER BY oc.id
  `;
}

/** One read of a book as its sheet's *Reading history* lists it (task 3.5, TASK-079). */
export type HistoryRead = {
  /** Its `read_events` row; null for the read a `read` status holds with no log row (the workbook's). */
  id: number | null;
  /** `audio` is a listen (task 1.23, D-85). */
  format: "text" | "audio";
  started_on: string | null; started_on_precision: Precision;
  finished_on: string | null; finished_on_precision: Precision;
  /** Finish minus start in days, when both are exact days; never stored (hard rule 2). */
  days_taken: number | null;
  /** Its finish year, from `finished_on` (D-21), and its rank in that year (D-101); null when unranked. */
  year: number | null; year_rank: number | null;
  /** The name of the copy a listen was (task 5.53, D-249): null when not said, or the copy has no name. */
  copy: string | null;
};

/** Everything the book sheet and the book page show (task 3.5, TASK-079; docs/04-design.md § 13). */
export type BookDetail = {
  id: string; title: string; author: string | null; series: string | null; series_position: number | null;
  universe: string | null;
  /** The ids of its author, series and universe, so the sheet's names link to their pages (task 5.9, TASK-125). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  /** The last segment of its deepest Calibre genre, as the Library row shows it (task 4.5, D-98). */
  genre: string | null;
  /** Calibre's comments and tags (TASK-078); null when Calibre has none. */
  summary: string | null; subjects: string[] | null;
  page_count: number | null; word_count: number | null; word_count_source: "stated" | "estimated" | null;
  published_year: number | null; cover_url: string | null;
  /** No external record yet: *metadata pending* (task 1.4c). */
  pending: boolean;
  status: string;
  finished_on: string | null; finished_on_precision: Precision;
  started_on: string | null; started_on_precision: Precision;
  notes: string | null;
  /** Where a to-read book sits (`to_read_level`, D-37): its level and period. A book with no status row is
   * to read with a null level, which is Someday: `placeTag` draws it so. Any other book has its earliest plan
   * row's (`plan_period`, by `to_read_level`'s rule), or null with none (task 3.5b: *Planned for*, no *Move*). */
  plan_level: ToReadLevel | null; plan_period: string | null;
  /** The book shelves it is on, by name. */
  shelves: string[];
  /** The same shelves' ids, in the same order: which are on in *Shelves Edit* (task 3.5b). */
  shelf_ids: string[];
  /** What you own of it (task 5.17, D-132), as `listBooks` says it. */
  owned: OwnedKind[];
  /** Each copy you own (task 5.53, D-249), paper first, then in the order they were added. */
  copies: OwnedBookCopy[];
  /** Its reads by eye and its listens, from `book_reads` (task 1.23). */
  reads: number; listens: number;
  /** Every read, newest first: the latest finish first, an undated read last (task 1.17c), so a re-date can reorder it. */
  history: HistoryRead[];
  /** What Hardcover and Calibre call it where a name you typed differs (task 5.56), one hidden by *Keep mine* too. */
  names: SourceName[];
};

/** A source's title or author for a book whose own is yours (task 5.56): what *Use Hardcover's* would take. */
export type SourceName = Pick<NameDifference, "source" | "field" | "theirs" | "hidden">;

/** One copy you own, as its book's sheet lists it. */
export type OwnedBookCopy = Omit<BookCopy, "bookId" | "state">;

/**
 * One live book for its sheet and its page (task 3.5, TASK-079): its facts,
 * your record (status, the start shown and the latest finish as the Library
 * row reads them, notes, plan level, shelves, what you own) and its reads,
 * newest first, each with its days taken and its rank. Null for a book that is
 * unknown or removed. Every count and span is worked out here, never stored.
 */
export async function bookDetail(userId: string, bookId: string): Promise<BookDetail | null> {
  const [row, names] = await Promise.all([bookFacts(userId, bookId), bookNameDifferences(bookId, { hidden: true })]);
  return row && { ...row, names: names.map(({ source, field, theirs, hidden }) => ({ source, field, theirs, hidden })) };
}

/** `bookDetail`'s row: everything but what the sources call the book. */
async function bookFacts(userId: string, bookId: string): Promise<Omit<BookDetail, "names"> | null> {
  const [row] = await sql<Omit<BookDetail, "names">[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           (SELECT l.name FROM book_genre_levels l WHERE l.book_id = b.id AND l.direct
            ORDER BY l.depth DESC, l.genre LIMIT 1) AS genre,
           b.summary, b.subjects, b.page_count, b.word_count, b.word_count_source, b.published_year, b.cover_url,
           (b.hardcover_id IS NULL) AS pending,
           COALESCE(st.status, 'to_read') AS status,
           st.finished_on::text AS finished_on, COALESCE(st.finished_on_precision, 'none') AS finished_on_precision,
           (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text AS started_on,
           COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none')
             AS started_on_precision,
           st.notes,
           COALESCE(tl.level, op.level) AS plan_level, COALESCE(tl.period, op.period) AS plan_period,
           COALESCE((SELECT array_agg(sh.name ORDER BY lower(sh.name), sh.id)
                     FROM shelf_books sb
                     JOIN shelves sh ON sh.id = sb.shelf_id AND sh.kind = 'books' AND sh.user_id = ${userId} AND sh.deleted_at IS NULL
                     WHERE sb.book_id = b.id), '{}') AS shelves,
           COALESCE((SELECT array_agg(sh.id ORDER BY lower(sh.name), sh.id)
                     FROM shelf_books sb
                     JOIN shelves sh ON sh.id = sb.shelf_id AND sh.kind = 'books' AND sh.user_id = ${userId} AND sh.deleted_at IS NULL
                     WHERE sb.book_id = b.id), '{}') AS shelf_ids,
           ${ownedFormats()} AS owned,
           COALESCE((SELECT json_agg(json_build_object('id', oc.id, 'format', oc.format, 'name', oc.name)
                                     ORDER BY oc.format = 'audio', oc.id)
                     FROM book_copies oc WHERE oc.book_id = b.id AND oc.state = 'own'), '[]'::json) AS copies,
           (SELECT COUNT(*) FILTER (WHERE r.format = 'text') FROM book_reads r
            WHERE r.user_id = ${userId} AND r.book_id = b.id)::int AS reads,
           (SELECT COUNT(*) FILTER (WHERE r.format = 'audio') FROM book_reads r
            WHERE r.user_id = ${userId} AND r.book_id = b.id)::int AS listens,
           COALESCE((
             -- The latest read first, as latestRead sorts (task 1.17c): finish, undated last, then the log's order.
             -- finished_on is ISO text here, which sorts as the date does.
             SELECT json_agg(to_jsonb(h) - 'sort' ORDER BY h.finished_on DESC NULLS LAST, h.sort DESC)
             FROM (
               SELECT e.id, e.format,
                      e.started_on::text AS started_on, e.started_on_precision,
                      e.finished_on::text AS finished_on, e.finished_on_precision,
                      CASE WHEN e.started_on_precision = 'exact' AND e.finished_on_precision = 'exact'
                           THEN e.finished_on - e.started_on END AS days_taken,
                      extract(year FROM e.finished_on)::int AS year, e.year_rank, oc.name AS copy, e.id AS sort
               FROM read_events e
               LEFT JOIN book_copies oc ON oc.id = e.copy_id
               WHERE e.user_id = ${userId} AND e.book_id = b.id
               UNION ALL
               -- The read a Read status holds with no log row (the workbook's), as book_reads counts it.
               SELECT NULL, 'text', NULL, 'none', st.finished_on::text, st.finished_on_precision, NULL,
                      extract(year FROM st.finished_on)::int, NULL, NULL, 0
               WHERE st.status = 'read'
                 AND NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id)
             ) h), '[]'::json) AS history
    FROM books b
    LEFT JOIN authors a        ON a.id = b.author_id
    LEFT JOIN book_series s    ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN book_status st   ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    -- A book that isn't to read keeps the plan rows it had (it counts while reading, D-112): the earliest,
    -- by to_read_level's rule, for *Planned for* without *Move* (task 3.5b).
    LEFT JOIN LATERAL (
      SELECT pp.level, pp.period FROM plan_period pp
      WHERE pp.user_id = ${userId} AND pp.book_id = b.id
      ORDER BY pp.level = 'on_deck', pp.year, pp.quarter NULLS LAST
      LIMIT 1
    ) op ON COALESCE(st.status, 'to_read') <> 'to_read'
    -- A Read book's latest read: the start shown (task 1.17), as listBooks reads it.
    ${latestRead(userId)}
    WHERE b.id = ${bookId} AND b.deleted_at IS NULL`;
  return row ?? null;
}
