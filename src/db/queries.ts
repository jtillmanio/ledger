import { sql } from "./index";
import { nextSeasonSql } from "./watch-queries";
import type { AutoKind, BookCopy, CopyState, FollowKind, FollowState, OwnedFormat, ReleaseSource } from "./writes";
import { readWhen, runSpan, type Precision } from "@/lib/format";
import { slug } from "@/lib/issue-slug";
import { FRESH_DAYS } from "@/lib/metron";
import type { Row } from "postgres";
import { DEFAULT_WORDS_PER_PAGE } from "@/lib/book-add";
import {
  NO_PLAN_FILTERS, PLAN_FILTER_KEYS, PLAN_LENGTHS, type PlanFilterKey, type PlanFilters, type PlanLength, type PlanOwned, type PlanSeries, type PlanSlot,
} from "@/lib/plan-filters";
import {
  type FinishBook, finishTotal, type FinishTotal, isLeft, type OutOfOrder, outOfOrder, restYear, type SeriesFacts, type Split, splitSeries, waitsForMore,
} from "@/lib/finish-series";
import {
  type Draft, type DraftBook, type DraftPick, draftQuarter, type Surprise, surprise, type Swap, swapPick, whyItFits,
} from "@/lib/plan-draft";
import { fillRecipe, type FilledSlot, meetsSlot, type RecipeBook, type RecipeSlot } from "@/lib/plan-recipe";
import { parseBookListSort, parseSort, type BookList, type Dir, type Sort } from "@/lib/library-sort";
import type { Kind } from "@/lib/inbox";
import type { ListSort } from "@/lib/list-sort";
import { decisionState, type RailBook } from "@/lib/plan-rail";
import {
  DEFAULT_PLAN_VIEW, DEFAULT_SETTINGS, DEFAULT_SUGGEST_AUTHOR_YEARS, isPlanView, periodCapacity, type ReadingSettings,
  type SavedSettings, wordsPerYear,
} from "@/lib/settings";
import { DEFAULT_PLAN_OPENS_WEEKS, quarterAfter, quarterOf, reminderQuarter } from "@/lib/plan-open";
import { today } from "@/lib/finish-date";
import { YEAR_ALONE } from "@/lib/release-date";
import { quarterDaysTo, readingPace, type ReadingPace } from "@/lib/look-back";
import { endedQuarter, quarterBefore, quarterStart } from "@/lib/quarter-close";
import { DEFAULT_PARKED_CADENCE, isParkedCadence, reviewDue, type ParkedMedia, type ParkedReviewState } from "@/lib/parked";

/* Raw SQL against the views in etl/views.sql. Drizzle's query builder is used
 * for writes; reads that join three or four views are clearer as SQL. */

/** The counts are cast to int in each query: a COUNT is a bigint, which postgres.js answers as text. */
export type RunRow = {
  id: string; title: string;
  // From the run_credit_line view: derived from issue credits, never typed.
  writers: string | null;
  // From the run_span view, never from runs: see etl/views.sql.
  series_issues: string | null; start_year: number | null; end_year: number | null;
  dated_issues: number;
  tier: number | null; why: string | null; spine: boolean; tracks: string[];
  total_issues: number; read_issues: number; pct: number;
  state: "empty" | "unread" | "reading" | "read";
  readiness: "blocked" | "ready_hard" | "ready_all";
  hard_left: number; soft_left: number;
  /** Its place in the Up next queue (task 1.10), or null when it isn't queued. */
  queued_ordinal: number | null;
};

/** A page of rows plus the size of the whole list, so a screen never prints its
 * LIMIT as if it were the count (R2-05). */
export type WithTotal<T> = T & { total: number };

/** Whether the database answers and etl/views.sql is applied: run_progress is
 * the first view it creates, and a migration that drops views drops it too. */
export async function healthCheck(): Promise<{ views: boolean }> {
  const [row] = await sql<{ views: boolean }[]>`
    SELECT to_regclass('public.run_progress') IS NOT NULL AS views`;
  return row;
}

export async function listRuns(userId: string, track?: string): Promise<RunRow[]> {
  return sql<RunRow[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, r.spine,
           COALESCE(ARRAY_AGG(t.name ORDER BY t.name)
                    FILTER (WHERE t.name IS NOT NULL), '{}') AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state,
           rd.readiness,
           (rd.hard_total - rd.hard_done)::int AS hard_left,
           (rd.soft_total - rd.soft_done)::int AS soft_left,
           q.ordinal AS queued_ordinal
    FROM runs r
    JOIN run_progress  rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_readiness rd ON rd.run_id = r.id AND rd.user_id = ${userId}
    JOIN run_span      rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    LEFT JOIN run_queue q   ON q.run_id = r.id AND q.user_id = ${userId}
    LEFT JOIN run_tracks rt ON rt.run_id = r.id
    LEFT JOIN tracks t      ON t.id = rt.track_id
    LEFT JOIN blocks b      ON b.id = r.block_id
    WHERE NOT r.placeholder AND r.deleted_at IS NULL
      -- Not on the join above: a run in two tracks still names both under either's filter.
      AND (${track ?? null}::text IS NULL
           OR EXISTS (SELECT 1 FROM run_tracks f WHERE f.run_id = r.id AND f.track_id = ${track ?? null}))
    GROUP BY r.id, b.number, rp.total_issues, rp.read_issues, rp.pct, rp.state,
             rd.readiness, rd.hard_total, rd.hard_done, rd.soft_total, rd.soft_done,
             rs.series_issues, rs.start_year, rs.end_year, rs.dated_issues, cl.writers, q.ordinal
    ORDER BY b.number NULLS LAST, r.sequence NULLS LAST, rs.start_year NULLS LAST
  `;
}

/** The "what can I start tonight" list. Replaces the DASHBOARD tab. With
 * `unqueued`, only the runs that aren't in the Up next queue (task 1.10). */
export async function readyToRead(userId: string, limit = 20, { unqueued = false } = {}) {
  return sql<WithTotal<RunRow>[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, r.spine,
           COALESCE(ARRAY_AGG(t.name ORDER BY t.name)
                    FILTER (WHERE t.name IS NOT NULL), '{}') AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state, rd.readiness,
           (rd.hard_total - rd.hard_done)::int AS hard_left,
           (rd.soft_total - rd.soft_done)::int AS soft_left,
           q.ordinal AS queued_ordinal,
           COUNT(*) OVER ()::int AS total
    FROM runs r
    JOIN run_progress  rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_readiness rd ON rd.run_id = r.id AND rd.user_id = ${userId}
    JOIN run_span      rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    LEFT JOIN run_queue q   ON q.run_id = r.id AND q.user_id = ${userId}
    LEFT JOIN run_tracks rt ON rt.run_id = r.id
    LEFT JOIN tracks t      ON t.id = rt.track_id
    WHERE NOT r.placeholder AND r.deleted_at IS NULL
      AND rp.state = 'unread'
      AND rd.readiness = 'ready_all'
      AND rp.total_issues > 0
      AND (NOT ${unqueued} OR q.run_id IS NULL)
    GROUP BY r.id, rp.total_issues, rp.read_issues, rp.pct, rp.state,
             rd.readiness, rd.hard_total, rd.hard_done, rd.soft_total, rd.soft_done,
             rs.series_issues, rs.start_year, rs.end_year, rs.dated_issues, cl.writers, q.ordinal
    ORDER BY r.tier NULLS LAST, rp.total_issues ASC
    LIMIT ${limit}
  `;
}

/** A row of the Up next queue (task 1.10): a queued run nothing of which is read. */
export type QueueRow = {
  id: string; title: string; writers: string | null;
  start_year: number | null; end_year: number | null; total_issues: number;
  ordinal: number; readiness: "blocked" | "ready_hard" | "ready_all";
  blocked_by: number; soft_left: number;
  /** The run's cover (task 4.3): its lowest-sequence live placement whose issue has one; null when none does. */
  cover_url: string | null;
};

/**
 * The queue's unstarted runs, in queue order: the dashboard's shelf and the
 * status screen's Up next. Their state comes from run_queue_state, so a run
 * you start leaves this list with its row (and ordinal) intact, and comes back
 * to the same place when it is unmarked to zero (data model 2.16).
 */
export async function upNext(userId: string) {
  return sql<QueueRow[]>`
    SELECT r.id, r.title, cl.writers, rs.start_year, rs.end_year, qs.total_issues::int AS total_issues,
           qs.ordinal, qs.readiness, qs.blocked_by::int AS blocked_by, qs.soft_left::int AS soft_left, cv.cover_url
    FROM run_queue_state qs
    JOIN runs r            ON r.id = qs.run_id
    JOIN run_span      rs  ON rs.run_id = qs.run_id
    JOIN run_credit_line cl ON cl.run_id = qs.run_id
    LEFT JOIN LATERAL (
      SELECT i.cover_url
      FROM run_issues ri
      JOIN issues i ON i.id = ri.issue_id AND i.deleted_at IS NULL
      WHERE ri.run_id = qs.run_id AND ri.deleted_at IS NULL AND i.cover_url IS NOT NULL
      ORDER BY ri.sequence, ri.id
      LIMIT 1
    ) cv ON true
    WHERE qs.user_id = ${userId} AND qs.state = 'unstarted'
    ORDER BY qs.ordinal
  `;
}

/**
 * *Ready, not queued* (task 1.10, 1.9): the unread runs the queue doesn't hold
 * that can be started, `ready_all` first and then `ready_hard`, each in track →
 * block → run order (design §11.2, D-79), with the count of all of them. `tracks`
 * has no order column, so a run sorts under the first of its tracks by name (its
 * block's track when it has no `run_tracks` row); a run in no block comes last.
 * A blocked run is in neither this list nor above it. The limit is far above the
 * catalog's 258 runs: the status tab's count is its rows (task 1.9).
 */
export function readyNotQueued(userId: string, limit = 500) {
  return sql<WithTotal<RunRow>[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, r.spine, '{}'::text[] AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state, rd.readiness,
           (rd.hard_total - rd.hard_done)::int AS hard_left,
           (rd.soft_total - rd.soft_done)::int AS soft_left,
           NULL::int AS queued_ordinal,
           COUNT(*) OVER ()::int AS total
    FROM runs r
    JOIN run_progress  rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_readiness rd ON rd.run_id = r.id AND rd.user_id = ${userId}
    JOIN run_span      rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    LEFT JOIN blocks b  ON b.id = r.block_id
    LEFT JOIN tracks bt ON bt.id = b.track_id
    WHERE NOT r.placeholder AND r.deleted_at IS NULL
      AND rp.state = 'unread'
      AND rd.readiness IN ('ready_all', 'ready_hard')
      AND rp.total_issues > 0
      AND NOT EXISTS (SELECT 1 FROM run_queue q WHERE q.run_id = r.id AND q.user_id = ${userId})
    ORDER BY (rd.readiness = 'ready_hard'), (b.id IS NULL),
             COALESCE((SELECT MIN(t.name) FROM run_tracks rt JOIN tracks t ON t.id = rt.track_id WHERE rt.run_id = r.id), bt.name),
             b.number, r.sequence, r.title, r.id
    LIMIT ${limit}
  `;
}

/** The resume pointer (task 1.6): the lowest sequence whose *placement* is
 * unread, so an issue read only in another run still stops it (data model
 * 2.14). Derived, never stored. `next_ordinal` is its position among the run's
 * live placements, the n of the spine row's `#p-n`. RunSpine applies the same
 * rule to its rows so a mark moves it; test/resume-pointer.test.ts holds the two
 * to one answer. */
export async function inProgressRuns(userId: string) {
  return sql<(RunRow & { next_label: string; next_notes: string | null; next_ordinal: number })[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, r.spine, '{}'::text[] AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state,
           'ready_all' AS readiness, 0 AS hard_left, 0 AS soft_left, NULL::int AS queued_ordinal,
           nx.label AS next_label, nx.notes AS next_notes, nx.ordinal AS next_ordinal
    FROM runs r
    JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_span     rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    JOIN LATERAL (
      SELECT i.label, ri.notes,
             (SELECT COUNT(*)::int FROM live_run_issues o
              WHERE o.run_id = ri.run_id AND o.sequence <= ri.sequence) AS ordinal
      FROM live_run_issues ri
      JOIN issues i ON i.id = ri.issue_id
      LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.placement_id IS NULL
      ORDER BY ri.sequence
      LIMIT 1
    ) nx ON true
    WHERE r.deleted_at IS NULL AND rp.state = 'reading'
    ORDER BY rp.pct DESC, r.id
  `;
}

/** A row of the status screen's *In flight* tab (task 1.9): a started run and its resume pointer. */
export type InFlightRun = RunRow & {
  next_label: string; next_notes: string | null; next_ordinal: number;
  last_read_at: Date | null; last_read_precision: Precision;
};

/**
 * Comics *In flight* (task 1.9): the runs with some placements read and some
 * not, most recently touched first (the latest dated read, an undated one last),
 * each with its resume pointer, by the rule `inProgressRuns` uses. Queued or
 * not: a started run leaves Up next through `run_queue_state`, never this list.
 */
export async function inFlightRuns(userId: string) {
  return sql<InFlightRun[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, r.spine, '{}'::text[] AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state,
           'ready_all' AS readiness, 0 AS hard_left, 0 AS soft_left, NULL::int AS queued_ordinal,
           nx.label AS next_label, nx.notes AS next_notes, nx.ordinal AS next_ordinal,
           lr.completed_at AS last_read_at, COALESCE(lr.completed_at_precision, 'none') AS last_read_precision
    FROM runs r
    JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_span     rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    JOIN LATERAL (
      SELECT i.label, ri.notes,
             (SELECT COUNT(*)::int FROM live_run_issues o
              WHERE o.run_id = ri.run_id AND o.sequence <= ri.sequence) AS ordinal
      FROM live_run_issues ri
      JOIN issues i ON i.id = ri.issue_id
      LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.placement_id IS NULL
      ORDER BY ri.sequence
      LIMIT 1
    ) nx ON true
    LEFT JOIN LATERAL (
      SELECT p.completed_at, p.completed_at_precision
      FROM live_run_issues ri
      JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.completed_at_precision <> 'none'
      ORDER BY p.completed_at DESC, (p.completed_at_precision = 'exact') DESC
      LIMIT 1
    ) lr ON true
    WHERE r.deleted_at IS NULL AND NOT r.placeholder AND rp.state = 'reading'
    ORDER BY lr.completed_at DESC NULLS LAST, r.id
  `;
}

/** A row of the status screen's *Done* tab (task 1.9): a run with every placement read. */
export type DoneRun = {
  id: string; title: string; writers: string | null;
  start_year: number | null; end_year: number | null; total_issues: number;
  finished_at: Date | null; finished_precision: Precision;
  /** The run's earliest dated read here (`run_state.started_at`, task 1.17) and its precision. */
  started_at: Date | null; started_precision: Precision;
};

/**
 * Comics *Done* (task 1.9): the runs whose own placements are all read, from
 * `run_state` (read elsewhere does not count, data model 2.14), the latest
 * finish first. A run read only with undated marks has no finish date and sorts
 * after every dated one. The start is the span's (task 1.17).
 */
export async function doneRuns(userId: string) {
  return sql<DoneRun[]>`
    SELECT r.id, r.title, cl.writers, rs.start_year, rs.end_year, st.total_issues::int AS total_issues,
           st.finished_at, COALESCE(fp.completed_at_precision, 'none') AS finished_precision,
           st.started_at, COALESCE(sp.completed_at_precision, 'none') AS started_precision
    FROM run_state st
    JOIN runs r ON r.id = st.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
    JOIN run_span rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    LEFT JOIN LATERAL (
      SELECT p.completed_at_precision
      FROM live_run_issues ri
      JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.completed_at = st.finished_at
      ORDER BY (p.completed_at_precision = 'exact') DESC
      LIMIT 1
    ) fp ON true
    -- The precision of the run's start (task 1.17): the read at started_at among
    -- its own placements, an exact one winning a tie (as fp does for the finish).
    LEFT JOIN LATERAL (
      SELECT p.completed_at_precision
      FROM live_run_issues ri
      JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.completed_at = st.started_at
      ORDER BY (p.completed_at_precision = 'exact') DESC
      LIMIT 1
    ) sp ON true
    WHERE st.user_id = ${userId} AND st.state = 'read'
    ORDER BY st.finished_at DESC NULLS LAST, r.title, r.id
  `;
}

/** The thumb bar's reach (task 1.8b): a run's unread placements in reading order,
 * the first `limit` of them, with whether the whole run spans one series so the
 * mark verb can say `#141` alone (M-10). The first unread placement is the
 * resume pointer (`inProgressRuns`), by the same rule. With no `runId` it is the
 * dashboard's hero, the reading run furthest along (`inProgressRuns()[0]`), so
 * the dashboard asks for it in the same wave as the list instead of after it;
 * `run_id` says which run that was. The label parse is run_span's, written with
 * POSIX classes since a backslash does not survive the template, and
 * `singleSeries()` in src/lib/format.ts agrees with it. */
export async function nextUnread(userId: string, runId: string | null = null, limit = 50) {
  const rows = await sql<{
    run_id: string; placement_id: number; label: string; type: string; notes: string | null; single_series: boolean;
  }[]>`
    WITH target AS (
      SELECT COALESCE(${runId}::text, (
        SELECT r.id FROM runs r
        JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
        WHERE r.deleted_at IS NULL AND rp.state = 'reading'
        ORDER BY rp.pct DESC, r.id
        LIMIT 1
      )) AS id
    ),
    parsed AS (
      SELECT ri.run_id, ri.id, ri.sequence, ri.type, ri.notes, i.label,
             (p.placement_id IS NULL) AS unread,
             regexp_match(i.label, '^(.+?)[[:space:]]*#[[:space:]]*(-?[0-9]+([.][0-9]+)?)[[:space:]]*$') AS m
      FROM live_run_issues ri
      JOIN target t ON t.id = ri.run_id
      JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL
      JOIN issues i ON i.id = ri.issue_id
      LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
    )
    SELECT run_id, id AS placement_id, label, type, notes,
           (SELECT bool_and(m IS NOT NULL) AND COUNT(DISTINCT btrim(m[1])) = 1 FROM parsed) AS single_series
    FROM parsed
    WHERE unread
    ORDER BY sequence
    LIMIT ${limit}
  `;
  return {
    // With nothing unread there are no rows to say which run it was.
    run_id: rows[0]?.run_id ?? runId,
    issues: rows.map((r) => ({ placement_id: r.placement_id, label: r.label, type: r.type, notes: r.notes })),
    // With nothing unread there is nothing to name.
    single_series: rows[0]?.single_series ?? false,
  };
}

/** One wave, not three: the header, the spine and the prerequisites don't
 * depend on each other, so they go out together and a missing run is caught
 * after (task 0.9). An unknown id costs two empty queries; a known one saves
 * two round trips. */
export async function runDetail(userId: string, runId: string) {
  const [[run], rows, prereqs] = await Promise.all([runHeader(userId, runId),
    runSpine(userId, runId), runPrereqs(userId, runId)]);
  if (!run) return null;
  const issues = rows.map(({ first_read_at, first_read_precision, ...r }) => ({
    ...r, read_elsewhere_when: readWhen(first_read_at, first_read_precision),
  }));
  const { last_read_at, last_read_precision, started_at, started_precision, ...header } = run;
  return {
    run: {
      ...header,
      last_read_when: readWhen(last_read_at, last_read_precision),
      // The hero's span line (task 1.17): *Started Mar 2026*, and *Mar–Sep 2026* once read.
      started_when: runSpan(started_at, started_precision),
      span_when: header.state === "read" ? runSpan(started_at, started_precision, last_read_at, last_read_precision) : null,
    },
    issues, prereqs,
  };
}

function runHeader(userId: string, runId: string) {
  return sql<
    (RunRow & {
      notes: string | null; artists: string | null; why_source: "hand" | "claude"; placeholder: boolean;
      credited_issues: number; distinct_issues: number;
      last_read_at: Date | null; last_read_precision: Precision;
      started_at: Date | null; started_precision: Precision;
    })[]
  >`
    SELECT r.*, cl.writers, cl.artists, cl.credited_issues::int AS credited_issues, cl.issue_count::int AS distinct_issues,
           rs.series_issues, rs.start_year, rs.end_year, rs.dated_issues::int AS dated_issues,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state, rd.readiness,
           COALESCE(ARRAY_AGG(t.name ORDER BY t.name)
                    FILTER (WHERE t.name IS NOT NULL), '{}') AS tracks,
           lr.completed_at AS last_read_at,
           COALESCE(lr.completed_at_precision, 'none') AS last_read_precision,
           st.started_at, COALESCE(sp.completed_at_precision, 'none') AS started_precision,
           q.ordinal AS queued_ordinal
    FROM runs r
    JOIN run_progress  rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_state     st ON st.run_id = r.id AND st.user_id = ${userId}
    JOIN run_readiness rd ON rd.run_id = r.id AND rd.user_id = ${userId}
    JOIN run_span      rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    LEFT JOIN run_queue q   ON q.run_id = r.id AND q.user_id = ${userId}
    LEFT JOIN run_tracks rt ON rt.run_id = r.id
    LEFT JOIN tracks t      ON t.id = rt.track_id
    -- The fully-read badge's date (task 1.6): the latest dated read here. An
    -- undated read has no date to show, so a run read only that way has none.
    LEFT JOIN LATERAL (
      SELECT p.completed_at, p.completed_at_precision
      FROM live_run_issues ri
      JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.completed_at_precision <> 'none'
      -- On a tie, an exact read wins over a guessed one.
      ORDER BY p.completed_at DESC, (p.completed_at_precision = 'exact') DESC
      LIMIT 1
    ) lr ON true
    -- The precision of the run's start (task 1.17): the read at started_at among
    -- its own placements, an exact one winning a tie (as fp does for the finish).
    LEFT JOIN LATERAL (
      SELECT p.completed_at_precision
      FROM live_run_issues ri
      JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.run_id = r.id AND p.completed_at = st.started_at
      ORDER BY (p.completed_at_precision = 'exact') DESC
      LIMIT 1
    ) sp ON true
    WHERE r.id = ${runId} AND r.deleted_at IS NULL
    GROUP BY r.id, rp.total_issues, rp.read_issues, rp.pct, rp.state, rd.readiness,
             rs.series_issues, rs.start_year, rs.end_year, rs.dated_issues,
             cl.writers, cl.artists, cl.credited_issues, cl.issue_count,
             lr.completed_at, lr.completed_at_precision, st.started_at, sp.completed_at_precision, q.ordinal
  `;
}

function runSpine(userId: string, runId: string) {
  // Placements, not issues: type, notes and read state belong to where the issue
  // sits in this run (data model 2.14). `completed` is read *here*; a read in
  // another run does not tick it. An issue appears at most once per run (D-R2-1).
  // `read_elsewhere` is the other runs it is read in, earliest read first, from
  // issue_read_runs: the spine's grey hint (0.8b). It never includes this run, so
  // the hint can return after an untick. The date is only that of a read
  // elsewhere, so it is withheld while the row is read here.
  // `pending`: no Metron record yet, so *metadata pending* (task 1.4c) until 4.1 fills it.
  return sql<{
    id: string; placement_id: number; sequence: number; label: string; type: string;
    notes: string | null; completed: boolean; read_elsewhere: string[];
    first_read_at: Date | null; first_read_precision: Precision; pending: boolean; cover_url: string | null;
  }[]>`
    SELECT ri.issue_id AS id, ri.id AS placement_id, ri.sequence, i.label, ri.type, ri.notes,
           (i.metron_id IS NULL) AS pending, i.cover_url,
           (p.placement_id IS NOT NULL) AS completed,
           COALESCE(rr.titles, '{}') AS read_elsewhere,
           CASE WHEN p.placement_id IS NULL THEN irr.first_read_at END AS first_read_at,
           CASE WHEN p.placement_id IS NULL THEN COALESCE(irr.first_read_precision, 'none')
                ELSE 'none' END AS first_read_precision
    FROM live_run_issues ri
    JOIN issues i ON i.id = ri.issue_id
    LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
    LEFT JOIN issue_read_runs irr ON irr.issue_id = ri.issue_id AND irr.user_id = ${userId}
    LEFT JOIN LATERAL (
      SELECT array_agg(r2.title ORDER BY u.o) AS titles
      FROM unnest(irr.run_ids) WITH ORDINALITY u(id, o)
      JOIN runs r2 ON r2.id = u.id
      WHERE u.id <> ri.run_id
    ) rr ON true
    WHERE ri.run_id = ${runId}
    ORDER BY ri.sequence
  `;
}

function runPrereqs(userId: string, runId: string) {
  return sql<{
    id: string; title: string; type: string; pct: number; depth: number;
  }[]>`
    SELECT r.id, r.title, a.type, rp.pct, a.depth
    FROM run_ancestors(${runId}) a
    JOIN runs r          ON r.id = a.run_id AND r.deleted_at IS NULL
    JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    ORDER BY a.depth, a.type DESC, r.title
  `;
}

/** One run that places an issue, as the issue sheet's *Your record* lists it (task 3.5, TASK-080). */
export type IssuePlacement = {
  placement_id: number; run_id: string; run_title: string;
  /** Its reading position in that run, and how many live placements the run has: *issue 45 of 381*. */
  sequence: number; run_total: number;
  /** Read in that run (data model 2.14), and when: `readWhen`'s *Mar 2025*, null for an undated read. */
  completed: boolean; read_when: string | null;
  /** The run the sheet was opened from: *this run*. */
  this_run: boolean;
};

export type IssueCredit = { role: "writer" | "artist" | "inker" | "colorist" | "letterer" | "cover"; name: string };

export type IssueDetail = {
  id: string; run_id: string; label: string; story_title: string | null; story_arc: string | null;
  /** Calendar days as stored (`YYYY-MM-DD`); null when undated. */
  cover_date: string | null; store_date: string | null;
  cover_url: string | null; pending: boolean;
  /** Every credit, writer, artist, inker, colorist, letterer, cover, then by name: the sheet picks which it shows. */
  credits: IssueCredit[];
  /** Every live run that places it, the opening run first, then by title. */
  placements: IssuePlacement[];
};

/**
 * One live issue as the issue sheet draws it (task 3.5, TASK-080; docs/04-design.md § 13): its
 * facts, its credits and every live run that places it, with its position and its read state in that
 * run (data model 2.14: read state is the placement's, so a read in one run reads nothing in
 * another). `runId` is the run the sheet was opened from. Null when the issue is unknown or removed,
 * or that run doesn't place it (a removed placement or run counts as none): the route's not-found.
 */
export async function issueDetail(userId: string, runId: string, issueId: string): Promise<IssueDetail | null> {
  const [[issue], placements, credits] = await Promise.all([
    sql<Omit<IssueDetail, "run_id" | "credits" | "placements">[]>`
      SELECT i.id, i.label, i.story_title, i.story_arc, i.cover_date::text AS cover_date,
             i.store_date::text AS store_date, i.cover_url, (i.metron_id IS NULL) AS pending
      FROM issues i
      WHERE i.id = ${issueId} AND i.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM live_run_issues ri
                    JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
                    WHERE ri.issue_id = i.id AND ri.run_id = ${runId})
    `,
    sql<(Omit<IssuePlacement, "read_when"> & { completed_at: Date | null; precision: Precision })[]>`
      SELECT ri.id AS placement_id, ri.run_id, r.title AS run_title,
             -- Its place among the live placements: a removed one keeps its sequence.
             (SELECT COUNT(*)::int FROM live_run_issues t WHERE t.run_id = ri.run_id AND t.sequence <= ri.sequence) AS sequence,
             (SELECT COUNT(*)::int FROM live_run_issues t WHERE t.run_id = ri.run_id) AS run_total,
             (p.placement_id IS NOT NULL) AS completed, p.completed_at,
             COALESCE(p.completed_at_precision, 'none') AS precision,
             (ri.run_id = ${runId}) AS this_run
      FROM live_run_issues ri
      -- A placeholder run is a forward-declared prerequisite, hidden from every run list.
      JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
      LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
      WHERE ri.issue_id = ${issueId}
      ORDER BY (ri.run_id = ${runId}) DESC, r.title, ri.run_id
    `,
    sql<IssueCredit[]>`
      SELECT ic.role, c.name
      FROM issue_credits ic
      JOIN creators c ON c.id = ic.creator_id
      WHERE ic.issue_id = ${issueId}
      ORDER BY array_position(ARRAY['writer', 'artist', 'inker', 'colorist', 'letterer', 'cover'], ic.role), c.name, c.id
    `,
  ]);
  if (!issue) return null;
  return {
    ...issue, run_id: runId, credits: [...credits],
    placements: placements.map(({ completed_at, precision, ...p }) => ({ ...p, read_when: readWhen(completed_at, precision) })),
  };
}

/** Distinct issues in the catalog and how many are read. A crossover placed in
 * three runs counts once, so this is not a sum of runs or tracks; it is read
 * once any of its live placements is (data model 2.14). */
export async function catalogTotals(userId: string) {
  const [row] = await sql<{ total: number; read: number }[]>`
    SELECT COUNT(DISTINCT ri.issue_id)::int AS total,
           (COUNT(DISTINCT ri.issue_id) FILTER (WHERE p.placement_id IS NOT NULL))::int AS read
    FROM live_run_issues ri
    JOIN runs r ON r.id = ri.run_id AND NOT r.placeholder AND r.deleted_at IS NULL
    LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
  `;
  return row;
}

export async function trackSummary(userId: string) {
  return sql<{
    track_id: string; track_name: string; total_runs: number; runs_read: number;
    total_issues: number; read_issues: number; ready_now: number;
  }[]>`
    SELECT * FROM track_progress WHERE user_id = ${userId} ORDER BY track_name
  `;
}

/* ---------------------------------------------------------------- books */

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
    LEFT JOIN LATERAL (
      SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
      FROM read_events e
      WHERE e.user_id = ${userId} AND e.book_id = b.id
      ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
      LIMIT 1
    ) lr ON st.status = 'read'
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
function bookListOrder(list: BookList, own: string, sort?: unknown, dir?: unknown): string {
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
function listOrder(sort: ListSort, dir: Dir, c: GroupCols): string {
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
 * Whether a plan row is a book still to read there (task 5.32): a To read book's, or a Read book's planned reread
 * (`reading_plan.reread`, D-206). A Read book's other rows are where it was planned and read. Needs the plan row as
 * `pp` (`plan_period`) and its book's status as `st`.
 */
const STILL_TO_READ = "(st.status = 'to_read' OR (st.status = 'read' AND pp.reread))";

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
      LEFT JOIN LATERAL (
        SELECT e.started_on, e.started_on_precision
        FROM read_events e
        WHERE e.user_id = ${userId} AND e.book_id = b.id
        ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
        LIMIT 1
      ) lr ON st.status = 'read'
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
    LEFT JOIN LATERAL (
      SELECT e.started_on, e.started_on_precision
      FROM read_events e
      WHERE e.user_id = ${userId} AND e.book_id = b.id
      ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
      LIMIT 1
    ) lr ON st.status = 'read'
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
    LEFT JOIN LATERAL (
      SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
      FROM read_events e
      WHERE e.user_id = ${userId} AND e.book_id = b.id
      ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
      LIMIT 1
    ) lr ON st.status = 'read'
    WHERE st.user_id = ${userId} AND st.status IN ('read', 'dnf')
    ORDER BY ${sql.unsafe(order)}
  `;
}

/** The Top books year switcher (task 3.4b, D-122): each year with a finished read, and the undated reads. */
export type TopBookYears = { years: { year: number; reads: number }[]; undated: number };

/**
 * The years Top books can show (task 3.4b, D-122, R2-08): every year with a
 * finished read of a live book, newest first, with its reads counted as
 * `book_reads` counts them (D-65: a reread counts in its own year), and how many
 * reads have no date, which the switcher ends with as *No year*.
 */
export async function topBookYears(userId: string): Promise<TopBookYears> {
  const [row] = await sql<TopBookYears[]>`
    WITH r AS (
      SELECT extract(year FROM r.finished_on)::int AS year
      FROM book_reads r JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
      WHERE r.user_id = ${userId}
    )
    SELECT
      (SELECT COALESCE(json_agg(json_build_object('year', y.year, 'reads', y.reads) ORDER BY y.year DESC), '[]'::json)
       FROM (SELECT year, COUNT(*)::int AS reads FROM r WHERE year IS NOT NULL GROUP BY year) y) AS years,
      (SELECT COUNT(*)::int FROM r WHERE year IS NULL) AS undated
  `;
  return row;
}

/** One read on the Top books page (task 3.4b): its place in its year's ranking, and what its row shows. */
export type TopRead = {
  /** The `read_events` row; null for a read its `read` status holds with no log row (D-65), ranked by its book. */
  read_id: number | null;
  book_id: string; title: string; author: string | null;
  series: string | null; series_position: number | null; universe: string | null;
  /** The ids of its author, series and universe, so the row's names link to their pages (task 5.9b, TASK-141). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  cover_url: string | null; pending: boolean;
  finished_on: string | null; finished_on_precision: Precision;
  /** `audio` is a listen (task 1.23), ranked like any read. */
  format: "text" | "audio";
  /** Its place in the year (`read_events.year_rank`); null when not ranked yet. */
  year_rank: number | null;
};

/**
 * A year's reads as Top books lists them (task 3.4b, D-101, D-122): the ranked
 * reads in their order (`year_rank`, then the read's id, as `rankRead` orders
 * them), then the rest, *Not ranked yet*, by finish date and title. Every read
 * of a live book `book_reads` counts: the log, and a `read` status with no log
 * row, which has no read id and no rank. `year` null is *No year*: the reads
 * with no date (R2-08), none of them ranked. The top ten is the first ten, read
 * off this order, never stored (Hard rule 2).
 */
export async function topBooksYear(userId: string, year: number | null): Promise<TopRead[]> {
  return sql<TopRead[]>`
    SELECT r.read_id, b.id AS book_id, b.title, a.name AS author,
           s.name AS series, b.series_position, u.name AS universe,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           b.cover_url, (b.hardcover_id IS NULL) AS pending,
           r.finished_on::text AS finished_on, r.finished_on_precision, r.format, r.year_rank
    FROM (
      SELECT e.id AS read_id, e.book_id, e.finished_on, e.finished_on_precision, e.format::text AS format, e.year_rank
      FROM read_events e WHERE e.user_id = ${userId} AND e.book_id IS NOT NULL
      UNION ALL
      SELECT NULL::int, s.book_id, s.finished_on, s.finished_on_precision, 'text', NULL::int
      FROM book_status s
      WHERE s.user_id = ${userId} AND s.status = 'read'
        AND NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = s.user_id AND e.book_id = s.book_id)
    ) r
    JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE CASE WHEN ${year}::int IS NULL THEN r.finished_on IS NULL
               ELSE extract(year FROM r.finished_on) = ${year}::int END
    ORDER BY (r.year_rank IS NULL), r.year_rank, CASE WHEN r.year_rank IS NOT NULL THEN r.read_id END,
             r.finished_on, b.title, b.id
  `;
}

/**
 * The read *This or that* places (task 3.4b, D-101): the read with its book,
 * its finish year (D-21; null for a read with no date, which has no year to
 * rank in), and that year's other ranked reads, best first, in `topBooksYear`'s
 * order (a read already ranked is never compared with itself). Null for a read
 * that is missing, not this user's, a comic's, or of a removed book.
 */
export async function rankSorterRead(
  userId: string, readId: number,
): Promise<{ read: TopRead; year: number | null; ranked: TopRead[] } | null> {
  const [read] = await sql<(TopRead & { year: number | null })[]>`
    SELECT e.id AS read_id, b.id AS book_id, b.title, a.name AS author,
           s.name AS series, b.series_position, u.name AS universe,
           a.id AS author_id, s.id AS series_id, u.id AS universe_id,
           b.cover_url, (b.hardcover_id IS NULL) AS pending,
           e.finished_on::text AS finished_on, e.finished_on_precision, e.format::text AS format, e.year_rank,
           extract(year FROM e.finished_on)::int AS year
    FROM read_events e
    JOIN books b ON b.id = e.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series s ON s.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE e.id = ${readId} AND e.user_id = ${userId}
  `;
  if (!read) return null;
  const { year, ...own } = read;
  // The read is placed against the others: a read already ranked is left out of its own list.
  const ranked = year === null ? []
    : (await topBooksYear(userId, year)).filter((r) => r.year_rank !== null && r.read_id !== readId);
  return { read: own, year, ranked };
}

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
           array_remove(ARRAY[CASE WHEN EXISTS (SELECT 1 FROM book_copies oc
                                                WHERE oc.book_id = b.id AND oc.format = 'physical' AND oc.state = 'own')
                                   THEN 'physical' END,
                              CASE WHEN EXISTS (SELECT 1 FROM book_copies oc
                                                WHERE oc.book_id = b.id AND oc.format = 'audio' AND oc.state = 'own')
                                   THEN 'audio' END,
                              CASE WHEN b.calibre_id IS NOT NULL THEN 'ebook' END], NULL) AS owned,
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
    LEFT JOIN LATERAL (
      SELECT e.started_on, e.started_on_precision
      FROM read_events e
      WHERE e.user_id = ${userId} AND e.book_id = b.id
      ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
      LIMIT 1
    ) lr ON st.status = 'read'
    WHERE b.id = ${bookId} AND b.deleted_at IS NULL`;
  return row ?? null;
}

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
      (SELECT COUNT(*)::int
       FROM book_status st
       JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
       WHERE st.user_id = ${userId} AND st.status = 'parked') AS parked,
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
             LEFT JOIN LATERAL (
               SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
               FROM read_events e
               WHERE e.user_id = ${userId} AND e.book_id = b.id
               ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
               LIMIT 1
             ) lr ON st.status = 'read'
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
             LEFT JOIN LATERAL (
               SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
               FROM read_events e
               WHERE e.user_id = ${userId} AND e.book_id = b.id
               ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
               LIMIT 1
             ) lr ON st.status = 'read'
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
             LEFT JOIN LATERAL (
               SELECT e.started_on, e.started_on_precision, e.finished_on, e.finished_on_precision
               FROM read_events e
               WHERE e.user_id = ${userId} AND e.book_id = b.id
               ORDER BY e.finished_on DESC NULLS LAST, e.id DESC
               LIMIT 1
             ) lr ON st.status = 'read'
             WHERE b.universe_id = p.universe_id AND b.deleted_at IS NULL), '[]'::json) AS books
    FROM universe_progress p
    WHERE p.universe_id = ${universeId} AND p.user_id = ${userId}`;
  return row ? groupingNext(row) : null;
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

/** A book on the Collection page (task 5.54). */
export type CollectionBook = {
  id: string; title: string; author: string | null; author_id: string | null;
  position: number | null; cover_url: string | null;
  /** Its release date while that is after today, as stored; null once it is out, undated or not announced. */
  release_date: string | null;
  /** In the format asked for: `own` when you own a copy, else `want` when you want one, else null, a gap. */
  state: CopyState | null;
  /** Its copies in the format, paper first, then as they were added; on *Want*, the wanted ones alone. */
  copies: (OwnedBookCopy & { state: CopyState })[];
};

/** A series on the Collection page: `owned` of its `total` live books, each counted once (D-249). */
export type CollectionSeries = { id: string; name: string; owned: number; total: number; books: CollectionBook[] };

export type Collection = {
  /** The tabs' counts in this format, whatever the page: the copies you want, and the books you own. */
  wanted: number; owned: number;
  series: CollectionSeries[];
  /** The books in no series, by author. */
  loose: CollectionBook[];
  /** There is a next page. */
  more: boolean;
};

/** How many series, or books in none, a page of the Collection answers. */
export const COLLECTION_PAGE = 50;

/** One of your names a source calls otherwise (task 5.56): the book, which source, which field, yours and theirs. */
export type NameDifference = {
  bookId: string;
  /** The book as you call it, whichever field differs. */
  title: string;
  source: "hardcover" | "calibre"; field: "title" | "author"; yours: string; theirs: string;
  /** You kept yours over this source's name (*Keep mine*); false in every row unless asked for. */
  hidden: boolean;
};

/**
 * Where a title or author you typed differs from what Hardcover or Calibre calls the book (task 5.56, D-251): derived
 * from the book's name, its marks and `book_source_names`, never stored (hard rule 2). Only a field that is yours is
 * compared; two names equal but for case are no difference (AC-3), nor is a source that has none (a Calibre book with
 * no author is stored with ""); a source row you kept yours over (`hidden`,
 * *Keep mine*) lists nothing until the source's name changes, which clears it. Live books only (hard rule 4), by
 * title. `bookId` narrows it to one book (the sheet); the Inbox and the Calibre page read them all (TASK-290). `hidden` lists the ones you
 * kept yours over too: the sheet's *Use Calibre's* stays a way back after *Keep mine*.
 */
export async function bookNameDifferences(bookId?: string, { hidden = false } = {}): Promise<NameDifference[]> {
  return [...await sql<NameDifference[]>`
    SELECT b.id AS "bookId", b.title, s.source, f.field, f.yours, f.theirs, s.hidden
    FROM books b
    JOIN book_source_names s ON s.book_id = b.id AND (NOT s.hidden OR ${hidden})
    LEFT JOIN authors a ON a.id = b.author_id
    CROSS JOIN LATERAL (VALUES
      ('title', b.title, s.title, b.title_by_hand),
      ('author', coalesce(a.name, ''), s.author, b.author_by_hand)
    ) f(field, yours, theirs, mine)
    WHERE b.deleted_at IS NULL AND f.mine AND f.theirs <> '' AND lower(f.yours) <> lower(f.theirs)
      AND (${bookId ?? null}::text IS NULL OR b.id = ${bookId ?? null})
    ORDER BY lower(b.title COLLATE "default"), b.id, s.source, f.field DESC`];
}

/**
 * The copies you want and the ones you own (task 5.54, D-249; mockup `collection`), one tab in one format, `both`
 * counting a book owned in either once. One statement. Series come first, by name, then the books in none, by
 * author; `page` counts the two together, `COLLECTION_PAGE` at a time, so a series is never split.
 *
 * *Own* lists each series with a copy or a wanted one in the format, with all its live books in order, so the ones
 * you lack show as gaps, and the books in no series you own. *Want* lists only the books you want a copy of. Totals
 * are the live books in the Ledger, never the stated `total_books`, and derived here (hard rule 2); a removed book
 * is in neither tab and in no count (hard rule 4). `today` is the Eastern day.
 */
export async function collection(
  tab: CopyState, { format, today, page = 1 }: { format: OwnedFormat | "both"; today: string; page?: number },
): Promise<Collection> {
  const before = (Math.max(1, page) - 1) * COLLECTION_PAGE;
  const [row] = await sql<Collection[]>`
    WITH copy AS (
      SELECT c.id, c.book_id, c.format, c.name, c.state, b.series_id
      FROM book_copies c
      JOIN books b ON b.id = c.book_id AND b.deleted_at IS NULL
      WHERE ${format} IN (c.format, 'both')
    ), unit AS (
      -- What a page counts: a series, or a book in none.
      SELECT DISTINCT series_id, CASE WHEN series_id IS NULL THEN book_id END AS book_id
      FROM copy
      WHERE state = ${tab} OR (${tab} = 'own' AND series_id IS NOT NULL)
    ), placed AS (
      SELECT u.series_id, u.book_id, s.name,
             row_number() OVER (ORDER BY u.series_id IS NULL, lower(s.name COLLATE "default"), s.id,
                                         lower(a.name COLLATE "default") NULLS LAST, lower(b.title COLLATE "default"), b.id) AS n
      FROM unit u
      LEFT JOIN book_series s ON s.id = u.series_id
      LEFT JOIN books b       ON b.id = u.book_id
      LEFT JOIN authors a     ON a.id = b.author_id
    ), shown AS (
      SELECT * FROM placed WHERE n > ${before} AND n <= ${before + COLLECTION_PAGE}
    ), book AS (
      SELECT p.n, p.series_id, b.series_position, lower(b.title COLLATE "default") AS sort, b.id,
             json_build_object(
               'id', b.id, 'title', b.title, 'author', a.name, 'author_id', a.id,
               'position', b.series_position, 'cover_url', b.cover_url,
               'release_date', CASE WHEN rl.release_date > ${today} THEN rl.release_date END,
               'state', c.state, 'copies', COALESCE(c.copies, '[]'::json)) AS data
      FROM shown p
      JOIN books b ON (b.series_id = p.series_id OR b.id = p.book_id) AND b.deleted_at IS NULL
      LEFT JOIN authors a   ON a.id = b.author_id
      LEFT JOIN releases rl ON rl.book_id = b.id
      LEFT JOIN LATERAL (
        -- 'own' sorts before 'want', so the least state is own when any copy is.
        SELECT min(k.state) AS state,
               json_agg(json_build_object('id', k.id, 'format', k.format, 'name', k.name, 'state', k.state)
                        ORDER BY k.format = 'audio', k.id) AS copies
        FROM copy k
        WHERE k.book_id = b.id AND (${tab} = 'own' OR k.state = 'want')
      ) c ON true
      WHERE ${tab} = 'own' OR c.state IS NOT NULL
    )
    SELECT (SELECT COUNT(*) FROM copy WHERE state = 'want')::int AS wanted,
           (SELECT COUNT(DISTINCT book_id) FROM copy WHERE state = 'own')::int AS owned,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', p.series_id, 'name', p.name,
                      'owned', (SELECT COUNT(DISTINCT k.book_id) FROM copy k WHERE k.series_id = p.series_id AND k.state = 'own'),
                      'total', (SELECT COUNT(*) FROM books b WHERE b.series_id = p.series_id AND b.deleted_at IS NULL),
                      'books', (SELECT json_agg(k.data ORDER BY k.series_position NULLS LAST, k.sort, k.id) FROM book k WHERE k.n = p.n))
                    ORDER BY p.n)
             FROM shown p WHERE p.series_id IS NOT NULL), '[]'::json) AS series,
           COALESCE((SELECT json_agg(k.data ORDER BY k.n) FROM book k WHERE k.series_id IS NULL), '[]'::json) AS loose,
           (SELECT COUNT(*) FROM placed) > ${before + COLLECTION_PAGE} AS more`;
  return row;
}

/* ------------------------------------------------------------ add issues */

/** What the bulk-entry parser knows (task 1.3c): every series title in the
 * catalog with the volume years it is written with. Read from the labels, the
 * same grammar the parser speaks: `Title (Year) #N` and `Title (Year) Annual #N`.
 * The title is what is left when the volume, an annual marker and the number
 * are cut from the end; a freeform label (`Dark Reign: The Cabal`) names no series. */
export async function knownSeries() {
  return sql<{ title: string; years: number[] }[]>`
    SELECT title, COALESCE(array_agg(DISTINCT year ORDER BY year) FILTER (WHERE year IS NOT NULL), '{}') AS years
    FROM (
      SELECT regexp_replace(label, '( [(][0-9]{4}[)])?( Annual)? #[0-9]+([.][0-9]+)?$', '') AS title,
             substring(label from ' [(]([0-9]{4})[)](?: Annual)? #[0-9]+(?:[.][0-9]+)?$')::int AS year
      FROM issues
      WHERE deleted_at IS NULL AND label ~ ' #[0-9]+([.][0-9]+)?$'
    ) s
    WHERE title <> ''
    GROUP BY title
    ORDER BY title
  `;
}

/**
 * The approved volume rules (task 1.12): which year a bare series name means.
 * The bulk-entry parser reads them with the known series. `run_id` null is any
 * run, `issue_from` / `issue_to` null is any issue.
 */
export async function volumeRules() {
  return sql<{ series: string; runId: string | null; issueFrom: number | null; issueTo: number | null; year: number }[]>`
    SELECT series, run_id AS "runId", issue_from AS "issueFrom", issue_to AS "issueTo", year
    FROM volume_rules ORDER BY id`;
}

/** A run as Add issues sees it: its title and every placement, removed ones
 * too, in reading order. A removed placement is what a re-add restores (S-07). */
export async function addContext(runId: string) {
  const [[run], placements] = await Promise.all([
    sql<{ id: string; title: string }[]>`
      SELECT id, title FROM runs WHERE id = ${runId} AND deleted_at IS NULL AND NOT placeholder`,
    sql<{ id: number; sequence: number; label: string; removed: boolean }[]>`
      SELECT ri.id, ri.sequence, i.label, ri.deleted_at IS NOT NULL AS removed
      FROM run_issues ri
      JOIN issues i ON i.id = ri.issue_id
      WHERE ri.run_id = ${runId}
      ORDER BY ri.sequence`,
  ]);
  return run ? { run, placements } : null;
}

export type AddContext = NonNullable<Awaited<ReturnType<typeof addContext>>>;

/** The catalog rows these labels name, matched case-insensitively (D-54), and
 * how many live runs place each: the review's *already in 3 runs*. A label the
 * catalog doesn't have, or removed from it, is simply absent. */
export async function catalogMatches(labels: string[]) {
  return sql<{ key: string; issue_id: string; label: string; runs: number }[]>`
    SELECT lower(i.label) AS key, i.id AS issue_id, i.label,
           COUNT(DISTINCT r.id)::int AS runs
    FROM issues i
    LEFT JOIN run_issues ri ON ri.issue_id = i.id AND ri.deleted_at IS NULL
    LEFT JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
    WHERE i.deleted_at IS NULL AND lower(i.label) = ANY(${labels.map((l) => l.toLowerCase())}::text[])
    GROUP BY i.id
  `;
}

export type CatalogHit = {
  key: string; issue_id: string; label: string; metron_id: number | null;
  cover_date: string | null; cover_url: string | null; runs: number; in_this_run: boolean;
  /** The live runs placing it, by title: *in 1 run · Thor Tales*. */
  run_titles: string[];
};

/**
 * Add issues, *Search* (task 1.3b): the catalog's own rows for a search, before
 * Metron's. A row matches by series title (case-insensitive), volume year when
 * the query names one, and number when it names any; or because it is one of
 * the comics Metron answered with, by Metron id or by label. Each carries how
 * many live runs place it, which, and whether this run does. A broad search is
 * cut at 100 rows, Metron's matches kept first, so none is listed as only Metron's.
 */
export async function catalogSearch(
  runId: string,
  { title, year, numbers }: { title: string; year: number | null; numbers: string[] },
  also: { metronIds: number[]; labels: string[] },
) {
  const labels = also.labels.map((l) => l.toLowerCase());
  return sql<CatalogHit[]>`
    WITH hit AS (
      SELECT i.id, i.label, i.metron_id, i.cover_date, i.cover_url,
             substring(i.label from '#([^#]+)$') AS number,
             substring(i.label from ' [(]([0-9]{4})[)] #[^#]+$')::int AS year
      FROM issues i
      WHERE i.deleted_at IS NULL AND (
        (lower(regexp_replace(i.label, '( [(][0-9]{4}[)])? #[^#]+$', '')) = lower(${title})
          AND i.label !~ ' Annual #'
          AND (${year}::int IS NULL OR i.label ~ (' [(]' || ${year}::int || '[)] #[^#]+$'))
          AND (cardinality(${numbers}::text[]) = 0 OR substring(i.label from '#([^#]+)$') = ANY(${numbers}::text[])))
        OR i.metron_id = ANY(${also.metronIds}::int[])
        OR lower(i.label) = ANY(${labels}::text[]))
      ORDER BY (COALESCE(i.metron_id = ANY(${also.metronIds}::int[]), false) OR lower(i.label) = ANY(${labels}::text[])) DESC, i.label
      LIMIT 100
    )
    SELECT lower(h.label) AS key, h.id AS issue_id, h.label, h.metron_id,
           h.cover_date::text AS cover_date, h.cover_url,
           COUNT(DISTINCT r.id)::int AS runs,
           COALESCE(bool_or(r.id = ${runId}), false) AS in_this_run,
           COALESCE(array_agg(DISTINCT r.title ORDER BY r.title) FILTER (WHERE r.id IS NOT NULL), '{}') AS run_titles
    FROM hit h
    LEFT JOIN run_issues ri ON ri.issue_id = h.id AND ri.deleted_at IS NULL
    LEFT JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
    GROUP BY h.id, h.label, h.metron_id, h.cover_date, h.cover_url, h.number, h.year
    ORDER BY array_position(${numbers}::text[], h.number) NULLS LAST, h.year NULLS FIRST, h.label
  `;
}

/** Which of these ids `issues` already holds, removed rows included: the id is
 * the primary key either way (D-15). */
export async function takenIds(ids: string[]) {
  if (ids.length === 0) return new Set<string>();
  const rows = await sql<{ id: string }[]>`SELECT id FROM issues WHERE id = ANY(${ids}::text[])`;
  return new Set(rows.map((r) => r.id));
}

/** A real calendar date as `YYYY-MM-DD`: a `1983-02-30` from Metron would fail the insert. */
function isDate(s: string | null): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * What Metron said about these issues, from the search answers the add flow
 * cached (D-53), younger than 7 days: the insert writes a Metron result's
 * `metron_id`, cover date and cover from Metron's own answer, never from what the
 * browser sends back. An id with no fresh answer is absent.
 */
export async function metronFacts(metronIds: number[]) {
  if (metronIds.length === 0) return new Map<number, { coverDate: string | null; coverUrl: string | null }>();
  const rows = await sql<{ id: number; cover_date: string | null; image: string | null }[]>`
    SELECT DISTINCT ON ((e->>'id')::int) (e->>'id')::int AS id, e->>'cover_date' AS cover_date, e->>'image' AS image
    FROM metron_cache c, jsonb_array_elements(c.body->'results') e
    WHERE c.key LIKE 'issue/%' AND c.fetched_at > now() - make_interval(days => ${FRESH_DAYS})
      AND (e->>'id')::int = ANY(${metronIds}::int[])
    ORDER BY (e->>'id')::int, c.fetched_at DESC`;
  return new Map(rows.map((r) => [r.id, {
    coverDate: isDate(r.cover_date) ? r.cover_date : null,
    coverUrl: r.image || null,
  }]));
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

/**
 * Whether Add issues can add to `runId`: not soft-deleted and not a placeholder, as the insert
 * requires. Comics Add never lands on any other run (1.19).
 */
export async function liveRun(runId: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM runs WHERE id = ${runId} AND deleted_at IS NULL AND NOT placeholder`;
  return rows.length > 0;
}

/**
 * The run a comics note resolves against (task 1.4b; owner, 2026-10-09): the
 * one holding your most recent dated read, else the first live run by title.
 * Null with no runs at all. The run chip on Add issues changes it.
 */
export async function lastTouchedRun(userId: string): Promise<string | null> {
  const [row] = await sql<{ id: string | null }[]>`
    SELECT COALESCE(
      (SELECT r.id FROM issue_progress p
       JOIN run_issues ri ON ri.id = p.placement_id AND ri.deleted_at IS NULL
       JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
       WHERE p.user_id = ${userId} AND p.completed_at IS NOT NULL
       ORDER BY p.completed_at DESC, r.id LIMIT 1),
      (SELECT id FROM runs WHERE deleted_at IS NULL AND NOT placeholder ORDER BY title, id LIMIT 1)
    ) AS id`;
  return row.id;
}

/** The runs Add issues can add to, for the *Change* picker. */
export async function runChoices() {
  return sql<{ id: string; title: string }[]>`
    SELECT id, title FROM runs WHERE deleted_at IS NULL AND NOT placeholder ORDER BY title`;
}

/** A library book Add books' *Search* lists (task 1.4c). */
export type LibraryHit = {
  id: string; title: string; author: string | null; series: string | null; series_position: number | null;
  /** The book's universe (D-90), for the line `bookSub` draws (task 2.2l, D-134); null for a book in none. */
  universe: string | null;
  /** The ids the three names link to (task 5.9b): `BookPlace` draws a name with no id as text. */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  published_year: number | null; page_count: number | null; word_count: number | null;
  word_count_source: "stated" | "estimated" | null; cover_url: string | null; hardcover_id: number | null;
  /** No external record yet: *metadata pending*. */
  pending: boolean;
  /** Your status for it, if any. */
  status: string | null;
  /** Where a to-read book sits (`to_read_level`, D-37), and its plan period; null for any other status. */
  level: ToReadLevel | null;
  period: string | null;
  /** Calibre has it (`calibre_id`, task 1.18b, D-90): an Unlisted book reads *Unlisted · Calibre* (task 1.22). */
  calibre: boolean;
  /** How many of your shelves hold it: *on 2 shelves*. */
  shelves: number;
  /** It has at least one listen (task 1.23): the glyph beside its tag. */
  listened: boolean;
};

/**
 * Add books, *Search* (task 1.4c, 1.4f): your library's books for a query,
 * before Hardcover's. A book matches when every word of the query is in its
 * title and author, or because it is one of the books Hardcover answered with,
 * by `hardcover_id` or by its title and one of its authors (`titles` and
 * `authors` are pairs; D-61). Exact titles first, then the books Hardcover
 * answered with, so the cap of 20 never drops one: the caller would list it as
 * new. Each says where
 * it sits, read from `to_read_level` and never parsed here (task 1.22).
 */
export async function librarySearch(
  userId: string, q: string, also: { hardcoverIds: number[]; titles: string[]; authors: string[] },
) {
  // Each word, its LIKE wildcards escaped, must appear somewhere in title and author.
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  return sql<LibraryHit[]>`
    SELECT b.id, b.title, a.name AS author, bs.name AS series, b.series_position, u.name AS universe,
           b.author_id, b.series_id, b.universe_id,
           b.published_year, b.page_count, b.word_count, b.word_count_source, b.cover_url, b.hardcover_id,
           (b.hardcover_id IS NULL) AS pending,
           st.status, tl.level, tl.period, (b.calibre_id IS NOT NULL) AS calibre, EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = ${userId} AND e.book_id = b.id AND e.format = 'audio') AS listened,
           (SELECT COUNT(*) FROM shelf_books sb JOIN shelves sh ON sh.id = sb.shelf_id
            WHERE sb.book_id = b.id AND sh.user_id = ${userId} AND sh.deleted_at IS NULL)::int AS shelves
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    CROSS JOIN LATERAL (
      SELECT COALESCE(b.hardcover_id = ANY(${also.hardcoverIds}::int[]), false)
          OR EXISTS (SELECT 1 FROM unnest(${also.titles}::text[], ${also.authors}::text[]) AS o(t, au)
                     WHERE lower(o.t) = lower(b.title) AND lower(o.au) = lower(a.name)) AS answered
    ) hc
    WHERE b.deleted_at IS NULL AND (
      hc.answered
      OR (cardinality(${words}::text[]) > 0
        AND lower(b.title || ' ' || COALESCE(a.name, '')) LIKE ALL (${words}::text[])))
    ORDER BY (lower(b.title) = lower(${q.trim()})) DESC, hc.answered DESC, b.title, a.name, b.id
    LIMIT 20
  `;
}

/**
 * Your library's book for one Hardcover lists (task 5.55): your status for it, and the formats you own, as
 * `bookList` gives them; then what else *Select all* asks (TASK-287): the formats you want a copy of, your
 * live shelves it is on, whether it is in your plan, and whether it is waiting on *Coming out*.
 */
export type LibraryMatch = {
  id: string; title: string; status: string | null; owned: ("physical" | "audio" | "ebook")[];
  wanted: ("physical" | "audio")[]; shelves: string[]; planned: boolean; releasing: boolean;
};

/** The author an add by this name would use, as they are spelled now (`createBooks`: the name's slug is their id); null when new. */
export async function authorSpelling(name: string): Promise<string | null> {
  const [row] = await sql<{ name: string }[]>`SELECT name FROM authors WHERE id = ${slug(name)}`;
  return row?.name ?? null;
}

/**
 * Which books of a long Hardcover list you have (task 5.55, D-250), by their
 * Hardcover id, in one query: matched as `addBook` matches one, by
 * `hardcover_id`, else by the title and the first listed author who has it
 * (D-61). Each has at least one author, as every listed book does. A book you
 * don't have is missing from the answer.
 */
export async function libraryMatches(
  userId: string, books: { hardcoverId: number; title: string; authors: string[] }[],
): Promise<Map<number, LibraryMatch>> {
  if (books.length === 0) return new Map();
  const pairs = books.flatMap((b) => b.authors.map((author) => ({ id: b.hardcoverId, title: b.title, author })));
  const rows = await sql<(LibraryMatch & { asked: number })[]>`
    WITH q AS (
      SELECT * FROM unnest(${pairs.map((p) => p.id)}::int[], ${pairs.map((p) => p.title)}::text[], ${pairs.map((p) => p.author)}::text[])
        WITH ORDINALITY AS q(asked, title, author, i)
    ), mine AS (
      SELECT DISTINCT ON (m.asked) m.asked, m.id
      FROM (
        SELECT q.asked, b.id, 0 AS rank FROM q JOIN books b ON b.hardcover_id = q.asked AND b.deleted_at IS NULL
        UNION ALL
        SELECT q.asked, b.id, q.i FROM q
        JOIN books b ON lower(b.title) = lower(q.title) AND b.deleted_at IS NULL
        JOIN authors a ON a.id = b.author_id AND lower(a.name) = lower(q.author)
      ) m
      ORDER BY m.asked, m.rank, m.id
    )
    SELECT mine.asked, b.id, b.title, st.status,
           array_remove(ARRAY[CASE WHEN EXISTS (SELECT 1 FROM book_copies oc
                                                WHERE oc.book_id = b.id AND oc.format = 'physical' AND oc.state = 'own')
                                   THEN 'physical' END,
                              CASE WHEN EXISTS (SELECT 1 FROM book_copies oc
                                                WHERE oc.book_id = b.id AND oc.format = 'audio' AND oc.state = 'own')
                                   THEN 'audio' END,
                              CASE WHEN b.calibre_id IS NOT NULL THEN 'ebook' END], NULL) AS owned,
           array_remove(ARRAY[CASE WHEN EXISTS (SELECT 1 FROM book_copies wc
                                                WHERE wc.book_id = b.id AND wc.format = 'physical' AND wc.state = 'want')
                                   THEN 'physical' END,
                              CASE WHEN EXISTS (SELECT 1 FROM book_copies wc
                                                WHERE wc.book_id = b.id AND wc.format = 'audio' AND wc.state = 'want')
                                   THEN 'audio' END], NULL) AS wanted,
           ARRAY(SELECT sb.shelf_id FROM shelf_books sb
                 JOIN shelves sh ON sh.id = sb.shelf_id AND sh.kind = 'books' AND sh.user_id = ${userId} AND sh.deleted_at IS NULL
                 WHERE sb.book_id = b.id ORDER BY sb.shelf_id) AS shelves,
           EXISTS (SELECT 1 FROM reading_plan p WHERE p.book_id = b.id AND p.user_id = ${userId}) AS planned,
           EXISTS (SELECT 1 FROM releases r WHERE r.book_id = b.id) AS releasing
    FROM mine
    JOIN books b ON b.id = mine.id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
  `;
  return new Map(rows.map(({ asked, ...book }) => [asked, book]));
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
             COALESCE(b.word_count, CASE WHEN b.page_count >= 50
                                         THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END) AS words,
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

/** The groups the started-series review files a series under (task 5.37), by its latest dated finish against today. */
export const STARTED_GROUPS = ["this_year", "last_year", "earlier", "no_date"] as const;
export type StartedGroup = (typeof STARTED_GROUPS)[number];

/** A series you were partway through, for its one review (task 5.37, D-218): `started_series`'s row. */
export type StartedSeries = {
  series_id: string; name: string;
  /** The next book's universe (task 2.2j, D-134); null when it is in none. */
  universe: string | null;
  /** Its id, so the review's place line links the universe to its page (task 5.9b, TASK-218). */
  universe_id: string | null;
  /** Live books Read, and live books in all: *read 3 of 6*. */
  read: number; total: number;
  /** The next book: the first live one neither read nor DNF, in position order, which nobody has placed. */
  book_id: string; title: string;
  /** Its words as `planBook` works them out; null when unknown. */
  words: number | null; estimated: boolean;
  /** It is Unlisted (an *On deck* moves it to To read). */
  unlisted: boolean;
  /** The series' latest dated finish (`book_reads`), the Eastern day; null with none. */
  last_read_on: string | null;
  group: StartedGroup;
};

/**
 * The series you were partway through (task 5.37, D-218, F-68): every series `started_series` lists on `day`, the
 * Eastern day (D-67, D-203), grouped *This year*, *Last year*, *Earlier*, *No date*, each the latest finish first,
 * then by name. Each is decided once, *On deck* or *Skip* (`deckStartedSeries`, `skipStartedSeries`).
 */
export async function startedSeries(userId: string, day: string): Promise<StartedSeries[]> {
  return sql<StartedSeries[]>`
    SELECT s.series_id, s.name, s.universe, b.universe_id, s.read, s.total, s.book_id, s.title, s.words, s.estimated,
           s.unlisted, s.last_read_on::text AS last_read_on, s.grp AS "group"
    FROM started_series(${day}::date) s
    JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL
    WHERE s.user_id = ${userId}
    ORDER BY s.grp_order, s.last_read_on DESC NULLS LAST, s.name, s.series_id`;
}

/** How many series `startedSeries` lists on `day` (task 5.37): the Inbox row's count, while it is above 0. */
export async function startedSeriesCount(userId: string, day: string): Promise<number> {
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT COUNT(*)::int AS count FROM started_series(${day}::date) s WHERE s.user_id = ${userId}`;
  return count;
}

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
           COALESCE(b.word_count, CASE WHEN b.page_count >= 50
                                       THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END) AS words,
           CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source = 'estimated'
                ELSE b.page_count >= 50 END AS estimated
    FROM book_status st
    JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes bu ON bu.id = b.universe_id
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    WHERE st.user_id = ${userId} AND st.status = 'parked'
    ORDER BY st.parked_on, b.title, b.id`;
  return rows.map((r) => ({ ...r, estimated: r.estimated === true }));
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
           COALESCE(b.word_count, CASE WHEN b.page_count >= 50
                                       THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END) AS words,
           CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source = 'estimated'
                ELSE b.page_count >= 50 END AS estimated
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes bu ON bu.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    WHERE b.id = ${bookId} AND b.deleted_at IS NULL`;
  return row ? { ...row, estimated: row.estimated === true } : null;
}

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
             COALESCE(b.word_count, CASE WHEN b.page_count >= 50
                                         THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END) AS words,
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

/**
 * A book's top-level genres for its hue (task 4.5, D-98): `book_genre_levels` at depth 1, Calibre's,
 * sorted; an empty array for a book with none (`--g8`). Needs the book as `b`.
 */
const TOP_GENRES = `ARRAY(SELECT l.genre FROM book_genre_levels l WHERE l.book_id = b.id AND l.depth = 1 ORDER BY l.genre)`;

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

/* ── Plan a year or a quarter: the suggestions (task 2.10b, F-65, D-104, D-108) ──────────── */

/**
 * The planning sheet's groups, in the order it shows them: the roadmap entry 2.10b's, with task 5.59's four (TASK-297,
 * D-253; mockup `plan`): *Catch up* first, *Owned and unread*, *Waiting longest* and *Like your favourites* after *On
 * deck*. A book is in the first group that lists it in `plan_sheet`'s order (etl/views.sql), which is this one but for
 * *Waiting longest*, which lists only what no other group does.
 */
export const SUGGESTION_REASONS = [
  "catch_up", "next_in_series", "next_on_shelf", "from_author", "from_read_author", "on_deck",
  "owned_unread", "waiting_longest", "like_favourites",
  "coming_out", "recently_added", "fits_room", "genre_change",
] as const;
export type SuggestionReason = (typeof SUGGESTION_REASONS)[number];

/** One suggestion: a book, the group it is in, its place there, and its reason line. */
export type PlanSuggestion = {
  id: string; title: string; author: string | null;
  /** The book's place (task 2.2j, D-134): its universe, series and `#position`, for the row's place line. */
  universe: string | null; series: string | null; seriesPosition: number | null;
  /** The ids of its author, series and universe, so the place line's names link (task 5.9b, TASK-140). */
  authorId: string | null; seriesId: string | null; universeId: string | null;
  reason: SuggestionReason;
  /** The reason line: *Next in Red Rising · you've read 3 of 6*, *Out May 4, 2027*, *Catch up: book 4 is out 4 May · 2 to go*. */
  detail: string;
  /** 1… within its group. */
  rank: number;
  /** Its status now: *Catch up* and groups 1–4 also list Unlisted books and books with no status row (*From authors
   * you've read* since task 5.38), *Owned and unread* Unlisted books, and On deck a Read book's reread there (task 5.39). */
  status: "to_read" | "unlisted" | "read" | null;
  /** A Read book, so placing it plans or moves its reread (tasks 5.26, 5.39): in the suggestions, its reread On
   * deck (D-218), which placing moves; the row tags it *Reread*. */
  reread: boolean;
  /** Placing it writes `to_read` too (1.21's promote): the sheet tags it *Unlisted* (1.22). */
  unlisted: boolean;
  /** Where it is already planned, outside the target (`2027-Q3`, `2027`, `on_deck`), or null. */
  period: string | null;
  /** Its words as `plan_book_words` counts them, or null when unknown. */
  words: number | null;
  estimated: boolean;
  /** The follows it is the next book of for the target (task 5.51): `series:<id>`, `subseries:<id>`, `universe:<id>`
   * or `shelf:<id>`. Placing it asks `planNext` for theirs; empty outside *Next in series* and *Next on shelf*. */
  follows: string[];
};

/** A year from 1900 to 2999, or one of its quarters: `make_date` has no year 0, and no plan reaches further. */
const TARGET = /^(19|2\d)\d\d(-Q[1-4])?$/;

/**
 * What to plan in `target` (`2027-Q2` or `2027`), grouped by why, from `plan_suggestions`
 * (etl/views.sql): run when the sheet opens, never stored (hard rule 2). The room *Fits the room
 * left* fills is the target's capacity less its planned words, as `planCapacity` reads them, so
 * the sheet's budget line and this agree. `today` is the Eastern day (`YYYY-MM-DD`): *Recently
 * added* counts 90 days back from it, *A change of genre* reads its year, and *From authors you've
 * read* counts back your `suggest_author_years` from it (task 5.38). Groups come in
 * `SUGGESTION_REASONS` order, each by rank; a book is in one group only.
 */
export async function planSuggestions(userId: string, target: string, today: string): Promise<PlanSuggestion[]> {
  return (await planSuggestionViews(userId, target, today)).byReason;
}

/** The planning sheet's two views of one call (task 5.38c, TASK-225, D-220). */
export type SuggestionViews = {
  /** *By reason*: `planSuggestions`' rows, in its order. */
  byReason: PlanSuggestion[];
  /**
   * *Recommended*: every book of *Catch up* and the next five groups once: the catch-ups first, the soonest release
   * first (task 5.59), then the source you touched most recently (a follow's or an author's latest read, an On deck
   * book's date added; none last), ties in the groups' order. Each row's `reason` and `detail` are that source's and
   * `rank` its place, 1… over the whole list. Never the groups after *On deck*, which stay headings in both views.
   */
  recommended: PlanSuggestion[];
};

/**
 * `planSuggestions` and *Recommended* (task 5.38c) from one `plan_suggestions` call: the ranked place, reason and
 * line are its `rec_*` columns, worked out in SQL, so neither the route nor the sheet sorts anything. `filters`
 * (task 5.58) keeps the rows that meet them: a book's group, reason and `rank` are what they are with none, so a
 * filtered list's ranks can skip.
 */
export async function planSuggestionViews(
  userId: string, target: string, today: string, filters: PlanFilters | null = null,
): Promise<SuggestionViews> {
  const rows = await suggestionRows(userId, target, today, { filters });
  // Each row is its by-reason suggestion and, for *Catch up* and the next five groups, its place in the ranked list.
  const split = rows.map(({ recRank, recReason, recDetail, ...row }) => ({ row, rec: { recRank, recReason, recDetail } }));
  const byReason: PlanSuggestion[] = split.map((s) => s.row);
  const recommended: PlanSuggestion[] = split
    .filter((s) => s.rec.recRank !== null)
    .map(({ row, rec }) => ({ ...row, reason: rec.recReason!, detail: rec.recDetail!, rank: rec.recRank! }))
    .sort((a, b) => a.rank - b.rank);
  return { byReason, recommended };
}

type SuggestionRow = PlanSuggestion & { recRank: number | null; recReason: SuggestionReason | null; recDetail: string | null };

/** The words `target` has left, its capacity less its planned words, as `planCapacity` reads them: `plan_sheet`'s room. */
async function planRoom(userId: string, target: string, today: string): Promise<number> {
  const period = await planPeriod(userId, target, today);
  return Math.floor(period.capacity - period.plannedWords);
}

/** `target`'s figures, a year's or a quarter's, as `planCapacity` reads them. */
async function planPeriod(userId: string, target: string, today: string): Promise<PeriodCapacity> {
  if (!TARGET.test(target)) throw new Error(`not a year or a quarter: ${target}`);
  const year = Number(target.slice(0, 4));
  const quarter = target.length > 4 ? Number(target.slice(-1)) : null;
  const cap = await planCapacity(userId, year, undefined, today);
  return quarter === null ? cap.year : cap.quarters[quarter - 1];
}

/** `text` with LIKE's wildcards escaped: what was typed is text, not a pattern. */
const likeText = (text: string) => text.trim().replace(/[\\%_]/g, "\\$&");

/** A piece of a query, for another to hold. */
type SqlPart = ReturnType<typeof sql<Row[]>>;

/** Whether book `b` is under `genre`, a whole path at any level and in any case (D-98). IN, so the view is read once. */
const inGenre = (genre: string) => sql`b.id IN (SELECT l.book_id FROM book_genre_levels l
  WHERE lower(l.genre COLLATE "default") = lower(${genre}))`;

/** Whether you own book `b` so, by the Library's rule: an `own` copy, never a wanted one, or Calibre's ebook (D-132, D-249). */
const ownedAs = (own: PlanOwned) => own === "ebook" ? sql`b.calibre_id IS NOT NULL`
  : sql`EXISTS (SELECT 1 FROM book_copies oc WHERE oc.book_id = b.id AND oc.state = 'own' AND oc.format = ${own})`;

/** Whether `words`, a column, is in a length band; unknown is in none. */
const inLength = (length: PlanLength, words: SqlPart) => {
  const { from, to } = PLAN_LENGTHS[length];
  return sql`(${words} BETWEEN ${from}::int AND ${to ?? 2_147_483_647}::int) IS TRUE`;
};

const inSeries = (series: PlanSeries) => series === "series" ? sql`b.series_id IS NOT NULL` : sql`b.series_id IS NULL`;

/** Who is planning, and what: the `slot` filter reads your statuses and reads before the target starts. */
type PlanFor = { userId: string; target: string };

/** The first day of `target`: a quarter's, or 1 January of a year. */
const targetStart = (target: string) => (target.length === 4 ? `${target}-01-01` : quarterStart(target));

/**
 * Whether book `b`'s author is new (task 5.60): it has one, with no live read in `book_reads` finished before `before`,
 * an undated read counting as before. The book's own undated read doesn't count unless `reread`: it is the read the
 * plan is for. The recipe's fill, the `new_author` filter and the draft (5.61) share it, so they can't disagree. Each
 * list is worked out once, not once a book: asked of every book a draft could take, a probe a book took 2 seconds.
 */
const newAuthor = (userId: string, before: string, reread: SqlPart) => {
  /** The authors of the live books with a read that `test` passes, each read's book `ob`. */
  const readBy = (test: SqlPart, having = sql``) => sql`(SELECT ob.author_id
    FROM book_reads r JOIN books ob ON ob.id = r.book_id AND ob.deleted_at IS NULL
    WHERE r.user_id = ${userId} AND ob.author_id IS NOT NULL AND ${test} GROUP BY ob.author_id ${having})`;
  const undated = sql`r.finished_on IS NULL`;
  return sql`(b.author_id IS NOT NULL
    AND b.author_id NOT IN ${readBy(sql`r.finished_on < ${before}::date`)}
    AND (b.author_id NOT IN ${readBy(undated)}
         -- The author's only undated reads are this book's own.
         OR NOT ${reread} AND b.author_id NOT IN ${readBy(undated, sql`HAVING count(DISTINCT ob.id) > 1`)}
            AND b.id IN (SELECT r.book_id FROM book_reads r WHERE r.user_id = ${userId} AND ${undated})))`;
};

/** Whether book `b` is Read: placing it plans a reread (task 5.26). */
const isRead = (userId: string) => sql`EXISTS (SELECT 1 FROM book_status rs2
  WHERE rs2.user_id = ${userId} AND rs2.book_id = b.id AND rs2.status = 'read')`;

const fillsSlot = (slot: PlanSlot, { userId, target }: PlanFor) =>
  slot === "reread" ? isRead(userId) : newAuthor(userId, targetStart(target), isRead(userId));

/** Whether book `b`, its status `st`, is planned in `target` already (for a year, anywhere in it; a Read book's
 * finished rows aside): `plan_suggestions`' own test, which the search and the Read books of `slot=reread` share. */
const plannedIn = ({ userId, target }: PlanFor) => sql`EXISTS (SELECT 1 FROM plan_period pp
  WHERE pp.user_id = ${userId} AND pp.book_id = b.id
    AND (pp.period = ${target}
         OR (${target.length === 4}::boolean AND pp.year = ${Number(target.slice(0, 4))} AND (st.status IS DISTINCT FROM 'read' OR pp.reread))))`;

/** A book's words as `plan_book_words` counts them, over `books b` and `reading_settings rs`. */
const bookWords = () => sql`COALESCE(b.word_count, CASE WHEN b.page_count >= 50
  THEN b.page_count * COALESCE(rs.words_per_page, ${DEFAULT_WORDS_PER_PAGE}) END)`;

/** The planning filters (task 5.58) as one test each on book `b` and `words`, its length as `plan_book_words` counts
 * it; a filter not in force is true. The reads AND them; the counts leave out their own (`slot` has no count). */
const filterTests = (f: PlanFilters | null, words: SqlPart, who: PlanFor) => ({
  slot: f?.slot ? fillsSlot(f.slot, who) : sql`true`,
  genre: f?.genre ? inGenre(f.genre) : sql`true`,
  tag: f?.tag ? sql`EXISTS (SELECT 1 FROM unnest(b.subjects) t WHERE lower(t) = lower(${f.tag}))` : sql`true`,
  length: f?.length ? inLength(f.length, words) : sql`true`,
  own: f?.own ? ownedAs(f.own) : sql`true`,
  series: f?.series ? inSeries(f.series) : sql`true`,
});

/** Every filter in force, as one test. */
const meets = (f: PlanFilters | null, words: SqlPart, who: PlanFor) => {
  const t = filterTests(f, words, who);
  return sql`${t.genre} AND ${t.tag} AND ${t.length} AND ${t.own} AND ${t.series} AND ${t.slot}`;
};

/** The live books of these statuses, not planned in the target, that `sheet` (`plan_sheet`'s rows, a CTE) doesn't list, as
 * `everything` rows: Read books, and the To read and Unlisted ones it holds back behind an earlier book (2.10c). */
const notOnSheet = (who: PlanFor, statuses: string[]) => sql`
    SELECT b.id AS book_id, 'everything' AS reason, st.status, st.status = 'unlisted' AS unlisted,
           (SELECT p.period FROM reading_plan p WHERE p.user_id = ${who.userId} AND p.book_id = b.id AND p.reread) AS period,
           ${bookWords()} AS words,
           CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source
                WHEN b.page_count >= 50 THEN 'estimated' END AS word_source
    FROM books b
    JOIN book_status st ON st.book_id = b.id AND st.user_id = ${who.userId} AND st.status = ANY(${statuses}::text[])
    LEFT JOIN reading_settings rs ON rs.user_id = ${who.userId}
    WHERE b.deleted_at IS NULL AND NOT ${plannedIn(who)}
      AND b.id NOT IN (SELECT book_id FROM sheet)`;

/**
 * Every book the sheet could list, as `s`: `plan_sheet`'s rows, and with `slot=reread` every other live Read book not
 * planned in the target, as `everything` rows (task 5.60, R3): no suggestion group holds a Read book but a reread On
 * deck. One pool for the list and the counts, so a count is what is listed (D-259).
 */
const sheetPool = (who: PlanFor, room: number, today: string, filters: PlanFilters) => {
  const rows = sql`SELECT p.book_id, p.reason, p.status, p.unlisted, p.period, p.words, p.word_source
    FROM plan_sheet(${who.userId}, ${who.target}, ${room}::bigint, ${today}::date, true) p`;
  if (filters.slot !== "reread") return rows;
  return sql`WITH sheet AS MATERIALIZED (${rows})
    SELECT * FROM sheet
    UNION ALL
    ${notOnSheet(who, ["read"])}`;
};

/** One `plan_suggestions` call for `target`, with the room `planCapacity` leaves it; `follows` narrows it to the
 * rows next in any of those follows (task 5.51), and `filters` to the books that meet them (5.58), in the same order. */
async function suggestionRows(
  userId: string, target: string, today: string, opts: { follows?: string[]; filters: PlanFilters | null },
): Promise<SuggestionRow[]> {
  const { follows, filters } = opts;
  const room = await planRoom(userId, target, today);
  return sql<SuggestionRow[]>`
    SELECT s.book_id AS id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
           s.reason, s.detail, s.rank, s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread,
           s.period, s.words, COALESCE(s.word_source = 'estimated', false) AS estimated,
           s.rec_rank AS "recRank", s.rec_reason AS "recReason", s.rec_detail AS "recDetail",
           COALESCE(s.follows, '{}') AS follows
    FROM plan_suggestions(${userId}, ${target}, ${room}::bigint, ${today}::date) s
    JOIN books b ON b.id = s.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    WHERE ${follows ? sql`s.follows && ${follows}::text[]` : sql`true`} AND ${meets(filters, sql`s.words`, { userId, target })}
    ORDER BY array_position(${[...SUGGESTION_REASONS]}::text[], s.reason), s.rank
  `;
}

/** A follow as the plan sheet names it (task 5.51): `<kind>:<id>`, the kinds *Next in series* and *Next on shelf* read. */
export const FOLLOW_REF = /^(subseries|series|universe|shelf):[^,:]{1,200}$/;

/**
 * What comes next in the follows a placed book was next in (task 5.51, D-227 (5)): run once the placement is written,
 * `plan_suggestions`' rows for `target` that are the next book of any of `follows` (`series:<id>`, …), each with its
 * own reason and line, as the sheet's *Next in series* and *Next on shelf* list them. The server picks them: the book
 * just placed counts as placed, so the follow's first book not placed is the one after it. Empty when the follow has
 * nothing more to offer, or its next book doesn't meet the `filters` in force (5.58). Derived on every call (hard rule 2).
 */
export async function planNext(
  userId: string, target: string, today: string, follows: string[], filters: PlanFilters | null = null,
): Promise<PlanSuggestion[]> {
  if (follows.length === 0) return [];
  const rows = await suggestionRows(userId, target, today, { follows, filters });
  // *Recommended*'s columns belong to the whole sheet's ranking, not to a row listed beneath another.
  return rows.map((row) => ({ ...row, recRank: undefined, recReason: undefined, recDetail: undefined }));
}

/** One of the planning sheet's search matches (task 2.10c, F-65): a book the sheet can place in its target. */
export type PlanSearchHit = Omit<PlanSuggestion, "reason" | "detail" | "rank" | "status" | "follows"> & {
  /** Its status now: a book with none, To read, Unlisted, Parked or Read. Placing an Unlisted or Parked one, or one
   * with none, writes `to_read`; placing a Read one plans a reread and leaves it Read (task 5.26). */
  status: "to_read" | "unlisted" | "parked" | "read" | null;
  /** `to_read_level`'s level (D-37), null unless it is To read: the row's place tag (`placeTag`). */
  level: ToReadLevel | null;
  /** Calibre has it (`calibre_id`): an Unlisted book reads *Unlisted · Calibre*. */
  calibre: boolean;
};

/**
 * The planning sheet's search (task 2.10c, F-65): your books whose title or author holds `q`, as
 * the Library's search matches them (1.22), or whose series' or universe's name does (task 5.23),
 * that can be placed in `target` (`2027-Q2` or `2027`). A DNF, Reading or Listening book is
 * left out, and so is one already planned in the target (for a year, planned anywhere in it), by
 * `plan_suggestions`' own test; an Unlisted or Parked book, or one with no status, is in, since
 * placing it moves it to To read (1.21, 5.15). A Read book is in too (task 5.26): placing it plans a
 * reread; it is left out when its planned reread is in the target (for a year, anywhere in it) or it has
 * any row in the target itself, and the rows of its reads finished where they were planned don't count
 * against a year. One planned elsewhere carries its period (`to_read_level`'s, or its planned reread's),
 * for *Move here*. Words as `plan_book_words` counts them. Titles starting
 * with `q` first, then the other title and author matches by title; then series matches, series by
 * series in position order; then universe matches, in the universe's reading order, a book with no
 * place in it after, by series. A missing position sorts last. At most 20. `filters` (task 5.58) keeps the matches
 * that meet them, before the 20 are cut; a typed search still finds a later book of an unread series (2.10c).
 */
export async function planSearch(
  userId: string, target: string, q: string, filters: PlanFilters | null = null,
): Promise<PlanSearchHit[]> {
  if (!TARGET.test(target)) throw new Error(`not a year or a quarter: ${target}`);
  const like = likeText(q);
  const words = bookWords();
  const rows = await sql<PlanSearchHit[]>`
    SELECT b.id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
           st.status, (st.status = 'unlisted') IS TRUE AS unlisted, (st.status = 'read') IS TRUE AS reread,
           tl.level,
           COALESCE(tl.period, (SELECT p.period FROM reading_plan p
                                WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.reread)) AS period,
           (b.calibre_id IS NOT NULL) AS calibre,
           ${words} AS words,
           CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source = 'estimated'
                ELSE b.page_count >= 50 END AS estimated
    FROM books b
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
    LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
    LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
    -- What matched, strongest first: a book is listed once, under its first.
    CROSS JOIN LATERAL (SELECT CASE
      WHEN b.title ILIKE ${like} || '%' THEN 0
      WHEN b.title ILIKE '%' || ${like} || '%' OR a.name ILIKE '%' || ${like} || '%' THEN 1
      WHEN bs.name ILIKE '%' || ${like} || '%' THEN 2
      WHEN u.name ILIKE '%' || ${like} || '%' THEN 3
    END AS tier) m
    WHERE b.deleted_at IS NULL
      AND (st.status IS NULL OR st.status IN ('to_read', 'unlisted', 'parked', 'read'))
      AND m.tier IS NOT NULL
      AND ${meets(filters, words, { userId, target })}
      AND NOT ${plannedIn({ userId, target })}
    ORDER BY m.tier,
             -- A series or universe match keeps its books together, in their order.
             CASE m.tier WHEN 2 THEN bs.name WHEN 3 THEN u.name END,
             CASE m.tier WHEN 2 THEN bs.id WHEN 3 THEN u.id END,
             CASE m.tier WHEN 2 THEN b.series_position WHEN 3 THEN b.universe_position END NULLS LAST,
             CASE WHEN m.tier = 3 THEN bs.name END NULLS LAST,
             CASE WHEN m.tier = 3 THEN b.series_position END NULLS LAST,
             b.title, b.id
    LIMIT 20
  `;
  return rows.map((r) => ({ ...r, estimated: r.estimated === true }));
}

/** *Everything that matches* (task 5.58): one page of it, and how many there are on all of them. */
export type PlanEverything = { books: PlanSearchHit[]; total: number };

/**
 * The rest of your To read and Unlisted books that meet `filters` (task 5.58, F-65, D-253): those no suggestion group
 * lists, not planned in `target`, and not waiting on an earlier unread book of their series: `plan_sheet`'s
 * `everything` rows, so the groups and this hold a book back by one rule. With `slot=reread` it is your Read books
 * instead (`sheetPool`, task 5.60), which wait on no earlier book. In the Library's series order (D-110), a
 * book in no series last, 20 at a time. `after` is the last book shown: the page starts past its place in the order,
 * whatever has been placed since, so none still to come is skipped or repeated. A book that placing an earlier one
 * releases (book 2 of its series) joins at its own place, which may be above the page: `planNext` or a fresh read
 * has it. After a book removed since, or one that never was, there is no page. `total` counts every page. Rows are the search's, so the sheet draws both alike. Derived on every call
 * (hard rule 2).
 */
export async function planEverything(
  userId: string, target: string, today: string, filters: PlanFilters, after: string | null = null,
): Promise<PlanEverything> {
  const room = await planRoom(userId, target, today);
  // The Library's series order with every NULL spelled out, so a row comparison is the order too.
  const place = sql`(bs.name IS NULL), COALESCE(bs.name, ''), COALESCE(bs.id, ''), (b.series_position IS NULL),
                    COALESCE(b.series_position, 0), b.title, b.id`;
  const [row] = await sql<PlanEverything[]>`
    WITH rest AS (
      SELECT b.id, b.title, a.name AS author,
             u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
             a.id AS "authorId", bs.id AS "seriesId", u.id AS "universeId",
             s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread, tl.level, s.period,
             (b.calibre_id IS NOT NULL) AS calibre, s.words, COALESCE(s.word_source = 'estimated', false) AS estimated,
             row_number() OVER (ORDER BY ${place}) AS n,
             ${after === null ? sql`true` : sql`ROW(${place}) > (
               SELECT ${place} FROM books b LEFT JOIN book_series bs ON bs.id = b.series_id
               WHERE b.id = ${after} AND b.deleted_at IS NULL)`} AS due
      FROM (${sheetPool({ userId, target }, room, today, filters)}) s
      JOIN books b ON b.id = s.book_id
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_series bs ON bs.id = b.series_id
      LEFT JOIN book_universes u ON u.id = b.universe_id
      LEFT JOIN to_read_level tl ON tl.book_id = b.id AND tl.user_id = ${userId}
      WHERE s.reason = 'everything' AND ${meets(filters, sql`s.words`, { userId, target })}
    ), page AS (
      SELECT * FROM rest WHERE due ORDER BY n LIMIT 20
    )
    SELECT (SELECT count(*)::int FROM rest) AS total,
           COALESCE((SELECT jsonb_agg(to_jsonb(p) - 'n' - 'due' ORDER BY p.n) FROM page p), '[]') AS books
  `;
  return { books: row.books, total: row.total };
}

/** Each planning filter's choices (task 5.58), each with how many books the sheet would list with it chosen. */
export type PlanFilterChoices = {
  /** Every genre at every level with a book, each top-level genre (most books first) followed by those under it. */
  genres: { genre: string; name: string; depth: number; count: number }[];
  /** The 30 tags with the most books, or the 30 that hold the text typed. */
  tags: { tag: string; count: number }[];
  /** `unknown` is the books with no word count, which no length lists. */
  length: Record<PlanLength | "unknown", number>;
  own: Record<PlanOwned, number>;
  series: Record<PlanSeries, number>;
  /** The books the sheet lists with the filters as they are. */
  total: number;
};

/**
 * What each choice of each filter would leave (task 5.58, F-65, D-253), the other filters as they are: the books of the
 * groups and of *Everything that matches* together, To read and Unlisted alike, so a choice's count is what the sheet
 * then lists. A genre or a tag that would leave none isn't listed. `tagText` looks for tags holding it (any case).
 * One `plan_sheet` call; derived every time, never stored (hard rule 2).
 */
export async function planFilterChoices(
  userId: string, target: string, today: string, filters: PlanFilters, tagText?: string,
): Promise<PlanFilterChoices> {
  const room = await planRoom(userId, target, today);
  const who = { userId, target };
  const t = filterTests(filters, sql`s.words`, who);
  const tagLike = tagText ? `%${likeText(tagText)}%` : null;
  const [row] = await sql<PlanFilterChoices[]>`
    WITH pool AS MATERIALIZED (
      -- Every book the sheet could list; by_* is whether it meets the filter of that name.
      SELECT b.id, b.subjects, s.words,
             ${ownedAs("physical")} AS physical, ${ownedAs("audio")} AS audio, ${ownedAs("ebook")} AS ebook,
             ${inSeries("series")} AS in_series,
             ${t.genre} AS by_genre, ${t.tag} AS by_tag, ${t.length} AS by_length, ${t.own} AS by_own,
             ${t.series} AS by_series
      FROM (${sheetPool(who, room, today, filters)}) s
      JOIN books b ON b.id = s.book_id
      -- The slot has no choices of its own to count, so it narrows the pool.
      WHERE ${t.slot}
    ), genre AS (
      -- One row per genre and level, one spelling whatever the case across books.
      SELECT min(l.genre) AS genre, min(l.name) AS name, l.depth, count(*)::int AS n,
             string_to_array(lower(l.genre COLLATE "default"), '.') AS path
      FROM pool p JOIN book_genre_levels l ON l.book_id = p.id
      WHERE p.by_tag AND p.by_length AND p.by_own AND p.by_series
      GROUP BY lower(l.genre COLLATE "default"), l.depth
    ), ranked AS (
      -- A top-level genre holds every book of those under it, so its own count is the most in its family.
      SELECT g.*, max(g.n) OVER (PARTITION BY g.path[1]) AS family FROM genre g
    ), tag AS (
      SELECT min(x.tag COLLATE "C") AS tag, count(DISTINCT p.id)::int AS n
      FROM pool p CROSS JOIN LATERAL unnest(p.subjects) AS x(tag)
      WHERE p.by_genre AND p.by_length AND p.by_own AND p.by_series
        AND (${tagLike}::text IS NULL OR x.tag ILIKE ${tagLike})
      GROUP BY lower(x.tag)
      ORDER BY n DESC, lower(min(x.tag COLLATE "C"))
      LIMIT 30
    )
    SELECT
      COALESCE((SELECT jsonb_agg(jsonb_build_object('genre', r.genre, 'name', r.name, 'depth', r.depth, 'count', r.n)
                                 ORDER BY r.family DESC, r.path) FROM ranked r), '[]') AS genres,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('tag', g.tag, 'count', g.n) ORDER BY g.n DESC, lower(g.tag))
                FROM tag g), '[]') AS tags,
      (SELECT jsonb_build_object(
         'short', count(*) FILTER (WHERE ${inLength("short", sql`p.words`)}),
         'medium', count(*) FILTER (WHERE ${inLength("medium", sql`p.words`)}),
         'long', count(*) FILTER (WHERE ${inLength("long", sql`p.words`)}),
         'unknown', count(*) FILTER (WHERE p.words IS NULL))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_own AND p.by_series) AS length,
      (SELECT jsonb_build_object('physical', count(*) FILTER (WHERE p.physical), 'audio', count(*) FILTER (WHERE p.audio),
                                 'ebook', count(*) FILTER (WHERE p.ebook))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_series) AS own,
      (SELECT jsonb_build_object('standalone', count(*) FILTER (WHERE NOT p.in_series),
                                 'series', count(*) FILTER (WHERE p.in_series))
       FROM pool p WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_own) AS series,
      (SELECT count(*)::int FROM pool p
       WHERE p.by_genre AND p.by_tag AND p.by_length AND p.by_own AND p.by_series) AS total
  `;
  return { genres: row.genres, tags: row.tags, length: row.length, own: row.own, series: row.series, total: row.total };
}

/** The quarter recipe (task 5.60, TASK-298): its slots in order; empty when none is saved. */
export async function planRecipe(): Promise<RecipeSlot[]> {
  return sql<RecipeSlot[]>`SELECT kind, value, count FROM plan_recipe ORDER BY position`;
}

/** Each genre slot's name (a path's last segment, split in SQL, D-98), by the path the recipe holds. */
export async function recipeGenreNames(slots: readonly RecipeSlot[]): Promise<Record<string, string>> {
  const paths = slots.filter((s) => s.kind === "genre").map((s) => s.value!);
  if (paths.length === 0) return {};
  const rows = await sql<{ path: string; name: string }[]>`
    SELECT p.path, min(l.name) AS name FROM unnest(${paths}::text[]) AS p(path)
    JOIN book_genre_levels l ON lower(l.genre COLLATE "default") = lower(p.path)
    GROUP BY p.path`;
  return Object.fromEntries(rows.map((r) => [r.path, r.name]));
}

/** A planned book as a recipe slot names it. */
export type RecipeFillBook = RecipeBook & { title: string };

/**
 * Which planned book fills which slot of the recipe in `period`, a quarter (task 5.60, F-65, D-253): `fillRecipe` over
 * the quarter's `reading_plan` rows in their order. A book counts while it is To read, Reading or Listening, and once
 * Read, so a book planned and finished there keeps its slot and a slot doesn't reopen as you read; a planned reread
 * counts as *A reread*. Read from the rows themselves, not `plan_book_words`, which leaves listens out and counts a
 * book only at its earliest period. Words are `plan_book_words`' rule; genres every level of `book_genre_levels`;
 * *A new author* is one with no live read in `book_reads` finished before the quarter starts, an undated read
 * counting as before (but the planned book's own, unless it is a reread), so reading the book doesn't empty its own slot; owned is 5.58's rule (`ownedAs`). With no
 * recipe saved, no slots. Derived on every call, never stored (hard rule 2).
 */
export async function recipeFill(userId: string, period: string): Promise<FilledSlot<RecipeFillBook>[]> {
  if (!/^\d{4}-Q[1-4]$/.test(period)) throw new Error(`not a quarter: ${period}`);
  const slots = await planRecipe();
  return slots.length === 0 ? [] : fillRecipe(slots, await recipeBooks(userId, period));
}

/** The books of `period`, a quarter, that can fill a slot, in its order: `recipeFill`'s, and the draft's (task 5.61). */
async function recipeBooks(userId: string, period: string): Promise<RecipeFillBook[]> {
  return sql<RecipeFillBook[]>`
    SELECT b.id, b.title, p.reread,
           ${bookWords()} AS words,
           ARRAY(SELECT l.genre FROM book_genre_levels l WHERE l.book_id = b.id ORDER BY l.genre) AS genres,
           ${newAuthor(userId, quarterStart(period), sql`p.reread`)} AS "newAuthor",
           ${ownedAs("physical")} AS "ownedPaper", ${ownedAs("audio")} AS "ownedAudio"
    FROM reading_plan p
    JOIN books b ON b.id = p.book_id AND b.deleted_at IS NULL
    JOIN book_status s ON s.user_id = p.user_id AND s.book_id = p.book_id
    LEFT JOIN reading_settings rs ON rs.user_id = p.user_id
    WHERE p.user_id = ${userId} AND p.period = ${period}
      AND s.status IN ('to_read', 'reading', 'listening', 'read')
    ORDER BY p.ordinal, b.id`;
}

/* ── Draft my quarter (task 5.61, F-65, D-253) ──────────── */

/** A book the draft could take: what the rules need (`DraftBook`) and what its row shows. */
type PoolBook = DraftBook & Omit<PlanSuggestion, "reason" | "detail" | "rank" | "follows"> & {
  reason: SuggestionReason | "everything";
  detail: string | null;
};

/** One pick of a draft: a row the sheet draws like a suggestion's, with its slot and why it is there. `slot` is the one the
 * draft took it for; which it fills once planned is `fillPlaces`'s, from `meets`. */
export type DraftPickRow = Omit<PlanSuggestion, "reason" | "rank" | "follows"> & Omit<DraftPick, "book"> & {
  reason: SuggestionReason | "everything";
  /** The draft's books before it that it must come after: `after`'s, and the earlier ones of its series On deck. */
  behind: string[];
  /** Every slot of the recipe it could fill once planned, by position: which one it fills depends on the books before it. */
  meets: number[];
};

/** A quarter's draft: `draftQuarter`'s answer, its picks as rows, and the room it had to fill. */
export type QuarterDraft = Omit<Draft, "picks" | "slots"> & {
  picks: DraftPickRow[]; slots: (FilledSlot<RecipeFillBook> & { early?: string })[]; room: number;
  /** Each genre slot's name, by its path, as the recipe's own answer has them. */
  names: Record<string, string>;
};

/** A swap's answer (`swapPick`), its pick as a row. */
export type QuarterSwap = Omit<Swap, "pick"> & { pick: DraftPickRow | null };

/** What a draft or a swap is asked with. */
type DraftAsk = { seed: number; drop: string[]; filters: PlanFilters | null };

/**
 * Every book `period`'s draft could take, *Recommended*'s order first, then the other groups' in the sheet's order, then
 * the rest: `plan_sheet`'s rows, and the To read and Unlisted books it holds back, each with the earlier books it waits
 * for (`plan_waiting`, the sheet's own series rule, 5.51), so books 2 and 3 can be drafted together. Read books are in
 * only when the recipe has an *A reread* slot, the one place a draft takes one. A book planned in any year or quarter is
 * out; one On deck is in, and accepting moves it. One that doesn't meet the filters in force is marked, not left out, so
 * a draft that holds it can still be added up.
 */
async function draftPool(
  who: PlanFor, room: number, today: string, filters: PlanFilters | null, slots: readonly RecipeSlot[],
): Promise<PoolBook[]> {
  const { userId, target } = who;
  const others = ["to_read", "unlisted", ...(slots.some((s) => s.kind === "reread") ? ["read"] : [])];
  const genres = slots.filter((s) => s.kind === "genre").map((s) => s.value!.toLowerCase());
  const asksNew = slots.some((s) => s.kind === "new_author");
  return sql<PoolBook[]>`
    WITH sheet AS MATERIALIZED (
      SELECT * FROM plan_sheet(${userId}, ${target}, ${room}::bigint, ${today}::date, true)
    ), pool AS MATERIALIZED (
      SELECT book_id, reason, status, unlisted, period, words, word_source, detail, rank, rec_rank, rec_reason, rec_detail
      FROM sheet
      UNION ALL
      SELECT o.*, NULL, NULL, NULL, NULL, NULL FROM (${notOnSheet(who, others)}) o
    ), waiting AS MATERIALIZED (
      SELECT * FROM plan_waiting(${userId}, ${target})
    ), waits AS (
      -- A reread waits on no earlier book, as on the sheet.
      SELECT x.id, array_agg(x.earlier ORDER BY x.earlier) AS books
      FROM (
        SELECT b.id, w.book_id AS earlier
        FROM books b JOIN waiting w ON w.series_id = b.series_id AND w.series_position < b.series_position
        UNION
        SELECT b.id, w.book_id
        FROM books b JOIN waiting w ON w.subseries_id = b.subseries_id AND w.subseries_position < b.subseries_position
      ) x
      GROUP BY x.id
    ), decked AS (
      -- An earlier book On deck holds nothing back, but one drafted too comes first.
      SELECT x.id, array_agg(x.earlier ORDER BY x.earlier) AS books
      FROM (
        SELECT b.id, e.id AS earlier
        FROM pool p JOIN books e ON e.id = p.book_id JOIN books b ON b.series_id = e.series_id AND e.series_position < b.series_position
        WHERE p.period = 'on_deck' AND p.status = 'to_read'
        UNION
        SELECT b.id, e.id
        FROM pool p JOIN books e ON e.id = p.book_id JOIN books b ON b.subseries_id = e.subseries_id AND e.subseries_position < b.subseries_position
        WHERE p.period = 'on_deck' AND p.status = 'to_read'
      ) x
      GROUP BY x.id
    ), genre AS (
      -- Only the genres the recipe asks for, at any level (D-98).
      SELECT l.book_id, array_agg(l.genre) AS genres
      FROM book_genre_levels l WHERE lower(l.genre COLLATE "default") = ANY(${genres}::text[])
      GROUP BY l.book_id
    )
    SELECT b.id, b.title, a.name AS author,
           u.name AS universe, bs.name AS series, b.series_position AS "seriesPosition",
           b.author_id AS "authorId", b.series_id AS "seriesId", b.universe_id AS "universeId",
           s.status, s.unlisted, (s.status = 'read') IS TRUE AS reread, s.period, s.words,
           COALESCE(s.word_source = 'estimated', false) AS estimated,
           COALESCE(s.rec_reason, s.reason) AS reason, COALESCE(s.rec_detail, s.detail) AS detail,
           s.reason = 'everything' AS rest,
           CASE WHEN s.status = 'read' THEN '{}' ELSE COALESCE(w.books, '{}') END AS "waitsFor",
           CASE WHEN s.status = 'read' THEN '{}' ELSE COALESCE(d.books, '{}') END AS "comesAfter",
           COALESCE(g.genres, '{}') AS genres,
           ${asksNew ? newAuthor(userId, targetStart(target), sql`(s.status = 'read') IS TRUE`) : sql`false`} AS "newAuthor",
           ${ownedAs("physical")} AS "ownedPaper", ${ownedAs("audio")} AS "ownedAudio",
           (${meets(filters, sql`s.words`, who)}) AS matches
    FROM pool s
    JOIN books b ON b.id = s.book_id
    LEFT JOIN authors a ON a.id = b.author_id
    LEFT JOIN book_series bs ON bs.id = b.series_id
    LEFT JOIN book_universes u ON u.id = b.universe_id
    LEFT JOIN waits w ON w.id = b.id
    LEFT JOIN decked d ON d.id = b.id
    LEFT JOIN genre g ON g.book_id = b.id
    WHERE (s.status IS DISTINCT FROM 'read' OR ${others.includes("read")}::boolean)
      -- A Read book's rows from reads finished where they were planned don't count: only its planned reread does (5.26).
      AND NOT EXISTS (SELECT 1 FROM reading_plan p
                      WHERE p.user_id = ${userId} AND p.book_id = b.id AND p.period <> 'on_deck'
                        AND (s.status IS DISTINCT FROM 'read' OR p.reread))
    ORDER BY s.rec_rank NULLS LAST, array_position(${[...SUGGESTION_REASONS]}::text[], s.reason) NULLS LAST, s.rank, b.title, b.id`;
}

/** What a draft of `period` starts from: its room, the recipe, the books already there and the pool. */
async function draftStart(userId: string, period: string, today: string, filters: PlanFilters | null) {
  if (!/^\d{4}-Q[1-4]$/.test(period)) throw new Error(`not a quarter: ${period}`);
  const [room, slots, planned] = await Promise.all([planRoom(userId, period, today), planRecipe(), recipeBooks(userId, period)]);
  return { room, slots, planned, pool: await draftPool({ userId, target: period }, room, today, filters, slots) };
}

/** Why a book of the pool is there: its suggestion's own line, else where it comes from. */
const ownLine = ({ detail, reread, unlisted }: PoolBook) => detail
  ?? (reread ? "A book you've read" : unlisted ? "In your library, not on your list" : "On your to-read list");

/** A pick as the sheet draws it, `above` the draft's books before it. It says why it is there: after the book of its series it follows in the draft, else its
 * suggestion's own line, else where it comes from. */
function pickRow({ book, slot, kept, after }: DraftPick<PoolBook>, above: PoolBook[], slots: readonly RecipeSlot[]): DraftPickRow {
  const { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    period, words, estimated, reason } = book;
  const before = above.filter((b) => book.waitsFor.includes(b.id) || book.comesAfter.includes(b.id));
  const follows = before.at(-1);
  const detail = follows ? `After ${follows.title}` : ownLine(book);
  return { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    period, words, estimated, reason, detail, slot, kept, after, behind: before.map((b) => b.id),
    meets: slots.flatMap((s, i) => (meetsSlot(s, book) ? [i + 1] : [])) };
}

/**
 * *Draft my quarter* (task 5.61, TASK-300, F-65, D-253): books for `period`'s room, by `draftQuarter`'s rules
 * (src/lib/plan-draft.ts): the ones in `keep`, then the recipe's open slots, then *Recommended*'s order, none of `drop`.
 * The same seed over the same library answers the same draft. Writes nothing; derived on every call (hard rule 2).
 */
export async function quarterDraft(
  userId: string, period: string, today: string, { keep, ...ask }: DraftAsk & { keep: string[] },
): Promise<QuarterDraft> {
  const start = await draftStart(userId, period, today, ask.filters);
  const draft = draftQuarter({ ...start, ...ask, keep });
  return {
    ...draft, room: start.room, names: await recipeGenreNames(start.slots),
    picks: draft.picks.map((p, i, all) => pickRow(p, all.slice(0, i).map((a) => a.book), start.slots)),
    slots: draft.slots.map((s) => ({ ...s, books: s.books.map(fillBook) })),
  };
}

/** A slot's book with no more than the recipe's own answer has (`recipeFill`). */
const fillBook = ({ id, title, words, genres, reread, newAuthor, ownedPaper, ownedAudio }: RecipeFillBook): RecipeFillBook =>
  ({ id, title, words, genres, reread, newAuthor, ownedPaper, ownedAudio });

/** *Swap* (task 5.61): `swapPick` for the book `out` of `draft`, null when `out` isn't in it any more. Writes nothing. */
export async function quarterSwap(
  userId: string, period: string, today: string, { draft, out, ...ask }: DraftAsk & { draft: string[]; out: string },
): Promise<QuarterSwap | null> {
  const start = await draftStart(userId, period, today, ask.filters);
  const swap = swapPick({ ...start, ...ask, draft, out });
  if (!swap) return null;
  const above = draft.slice(0, draft.indexOf(out)).flatMap((id) => start.pool.find((b) => b.id === id) ?? []);
  return { ...swap, pick: swap.pick && pickRow(swap.pick, above, start.slots) };
}

/** The book *Surprise me* drew (task 5.64): what a row of the sheet needs, its cover, and why it fits. */
export type SurpriseBook = Omit<PlanSuggestion, "reason" | "rank" | "follows"> & { coverUrl: string | null; why: string[] };

/** *Surprise me*'s answer: a book, or, when nothing fits, why, and what to loosen. */
export type QuarterSurprise = { room: number } & (
  | { book: SurpriseBook; startedOver: boolean; fitting: number }
  | (Extract<Surprise, { book: null }> & {
    /** The filters in force that, taken off alone, leave a book. */
    loosen: PlanFilterKey[];
    /** None does alone, but taking them all off does. */
    clear: boolean;
  })
);

/**
 * *Surprise me* (task 5.64, F-65, D-253): one book for `period`'s room by `surprise`'s rules (src/lib/plan-draft.ts), from
 * the draft's pool, none of `shown` until every fitting book has been. With nothing that fits, some room and filters in
 * force, the pool is read again without each, so only a filter worth taking off is named. A genre is new when none of the book's
 * top-level ones has a read finished this year, `plan_sheet`'s rule for *A change of genre*. Writes nothing (hard rule 2).
 */
export async function quarterSurprise(
  userId: string, period: string, today: string, { filters, ...ask }: { seed: number; shown: string[]; filters: PlanFilters | null },
): Promise<QuarterSurprise> {
  if (!/^\d{4}-Q[1-4]$/.test(period)) throw new Error(`not a quarter: ${period}`);
  const room = await planRoom(userId, period, today);
  /** The pool under `f`, which holds Read books only when the filter asks for a reread. */
  const poolOf = (f: PlanFilters | null) => draftPool({ userId, target: period }, room, today, f,
    f?.slot === "reread" ? [{ kind: "reread", value: null, count: 1 }] : []);
  const draw = (pool: PoolBook[], f: PlanFilters | null) => surprise({ pool, room, ...ask, reread: f?.slot === "reread" });
  const drawn = draw(await poolOf(filters), filters);
  if (drawn.book === null) {
    // With no room, no filter is in the way.
    const inForce = filters && room > 0 ? PLAN_FILTER_KEYS.filter((k) => filters[k] !== null) : [];
    const leaves = async (f: PlanFilters) => draw(await poolOf(f), f).book !== null;
    const worth = await Promise.all(inForce.map((k) => leaves({ ...filters!, [k]: null })));
    const loosen = inForce.filter((_, i) => worth[i]);
    return { ...drawn, room, loosen, clear: loosen.length === 0 && inForce.length > 1 && await leaves(NO_PLAN_FILTERS) };
  }
  const { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
    words, estimated } = drawn.book;
  const [more] = await sql<{ coverUrl: string | null; newGenre: boolean }[]>`
    WITH top_genre AS (SELECT book_id, lower(genre) AS genre FROM book_genre_levels WHERE depth = 1)
    SELECT b.cover_url AS "coverUrl",
           EXISTS (SELECT 1 FROM top_genre g WHERE g.book_id = b.id)
           AND NOT EXISTS (
             SELECT 1 FROM top_genre g JOIN top_genre rg ON rg.genre = g.genre JOIN book_reads r ON r.book_id = rg.book_id
             WHERE g.book_id = b.id AND r.user_id = ${userId}
               AND extract(year FROM r.finished_on) = extract(year FROM ${today}::date)) AS "newGenre"
    FROM books b WHERE b.id = ${id} AND b.deleted_at IS NULL`;
  const { coverUrl, newGenre } = more ?? { coverUrl: null, newGenre: false };
  return {
    room, startedOver: drawn.startedOver, fitting: drawn.fitting,
    book: { id, title, author, universe, series, seriesPosition, authorId, seriesId, universeId, status, reread, unlisted,
      period: drawn.book.period, words, estimated, detail: ownLine(drawn.book), coverUrl,
      why: whyItFits({ ...drawn.book, newGenre }, room) },
  };
}

/**
 * A series' live books in its page's order (`series_position`, none last, then title), each as finishing the series
 * sees it (src/lib/finish-series.ts), and what the sources say of its length; null for no such series. Read and DNF
 * books are in it, as `done`. A planned book shows its earliest period; a Read one's rows are never looked at, so a
 * planned reread, and a reread pass, are no part of this (5.63). Words are `plan_book_words`' rule.
 */
export async function seriesToFinish(
  userId: string, seriesId: string, today: string,
): Promise<{ id: string; name: string; facts: SeriesFacts; books: FinishBook[] } | null> {
  const [row] = await sql<{ id: string; name: string; facts: SeriesFacts; books: FinishBook[] }[]>`
    SELECT s.id, s.name,
           json_build_object('hardcoverComplete', s.hardcover_complete, 'hardcoverMainBooks', s.hardcover_main_books,
                             'totalBooks', s.total_books) AS facts,
           COALESCE((
             SELECT json_agg(json_build_object(
               'id', b.id, 'title', b.title, 'position', b.series_position, 'words', ${bookWords()},
               'estimated', CASE WHEN b.word_count IS NOT NULL THEN COALESCE(b.word_count_source = 'estimated', false)
                                 ELSE b.page_count >= 50 IS TRUE END,
               'state', CASE WHEN st.status IN ('read', 'dnf') THEN 'done'
                             WHEN st.status IN ('reading', 'listening') THEN 'in_hand'
                             WHEN st.status = 'parked' THEN 'parked'
                             WHEN pl.level <> 'on_deck' THEN 'planned'
                             WHEN n.not_out THEN 'not_out'
                             ELSE 'plan' END,
               'period', pl.period, 'ordinal', pl.ordinal, 'notOut', n.not_out)
               ORDER BY b.series_position NULLS LAST, b.title, b.id)
             FROM books b
             LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
             LEFT JOIN reading_settings rs ON rs.user_id = ${userId}
             LEFT JOIN releases rl ON rl.book_id = b.id
             LEFT JOIN LATERAL (
               SELECT pp.period, pp.level, pp.ordinal FROM plan_period pp
               WHERE pp.user_id = ${userId} AND pp.book_id = b.id
               ORDER BY pp.level = 'on_deck', pp.year, pp.quarter NULLS LAST
               LIMIT 1
             ) pl ON true
             -- A release after today (dates compare as text, never cast), or on Coming out with no date.
             CROSS JOIN LATERAL (
               SELECT (st.status IS NULL OR st.status NOT IN ('reading', 'listening', 'read', 'dnf'))
                      AND COALESCE(rl.release_date > ${today}, rl.book_id IS NOT NULL AND st.status IS NULL) AS not_out
             ) n
             WHERE b.series_id = s.id AND b.deleted_at IS NULL), '[]'::json) AS books
    FROM book_series s WHERE s.id = ${seriesId}`;
  return row ?? null;
}

/** What finishing a series takes, and the split offered (task 5.63). */
export type SeriesFinish = {
  id: string; name: string;
  /** The quarter asked for, its room, and the bare year the rest goes in. */
  period: string; room: number; capacity: number; year: string;
  /** Read, of its total, as its page says them (`series_progress`). */
  read: number; total: number;
  /** Its books neither read nor DNF, in series order. */
  books: FinishBook[];
  /** Left to read: every one but a Parked book and one not out; and of those, the ones left to plan. */
  left: FinishTotal; toPlan: FinishTotal;
  split: Split; outOfOrder: OutOfOrder[];
  /** How many quarters `left` takes if you read nothing else: its words over a full quarter's capacity, rounded up. */
  quarters: number;
  /** It has a book still to come (`waitsForMore`, 5.43). */
  waiting: boolean;
};

/**
 * *Finish this series* (task 5.63, TASK-304, F-65, D-253): what is left of it, how long that takes, and which books go in
 * `period` (a quarter) and which in the bare year; null for no such series. Writes nothing; derived on every call (hard
 * rule 2). A full quarter is `plan_capacity_on`'s for a quarter you aren't in: the one you're in counts only its days left.
 */
export async function seriesFinish(userId: string, seriesId: string, period: string, today: string): Promise<SeriesFinish | null> {
  if (!/^\d{4}-Q[1-4]$/.test(period)) throw new Error(`not a quarter: ${period}`);
  const [series, figures, settings, [progress]] = await Promise.all([
    seriesToFinish(userId, seriesId, today), planPeriod(userId, period, today), readingSettings(userId),
    sql<{ read: number; total: number }[]>`
      SELECT books_read::int AS read, total_books::int AS total FROM series_progress
      WHERE series_id = ${seriesId} AND user_id = ${userId}`,
  ]);
  if (!series) return null;
  const room = Math.floor(figures.capacity - figures.plannedWords);
  const books = series.books.filter((b) => b.state !== "done");
  const left = finishTotal(books.filter(isLeft));
  const split = splitSeries(books, room);
  return {
    id: series.id, name: series.name, period, room, capacity: figures.capacity, year: restYear(period), books, left,
    read: progress?.read ?? 0, total: progress?.total ?? series.books.length,
    toPlan: finishTotal(books.filter((b) => b.state === "plan")),
    split, outOfOrder: outOfOrder(books, split, period),
    quarters: Math.ceil(left.words / (wordsPerYear(settings, Number(period.slice(0, 4))) / 4)),
    waiting: waitsForMore(series.books, series.facts),
  };
}

/** The volume map's size for Settings' *N rules · M series* (task 2.0): derived, never stored. */
export async function volumeMapCounts(): Promise<{ rules: number; series: number }> {
  const [row] = await sql<{ rules: number; series: number }[]>`
    SELECT count(*)::int AS rules, count(DISTINCT series)::int AS series FROM volume_rules`;
  return row;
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

/** One of your live book shelves, for Add books opened from it (task 1.4c), or null (a deleted one too, task 5.49). */
export async function shelfFor(userId: string, shelfId: string) {
  const [row] = await sql<{ id: string; name: string }[]>`
    SELECT id, name FROM shelves WHERE id = ${shelfId} AND user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL`;
  return row ?? null;
}

/** Your live book shelves, for *Add to*’s *Shelf…* (task 1.4c); a deleted one is left out (task 5.49). */
export async function bookShelves(userId: string) {
  return sql<{ id: string; name: string }[]>`
    SELECT id, name FROM shelves WHERE user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL ORDER BY lower(name), id`;
}

/** A book a shelf names next (task 5.1). */
export type ShelfNext = { id: string; title: string; author: string | null };

/** A book shelf on the Shelves list (task 5.1): how far along it is and what is next on it. */
export type ShelfSummary = {
  id: string; name: string; description: string | null;
  /** `shelf_progress`'s counts: live books only, a DNF counted in `total` and not in `read`. */
  read: number; total: number;
  followState: FollowState | null;
  /** Its next three unread, in shelf order: live books neither read nor DNF (design § 14 → Shelves). */
  next: ShelfNext[];
};

/**
 * Your book shelves, by name (task 5.1), each with `shelf_progress`'s counts,
 * how you follow it, and its next three unread in shelf order. Derived here,
 * never stored (hard rule 2); a removed book is on no count or list (hard rule 4).
 * `sort` and `dir` are the list's *Sort* (task 5.47, D-227 (2); `listOrder`): *Name* (the default, the order
 * above), *Recently read* (the latest dated finish over its live books), *Most read* or *Fewest left*.
 */
export async function shelfList(userId: string, sort: ListSort = "name", dir: Dir = "asc"): Promise<ShelfSummary[]> {
  const order = listOrder(sort, dir, {
    read: "p.books_read", total: "p.books_listed", last: "lr.last_on",
    name: ["lower(p.name)", "p.shelf_id"], tie: "lower(p.name), p.shelf_id",
  });
  return sql<ShelfSummary[]>`
    SELECT p.shelf_id AS id, p.name, s.description, p.books_read::int AS read, p.books_listed::int AS total,
           p.follow_state AS "followState", COALESCE(n.next, '[]'::json) AS next
    FROM shelf_progress p
    JOIN shelves s ON s.id = p.shelf_id
    LEFT JOIN LATERAL (
      SELECT MAX(r.finished_on) AS last_on
      FROM shelf_books lsb
      JOIN books lb ON lb.id = lsb.book_id AND lb.deleted_at IS NULL
      JOIN book_reads r ON r.book_id = lb.id AND r.user_id = ${userId}
      WHERE ${sort === "recent"}::boolean AND lsb.shelf_id = p.shelf_id
    ) lr ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('id', x.id, 'title', x.title, 'author', x.author) ORDER BY x.ordinal, x.id) AS next
      FROM (
        SELECT b.id, b.title, a.name AS author, sb.ordinal
        FROM shelf_books sb
        JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
        LEFT JOIN authors a ON a.id = b.author_id
        LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
        WHERE sb.shelf_id = p.shelf_id AND (st.status IS NULL OR st.status NOT IN ('read', 'dnf'))
        ORDER BY sb.ordinal, b.id
        LIMIT 3
      ) x
    ) n ON true
    WHERE p.user_id = ${userId}
    ORDER BY ${sql.unsafe(order)}`;
}

/** A book on a shelf's page (task 5.1): your status for it, and why it is on this shelf. */
export type ShelfRow = {
  id: string; title: string; author: string | null; status: string | null; coverUrl: string | null;
  /** This placement's note: the same book on another shelf has its own. */
  note: string | null;
};

/** One of your book shelves (task 5.1): its counts and follow as on the list, and its live books in shelf order. */
export type ShelfDetail = Omit<ShelfSummary, "next"> & { books: ShelfRow[] };

/**
 * One of your book shelves with its live books in shelf order (task 5.1), or null when it isn't one.
 * The two reads go together, one wave (task 0.9's budget): the books read checks the shelf is yours
 * itself, so it returns nothing for one that isn't.
 */
export async function shelfDetail(userId: string, shelfId: string): Promise<ShelfDetail | null> {
  const [[shelf], rows] = await Promise.all([
    sql<Omit<ShelfDetail, "books">[]>`
      SELECT p.shelf_id AS id, p.name, s.description, p.books_read::int AS read, p.books_listed::int AS total,
             p.follow_state AS "followState"
      FROM shelf_progress p JOIN shelves s ON s.id = p.shelf_id
      WHERE p.shelf_id = ${shelfId} AND p.user_id = ${userId}`,
    sql<ShelfRow[]>`
      SELECT b.id, b.title, a.name AS author, st.status, b.cover_url AS "coverUrl", sb.note
      FROM shelf_books sb
      JOIN shelves s ON s.id = sb.shelf_id AND s.user_id = ${userId} AND s.kind = 'books' AND s.deleted_at IS NULL
      JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE sb.shelf_id = ${shelfId}
      ORDER BY sb.ordinal, b.id`,
  ]);
  if (!shelf) return null;
  return { ...shelf, books: [...rows] };
}

type BookMatchRow = {
  i: number;
  match_id: string | null; match_title: string | null; match_author: string | null; match_status: string | null;
  match_owned: OwnedFormat[] | null; match_wanted: OwnedFormat[] | null;
  near_id: string | null; near_title: string | null; near_author: string | null; near_status: string | null;
  near_owned: OwnedFormat[] | null; near_wanted: OwnedFormat[] | null;
  near_similarity: number | null;
};

/**
 * Add books, *Paste a list* (task 1.4): for each pasted title and author, the
 * live book with the same title and author (case-insensitive, D-25), else the
 * live book whose title is closest at `pg_trgm` similarity ≥ 0.4, each with
 * your status for it and the formats you own it in (`owned`: `physical`, then
 * `audio`; task 5.17b, so a paste to one says *already owned*; the ebook is
 * `calibre_id`, D-90, and not one) and, apart, the formats you want it in (`wanted`, any name; task 5.54, so a paste
 * to a copy you want says *already want*). `%` (pg_trgm's default 0.3) lets
 * `books_title_gin_trgm` find the candidates; the 0.4 is applied to them.
 * Answers come back in the order asked.
 */
export async function bookMatches(userId: string, lines: { title: string; author: string | null }[]) {
  if (lines.length === 0) return [];
  const rows = await sql<BookMatchRow[]>`
    WITH q AS (
      SELECT q.title, q.author, q.i::int AS i
      FROM unnest(${lines.map((l) => l.title)}::text[], ${lines.map((l) => l.author)}::text[])
           WITH ORDINALITY AS q(title, author, i)
    )
    SELECT q.i,
           m.id AS match_id, m.title AS match_title, m.author AS match_author, m.status AS match_status,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = m.id AND o.state = 'own'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS match_owned,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = m.id AND o.state = 'want'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS match_wanted,
           n.id AS near_id, n.title AS near_title, n.author AS near_author, n.status AS near_status,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = n.id AND o.state = 'own'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS near_owned,
           ARRAY(SELECT o.format FROM book_copies o WHERE o.book_id = n.id AND o.state = 'want'
                 GROUP BY o.format ORDER BY o.format = 'audio', o.format) AS near_wanted,
           n.similarity AS near_similarity
    FROM q
    LEFT JOIN LATERAL (
      SELECT b.id, b.title, a.name AS author, st.status
      FROM books b
      JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE b.deleted_at IS NULL AND q.author IS NOT NULL
        AND lower(b.title) = lower(q.title) AND lower(a.name) = lower(q.author)
      ORDER BY b.id
      LIMIT 1
    ) m ON true
    LEFT JOIN LATERAL (
      SELECT b.id, b.title, a.name AS author, st.status, similarity(b.title, q.title)::float8 AS similarity
      FROM books b
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE m.id IS NULL AND b.deleted_at IS NULL
        AND b.title % q.title AND similarity(b.title, q.title) >= 0.4
      ORDER BY similarity(b.title, q.title) DESC, b.title, b.id
      LIMIT 1
    ) n ON true
    ORDER BY q.i
  `;
  return rows.map((r) => ({
    match: r.match_id === null ? null
      : { bookId: r.match_id, title: r.match_title!, author: r.match_author, status: r.match_status, owned: r.match_owned ?? [], wanted: r.match_wanted ?? [] },
    near: r.near_id === null ? null
      : {
        bookId: r.near_id, title: r.near_title!, author: r.near_author, status: r.near_status, owned: r.near_owned ?? [], wanted: r.near_wanted ?? [],
        similarity: r.near_similarity!,
      },
  }));
}

/** One thing a book belongs to (task 2.2c): its series, subseries (2.2h), author, universe or a
 * books shelf it is on, with its progress view's counts and how you follow it (`null`: not
 * following, a stored `off` included). */
export type Grouping = {
  kind: FollowKind; id: string; name: string;
  /** `read / total` as the sheet shows it: a series' total is its stated `total_books`, the rest the books listed. */
  read: number; total: number;
  /** Its live books left: neither read nor DNF, whatever a series states (task 2.2h; 2.2d's
   * `follow_next` skips a DNF too). The offer, *Done with* and *On hold* read this. */
  unread: number;
  state: FollowState | null;
  /** A series, subseries or universe's reread pass (task 5.50): its progress view's `pass_read / pass_total`,
   * null with no pass. Left out where no follow control draws it (a shelf's page, a finish's offer). The pass is
   * on while `read < total`; once they meet it is over, and the control offers *Reread* again. */
  pass?: FollowPassCount | null;
};

/** A reread pass's count (task 5.50): the live books not DNF reread since its day, of all of them. */
export type FollowPassCount = { read: number; total: number };

/** A progress view's pass as `Grouping.pass`: an object, or NULL with no pass. */
const PASS_JSON = `CASE WHEN p.reread_from IS NOT NULL
  THEN json_build_object('read', p.pass_read::int, 'total', p.pass_total::int) END`;

/**
 * What a live book belongs to (task 2.2c, the *Follow…* sheet): its series, its subseries
 * (2.2h), its author, its universe, then each books shelf of yours it is on, by name, read
 * from the five progress views (live books only). A book with no series has no series row, and
 * one with no subseries no subseries row. Null for a missing or removed book.
 */
export async function bookGroupings(userId: string, bookId: string): Promise<{ title: string; groupings: Grouping[] } | null> {
  const [book] = await sql<{ title: string }[]>`
    SELECT title FROM books WHERE id = ${bookId} AND deleted_at IS NULL
  `;
  if (!book) return null;
  const groupings = await sql<Grouping[]>`
    WITH b AS (SELECT series_id, subseries_id, author_id, universe_id FROM books WHERE id = ${bookId}),
    -- The live books left: neither read nor DNF (task 2.2h).
    left_ AS (
      SELECT k.id, k.series_id, k.subseries_id, k.author_id, k.universe_id
      FROM books k LEFT JOIN book_status st ON st.book_id = k.id AND st.user_id = ${userId}
      WHERE k.deleted_at IS NULL AND (st.status IS NULL OR st.status NOT IN ('read', 'dnf'))
    )
    SELECT kind, id, name, read, total, unread, state, pass FROM (
      SELECT 'series' AS kind, p.series_id AS id, p.name, p.books_read::int AS read, p.total_books::int AS total,
             (SELECT count(*) FROM left_ l WHERE l.series_id = p.series_id)::int AS unread, p.follow_state AS state,
             ${sql.unsafe(PASS_JSON)} AS pass, 1 AS ord
      FROM b JOIN series_progress p ON p.series_id = b.series_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'subseries', p.subseries_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.subseries_id = p.subseries_id)::int, p.follow_state,
             ${sql.unsafe(PASS_JSON)}, 2
      FROM b JOIN subseries_progress p ON p.subseries_id = b.subseries_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'author', p.author_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.author_id = p.author_id)::int, p.follow_state, NULL, 3
      FROM b JOIN author_progress p ON p.author_id = b.author_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'universe', p.universe_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l WHERE l.universe_id = p.universe_id)::int, p.follow_state,
             ${sql.unsafe(PASS_JSON)}, 4
      FROM b JOIN universe_progress p ON p.universe_id = b.universe_id AND p.user_id = ${userId}
      UNION ALL
      SELECT 'shelf', p.shelf_id, p.name, p.books_read::int, p.books_listed::int,
             (SELECT count(*) FROM left_ l JOIN shelf_books x ON x.book_id = l.id WHERE x.shelf_id = p.shelf_id)::int,
             p.follow_state, NULL, 5
      FROM shelf_books sb JOIN shelf_progress p ON p.shelf_id = sb.shelf_id AND p.user_id = ${userId}
      WHERE sb.book_id = ${bookId}
    ) g
    ORDER BY ord, name, id
  `;
  return { title: book.title, groupings: [...groupings] };
}

/** The book's column naming each kind a book belongs to through. */
const BOOK_COLUMN = { series: "series_id", subseries: "subseries_id", author: "author_id", universe: "universe_id" } as const;

/**
 * Whether you may follow it (task 2.2c, AC-2): a series, a subseries (2.2h), an author or a
 * universe with at least one live book, or a books shelf of yours. A series whose books are all
 * removed, an unknown subseries, or a titles shelf, is refused.
 */
export async function followable(userId: string, kind: FollowKind, id: string): Promise<boolean> {
  const [row] = kind === "shelf"
    ? await sql`SELECT 1 FROM shelves WHERE id = ${id} AND user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL`
    : await sql`SELECT 1 FROM books WHERE deleted_at IS NULL AND ${sql(BOOK_COLUMN[kind])} = ${id} LIMIT 1`;
  return Boolean(row);
}

/**
 * Whether a series, subseries or universe exists at all (task 2.2h): *Not following* on one
 * is a stored `off` row, which needs its target even once every book in it is gone.
 */
export async function followTargetExists(kind: AutoKind, id: string): Promise<boolean> {
  const table = { series: "book_series", subseries: "book_subseries", universe: "book_universes" }[kind];
  const [row] = await sql`SELECT 1 FROM ${sql(table)} WHERE id = ${id}`;
  return Boolean(row);
}

/**
 * A series, subseries or universe's reread pass as its progress view counts it (task 5.50, D-227 (4)): `read` is
 * its live books Read (*Reread* is offered only when one is, and the route refuses it otherwise), `pass` the
 * pass's count, null with no pass. Null when the level doesn't exist.
 */
export async function followPass(
  userId: string, kind: AutoKind, id: string,
): Promise<{ read: number; pass: FollowPassCount | null } | null> {
  const view = { series: "series_progress", subseries: "subseries_progress", universe: "universe_progress" }[kind];
  const key = { series: "series_id", subseries: "subseries_id", universe: "universe_id" }[kind];
  const [row] = await sql<{ read: number; pass: FollowPassCount | null }[]>`
    SELECT p.books_read::int AS read, ${sql.unsafe(PASS_JSON)} AS pass
    FROM ${sql(view)} p WHERE p.user_id = ${userId} AND ${sql(key)} = ${id}
  `;
  return row ?? null;
}

/**
 * What a finish offers (task 2.2c, 2.2h): `now` is what the finish followed for you (*Now
 * reading*, each chip sets it `off`); `take` sets *Reading*; `done` (*Done with …*) sets *Tracking*.
 */
export type FinishOffer = { now: Grouping[]; take: Grouping[]; done: Grouping[] };

/**
 * What finishing a book offers to follow (task 2.2c, D-108; 2.2h, D-117), read after the finish
 * is saved. `followed` is what the finish itself set to *Reading* (`BookStatusChange.follows`):
 * those are `now`. A grouping already *Reading* with no live book left is `done`: the app asks,
 * it never sets it back itself (D-43). One not *Reading* is offered (`take`) when it is the
 * author, or still has a live book left, unless you set it to *Not following* (`off`), which
 * stays out. A finish from Reading follows only the narrowest level with a book left (task 5.41,
 * D-224), so a wider series or universe with books left, not *Reading* and not `off`, is in
 * `take` (*Keep going?*). A past read logged from To read follows nothing, so they are offered
 * as 2.2c did.
 */
export async function finishOffer(
  userId: string, bookId: string, followed: { kind: string; id: string }[] = [],
): Promise<FinishOffer> {
  const found = await bookGroupings(userId, bookId);
  const all = found?.groupings ?? [];
  const off = new Set((await sql<{ key: string }[]>`
    WITH b AS (SELECT series_id, subseries_id, universe_id FROM books WHERE id = ${bookId})
    SELECT 'series:' || f.series_id AS key FROM b JOIN series_follows f
      ON f.series_id = b.series_id AND f.user_id = ${userId} AND f.state = 'off'
    UNION ALL
    SELECT 'subseries:' || f.subseries_id FROM b JOIN subseries_follows f
      ON f.subseries_id = b.subseries_id AND f.state = 'off'
    UNION ALL
    SELECT 'universe:' || f.universe_id FROM b JOIN universe_follows f
      ON f.universe_id = b.universe_id AND f.user_id = ${userId} AND f.state = 'off'
  `).map((r) => r.key));
  const key = (g: { kind: string; id: string }) => `${g.kind}:${g.id}`;
  const now = new Set(followed.map(key));
  return {
    now: all.filter((g) => now.has(key(g))),
    take: all.filter((g) => !now.has(key(g)) && !off.has(key(g)) && g.state !== "reading"
      && (g.kind === "author" || g.unread > 0)),
    done: all.filter((g) => g.state === "reading" && g.unread === 0),
  };
}

/* ── In the middle of, and completed (task 5.12, F-69; D-108, D-109, D-118, D-119) ─────────── */

/** What a `/progress` row is: a books grouping (D-42, 2.2c, 2.2h), a comics run or track, or, from task 8.8, a
 * show or a franchise (MR-D23, frame E9). */
export type ProgressKind = "series" | "subseries" | "universe" | "author" | "shelf" | "run" | "track" | "show" | "franchise";

/** The next thing in a row: a book (`follow_next`'s; `ordinal` null) or a run's resume pointer (task 1.6):
 * the issue, its label and its place among the run's live placements, the n of the spine's `#p-n`. A show's is its
 * next season (`id` the season's, `label` *season 2*, `nextSeasonSql`'s rule); a franchise's its first title not
 * watched in release order (`id` the title's, `label` its name, a show's with its season: *Andor S2*). */
export type ProgressNext = { id: string; label: string; ordinal: number | null };

/** One `/progress` row (task 5.12). `read` and `total` are its progress view's, never recounted: a series'
 * total is its stated `total_books` (as `follow_queue` reads it), every other books kind its live books, a run
 * or a track its distinct issues. A series that is waiting or completed by its own follow counts its main books
 * instead (task 5.43): read the main books read, total Hardcover's count of them, else the stated total, else the
 * main books listed, never below what is read. */
export type ProgressRow = {
  medium: "books" | "comics" | "watch";
  kind: ProgressKind;
  id: string; name: string;
  read: number; total: number;
  /** In the middle of and *Waiting* only: `follow_next`'s book (null while a book in hand is next), or a run's
   * resume pointer; a track names none. Null on *On hold* (D-118) and *Completed*. A series in the middle passes
   * over a novella it is past (below the last main book read) while a main book is open (task 5.43). */
  next: ProgressNext | null;
  /** The row it nests under (D-119, D-224): its nearest holder that is drawn, a series under the universe most
   * of its books in a universe are in, a subseries under its series (else that series' universe). Always in the
   * same list, since a tree takes one section. Null for a root. */
  parentKind: "universe" | "series" | null; parentId: string | null;
  /** The latest dated read in it, its Eastern day (`YYYY-MM-DD`); null with none. Each list sorts on it. */
  lastOn: string | null;
  /** *Completed* only: the month of the last finish, `YYYY-MM`; null with no dated read. */
  finishedMonth: string | null;
  /** A series' subseries that hold a live book (*Series · 6 subseries*, task 5.41); 0 for every other kind. */
  subseries: number;
  /** A series waiting for the next one by its own follow (task 5.43), whichever list its tree is in, so the row
   * can say so; false for every other row. */
  waiting: boolean;
  /** A waiting series Hardcover calls complete: its main books not in the Library (task 5.43); else 0. */
  missing: number;
  /** A series, subseries or universe in a reread pass (task 5.50, D-227 (4)): followed *Reading* with a book not yet
   * reread since the pass's day. Its row is in the middle, `read / total` is the pass's and `next` the pass's next
   * (none while that book is in hand); false for every other row, and once the pass is over. */
  rereading: boolean;
};

export type ProgressRows = { middle: ProgressRow[]; onHold: ProgressRow[]; waiting: ProgressRow[]; completed: ProgressRow[] };

/**
 * Everything you are in the middle of, on hold and have completed (task 5.12), in one statement: derived
 * from the progress views, nothing stored (hard rule 2), and a read only.
 * - Books are *in the middle* only through a follow set to *Reading* (D-108, D-117): a series, subseries,
 *   universe, author or shelf followed `reading` with a live book neither read nor DNF. *On hold* is a
 *   `tracking` follow with a read book and one neither read nor DNF, the follow control's own rule (D-118).
 *   *Completed* needs no follow (D-109): two live books or more, every one read, and an author only when
 *   followed, with every book read.
 * - A series reads its main books, those at a whole-number position or none (task 5.43, D-224): in the middle
 *   or on hold only while a main book is neither read nor DNF, so an unread novella (#2.1) keeps it in neither.
 *   It is done when Hardcover calls it complete and its main books read reach Hardcover's count, else, with no
 *   Hardcover data (`hardcover_complete IS NULL`), when a stated total is reached; with neither it is not done.
 *   *Completed* is two main books or more, every one read, and done. *Waiting for the next one* is a series
 *   followed `reading` with a main book read, none unread, and not done (Hardcover complete with main books not
 *   in the Library waits, `missing` saying how many).
 * - The row is the outermost holder of a *Reading* follow (task 5.41, D-224): a level in the middle draws what
 *   holds it (a series its universe, a subseries its series and that universe) whatever their own follow, except
 *   a holder set *Not following* (task 5.47, D-227 (1), amending D-224 (1)): a stored `off`, read from the follow
 *   tables since the views read it as no follow. What an `off` holder held is then a root, or nests under the next
 *   holder out that is drawn (a subseries under its series' universe); the `off` level is still listed by its own
 *   section (*Completed* needs no follow). Each drawn level nests under its nearest drawn holder, whatever section
 *   its own follow would give it, and a whole tree takes the most active section of its members' own: In the
 *   middle of, then On hold, then Waiting, then Completed. Only a level in the middle pulls its holders in.
 *   Derived from the follows, never from reads (D-108), and never stored.
 * - Comics need no follow: a run part-read (`run_progress`'s `reading`, 1.9's In flight) or a track with some
 *   of its issues read is in the middle; every issue read is completed. Placeholders are on no tab.
 * - Watch needs no follow either (task 8.8, TASK-199; D-109, MR-D23): a show whose `show_progress` state is
 *   `watching` is in the middle (`read / total` its seasons watched of its seasons), `caught_up` (a returning show
 *   with every season out watched) is *Waiting*, `watched` completed; `dropped`, `parked`, `to_watch` and a show with
 *   no season known are on no tab, and a film is a row nowhere. A franchise, over `franchise_progress`, is in the
 *   middle with some but not all of its titles watched, and completed with every one of two or more watched, or
 *   waiting when one of them is a caught-up show (a returning show is not done). Both stand flat, nesting under
 *   nothing, and name their next as `ProgressNext` says.
 * Each list is the latest read first (`book_reads.finished_on` over the thing's live books, as
 * `follow_queue.last_read_on`; the latest `issue_progress.completed_at`, its Eastern day), an undated one last,
 * then by name. TASK-105 draws it. `sort` and `dir` are the page's *Sort* (task 5.47, D-227 (2); `listOrder`):
 * *Recently read* (that order, the default), *Name*, *Most read* or *Fewest left*, on each row's own `read /
 * total`. One ORDER BY over books and comics rows together, so each section's roots, and each parent's nested rows
 * among themselves (`nestRows` keeps the list's order), are sorted.
 */
export async function progressRows(userId: string, sort: ListSort = "recent", dir: Dir = "desc"): Promise<ProgressRows> {
  const order = listOrder(sort, dir, {
    read: "l.read", total: "l.total", last: "l.last_on",
    name: ["lower(l.name)", "l.name", "l.kind", "l.id"], tie: "l.name, l.kind, l.id",
  });
  const rows = await sql<(ProgressRow & { section: "middle" | "on_hold" | "waiting" | "completed" })[]>`
    WITH members AS (
      -- Each books grouping's live books.
      SELECT 'series'::text AS kind, b.series_id AS id, b.id AS book_id FROM books b
      WHERE b.deleted_at IS NULL AND b.series_id IS NOT NULL
      UNION ALL
      SELECT 'subseries', b.subseries_id, b.id FROM books b WHERE b.deleted_at IS NULL AND b.subseries_id IS NOT NULL
      UNION ALL
      SELECT 'universe', b.universe_id, b.id FROM books b WHERE b.deleted_at IS NULL AND b.universe_id IS NOT NULL
      UNION ALL
      SELECT 'author', b.author_id, b.id FROM books b WHERE b.deleted_at IS NULL AND b.author_id IS NOT NULL
      UNION ALL
      SELECT 'shelf', sb.shelf_id, b.id
      FROM shelf_books sb
      JOIN shelves s ON s.id = sb.shelf_id AND s.user_id = ${userId} AND s.kind = 'books' AND s.deleted_at IS NULL
      JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
    ), last_read AS (
      SELECT r.book_id, MAX(r.finished_on) AS last_on
      FROM book_reads r WHERE r.user_id = ${userId} AND r.finished_on IS NOT NULL
      GROUP BY r.book_id
    ), tally AS (
      -- unread is the follow control's: live books neither read nor DNF (D-118).
      SELECT m.kind, m.id,
             COUNT(*) FILTER (WHERE st.status IS NULL OR st.status NOT IN ('read', 'dnf'))::int AS unread,
             MAX(lr.last_on) AS last_on
      FROM members m
      LEFT JOIN book_status st ON st.user_id = ${userId} AND st.book_id = m.book_id
      LEFT JOIN last_read lr ON lr.book_id = m.book_id
      GROUP BY m.kind, m.id
    ), series_universe AS (
      -- A series' universe: books carry the universe, a series doesn't. The universe most of its live books
      -- in a universe are in (a book Calibre gives no #superseries has no say), then by id.
      SELECT DISTINCT ON (b.series_id) b.series_id, b.universe_id
      FROM books b
      WHERE b.deleted_at IS NULL AND b.series_id IS NOT NULL AND b.universe_id IS NOT NULL
      GROUP BY b.series_id, b.universe_id
      ORDER BY b.series_id, COUNT(*) DESC, b.universe_id
    ), live_subseries AS (
      -- A series' subseries that still hold a live book (the kind text's *Series · n subseries*, task 5.41).
      SELECT bs.series_id, COUNT(*)::int AS n
      FROM book_subseries bs
      WHERE EXISTS (SELECT 1 FROM books b WHERE b.subseries_id = bs.id AND b.deleted_at IS NULL)
      GROUP BY bs.series_id
    ), series_books AS (
      -- A series' live books (task 5.43): a main book is at a whole-number position, or at none; open is
      -- follow_queue's list of the statuses that count.
      SELECT b.series_id, b.id AS book_id, b.title, b.series_position AS pos,
             (b.series_position IS NULL OR b.series_position = floor(b.series_position)) AS main,
             st.status,
             (st.status IS NULL OR st.status IN ('to_read', 'unlisted', 'reading', 'listening')) AS open
      FROM books b
      LEFT JOIN book_status st ON st.user_id = ${userId} AND st.book_id = b.id
      WHERE b.deleted_at IS NULL AND b.series_id IS NOT NULL
    ), series_main AS (
      -- unread is the follow control's, as in tally: neither read nor DNF.
      SELECT sb.series_id,
             COUNT(*) FILTER (WHERE sb.main)::int AS main_listed,
             COUNT(*) FILTER (WHERE sb.main AND sb.status = 'read')::int AS main_read,
             COUNT(*) FILTER (WHERE sb.main AND (sb.status IS NULL OR sb.status NOT IN ('read', 'dnf')))::int AS main_unread,
             COUNT(*) FILTER (WHERE sb.main AND sb.open)::int AS main_open,
             MAX(sb.pos) FILTER (WHERE sb.main AND sb.status = 'read') AS read_to
      FROM series_books sb
      GROUP BY sb.series_id
    ), series_facts AS (
      -- Done: Hardcover calls it complete and its main books are read (NULL is no Hardcover data, not false),
      -- else a stated total reached. The total a waiting or completed row draws, and what Hardcover counts
      -- that isn't in the Library.
      SELECT sm.*,
             CASE WHEN bs.hardcover_complete IS NOT NULL
                  THEN bs.hardcover_complete
                       AND sm.main_read >= COALESCE(bs.hardcover_main_books, bs.total_books, sm.main_listed)
                  ELSE bs.total_books IS NOT NULL AND sm.main_read >= bs.total_books END AS done,
             GREATEST(sm.main_read, COALESCE(bs.hardcover_main_books, bs.total_books, sm.main_listed)) AS main_total,
             CASE WHEN bs.hardcover_complete
                  THEN GREATEST(COALESCE(bs.hardcover_main_books, 0) - sm.main_listed, 0) ELSE 0 END AS missing
      FROM series_main sm JOIN book_series bs ON bs.id = sm.series_id
    ), series_next AS (
      -- A series' first open book in follow_queue's order, except that a novella you are past (below the last
      -- main book read) goes behind the open main books. With no main book open (waiting) it is follow_queue's.
      SELECT DISTINCT ON (sb.series_id) sb.series_id, sb.book_id, sb.title, sb.status
      FROM series_books sb JOIN series_main sm ON sm.series_id = sb.series_id
      WHERE sb.open
      ORDER BY sb.series_id, COALESCE(NOT sb.main AND sm.main_open > 0 AND sb.pos < sm.read_to, false),
               sb.pos NULLS LAST, sb.title, sb.book_id
    ), groupings AS (
      -- up_series and up_universe are what holds the level (task 5.41, D-224): a series its universe (the
      -- majority rule above), a subseries its series and that series' universe.
      SELECT 'series'::text AS kind, p.series_id AS id, p.name, p.books_read::int AS read, p.total_books::int AS total,
             p.books_listed::int AS listed, p.follow_state, NULL::text AS up_series, su.universe_id AS up_universe,
             COALESCE(ls.n, 0) AS subseries, p.pass_read::int AS pass_read, p.pass_total::int AS pass_total
      FROM series_progress p
      LEFT JOIN series_universe su ON su.series_id = p.series_id
      LEFT JOIN live_subseries ls ON ls.series_id = p.series_id
      WHERE p.user_id = ${userId}
      UNION ALL
      SELECT 'subseries', p.subseries_id, p.name, p.books_read::int, p.books_listed::int, p.books_listed::int,
             p.follow_state, p.series_id, su.universe_id, 0, p.pass_read::int, p.pass_total::int
      FROM subseries_progress p LEFT JOIN series_universe su ON su.series_id = p.series_id
      WHERE p.user_id = ${userId}
      UNION ALL
      SELECT 'universe', p.universe_id, p.name, p.books_read::int, p.books_listed::int, p.books_listed::int,
             p.follow_state, NULL, NULL, 0, p.pass_read::int, p.pass_total::int
      FROM universe_progress p WHERE p.user_id = ${userId}
      UNION ALL
      SELECT 'author', p.author_id, p.name, p.books_read::int, p.books_listed::int, p.books_listed::int,
             p.follow_state, NULL, NULL, 0, NULL, NULL
      FROM author_progress p WHERE p.user_id = ${userId}
      UNION ALL
      SELECT 'shelf', p.shelf_id, p.name, p.books_read::int, p.books_listed::int, p.books_listed::int,
             p.follow_state, NULL, NULL, 0, NULL, NULL
      FROM shelf_progress p WHERE p.user_id = ${userId}
    ), passing AS (
      -- A reread pass in progress (task 5.50, D-227 (4)): followed Reading, with a live book not DNF still to
      -- reread. A pass that is over, or paused (On hold), leaves the level where it would be without one.
      SELECT g.*, COALESCE(g.follow_state = 'reading' AND g.pass_read < g.pass_total, false) AS rereading
      FROM groupings g
    ), book_rows AS (
      -- Each level's own section, from its own follow (D-108, D-109, D-118); a series by its main books (5.43).
      -- A level rereading is in the middle, whatever it would be without the pass (task 5.50).
      SELECT g.*, t.last_on, sf.main_read, sf.main_total, sf.missing,
             CASE
               WHEN g.rereading THEN 'middle'
               WHEN g.kind = 'series' THEN CASE
                 WHEN g.follow_state = 'reading' AND sf.main_unread > 0 THEN 'middle'
                 WHEN g.follow_state = 'tracking' AND g.read > 0 AND sf.main_unread > 0 THEN 'on_hold'
                 WHEN sf.main_read = sf.main_listed AND sf.main_listed >= 2 AND sf.done THEN 'completed'
                 WHEN g.follow_state = 'reading' AND sf.main_read > 0 AND sf.main_unread = 0 AND NOT sf.done THEN 'waiting'
               END
               WHEN g.follow_state = 'reading' AND t.unread > 0 THEN 'middle'
               WHEN g.follow_state = 'tracking' AND g.read > 0 AND t.unread > 0 THEN 'on_hold'
               WHEN g.read = g.listed AND g.read >= g.total
                    AND CASE WHEN g.kind = 'author' THEN g.follow_state IS NOT NULL AND g.listed > 0
                             ELSE g.listed >= 2 END THEN 'completed'
             END AS own_section
      FROM passing g
      LEFT JOIN tally t ON t.kind = g.kind AND t.id = g.id
      LEFT JOIN series_facts sf ON g.kind = 'series' AND sf.series_id = g.id
    ), pulled AS (
      -- What holds a level in the middle is drawn whatever its own follow (task 5.41), but for a stored Not
      -- following (task 5.47, D-227): the views read off as no follow, so the follow tables are read here.
      SELECT 'series'::text AS kind, br.up_series AS id FROM book_rows br
      WHERE br.own_section = 'middle' AND br.up_series IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM series_follows f
                        WHERE f.series_id = br.up_series AND f.user_id = ${userId} AND f.state = 'off')
      UNION
      SELECT 'universe', br.up_universe FROM book_rows br
      WHERE br.own_section = 'middle' AND br.up_universe IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM universe_follows f
                        WHERE f.universe_id = br.up_universe AND f.user_id = ${userId} AND f.state = 'off')
    ), shown AS (
      SELECT br.* FROM book_rows br
      WHERE br.own_section IS NOT NULL
         OR (br.kind IN ('series', 'universe') AND EXISTS (SELECT 1 FROM pulled pu WHERE pu.kind = br.kind AND pu.id = br.id))
    ), placed AS (
      -- A row's parent is its nearest drawn holder, its root the outermost; no same-section condition (D-224
      -- amends D-119's). Authors and shelves hold nothing and are held by nothing.
      SELECT s.*,
             CASE WHEN hs.id IS NOT NULL THEN 'series' WHEN hu.id IS NOT NULL THEN 'universe' END AS parent_kind,
             COALESCE(hs.id, hu.id) AS parent_id,
             CASE WHEN hu.id IS NOT NULL THEN 'universe' WHEN hs.id IS NOT NULL THEN 'series' ELSE s.kind END AS root_kind,
             COALESCE(hu.id, hs.id, s.id) AS root_id
      FROM shown s
      LEFT JOIN shown hs ON hs.kind = 'series' AND hs.id = s.up_series
      LEFT JOIN shown hu ON hu.kind = 'universe' AND hu.id = s.up_universe
    ), book_rows_placed AS (
      -- The tree's section is the most active of what it holds: In the middle of, then On hold, then Waiting
      -- (nothing to read until the next one), then Completed.
      SELECT pl.*,
             CASE MIN(CASE pl.own_section WHEN 'middle' THEN 1 WHEN 'on_hold' THEN 2 WHEN 'waiting' THEN 3 WHEN 'completed' THEN 4 END)
                    OVER (PARTITION BY pl.root_kind, pl.root_id)
               WHEN 1 THEN 'middle' WHEN 2 THEN 'on_hold' WHEN 3 THEN 'waiting' WHEN 4 THEN 'completed'
             END AS section
      FROM placed pl
    ), book_next AS (
      -- Each Reading follow's next book, read once rather than once per row (follow_next is one per follow).
      SELECT fn.kind, fn.entity_id, fn.book_id, nb.title
      FROM follow_next fn JOIN books nb ON nb.id = fn.book_id
      WHERE fn.user_id = ${userId}
    ), pass_next AS (
      -- A reread pass's next book (task 5.50): reread_next's, named unless it is in hand (reading or listening),
      -- as follow_next names none then. A book read before the pass is the usual next, so Read is named.
      SELECT rn.kind, rn.entity_id, rn.book_id, nb.title
      FROM reread_next rn JOIN books nb ON nb.id = rn.book_id
      WHERE rn.user_id = ${userId} AND (rn.status IS NULL OR rn.status NOT IN ('reading', 'listening'))
    ), run_rows AS (
      SELECT r.id, r.title AS name, rp.read_issues::int AS read, rp.total_issues::int AS total,
             CASE rp.state WHEN 'reading' THEN 'middle' ELSE 'completed' END AS section,
             (lr.last_at AT TIME ZONE 'America/New_York')::date AS last_on,
             CASE WHEN rp.state = 'reading' THEN
               json_build_object('id', nx.issue_id, 'label', nx.label, 'ordinal', nx.ordinal) END AS next
      FROM runs r
      JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
      LEFT JOIN LATERAL (
        SELECT MAX(p.completed_at) AS last_at
        FROM live_run_issues ri
        JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
        WHERE ri.run_id = r.id
      ) lr ON true
      -- The resume pointer (task 1.6), by inFlightRuns' rule: the lowest sequence whose placement is unread.
      LEFT JOIN LATERAL (
        SELECT ri.issue_id, i.label,
               (SELECT COUNT(*)::int FROM live_run_issues o
                WHERE o.run_id = ri.run_id AND o.sequence <= ri.sequence) AS ordinal
        FROM live_run_issues ri
        JOIN issues i ON i.id = ri.issue_id
        LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
        WHERE ri.run_id = r.id AND p.placement_id IS NULL
        ORDER BY ri.sequence
        LIMIT 1
      ) nx ON rp.state = 'reading'
      WHERE r.deleted_at IS NULL AND NOT r.placeholder AND rp.state IN ('reading', 'read')
    ), track_rows AS (
      SELECT tp.track_id AS id, tp.track_name AS name, tp.read_issues::int AS read, tp.total_issues::int AS total,
             CASE WHEN tp.read_issues = tp.total_issues THEN 'completed' ELSE 'middle' END AS section,
             (lr.last_at AT TIME ZONE 'America/New_York')::date AS last_on
      FROM track_progress tp
      LEFT JOIN LATERAL (
        SELECT MAX(p.completed_at) AS last_at
        FROM run_tracks rt
        JOIN runs r ON r.id = rt.run_id AND NOT r.placeholder AND r.deleted_at IS NULL
        JOIN live_run_issues ri ON ri.run_id = r.id
        JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = ${userId}
        WHERE rt.track_id = tp.track_id
      ) lr ON true
      WHERE tp.user_id = ${userId} AND tp.read_issues > 0
    ), show_touch AS (
      -- A show's last touch as watchInFlight derives it (D-213 (3)): its seasons' watched and started days and their
      -- logged watches.
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_on
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    ), show_rows AS (
      -- A show by its state (task 8.8): nothing stored, no title_status read but through show_progress itself.
      SELECT sp.title_id AS id, t.name, sp.watched_seasons AS read, sp.total_seasons AS total, st.last_on,
             CASE sp.state WHEN 'watching' THEN 'middle' WHEN 'caught_up' THEN 'waiting' ELSE 'completed' END AS section,
             CASE WHEN ns.id IS NOT NULL THEN json_build_object('id', ns.id, 'label', 'season ' || ns.season_number, 'ordinal', NULL) END AS next
      FROM show_progress sp
      JOIN titles t ON t.id = sp.title_id
      LEFT JOIN show_touch st ON st.title_id = sp.title_id
      LEFT JOIN seasons ns ON sp.state = 'watching' AND ns.title_id = sp.title_id
                          AND ns.season_number = ${sql.unsafe(nextSeasonSql("sp.title_id", "sp"))}
      WHERE sp.state IN ('watching', 'caught_up', 'watched')
    ), franchise_members AS (
      -- A franchise's live titles, each watched as franchise_progress counts it (a film watched, a show watched
      -- or caught up), with the day it was last watched or touched and, for a show, its next season.
      SELECT ft.franchise_id, t.id AS title_id, t.name, ft.release_ordinal,
             -- A film with no title_status row is to_watch (watch-writes' undo deletes the row): never NULL here.
             COALESCE((t.kind = 'movie' AND ts.status = 'watched') OR (t.kind = 'tv' AND sp.state IN ('watched', 'caught_up')), false) AS watched,
             COALESCE(ts.status, sp.state, 'to_watch') IN ('dropped', 'parked') AS set_aside,
             COALESCE(sp.state = 'caught_up', false) AS caught_up,
             CASE WHEN t.kind = 'tv' THEN ${sql.unsafe(nextSeasonSql("t.id", "sp"))} END AS next_season,
             CASE WHEN t.kind = 'movie' THEN COALESCE((SELECT MAX(e.watched_on) FROM watch_events e WHERE e.title_id = t.id), ts.watched_on)
                  ELSE stc.last_on END AS last_on
      FROM franchise_titles ft
      JOIN titles t              ON t.id = ft.title_id AND t.deleted_at IS NULL
      LEFT JOIN title_status ts  ON ts.title_id = t.id
      LEFT JOIN show_progress sp ON sp.title_id = t.id
      LEFT JOIN show_touch stc   ON stc.title_id = t.id
    ), franchise_next AS (
      -- The first title not watched in release order (a title with no place last), not one set aside.
      SELECT DISTINCT ON (fm.franchise_id) fm.franchise_id, fm.title_id, fm.name, fm.next_season
      FROM franchise_members fm
      WHERE NOT fm.watched AND NOT fm.set_aside
      ORDER BY fm.franchise_id, fm.release_ordinal NULLS LAST, lower(fm.name), fm.title_id
    ), franchise_rows AS (
      SELECT fp.franchise_id AS id, fp.name, fp.watched_titles AS read, fp.total_titles AS total,
             MAX(fm.last_on) AS last_on, COALESCE(bool_or(fm.caught_up), false) AS caught_up
      FROM franchise_progress fp
      JOIN franchise_members fm ON fm.franchise_id = fp.franchise_id
      GROUP BY fp.franchise_id, fp.name, fp.watched_titles, fp.total_titles
    ), franchise_sections AS (
      SELECT fr.*,
             CASE WHEN fr.read > 0 AND fr.read < fr.total THEN 'middle'
                  WHEN fr.read = fr.total AND fr.total >= 2 THEN CASE WHEN fr.caught_up THEN 'waiting' ELSE 'completed' END
             END AS section
      FROM franchise_rows fr
    ), listed AS (
      -- A row's own follow decides only its next (follow_next has Reading follows alone), and only in the middle
      -- and Waiting; a series' next is series_next's, listed by follow_next's rule (unread, not in hand).
      -- A level rereading counts its pass and names the pass's next (task 5.50).
      SELECT br.section, 'books'::text AS medium, br.kind, br.id, br.name,
             CASE WHEN br.rereading THEN br.pass_read
                  WHEN br.own_section IN ('waiting', 'completed') AND br.kind = 'series' THEN br.main_read ELSE br.read END AS read,
             CASE WHEN br.rereading THEN br.pass_total
                  WHEN br.own_section IN ('waiting', 'completed') AND br.kind = 'series' THEN br.main_total ELSE br.total END AS total,
             CASE WHEN br.section NOT IN ('middle', 'waiting') THEN NULL
                  WHEN br.rereading THEN
                    CASE WHEN pn.book_id IS NOT NULL THEN json_build_object('id', pn.book_id, 'label', pn.title, 'ordinal', NULL) END
                  WHEN br.kind = 'series' THEN
                    -- Its own section, not only its tree's: a series completed with a novella unread names none.
                    CASE WHEN br.own_section IN ('middle', 'waiting') AND br.follow_state = 'reading' AND sn.book_id IS NOT NULL
                              AND (sn.status IS NULL OR sn.status IN ('to_read', 'unlisted')) THEN
                      json_build_object('id', sn.book_id, 'label', sn.title, 'ordinal', NULL) END
                  WHEN nx.book_id IS NOT NULL THEN
                    json_build_object('id', nx.book_id, 'label', nx.title, 'ordinal', NULL)
             END AS next,
             br.parent_kind, br.parent_id, br.last_on, br.subseries,
             br.own_section = 'waiting' AS waiting,
             CASE WHEN br.own_section = 'waiting' THEN br.missing ELSE 0 END AS missing,
             br.rereading
      FROM book_rows_placed br
      LEFT JOIN book_next nx ON nx.kind = br.kind AND nx.entity_id = br.id
      LEFT JOIN series_next sn ON br.kind = 'series' AND sn.series_id = br.id
      LEFT JOIN pass_next pn ON br.rereading AND pn.kind = br.kind AND pn.entity_id = br.id
      UNION ALL
      SELECT rr.section, 'comics', 'run', rr.id, rr.name, rr.read, rr.total, rr.next, NULL, NULL, rr.last_on, 0, false, 0, false
      FROM run_rows rr
      UNION ALL
      SELECT tr.section, 'comics', 'track', tr.id, tr.name, tr.read, tr.total, NULL, NULL, NULL, tr.last_on, 0, false, 0, false
      FROM track_rows tr
      UNION ALL
      SELECT sr.section, 'watch', 'show', sr.id, sr.name, sr.read, sr.total, sr.next, NULL, NULL, sr.last_on, 0,
             sr.section = 'waiting', 0, false
      FROM show_rows sr
      UNION ALL
      SELECT fs.section, 'watch', 'franchise', fs.id, fs.name, fs.read, fs.total,
             CASE WHEN fs.section = 'middle' AND fn.title_id IS NOT NULL THEN
               json_build_object('id', fn.title_id,
                                 'label', CASE WHEN fn.next_season IS NOT NULL THEN fn.name || ' S' || fn.next_season ELSE fn.name END,
                                 'ordinal', NULL) END,
             NULL, NULL, fs.last_on, 0, fs.section = 'waiting', 0, false
      FROM franchise_sections fs
      LEFT JOIN franchise_next fn ON fn.franchise_id = fs.id
      WHERE fs.section IS NOT NULL
    )
    SELECT l.section, l.medium, l.kind, l.id, l.name, l.read, l.total, l.next,
           l.parent_kind AS "parentKind", l.parent_id AS "parentId",
           l.last_on::text AS "lastOn",
           CASE WHEN l.section = 'completed' THEN to_char(l.last_on, 'YYYY-MM') END AS "finishedMonth",
           l.subseries, COALESCE(l.waiting, false) AS waiting, l.missing::int AS missing,
           COALESCE(l.rereading, false) AS rereading
    FROM listed l
    ORDER BY ${sql.unsafe(order)}
  `;
  const out: ProgressRows = { middle: [], onHold: [], waiting: [], completed: [] };
  for (const { section, ...row } of rows) out[section === "on_hold" ? "onHold" : section].push(row);
  return out;
}

/**
 * Which of these titles you track, and where each stands (task 8.2, TASK-184): a live `titles` row is
 * tracked, so Search shows *Open*, not *Add*. A film's status is its `title_status` row's (NULL while it
 * has none); a show's is its `show_progress` state, derived from its seasons (2.20). A removed title
 * (hard rule 4) is not tracked and is left out.
 */
export async function trackedTitles(ids: string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  const rows = await sql<{ id: string; status: string | null }[]>`
    SELECT t.id, CASE WHEN t.kind = 'movie' THEN ts.status ELSE sp.state END AS status
    FROM titles t
    LEFT JOIN title_status ts  ON ts.title_id = t.id
    LEFT JOIN show_progress sp ON sp.title_id = t.id
    WHERE t.deleted_at IS NULL AND t.id = ANY(${ids}::text[])
  `;
  return new Map(rows.map((r) => [r.id, r.status]));
}
