-- views.sql — everything your spreadsheet computed in formula columns.
-- Nothing here is stored; it is derived on read. Re-run after any schema change.

-- A placement that counts: neither the placement nor its issue is soft-deleted
-- (task 0.4, R3-06). Every view that reads run_issues reads this instead, so the
-- rule is written once. A soft-deleted placement keeps its issue_progress row;
-- it just stops being counted, and restoring it brings the read mark back.
-- id is the placement, what issue_progress.placement_id points at (task 0.8a).
-- It is last so CREATE OR REPLACE can still apply over the older column list.
CREATE OR REPLACE VIEW live_run_issues AS
SELECT ri.run_id, ri.sequence, ri.issue_id, ri.type, ri.notes, ri.era_id, ri.id
FROM run_issues ri
JOIN issues i ON i.id = ri.issue_id AND i.deleted_at IS NULL
WHERE ri.deleted_at IS NULL;

-- Per-run, per-user completion. Replaces RUNS!Completed / Left / % Done / Status.
-- Counts this run's own placements: an issue read in another run is unread here
-- (data model 2.14, task 0.8a). run_issues is UNIQUE (run_id, issue_id), so
-- placements and distinct issues are the same number and this agrees with
-- run_credit_line.issue_count (D-R2-1).
CREATE OR REPLACE VIEW run_progress AS
SELECT
  u.id                                                   AS user_id,
  r.id                                                   AS run_id,
  COUNT(ri.issue_id)                                     AS total_issues,
  COUNT(p.placement_id)                                  AS read_issues,
  CASE WHEN COUNT(ri.issue_id) = 0 THEN 0
       ELSE COUNT(p.placement_id)::float8 / COUNT(ri.issue_id) END AS pct,
  CASE WHEN COUNT(ri.issue_id) = 0          THEN 'empty'
       WHEN COUNT(p.placement_id) = 0       THEN 'unread'
       WHEN COUNT(p.placement_id) = COUNT(ri.issue_id) THEN 'read'
       ELSE 'reading' END                                AS state
FROM runs r
CROSS JOIN users u
LEFT JOIN live_run_issues ri     ON ri.run_id = r.id
LEFT JOIN issue_progress p  ON p.placement_id = ri.id AND p.user_id = u.id
WHERE r.deleted_at IS NULL
GROUP BY u.id, r.id;

-- What a run spans: its series-and-issues text and its publication years.
-- Replaces RUNS!Series (and Issues), Start Year and End Year, which were typed
-- by hand and drifted from the reading order (212 of 259 runs disagreed).
--
-- series_issues groups issues by series and volume, in the order each series
-- first appears in the reading order, and collapses consecutive integer issue
-- numbers into ranges:  "Avengers (1998) #0-24, 28-56; Thunderbolts (1997) #0-45".
-- Point issues (#605.1) follow their series' ranges. A label that does not
-- end in a plain issue number ("Dark Reign: The Cabal", "Marvel Graphic Novel
-- (1982) #27 - Emperor Doom") is listed verbatim at its own position.
--
-- start_year / end_year come from the earliest and latest cover date among the
-- run's issues — the publication span, not reading order, so a prologue
-- published later can't make a span run backwards. Undated issues are skipped;
-- dated_issues < issue_count means the span may be incomplete.
CREATE OR REPLACE VIEW run_span AS
-- Each label is parsed once and every later step reads the step before it,
-- never parsed twice: an inlined CTE is re-evaluated at every reference, and the
-- regex is what costs (task 0.9). The regex sits in a LATERAL with OFFSET 0 so
-- it runs on the run's own placements; as a plain column, the filter on it
-- references issues alone and Postgres pushed it onto a scan of every issue.
-- run_id is in every partition and grouping key, so a run filter reaches
-- run_issues. island is the gaps-and-islands key over integer issue numbers.
WITH parsed AS NOT MATERIALIZED (
  SELECT ri.run_id, ri.sequence, i.label, i.cover_date, x.m
  FROM live_run_issues ri
  JOIN issues i ON i.id = ri.issue_id
  CROSS JOIN LATERAL (
    SELECT regexp_match(i.label, '^(.+?)\s*#\s*(-?[0-9]+(\.[0-9]+)?)\s*$') AS m OFFSET 0
  ) x
),
keyed AS NOT MATERIALIZED (
  SELECT run_id, sequence,
         m IS NOT NULL                                   AS numbered,
         CASE WHEN m IS NULL THEN label ELSE btrim(m[1]) END AS grp,
         m[2]::numeric                                   AS num,
         m IS NOT NULL AND m[3] IS NULL                  AS is_integer
  FROM parsed
),
placed AS NOT MATERIALIZED (
  SELECT run_id, numbered, grp, num, is_integer,
         MIN(sequence) OVER (PARTITION BY run_id, numbered, grp) AS first_seq,
         CASE WHEN is_integer THEN
           num - DENSE_RANK() OVER (PARTITION BY run_id, numbered, grp, is_integer ORDER BY num)
         END AS island
  FROM keyed
),
pieces AS NOT MATERIALIZED (
  SELECT run_id, numbered, grp, first_seq,
         CASE WHEN NOT numbered THEN 0 WHEN is_integer THEN 0 ELSE 1 END AS kind,
         MIN(num) AS lo,
         CASE WHEN NOT numbered THEN NULL
              WHEN NOT is_integer OR MIN(num) = MAX(num) THEN MIN(num)::text
              ELSE MIN(num)::text || '-' || MAX(num)::text END AS txt
  FROM placed
  GROUP BY run_id, numbered, grp, first_seq, is_integer,
           -- a point issue by its text, as the label wrote it: #605.1 and
           -- #605.10 are equal numbers but two issues, and both are listed
           CASE WHEN is_integer THEN island::text ELSE num::text END
),
groups AS NOT MATERIALIZED (
  SELECT run_id, first_seq,
         CASE WHEN numbered THEN grp || ' #' || string_agg(txt, ', ' ORDER BY kind, lo, txt)
              ELSE grp END AS txt
  FROM pieces
  GROUP BY run_id, numbered, grp, first_seq
)
SELECT
  r.id                                                        AS run_id,
  COALESCE(c.issue_count, 0)                                  AS issue_count,
  s.series_issues,
  COALESCE(c.dated_issues, 0)                                 AS dated_issues,
  c.first_cover_date,
  c.last_cover_date,
  EXTRACT(YEAR FROM c.first_cover_date)::int                  AS start_year,
  EXTRACT(YEAR FROM c.last_cover_date)::int                   AS end_year
FROM runs r
LEFT JOIN (
  SELECT ri.run_id, COUNT(*) AS issue_count, COUNT(i.cover_date) AS dated_issues,
         MIN(i.cover_date) AS first_cover_date, MAX(i.cover_date) AS last_cover_date
  FROM live_run_issues ri JOIN issues i ON i.id = ri.issue_id
  GROUP BY ri.run_id
) c ON c.run_id = r.id
LEFT JOIN (
  SELECT run_id, string_agg(txt, '; ' ORDER BY first_seq, txt) AS series_issues
  FROM groups GROUP BY run_id
) s ON s.run_id = r.id
WHERE r.deleted_at IS NULL;

-- Direct-prereq readiness. Replaces RUNS!Readiness / Hard Left / Soft Left / Unlocks.
-- A prerequisite is finished when its own placements are read: reading the same
-- issues inside some other run does not finish it (data model 2.14).
CREATE OR REPLACE VIEW run_readiness AS
SELECT
  rp.user_id,
  rp.run_id,
  COUNT(*) FILTER (WHERE pr.type = 'hard')                      AS hard_total,
  COUNT(*) FILTER (WHERE pr.type = 'hard' AND pp.pct >= 1.0)    AS hard_done,
  COUNT(*) FILTER (WHERE pr.type = 'soft')                      AS soft_total,
  COUNT(*) FILTER (WHERE pr.type = 'soft' AND pp.pct >= 1.0)    AS soft_done,
  CASE
    WHEN COUNT(*) FILTER (WHERE pr.type = 'hard' AND COALESCE(pp.pct, 0) < 1.0) > 0
      THEN 'blocked'
    WHEN COUNT(*) FILTER (WHERE pr.type = 'soft' AND COALESCE(pp.pct, 0) < 1.0) > 0
      THEN 'ready_hard'
    ELSE 'ready_all'
  END                                                           AS readiness
FROM run_progress rp
LEFT JOIN prereqs pr      ON pr.run_id = rp.run_id
                         AND EXISTS (SELECT 1 FROM runs pr_r
                                     WHERE pr_r.id = pr.prereq_run_id AND pr_r.deleted_at IS NULL)
LEFT JOIN run_progress pp ON pp.run_id = pr.prereq_run_id AND pp.user_id = rp.user_id
GROUP BY rp.user_id, rp.run_id;

-- The five run states the UI draws (DIAGRAMS §4, design §11): blocked,
-- ready_hard, ready_all, reading, read. run_readiness only knows about
-- prerequisites, so a run you have started is still 'blocked' there; the badge
-- must say 'reading' and suppress the prerequisite badge, so progress wins
-- over readiness. Amber is for blocked only: ready_hard (hard prereqs met, a
-- soft one unread) is reachable and is drawn as an outlined green badge.
-- hard_left / soft_left are direct prerequisites still under 100%; the
-- "N runs first" count is the transitive closure and comes from run_ancestors
-- (task 2.6). finished_at is the latest dated completion of this run's own
-- placements, for "read · Sep 2026"; NULL when every read is undated.
-- started_at is the earliest (task 1.17, data model 2.18), for the run's span
-- (*Started Mar 2026*, *Mar–Sep 2026*): derived, never stored. MIN skips the
-- NULLs, so an undated ('none') read counts toward neither, and a run with no
-- dated read has no start. Unlike finished_at it is there while unread remain.
CREATE OR REPLACE VIEW run_state AS
SELECT
  rr.user_id,
  rr.run_id,
  CASE
    WHEN rp.state = 'read'    THEN 'read'
    WHEN rp.state = 'reading' THEN 'reading'
    WHEN rr.readiness = 'blocked'    THEN 'blocked'
    WHEN rr.readiness = 'ready_hard' THEN 'ready_hard'
    ELSE 'ready_all'
  END                                  AS state,
  rr.hard_total - rr.hard_done         AS hard_left,
  rr.soft_total - rr.soft_done         AS soft_left,
  rp.read_issues,
  rp.total_issues,
  CASE WHEN rp.state = 'read' THEN fin.last_read_at END AS finished_at,
  fin.first_read_at                    AS started_at
FROM run_readiness rr
JOIN run_progress rp ON rp.user_id = rr.user_id AND rp.run_id = rr.run_id
LEFT JOIN LATERAL (
  SELECT MAX(p.completed_at) AS last_read_at, MIN(p.completed_at) AS first_read_at
  FROM live_run_issues ri
  JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = rr.user_id
  WHERE ri.run_id = rr.run_id
) fin ON true;

-- Read state drawn as run-length segments, for the telescope's run rail. A
-- single fill from the top misreports a range mark or a skipped optional, so
-- every maximal stretch of consecutive placements with the same read state is
-- one row: is_read true is a green segment, false is the gap between. Ordinals
-- are 1-based positions in the run (the "42" in "42 / 381"), not issue numbers,
-- so a run with a gap in `sequence` still lays out contiguously.
-- "Read" means this placement is read, matching run_progress (task 0.8a). The
-- grey dashed "read in another run" layer is drawn from issue_read_runs by the
-- telescope (task 2.5), not by this view.
CREATE OR REPLACE VIEW run_read_segments AS
WITH placed AS (
  SELECT
    u.id AS user_id,
    ri.run_id,
    ROW_NUMBER() OVER (PARTITION BY u.id, ri.run_id ORDER BY ri.sequence) AS ordinal,
    (p.placement_id IS NOT NULL) AS is_read
  FROM live_run_issues ri
  JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL
  CROSS JOIN users u
  LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = u.id
), islands AS (
  SELECT *,
    ordinal - ROW_NUMBER() OVER (PARTITION BY user_id, run_id, is_read ORDER BY ordinal) AS grp
  FROM placed
)
SELECT
  user_id,
  run_id,
  is_read,
  MIN(ordinal)::int AS from_ordinal,
  MAX(ordinal)::int AS to_ordinal,
  COUNT(*)::int     AS len
FROM islands
GROUP BY user_id, run_id, is_read, grp;

-- Transitive closure: every run that must come before a given run, at any depth.
-- This is the CLOSURE tab you abandoned in Sheets.
--
-- UNION, not UNION ALL, and no path array (R2-01). A path array makes the walk
-- enumerate every simple path, which is exponential on the real graph's 100-run
-- cyclic component; UNION dedupes on (run_id, type, depth) so the walk is bounded
-- by nodes x 2 types x cap and still terminates on a cycle. The cap is 48 (D-6).
-- A run is never its own ancestor (R2-04), even when it sits in a cycle.
CREATE OR REPLACE FUNCTION run_ancestors(target text)
RETURNS TABLE (run_id text, type text, depth int) AS $$
  WITH RECURSIVE walk(run_id, type, depth) AS (
    SELECT p.prereq_run_id, p.type, 1
    FROM prereqs p
    JOIN runs pr ON pr.id = p.prereq_run_id AND pr.deleted_at IS NULL
    WHERE p.run_id = target
    UNION
    SELECT p.prereq_run_id,
           CASE WHEN w.type = 'hard' AND p.type = 'hard' THEN 'hard' ELSE 'soft' END,
           w.depth + 1
    FROM prereqs p
    JOIN walk w ON p.run_id = w.run_id
    JOIN runs pr ON pr.id = p.prereq_run_id AND pr.deleted_at IS NULL
    WHERE w.depth < 48
  )
  SELECT w.run_id, MIN(w.type) AS type, MIN(w.depth)::int AS depth
  FROM walk w
  WHERE w.run_id <> target
  GROUP BY w.run_id;
$$ LANGUAGE sql STABLE;

-- Events point at runs; track associations are derived through run_tracks.
-- Replaces the old event_tracks table.
CREATE OR REPLACE VIEW event_tracks AS
SELECT DISTINCT er.event_id, rt.track_id
FROM event_runs er
JOIN runs r ON r.id = er.run_id AND r.deleted_at IS NULL
JOIN run_tracks rt ON rt.run_id = er.run_id;

-- Distinct issues and distinct read issues per user, per track and per block.
-- A crossover issue placed in three runs of one track counts once, which is
-- why these don't SUM run_progress. An issue is read in a scope when any of its
-- placements inside that scope is read; a read in a run outside it does not
-- count (data model 2.14).
CREATE OR REPLACE VIEW track_issue_counts AS
SELECT u.id AS user_id, rt.track_id,
       COUNT(DISTINCT ri.issue_id)                                           AS total_issues,
       COUNT(DISTINCT ri.issue_id) FILTER (WHERE p.placement_id IS NOT NULL) AS read_issues
FROM run_tracks rt
JOIN runs r         ON r.id = rt.run_id AND NOT r.placeholder AND r.deleted_at IS NULL
JOIN live_run_issues ri  ON ri.run_id = r.id
CROSS JOIN users u
LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = u.id
GROUP BY u.id, rt.track_id;

CREATE OR REPLACE VIEW block_issue_counts AS
SELECT u.id AS user_id, r.block_id,
       COUNT(DISTINCT ri.issue_id)                                           AS total_issues,
       COUNT(DISTINCT ri.issue_id) FILTER (WHERE p.placement_id IS NOT NULL) AS read_issues
FROM runs r
JOIN live_run_issues ri  ON ri.run_id = r.id
CROSS JOIN users u
LEFT JOIN issue_progress p ON p.placement_id = ri.id AND p.user_id = u.id
WHERE NOT r.placeholder AND r.deleted_at IS NULL AND r.block_id IS NOT NULL
GROUP BY u.id, r.block_id;

-- "You've read this before": per user and issue, the runs in which a live
-- placement of it is read, earliest read first. A hint for the spine (0.8b) and
-- the telescope (2.5); it never checks a box (data model 2.14).
-- first_read_at ignores undated reads (precision 'none') and is NULL when every
-- read is undated; first_read_precision is that read's precision, 'none' when
-- first_read_at is NULL, so the range sheet's *Original dates* can copy it (S-15).
-- run_ids needs no DISTINCT: a run places an issue at most once (D-19).
CREATE OR REPLACE VIEW issue_read_runs AS
SELECT
  p.user_id,
  ri.issue_id,
  array_agg(ri.run_id ORDER BY p.completed_at NULLS LAST, ri.run_id)    AS run_ids,
  MIN(p.completed_at) FILTER (WHERE p.completed_at_precision <> 'none') AS first_read_at,
  COALESCE(
    (array_agg(p.completed_at_precision
               ORDER BY p.completed_at, p.completed_at_precision DESC)
       FILTER (WHERE p.completed_at_precision <> 'none'))[1],
    'none')                                                             AS first_read_precision
FROM issue_progress p
JOIN live_run_issues ri ON ri.id = p.placement_id
JOIN runs r             ON r.id = ri.run_id AND r.deleted_at IS NULL
GROUP BY p.user_id, ri.issue_id;

-- Per-track rollup. Replaces the TRACKS tab.
CREATE OR REPLACE VIEW track_progress AS
SELECT
  rp.user_id,
  t.id                                                  AS track_id,
  t.name                                                AS track_name,
  COUNT(DISTINCT r.id)                                  AS total_runs,
  COUNT(DISTINCT r.id) FILTER (WHERE rp.state = 'read') AS runs_read,
  COALESCE(MAX(tc.total_issues), 0)                     AS total_issues,
  COALESCE(MAX(tc.read_issues), 0)                      AS read_issues,
  COUNT(DISTINCT r.id) FILTER (
    WHERE rd.readiness = 'ready_all' AND rp.state = 'unread'
  )                                                     AS ready_now
FROM tracks t
JOIN run_tracks rt    ON rt.track_id = t.id
JOIN runs r           ON r.id = rt.run_id AND NOT r.placeholder AND r.deleted_at IS NULL
JOIN run_progress rp  ON rp.run_id = r.id
JOIN run_readiness rd ON rd.run_id = r.id AND rd.user_id = rp.user_id
LEFT JOIN track_issue_counts tc ON tc.track_id = t.id AND tc.user_id = rp.user_id
GROUP BY rp.user_id, t.id, t.name;

-- Where a run sits: "run 3 of 5 in block 2 of 7". User-independent, so the
-- dashboard joins it once and gets both ordinals in a single row. Runs with no
-- block are absent — LEFT JOIN and render nothing when the row is missing.
-- Ties on sequence (the sheet has a few) break on run id, so an ordinal is
-- stable between queries rather than shuffling.
CREATE OR REPLACE VIEW block_position AS
SELECT
  run_id, block_id, track_id, block_number, block_name,
  run_ordinal, block_runs, block_ordinal,
  MAX(block_ordinal) OVER (PARTITION BY track_id) AS track_blocks
FROM (
  SELECT
    r.id        AS run_id,
    b.id        AS block_id,
    b.track_id,
    b.number    AS block_number,
    b.name      AS block_name,
    ROW_NUMBER() OVER (PARTITION BY b.id ORDER BY r.sequence NULLS LAST, r.id) AS run_ordinal,
    COUNT(*)     OVER (PARTITION BY b.id)                                      AS block_runs,
    DENSE_RANK() OVER (PARTITION BY b.track_id ORDER BY b.number)              AS block_ordinal
  FROM runs r
  JOIN blocks b ON b.id = r.block_id
  WHERE NOT r.placeholder AND r.deleted_at IS NULL
) x;

-- Per-block rollup, same column shape as track_progress so the dashboard can
-- treat the two interchangeably.
CREATE OR REPLACE VIEW block_progress AS
SELECT
  rp.user_id,
  b.id                                                  AS block_id,
  b.track_id,
  b.number                                              AS block_number,
  b.name                                                AS block_name,
  COUNT(DISTINCT r.id)                                  AS total_runs,
  COUNT(DISTINCT r.id) FILTER (WHERE rp.state = 'read') AS runs_read,
  COALESCE(MAX(bc.total_issues), 0)                     AS total_issues,
  COALESCE(MAX(bc.read_issues), 0)                      AS read_issues,
  CASE WHEN COALESCE(MAX(bc.total_issues), 0) = 0 THEN 0
       ELSE MAX(bc.read_issues)::float8 / MAX(bc.total_issues) END AS pct
FROM blocks b
JOIN runs r          ON r.block_id = b.id AND NOT r.placeholder AND r.deleted_at IS NULL
JOIN run_progress rp ON rp.run_id = r.id
LEFT JOIN block_issue_counts bc ON bc.block_id = b.id AND bc.user_id = rp.user_id
GROUP BY rp.user_id, b.id, b.track_id, b.number, b.name;

-- Who made a run, from its issues' credits. Replaces RUNS!Writer and Artists,
-- which are no longer loaded. share is the fraction of the run's issues that
-- carry any credit in that role, so an uncredited issue neither helps nor hurts.
-- placed is NOT MATERIALIZED because it is read twice, and Postgres materializes
-- a CTE read twice: a run filter could not reach it, so every read of
-- run_credit_line built all 87k placed credits and scanned them once per run
-- (task 0.9: the run list spent 5.2 of its 5.8 s there). Inlined, run_id
-- pushes down to run_issues' index.
CREATE OR REPLACE VIEW run_creators AS
WITH placed AS NOT MATERIALIZED (
  SELECT DISTINCT ri.run_id, ic.issue_id, ic.creator_id, ic.role
  FROM live_run_issues ri
  JOIN issue_credits ic ON ic.issue_id = ri.issue_id
),
credited AS (
  SELECT run_id, role, COUNT(DISTINCT issue_id) AS issues
  FROM placed GROUP BY run_id, role
)
SELECT
  p.run_id, p.creator_id, c.name, p.role,
  COUNT(*)                                   AS issues,
  COUNT(*)::float8 / cr.issues               AS share
FROM placed p
JOIN creators c  ON c.id = p.creator_id
JOIN credited cr ON cr.run_id = p.run_id AND cr.role = p.role
GROUP BY p.run_id, p.creator_id, c.name, p.role, cr.issues;

-- A run's credit line: the writers and artists on at least a quarter of its
-- credited issues, most issues first, at most three each. Derived only — there
-- is no hand-typed fallback. credited_issues < issue_count means the line may be
-- incomplete; zero means the run has no credits yet and both lines are null.
-- Ranked once for every run with a window, then joined, rather than a LIMIT 3
-- subquery per row: the run list asked 258 times (task 0.9). The window is
-- partitioned by run, so a single-run read still filters before it ranks.
CREATE OR REPLACE VIEW run_credit_line AS
WITH ranked AS NOT MATERIALIZED (
  SELECT run_id, role, name, issues,
         ROW_NUMBER() OVER (PARTITION BY run_id, role ORDER BY issues DESC, name) AS rn
  FROM run_creators
  WHERE role IN ('writer', 'artist') AND share >= 0.25
)
SELECT
  r.id AS run_id,
  w.names                                                AS writers,
  a.names                                                AS artists,
  COALESCE(ci.credited_issues, 0)                        AS credited_issues,
  COALESCE(ci.issue_count, 0)                            AS issue_count
FROM runs r
LEFT JOIN (
  SELECT run_id, string_agg(name, ', ' ORDER BY issues DESC, name) AS names
  FROM ranked WHERE role = 'writer' AND rn <= 3 GROUP BY run_id
) w ON w.run_id = r.id
LEFT JOIN (
  SELECT run_id, string_agg(name, ', ' ORDER BY issues DESC, name) AS names
  FROM ranked WHERE role = 'artist' AND rn <= 3 GROUP BY run_id
) a ON a.run_id = r.id
LEFT JOIN (
  SELECT ri.run_id,
         COUNT(DISTINCT ri.issue_id)                                        AS issue_count,
         COUNT(DISTINCT ri.issue_id) FILTER (WHERE EXISTS (
           SELECT 1 FROM issue_credits ic WHERE ic.issue_id = ri.issue_id)) AS credited_issues
  FROM live_run_issues ri GROUP BY ri.run_id
) ci ON ci.run_id = r.id
WHERE r.deleted_at IS NULL;

-- Every finished read of a book (task 1.5, D-65): each read_events row, plus a
-- `read` status that has no log row yet (one loaded from the workbook before
-- the log existed), which stands for its single read. A book read twice is two
-- rows, so a reread counts in the year it happened and the first read keeps
-- its year. A read with no date ('none') has a NULL finished_on and is in no year.
-- format is how it was read (task 1.23, D-85): 'audio' is a listen, which is
-- still a read; the status-only row is 'text', as nothing before 1.23 was a listen.
CREATE OR REPLACE VIEW book_reads AS
SELECT e.user_id, e.book_id, e.finished_on, e.finished_on_precision, e.format
FROM read_events e
WHERE e.book_id IS NOT NULL
UNION ALL
SELECT s.user_id, s.book_id, s.finished_on, s.finished_on_precision, 'text'
FROM book_status s
WHERE s.status = 'read'
  AND NOT EXISTS (SELECT 1 FROM read_events e WHERE e.user_id = s.user_id AND e.book_id = s.book_id);

-- Calibre's genres with their hierarchy (task 1.18c, D-98). book_genres keeps
-- each genre as Calibre writes it, a dotted path, and Calibre's genres cascade:
-- a book tagged 'Young Adult.Fantasy.Romantasy' is in 'Young Adult' and
-- 'Young Adult.Fantasy' too, though it is rarely tagged with them. One row per
-- book and level: depth 1 is a top-level genre, and direct is true where the
-- book carries that path itself.
CREATE OR REPLACE VIEW book_genre_tree AS
SELECT g.book_id,
       array_to_string((string_to_array(g.genre, '.'))[1:l.depth], '.') AS genre,
       l.depth,
       bool_or(l.depth = cardinality(string_to_array(g.genre, '.'))) AS direct
FROM book_genres g
JOIN books b ON b.id = g.book_id AND b.deleted_at IS NULL
CROSS JOIN LATERAL generate_series(1, cardinality(string_to_array(g.genre, '.'))) AS l(depth)
GROUP BY g.book_id, array_to_string((string_to_array(g.genre, '.'))[1:l.depth], '.'), l.depth;

-- A book's genres as every reader takes them (task 4.5, D-98): book_genre_tree's
-- rows, Calibre's alone since the workbook's one genre column was dropped
-- (TASK-089), so a book Calibre gives no genre has no row. One row per book,
-- genre and level whatever its case, spelled the capitalised way under "C" (byte order, on any
-- database's collation, as plan_suggestions did): a book tagged 'Horror' and
-- 'horror.Cosmic' is in 'Horror' once. `name` is a path's last segment, what a
-- Library row shows ('Romantasy'): split here, never in the app.
CREATE OR REPLACE VIEW book_genre_levels AS
SELECT g.book_id, min(g.genre COLLATE "C") AS genre, g.depth, bool_or(g.direct) AS direct,
       (string_to_array(min(g.genre COLLATE "C"), '.'))[g.depth] AS name
FROM book_genre_tree g
GROUP BY g.book_id, lower(g.genre), g.depth;

-- Reads per year per genre. Replaces the Read 20XX tabs. The year is derived
-- from the finish date (D-21): a year-only finish is its July 1st, 'approximate',
-- so it lands in its year; an undated read is in no year, and Top books'
-- *No year* entry lists it instead (D-122). `books` counts reads: a book read in 2019
-- and again in 2026 is one in each. `listened` is how many of those reads were
-- listens (task 1.23, D-85): `books` still includes them, as a listen is a read.
-- The genre is each top-level genre of book_genre_levels (task 4.5, D-98): a
-- read counts once under each, so a year's genres can sum past its reads
-- (Top books' year switcher counts reads, not this); a book with none is under NULL. One
-- spelling whatever the case across books (folded under the database's own
-- collation, as book_genre_levels' genre is "C" and lower() under "C" folds
-- ASCII only); the column keeps the database's collation, which CREATE OR
-- REPLACE can't change.
CREATE OR REPLACE VIEW books_by_year AS
SELECT r.user_id, extract(year FROM r.finished_on)::int AS year, min(g.genre) COLLATE "default" AS genre,
       COUNT(*) AS books, SUM(b.word_count) AS words,
       COUNT(*) FILTER (WHERE r.format = 'audio') AS listened
FROM book_reads r JOIN books b ON b.id = r.book_id
LEFT JOIN book_genre_levels g ON g.book_id = b.id AND g.depth = 1
WHERE r.finished_on IS NOT NULL AND b.deleted_at IS NULL
GROUP BY r.user_id, extract(year FROM r.finished_on)::int, lower(g.genre COLLATE "default");

-- A plan row's period, read (task 1.7, D-37, D-38): '2027-Q1' is year 2027,
-- quarter 1, level 'quarter'; '2027' is year 2027 with no quarter, level 'year';
-- 'on_deck' has neither, level 'on_deck'. The year is never stored beside the
-- period, so the two can't disagree; nothing in the app parses a period.
-- ordinal is the place in a quarter or in On deck (1…N; task 5.33, D-210) and
-- NULL in a bare year.
-- reread is a planned reread (task 5.26): a Read book planned to be read again.
CREATE OR REPLACE VIEW plan_period AS
SELECT p.user_id, p.book_id, p.period,
       CASE WHEN p.period = 'on_deck' THEN NULL ELSE left(p.period, 4)::int END AS year,
       CASE WHEN p.period ~ '-Q' THEN right(p.period, 1)::int END              AS quarter,
       CASE WHEN p.period = 'on_deck' THEN 'on_deck'
            WHEN p.period ~ '-Q'       THEN 'quarter'
            ELSE 'year' END                                                  AS level,
       p.ordinal, p.reread
FROM reading_plan p
JOIN books b ON b.id = p.book_id AND b.deleted_at IS NULL;

-- The level each to_read book sits at (task 1.7, D-37): a quarter, a year, On
-- deck, or Someday, which is a to_read book with no plan row and is never
-- stored. One row per book: with several plan rows it takes the earliest,
-- quarters and years by date (a quarter before its own bare year), then On deck.
CREATE OR REPLACE VIEW to_read_level AS
SELECT s.user_id, s.book_id,
       COALESCE(pp.level, 'someday') AS level,
       pp.period, pp.year, pp.quarter, pp.ordinal
FROM book_status s
JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL
LEFT JOIN LATERAL (
  SELECT pp.* FROM plan_period pp
  WHERE pp.user_id = s.user_id AND pp.book_id = s.book_id
  ORDER BY pp.level = 'on_deck', pp.year, pp.quarter NULLS LAST
  LIMIT 1
) pp ON true
WHERE s.status = 'to_read';

-- Where each book a level lists sits (task 5.39, D-218 amending D-206): every
-- to_read_level row, reread false, and each Read book's planned reread On deck,
-- reread true, in On deck's rank beside the To read books. A reread is a Read
-- book's row, so to_read_level, which reads only to_read, never has it; the
-- readers that list On deck (the dashboard's, the Library's plan order, the
-- planning sheet's On deck group) read this instead. A reread planned in a
-- year or a quarter is not here: Up next reads those from plan_period (5.32).
CREATE OR REPLACE VIEW listed_level AS
SELECT l.user_id, l.book_id, l.level, l.period, l.year, l.quarter, l.ordinal, false AS reread
FROM to_read_level l
UNION ALL
SELECT pp.user_id, pp.book_id, pp.level, pp.period, pp.year, pp.quarter, pp.ordinal, true
FROM plan_period pp
JOIN book_status s ON s.user_id = pp.user_id AND s.book_id = pp.book_id AND s.status = 'read'
WHERE pp.level = 'on_deck' AND pp.reread;

-- Where you are in each book in progress (task 1.9b, TASK-167): its position, a
-- whole percent stored on book_status, and the words left, derived here and never
-- stored: the word count's share still to read, rounded. NULL with no position or
-- no word count. Reading and Listening alike (one percent for both, owner at the
-- plan gate); a position a DNF or Parked book keeps is not in progress, so not here.
CREATE OR REPLACE VIEW book_position AS
SELECT s.user_id, s.book_id, s.position_percent,
       round(b.word_count * (100 - s.position_percent) / 100.0)::int AS words_left
FROM book_status s
JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL
WHERE s.status IN ('reading', 'listening');

-- The plan rows whose read is finished, of a book you are now reading again
-- (code audit DBW-1, VIEW-2; D-280). Such a row says where the book was planned
-- and read (D-206), as a Read book's does, so it stays where it is: the
-- quarter's close doesn't carry it, and the words below count it as read, the
-- new read beside it. One row per plan row, only while the book is Reading or
-- Listening: a Read book's own row already reads as finished, and one set back to
-- To read waits to be read again where it is planned.
-- A row is finished once a logged read ends on or after the first day of its
-- quarter (or bare year); an earlier read is an older one, and the row is the one
-- in hand's. A read with no date, or in the row's own year with only the year
-- known (its July 1st, approximate), doesn't say which it is. Then the start of
-- the read in hand decides: begun once the period was over, the row is finished;
-- begun before that, or unknown, it is the row being read. A planned reread's
-- row is never finished (the read that finishes it takes it out, 5.26), and On
-- deck is no period. Interval arithmetic, not make_date: the period CHECK admits
-- year 0000.
CREATE OR REPLACE VIEW plan_finished AS
SELECT pp.user_id, pp.book_id, pp.period
FROM plan_period pp
JOIN book_status s ON s.user_id = pp.user_id AND s.book_id = pp.book_id AND s.status IN ('reading', 'listening')
CROSS JOIN LATERAL (
  SELECT (date '2000-01-01' + make_interval(years => pp.year - 2000, months => 3 * (COALESCE(pp.quarter, 1) - 1)))::date AS starts,
         CASE WHEN pp.quarter IS NULL THEN interval '1 year' ELSE interval '3 months' END AS lasts
) t
WHERE pp.level <> 'on_deck' AND NOT pp.reread
  AND EXISTS (
    SELECT 1 FROM book_reads r
    WHERE r.user_id = pp.user_id AND r.book_id = pp.book_id
      AND CASE WHEN r.finished_on IS NULL
                 OR pp.quarter IS NOT NULL AND r.finished_on_precision = 'approximate'
                    AND to_char(r.finished_on, 'MM-DD') = '07-01' AND extract(year FROM r.finished_on) = pp.year
               THEN s.started_on >= (t.starts + t.lasts)::date
               ELSE r.finished_on >= t.starts END);

-- Each planned book that counts against capacity, and its words (task 2.1,
-- F-21, D-37, D-115). A book counts once, at its earliest dated period by
-- to_read_level's rule (a quarter before its own bare year, an earlier year
-- before a later one); On deck and Someday count against nothing. It counts
-- while it is to read or reading, and once read, unless every read of it was a
-- listen: a listen, or one in progress, runs beside the year's reading, never
-- against its word budget (D-112); a DNF or Unlisted book doesn't count.
-- words is the stated count, or a stored estimate (trusted whatever its page
-- count: the owner, 2026-11-04); else page_count x your
-- words_per_page (the column default, 275, with no settings row), estimated;
-- else NULL with word_source NULL, unknown: counted as a book, never as 0
-- words. Under 50 pages is a picture-book edition's count, not the book's
-- (D-94), so it is unknown too. The earliest period is a NOT EXISTS, not a
-- DISTINCT ON, so a read for one year filters by it before plan_capacity
-- aggregates.
-- A planned reread (task 5.26, reread) is a read still to come: while the book
-- is Read it counts as to read (status 'to_read', so it takes room and is
-- left to read), and once started again as Reading; the read that finishes it
-- takes its row out. Its earliest period is found among reread rows alone, and
-- a done row's among done rows, so a book read in one quarter and planned again
-- in another counts in each, once. While you read a book again, the row of a read
-- already finished (plan_finished) still counts as read, by a Read book's rule.
CREATE OR REPLACE VIEW plan_book_words AS
SELECT pp.user_id, pp.book_id, pp.period, pp.year, pp.quarter,
       CASE WHEN pp.reread AND e.status = 'read' THEN 'to_read' ELSE e.status END AS status,
       CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source
            WHEN b.page_count >= 50 THEN 'estimated' END                      AS word_source,
       COALESCE(b.word_count,
                CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END) AS words,
       pp.reread
FROM plan_period pp
JOIN books b ON b.id = pp.book_id
JOIN book_status s ON s.user_id = pp.user_id AND s.book_id = pp.book_id
LEFT JOIN plan_finished f ON f.user_id = pp.user_id AND f.book_id = pp.book_id AND f.period = pp.period
LEFT JOIN reading_settings rs ON rs.user_id = pp.user_id
CROSS JOIN LATERAL (SELECT CASE WHEN f.book_id IS NULL THEN s.status ELSE 'read' END AS status) e
WHERE pp.level <> 'on_deck'
  AND (e.status IN ('to_read', 'reading')
       OR e.status = 'read' AND pp.reread
       OR e.status = 'read' AND EXISTS (
         SELECT 1 FROM book_reads r WHERE r.user_id = pp.user_id AND r.book_id = pp.book_id AND r.format = 'text'))
  AND NOT EXISTS (
    SELECT 1 FROM plan_period o
    WHERE o.user_id = pp.user_id AND o.book_id = pp.book_id AND o.level <> 'on_deck' AND o.reread = pp.reread
      AND (o.year < pp.year
           OR o.year = pp.year AND o.quarter IS NOT NULL AND (pp.quarter IS NULL OR o.quarter < pp.quarter)));

-- Each book in hand you didn't plan, on the day p_today (task 5.45, D-224):
-- rows shaped like plan_book_words', all in the quarter p_today is in, so the
-- readers below count them against that quarter and its year. A book counts
-- while it is Reading (a listen takes no reading time, as above) with no
-- reading_plan row in a quarter or a year: an On deck row is no plan (it
-- counts against nothing, D-37), and neither is the row of a read already
-- finished (plan_finished), so a reread you didn't plan counts here. A book
-- planned anywhere else is plan_book_words', at its planned words. Its words are plan_book_words' rule
-- (stated, a stored estimate, else pages x your words per page from 50 pages,
-- else NULL, unknown), with a stored position the share still to read, rounded:
-- for a stated count exactly book_position's words_left (1.9b); with no
-- position, the whole book (book_position has NULL there). Derived, never
-- stored (hard rule 2): nothing is planned for you. reread is false; the period
-- is never a reading_plan row's, so the overage below takes these words as room
-- already spent, never as a book it could move.
CREATE OR REPLACE FUNCTION plan_hand_on(p_today date)
RETURNS TABLE (user_id text, book_id text, period text, year int, quarter int, status text,
               word_source text, words int, reread boolean)
LANGUAGE sql STABLE AS $$
SELECT s.user_id, s.book_id,
       to_char(p_today, 'YYYY') || '-Q' || to_char(p_today, 'Q')               AS period,
       extract(year FROM p_today)::int                                          AS year,
       extract(quarter FROM p_today)::int                                       AS quarter,
       s.status,
       CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source
            WHEN b.page_count >= 50 THEN 'estimated' END                        AS word_source,
       round(COALESCE(b.word_count,
                      CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END)::numeric
             * (100 - COALESCE(s.position_percent, 0)) / 100)::int              AS words,
       false                                                                     AS reread
FROM book_status s
JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL
LEFT JOIN reading_settings rs ON rs.user_id = s.user_id
WHERE s.status = 'reading'
  AND NOT EXISTS (
    SELECT 1 FROM reading_plan p
    WHERE p.user_id = s.user_id AND p.book_id = s.book_id AND p.period <> 'on_deck'
      AND NOT EXISTS (
        SELECT 1 FROM plan_finished f
        WHERE f.user_id = p.user_id AND f.book_id = p.book_id AND f.period = p.period))
$$;

-- How full each planned year and quarter is (task 2.1, F-21, D-37, D-115),
-- on the day p_today: one row per year a counted book is planned in, period
-- '2027', and one for each of its quarters, '2027-Q1'…'2027-Q4', an empty
-- quarter included at 0. A quarter's books count against it and its year; a
-- bare-year book against its year and no quarter. capacity is minutes a day x
-- words a minute x the year's days (45 x 185 x 365 = 3,038,625), a quarter a
-- quarter of it, read live from reading_settings (the column defaults with no
-- row). The year and the quarter p_today is in count only the time left
-- (task 5.21, D-203): the days from p_today to the period's end, p_today
-- included, x the same rate, plus the words of the books already read there,
-- so a read book takes none of the room (capacity - planned_words) and the
-- room is what the days left can hold. planned_words is stated + estimated,
-- read books included; unknown_books are counted in books but in no word
-- total; load is planned / capacity (1.18 is 118%); estimated_share is the
-- share of planned_words that rests on estimates, NULL when nothing is planned.
-- A book in hand you didn't plan (plan_hand_on, task 5.45, D-224) counts its
-- words left in the quarter p_today is in and its year, in planned_words and
-- books as a planned book does (never read_books), and gives that year its
-- rows when nothing is planned in it.
-- A function, so a test or a caller names the day (src/db/plan-queries.ts passes
-- the Eastern day it renders for); plan_capacity, below, reads it at today.
-- SQL and STABLE, so the planner inlines it and a read for one year still
-- filters by that year before it aggregates.
CREATE OR REPLACE FUNCTION plan_capacity_on(p_today date)
RETURNS TABLE (user_id text, period text, year int, quarter int, capacity float8,
               planned_words int, stated_words int, estimated_words int,
               books int, read_books int, unknown_books int, load float8, estimated_share float8)
LANGUAGE sql STABLE AS $$
SELECT y.user_id,
       y.year::text || COALESCE('-Q' || q.quarter, '')                        AS period,
       y.year, q.quarter,
       c.capacity, a.planned_words, a.stated_words, a.estimated_words,
       a.books, a.read_books, a.unknown_books,
       a.planned_words / c.capacity                                           AS load,
       a.estimated_words::float8 / NULLIF(a.planned_words, 0)                 AS estimated_share
FROM (SELECT w.user_id, w.year FROM plan_book_words w
      UNION
      SELECT h.user_id, h.year FROM plan_hand_on(p_today) h) y
CROSS JOIN (VALUES (NULL::int), (1), (2), (3), (4)) q(quarter)
LEFT JOIN reading_settings rs ON rs.user_id = y.user_id
CROSS JOIN LATERAL (
  SELECT COALESCE(SUM(w.words), 0)::int                                     AS planned_words,
         COALESCE(SUM(w.words) FILTER (WHERE w.word_source = 'stated'), 0)::int    AS stated_words,
         COALESCE(SUM(w.words) FILTER (WHERE w.word_source = 'estimated'), 0)::int AS estimated_words,
         COALESCE(SUM(w.words) FILTER (WHERE w.status = 'read'), 0)::float8  AS read_words,
         COUNT(*)::int                                                       AS books,
         COUNT(*) FILTER (WHERE w.status = 'read')::int                      AS read_books,
         COUNT(*) FILTER (WHERE w.word_source IS NULL)::int                  AS unknown_books
  FROM (SELECT b.user_id, b.year, b.quarter, b.status, b.word_source, b.words FROM plan_book_words b
        UNION ALL
        SELECT h.user_id, h.year, h.quarter, h.status, h.word_source, h.words FROM plan_hand_on(p_today) h) w
  WHERE w.user_id = y.user_id AND w.year = y.year AND (q.quarter IS NULL OR w.quarter = q.quarter)
) a
CROSS JOIN LATERAL (
  SELECT y.year = extract(year FROM p_today)::int
         AND (q.quarter IS NULL OR q.quarter = extract(quarter FROM p_today)::int) AS in_it
) n
CROSS JOIN LATERAL (
  -- float8 before the product, so no setting overflows it; the leap rule
  -- itself, not make_date, as the period CHECK admits year 0000. The period
  -- p_today is in runs to the start of the next year or quarter; its days
  -- are counted whole, so they aren't divided by four.
  SELECT COALESCE(rs.minutes_per_day, 45)::float8 * COALESCE(rs.words_per_minute, 185)
         * CASE WHEN n.in_it
                THEN (date_trunc(CASE WHEN q.quarter IS NULL THEN 'year' ELSE 'quarter' END, p_today::timestamp)
                      + CASE WHEN q.quarter IS NULL THEN interval '1 year' ELSE interval '3 months' END)::date
                     - p_today
                WHEN (y.year % 4 = 0 AND y.year % 100 <> 0) OR y.year % 400 = 0 THEN 366 ELSE 365 END
         / CASE WHEN n.in_it OR q.quarter IS NULL THEN 1 ELSE 4 END
         + CASE WHEN n.in_it THEN a.read_words ELSE 0 END                     AS capacity
) c
$$;

-- plan_capacity_on at the Eastern day (1.16, D-67), for a reader that names
-- none (an ad hoc read, the browser specs); the app's readers pass the day
-- (src/db/plan-queries.ts, plan-writes.ts, plan-quarter-writes.ts), so a test can fix it. A function body
-- is a string: it records no pg_depend on what it reads, so a migration that
-- drops views by pg_depend won't find these two, and a change to their
-- columns is a DROP FUNCTION ... CASCADE first.
CREATE OR REPLACE VIEW plan_capacity AS
SELECT * FROM plan_capacity_on((now() AT TIME ZONE 'America/New_York')::date);

-- Each book counted in a quarter, in the quarter's order, and whether it is
-- past the quarter's capacity rule (task 2.7, F-23, D-37): the rail's rule
-- (src/lib/plan-rail.ts layoutColumn), so a book is past it when its running
-- end passes capacity, the one the rule runs through included. A book of
-- unknown words takes no room (0). The overage is these books, the end of each
-- quarter's order, so *move the overage* offers the books ranked last.
-- Partitioned by year and quarter, so a read for one year filters before the
-- window runs. On the day p_today, as plan_capacity_on (task 5.21, D-203):
-- the quarter you're in has the room its days left hold. A book in hand you
-- didn't plan (plan_hand_on, task 5.45, D-224) takes its words left ahead of
-- that quarter's ranked books, being read now: each running end starts from
-- them, and it is no row here, so the overage is still the books ranked last.
CREATE OR REPLACE FUNCTION plan_overage_on(p_today date)
RETURNS TABLE (user_id text, book_id text, period text, year int, quarter int, ordinal int, status text,
               words int, end_words bigint, capacity float8, past_rule boolean)
LANGUAGE sql STABLE AS $$
SELECT o.user_id, o.book_id, o.period, o.year, o.quarter, o.ordinal, o.status, o.words,
       o.end_words, o.capacity, o.end_words > o.capacity AS past_rule
FROM (
  SELECT w.user_id, w.book_id, w.period, w.year, w.quarter, p.ordinal, w.status, w.words,
         (SUM(COALESCE(w.words, 0)) OVER (PARTITION BY w.user_id, w.year, w.quarter
                                          ORDER BY p.ordinal, w.book_id)
          + COALESCE(h.words, 0))::bigint                                   AS end_words,
         c.capacity
  FROM plan_book_words w
  JOIN reading_plan p ON p.user_id = w.user_id AND p.book_id = w.book_id AND p.period = w.period
  JOIN plan_capacity_on(p_today) c ON c.user_id = w.user_id AND c.year = w.year AND c.quarter = w.quarter
  LEFT JOIN (SELECT hh.user_id, hh.period, SUM(COALESCE(hh.words, 0)) AS words
             FROM plan_hand_on(p_today) hh GROUP BY hh.user_id, hh.period) h
    ON h.user_id = w.user_id AND h.period = w.period
  WHERE w.quarter IS NOT NULL
) o
$$;

-- plan_overage_on at the Eastern day, for a reader that names none.
CREATE OR REPLACE VIEW plan_overage AS
SELECT * FROM plan_overage_on((now() AT TIME ZONE 'America/New_York')::date);

-- Whether the quarter you're in will fit the time left (task 5.27, D-204), on
-- the day p_today: one row per reader whose year counts a book
-- (plan_capacity_on's rows), for the quarter p_today is in. left_words is what
-- its counted books still to read hold (to read or in hand, a book in hand you
-- didn't plan by its words left, plan_hand_on, task 5.45; an unknown count
-- takes nothing); fits_words is what its days left hold, today included
-- (5.21's capacity less the words already read there, D-203); warn is more
-- left than fits; kept is a quarter_keep row for the quarter (*Keep it*), so
-- the line is settled to grey for the rest of it. Derived, never stored (hard
-- rule 2): only the keep is.
CREATE OR REPLACE FUNCTION quarter_pace_on(p_today date)
RETURNS TABLE (user_id text, period text, left_words int, fits_words float8, warn boolean, kept boolean)
LANGUAGE sql STABLE AS $$
SELECT c.user_id, c.period, l.left_words,
       c.capacity - (c.planned_words - l.left_words)                         AS fits_words,
       l.left_words > c.capacity - (c.planned_words - l.left_words)          AS warn,
       EXISTS (SELECT 1 FROM quarter_keep k WHERE k.period = c.period)       AS kept
FROM plan_capacity_on(p_today) c
CROSS JOIN LATERAL (
  SELECT COALESCE(SUM(w.words) FILTER (WHERE w.status <> 'read'), 0)::int  AS left_words
  FROM (SELECT b.user_id, b.year, b.quarter, b.status, b.words FROM plan_book_words b
        UNION ALL
        SELECT h.user_id, h.year, h.quarter, h.status, h.words FROM plan_hand_on(p_today) h) w
  WHERE w.user_id = c.user_id AND w.year = c.year AND w.quarter = c.quarter
) l
WHERE c.year = extract(year FROM p_today)::int AND c.quarter = extract(quarter FROM p_today)::int
$$;

-- The rest of the quarter you're in (task 5.27, D-204): its counted books not
-- read, in the quarter's order, each with the running end of those words, and
-- past when that end passes what the days left hold (quarter_pace_on's
-- fits_words): the warning's own rule, so a Read book takes no room wherever
-- it sits. *Move the rest…* moves the past ones still to read; one in hand
-- stays. A book of unknown words takes no room (0). A book in hand you didn't
-- plan (plan_hand_on, task 5.45) runs first, as in plan_overage_on: each end
-- starts from its words left, and it is no row here.
CREATE OR REPLACE FUNCTION quarter_rest_on(p_today date)
RETURNS TABLE (user_id text, book_id text, period text, ordinal int, status text, words int, end_words bigint, past boolean)
LANGUAGE sql STABLE AS $$
SELECT r.user_id, r.book_id, r.period, r.ordinal, r.status, r.words, r.end_words, r.end_words > r.fits AS past
FROM (
  SELECT w.user_id, w.book_id, w.period, p.ordinal, w.status, w.words, q.fits_words AS fits,
         (SUM(COALESCE(w.words, 0)) OVER (PARTITION BY w.user_id ORDER BY p.ordinal, w.book_id)
          + COALESCE(h.words, 0))::bigint                                   AS end_words
  FROM quarter_pace_on(p_today) q
  JOIN plan_book_words w ON w.user_id = q.user_id AND w.period = q.period AND w.status <> 'read'
  JOIN reading_plan p ON p.user_id = w.user_id AND p.book_id = w.book_id AND p.period = w.period
  LEFT JOIN (SELECT hh.user_id, SUM(COALESCE(hh.words, 0)) AS words
             FROM plan_hand_on(p_today) hh GROUP BY hh.user_id) h ON h.user_id = w.user_id
) r
$$;

-- The comics Up next queue with each run's state (task 1.10, data model 2.16).
-- The order is the only thing stored; whether a queued run is still up next is
-- derived here, so starting a run moves it to In flight and finishing it to
-- Done without touching run_queue, and unmarking it back to zero puts it back
-- at its old ordinal. state: unstarted (nothing read, an empty run included),
-- reading or read. blocked_by is the direct hard prerequisites still unread,
-- soft_left the soft ones (the ○ badge's count);
-- the transitive "N runs first" is run_ancestors' (task 2.6). A run soft-deleted
-- after it was queued drops out through run_progress.
CREATE OR REPLACE VIEW run_queue_state AS
SELECT
  q.user_id,
  q.run_id,
  q.ordinal,
  q.added_at,
  CASE WHEN rp.state IN ('reading', 'read') THEN rp.state ELSE 'unstarted' END AS state,
  rr.readiness,
  (rr.hard_total - rr.hard_done)::int                            AS blocked_by,
  rp.read_issues::int                                            AS read_issues,
  rp.total_issues::int                                           AS total_issues,
  (rr.soft_total - rr.soft_done)::int                            AS soft_left
FROM run_queue q
JOIN run_progress  rp ON rp.run_id = q.run_id AND rp.user_id = q.user_id
JOIN run_readiness rr ON rr.run_id = q.run_id AND rr.user_id = q.user_id;

-- Series completion. Replaces the Series tab. follow_state is the owner's
-- stored choice, tracking or reading, and NULL when the series isn't followed
-- (task 1.15, D-43); whether it is done stays derived (books_read = total_books).
-- follow_state is last, so CREATE OR REPLACE can add it to a live view. A
-- stored 'off' (*Not following*, kept so no later finish follows it again;
-- task 2.2h, D-117) is no follow: NULL here, as in universe_progress and
-- subseries_progress.
-- A reread pass (task 5.50, D-227 (4)): reread_from is the follow's stored day,
-- NULL with no pass (or an 'off' follow); pass_total is every live book not DNF,
-- an unread one included, and pass_read those with a read (book_reads, a listen
-- included) finished on or after the day, an undated one never. Both NULL with
-- no pass, so books_read, the series' own count, is unchanged. The pass is over
-- once pass_read = pass_total: derived, never stored (hard rule 2). The three
-- columns are last, after follow_state, so CREATE OR REPLACE adds them to a live
-- view; subseries_progress and universe_progress carry the same three.
CREATE OR REPLACE VIEW series_progress AS
SELECT
  u.id AS user_id, bs.id AS series_id, bs.name, a.name AS author,
  COUNT(b.id)                                           AS books_listed,
  COALESCE(bs.total_books, COUNT(b.id))                 AS total_books,
  COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
  COUNT(*) FILTER (WHERE st.status = 'read')::float8
    / NULLIF(COALESCE(bs.total_books, COUNT(b.id)), 0)  AS pct,
  NULLIF(f.state, 'off')                                AS follow_state,
  CASE WHEN f.state <> 'off' THEN f.reread_from END     AS reread_from,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE f.reread_from IS NOT NULL AND st.status IS DISTINCT FROM 'dnf' AND EXISTS (
      SELECT 1 FROM book_reads r
      WHERE r.user_id = u.id AND r.book_id = b.id AND r.finished_on >= f.reread_from))
  END                                                   AS pass_read,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE st.status IS DISTINCT FROM 'dnf')
  END                                                   AS pass_total
FROM book_series bs
CROSS JOIN users u
LEFT JOIN authors a     ON a.id = bs.author_id
LEFT JOIN books b       ON b.series_id = bs.id AND b.deleted_at IS NULL
LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = u.id
LEFT JOIN series_follows f ON f.series_id = bs.id AND f.user_id = u.id
GROUP BY u.id, bs.id, bs.name, a.name, bs.total_books, f.state, f.reread_from;

-- Author and universe completion (task 1.15, D-42), in series_progress's shape:
-- live books only, and a book with no status counts as unread. Neither has a
-- stated total, so the books listed are the whole. follow_state as above.
CREATE OR REPLACE VIEW author_progress AS
SELECT
  u.id AS user_id, a.id AS author_id, a.name,
  COUNT(b.id)                                           AS books_listed,
  COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
  COUNT(*) FILTER (WHERE st.status = 'read')::float8
    / NULLIF(COUNT(b.id), 0)                            AS pct,
  f.state                                               AS follow_state
FROM authors a
CROSS JOIN users u
LEFT JOIN books b       ON b.author_id = a.id AND b.deleted_at IS NULL
LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = u.id
LEFT JOIN author_follows f ON f.author_id = a.id AND f.user_id = u.id
GROUP BY u.id, a.id, a.name, f.state;

CREATE OR REPLACE VIEW universe_progress AS
SELECT
  u.id AS user_id, bu.id AS universe_id, bu.name,
  COUNT(b.id)                                           AS books_listed,
  COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
  COUNT(*) FILTER (WHERE st.status = 'read')::float8
    / NULLIF(COUNT(b.id), 0)                            AS pct,
  NULLIF(f.state, 'off')                                AS follow_state,
  -- A reread pass, as series_progress counts it (task 5.50).
  CASE WHEN f.state <> 'off' THEN f.reread_from END     AS reread_from,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE f.reread_from IS NOT NULL AND st.status IS DISTINCT FROM 'dnf' AND EXISTS (
      SELECT 1 FROM book_reads r
      WHERE r.user_id = u.id AND r.book_id = b.id AND r.finished_on >= f.reread_from))
  END                                                   AS pass_read,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE st.status IS DISTINCT FROM 'dnf')
  END                                                   AS pass_total
FROM book_universes bu
CROSS JOIN users u
LEFT JOIN books b       ON b.universe_id = bu.id AND b.deleted_at IS NULL
LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = u.id
LEFT JOIN universe_follows f ON f.universe_id = bu.id AND f.user_id = u.id
GROUP BY u.id, bu.id, bu.name, f.state, f.reread_from;

-- Subseries completion (task 2.2h, D-117), in universe_progress's shape: the
-- live books in a subseries (Calibre's #subseries, D-90) and how many are read.
-- subseries_follows has no user_id (D-91), so every user row reads the one
-- follow; 'off' is no follow, NULL. 2.2d's follow_next reads it.
CREATE OR REPLACE VIEW subseries_progress AS
SELECT
  u.id AS user_id, ss.id AS subseries_id, ss.name, ss.series_id,
  COUNT(b.id)                                           AS books_listed,
  COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
  COUNT(*) FILTER (WHERE st.status = 'read')::float8
    / NULLIF(COUNT(b.id), 0)                            AS pct,
  NULLIF(f.state, 'off')                                AS follow_state,
  -- A reread pass, as series_progress counts it (task 5.50).
  CASE WHEN f.state <> 'off' THEN f.reread_from END     AS reread_from,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE f.reread_from IS NOT NULL AND st.status IS DISTINCT FROM 'dnf' AND EXISTS (
      SELECT 1 FROM book_reads r
      WHERE r.user_id = u.id AND r.book_id = b.id AND r.finished_on >= f.reread_from))
  END                                                   AS pass_read,
  CASE WHEN f.state <> 'off' AND f.reread_from IS NOT NULL THEN
    COUNT(b.id) FILTER (WHERE st.status IS DISTINCT FROM 'dnf')
  END                                                   AS pass_total
FROM book_subseries ss
CROSS JOIN users u
LEFT JOIN books b       ON b.subseries_id = ss.id AND b.deleted_at IS NULL
LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = u.id
LEFT JOIN subseries_follows f ON f.subseries_id = ss.id
GROUP BY u.id, ss.id, ss.name, ss.series_id, f.state, f.reread_from;

-- Shelf completion (task 2.2c, D-108), in universe_progress's shape: the live
-- books on a books shelf and how many are read. A shelf is already its owner's,
-- so user_id is the shelf's, and shelf_follows has none (D-91). 5.12 reads it.
-- A deleted shelf (task 5.49, D-227) is no row, so follow_queue, follow_next and
-- plan_suggestions, which read the shelf's follow from here, leave it out too.
CREATE OR REPLACE VIEW shelf_progress AS
SELECT
  s.user_id, s.id AS shelf_id, s.name,
  COUNT(b.id)                                           AS books_listed,
  COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
  COUNT(*) FILTER (WHERE st.status = 'read')::float8
    / NULLIF(COUNT(b.id), 0)                            AS pct,
  f.state                                               AS follow_state
FROM shelves s
LEFT JOIN shelf_books sb ON sb.shelf_id = s.id
LEFT JOIN books b       ON b.id = sb.book_id AND b.deleted_at IS NULL
LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = s.user_id
LEFT JOIN shelf_follows f ON f.shelf_id = s.id
WHERE s.kind = 'books' AND s.deleted_at IS NULL
GROUP BY s.user_id, s.id, s.name, f.state;

-- The books that aren't out on p_today (code audit DBQ-1, DBQ-6; D-280), so a finish
-- doesn't put one On deck (deckNext, src/db/follow-writes.ts), *Or keep going* doesn't
-- offer one (keepGoing, src/db/book-dashboard-queries.ts) and the started-series review waits:
-- a release still to come, Hardcover's year alone once that year is over
-- (isReleased, src/lib/release-date.ts: dates compare as text, never cast), or on
-- Coming out with no date. A book on your list with an undated release counts as
-- out, as finishing a series reads it (seriesToFinish, D-270).
CREATE OR REPLACE FUNCTION books_not_out(p_user text, p_today date)
RETURNS TABLE (book_id text)
LANGUAGE sql STABLE AS $$
SELECT rl.book_id
FROM releases rl
WHERE CASE WHEN rl.release_date IS NULL
             THEN NOT EXISTS (SELECT 1 FROM book_status st WHERE st.user_id = p_user AND st.book_id = rl.book_id)
           WHEN rl.source = 'hardcover' AND rl.release_date ~ '^\d{4}-(01-01|12-31)$'
             THEN left(rl.release_date, 4) >= to_char(p_today, 'YYYY')
           ELSE rl.release_date > to_char(p_today, 'YYYY-MM-DD') END
$$;

-- What is next in what you follow as Reading (task 2.2d, D-108). follow_queue
-- holds, for each subseries, series, universe, author and books shelf whose
-- follow_state is 'reading' (read from the progress views, so a stored 'off'
-- is no follow), every live book of it still open, ranked: by
-- subseries_position, series_position or universe_position, a shelf's
-- ordinal, or an author's published_year, a missing one last, then title.
-- Open is a list of the statuses that count, not of those that don't: to read,
-- unlisted, no status row (unread, as the progress views count it), reading
-- and listening. Read (a listen included, 1.23), DNF, and any status added
-- later (5.15's parking) are skipped without touching this view. read and
-- total are the progress view's (a series' stated total_books); last_read_on
-- is the follow's latest dated finish over its live books (book_reads), NULL
-- with none: the dashboard lists the follow most recently read in first.
-- A reread pass (task 5.51, D-227 (5); 5.50's reread_from): a subseries, series
-- or universe followed Reading with a pass on holds instead every live book
-- not DNF with no read (book_reads, a listen included) finished on or after
-- the pass's day, a Read book included, in the same order: reread_next's rule,
-- so its first book is reread_next's, except that a Parked book is skipped
-- here as it is off a pass (put away on purpose: on no dashboard or
-- suggestion, D-105), where reread_next, for /progress, names it. read and
-- total are then the pass's
-- (pass_read, pass_total), and pass, the last column, is true; false off a
-- pass, where the queue is as it was. A pass that is over holds nothing.
-- Nothing is stored (hard rule 2).
CREATE OR REPLACE VIEW follow_queue AS
WITH follows AS (
  SELECT p.user_id, 'subseries'::text AS kind, p.subseries_id AS entity_id, p.name,
         COALESCE(p.pass_read, p.books_read)::int AS read, COALESCE(p.pass_total, p.books_listed)::int AS total,
         p.reread_from
  FROM subseries_progress p WHERE p.follow_state = 'reading'
  UNION ALL
  SELECT p.user_id, 'series', p.series_id, p.name,
         COALESCE(p.pass_read, p.books_read)::int, COALESCE(p.pass_total, p.total_books)::int, p.reread_from
  FROM series_progress p WHERE p.follow_state = 'reading'
  UNION ALL
  SELECT p.user_id, 'universe', p.universe_id, p.name,
         COALESCE(p.pass_read, p.books_read)::int, COALESCE(p.pass_total, p.books_listed)::int, p.reread_from
  FROM universe_progress p WHERE p.follow_state = 'reading'
  UNION ALL
  SELECT p.user_id, 'author', p.author_id, p.name, p.books_read::int, p.books_listed::int, NULL::date
  FROM author_progress p WHERE p.follow_state = 'reading'
  UNION ALL
  SELECT p.user_id, 'shelf', p.shelf_id, p.name, p.books_read::int, p.books_listed::int, NULL::date
  FROM shelf_progress p WHERE p.follow_state = 'reading'
), members AS (
  -- Each follow's live books, with the place its kind orders them by.
  SELECT f.user_id, f.kind, f.entity_id, b.id AS book_id, b.title, b.subseries_position::float8 AS pos
  FROM follows f JOIN books b ON f.kind = 'subseries' AND b.subseries_id = f.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT f.user_id, f.kind, f.entity_id, b.id, b.title, b.series_position::float8
  FROM follows f JOIN books b ON f.kind = 'series' AND b.series_id = f.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT f.user_id, f.kind, f.entity_id, b.id, b.title, b.universe_position::float8
  FROM follows f JOIN books b ON f.kind = 'universe' AND b.universe_id = f.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT f.user_id, f.kind, f.entity_id, b.id, b.title, b.published_year::float8
  FROM follows f JOIN books b ON f.kind = 'author' AND b.author_id = f.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT f.user_id, f.kind, f.entity_id, b.id, b.title, sb.ordinal::float8
  FROM follows f JOIN shelf_books sb ON f.kind = 'shelf' AND sb.shelf_id = f.entity_id
  JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
), last_read AS (
  SELECT m.user_id, m.kind, m.entity_id, max(r.finished_on) AS last_read_on
  FROM members m JOIN book_reads r ON r.user_id = m.user_id AND r.book_id = m.book_id
  WHERE r.finished_on IS NOT NULL
  GROUP BY m.user_id, m.kind, m.entity_id
), open AS (
  SELECT m.*, st.status, f.reread_from IS NOT NULL AS pass
  FROM members m
  JOIN follows f ON f.user_id = m.user_id AND f.kind = m.kind AND f.entity_id = m.entity_id
  LEFT JOIN book_status st ON st.user_id = m.user_id AND st.book_id = m.book_id
  WHERE CASE WHEN f.reread_from IS NULL
             THEN st.status IS NULL OR st.status IN ('to_read', 'unlisted', 'reading', 'listening')
             ELSE (st.status IS NULL OR st.status NOT IN ('dnf', 'parked'))
                  AND NOT EXISTS (SELECT 1 FROM book_reads r
                                  WHERE r.user_id = m.user_id AND r.book_id = m.book_id
                                    AND r.finished_on >= f.reread_from) END
)
SELECT o.user_id, o.kind, o.entity_id, f.name, o.book_id, o.status,
       row_number() OVER (PARTITION BY o.user_id, o.kind, o.entity_id
                          ORDER BY o.pos NULLS LAST, o.title, o.book_id)::int AS rank,
       f.read, f.total, lr.last_read_on, o.pass
FROM open o
JOIN follows f ON f.user_id = o.user_id AND f.kind = o.kind AND f.entity_id = o.entity_id
LEFT JOIN last_read lr ON lr.user_id = o.user_id AND lr.kind = o.kind AND lr.entity_id = o.entity_id;

-- Each follow's next book (task 2.2d, D-108): its first open book, unless it is
-- in hand (reading or listening): you are already on it, so no row. Off a pass
-- that leaves only an unread one (to read, unlisted, or no status); in a reread
-- pass (task 5.51) a Read book too, the pass's next (reread_next's), and pass is
-- true. A follow with nothing open has none either. The dashboard's *Or keep
-- going* reads it, and so does 2.10b's plan sheet (from follow_queue, past what
-- is placed, 5.51), so the two can't disagree.
CREATE OR REPLACE VIEW follow_next AS
SELECT q.user_id, q.kind, q.entity_id, q.name, q.book_id, q.read, q.total, q.last_read_on, q.pass
FROM follow_queue q
WHERE q.rank = 1 AND (q.status IS NULL OR q.status NOT IN ('reading', 'listening'));

-- A reread pass's next book (task 5.50, D-227 (4)): for each subseries, series
-- and universe with a pass on (its progress view's reread_from, so an 'off'
-- follow has none), the first live book in follow_queue's order (the level's
-- position, a missing one last, then title and id) that is not DNF and has no
-- read finished on or after the pass's day. status is that book's, so a reader
-- can tell one in hand (reading, listening) from one to start; follow_state is
-- the follow's. A pass whose every book is reread has no row: it is over.
-- /progress reads it for a Rereading row's next; 5.51's offers will too, so
-- they can't disagree. Nothing is stored (hard rule 2).
CREATE OR REPLACE VIEW reread_next AS
WITH passes AS (
  SELECT p.user_id, 'subseries'::text AS kind, p.subseries_id AS entity_id, p.reread_from, p.follow_state
  FROM subseries_progress p WHERE p.reread_from IS NOT NULL
  UNION ALL
  SELECT p.user_id, 'series', p.series_id, p.reread_from, p.follow_state
  FROM series_progress p WHERE p.reread_from IS NOT NULL
  UNION ALL
  SELECT p.user_id, 'universe', p.universe_id, p.reread_from, p.follow_state
  FROM universe_progress p WHERE p.reread_from IS NOT NULL
), members AS (
  SELECT pa.*, b.id AS book_id, b.title, b.subseries_position::float8 AS pos
  FROM passes pa JOIN books b ON pa.kind = 'subseries' AND b.subseries_id = pa.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT pa.*, b.id, b.title, b.series_position::float8
  FROM passes pa JOIN books b ON pa.kind = 'series' AND b.series_id = pa.entity_id AND b.deleted_at IS NULL
  UNION ALL
  SELECT pa.*, b.id, b.title, b.universe_position::float8
  FROM passes pa JOIN books b ON pa.kind = 'universe' AND b.universe_id = pa.entity_id AND b.deleted_at IS NULL
)
SELECT DISTINCT ON (m.user_id, m.kind, m.entity_id)
       m.user_id, m.kind, m.entity_id, m.book_id, st.status, m.follow_state
FROM members m
LEFT JOIN book_status st ON st.user_id = m.user_id AND st.book_id = m.book_id
WHERE st.status IS DISTINCT FROM 'dnf'
  AND NOT EXISTS (SELECT 1 FROM book_reads r
                  WHERE r.user_id = m.user_id AND r.book_id = m.book_id AND r.finished_on >= m.reread_from)
ORDER BY m.user_id, m.kind, m.entity_id, m.pos NULLS LAST, m.title, m.book_id;

-- The series you were partway through, for their one review (task 5.37, D-218, F-68), on the day p_today: each
-- series with a live book Read whose next book (its first live book neither read nor DNF, in series_position
-- order, NULLS last, then title and id: the order a finish's deckNext takes, src/db/follow-writes.ts) nobody has
-- placed: no status row, or To read or Unlisted with no plan row (5.36's rule). A series followed `off` is left
-- out, and so is one with a series_reviewed row (*On deck* or *Skip*, once), and one whose next book isn't out
-- (books_not_out), until it is; `reading` and `tracking` are
-- listed as an unfollowed one is. read and total count live books; universe is the next book's (2.2j);
-- words and estimated are the next book's as planBook works them out (the stated count, else 50 pages or more x
-- your words per page, estimated). last_read_on is the latest dated finish over the series' live books
-- (book_reads), and grp files it by its year against p_today's (Eastern, D-67; the caller names the day, as
-- plan_capacity_on's do, D-203): this_year, last_year, earlier, no_date, grp_order 1-4. Derived, never stored
-- (hard rule 2): only the review is. A function body records no pg_depend, so a change to its columns is a DROP
-- FUNCTION first.
CREATE OR REPLACE FUNCTION started_series(p_today date)
RETURNS TABLE (user_id text, series_id text, name text, universe text, read int, total int,
               book_id text, title text, words int, estimated boolean, unlisted boolean,
               last_read_on date, grp text, grp_order int)
LANGUAGE sql STABLE AS $$
WITH members AS (
  SELECT u.id AS user_id, b.series_id, b.id AS book_id, b.title, b.series_position, st.status
  FROM users u
  JOIN books b ON b.series_id IS NOT NULL AND b.deleted_at IS NULL
  LEFT JOIN book_status st ON st.user_id = u.id AND st.book_id = b.id
), counts AS (
  SELECT m.user_id, m.series_id, COUNT(*) FILTER (WHERE m.status = 'read')::int AS read, COUNT(*)::int AS total
  FROM members m GROUP BY m.user_id, m.series_id
), nexts AS (
  SELECT DISTINCT ON (m.user_id, m.series_id) m.user_id, m.series_id, m.book_id, m.status
  FROM members m
  WHERE m.status IS NULL OR m.status NOT IN ('read', 'dnf')
  ORDER BY m.user_id, m.series_id, m.series_position NULLS LAST, m.title, m.book_id
), last_read AS (
  SELECT m.user_id, m.series_id, max(r.finished_on)::date AS last_read_on
  FROM members m JOIN book_reads r ON r.user_id = m.user_id AND r.book_id = m.book_id
  WHERE r.finished_on IS NOT NULL
  GROUP BY m.user_id, m.series_id
)
SELECT c.user_id, c.series_id, bs.name, bu.name, c.read, c.total,
       b.id, b.title,
       COALESCE(b.word_count, CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END),
       COALESCE(CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source = 'estimated' ELSE b.page_count >= 50 END, false),
       n.status IS NOT DISTINCT FROM 'unlisted',
       lr.last_read_on, g.grp, g.grp_order
FROM counts c
JOIN book_series bs ON bs.id = c.series_id
JOIN nexts n ON n.user_id = c.user_id AND n.series_id = c.series_id
JOIN books b ON b.id = n.book_id
LEFT JOIN book_universes bu ON bu.id = b.universe_id
LEFT JOIN reading_settings rs ON rs.user_id = c.user_id
LEFT JOIN last_read lr ON lr.user_id = c.user_id AND lr.series_id = c.series_id
CROSS JOIN LATERAL (
  SELECT CASE WHEN lr.last_read_on IS NULL THEN 'no_date'
              WHEN extract(year FROM lr.last_read_on) >= extract(year FROM p_today) THEN 'this_year'
              WHEN extract(year FROM lr.last_read_on) = extract(year FROM p_today) - 1 THEN 'last_year'
              ELSE 'earlier' END AS grp
) y
CROSS JOIN LATERAL (
  SELECT y.grp, CASE y.grp WHEN 'this_year' THEN 1 WHEN 'last_year' THEN 2 WHEN 'earlier' THEN 3 ELSE 4 END AS grp_order
) g
WHERE c.read > 0
  AND (n.status IS NULL OR n.status IN ('to_read', 'unlisted'))
  AND NOT EXISTS (SELECT 1 FROM reading_plan p WHERE p.user_id = c.user_id AND p.book_id = n.book_id)
  AND NOT EXISTS (SELECT 1 FROM series_follows f
                  WHERE f.user_id = c.user_id AND f.series_id = c.series_id AND f.state = 'off')
  AND NOT EXISTS (SELECT 1 FROM series_reviewed sr WHERE sr.series_id = c.series_id)
  AND NOT EXISTS (SELECT 1 FROM books_not_out(c.user_id, p_today) o WHERE o.book_id = n.book_id)
$$;

-- What the planning reads count as placed, and what still waits: the series rule
-- plan_sheet, below, and the draft (draftPool, src/db/plan-recipe-queries.ts; task 5.61) share.
-- plan_placed lists the books placed for the target (task 5.51, D-227 (5)): On
-- deck, or planned in a period at or before it, periods ordered by (year,
-- quarter), a bare year after its own quarters (as 5): so for 2027-Q2 a book in
-- 2027-Q1, 2027-Q2, 2026 or 2026-Q4 is placed and one in bare 2027 is not; for
-- the year 2027, anything in 2027 is. A Read book counts only its planned
-- reread, never the done rows of reads finished where they were planned.
DROP FUNCTION IF EXISTS plan_placed(text, text) CASCADE;
CREATE OR REPLACE FUNCTION plan_placed(p_user text, p_target text)
RETURNS TABLE (book_id text)
LANGUAGE sql STABLE AS $$
SELECT DISTINCT pp.book_id
FROM plan_period pp
LEFT JOIN book_status st ON st.user_id = pp.user_id AND st.book_id = pp.book_id
WHERE pp.user_id = p_user
  AND (st.status IS DISTINCT FROM 'read' OR pp.reread)
  AND (pp.level = 'on_deck'
       OR (pp.year, COALESCE(pp.quarter, 5))
          <= (left(p_target, 4)::int, CASE WHEN p_target ~ '-Q' THEN right(p_target, 1)::int ELSE 5 END))
$$;

-- plan_waiting lists the live books still unread (no status, to_read, unlisted
-- or parked) and not placed for the target (5.51): what can hold a later book
-- of its series or subseries back.
DROP FUNCTION IF EXISTS plan_waiting(text, text) CASCADE;
CREATE OR REPLACE FUNCTION plan_waiting(p_user text, p_target text)
RETURNS TABLE (book_id text, series_id text, series_position real, subseries_id text, subseries_position real)
LANGUAGE sql STABLE AS $$
SELECT e.id, e.series_id, e.series_position, e.subseries_id, e.subseries_position
FROM books e
LEFT JOIN book_status es ON es.user_id = p_user AND es.book_id = e.id
WHERE e.deleted_at IS NULL
  AND (es.status IS NULL OR es.status IN ('to_read', 'unlisted', 'parked'))
  AND NOT EXISTS (SELECT 1 FROM plan_placed(p_user, p_target) pl WHERE pl.book_id = e.id)
$$;

-- What the planning sheet suggests for a year or a quarter (task 2.10b, F-65,
-- D-104, D-108). A function, not a view: the target, the room it has left and
-- today are its arguments. p_target is '2027-Q2' or '2027'; p_room is the
-- target's capacity less its planned words (plan_capacity, read by the caller,
-- src/db/plan-pick-queries.ts planSuggestions, so the capacity formula stays in one
-- place); p_today is the Eastern day. STABLE and SQL, so it cannot write:
-- nothing is stored or cached (hard rule 2). One row per book, in its first
-- group, in this order (rank 1… within each; the sheet shows waiting_longest
-- after owned_unread, src/db/plan-pick-queries.ts SUGGESTION_REASONS):
--   catch_up        (task 5.59, TASK-297, D-253) for each series with a new book,
--                   one with no status whose releases date (text, never cast) is
--                   after p_today and before the target's end plus six months,
--                   its earlier unread books (no status, to_read, unlisted), so
--                   the hold below leaves the first: *Catch up: book 4 is out 4
--                   May · 2 to go*, the year added when it isn't the target's;
--                   n to go counts the series' live unread books (parked too)
--                   before the new one. A book before several new books takes
--                   the soonest. The soonest release first. Series positions only.
--   next_in_series  for each subseries, series and universe followed Reading,
--                   its first follow_queue book not placed for the target (task
--                   5.51: placed below), unless it is in hand: off the plan,
--                   follow_next's book. In a reread pass a Read book, the pass's
--                   next, its line *you've reread n of N*. A book next in several
--                   names the narrowest. The follow most recently read in first,
--                   then by name.
--   next_on_shelf   the same for each shelf followed Reading.
--   from_author     every unread book of an author followed Reading, in
--                   follow_queue's order (earliest published first), so
--                   follow_next's book leads.
--   from_read_author every unread book of an author not followed Reading with a
--                   live book's dated read (book_reads; a listen counts) on or
--                   after p_today less your reading_settings.suggest_author_years
--                   (3 with no row; task 5.38, D-220); an undated read dates no
--                   window. The author read most recently first, then by name,
--                   then earliest published first. Its detail counts the
--                   author's live books read, any date, a reread once. A book
--                   On deck stays under on_deck, never here (D-37).
--   on_deck        to_read books On deck (D-37), in its rank (task 5.33, D-210),
--                   and a Read book's reread On deck in its place there (task
--                   5.39, D-218; listed_level), its status 'read' and its
--                   period 'on_deck', so the sheet moves the reread row.
--   owned_unread    (5.59) to_read and unlisted books with an `own` copy on
--                   paper or as an audiobook (book_copies; a wanted copy, or
--                   Calibre's ebook alone, doesn't count, D-249), by title.
--   like_favourites (5.59) to_read books sharing an author, or a direct genre
--                   path (book_genre_levels.direct, case aside), with a live
--                   book's read ranked 1-10 in its year (read_events.year_rank,
--                   D-101, D-122): *Like Piranesi, #2 in 2025*, the best favourite
--                   named (lowest rank, then latest year). Only ten, spread over
--                   your favourites (5.59b): each favourite in turn, the best
--                   first, takes two of the books like it by title, named for it,
--                   then the best favourites' other books fill what is left. The
--                   rest stay for the groups below, so a common genre can't empty
--                   them.
--   coming_out      to_read books whose releases date falls in the target, by date.
--   recently_added  to_read books added in the app in the last 90 days, p_today
--                   and the 89 before it, Eastern (books.added_at; a loaded
--                   book has none), newest first.
--   fits_room       to_read books whose words, as plan_book_words counts them
--                   (estimates included, an unknown count never), are at most
--                   p_room, largest first.
--   genre_change    to_read books none of whose top-level genres has a read in
--                   p_today's year: book_genre_levels at depth 1, Calibre's
--                   (D-98, task 4.5); a book with none is never listed. The
--                   year is today's,
--                   not the target's: a future year has no reads yet.
--   waiting_longest (5.59) to_read books no group above lists, by date added
--                   (books.added_at, D-104), the oldest first: a book loaded at
--                   the cutover has none, so *On your list since before the app*,
--                   first, by published year (none last); else *On your list since
--                   Dec 5, 2026*. Only the first ten: every to_read book would
--                   qualify, so it takes what nothing else lists.
-- catch_up and groups 1-4 take what follow_next does (to read, Unlisted, no status),
-- flagged `unlisted` for the sheet's tag (1.22); owned_unread to read and
-- Unlisted; the rest to_read only. So a read,
-- reading, listening or DNF book never appears, nor any later status (5.15's
-- parking), except a reread pass's Read book in next_in_series and next_on_shelf and a reread On deck. A book already planned in the target is left out (for a year, a
-- book planned anywhere in it); one planned elsewhere carries its period
-- (to_read_level's, or a reread On deck's: 'on_deck'), for the sheet's *Move
-- here*. For a year, a Read book's done rows (reads finished where they were
-- planned) don't count as planned in it, as in planSearch (task 5.26).
-- Series order (task 2.10c, F-65): every group but on_deck leaves out a book
-- whose series (by series_position) or subseries (by subseries_position) has
-- an earlier live book still unread: no status, to_read, unlisted or parked.
-- Reading, listening, read and DNF count as started. A position compares only
-- where both books have one, so a book with none is never held and never holds.
-- A placed book (task 5.51, D-227 (5)) never holds either: one On deck, or
-- planned at or before the target, a bare year after its own quarters (book 1
-- in bare 2027 holds book 2 back from 2027-Q2, not from 2028-Q1).
-- On deck is the owner's own pick (D-37), listed as it is. Universe order isn't
-- used: a universe's later series start fresh.
-- follows (5.51) lists, for a book next_in_series or next_on_shelf would list, every follow (`series:<id>`,
-- `subseries:…`, `universe:…`, `shelf:…`) it is the next of for the target,
-- NULL for any other: placing it, the sheet asks for that follow's next
-- (planNext), which this same call answers once the book is planned.
-- *Recommended* (task 5.38c, D-220, amending D-104): rec_rank, rec_reason and
-- rec_detail place each book of catch_up and groups 1-5 (next_in_series to
-- on_deck) in one ranked list, each book once, beside its by-reason row
-- (reason, detail, rank unchanged); NULL for a book only the groups after
-- on_deck list, which stay headings in both views. A catch-up leads it (5.59),
-- the soonest release first, and a book that is one takes that reason there.
-- Each of a book's other candidate rows that 2.10c's hold leaves (as picked's) is
-- dated by the source you last touched: a followed subseries', series',
-- universe's or shelf's latest read (follow_next.last_read_on), a followed
-- author's (follow_queue's), an author read lately's (read_author's), an On
-- deck row's date added (reading_plan.added_at, its Eastern day, D-67; a
-- loaded row has none). The book takes its most recent source's reason and
-- line; the list runs most recent first, an undated source last, ties in the
-- groups' order (and the narrowest follow), then each group's own order.
-- The ten of like_favourites and the first ten of waiting_longest are worked out
-- after the groups above each has taken its books, so a book past the ten falls
-- to a group below (picked).
-- Derived on every call (hard rule 2). A function body records no pg_depend,
-- and CREATE OR REPLACE can't change a function's columns: the DROP below
-- runs first on every load, finding nothing to cascade to (D-203).
-- The body is plan_sheet's (task 5.58, TASK-295), which plan_suggestions, below
-- it, calls for the thirteen groups alone. With p_rest it also lists, last and
-- under reason 'everything', the rest of your to_read and unlisted books: those
-- no group lists, not planned in the target, under the same held rule. That is
-- *Everything that matches*, which the sheet lists once a filter is on, and
-- with the groups it is every book a filter can leave, so the counts read it
-- too. Its detail is NULL and its rank says nothing: planEverything
-- (src/db/plan-pick-queries.ts) puts it in series order. The filters are the caller's: a
-- book's group never depends on them.
DROP FUNCTION IF EXISTS plan_sheet(text, text, bigint, date, boolean) CASCADE;
CREATE OR REPLACE FUNCTION plan_sheet(p_user text, p_target text, p_room bigint, p_today date, p_rest boolean)
RETURNS TABLE (book_id text, reason text, detail text, rank int, status text, unlisted boolean,
               period text, words int, word_source text, rec_rank int, rec_reason text, rec_detail text,
               follows text[])
LANGUAGE sql STABLE AS $$
WITH span AS (
  SELECT t.year, t.quarter, t.starts,
         (t.starts + CASE WHEN t.quarter IS NULL THEN interval '1 year' ELSE interval '3 months' END)::date AS ends
  FROM (
    SELECT y.year, y.quarter, make_date(y.year, COALESCE((y.quarter - 1) * 3 + 1, 1), 1) AS starts
    FROM (SELECT left(p_target, 4)::int AS year,
                 CASE WHEN p_target ~ '-Q' THEN right(p_target, 1)::int END AS quarter) y
  ) t
), book AS (
  -- Every live book not already planned in the target, with your status and
  -- its words as plan_book_words counts them.
  SELECT b.id, b.title, b.added_at, b.author_id, b.published_year, b.series_id, b.series_position, st.status,
         CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source
              WHEN b.page_count >= 50 THEN 'estimated' END                       AS word_source,
         COALESCE(b.word_count,
                  CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END) AS words
  FROM books b
  LEFT JOIN book_status st ON st.user_id = p_user AND st.book_id = b.id
  LEFT JOIN reading_settings rs ON rs.user_id = p_user
  CROSS JOIN span s
  WHERE b.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM plan_period pp
                    WHERE pp.user_id = p_user AND pp.book_id = b.id
                      AND (pp.period = p_target
                           OR s.quarter IS NULL AND pp.year = s.year
                              AND (st.status IS DISTINCT FROM 'read' OR pp.reread)))
), placed AS (
  SELECT pl.book_id FROM plan_placed(p_user, p_target) pl
), waiting AS (
  SELECT * FROM plan_waiting(p_user, p_target)
), held AS (
  -- Books waiting on an earlier unread book of their series or subseries (2.10c)
  -- that isn't placed (5.51): book 1 planned in the target, earlier or On deck
  -- no longer holds book 2. An earlier one exists exactly when the first one
  -- waiting is earlier, so each series is worked out once, not once a book: a
  -- probe per book had no index to use on subseries_id (task 5.58). min()
  -- skips a NULL position and a NULL one is never later, so a book with no
  -- position neither holds nor is held.
  SELECT b.id
  FROM books b
  JOIN (SELECT series_id, min(series_position) AS first FROM waiting GROUP BY series_id) w
    ON w.series_id = b.series_id AND w.first < b.series_position
  WHERE b.deleted_at IS NULL
  UNION ALL
  SELECT b.id
  FROM books b
  JOIN (SELECT subseries_id, min(subseries_position) AS first FROM waiting GROUP BY subseries_id) w
    ON w.subseries_id = b.subseries_id AND w.first < b.subseries_position
  WHERE b.deleted_at IS NULL
), follow_next_for AS (
  -- Each Reading subseries', series', universe's and shelf's next book for the
  -- target (task 5.51): its first follow_queue book not placed, offered unless
  -- it is in hand (reading, listening), as follow_next does. In a reread pass a
  -- Read book, the pass's next. Off the plan this is follow_next's book.
  -- A book in hand that is planned at or before the target is placed like any
  -- planned book, so the one after it is offered: it is already in the plan.
  -- A book the target can't list (`book`: already in the target, a Read
  -- book's done row there included) is passed over too, so the follow moves
  -- on to its next rather than offering nothing.
  SELECT n.* FROM (
    SELECT DISTINCT ON (q.kind, q.entity_id) q.*
    FROM follow_queue q
    WHERE q.user_id = p_user AND q.kind IN ('subseries', 'series', 'universe', 'shelf')
      AND NOT EXISTS (SELECT 1 FROM placed pl WHERE pl.book_id = q.book_id)
      AND EXISTS (SELECT 1 FROM book bk WHERE bk.id = q.book_id)
    ORDER BY q.kind, q.entity_id, q.rank
  ) n
  WHERE n.status IS NULL OR n.status NOT IN ('reading', 'listening')
), top_genre AS (
  -- Each live book's top-level genres, Calibre's (book_genre_levels, task
  -- 4.5); one spelling of each whatever its case, so
  -- the detail never names it twice: the capitalised one, under "C".
  SELECT g.book_id, g.genre FROM book_genre_levels g WHERE g.depth = 1
), read_genre AS (
  SELECT DISTINCT lower(g.genre) AS genre
  FROM book_reads r JOIN top_genre g ON g.book_id = r.book_id
  WHERE r.user_id = p_user AND extract(year FROM r.finished_on) = extract(year FROM p_today)
), read_author AS (
  -- Authors you've read lately (task 5.38, D-220): not followed Reading, their
  -- latest dated read of a live book within your window. n counts the live
  -- books read, any date, a reread once. max() skips an undated read, so an
  -- author read only undated has no latest read and is in no window.
  SELECT b.author_id, a.name, count(DISTINCT r.book_id)::int AS n, max(r.finished_on) AS last_read_on
  FROM book_reads r
  JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
  JOIN authors a ON a.id = b.author_id
  WHERE r.user_id = p_user
    AND NOT EXISTS (SELECT 1 FROM author_follows f
                    WHERE f.user_id = p_user AND f.author_id = b.author_id AND f.state = 'reading')
  GROUP BY b.author_id, a.name
  HAVING max(r.finished_on) >= p_today - make_interval(years => COALESCE(
           (SELECT rs.suggest_author_years FROM reading_settings rs WHERE rs.user_id = p_user), 3))
), new_book AS (
  -- Catch up (task 5.59): each series' new books, live with no status and dated
  -- after today, up to six months after the target ends (text compared, as
  -- coming_out: never cast), with the unread books before each (parked counts).
  SELECT n.series_id, n.series_position AS position, r.release_date,
         (SELECT count(*) FROM books e
          LEFT JOIN book_status es ON es.user_id = p_user AND es.book_id = e.id
          WHERE e.series_id = n.series_id AND e.deleted_at IS NULL AND e.series_position < n.series_position
            AND (es.status IS NULL OR es.status IN ('to_read', 'unlisted', 'parked')))::int AS to_go
  FROM books n
  JOIN releases r ON r.book_id = n.id
  CROSS JOIN span s
  WHERE n.deleted_at IS NULL AND n.series_id IS NOT NULL AND n.series_position IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM book_status st WHERE st.user_id = p_user AND st.book_id = n.id)
    AND r.release_date ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
    AND r.release_date > to_char(p_today, 'YYYY-MM-DD')
    AND r.release_date < to_char(s.ends + interval '6 months', 'YYYY-MM-DD')
), catch_up AS (
  -- Each earlier unread book, before the soonest new book of its series it comes before,
  -- if it is out: one whose own release is after today (text, as above) can't be read yet.
  SELECT DISTINCT ON (b.id) b.id AS book_id, b.title, n.position, n.release_date, n.to_go
  FROM new_book n
  JOIN book b ON b.series_id = n.series_id AND b.series_position < n.position
  WHERE (b.status IS NULL OR b.status IN ('to_read', 'unlisted'))
    AND NOT EXISTS (SELECT 1 FROM releases br
                    WHERE br.book_id = b.id AND br.release_date > to_char(p_today, 'YYYY-MM-DD'))
  ORDER BY b.id, n.release_date, n.position
), favourite AS (
  -- Books with a read ranked in a year's top ten (D-101), each once by its best such
  -- read: a book ranked in two years takes one turn (5.59b). A ranked read always has its date.
  SELECT DISTINCT ON (r.book_id)
         r.book_id, fb.title, fb.author_id, r.year_rank, extract(year FROM r.finished_on)::int AS year
  FROM read_events r JOIN books fb ON fb.id = r.book_id AND fb.deleted_at IS NULL
  WHERE r.user_id = p_user AND r.year_rank BETWEEN 1 AND 10 AND r.finished_on IS NOT NULL
  ORDER BY r.book_id, r.year_rank, r.finished_on DESC
), direct_genre AS (
  -- The own genre paths, the narrowest (5.59), one spelling whatever the case, of
  -- the to_read books and the favourites alone: the ids go in as one array, which
  -- the planner pushes through both views' GROUP BY book_id to book_genres, where
  -- a join would have it work out every book's every level first.
  SELECT g.book_id, lower(g.genre COLLATE "default") AS genre
  FROM book_genre_levels g
  WHERE g.direct
    AND g.book_id = ANY (ARRAY(SELECT b.id FROM book b WHERE b.status = 'to_read'
                               UNION SELECT f.book_id FROM favourite f))
), like_pair AS (
  -- Each to_read book with every favourite it is like, once a pair however many
  -- ways it matches (UNION): a favourite's turn (fav) needs all of them (5.59b).
  SELECT b.id AS book_id, f.book_id AS fav_id
  FROM book b JOIN favourite f ON f.author_id = b.author_id AND f.book_id <> b.id
  WHERE b.status = 'to_read'
  UNION
  SELECT b.id, fg.book_id
  FROM book b
  JOIN direct_genre g ON g.book_id = b.id
  JOIN direct_genre fg ON fg.genre = g.genre AND fg.book_id <> b.id
  JOIN favourite f ON f.book_id = fg.book_id
  WHERE b.status = 'to_read'
), like_fav AS (
  -- Each of those books with its best favourite: the lowest rank, then the latest year.
  SELECT DISTINCT ON (m.book_id) m.book_id, b.title AS book_title, f.title, f.year_rank, f.year
  FROM like_pair m JOIN favourite f ON f.book_id = m.fav_id JOIN book b ON b.id = m.book_id
  ORDER BY m.book_id, f.year_rank, f.year DESC, f.title, f.book_id
), cand AS (
  -- grp is the group; narrow picks the narrowest follow of a book next in
  -- several; ord is the place in its group before a book lands elsewhere;
  -- since is the day of the source Recommended ranks by (5.38c), groups 2-6 only;
  -- follow is the follow (kind:id) whose next book it is, groups 2-3 only (5.51).
  SELECT 1 AS grp, c.book_id,
         'Catch up: book ' || trim_scale(c.position::numeric) || ' is out ' || substr(c.release_date, 9, 2)::int || ' '
           || (ARRAY['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
                [substr(c.release_date, 6, 2)::int]
           || CASE WHEN left(c.release_date, 4) <> s.year::text THEN ' ' || left(c.release_date, 4) ELSE '' END
           || ' · ' || c.to_go || ' to go' AS detail,
         0 AS narrow, row_number() OVER (ORDER BY c.release_date, c.title, c.book_id) AS ord,
         NULL::date AS since, NULL AS follow
  FROM catch_up c CROSS JOIN span s
  UNION ALL
  SELECT 2, f.book_id,
         'Next in ' || f.name || ' · you''ve ' || CASE WHEN f.pass THEN 'reread ' ELSE 'read ' END
           || f.read || ' of ' || f.total AS detail,
         array_position(ARRAY['subseries', 'series', 'universe'], f.kind) AS narrow,
         row_number() OVER (ORDER BY f.last_read_on DESC NULLS LAST, f.name, f.entity_id) AS ord,
         f.last_read_on::date AS since, f.kind || ':' || f.entity_id AS follow
  FROM follow_next_for f WHERE f.kind IN ('subseries', 'series', 'universe')
  UNION ALL
  SELECT 3, f.book_id, 'Next on ' || f.name || ' · you''ve read ' || f.read || ' of ' || f.total, 0,
         row_number() OVER (ORDER BY f.last_read_on DESC NULLS LAST, f.name, f.entity_id), f.last_read_on::date,
         f.kind || ':' || f.entity_id
  FROM follow_next_for f WHERE f.kind = 'shelf'
  UNION ALL
  SELECT 4, f.book_id, 'More from ' || f.name || ' · you''ve read ' || f.read || ' of ' || f.total, 0,
         row_number() OVER (ORDER BY f.last_read_on DESC NULLS LAST, f.name, f.entity_id, f.rank), f.last_read_on::date,
         NULL
  FROM follow_queue f
  WHERE f.user_id = p_user AND f.kind = 'author' AND (f.status IS NULL OR f.status IN ('to_read', 'unlisted'))
  UNION ALL
  SELECT 5, b.id, 'You''ve read ' || ra.n || ' by ' || ra.name || ' · last in ' || extract(year FROM ra.last_read_on), 0,
         row_number() OVER (ORDER BY ra.last_read_on DESC, ra.name, ra.author_id, b.published_year NULLS LAST, b.title, b.id),
         ra.last_read_on::date, NULL
  FROM book b JOIN read_author ra ON ra.author_id = b.author_id
  WHERE (b.status IS NULL OR b.status IN ('to_read', 'unlisted'))
    AND NOT EXISTS (SELECT 1 FROM listed_level l WHERE l.user_id = p_user AND l.book_id = b.id AND l.level = 'on_deck')
  UNION ALL
  -- An On deck row's day added is its Eastern day (D-67), so it ties with a read finished that day.
  SELECT 6, b.id, 'On deck', 0, row_number() OVER (ORDER BY l.ordinal, b.id),
         (rp.added_at AT TIME ZONE 'America/New_York')::date, NULL
  FROM book b JOIN listed_level l ON l.user_id = p_user AND l.book_id = b.id
  LEFT JOIN reading_plan rp ON rp.user_id = p_user AND rp.book_id = b.id AND rp.period = 'on_deck'
  WHERE l.level = 'on_deck' AND b.status = CASE WHEN l.reread THEN 'read' ELSE 'to_read' END
  UNION ALL
  -- Owned and unread (5.59): an `own` copy on paper or as an audiobook, never a wanted one (D-249).
  SELECT 7, b.id,
         CASE WHEN o.paper AND o.audio THEN 'On your shelf in paper, and as an audiobook'
              WHEN o.paper THEN 'On your shelf in paper' ELSE 'Yours as an audiobook' END, 0,
         row_number() OVER (ORDER BY b.title, b.id), NULL::date, NULL
  FROM book b
  JOIN (SELECT oc.book_id, bool_or(oc.format = 'physical') AS paper, bool_or(oc.format = 'audio') AS audio
        FROM book_copies oc WHERE oc.state = 'own' GROUP BY oc.book_id) o ON o.book_id = b.id
  WHERE b.status IN ('to_read', 'unlisted')
  UNION ALL
  -- Like your favourites (5.59): each book under its best favourite; fav picks the ten.
  SELECT 8, m.book_id, 'Like ' || m.title || ', #' || m.year_rank || ' in ' || m.year, 0,
         row_number() OVER (ORDER BY m.year_rank, m.year DESC, m.book_title, m.book_id), NULL::date, NULL
  FROM like_fav m
  UNION ALL
  -- release_date is ISO text (5.7); it is compared and printed as text, never
  -- cast, so a malformed or impossible date (2027-02-30) can't fail the call.
  SELECT 9, b.id, 'Out ' || (ARRAY['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
                              [substr(r.release_date, 6, 2)::int]
                  || ' ' || substr(r.release_date, 9, 2)::int || ', ' || left(r.release_date, 4), 0,
         row_number() OVER (ORDER BY r.release_date, b.title, b.id), NULL::date, NULL
  FROM book b JOIN releases r ON r.book_id = b.id CROSS JOIN span s
  WHERE b.status = 'to_read' AND r.release_date ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
    AND r.release_date >= to_char(s.starts, 'YYYY-MM-DD') AND r.release_date < to_char(s.ends, 'YYYY-MM-DD')
  UNION ALL
  -- The last 90 days are today and the 89 before it, Eastern.
  SELECT 10, b.id, 'Added ' || to_char(b.added_at AT TIME ZONE 'America/New_York', 'FMMon FMDD, YYYY'), 0,
         row_number() OVER (ORDER BY b.added_at DESC, b.title, b.id), NULL::date, NULL
  FROM book b
  WHERE b.status = 'to_read'
    AND b.added_at >= (p_today - 89)::timestamp AT TIME ZONE 'America/New_York'
    AND b.added_at < (p_today + 1)::timestamp AT TIME ZONE 'America/New_York'
  UNION ALL
  SELECT 11, b.id, round(b.words / 1000.0) || 'k words · fits the ' || floor(p_room / 1000.0) || 'k left', 0,
         row_number() OVER (ORDER BY b.words DESC, b.title, b.id), NULL::date, NULL
  FROM book b
  WHERE b.status = 'to_read' AND b.words <= p_room
  UNION ALL
  SELECT 12, g.book_id, g.genres || ' · none read in ' || extract(year FROM p_today), 0,
         row_number() OVER (ORDER BY g.genres, g.title, g.book_id), NULL::date, NULL
  FROM (
    SELECT b.id AS book_id, b.title, string_agg(t.genre, ', ' ORDER BY t.genre) AS genres
    FROM book b JOIN top_genre t ON t.book_id = b.id
    WHERE b.status = 'to_read'
    GROUP BY b.id, b.title
    HAVING NOT bool_or(lower(t.genre) IN (SELECT genre FROM read_genre))
  ) g
  UNION ALL
  -- Waiting longest (5.59): every to_read book, the undated (loaded) first; picked
  -- keeps the first ten that no group above lists.
  SELECT 13, b.id,
         CASE WHEN b.added_at IS NULL THEN 'On your list since before the app'
              ELSE 'On your list since ' || to_char(b.added_at AT TIME ZONE 'America/New_York', 'FMMon FMDD, YYYY') END, 0,
         row_number() OVER (ORDER BY b.added_at NULLS FIRST, b.published_year NULLS LAST, b.title, b.id), NULL::date, NULL
  FROM book b
  WHERE b.status = 'to_read'
  UNION ALL
  -- Everything else (5.58), only when asked: a book any group lists is picked
  -- there. One planned outside the target is in, with its period for the
  -- sheet's *Move here*, as in groups 9-12 and the search.
  SELECT 14, b.id, NULL, 0, 0, NULL::date, NULL
  FROM book b
  WHERE p_rest AND b.status IN ('to_read', 'unlisted')
), live AS (
  -- A held book is dropped before its group is picked, so one also On deck
  -- lands there (group 6, on_deck, is exempt). NOT IN, not NOT EXISTS: beside
  -- the OR the planner can't make an anti join of either, and it ran the EXISTS
  -- once a candidate, where NOT IN hashes `held` once. held.id is books' key,
  -- never NULL, so the two say the same.
  SELECT c.*
  FROM cand c JOIN book b ON b.id = c.book_id
  WHERE c.grp = 6 OR c.book_id NOT IN (SELECT h.id FROM held h)
), early AS (
  -- Each book in its first group, picked in stages (5.59): a book past
  -- like_favourites' or waiting_longest's ten falls to the groups below.
  SELECT DISTINCT ON (c.book_id) c.*
  FROM live c
  WHERE c.grp < 8
  ORDER BY c.book_id, c.grp, c.narrow, c.ord
), fav AS (
  -- Like your favourites' ten, spread (5.59b): each favourite in turn takes two
  -- books, then the group's own order fills what is left. ord is the place among them.
  WITH RECURSIVE open AS (
    -- What the groups above left. The turns are taken over these alone.
    SELECT c.* FROM live c WHERE c.grp = 8 AND c.book_id NOT IN (SELECT e.book_id FROM early e)
  ), match AS (
    -- The favourites numbered in turn, best rank then latest year, each with its
    -- books by title. Its first ten are enough: with fewer than ten taken, the
    -- next one free is among them.
    SELECT * FROM (
      SELECT m.book_id, 'Like ' || f.title || ', #' || f.year_rank || ' in ' || f.year AS detail,
             dense_rank() OVER (ORDER BY f.year_rank, f.year DESC, f.title, f.book_id) AS turn,
             row_number() OVER (PARTITION BY f.book_id ORDER BY b.title, b.id) AS n
      FROM like_pair m
      JOIN open o ON o.book_id = m.book_id
      JOIN book b ON b.id = m.book_id
      JOIN favourite f ON f.book_id = m.fav_id
    ) x WHERE x.n <= 10
  ), turns AS (
    -- One step a favourite: the first two of its books no turn before it took.
    SELECT 0::bigint AS turn, '{}'::text[] AS took, '{}'::text[] AS taken
    UNION ALL
    SELECT t.turn + 1, x.took, t.taken || x.took
    FROM turns t
    CROSS JOIN LATERAL (
      SELECT ARRAY(SELECT m.book_id FROM match m
                   WHERE m.turn = t.turn + 1 AND m.book_id <> ALL (t.taken)
                   ORDER BY m.n LIMIT 2) AS took
    ) x
    WHERE cardinality(t.taken) < 10 AND t.turn < (SELECT max(m.turn) FROM match m)
  ), taken AS (
    SELECT m.book_id, m.detail, m.turn, m.n
    FROM turns t JOIN match m ON m.turn = t.turn AND m.book_id = ANY (t.took)
  )
  SELECT o.grp, o.book_id, COALESCE(k.detail, o.detail) AS detail, o.narrow,
         row_number() OVER (ORDER BY k.turn NULLS LAST, k.n, o.ord) AS ord, o.since, o.follow
  FROM open o LEFT JOIN taken k ON k.book_id = o.book_id
  ORDER BY ord LIMIT 10
), mid AS (
  SELECT DISTINCT ON (c.book_id) c.*
  FROM live c
  WHERE c.grp BETWEEN 9 AND 12
    AND c.book_id NOT IN (SELECT e.book_id FROM early e UNION ALL SELECT f.book_id FROM fav f)
  ORDER BY c.book_id, c.grp, c.narrow, c.ord
), late AS (
  SELECT c.* FROM live c
  WHERE c.grp = 13
    AND c.book_id NOT IN (SELECT e.book_id FROM early e UNION ALL SELECT f.book_id FROM fav f
                          UNION ALL SELECT m.book_id FROM mid m)
  ORDER BY c.ord LIMIT 10
), picked AS (
  SELECT * FROM early UNION ALL SELECT * FROM fav UNION ALL SELECT * FROM mid UNION ALL SELECT * FROM late
  UNION ALL
  SELECT c.* FROM live c
  WHERE c.grp = 14
    AND c.book_id NOT IN (SELECT e.book_id FROM early e UNION ALL SELECT f.book_id FROM fav f
                          UNION ALL SELECT m.book_id FROM mid m UNION ALL SELECT l.book_id FROM late l)
), rec_source AS (
  -- Recommended (5.38c): each book's catch-up (5.59), else its most recent
  -- source among groups 2-6.
  SELECT DISTINCT ON (c.book_id) c.*
  FROM live c
  WHERE c.grp <= 6
  ORDER BY c.book_id, c.grp = 1 DESC, c.since DESC NULLS LAST, c.grp, c.narrow, c.ord
), rec AS (
  SELECT r.book_id, r.grp, r.detail,
         row_number() OVER (ORDER BY r.grp = 1 DESC, r.since DESC NULLS LAST, r.grp, r.ord, r.book_id)::int AS rec_rank
  FROM rec_source r
), follows AS (
  -- Every follow a book is the next of for the target (5.51), so the sheet can
  -- ask for that follow's next once the book is placed (planNext).
  SELECT c.book_id, array_agg(DISTINCT c.follow ORDER BY c.follow) AS follows
  FROM live c WHERE c.follow IS NOT NULL
  GROUP BY c.book_id
)
SELECT p.book_id,
       (ARRAY['catch_up', 'next_in_series', 'next_on_shelf', 'from_author', 'from_read_author', 'on_deck',
              'owned_unread', 'like_favourites', 'coming_out', 'recently_added', 'fits_room', 'genre_change',
              'waiting_longest', 'everything'])[p.grp],
       p.detail,
       row_number() OVER (PARTITION BY p.grp ORDER BY p.ord)::int,
       b.status, COALESCE(b.status = 'unlisted', false), COALESCE(l.period, rr.period), b.words, b.word_source,
       r.rec_rank,
       (ARRAY['catch_up', 'next_in_series', 'next_on_shelf', 'from_author', 'from_read_author', 'on_deck'])[r.grp],
       r.detail, fo.follows
FROM picked p
JOIN book b ON b.id = p.book_id
LEFT JOIN listed_level l ON l.user_id = p_user AND l.book_id = p.book_id
-- A pass's Read book (5.51) carries its planned reread's period, if any, for *Move here*.
LEFT JOIN LATERAL (
  SELECT pp.period FROM plan_period pp
  WHERE b.status = 'read' AND pp.user_id = p_user AND pp.book_id = p.book_id AND pp.reread
  ORDER BY pp.level = 'on_deck', pp.year, pp.quarter NULLS LAST
  LIMIT 1
) rr ON true
LEFT JOIN rec r ON r.book_id = p.book_id
LEFT JOIN follows fo ON fo.book_id = p.book_id
ORDER BY p.grp, p.ord
$$;

-- plan_sheet's thirteen groups, with no filter in force: what the sheet opens on.
DROP FUNCTION IF EXISTS plan_suggestions(text, text, bigint, date) CASCADE;
CREATE OR REPLACE FUNCTION plan_suggestions(p_user text, p_target text, p_room bigint, p_today date)
RETURNS TABLE (book_id text, reason text, detail text, rank int, status text, unlisted boolean,
               period text, words int, word_source text, rec_rank int, rec_reason text, rec_detail text,
               follows text[])
LANGUAGE sql STABLE AS $$
SELECT * FROM plan_sheet(p_user, p_target, p_room, p_today, false)
$$;

-- A show's progress and state, derived from its seasons exactly as run_progress
-- is from issues (task 8.1, TASK-182; data model 2.5b, 2.20, DIAGRAMS 8b). Nothing
-- here is stored (hard rule 2): no season count, episode total or state column.
-- One row per live show (hard rule 4), no user_id (D-91). Only seasons numbered
-- 1 and up count: season 0 is TMDB's Specials, which would hold a show back from
-- caught_up. state reads title_status FIRST: `dropped` and `parked` (D-105) are
-- the only show-level statuses stored, decisions rather than consequences of the
-- seasons. Otherwise:
--   unknown    no season known yet
--   caught_up  every season watched, the show returning (or in production):
--              waiting for a new season (2.20)
--   watched    every season watched, the show over (or its status unknown)
--   watching   a season watched or under way
--   to_watch   nothing started
-- next_season is the first season not watched, NULL when every one is.
CREATE OR REPLACE VIEW show_progress AS
WITH counted AS (
  SELECT
    t.id AS title_id,
    t.tmdb_status,
    COUNT(s.id)::int                                                  AS total_seasons,
    COALESCE(SUM(s.episode_count), 0)::int                            AS total_episodes,
    COUNT(s.id) FILTER (WHERE ss.status = 'watched')::int             AS watched_seasons,
    COUNT(s.id) FILTER (WHERE ss.status = 'watching')::int            AS watching_seasons,
    MIN(s.season_number) FILTER (WHERE ss.status IS DISTINCT FROM 'watched') AS next_season
  FROM titles t
  LEFT JOIN seasons s        ON s.title_id = t.id AND s.season_number >= 1
  LEFT JOIN season_status ss ON ss.season_id = s.id
  WHERE t.kind = 'tv' AND t.deleted_at IS NULL
  GROUP BY t.id, t.tmdb_status
)
SELECT
  c.title_id, c.total_seasons, c.total_episodes, c.watched_seasons, c.next_season,
  CASE
    WHEN ts.status IN ('dropped', 'parked')          THEN ts.status
    WHEN c.total_seasons = 0                         THEN 'unknown'
    WHEN c.watched_seasons = c.total_seasons
         AND c.tmdb_status IN ('Returning Series', 'In Production') THEN 'caught_up'
    WHEN c.watched_seasons = c.total_seasons         THEN 'watched'
    WHEN c.watched_seasons > 0 OR c.watching_seasons > 0 THEN 'watching'
    ELSE 'to_watch'
  END AS state
FROM counted c
LEFT JOIN title_status ts ON ts.title_id = c.title_id;

-- A franchise's progress over films and shows together (task 8.1). A live title
-- counts as watched when it is a film with status `watched`, or a show whose
-- show_progress state is `watched` or `caught_up` (everything out so far seen).
-- No user_id (D-91); soft-deleted titles count nowhere (hard rule 4).
CREATE OR REPLACE VIEW franchise_progress AS
SELECT
  f.id AS franchise_id, f.name,
  COUNT(t.id)::int AS total_titles,
  COUNT(t.id) FILTER (
    WHERE (t.kind = 'movie' AND ts.status = 'watched')
       OR (t.kind = 'tv' AND sp.state IN ('watched', 'caught_up'))
  )::int AS watched_titles
FROM franchises f
LEFT JOIN franchise_titles ft ON ft.franchise_id = f.id
LEFT JOIN titles t            ON t.id = ft.title_id AND t.deleted_at IS NULL
LEFT JOIN title_status ts     ON ts.title_id = t.id
LEFT JOIN show_progress sp    ON sp.title_id = t.id
GROUP BY f.id, f.name;

-- A franchise's progress with its children's titles in it (task 8.5, TASK-194): franchise_progress counts a
-- franchise's own titles only, so a parent that holds its titles in children (one level, 2.5d) would read 0 of 0.
-- Each live title is counted once however many of the franchise and its children hold it, by the rule above.
-- Only the franchise page and the index read it: Position keeps franchise_progress (D-179), so its count is unchanged.
CREATE OR REPLACE VIEW franchise_tree_progress AS
SELECT
  f.id AS franchise_id, f.name,
  COUNT(t.id)::int AS total_titles,
  COUNT(t.id) FILTER (
    WHERE (t.kind = 'movie' AND ts.status = 'watched')
       OR (t.kind = 'tv' AND sp.state IN ('watched', 'caught_up'))
  )::int AS watched_titles
FROM franchises f
LEFT JOIN LATERAL (
  SELECT DISTINCT ft.title_id
  FROM franchise_titles ft
  JOIN franchises m ON m.id = ft.franchise_id
  WHERE m.id = f.id OR m.parent_id = f.id
) held ON true
LEFT JOIN titles t         ON t.id = held.title_id AND t.deleted_at IS NULL
LEFT JOIN title_status ts  ON ts.title_id = t.id
LEFT JOIN show_progress sp ON sp.title_id = t.id
GROUP BY f.id, f.name;

-- An album's progress (task 9.1, TASK-228; data model 2.21): its release type,
-- year, status and track counts, derived from the catalog and the status rows,
-- never stored (hard rule 2). One row per live album of a live artist (hard
-- rule 4), no user_id (D-91). release_type reads MusicBrainz's types, case aside:
-- a Compilation secondary type first, then Live, then any other secondary type
-- (Soundtrack, Remix …) is `other`; with none, the primary type: Album is
-- `studio`, EP `ep`, Single `single`, anything else or none `other`. The year is
-- first_release_date's first four characters. An album with no status row is
-- `to_listen`. A track with no album_track_status row is unmarked.
CREATE OR REPLACE VIEW album_progress AS
SELECT
  al.id AS album_id,
  al.artist_id,
  CASE
    WHEN EXISTS (SELECT 1 FROM unnest(al.secondary_types) s WHERE lower(s) = 'compilation') THEN 'compilation'
    WHEN EXISTS (SELECT 1 FROM unnest(al.secondary_types) s WHERE lower(s) = 'live')        THEN 'live'
    WHEN cardinality(al.secondary_types) > 0                  THEN 'other'
    WHEN lower(al.primary_type) = 'album'                     THEN 'studio'
    WHEN lower(al.primary_type) = 'ep'                        THEN 'ep'
    WHEN lower(al.primary_type) = 'single'                    THEN 'single'
    ELSE 'other'
  END AS release_type,
  left(al.first_release_date, 4)::int AS release_year,
  COALESCE(st.status, 'to_listen') AS status,
  COALESCE(tr.total_tracks, 0)    AS total_tracks,
  COALESCE(tr.listened_tracks, 0) AS listened_tracks,
  COALESCE(tr.skipped_tracks, 0)  AS skipped_tracks
FROM albums al
JOIN artists ar ON ar.id = al.artist_id AND ar.deleted_at IS NULL
LEFT JOIN album_status st ON st.album_id = al.id
LEFT JOIN LATERAL (
  SELECT
    COUNT(*)::int                                          AS total_tracks,
    COUNT(*) FILTER (WHERE ts.status = 'listened')::int    AS listened_tracks,
    COUNT(*) FILTER (WHERE ts.status = 'skipped')::int     AS skipped_tracks
  FROM album_tracks t
  LEFT JOIN album_track_status ts ON ts.track_id = t.id
  WHERE t.album_id = al.id
) tr ON true
WHERE al.deleted_at IS NULL;

-- An artist's progress (task 9.1, TASK-228): how many of the artist's live
-- albums count, and how many of those are listened. An album counts when its
-- release type is one the follow chose (studio albums alone with no follow,
-- the follow's default) and it isn't `not_for_me`; `skipped` and `parked` still
-- count. Listened is the album's status, so an album listened twice (two
-- listen_events rows) counts once. One row per live artist, no user_id (D-91).
CREATE OR REPLACE VIEW artist_progress AS
SELECT
  ar.id AS artist_id,
  COUNT(ap.album_id)::int                                    AS listed_albums,
  COUNT(ap.album_id) FILTER (WHERE ap.status = 'listened')::int AS listened_albums
FROM artists ar
LEFT JOIN artist_follows af ON af.artist_id = ar.id
LEFT JOIN album_progress ap
  ON ap.artist_id = ar.id
 AND ap.status <> 'not_for_me'
 AND ap.release_type = ANY (COALESCE(af.release_types, ARRAY['studio']::text[]))
WHERE ar.deleted_at IS NULL
GROUP BY ar.id;

-- Indexes that matter at 10k issues.
CREATE INDEX IF NOT EXISTS runs_block_seq   ON runs (block_id, sequence);
CREATE INDEX IF NOT EXISTS progress_user    ON issue_progress (user_id);
-- Book title search (listBooks: title ILIKE '%q%') and task 1.4's near-duplicate
-- check both need trigrams. The old books_title_trgm was a btree on lower(title)
-- that neither could use, whatever its name said (R2 L-2).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'books_title_trgm') THEN
    DROP INDEX books_title_trgm;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS books_title_gin_trgm ON books USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS status_user_year ON book_status (user_id, (extract(year FROM finished_on)));

-- Planner statistics, last. Every view filters deleted_at (task 0.4), and a
-- column added by a migration has no statistics until something ANALYZEs it;
-- Neon's autovacuum may never get there on a database that scales to zero.
-- Without them the planner takes runs and run_issues for one row each and nests
-- loops over all 10k placements: the comics pages ran past Vercel's 300 s limit
-- on a preview of live (2026-10-02) and finished once analyzed (the run list
-- still took 5.8 s of query time until task 0.9 fixed the views). Every path
-- that changes the schema or reloads data applies this file afterwards (Release,
-- the preview build, load.ps1/.sh, test:db:reset), so this is where it goes.
-- Public tables only: a bare ANALYZE warns once per system catalog it may not touch.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT format('%I.%I', schemaname, tablename) FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE 'ANALYZE ' || t;
  END LOOP;
END $$;
