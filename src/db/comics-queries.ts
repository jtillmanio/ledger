// The comics reads: the runs, their issues, the reading queue and what adding issues looks up (6.80, D-282).
import { sql } from "./index";
import type { ProgressPiece } from "./progress-queries";
import type { WithTotal } from "./query-parts";
import { readWhen, runSpan, type Precision } from "@/lib/format";
import { FRESH_DAYS } from "@/lib/metron";

/** The counts are cast to int in each query: a COUNT is a bigint, which postgres.js answers as text. */
export type RunRow = {
  id: string; title: string;
  // From the run_credit_line view: derived from issue credits, never typed.
  writers: string | null;
  // From the run_span view, never from runs: see etl/views.sql.
  series_issues: string | null; start_year: number | null; end_year: number | null;
  dated_issues: number;
  tier: number | null; why: string | null; tracks: string[];
  total_issues: number; read_issues: number; pct: number;
  state: "empty" | "unread" | "reading" | "read";
  readiness: "blocked" | "ready_hard" | "ready_all";
  hard_left: number; soft_left: number;
  /** Its place in the Up next queue (task 1.10), or null when it isn't queued. */
  queued_ordinal: number | null;
};

export async function listRuns(userId: string, track?: string): Promise<RunRow[]> {
  return sql<RunRow[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why,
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
           rs.dated_issues::int AS dated_issues, r.tier, r.why,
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
           rs.dated_issues::int AS dated_issues, r.tier, r.why, '{}'::text[] AS tracks,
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
  return sql<(RunRow & { next_label: string; next_ordinal: number })[]>`
    SELECT r.id, r.title, cl.writers, rs.series_issues, rs.start_year, rs.end_year,
           rs.dated_issues::int AS dated_issues, r.tier, r.why, '{}'::text[] AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state,
           'ready_all' AS readiness, 0 AS hard_left, 0 AS soft_left, NULL::int AS queued_ordinal,
           nx.label AS next_label, nx.ordinal AS next_ordinal
    FROM runs r
    JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_span     rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    JOIN LATERAL (
      SELECT i.label,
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
  next_label: string; next_ordinal: number;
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
           rs.dated_issues::int AS dated_issues, r.tier, r.why, '{}'::text[] AS tracks,
           rp.total_issues::int AS total_issues, rp.read_issues::int AS read_issues, rp.pct, rp.state,
           'ready_all' AS readiness, 0 AS hard_left, 0 AS soft_left, NULL::int AS queued_ordinal,
           nx.label AS next_label, nx.ordinal AS next_ordinal,
           lr.completed_at AS last_read_at, COALESCE(lr.completed_at_precision, 'none') AS last_read_precision
    FROM runs r
    JOIN run_progress rp ON rp.run_id = r.id AND rp.user_id = ${userId}
    JOIN run_span     rs ON rs.run_id = r.id
    JOIN run_credit_line cl ON cl.run_id = r.id
    JOIN LATERAL (
      SELECT i.label,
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
    SELECT r.id, r.title, r.tier, r.why, r.why_source, r.notes, r.placeholder,
           cl.writers, cl.artists, cl.credited_issues::int AS credited_issues, cl.issue_count::int AS distinct_issues,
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

/**
 * Whether Add issues can add to `runId`: not soft-deleted and not a placeholder, as the insert
 * requires. Comics Add never lands on any other run (1.19).
 */
export async function liveRun(runId: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM runs WHERE id = ${runId} AND deleted_at IS NULL AND NOT placeholder`;
  return rows.length > 0;
}

/** Whether `/comics/[runId]` has a run to draw: not soft-deleted. A placeholder counts, as its page is drawn (`liveRun` is Add's question). */
export async function runExists(runId: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM runs WHERE id = ${runId} AND deleted_at IS NULL`;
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

/**
 * Comics' rows on `/progress`, its runs and its tracks, as a piece of that page's one statement (task 5.12; 6.82).
 * Comics need no follow: a run part-read (`run_progress`'s `reading`, 1.9's In flight) or a track with some
 * of its issues read is in the middle; every issue read is completed. Placeholders are on no tab. A row's last day is
 * its latest `issue_progress.completed_at`, as its Eastern day. `progressRows` puts this in.
 */
export function comicsProgress(userId: string): ProgressPiece {
  return {
    parts: sql`run_rows AS (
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
    )`,
    rows: sql`
      SELECT rr.section, 'comics', 'run', rr.id, rr.name, rr.read, rr.total, rr.next, NULL, NULL, rr.last_on, 0, false, 0, false
      FROM run_rows rr
      UNION ALL
      SELECT tr.section, 'comics', 'track', tr.id, tr.name, tr.read, tr.total, NULL, NULL, NULL, tr.last_on, 0, false, 0, false
      FROM track_rows tr`,
  };
}

/** The volume map's size for Settings' *N rules · M series* (task 2.0): derived, never stored. */
export async function volumeMapCounts(): Promise<{ rules: number; series: number }> {
  const [row] = await sql<{ rules: number; series: number }[]>`
    SELECT count(*)::int AS rules, count(DISTINCT series)::int AS series FROM volume_rules`;
  return row;
}
