// The books status screen's three tabs: In flight, Up next (with its Listen next group) and Done (6.80, D-282).
import { sql } from "./index";
import { latestRead } from "./query-parts";
import { bookListOrder, STILL_TO_READ } from "./library-queries";
import { TOP_GENRES } from "./plan-queries";
import type { Precision } from "@/lib/format";

/** The four places a to-read book sits (D-37): `to_read_level`'s `level`, Someday being no plan row. */
export const TO_READ_LEVELS = ["quarter", "year", "on_deck", "someday"] as const;
export type ToReadLevel = (typeof TO_READ_LEVELS)[number];

/** A book on a status tab (task 1.9). `listened`: it has an `audio` read in the log (task 1.23), for the glyph. */
export type StatusBook = {
  id: string; title: string; author: string | null; series: string | null;
  series_position: number | null;
  /** Its universe's name (task 2.2j, D-134); null when it is in none. */
  universe: string | null;
  /** The ids of its author, series and universe, so the place line's names link to their pages (task 5.9b, TASK-140, TASK-141). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  word_count: number | null; listened: boolean;
};

/** A book *In flight*: `status` says which group, Reading or Listening (task 1.23). The start is the
 * read in progress's, for the status control's date line (task 1.17b). `position_percent` is where you are
 * in it and `words_left` the words still to read (task 1.9b, `book_position`): null with no position, and
 * `words_left` null with no word count too. */
export type FlyingBook = StatusBook & {
  status: "reading" | "listening"; started_on: string | null; started_on_precision: Precision;
  position_percent: number | null; words_left: number | null;
  /** Its cover (task 6.37), for the box before the title. */
  cover_url: string | null;
};

/** *In flight* for books (task 1.9): what you are reading, by eye and then by
 * ear (task 1.23), each with where you are in it and the words left (task 1.9b). `sort` and `dir` are the tab's
 * *Sort* (task 5.48; `bookListOrder`): with none, *Reading first*, Reading before Listening, then by title. */
export async function booksInFlight(userId: string, sort?: unknown, dir?: unknown) {
  const order = bookListOrder("inflight", "(st.status = 'listening'), b.title, b.id", sort, dir);
  return sql<FlyingBook[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe, b.word_count,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           st.status, EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
           st.started_on::text AS started_on, st.started_on_precision,
           bp.position_percent, bp.words_left, b.cover_url
    FROM book_status st
    JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
    LEFT JOIN book_position bp ON bp.user_id = st.user_id AND bp.book_id = st.book_id
    LEFT JOIN authors a     ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE st.user_id = ${userId} AND st.status IN ('reading', 'listening')
    ORDER BY ${sql.unsafe(order)}
  `;
}

/** A planned book on *Up next* (task 1.9). `ordinal` is its place in its quarter or in On deck (task 5.33), null in a bare year. */
export type PlannedBook = StatusBook & {
  period: string; level: "quarter" | "year" | "on_deck";
  year: number | null; quarter: number | null; ordinal: number | null;
  /** Its top-level genres, for On deck's chips and sections (task 4.5b, D-124); empty for a book with none. */
  genres: string[];
  /** Its cover (task 4.3), for the rows of the books status screen (task 6.37). */
  cover_url: string | null;
  /** A Read book's planned reread, On deck (task 5.39, D-218) or in a quarter or a year (task 5.32), which the row
   * tags; false for every other row. */
  reread: boolean;
  /** Its status and dates, for the row's control (task 5.39): `to_read` for every row but a reread, which is `read`
   * and has its latest read's start. */
  status: "to_read" | "read"; finished_on: string | null; finished_on_precision: Precision;
  started_on: string | null; started_on_precision: Precision;
};

/**
 * *Up next* for books (task 1.9): the plan by level, every `to_read` book with a
 * plan row, and each Read book's planned reread in its place (tasks 5.32, 5.39). Quarters first by year and quarter, in the order you gave them; each
 * year's bare-year entries after its quarters, by title; On deck last, in its rank (task 5.33,
 * D-210; task 4.5b: the status screen groups it by genre).
 * A book planned in two periods is in both. `someday` is how many `to_read` books
 * have no plan row: the closing row, never listed here (D-37). Hidden from the
 * tab, and not in either count: a planned book that is reading, read or DNF, but for
 * that reread.
 */
export async function booksUpNext(userId: string) {
  const [planned, [someday]] = await Promise.all([
    sql<PlannedBook[]>`
      SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe, b.word_count,
             pp.period, pp.level, pp.year, pp.quarter, pp.ordinal, EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
             ${sql.unsafe(TOP_GENRES)} AS genres, b.cover_url,
             a.id AS author_id, s.id AS series_id, u.id AS universe_id, (st.status = 'read') AS reread,
             st.status, st.finished_on::text AS finished_on, st.finished_on_precision,
             lr.started_on::text AS started_on, COALESCE(lr.started_on_precision, 'none') AS started_on_precision
      FROM plan_period pp
      JOIN book_status st ON st.book_id = pp.book_id AND st.user_id = pp.user_id AND ${sql.unsafe(STILL_TO_READ)}
      JOIN books b ON b.id = pp.book_id AND b.deleted_at IS NULL
      LEFT JOIN authors a     ON a.id = b.author_id
      LEFT JOIN book_series s ON s.id = b.series_id
      LEFT JOIN book_universes u ON u.id = b.universe_id
      ${latestRead(userId)}
      WHERE pp.user_id = ${userId}
      ORDER BY (pp.level = 'on_deck'), pp.year, pp.quarter NULLS LAST, pp.ordinal, b.title, b.id
    `,
    sql<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM to_read_level WHERE user_id = ${userId} AND level = 'someday'`,
  ]);
  return { planned, someday: someday.n };
}

/** A book on Up next's *Listen next* (task 5.14). `ordinal` is its stored queue position, which
 * a move sends back (`ReorderList`); the screen numbers the rows it draws and never prints it.
 * `status` is null for a book with no status row. */
export type ListenNextBook = StatusBook & {
  ordinal: number; status: string | null; cover_url: string | null;
  /** Its finish, and its start (once Read, the latest read's), for the row's status control. */
  finished_on: string | null; finished_on_precision: Precision;
  started_on: string | null; started_on_precision: Precision;
};

/**
 * *Listen next* for books (task 5.14, F-59): the listen queue in its order,
 * whatever each book's status (a Read book re-dated stays queued, TASK-106).
 * A soft-deleted book keeps its row and its position, so a restored book comes
 * back to its place: it is hidden here, and the positions shown run from 1 over
 * the rows drawn.
 */
export async function booksListenNext(userId: string) {
  return sql<ListenNextBook[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe, b.word_count,
           q.position AS ordinal, st.status, b.cover_url,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
           st.finished_on::text AS finished_on, COALESCE(st.finished_on_precision, 'none') AS finished_on_precision,
           (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text AS started_on,
           COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none')
             AS started_on_precision
    FROM listen_queue q
    JOIN books b ON b.id = q.book_id AND b.deleted_at IS NULL
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    -- A Read book's latest read, as on Done: finishing moves the start off book_status.
    ${latestRead(userId)}
    LEFT JOIN authors a     ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    ORDER BY q.position
  `;
}

/** A finished or stopped book on *Done* (task 1.9). `year` is the finish year; null is *No year*.
 * The dates are the latest read's (task 1.17), for the row's dates line. */
export type DoneBook = StatusBook & {
  status: "read" | "dnf"; year: number | null;
  finished_on: string | null; finished_on_precision: Precision;
  started_on: string | null; started_on_precision: Precision; days_taken: number | null;
  /** A stopped book's note, why it was stopped (task 5.5); null for a Read book and a DNF with none. */
  reason: string | null;
  /** Its cover (task 6.37), for the box before the title. */
  cover_url: string | null;
};

/**
 * *Done* for books (task 1.9): `read` books, newest finish first and the undated
 * last (S-14), plus the `dnf` ones the screen folds under *Stopped*. The year is
 * the finish year, `extract(year FROM finished_on)`, never a stored column (D-21).
 * A stopped book carries its note as `reason` (task 5.5): the closing card writes it. `sort` and `dir` are the
 * tab's *Sort* (task 5.48; `bookListOrder`): with none, *Latest finish*, the order above.
 */
export async function booksDone(userId: string, sort?: unknown, dir?: unknown) {
  const order = bookListOrder("done", "(st.status = 'dnf'), st.finished_on DESC NULLS LAST, b.title, b.id", sort, dir);
  return sql<DoneBook[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe, b.word_count,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           st.status, extract(year FROM st.finished_on)::int AS year, EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
           st.finished_on::text AS finished_on, st.finished_on_precision,
           -- The start shown (task 1.17): the read in progress's, or once Read the
           -- latest read's, since finishing moves it off book_status (data model
           -- 2.18). Days taken is computed here, never stored (Hard rule 2), and
           -- only between two exact days.
           (CASE WHEN st.status = 'read' THEN lr.started_on ELSE st.started_on END)::text AS started_on,
           COALESCE(CASE WHEN st.status = 'read' THEN lr.started_on_precision ELSE st.started_on_precision END, 'none')
             AS started_on_precision,
           CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
                THEN lr.finished_on - lr.started_on END AS days_taken,
           CASE WHEN st.status = 'dnf' THEN st.notes END AS reason, b.cover_url
    FROM book_status st
    JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a     ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    -- A Read book's latest read: its start and days taken (task 1.17).
    ${latestRead(userId)}
    WHERE st.user_id = ${userId} AND st.status IN ('read', 'dnf')
    ORDER BY ${sql.unsafe(order)}
  `;
}
