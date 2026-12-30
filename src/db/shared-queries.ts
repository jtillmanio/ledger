// The reads no one screen owns: health, releases, the inbox, settings, the parked review and the Calibre log (6.80, D-282).
import { sql } from "./index";
import type { ReleaseSource } from "./book-release-writes";
import { bookWords, wordsEstimated } from "./query-parts";
import { bookListOrder } from "./library-queries";
import type { Precision } from "@/lib/format";
import { DEFAULT_WORDS_PER_PAGE } from "@/lib/book-add";
import type { Kind } from "@/lib/inbox";
import {
  DEFAULT_PLAN_VIEW, DEFAULT_SETTINGS, DEFAULT_SUGGEST_AUTHOR_YEARS, isPlanView, type SavedSettings,
} from "@/lib/settings";
import { DEFAULT_PLAN_OPENS_WEEKS } from "@/lib/plan-open";
import { today } from "@/lib/finish-date";
import { YEAR_ALONE } from "@/lib/release-date";
import { DEFAULT_PARKED_CADENCE, isParkedCadence, reviewDue, type ParkedMedia, type ParkedReviewState } from "@/lib/parked";

/** Whether the database answers and etl/views.sql is applied: run_progress is
 * the first view it creates, and a migration that drops views drops it too. */
export async function healthCheck(): Promise<{ views: boolean }> {
  const [row] = await sql<{ views: boolean }[]>`
    SELECT to_regclass('public.run_progress') IS NOT NULL AS views`;
  return row;
}

/**
 * A wanted book on *Coming out* (task 5.7). `grp` is `out`, a `YYYY-MM` month, a `YYYY` year Hardcover knows alone
 * (task 5.57b), or `none` for no date.
 */
export type WantedRelease = {
  id: string; title: string; author: string | null; series: string | null; series_position: number | null;
  universe: string | null; cover_url: string | null;
  /** The ids of its author, series and universe, so the row's names link to their pages (task 5.9b, TASK-141). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  /** The stored text, never cast: a malformed date prints as it was typed. NULL is announced but undated. */
  release_date: string | null;
  /** Where the date came from (task 5.57); NULL counts as typed. */
  source: ReleaseSource | null;
  /** The date before Hardcover last moved it, for 30 days after the move; else null. */
  was_date: string | null;
  /** Hardcover's date when yours is typed and differs: what the last check was told, never asked here. */
  hardcover_date: string | null;
  /** When Hardcover last answered for any book listed (task 5.57), the same on every row; null when it never has. */
  checked_at: string | null;
  grp: string;
};

/**
 * The books you want when they come out (task 5.7, D-35; owner, 2026-11-17): a live book with a `releases`
 * row and no `book_status` row at all, so a book you have put anywhere (Someday, Reading, Read, DNF, even
 * Unlisted) is not wanted. The page's order: *Out now* (a date on or before `today`), then each month
 * ascending, then *No date yet*; inside a group by date, then title. A date that is Hardcover's year alone
 * (`YEAR_ALONE`, task 5.57b) is in its year's own group, after that year's months, and out once the year is over
 * (`isReleased`, the same rule). `today` is the Eastern day (`today()`, task 1.16), a parameter so a test pins it.
 * Dates compare as the text they are stored in. `sort` and `dir` are the page's *Sort* (task 5.48;
 * `bookListOrder`): with none, *Release date*, the order above; `grp` is each row's group whatever the order, and the
 * page draws the groups only in their own order.
 */
export async function wantedReleases(userId: string, today: string, sort?: unknown, dir?: unknown) {
  // Its own order needs no `today`: the dates compare as text, so every date on or before today sorts before every date
  // after it, and the date alone puts *Out now*, then each month, then *No date yet* (NULL last), as the groups run.
  // A year alone sorts as a day after its 31 December: past years' before today, this year's after its every month.
  const order = bookListOrder("releases",
    "CASE WHEN y.alone THEN left(rl.release_date, 4) || '-12-32' ELSE rl.release_date END NULLS LAST, b.title, b.id", sort, dir);
  return sql<WantedRelease[]>`
    SELECT b.id, b.title, a.name AS author, s.name AS series, b.series_position, u.name AS universe, b.cover_url,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           rl.release_date, rl.source,
           CASE WHEN rl.moved_on > ${today}::date - 30 THEN rl.was_date END AS was_date,
           CASE WHEN rl.release_date IS NOT NULL AND rl.source IS DISTINCT FROM 'hardcover'
                THEN nullif(hc.body->>'date', rl.release_date) END AS hardcover_date,
           max(hc.fetched_at) OVER () AS checked_at,
           CASE WHEN rl.release_date IS NULL THEN 'none'
                WHEN y.alone AND left(rl.release_date, 4) >= left(${today}, 4) THEN left(rl.release_date, 4)
                WHEN rl.release_date <= ${today} THEN 'out'
                ELSE left(rl.release_date, 7) END AS grp
    FROM releases rl
    JOIN books b ON b.id = rl.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a        ON a.id = b.author_id
    LEFT JOIN book_series s    ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN hardcover_cache hc ON hc.key = 'release:' || b.hardcover_id
    CROSS JOIN LATERAL (SELECT rl.source = 'hardcover' AND rl.release_date ~ ${YEAR_ALONE} AS alone) y
    WHERE NOT EXISTS (SELECT 1 FROM book_status st WHERE st.book_id = b.id AND st.user_id = ${userId})
    ORDER BY ${sql.unsafe(order)}
  `;
}

/** An open quick-capture note (task 1.4b). `kind` null is *Unsure*; `music` from task 9.2 (TASK-230). */
export type InboxNote = { id: number; raw_text: string; kind: Kind | null; created_at: Date };

/** Your notes still waiting to be resolved, newest first (task 1.4b, `/inbox`). */
export async function unresolvedNotes(userId: string) {
  return sql<InboxNote[]>`
    SELECT id, raw_text, kind, created_at FROM inbox
    WHERE user_id = ${userId} AND resolved_at IS NULL
    ORDER BY created_at DESC, id DESC`;
}

/** How many notes are waiting: the dashboards' *N in inbox* chip (task 1.4b). */
export async function inboxCount(userId: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    SELECT COUNT(*)::int AS n FROM inbox WHERE user_id = ${userId} AND resolved_at IS NULL`;
  return row.n;
}

/** Your words per page (architecture § Metadata sources), or the column's default when you have no settings yet. */
export async function wordsPerPage(userId: string): Promise<number> {
  const [row] = await sql<{ wpp: number }[]>`
    SELECT words_per_page AS wpp FROM reading_settings WHERE user_id = ${userId}`;
  return row?.wpp ?? DEFAULT_WORDS_PER_PAGE;
}

/**
 * Your reading pace (task 2.0): the row, or the column defaults when you have none yet. Never
 * cached: another screen reads an edit on its next render, with no redeploy. It carries the parked
 * review's cadence too (task 5.15, TASK-110), so Settings draws its row with no query of its own, and
 * the weeks before the next quarter opens (task 5.34, TASK-209), for TASK-211's row, and the years
 * *From authors you've read* looks back (task 5.38, TASK-219), for TASK-223's, and the planning sheet's view
 * (task 5.38c, TASK-225), which `GET /api/plan/suggestions` answers.
 */
export async function readingSettings(userId: string): Promise<SavedSettings> {
  const [row] = await sql<{
    minutesPerDay: number; wordsPerMinute: number; wordsPerPage: number; parkedReview: string; planOpensWeeks: number;
    suggestAuthorYears: number; planView: string;
  }[]>`
    SELECT minutes_per_day AS "minutesPerDay", words_per_minute AS "wordsPerMinute", words_per_page AS "wordsPerPage",
           parked_review AS "parkedReview", plan_opens_weeks AS "planOpensWeeks",
           suggest_author_years AS "suggestAuthorYears", plan_view AS "planView"
    FROM reading_settings WHERE user_id = ${userId}`;
  if (!row) {
    return {
      ...DEFAULT_SETTINGS, parkedReview: DEFAULT_PARKED_CADENCE, planOpensWeeks: DEFAULT_PLAN_OPENS_WEEKS,
      suggestAuthorYears: DEFAULT_SUGGEST_AUTHOR_YEARS, planView: DEFAULT_PLAN_VIEW,
    };
  }
  return {
    ...row,
    parkedReview: isParkedCadence(row.parkedReview) ? row.parkedReview : DEFAULT_PARKED_CADENCE,
    planView: isPlanView(row.planView) ? row.planView : DEFAULT_PLAN_VIEW,
  };
}

/** The parked review as the app reads it (task 5.15, TASK-110): its state, each medium's count and whether it is due. */
export type ParkedReview = ParkedReviewState & ParkedMedia & { due: boolean };

/**
 * The parked review (task 5.15, TASK-110, D-105; every medium, task 8.8, TASK-200, D-182): the cadence and the
 * last review from your settings row (the column defaults when you have none), how many live books and live
 * films and shows are Parked (`books`, `watch`, and `parked` their sum, which the due rule reads), and whether
 * the review is due on the Eastern day of `now`, decided only by `reviewDue`. Never cached. The dashboards'
 * lines (each its own medium's count), the Inbox row (every medium's) and `/parked` read this.
 */
export async function parkedReview(userId: string, now = new Date()): Promise<ParkedReview> {
  const [row] = await sql<{ cadence: string | null; reviewedOn: string | null; books: number; watch: number }[]>`
    SELECT
      (SELECT parked_review FROM reading_settings WHERE user_id = ${userId}) AS cadence,
      (SELECT parked_reviewed_on::text FROM reading_settings WHERE user_id = ${userId}) AS "reviewedOn",
      (SELECT COUNT(*)::int
       FROM book_status st
       JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
       WHERE st.user_id = ${userId} AND st.status = 'parked') AS books,
      (SELECT COUNT(*)::int
       FROM title_status ts
       JOIN titles t ON t.id = ts.title_id AND t.deleted_at IS NULL
       WHERE ts.status = 'parked') AS watch`;
  const state: ParkedReviewState = {
    cadence: isParkedCadence(row.cadence) ? row.cadence : DEFAULT_PARKED_CADENCE,
    reviewedOn: row.reviewedOn,
    parked: row.books + row.watch,
  };
  return { ...state, books: row.books, watch: row.watch, due: reviewDue(state, today(now)) };
}

/** One row of the parked review (task 5.15, TASK-111): a Parked book, with what its row and the picker's header say. */
export type ParkedBook = {
  id: string; title: string; author: string | null; cover_url: string | null;
  /** Where it belongs (`bookSub`; task 2.2l, D-134), as `PlanBook` carries it. */
  universe: string | null; series: string | null; series_position: number | null;
  /** The ids of its author, series and universe, so the row's names link to their pages (task 5.9b, TASK-141). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  /** The Eastern day it was parked (TASK-108), for *Parked 4 months*. */
  parked_on: string;
  /** Not `none`: parked mid-read (`isParkedMidRead`), offered *Pick it back up*. */
  started_on_precision: Precision;
  /** `planBook`'s words: the stated count, else pages x your words per page (50 pages or more); null when unknown. */
  words: number | null;
  estimated: boolean;
};

/**
 * Everything you've parked (task 5.15, TASK-111, D-105), for `/parked`: every live Parked book, the
 * one parked longest first, then by title. Books only, until 5.16's runs. Words as `planBook` works
 * them out, so *Plan…*'s picker can say what the book adds to a period without a read of its own.
 */
export async function parkedBooks(userId: string): Promise<ParkedBook[]> {
  const rows = await sql<ParkedBook[]>`
    SELECT b.id, b.title, a.name AS author, b.cover_url,
           bu.name AS universe, bs.name AS series, b.series_position,
           a.id AS author_id, bs.id AS series_id, bu.id AS universe_id,
           st.parked_on::text AS parked_on, st.started_on_precision,
           ${bookWords()} AS words,
           ${wordsEstimated()} AS estimated
    FROM book_status st
    JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes bu ON bu.id = b.universe_id
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    WHERE st.user_id = ${userId} AND st.status = 'parked'
    ORDER BY st.parked_on, b.title, b.id`;
  return rows;
}

/** One sync run in the log's list (task 4.4, D-133): when, and how many came in, went out and wait. */
export type CalibreRun = { id: number; ranAt: string; in: number; out: number; waiting: number };

/**
 * Every Calibre sync run, newest first, with its counts (task 4.4, D-133). The counts are the
 * lengths of the report's lists, taken in SQL: none is stored (hard rule 2), and the reports
 * themselves aren't loaded, so a long log stays one small read. A list a report lacks, or holds as
 * anything but an array, counts 0: one odd row never takes the page down. `ranAt` is ISO; the page
 * says it in Eastern.
 */
export async function calibreRuns(): Promise<CalibreRun[]> {
  return sql<CalibreRun[]>`
    SELECT id, to_char(ran_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ranAt",
           CASE WHEN jsonb_typeof(report->'in') = 'array' THEN jsonb_array_length(report->'in') ELSE 0 END AS "in",
           CASE WHEN jsonb_typeof(report->'out') = 'array' THEN jsonb_array_length(report->'out') ELSE 0 END AS "out",
           CASE WHEN jsonb_typeof(report->'waiting') = 'array' THEN jsonb_array_length(report->'waiting') ELSE 0 END AS "waiting"
    FROM calibre_syncs ORDER BY ran_at DESC, id DESC`;
}

/** The newest `limit` runs' reports as the sync stored them, newest first: the page lists each change by book. One read, not one per run. */
export async function calibreReports(limit: number): Promise<{ id: number; report: import("./calibre-sync").SyncReport }[]> {
  return sql<{ id: number; report: import("./calibre-sync").SyncReport }[]>`
    SELECT id, report FROM calibre_syncs ORDER BY ran_at DESC, id DESC LIMIT ${limit}`;
}

/** When the last sync ran, as ISO, or null before any run: the dashboard's line and Settings' row read it. */
export async function lastCalibreSync(): Promise<string | null> {
  const [row] = await sql<{ at: string | null }[]>`
    SELECT to_char(max(ran_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at FROM calibre_syncs`;
  return row?.at ?? null;
}

/**
 * The authors, as they stand now, of the books the newest `limit` runs created (task 4.4): a run's
 * report names a created book by its title only, so the page asks who wrote it today, which shows
 * a stray new spelling. Read beside the reports, in the same wave, by the same newest-`limit` rule.
 * A book soft-deleted since has no entry.
 */
export async function createdBookAuthors(limit: number): Promise<Map<string, string | null>> {
  const rows = await sql<{ id: string; author: string | null }[]>`
    SELECT b.id, a.name AS author
    FROM books b LEFT JOIN authors a ON a.id = b.author_id
    WHERE b.deleted_at IS NULL AND b.id IN (
      SELECT e->>'bookId'
      FROM (SELECT report FROM calibre_syncs ORDER BY ran_at DESC, id DESC LIMIT ${limit}) s,
           jsonb_array_elements(CASE WHEN jsonb_typeof(s.report->'in') = 'array' THEN s.report->'in' ELSE '[]'::jsonb END) e
      WHERE e->>'kind' = 'created')`;
  return new Map(rows.map((r) => [r.id, r.author]));
}

/**
 * What has been decided of the newest run's waiting Calibre books (task 4.6, D-89): the Calibre id
 * → `merge` or `separate`, read from `calibre_decisions` for the ids in that run's `waiting` list.
 * Derived at read, so the sync log is never edited. A run with no waiting list, or one that isn't
 * an array, has none, and an entry whose Calibre id isn't a plain integer is skipped. Only a
 * decision the next sync would carry out counts: a merge whose Ledger book has since been
 * soft-deleted is ignored by the sync (it reads live books only), so it reads as undecided here.
 */
export async function waitingDecisions(): Promise<Map<number, "merge" | "separate">> {
  const rows = await sql<{ calibreId: number; decision: "merge" | "separate" }[]>`
    SELECT d.calibre_id AS "calibreId", d.decision
    FROM calibre_decisions d
    LEFT JOIN books b ON b.id = d.book_id AND b.deleted_at IS NULL
    WHERE (d.decision = 'separate' OR b.id IS NOT NULL)
      AND d.calibre_id IN (
        SELECT CASE WHEN e->>'calibreId' ~ '^[0-9]{1,18}$' THEN (e->>'calibreId')::bigint END
        FROM (SELECT report FROM calibre_syncs ORDER BY ran_at DESC, id DESC LIMIT 1) s,
             jsonb_array_elements(CASE WHEN jsonb_typeof(s.report->'waiting') = 'array' THEN s.report->'waiting' ELSE '[]'::jsonb END) e
        WHERE jsonb_typeof(e->'calibreId') = 'number')`;
  return new Map(rows.map((r) => [r.calibreId, r.decision]));
}

/**
 * Live books Calibre doesn't have (task 4.4, D-90): `books.calibre_id` is NULL, so no sync has
 * matched or made them. Derived, never stored; title order, with the author.
 */
export async function notInCalibre(): Promise<{ id: string; title: string; author: string | null }[]> {
  return sql<{ id: string; title: string; author: string | null }[]>`
    SELECT b.id, b.title, a.name AS author
    FROM books b LEFT JOIN authors a ON a.id = b.author_id
    WHERE b.deleted_at IS NULL AND b.calibre_id IS NULL
    ORDER BY lower(b.title), b.id`;
}
