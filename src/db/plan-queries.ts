// The plan's own reads: the quarter that ended, the capacity, the pace, the rail and the plan's rows (6.80, D-282).
import { sql } from "./index";
import { bookWords, wordsEstimated } from "./query-parts";
import { readingSettings } from "./shared-queries";
import type { ToReadLevel } from "./book-status-queries";
import type { Precision } from "@/lib/format";
import { decisionState, type RailBook } from "@/lib/plan-rail";
import { periodCapacity, type ReadingSettings } from "@/lib/settings";
import { DEFAULT_PLAN_OPENS_WEEKS, quarterAfter, quarterOf, reminderQuarter } from "@/lib/plan-open";
import { today } from "@/lib/finish-date";
import { quarterDaysTo, readingPace, type ReadingPace } from "@/lib/look-back";
import { isYearOrQuarter } from "@/lib/quarter";
import { endedQuarter, quarterBefore, quarterStart } from "@/lib/quarter-close";

/**
 * The quarter *Plan the next quarter* is due for on `day` (the Eastern day, D-67), or null (task 5.34,
 * TASK-210, D-210): N from your settings row (the column default with none) and the `quarter_planned` rows
 * of the quarter `day` is in and the next, decided only by `reminderQuarter`. Never cached. TASK-212's
 * dashboard line and Inbox row read this, as they read `parkedReview`.
 */
export async function planReminder(userId: string, day = today()): Promise<string | null> {
  const current = quarterOf(day);
  const next = quarterAfter(current);
  const [row] = await sql<{ weeks: number | null; planned: string[] }[]>`
    SELECT
      (SELECT plan_opens_weeks FROM reading_settings WHERE user_id = ${userId}) AS weeks,
      ARRAY(SELECT period FROM quarter_planned WHERE period IN (${current}, ${next})) AS planned`;
  return reminderQuarter(day, row.weeks ?? DEFAULT_PLAN_OPENS_WEEKS, new Set(row.planned));
}

/** A book in the quarter close's review (task 5.35, TASK-213): where it sits and what it is called. */
export type CloseBook = { id: string; title: string; author: string | null; author_id: string | null; ordinal: number };

/**
 * The quarter close, for the review TASK-214 draws (task 5.35, TASK-213, D-210), on `day` (the Eastern day, D-67), in one
 * statement. `quarter` is the one that has just ended (`endedQuarter`) and `into` the one you're in.
 *
 * - `decide`: its To read books still planned in the ended quarter, in plan order: each waits for *Next quarter*,
 *   *On deck*, *Someday* or *Park* (`decideLeftover`).
 * - `carried`: the books Reading or Listening in the quarter you're in that were started before its first day, in
 *   plan order: they were in hand when the old quarter ended, which is what `carryEndedQuarter` moves. Derived, with no
 *   record of the run, so a book started in the new quarter is not one.
 * - `due`: any book is left to decide. Derived, never stored (hard rule 2); each decision makes it fewer.
 */
export type QuarterClose = { quarter: string; into: string; due: boolean; decide: CloseBook[]; carried: CloseBook[] };

export async function quarterClose(userId: string, day = today()): Promise<QuarterClose> {
  const quarter = endedQuarter(day);
  const into = quarterOf(day);
  const rows = await sql<(CloseBook & { kind: "decide" | "carried" })[]>`
    SELECT CASE WHEN bs.status = 'to_read' THEN 'decide' ELSE 'carried' END AS kind,
           b.id, b.title, a.name AS author, b.author_id, rp.ordinal
    FROM reading_plan rp
    JOIN book_status bs ON bs.user_id = rp.user_id AND bs.book_id = rp.book_id
    JOIN books b ON b.id = rp.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    WHERE rp.user_id = ${userId} AND rp.ordinal IS NOT NULL AND (
      (rp.period = ${quarter} AND bs.status = 'to_read')
      OR (rp.period = ${into} AND bs.status IN ('reading', 'listening')
          AND bs.started_on_precision <> 'none' AND bs.started_on < ${quarterStart(into)}::date))
    ORDER BY kind, rp.ordinal`;
  const pick = (kind: string): CloseBook[] => rows.filter((r) => r.kind === kind)
    .map((r) => ({ id: r.id, title: r.title, author: r.author, author_id: r.author_id, ordinal: Number(r.ordinal) }));
  const decide = pick("decide");
  return { quarter, into, due: decide.length > 0, decide, carried: pick("carried") };
}

/**
 * Whether the quarter that has just ended on `day` still holds a book in hand (Reading or Listening, a planned reread
 * being read included), which `carryEndedQuarter` would move (task 5.35, TASK-213, D-210): not the row of a read finished
 * before you started the book again, which stays (`plan_finished`, D-280). One cheap read, so the books dashboard asks it on every render and runs the write only when it says yes.
 */
export async function endedQuarterInHand(userId: string, day = today()): Promise<boolean> {
  const [row] = await sql<{ yes: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM reading_plan rp
      JOIN book_status bs ON bs.user_id = rp.user_id AND bs.book_id = rp.book_id
      JOIN books b ON b.id = rp.book_id AND b.deleted_at IS NULL
      WHERE rp.user_id = ${userId} AND rp.period = ${endedQuarter(day)} AND rp.ordinal IS NOT NULL
        AND bs.status IN ('reading', 'listening')
        AND NOT EXISTS (SELECT 1 FROM plan_finished f
                        WHERE f.user_id = rp.user_id AND f.book_id = rp.book_id AND f.period = rp.period)) AS yes`;
  return row.yes;
}

/** How the quarter before the one being planned went (task 5.62, TASK-302, D-253, D-256). */
export type QuarterLookBack = {
  /** The quarter looked back on, whether it is over on the day asked, and its days so far (all of them once it is). */
  quarter: string; ended: boolean; days: number;
  /** The books and words *Done planning* recorded; null when it recorded none (never tapped, or before 5.62). */
  planned: { books: number; words: number } | null;
  /** The books its close moved into the next quarter; null with no record, or while the quarter is still running. */
  carried: number | null;
  /** The reads finished in it: each read counts (D-65), a reread and a listen too, planned or not. */
  read: { books: number; words: number };
  /** How many of those reads were listens: in `read`, and not in the pace. */
  listened: number;
  /** Each book read that has no word count and no plausible page count, so it is in no word figure and not in the pace. */
  noCount: { id: string; title: string }[];
  /** Reads whose day in the quarter is approximate: in no other figure (data model 2.17). An undated read is in no quarter. */
  noExactDay: number;
  /** The reads' top-level genres, the most read first; a read counts once under each. */
  genres: { genre: string; books: number }[];
  /** Minutes a day read by eye; null with no such words. */
  pace: ReadingPace | null;
};

/**
 * *Look back before you plan* (task 5.62, TASK-302, D-253, D-256): how the quarter before `period` went, on `day` (the
 * Eastern day, D-67). What was planned and carried is what its `quarter_planned` row recorded, so moving a book
 * afterwards changes nothing; what was read, and the pace, are derived from `book_reads` on every call, never stored
 * (hard rule 2). Words are `plan_book_words`' rule: the stated or estimated count, else pages x your words per page from
 * 50 pages. The pace leaves listens out, as the budget it would set does (D-112), and is over the quarter's days so far
 * while it is still running: the next quarter opens for planning before this one ends (5.34).
 */
export async function quarterLookBack(userId: string, period: string, day = today()): Promise<QuarterLookBack> {
  const quarter = quarterBefore(period);
  const end = quarterStart(period);
  const ended = day >= end;
  const [settings, [record], rows] = await Promise.all([
    readingSettings(userId),
    sql<{ books: number | null; words: number | null; carried: number | null }[]>`
      SELECT books, words::float8 AS words, carried FROM quarter_planned WHERE period = ${quarter}`,
    sql<{ id: string; title: string; format: string; precision: Precision; words: number | null; genres: string[] }[]>`
      SELECT b.id, b.title, r.format, r.finished_on_precision AS precision,
             ${bookWords()} AS words,
             ${sql.unsafe(TOP_GENRES)} AS genres
      FROM book_reads r
      JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
      LEFT JOIN reading_settings rs ON rs.user_id = r.user_id
      WHERE r.user_id = ${userId} AND r.finished_on >= ${quarterStart(quarter)}::date AND r.finished_on < ${end}::date
      ORDER BY r.finished_on, b.title, b.id`,
  ]);
  const reads = rows.filter((r) => r.precision === "exact");
  const wordsOf = (list: typeof reads) => list.reduce((n, r) => n + (r.words ?? 0), 0);
  const genres = new Map<string, number>();
  for (const g of reads.flatMap((r) => r.genres)) genres.set(g, (genres.get(g) ?? 0) + 1);
  const days = quarterDaysTo(quarter, day);
  const recorded = record !== undefined && record.books !== null && record.words !== null;
  return {
    quarter, ended, days,
    planned: recorded ? { books: record.books!, words: record.words! } : null,
    carried: recorded && ended ? record.carried : null,
    read: { books: reads.length, words: wordsOf(reads) },
    listened: reads.filter((r) => r.format === "audio").length,
    noCount: [...new Map(reads.filter((r) => r.words === null).map((r) => [r.id, { id: r.id, title: r.title }])).values()],
    noExactDay: rows.length - reads.length,
    genres: [...genres].map(([genre, books]) => ({ genre, books }))
      .sort((x, y) => y.books - x.books || x.genre.localeCompare(y.genre)),
    pace: readingPace(wordsOf(reads.filter((r) => r.format === "text")), days, settings),
  };
}

/** One `plan_capacity` row: a year (`quarter` null) or one of its quarters (task 2.1). */
export interface PeriodCapacity {
  period: string;
  year: number;
  quarter: number | null;
  /**
   * Words you can read in the period at your settings; a quarter is a quarter of the year. The year and quarter
   * you're in count the days left plus the words already read there, so room is what the days left hold (5.21).
   */
  capacity: number;
  plannedWords: number;
  statedWords: number;
  estimatedWords: number;
  books: number;
  readBooks: number;
  /** Books with no word count and no plausible page count: in `books`, in no word total. */
  unknownBooks: number;
  /** plannedWords / capacity: 1.18 is 118%. */
  load: number;
  /** The share of plannedWords that rests on estimates; null when nothing is planned. */
  estimatedShare: number | null;
}

/**
 * How full a year and each of its quarters are against your capacity (task 2.1, F-21, D-115),
 * from `plan_capacity`, filtered to the year before it aggregates. A year nothing counts in has no
 * rows there, so it reads as empty at your settings' capacity. A page that reads your settings
 * anyway passes its read (`settings`), so that case costs no second round trip (task 2.2). `day` is the
 * Eastern day the figures are for (`YYYY-MM-DD`, today by default): the period it is in counts from it (5.21).
 */
export async function planCapacity(
  userId: string, year: number, settings?: Promise<ReadingSettings>, day = today(),
): Promise<YearCapacity> {
  const rows = await capacityRows(userId, year, year, day);
  if (rows.length === 0) return emptyYear(await (settings ?? readingSettings(userId)), year, day);
  return { year: rows[0], quarters: rows.slice(1) };
}

/** A year and its four quarters, as `planCapacity` answers them. */
export type YearCapacity = { year: PeriodCapacity; quarters: PeriodCapacity[] };

/**
 * `plan_capacity_on(day)`'s rows for the years `from`…`to`, each year before its quarters. One year is
 * read with `year =`, the form the view pushes down into its scan (test/capacity.test.ts's
 * EXPLAIN); a range only for the chips' few years. Two whole statements, not a nested `sql`
 * fragment: test/query-budget.test.ts counts every `sql` call as a query.
 */
const capacityRows = (userId: string, from: number, to: number, day: string) => (from === to
  ? sql<PeriodCapacity[]>`
    SELECT period, year, quarter, capacity, planned_words AS "plannedWords", stated_words AS "statedWords",
           estimated_words AS "estimatedWords", books, read_books AS "readBooks", unknown_books AS "unknownBooks",
           load, estimated_share AS "estimatedShare"
    FROM plan_capacity_on(${day}::date) WHERE user_id = ${userId} AND year = ${from}
    ORDER BY quarter NULLS FIRST`
  : sql<PeriodCapacity[]>`
    SELECT period, year, quarter, capacity, planned_words AS "plannedWords", stated_words AS "statedWords",
           estimated_words AS "estimatedWords", books, read_books AS "readBooks", unknown_books AS "unknownBooks",
           load, estimated_share AS "estimatedShare"
    FROM plan_capacity_on(${day}::date) WHERE user_id = ${userId} AND year BETWEEN ${from} AND ${to}
    ORDER BY year, quarter NULLS FIRST`);

/** A year nothing counts in: empty, at your settings' capacity on `day` (`periodCapacity`, the view's rule). */
function emptyYear(settings: ReadingSettings, year: number, day: string): YearCapacity {
  const empty = (quarter: number | null): PeriodCapacity => ({
    period: quarter === null ? String(year) : `${year}-Q${quarter}`, year, quarter,
    capacity: periodCapacity(settings, year, quarter, day),
    plannedWords: 0, statedWords: 0, estimatedWords: 0, books: 0, readBooks: 0, unknownBooks: 0,
    load: 0, estimatedShare: null,
  });
  return { year: empty(null), quarters: [1, 2, 3, 4].map(empty) };
}

/**
 * The plan editor's chips (task 2.3): `count` years from `first`, each year and its quarters
 * with its current words against capacity, as `planCapacity` reads them, in one read of
 * `plan_capacity`. Your settings are read only when a year has nothing planned, unless the caller
 * reads them anyway and passes that read (`settings`, the chips' route since task 5.34).
 */
export async function planYears(
  userId: string, first: number, count = 5, day = today(), passed?: Promise<ReadingSettings>,
): Promise<YearCapacity[]> {
  const rows = await capacityRows(userId, first, first + count - 1, day);
  let settings = passed;
  return Promise.all(Array.from({ length: count }, async (_, i) => {
    const year = first + i;
    const mine = rows.filter((r) => r.year === year);
    if (mine.length) return { year: mine[0], quarters: mine.slice(1) };
    return emptyYear(await (settings ??= readingSettings(userId)), year, day);
  }));
}

/**
 * A year against its capacity and its acceptance (task 2.7, F-23): `fits` at or under capacity;
 * over it, `settled` while the planned words stay at or under the accepted figure, and `over`
 * when nothing is accepted or the year has grown past it. Read on every call, never stored.
 */
export type PlanDecision = {
  year: number;
  capacity: number;
  plannedWords: number;
  /** When it was accepted as a stretch year (ISO), and the words planned then; null when it isn't. */
  acceptedAt: string | null;
  acceptedTotal: number | null;
  state: "fits" | "over" | "settled";
};

/**
 * A year's decision (task 2.7): `plan_capacity`'s year row beside its `plan_acceptance` row, in one
 * read. A year nothing counts in fits at your settings' capacity (a second read, only then).
 */
export async function planDecision(userId: string, year: number, day = today()): Promise<PlanDecision> {
  // accepted_at as ISO text in SQL: drizzle's driver hands the shared client's timestamps back as raw strings.
  const [row] = await sql<{ capacity: number | null; plannedWords: number | null; acceptedAt: string | null; acceptedTotal: string | null }[]>`
    SELECT c.capacity, c.planned_words AS "plannedWords", a.accepted_total AS "acceptedTotal",
           to_char(a.accepted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "acceptedAt"
    FROM (SELECT ${year}::int AS year) y
    LEFT JOIN plan_capacity_on(${day}::date) c ON c.user_id = ${userId} AND c.year = y.year AND c.quarter IS NULL
    LEFT JOIN plan_acceptance a ON a.year = y.year`;
  const capacity = row.capacity ?? periodCapacity(await readingSettings(userId), year, null, day);
  const plannedWords = row.plannedWords ?? 0;
  const acceptedTotal = row.acceptedTotal === null ? null : Number(row.acceptedTotal);
  const state = decisionState({ plannedWords, capacity }, acceptedTotal);
  return { year, capacity, plannedWords, acceptedAt: row.acceptedAt, acceptedTotal, state };
}

/** A year's stretch-year acceptance (task 2.7): when (ISO) and the words planned then; null when it isn't accepted. */
export type YearAcceptance = { acceptedAt: string; acceptedTotal: number };

/**
 * The year's `plan_acceptance` row alone (task 2.7, 2 of 2), for a page that already reads the year's capacity:
 * `decisionState(capacity.year, acceptance?.acceptedTotal ?? null)` is then `planDecision`'s state with no
 * second read of `plan_capacity`.
 */
export async function planAcceptance(year: number): Promise<YearAcceptance | null> {
  const [row] = await sql<{ acceptedAt: string; acceptedTotal: string }[]>`
    SELECT to_char(accepted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "acceptedAt",
           accepted_total AS "acceptedTotal"
    FROM plan_acceptance WHERE year = ${year}`;
  return row ? { acceptedAt: row.acceptedAt, acceptedTotal: Number(row.acceptedTotal) } : null;
}

/** One book of a year's overage (task 2.7): past its quarter's rule, to read, and so one a rebalance moves. */
export type OverageBook = { id: string; title: string; period: string; ordinal: number; words: number | null };

/**
 * A year's overage (task 2.7, D-37): every `to_read` book past its quarter's rule (`plan_overage`),
 * Q1 to Q4, each quarter's in its order: the books *move the overage* moves. `longestFirst` is the
 * same books as *Move it to On deck* suggests them, longest first (unknown words last, then title).
 */
export async function planOverage(
  userId: string, year: number, day = today(),
): Promise<{ books: OverageBook[]; longestFirst: string[] }> {
  const books = await sql<OverageBook[]>`
    SELECT o.book_id AS id, b.title, o.period, o.ordinal, o.words
    FROM plan_overage_on(${day}::date) o JOIN books b ON b.id = o.book_id
    WHERE o.user_id = ${userId} AND o.year = ${year} AND o.past_rule AND o.status = 'to_read'
    ORDER BY o.quarter, o.ordinal`;
  const longestFirst = [...books]
    .sort((a, b) => (b.words ?? -1) - (a.words ?? -1) || a.title.localeCompare(b.title))
    .map((b) => b.id);
  return { books, longestFirst };
}

/**
 * The quarter you're in against its days left (task 5.27, D-204): what its books still to read hold
 * (`left`) and what its days left hold, today included (`fits`, 5.21's capacity less what is read there),
 * from `quarter_pace_on`. `warn` when more is left than fits; `kept` once *Keep it* settled it for the rest
 * of the quarter. Null when the year you're in counts no book. `day` is the Eastern day (today by default).
 */
export type QuarterPace = { period: string; left: number; fits: number; warn: boolean; kept: boolean };

export async function quarterPace(userId: string, day = today()): Promise<QuarterPace | null> {
  const [row] = await sql<QuarterPace[]>`
    SELECT period, left_words AS "left", fits_words AS fits, warn, kept
    FROM quarter_pace_on(${day}::date) WHERE user_id = ${userId}`;
  return row ?? null;
}

/** How many live books are planned in `period` (`2027-Q1`): the quarter sheet's *then holds n books* (task 5.27). */
export async function readingPlanCount(userId: string, period: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM plan_period WHERE user_id = ${userId} AND period = ${period}`;
  return row.n;
}

/**
 * The rest of the quarter you're in (task 5.27): its books to read past what its days left hold, in its order
 * (`quarter_rest_on`, the warning's own rule, so a Read book takes no room); as `planOverage`. None for a
 * quarter you aren't in.
 */
export async function quarterOverage(
  userId: string, period: string, day = today(),
): Promise<{ books: OverageBook[]; longestFirst: string[] }> {
  const books = await sql<OverageBook[]>`
    SELECT o.book_id AS id, b.title, o.period, o.ordinal, o.words
    FROM quarter_rest_on(${day}::date) o JOIN books b ON b.id = o.book_id
    WHERE o.user_id = ${userId} AND o.period = ${period} AND o.past AND o.status = 'to_read'
    ORDER BY o.ordinal`;
  const longestFirst = [...books]
    .sort((a, b) => (b.words ?? -1) - (a.words ?? -1) || a.title.localeCompare(b.title))
    .map((b) => b.id);
  return { books, longestFirst };
}

/** One book as the plan picker needs it (task 2.3): its words and where it sits now. */
export type PlanBook = {
  id: string; title: string; author: string | null; status: string | null;
  /** Where it belongs, for the header's line (`bookSub`; task 2.2l, D-134). */
  universe: string | null; series: string | null; series_position: number | null;
  /** The ids of its author, series and universe, so that line's names link to their pages (task 5.9b, TASK-140). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  /** `to_read_level`'s level and period; null unless the book is to read. */
  level: ToReadLevel | null; period: string | null;
  /** The period of its planned reread (task 5.26), or null with none: where a Read book's move starts. */
  reread_period: string | null;
  /** The stated count, else pages x your words per page (50 pages or more), as `plan_book_words` reads it; null when unknown. */
  words: number | null;
  /** The words rest on an estimate: a stored estimate, or pages x words per page. */
  estimated: boolean;
};

/**
 * A live book for the plan picker's header and its move's `from` (task 2.3), or null when it is
 * removed or unknown. Its words are `plan_book_words`'s rule for a book in no period (Someday),
 * worked out here and never stored (hard rule 2).
 */
export async function planBook(userId: string, bookId: string): Promise<PlanBook | null> {
  const [row] = await sql<PlanBook[]>`
    SELECT b.id, b.title, a.name AS author, st.status, tl.level, tl.period,
           (SELECT p.period FROM reading_plan p WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.reread) AS reread_period,
           bu.name AS universe, bs.name AS series, b.series_position,
           a.id AS author_id, bs.id AS series_id, bu.id AS universe_id,
           ${bookWords()} AS words,
           ${wordsEstimated()} AS estimated
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes bu ON bu.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    WHERE b.id = ${bookId} AND b.deleted_at IS NULL`;
  return row ?? null;
}

/**
 * A book's top-level genres for its hue (task 4.5, D-98): `book_genre_levels` at depth 1, Calibre's,
 * sorted; an empty array for a book with none (`--g8`). Needs the book as `b`.
 */
export const TOP_GENRES = `ARRAY(SELECT l.genre FROM book_genre_levels l WHERE l.book_id = b.id AND l.depth = 1 ORDER BY l.genre)`;

/** One block of the quarter strip: a book that counts against the quarter, with its words. */
export type QuarterBlock = {
  id: string; title: string; words: number; status: "to_read" | "reading" | "read";
  /** The count is an estimate (pages at your words per page), not a stated one. */
  estimated: boolean;
  /** Its top-level genres, for its hue on the dashboard's strip (task 4.5): as `planRail`'s. */
  genres: string[];
};

/**
 * *This quarter*'s blocks (task 2.2, FP-D8): the books `plan_capacity` counts in that quarter,
 * read from the view it sums (`plan_book_words`), so their words add up to the strip's
 * planned total. A book with no word count is counted in `books` but draws no block.
 */
export async function quarterBlocks(userId: string, period: string) {
  return sql<QuarterBlock[]>`
    SELECT w.book_id AS id, b.title, w.words, w.status, w.word_source = 'estimated' AS estimated,
           ${sql.unsafe(TOP_GENRES)} AS genres
    FROM plan_book_words w
    JOIN books b ON b.id = w.book_id AND b.deleted_at IS NULL
    JOIN reading_plan p ON p.user_id = w.user_id AND p.book_id = w.book_id AND p.period = w.period
    WHERE w.user_id = ${userId} AND w.period = ${period} AND w.words IS NOT NULL
    ORDER BY p.ordinal NULLS LAST, b.title, b.id
  `;
}

/**
 * The plan rail's books for one year (task 2.2b, F-22, M-07): each book that counts against the
 * year's quarters or against the year alone (the fifth lane), with its words, in your order. Read
 * from `plan_book_words` like `quarterBlocks`, so a quarter's words add up to `plan_capacity`'s
 * `planned_words`. On deck and Someday are not on it; a book with no word count draws no block.
 * Rows come ordered by period, then by `ordinal` (a bare year has none), so a caller groups them.
 */
export async function planRail(userId: string, year: number): Promise<RailBook[]> {
  return sql<RailBook[]>`
    SELECT w.book_id AS id, b.title, w.words, w.word_source = 'estimated' AS estimated,
           w.period, ${sql.unsafe(TOP_GENRES)} AS genres, w.status
    FROM plan_book_words w
    JOIN books b ON b.id = w.book_id AND b.deleted_at IS NULL
    JOIN reading_plan p ON p.user_id = w.user_id AND p.book_id = w.book_id AND p.period = w.period
    WHERE w.user_id = ${userId} AND w.year = ${year} AND w.words IS NOT NULL
    ORDER BY w.period, p.ordinal NULLS LAST, b.title, b.id
  `;
}

/** A book in hand you didn't plan, taking room in the quarter you're in (task 5.45b): it has no place there and can't be moved. */
export type UnplannedBook = {
  id: string; title: string; author: string | null;
  /** Its words left; null when it has no word count and no plausible page count (it adds to no word total). */
  words: number | null;
  /** The count rests on an estimate (pages at your words per page), not a stated one. */
  estimated: boolean;
  /** The quarter you're in, `2026-Q4`. */
  period: string;
};

/**
 * The books in hand you didn't plan that take room in `period`, a quarter or a year (task 5.45b, D-224):
 * `plan_hand_on`'s rows, which `plan_capacity_on` and `plan_overage_on` count, so with a quarter's planned books
 * (`quarterBlocks`, `planRail`, `planRows`, which never list these) their words add up to its `planned_words`.
 * All are in the quarter `day` is in, so any other period has none. They run ahead of the ranked books, the one
 * started first first (a start unknown last), then by title.
 */
export async function unplannedInHand(userId: string, period: string, day = today()): Promise<UnplannedBook[]> {
  return sql<UnplannedBook[]>`
    SELECT h.book_id AS id, b.title, a.name AS author, h.words, COALESCE(h.word_source = 'estimated', false) AS estimated, h.period
    FROM plan_hand_on(${day}::date) h
    JOIN books b ON b.id = h.book_id AND b.deleted_at IS NULL
    JOIN book_status s ON s.user_id = h.user_id AND s.book_id = h.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    WHERE h.user_id = ${userId} AND (h.period = ${period} OR h.year::text = ${period})
    ORDER BY s.started_on NULLS LAST, b.title, b.id
  `;
}

/** One planned book as the plan page lists it under its quarter (task 2.10). */
export type PlanRow = {
  id: string; title: string; author: string | null; series: string | null; seriesPosition: number | null;
  /** Its universe's name (task 2.2j, D-134); null when it is in none. */
  universe: string | null;
  /** The ids of its author, series and universe, so the place line's names link (task 5.9b, TASK-140). */
  authorId: string | null; seriesId: string | null; universeId: string | null;
  /** Null when the book has no word count and no plausible page count: it counts in `books`, in no word total. */
  words: number | null;
  /** The count rests on an estimate (pages at your words per page), not a stated one. */
  estimated: boolean;
  /** Its top-level genres, for its hue (task 4.5): `book_genre_levels` at depth 1, sorted; empty for none. */
  genres: string[];
  /** `2027-Q1`. */
  period: string;
  /** Contiguous from 1 within the quarter (D-37). */
  ordinal: number;
  /** A planned reread of a Read book (task 5.26): the row says *Reread*. */
  reread: boolean;
};

/**
 * The plan page's rows for one year (task 2.10, F-23): each book planned in one of its four quarters, in
 * `ordinal` order within the quarter, read from `plan_book_words` like `planRail` and `plan_capacity`, so
 * a quarter's words add up to its `planned_words`. Unlike the rail, a book with no word count is listed
 * (it counts in `books`); the fifth lane's bare-year books are not (they have no order, D-37).
 */
export async function planRows(userId: string, year: number): Promise<PlanRow[]> {
  return sql<PlanRow[]>`
    SELECT w.book_id AS id, b.title, a.name AS author, s.name AS series, b.series_position AS "seriesPosition",
           u.name AS universe, a.id AS "authorId", s.id AS "seriesId", u.id AS "universeId",
           w.words, w.word_source = 'estimated' AS estimated, ${sql.unsafe(TOP_GENRES)} AS genres, w.period, p.ordinal,
           w.reread
    FROM plan_book_words w
    JOIN books b ON b.id = w.book_id AND b.deleted_at IS NULL
    JOIN reading_plan p ON p.user_id = w.user_id AND p.book_id = w.book_id AND p.period = w.period
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE w.user_id = ${userId} AND w.year = ${year} AND w.quarter IS NOT NULL
    ORDER BY w.period, p.ordinal, b.title, b.id
  `;
}

/** A book committed to a year with no quarter, as *Place them* offers it (task 2.8). */
export type UnplacedBook = {
  id: string; title: string; author: string | null;
  /** Null when the book has no word count and no plausible page count. */
  words: number | null;
  /** The count rests on an estimate (pages at your words per page), not a stated one. */
  estimated: boolean;
};

/**
 * *Place them*'s books for one year (task 2.8, F-23, D-37): the year's bare-year rows as `plan_book_words`
 * counts them, so the flow, the rail's fifth lane and `plan_capacity` agree. The lane has no order, so the
 * flow takes the largest first; a book with no word count comes last, then by title.
 */
export async function unplacedBooks(userId: string, year: number): Promise<UnplacedBook[]> {
  return sql<UnplacedBook[]>`
    SELECT w.book_id AS id, b.title, a.name AS author, w.words, w.word_source = 'estimated' AS estimated
    FROM plan_book_words w
    JOIN books b ON b.id = w.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    WHERE w.user_id = ${userId} AND w.year = ${year} AND w.quarter IS NULL
    ORDER BY w.words DESC NULLS LAST, b.title, b.id
  `.then((rows) => rows.map((r) => ({ ...r, estimated: r.estimated === true })));
}

/** `target`'s figures, a year's or a quarter's, as `planCapacity` reads them. */
export async function planPeriod(userId: string, target: string, today: string): Promise<PeriodCapacity> {
  if (!isYearOrQuarter(target)) throw new Error(`not a year or a quarter: ${target}`);
  const year = Number(target.slice(0, 4));
  const quarter = target.length > 4 ? Number(target.slice(-1)) : null;
  const cap = await planCapacity(userId, year, undefined, today);
  return quarter === null ? cap.year : cap.quarters[quarter - 1];
}
