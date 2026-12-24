-- test_views.sql — assertions for derived views, run against any database that
-- has the schema and etl/views.sql applied. Everything happens inside one
-- transaction that is rolled back, so it is safe against a loaded database.
--
-- The nightly backup runs it on a restored dump of production, so every
-- assertion must hold with a real ledger's rows present. A fixture reader sees
-- the real rows of a table with no user_id (subseries_follows, releases): every
-- fixture id starts 'zz-', so leave out the real rows such a table brings, and
-- only those. test/views-real-data.test.ts runs this file on real-looking rows.
--
--   psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f etl/test_views.sql
--
-- A failing assertion raises and psql exits non-zero. Silence means pass.
-- Port into vitest when task 0.1 lands; keep the fixtures.

BEGIN;

INSERT INTO runs (id, title) VALUES
  ('zz-test-span',  'Span fixture'),
  ('zz-test-empty', 'Empty fixture');

-- Reading order deliberately interleaves two series, leaves a gap, includes a
-- point issue, a freeform label, a label with a trailing subtitle, a
-- year-less series, and a prologue that was published after the run began.
INSERT INTO issues (id, label, cover_date, cover_date_source) VALUES
  ('zz-i01', 'Zz Dark Reign: The Cabal', '2009-06-01', 'metron'),
  ('zz-i02', 'Zz Avengers (1998) #1', '1998-02-01', 'metron'),
  ('zz-i03', 'Zz Thunderbolts (1997) #1', '1997-04-01', 'metron'),
  ('zz-i04', 'Zz Avengers (1998) #2', '1998-03-01', 'metron'),
  ('zz-i05', 'Zz Thunderbolts (1997) #2', '1997-05-01', 'hand'),
  ('zz-i06', 'Zz Avengers (1998) #3', '1998-04-01', 'metron'),
  ('zz-i07', 'Zz Avengers (1998) #5', NULL, NULL),
  ('zz-i08', 'Zz Avengers (1998) #3.1', NULL, NULL),
  ('zz-i09', 'Zz Marvel Graphic Novel (1982) #27 - Emperor Doom', '1987-01-01', 'metron'),
  ('zz-i10', 'Zz FF #1', '2011-05-01', 'metron');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-test-span',  1, 'zz-i01'),
  ('zz-test-span',  2, 'zz-i02'),
  ('zz-test-span',  3, 'zz-i03'),
  ('zz-test-span',  4, 'zz-i04'),
  ('zz-test-span',  5, 'zz-i05'),
  ('zz-test-span',  6, 'zz-i06'),
  ('zz-test-span',  7, 'zz-i07'),
  ('zz-test-span',  8, 'zz-i08'),
  ('zz-test-span',  9, 'zz-i09'),
  ('zz-test-span', 10, 'zz-i10');

DO $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM run_span WHERE run_id = 'zz-test-span';

  IF s.series_issues IS DISTINCT FROM
     'Zz Dark Reign: The Cabal; Zz Avengers (1998) #1-3, 5, 3.1; Zz Thunderbolts (1997) #1-2; '
     || 'Zz Marvel Graphic Novel (1982) #27 - Emperor Doom; Zz FF #1' THEN
    RAISE EXCEPTION 'run_span.series_issues wrong: %', s.series_issues;
  END IF;
  IF s.issue_count <> 10 OR s.dated_issues <> 8 THEN
    RAISE EXCEPTION 'run_span counts wrong: % issues, % dated', s.issue_count, s.dated_issues;
  END IF;
  -- Earliest and latest cover date, not first and last in reading order.
  IF s.start_year <> 1987 OR s.end_year <> 2011 THEN
    RAISE EXCEPTION 'run_span years wrong: %-%', s.start_year, s.end_year;
  END IF;

  SELECT * INTO s FROM run_span WHERE run_id = 'zz-test-empty';
  IF s.run_id IS NULL OR s.issue_count <> 0 OR s.series_issues IS NOT NULL
     OR s.start_year IS NOT NULL THEN
    RAISE EXCEPTION 'run_span should return an empty row for a run with no issues';
  END IF;
END $$;

-- The regression this view exists for: editing a run's issues must change its
-- summary with no other write. Under the old stored columns this failed.
INSERT INTO issues (id, label, cover_date, cover_date_source) VALUES
  ('zz-i11', 'Zz Avengers (1998) #4', '2014-01-01', 'hand');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('zz-test-span', 11, 'zz-i11');
DELETE FROM run_issues WHERE run_id = 'zz-test-span' AND sequence = 10;

DO $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM run_span WHERE run_id = 'zz-test-span';
  IF s.series_issues IS DISTINCT FROM
     'Zz Dark Reign: The Cabal; Zz Avengers (1998) #1-5, 3.1; Zz Thunderbolts (1997) #1-2; '
     || 'Zz Marvel Graphic Novel (1982) #27 - Emperor Doom' THEN
    RAISE EXCEPTION 'run_span did not follow an issue edit: %', s.series_issues;
  END IF;
  IF s.end_year <> 2014 THEN
    RAISE EXCEPTION 'run_span end_year did not follow an issue edit: %', s.end_year;
  END IF;
END $$;

-- Point issues are listed as written: #605.1 and #605.10 are equal numbers but
-- two issues, so both appear, in a fixed order whatever the insert order
-- (task 0.9 review). Integers still collapse into ranges.
INSERT INTO runs (id, title) VALUES ('zz-test-points', 'Points fixture');
INSERT INTO issues (id, label) VALUES
  ('zz-p1', 'Zz Points (2001) #605.10'),
  ('zz-p2', 'Zz Points (2001) #605.1'),
  ('zz-p3', 'Zz Points (2001) #2'),
  ('zz-p4', 'Zz Points (2001) #1');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-test-points', 1, 'zz-p1'),
  ('zz-test-points', 2, 'zz-p2'),
  ('zz-test-points', 3, 'zz-p3'),
  ('zz-test-points', 4, 'zz-p4');

DO $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM run_span WHERE run_id = 'zz-test-points';
  IF s.series_issues IS DISTINCT FROM 'Zz Points (2001) #1-2, 605.1, 605.10' THEN
    RAISE EXCEPTION 'run_span dropped or reordered an equal-valued point issue: %', s.series_issues;
  END IF;
END $$;

-- The schema refuses a date without a source, and a source without a date.
DO $$
BEGIN
  BEGIN
    INSERT INTO issues (id, label, cover_date) VALUES ('zz-i99', 'Zz X #1', '2000-01-01');
    RAISE EXCEPTION 'cover_date without cover_date_source was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO issues (id, label, story_title) VALUES ('zz-i98', 'Zz X #2', 'Untitled source');
    RAISE EXCEPTION 'story_title without story_title_source was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO issues (id, label) VALUES ('zz-i97', 'Zz Avengers (1998) #1');
    RAISE EXCEPTION 'a second issue row with the same label was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO creators (id, name) VALUES ('zz-c-bad', 'Bad');
    INSERT INTO issue_credits (issue_id, creator_id, role, source)
    VALUES ('zz-i02', 'zz-c-bad', 'editor', 'metron');
    RAISE EXCEPTION 'issue_credits role outside the six was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE runs SET why_source = 'ai' WHERE id = 'zz-test-span';
    RAISE EXCEPTION 'why_source outside hand/claude was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

-- Read state belongs to the placement (data model 2.14, task 0.8a). One
-- issue in two runs of one track, read in A: unread in B, read once in the track.
INSERT INTO users (id, name) VALUES ('zz-user', 'Fixture reader');
INSERT INTO tracks (id, name) VALUES ('zz-track', 'Fixture track');
INSERT INTO runs (id, title) VALUES ('zz-run-a', 'Run A'), ('zz-run-b', 'Run B');
INSERT INTO run_tracks (run_id, track_id) VALUES ('zz-run-a', 'zz-track'), ('zz-run-b', 'zz-track');
INSERT INTO issues (id, label) VALUES
  ('zz-x1', 'Zz Crossover (2000) #1'), ('zz-a2', 'Zz Alpha (2000) #2'), ('zz-b2', 'Zz Beta (2000) #2');
INSERT INTO run_issues (run_id, sequence, issue_id, type) VALUES
  ('zz-run-a', 1, 'zz-x1', 'core'), ('zz-run-a', 2, 'zz-a2', 'core'),
  ('zz-run-b', 1, 'zz-b2', 'core'), ('zz-run-b', 2, 'zz-x1', 'optional');
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues WHERE run_id = 'zz-run-a' AND issue_id = 'zz-x1';

DO $$
DECLARE a record; b record; t record; got text[];
BEGIN
  SELECT * INTO a FROM run_progress WHERE user_id = 'zz-user' AND run_id = 'zz-run-a';
  SELECT * INTO b FROM run_progress WHERE user_id = 'zz-user' AND run_id = 'zz-run-b';
  IF a.read_issues <> 1 OR b.read_issues <> 0 OR a.total_issues <> 2 OR b.total_issues <> 2 THEN
    RAISE EXCEPTION 'a read in run A should leave run B unread: a %/%, b %/%',
      a.read_issues, a.total_issues, b.read_issues, b.total_issues;
  END IF;
  SELECT run_ids INTO got FROM issue_read_runs WHERE user_id = 'zz-user' AND issue_id = 'zz-x1';
  IF got IS DISTINCT FROM ARRAY['zz-run-a'] THEN
    RAISE EXCEPTION 'issue_read_runs for a read in A should be {zz-run-a}, got %', got;
  END IF;
  SELECT * INTO t FROM track_progress WHERE user_id = 'zz-user' AND track_id = 'zz-track';
  IF t.total_issues <> 3 OR t.read_issues <> 1 THEN
    RAISE EXCEPTION 'track_progress should count the shared issue once, read via A: %/%',
      t.read_issues, t.total_issues;
  END IF;
END $$;

-- Read in B as well: two placements read, still one issue read in the track.
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues WHERE run_id = 'zz-run-b' AND issue_id = 'zz-x1';
DO $$
DECLARE t record; got text[];
BEGIN
  SELECT * INTO t FROM track_issue_counts WHERE user_id = 'zz-user' AND track_id = 'zz-track';
  IF t.total_issues <> 3 OR t.read_issues <> 1 THEN
    RAISE EXCEPTION 'track_issue_counts double-counted an issue read in two runs: %/%',
      t.read_issues, t.total_issues;
  END IF;
  SELECT run_ids INTO got FROM issue_read_runs WHERE user_id = 'zz-user' AND issue_id = 'zz-x1';
  IF got IS DISTINCT FROM ARRAY['zz-run-a', 'zz-run-b'] THEN
    RAISE EXCEPTION 'issue_read_runs should list both runs, got %', got;
  END IF;
END $$;

-- A soft-deleted placement keeps its read row but drops out of the hint (R3-06);
-- restoring it brings the run back.
UPDATE run_issues SET deleted_at = now() WHERE run_id = 'zz-run-b' AND issue_id = 'zz-x1';
DO $$
BEGIN
  IF (SELECT run_ids FROM issue_read_runs WHERE user_id = 'zz-user' AND issue_id = 'zz-x1')
     IS DISTINCT FROM ARRAY['zz-run-a'] THEN
    RAISE EXCEPTION 'issue_read_runs still lists a soft-deleted placement';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM issue_progress p JOIN run_issues ri ON ri.id = p.placement_id
                 WHERE ri.run_id = 'zz-run-b' AND ri.issue_id = 'zz-x1') THEN
    RAISE EXCEPTION 'soft-deleting a placement lost its read row';
  END IF;
END $$;
UPDATE run_issues SET deleted_at = NULL WHERE run_id = 'zz-run-b' AND issue_id = 'zz-x1';

-- Reordering a run moves sequences, not ids: one UPDATE that passes through
-- taken slots works because (run_id, sequence) is deferred (R0-15), and every
-- read row still points at the same issue. IMMEDIATE forces the deferred check
-- here; the ROLLBACK at the end would otherwise never run it.
UPDATE run_issues SET sequence = sequence + 1 WHERE run_id = 'zz-run-a';
SET CONSTRAINTS run_issues_run_id_sequence_unique IMMEDIATE;
SET CONSTRAINTS run_issues_run_id_sequence_unique DEFERRED;
DO $$
BEGIN
  IF (SELECT ri.issue_id || '@' || ri.sequence FROM issue_progress p
      JOIN run_issues ri ON ri.id = p.placement_id
      WHERE p.user_id = 'zz-user' AND ri.run_id = 'zz-run-a') IS DISTINCT FROM 'zz-x1@2' THEN
    RAISE EXCEPTION 'reordering a run moved a read mark off its issue';
  END IF;
  IF (SELECT read_issues FROM run_progress WHERE user_id = 'zz-user' AND run_id = 'zz-run-a') <> 1 THEN
    RAISE EXCEPTION 'reordering a run changed its read count';
  END IF;
END $$;

-- Scope: an issue is read in a block or track when a placement of it *inside*
-- that scope is read. zz-s-x sits in both block runs and is read in both (one
-- issue); zz-s-y is read only in zz-s-out, outside the block and the track.
INSERT INTO tracks (id, name) VALUES ('zz-tr-s', 'Scope track');
INSERT INTO blocks (id, track_id, number) VALUES ('zz-tr-s-b1', 'zz-tr-s', 1);
INSERT INTO runs (id, title, block_id) VALUES
  ('zz-s-in1', 'Scope in 1', 'zz-tr-s-b1'), ('zz-s-in2', 'Scope in 2', 'zz-tr-s-b1'),
  ('zz-s-out', 'Scope out', NULL);
INSERT INTO run_tracks (run_id, track_id) VALUES ('zz-s-in1', 'zz-tr-s'), ('zz-s-in2', 'zz-tr-s');
INSERT INTO issues (id, label) VALUES ('zz-s-x', 'Zz Scope (2004) #1'), ('zz-s-y', 'Zz Scope (2004) #2');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-s-in1', 1, 'zz-s-x'), ('zz-s-in1', 2, 'zz-s-y'), ('zz-s-in2', 1, 'zz-s-x'),
  ('zz-s-out', 1, 'zz-s-y');
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues
  WHERE (run_id, issue_id) IN (('zz-s-in1', 'zz-s-x'), ('zz-s-in2', 'zz-s-x'), ('zz-s-out', 'zz-s-y'));
DO $$
DECLARE c record;
BEGIN
  SELECT * INTO c FROM block_issue_counts WHERE user_id = 'zz-user' AND block_id = 'zz-tr-s-b1';
  IF c.total_issues <> 2 OR c.read_issues <> 1 THEN
    RAISE EXCEPTION 'block_issue_counts scope wrong: %/% (want 1/2)', c.read_issues, c.total_issues;
  END IF;
  SELECT * INTO c FROM block_progress WHERE user_id = 'zz-user' AND block_id = 'zz-tr-s-b1';
  IF c.total_issues <> 2 OR c.read_issues <> 1 THEN
    RAISE EXCEPTION 'block_progress scope wrong: %/% (want 1/2)', c.read_issues, c.total_issues;
  END IF;
  SELECT * INTO c FROM track_issue_counts WHERE user_id = 'zz-user' AND track_id = 'zz-tr-s';
  IF c.total_issues <> 2 OR c.read_issues <> 1 THEN
    RAISE EXCEPTION 'track_issue_counts counted a read from outside the track: %/%',
      c.read_issues, c.total_issues;
  END IF;
END $$;

-- A prerequisite whose issues are read only *elsewhere* is unfinished: the
-- dependent stays blocked (data model 2.14).
INSERT INTO runs (id, title) VALUES
  ('zz-pq-p', 'Prereq read elsewhere'), ('zz-pq-d', 'Depends on it'), ('zz-pq-e', 'Elsewhere');
INSERT INTO issues (id, label) VALUES ('zz-pq1', 'Zz Prereq Elsewhere (2005) #1');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-pq-p', 1, 'zz-pq1'), ('zz-pq-e', 1, 'zz-pq1');
INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('zz-pq-d', 'zz-pq-p', 'hard');
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues WHERE run_id = 'zz-pq-e' AND issue_id = 'zz-pq1';
DO $$
BEGIN
  IF (SELECT readiness FROM run_readiness WHERE user_id = 'zz-user' AND run_id = 'zz-pq-d')
     IS DISTINCT FROM 'blocked' THEN
    RAISE EXCEPTION 'a prerequisite read only in another run should still block';
  END IF;
  IF (SELECT read_issues FROM run_progress WHERE user_id = 'zz-user' AND run_id = 'zz-pq-p') <> 0 THEN
    RAISE EXCEPTION 'the prerequisite run counted a read from another run';
  END IF;
END $$;

-- First read across runs (S-15). first_read_at skips undated reads and is NULL
-- when every read is; first_read_precision is that read's precision.
--   zz-fr1: undated in a, approximate 2020-07-01 in b    -> 2020-07-01 approximate
--   zz-fr2: approximate 2019-07-01 in a, exact 2021 in b -> 2019-07-01 approximate
--   zz-fr3: undated in a only                            -> NULL none
--   zz-fr4: approximate and exact on the same day        -> exact
INSERT INTO runs (id, title) VALUES ('zz-fr-a', 'First read A'), ('zz-fr-b', 'First read B');
INSERT INTO issues (id, label) VALUES
  ('zz-fr1', 'Zz First (2006) #1'), ('zz-fr2', 'Zz First (2006) #2'),
  ('zz-fr3', 'Zz First (2006) #3'), ('zz-fr4', 'Zz First (2006) #4');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-fr-a', 1, 'zz-fr1'), ('zz-fr-a', 2, 'zz-fr2'), ('zz-fr-a', 3, 'zz-fr3'), ('zz-fr-a', 4, 'zz-fr4'),
  ('zz-fr-b', 1, 'zz-fr1'), ('zz-fr-b', 2, 'zz-fr2'), ('zz-fr-b', 3, 'zz-fr4');
INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT 'zz-user', ri.id, v.at::timestamptz, v.precision
  FROM (VALUES
    ('zz-fr-a', 'zz-fr1', NULL, 'none'),        ('zz-fr-b', 'zz-fr1', '2020-07-01', 'approximate'),
    ('zz-fr-a', 'zz-fr2', '2019-07-01', 'approximate'), ('zz-fr-b', 'zz-fr2', '2021-03-05', 'exact'),
    ('zz-fr-a', 'zz-fr3', NULL, 'none'),
    ('zz-fr-a', 'zz-fr4', '2018-07-01', 'approximate'), ('zz-fr-b', 'zz-fr4', '2018-07-01', 'exact')
  ) AS v(run_id, issue_id, at, precision)
  JOIN run_issues ri ON ri.run_id = v.run_id AND ri.issue_id = v.issue_id;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('zz-fr1', '2020-07-01'::date, 'approximate', ARRAY['zz-fr-b', 'zz-fr-a']),
    ('zz-fr2', '2019-07-01'::date, 'approximate', ARRAY['zz-fr-a', 'zz-fr-b']),
    ('zz-fr3', NULL::date,         'none',        ARRAY['zz-fr-a']),
    ('zz-fr4', '2018-07-01'::date, 'exact',       ARRAY['zz-fr-a', 'zz-fr-b'])
  ) AS v(issue_id, at, precision, runs) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM issue_read_runs x
      WHERE x.user_id = 'zz-user' AND x.issue_id = r.issue_id
        AND x.first_read_at::date IS NOT DISTINCT FROM r.at
        AND x.first_read_precision = r.precision
        AND x.run_ids = r.runs) THEN
      RAISE EXCEPTION 'issue_read_runs for % wrong: %', r.issue_id,
        (SELECT row_to_json(x) FROM issue_read_runs x WHERE x.user_id = 'zz-user' AND x.issue_id = r.issue_id);
    END IF;
  END LOOP;
END $$;

-- A run's finish date comes from its own placements: reading the same issue
-- later in another run does not move it.
INSERT INTO runs (id, title) VALUES ('zz-fin-r', 'Finished'), ('zz-fin-o', 'Other');
INSERT INTO issues (id, label) VALUES ('zz-fin1', 'Zz Finish (2007) #1');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('zz-fin-r', 1, 'zz-fin1'), ('zz-fin-o', 1, 'zz-fin1');
INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT 'zz-user', id, CASE run_id WHEN 'zz-fin-r' THEN '2015-01-10'::timestamptz ELSE '2022-01-10'::timestamptz END, 'exact'
  FROM run_issues WHERE issue_id = 'zz-fin1';
DO $$
BEGIN
  IF (SELECT finished_at::date FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-fin-r')
     IS DISTINCT FROM '2015-01-10'::date THEN
    RAISE EXCEPTION 'run_state.finished_at took a read from another run';
  END IF;
END $$;

-- A run's start (task 1.17, data model 2.18) is the earliest dated read of its own
-- placements: an earlier read of the same issue in another run doesn't move it,
-- an undated ('none') read doesn't count, and it is there while unread remain.
-- A run whose only reads are undated has none.
INSERT INTO runs (id, title) VALUES ('zz-sd-a', 'Started'), ('zz-sd-b', 'Elsewhere'), ('zz-sd-n', 'Undated');
INSERT INTO issues (id, label) VALUES
  ('zz-sd1', 'Zz Start (2026) #1'), ('zz-sd2', 'Zz Start (2026) #2'),
  ('zz-sd3', 'Zz Start (2026) #3'), ('zz-sd4', 'Zz Start (2026) #4');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-sd-a', 1, 'zz-sd1'), ('zz-sd-a', 2, 'zz-sd2'), ('zz-sd-a', 3, 'zz-sd3'), ('zz-sd-a', 4, 'zz-sd4'),
  ('zz-sd-b', 1, 'zz-sd1'), ('zz-sd-n', 1, 'zz-sd2');
INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT 'zz-user', ri.id, v.at, v.p
  FROM (VALUES ('zz-sd-a', 'zz-sd1', '2026-03-05 00:00-05'::timestamptz, 'exact'),
               ('zz-sd-a', 'zz-sd2', NULL, 'none'),
               ('zz-sd-a', 'zz-sd3', '2026-09-20 00:00-04'::timestamptz, 'exact'),
               ('zz-sd-b', 'zz-sd1', '2020-01-10 00:00-05'::timestamptz, 'exact'),
               ('zz-sd-n', 'zz-sd2', NULL, 'none')) v(run_id, issue_id, at, p)
  JOIN run_issues ri ON ri.run_id = v.run_id AND ri.issue_id = v.issue_id;
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-sd-a';
  IF r.started_at IS DISTINCT FROM '2026-03-05 00:00-05'::timestamptz THEN
    RAISE EXCEPTION 'run_state.started_at should be the run''s own earliest dated read, got %', r.started_at;
  END IF;
  IF r.finished_at IS NOT NULL THEN
    RAISE EXCEPTION 'a run with an unread placement has no finished_at, got %', r.finished_at;
  END IF;
  IF (SELECT started_at FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-sd-n') IS NOT NULL THEN
    RAISE EXCEPTION 'a run with only undated reads has no started_at';
  END IF;
  IF (SELECT started_at FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-sd-b')
     IS DISTINCT FROM '2020-01-10 00:00-05'::timestamptz THEN
    RAISE EXCEPTION 'run_state.started_at for zz-sd-b should be its own read';
  END IF;
END $$;
-- Reading the last placement finishes it: the start stays, the finish is the latest.
INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT 'zz-user', id, '2026-09-25 00:00-04'::timestamptz, 'exact'
  FROM run_issues WHERE run_id = 'zz-sd-a' AND issue_id = 'zz-sd4';
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-sd-a';
  IF r.state <> 'read' OR r.started_at IS DISTINCT FROM '2026-03-05 00:00-05'::timestamptz
     OR r.finished_at IS DISTINCT FROM '2026-09-25 00:00-04'::timestamptz THEN
    RAISE EXCEPTION 'a read run should keep its start and finish on its latest read: %', row_to_json(r);
  END IF;
END $$;

-- Hard-deleting a placement takes its read row with it (ON DELETE CASCADE);
-- that is why the app only ever soft-deletes one (R3-06).
DELETE FROM run_issues WHERE run_id = 'zz-fin-o' AND issue_id = 'zz-fin1';
DO $$
BEGIN
  IF (SELECT count(*) FROM issue_progress p JOIN run_issues ri ON ri.id = p.placement_id
      WHERE ri.issue_id = 'zz-fin1') <> 1
     OR EXISTS (SELECT 1 FROM issue_progress p
                WHERE NOT EXISTS (SELECT 1 FROM run_issues ri WHERE ri.id = p.placement_id)) THEN
    RAISE EXCEPTION 'deleting a placement left its read row behind';
  END IF;
END $$;

-- The shape 0.8a promises: placements keyed by id, (run_id, sequence) unique and
-- deferred, (run_id, issue_id) still unique (D-19), progress with no issue_id.
DO $$
BEGIN
  IF (SELECT array_agg(a.attname::text) FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = 'run_issues'::regclass AND c.contype = 'p') IS DISTINCT FROM ARRAY['id'] THEN
    RAISE EXCEPTION 'run_issues primary key should be (id)';
  END IF;
  IF NOT COALESCE((SELECT condeferrable AND condeferred FROM pg_constraint
                   WHERE conname = 'run_issues_run_id_sequence_unique'), false) THEN
    RAISE EXCEPTION 'run_issues (run_id, sequence) should be UNIQUE DEFERRABLE INITIALLY DEFERRED';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'issue_progress' AND column_name = 'issue_id') THEN
    RAISE EXCEPTION 'issue_progress still has an issue_id column';
  END IF;
  BEGIN
    INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('zz-run-a', 99, 'zz-x1');
    RAISE EXCEPTION 'a second placement of one issue in one run was accepted (D-19)';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;

-- Credit lines are derived from issue credits only, with a 25% line measured
-- against the run's credited issues, not all of its issues.
INSERT INTO creators (id, name) VALUES
  ('zz-w1', 'Writer One'), ('zz-w2', 'Writer Two'), ('zz-w3', 'Writer Three'), ('zz-p1', 'Penciller One');
INSERT INTO runs (id, title) VALUES ('zz-run-c', 'Run C'), ('zz-run-bare', 'Uncredited');
INSERT INTO issues (id, label) VALUES
  ('zz-c1', 'Zz Gamma (2001) #1'), ('zz-c2', 'Zz Gamma (2001) #2'), ('zz-c3', 'Zz Gamma (2001) #3'),
  ('zz-c4', 'Zz Gamma (2001) #4'), ('zz-c5', 'Zz Gamma (2001) #5'), ('zz-bare1', 'Zz Bare (2001) #1');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-run-c', 1, 'zz-c1'), ('zz-run-c', 2, 'zz-c2'), ('zz-run-c', 3, 'zz-c3'),
  ('zz-run-c', 4, 'zz-c4'), ('zz-run-c', 5, 'zz-c5'), ('zz-run-bare', 1, 'zz-bare1');
INSERT INTO issue_credits (issue_id, creator_id, role, source) VALUES
  ('zz-c1', 'zz-w1', 'writer', 'metron'), ('zz-c2', 'zz-w1', 'writer', 'metron'),
  ('zz-c3', 'zz-w1', 'writer', 'metron'), ('zz-c4', 'zz-w1', 'writer', 'metron'),
  ('zz-c1', 'zz-w2', 'writer', 'metron'), ('zz-c2', 'zz-w2', 'writer', 'hand'),
  ('zz-c3', 'zz-w3', 'writer', 'metron'),
  ('zz-c1', 'zz-p1', 'artist', 'metron'), ('zz-c1', 'zz-p1', 'cover', 'metron');
-- zz-c5 has no credits: 4 credited issues, so Writer Two is 2/4 and Writer Three 1/4.

DO $$
DECLARE c record;
BEGIN
  SELECT * INTO c FROM run_credit_line WHERE run_id = 'zz-run-c';
  IF c.writers IS DISTINCT FROM 'Writer One, Writer Two, Writer Three' THEN
    RAISE EXCEPTION 'run_credit_line writers wrong: %', c.writers;
  END IF;
  IF c.artists IS DISTINCT FROM 'Penciller One' OR c.credited_issues <> 4 OR c.issue_count <> 5 THEN
    RAISE EXCEPTION 'run_credit_line artists/counts wrong: % % %', c.artists, c.credited_issues, c.issue_count;
  END IF;
  SELECT * INTO c FROM run_credit_line WHERE run_id = 'zz-run-bare';
  IF c.writers IS NOT NULL OR c.artists IS NOT NULL OR c.credited_issues <> 0 THEN
    RAISE EXCEPTION 'an uncredited run should have null credit lines';
  END IF;
END $$;

-- Below a quarter drops out: a fifth credited issue for Writer One only.
INSERT INTO issue_credits (issue_id, creator_id, role, source) VALUES ('zz-c5', 'zz-w1', 'writer', 'metron');
DO $$
DECLARE c record;
BEGIN
  SELECT * INTO c FROM run_credit_line WHERE run_id = 'zz-run-c';
  IF c.writers IS DISTINCT FROM 'Writer One, Writer Two' THEN
    RAISE EXCEPTION 'run_credit_line kept a writer under 25%%: %', c.writers;
  END IF;
END $$;

-- Deleting an issue removes its placements and credits with it.
DELETE FROM issues WHERE id = 'zz-c1';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM run_issues WHERE issue_id = 'zz-c1')
     OR EXISTS (SELECT 1 FROM issue_credits WHERE issue_id = 'zz-c1') THEN
    RAISE EXCEPTION 'deleting an issue left placements or credits behind';
  END IF;
END $$;

-- The five run states. zz-user has read nothing of zz-st-p, so every run
-- with a prerequisite on it is held; starting one overrides the hold.
INSERT INTO runs (id, title) VALUES
  ('zz-st-p', 'Prereq'), ('zz-st-blocked', 'Blocked'), ('zz-st-rh', 'Ready hard'),
  ('zz-st-all', 'Ready all'), ('zz-st-reading', 'Reading'), ('zz-st-read', 'Read');
INSERT INTO issues (id, label) VALUES
  ('zz-stp1', 'Zz State Prereq (2002) #1'), ('zz-stb1', 'Zz State Blocked (2002) #1'),
  ('zz-str1', 'Zz State Reading (2002) #1'), ('zz-str2', 'Zz State Reading (2002) #2'),
  ('zz-std1', 'Zz State Done (2002) #1');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-st-p', 1, 'zz-stp1'), ('zz-st-blocked', 1, 'zz-stb1'),
  ('zz-st-reading', 1, 'zz-str1'), ('zz-st-reading', 2, 'zz-str2'),
  ('zz-st-read', 1, 'zz-std1');
INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES
  ('zz-st-blocked', 'zz-st-p', 'hard'),
  ('zz-st-rh', 'zz-st-p', 'soft'),
  ('zz-st-reading', 'zz-st-p', 'hard');
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues
  WHERE (run_id, issue_id) IN (('zz-st-reading', 'zz-str1'), ('zz-st-read', 'zz-std1'));

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('zz-st-blocked', 'blocked'), ('zz-st-rh', 'ready_hard'), ('zz-st-all', 'ready_all'),
    ('zz-st-p', 'ready_all'), ('zz-st-reading', 'reading'), ('zz-st-read', 'read')
  ) AS v(run_id, want) LOOP
    IF (SELECT state FROM run_state WHERE user_id = 'zz-user' AND run_id = r.run_id)
       IS DISTINCT FROM r.want THEN
      RAISE EXCEPTION 'run_state for % should be %, got %', r.run_id, r.want,
        (SELECT state FROM run_state WHERE user_id = 'zz-user' AND run_id = r.run_id);
    END IF;
  END LOOP;
  -- A soft-only hold is not a hard hold: ready_hard reports 0 hard left, 1 soft.
  SELECT * INTO r FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-st-rh';
  IF r.hard_left <> 0 OR r.soft_left <> 1 THEN
    RAISE EXCEPTION 'ready_hard counts wrong: % hard, % soft', r.hard_left, r.soft_left;
  END IF;
  -- Reading a run whose hard prerequisite is unread is still 'reading', and it
  -- still reports what is unread so the UI can choose to show it elsewhere.
  SELECT * INTO r FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-st-reading';
  IF r.hard_left <> 1 OR r.read_issues <> 1 OR r.finished_at IS NOT NULL THEN
    RAISE EXCEPTION 'reading run counts wrong: % hard left, % read', r.hard_left, r.read_issues;
  END IF;
  -- Only a finished run carries a finish date.
  IF (SELECT finished_at FROM run_state WHERE user_id = 'zz-user' AND run_id = 'zz-st-read') IS NULL THEN
    RAISE EXCEPTION 'a read run should have finished_at';
  END IF;
END $$;

-- Read state as segments: 1-3 read, 4 unread, 5 read, 6 unread. The gap at 4 is
-- the case one top-anchored fill cannot draw.
INSERT INTO runs (id, title) VALUES ('zz-seg', 'Segments');
INSERT INTO issues (id, label) VALUES
  ('zz-sg1', 'Zz Seg (2003) #1'), ('zz-sg2', 'Zz Seg (2003) #2'), ('zz-sg3', 'Zz Seg (2003) #3'),
  ('zz-sg4', 'Zz Seg (2003) #4'), ('zz-sg5', 'Zz Seg (2003) #5'), ('zz-sg6', 'Zz Seg (2003) #6');
-- sequence 10, 20, ... : ordinals must still be 1..6
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-seg', 10, 'zz-sg1'), ('zz-seg', 20, 'zz-sg2'), ('zz-seg', 30, 'zz-sg3'),
  ('zz-seg', 40, 'zz-sg4'), ('zz-seg', 50, 'zz-sg5'), ('zz-seg', 60, 'zz-sg6');
INSERT INTO issue_progress (user_id, placement_id)
  SELECT 'zz-user', id FROM run_issues
  WHERE run_id = 'zz-seg' AND issue_id IN ('zz-sg1', 'zz-sg2', 'zz-sg3', 'zz-sg5');
-- zz-sg1 again, in a second run where it is not read: read elsewhere is unread here.
INSERT INTO runs (id, title) VALUES ('zz-seg2', 'Segments elsewhere');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('zz-seg2', 1, 'zz-sg1');

DO $$
DECLARE got text;
BEGIN
  SELECT string_agg((CASE WHEN is_read THEN 'r' ELSE 'u' END) || from_ordinal || '-' || to_ordinal,
                    ' ' ORDER BY from_ordinal)
    INTO got FROM run_read_segments WHERE user_id = 'zz-user' AND run_id = 'zz-seg';
  IF got IS DISTINCT FROM 'r1-3 u4-4 r5-5 u6-6' THEN
    RAISE EXCEPTION 'run_read_segments wrong: %', got;
  END IF;
  -- Segments tile the run exactly: their lengths sum to the placement count.
  IF (SELECT SUM(len) FROM run_read_segments WHERE user_id = 'zz-user' AND run_id = 'zz-seg') <> 6 THEN
    RAISE EXCEPTION 'run_read_segments do not tile the run';
  END IF;
  -- A fully unread run for the same user is one unread segment.
  IF (SELECT COUNT(*) FROM run_read_segments WHERE user_id = 'zz-user' AND run_id = 'zz-st-blocked' AND NOT is_read) <> 1 THEN
    RAISE EXCEPTION 'an unread run should be a single unread segment';
  END IF;
  -- Read in zz-seg is not read in zz-seg2 (task 0.8a).
  IF (SELECT string_agg(is_read::text, ',') FROM run_read_segments
      WHERE user_id = 'zz-user' AND run_id = 'zz-seg2') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'run_read_segments drew a read from another run';
  END IF;
END $$;

-- run_ancestors walks a 45-run hard chain to the end (the cap is 48; it was 20,
-- which silently truncated the real graph). The chain is z0 <- z1 <- ... <- z45.
INSERT INTO runs (id, title)
  SELECT 'zz-chain-' || g, 'Zz chain ' || g FROM generate_series(0, 45) g;
INSERT INTO prereqs (run_id, prereq_run_id, type)
  SELECT 'zz-chain-' || g, 'zz-chain-' || (g - 1), 'hard' FROM generate_series(1, 45) g;
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM run_ancestors('zz-chain-45')) <> 45 THEN
    RAISE EXCEPTION 'run_ancestors truncated a 45-deep chain: % ancestors',
      (SELECT COUNT(*) FROM run_ancestors('zz-chain-45'));
  END IF;
  IF (SELECT MAX(depth) FROM run_ancestors('zz-chain-45')) <> 45 THEN
    RAISE EXCEPTION 'run_ancestors depth wrong';
  END IF;
END $$;

-- Branching, not just a chain (R2-01). A linear chain has one path per node, the
-- one shape that cannot blow up; this is a diamond plus a back edge, so the walk
-- has two routes to d0 and a cycle to survive. d0 <- d1,d2 <- d3 <- d4, and
-- d0 requires d4 (the back edge). A run in a cycle is never its own ancestor.
INSERT INTO runs (id, title)
  SELECT 'zz-d' || g, 'Zz diamond ' || g FROM generate_series(0, 4) g;
INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES
  ('zz-d4', 'zz-d3', 'hard'), ('zz-d3', 'zz-d1', 'hard'), ('zz-d3', 'zz-d2', 'soft'),
  ('zz-d1', 'zz-d0', 'hard'), ('zz-d2', 'zz-d0', 'hard'), ('zz-d0', 'zz-d4', 'hard');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(run_id || ':' || type || ':' || depth, ' ' ORDER BY run_id)
    INTO got FROM run_ancestors('zz-d4');
  -- d0 is reached hard-all-the-way via d1 (depth 3) and soft via d2; hard wins.
  IF got IS DISTINCT FROM 'zz-d0:hard:3 zz-d1:hard:2 zz-d2:soft:2 zz-d3:hard:1' THEN
    RAISE EXCEPTION 'run_ancestors over a diamond with a back edge wrong: %', got;
  END IF;
  IF EXISTS (SELECT 1 FROM run_ancestors('zz-d4') WHERE run_id = 'zz-d4') THEN
    RAISE EXCEPTION 'a run in a cycle lists itself as its own ancestor';
  END IF;
END $$;

-- Date precision (D-R3-1): a read with no date is representable and honest, and
-- the value and its precision cannot disagree.
DO $$
DECLARE ok boolean := false;
BEGIN
  INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
    SELECT 'zz-user', id, NULL, 'none' FROM run_issues
      WHERE id NOT IN (SELECT placement_id FROM issue_progress WHERE user_id = 'zz-user') LIMIT 1;
  DELETE FROM issue_progress WHERE user_id = 'zz-user' AND completed_at IS NULL;
  BEGIN
    INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
      SELECT 'zz-user', id, NULL, 'exact' FROM run_issues
        WHERE id NOT IN (SELECT placement_id FROM issue_progress WHERE user_id = 'zz-user') LIMIT 1;
  EXCEPTION WHEN check_violation THEN ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'an exact read with no date should violate the precision check'; END IF;
END $$;

-- Book title search is served by a trigram index, not a btree that ILIKE '%q%'
-- cannot use (R2 L-2).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE tablename = 'books'
                   AND indexdef ILIKE '%USING gin%gin_trgm_ops%') THEN
    RAISE EXCEPTION 'books has no trigram index on title';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'books_title_trgm') THEN
    RAISE EXCEPTION 'the old btree books_title_trgm should be gone';
  END IF;
END $$;

-- books_by_year counts reads by the year of their finish date (task 1.5, D-21,
-- D-65): an exact day and a year-only July 1st land in their years, a read with
-- no date is in no year, a status with no log row counts only while `read`, and
-- a book read twice counts in both years.
INSERT INTO books (id, title, word_count, word_count_source) VALUES
  ('zz-b-exact', 'Zz Exact', 100000, 'stated'),
  ('zz-b-year',  'Zz Year',  50000, 'stated'),
  ('zz-b-none',  'Zz None',  10000, 'stated'),
  ('zz-b-dnf',   'Zz Dnf',   10000, 'stated'),
  ('zz-b-again', 'Zz Again', 20000, 'stated');
INSERT INTO book_genres (book_id, genre)
  SELECT id, 'Zz Genre' FROM books WHERE id IN ('zz-b-exact', 'zz-b-year', 'zz-b-none', 'zz-b-dnf', 'zz-b-again');
INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
  ('zz-user', 'zz-b-exact', 'read', '2024-03-11', 'exact'),
  ('zz-user', 'zz-b-year',  'read', '2019-07-01', 'approximate'),
  ('zz-user', 'zz-b-none',  'read', NULL, 'none'),
  ('zz-user', 'zz-b-dnf',   'dnf',  '2024-05-01', 'exact'),
  ('zz-user', 'zz-b-again', 'reading', '2024-02-01', 'exact');
-- Read in 2018 and again in 2024, reading it a third time now: one read in each
-- year, from the log (D-65), whatever its status says.
INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES
  ('zz-user', 'zz-b-again', '2018-05-01', 'exact'),
  ('zz-user', 'zz-b-again', '2024-02-01', 'exact');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(year || ':' || books || ':' || words, ', ' ORDER BY year) INTO got
  FROM books_by_year WHERE user_id = 'zz-user' AND genre = 'Zz Genre';
  IF got IS DISTINCT FROM '2018:1:20000, 2019:1:50000, 2024:2:120000' THEN
    RAISE EXCEPTION 'books_by_year wrong: %', got;
  END IF;
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_name = 'books_by_year' AND column_name = 'year') <> 'integer' THEN
    RAISE EXCEPTION 'books_by_year.year should stay an integer';
  END IF;
END $$;

-- A listen is a read (task 1.23, D-85): books_by_year counts it in `books` and
-- again in `listened`; book_reads says how each read was read, a status-only
-- `read` with no log row being 'text'; series_progress counts a book finished
-- by ear as read. Its own genre and series, so the cases above are untouched.
INSERT INTO book_series (id, name) VALUES ('zz-au-series', 'Zz Audio Series');
INSERT INTO books (id, title, word_count, word_count_source, series_id) VALUES
  ('zz-au-text',   'Zz Au Text',   1000, 'stated', NULL),
  ('zz-au-listen', 'Zz Au Listen', 2000, 'stated', 'zz-au-series'),
  ('zz-au-status', 'Zz Au Status', 3000, 'stated', NULL);
INSERT INTO book_genres (book_id, genre) VALUES
  ('zz-au-text', 'Zz Audio'), ('zz-au-listen', 'Zz Audio'), ('zz-au-status', 'Zz Audio Status');
INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
  ('zz-user', 'zz-au-text',   'read', '2025-03-01', 'exact'),
  ('zz-user', 'zz-au-listen', 'read', '2025-04-01', 'exact'),
  ('zz-user', 'zz-au-status', 'read', '2025-05-01', 'exact');
INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format) VALUES
  ('zz-user', 'zz-au-text',   '2025-03-01', 'exact', 'text'),
  ('zz-user', 'zz-au-listen', '2025-04-01', 'exact', 'audio');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(genre || ':' || year || ':' || books || ':' || listened || ':' || words, ', ' ORDER BY genre)
    INTO got
  FROM books_by_year WHERE user_id = 'zz-user' AND genre LIKE 'Zz Audio%';
  IF got IS DISTINCT FROM 'Zz Audio:2025:2:1:3000, Zz Audio Status:2025:1:0:3000' THEN
    RAISE EXCEPTION 'books_by_year listened wrong: %', got;
  END IF;
  SELECT string_agg(book_id || ':' || format, ', ' ORDER BY book_id) INTO got
  FROM book_reads WHERE user_id = 'zz-user' AND book_id LIKE 'zz-au-%';
  IF got IS DISTINCT FROM 'zz-au-listen:audio, zz-au-status:text, zz-au-text:text' THEN
    RAISE EXCEPTION 'book_reads format wrong: %', got;
  END IF;
  SELECT books_read || '/' || total_books INTO got
  FROM series_progress WHERE user_id = 'zz-user' AND series_id = 'zz-au-series';
  IF got IS DISTINCT FROM '1/1' THEN
    RAISE EXCEPTION 'series_progress should count the listened book as read: %', got;
  END IF;
END $$;

-- plan_period reads a period's year, quarter and level, and to_read_level puts
-- each to_read book at one level (task 1.7, D-37): no plan row is Someday; with
-- several, the earliest by date wins (a quarter before its own bare year), and
-- On deck only when there is nothing dated. A removed book is in neither. An
-- Unlisted book (task 1.21, D-86) has no level: it is not on the list.
INSERT INTO books (id, title) VALUES
  ('zz-p-someday', 'Zz Someday'), ('zz-p-deck', 'Zz Deck'), ('zz-p-year', 'Zz Year Plan'),
  ('zz-p-quarter', 'Zz Quarter'), ('zz-p-both', 'Zz Both'), ('zz-p-gone', 'Zz Gone'),
  ('zz-p-unlisted', 'Zz Unlisted');
UPDATE books SET deleted_at = now() WHERE id = 'zz-p-gone';
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-user', 'zz-p-someday', 'to_read'), ('zz-user', 'zz-p-deck', 'to_read'),
  ('zz-user', 'zz-p-year', 'to_read'), ('zz-user', 'zz-p-quarter', 'to_read'),
  ('zz-user', 'zz-p-both', 'to_read'), ('zz-user', 'zz-p-gone', 'to_read'),
  ('zz-user', 'zz-p-unlisted', 'unlisted');
INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
  ('zz-user', 'zz-p-deck', 'on_deck', 1),
  ('zz-user', 'zz-p-year', '2027', NULL), ('zz-user', 'zz-p-year', 'on_deck', 2),
  ('zz-user', 'zz-p-quarter', '2028', NULL), ('zz-user', 'zz-p-quarter', '2027-Q4', 1),
  ('zz-user', 'zz-p-both', '2027', NULL), ('zz-user', 'zz-p-both', '2027-Q1', 1),
  ('zz-user', 'zz-p-gone', '2027-Q1', 2);
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || period || ':' || coalesce(year::text, '-') || ':'
                    || coalesce(quarter::text, '-') || ':' || level || ':' || coalesce(ordinal::text, '-'),
                    ', ' ORDER BY book_id, period) INTO got
  FROM plan_period WHERE user_id = 'zz-user' AND book_id LIKE 'zz-p-%';
  IF got IS DISTINCT FROM 'zz-p-both:2027:2027:-:year:-, zz-p-both:2027-Q1:2027:1:quarter:1, '
                       || 'zz-p-deck:on_deck:-:-:on_deck:1, '
                       || 'zz-p-quarter:2027-Q4:2027:4:quarter:1, zz-p-quarter:2028:2028:-:year:-, '
                       || 'zz-p-year:2027:2027:-:year:-, zz-p-year:on_deck:-:-:on_deck:2' THEN
    RAISE EXCEPTION 'plan_period wrong: %', got;
  END IF;
  SELECT string_agg(book_id || ':' || level || ':' || coalesce(period, '-'), ', ' ORDER BY book_id) INTO got
  FROM to_read_level WHERE user_id = 'zz-user' AND book_id LIKE 'zz-p-%';
  IF got IS DISTINCT FROM 'zz-p-both:quarter:2027-Q1, zz-p-deck:on_deck:on_deck, '
                       || 'zz-p-quarter:quarter:2027-Q4, zz-p-someday:someday:-, zz-p-year:year:2027' THEN
    RAISE EXCEPTION 'to_read_level wrong: %', got;
  END IF;
END $$;

-- listed_level (task 5.39, D-218): to_read_level's rows, reread false, and a
-- Read book's reread On deck, reread true, in On deck's rank. A Read book's
-- reread in a quarter is not here (Up next reads it from plan_period, 5.32), nor its done row On deck (planned
-- there and finished), nor a reread row of a book no longer Read.
INSERT INTO books (id, title) VALUES
  ('zz-l-reread', 'Zz Reread Deck'), ('zz-l-quarter', 'Zz Reread Quarter'), ('zz-l-done', 'Zz Done Deck'),
  ('zz-l-again', 'Zz Reading Again');
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-user', 'zz-l-reread', 'read'), ('zz-user', 'zz-l-quarter', 'read'), ('zz-user', 'zz-l-done', 'read'),
  ('zz-user', 'zz-l-again', 'reading');
INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES
  ('zz-user', 'zz-l-reread', 'on_deck', 3, true), ('zz-user', 'zz-l-quarter', '2027-Q2', 1, true),
  ('zz-user', 'zz-l-done', 'on_deck', 4, false), ('zz-user', 'zz-l-again', 'on_deck', 5, true);
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || level || ':' || coalesce(ordinal::text, '-') || ':' || reread, ', '
                    ORDER BY level, ordinal NULLS LAST, book_id) INTO got
  FROM listed_level WHERE user_id = 'zz-user' AND (book_id LIKE 'zz-p-%' OR book_id LIKE 'zz-l-%');
  IF got IS DISTINCT FROM 'zz-p-deck:on_deck:1:false, zz-l-reread:on_deck:3:true, '
                       || 'zz-p-both:quarter:1:false, zz-p-quarter:quarter:1:false, '
                       || 'zz-p-someday:someday:-:false, zz-p-year:year:-:false' THEN
    RAISE EXCEPTION 'listed_level wrong: %', got;
  END IF;
END $$;

-- Capacity (task 2.1, F-21, D-37): plan_capacity sums each year's and quarter's
-- planned words against minutes a day x words a minute x the year's days, a
-- quarter a quarter of it. Two readers of their own, so the plan rows above
-- (zz-user's) stay out of these totals. Read on a day in 2026 through
-- plan_capacity_on, so 2027 is a whole year whatever the date (the year and
-- quarter you're in count only the time left: task 5.21, D-203).
-- zz-cap-a is the roadmap's Check (S-06): 45 min/day at 185 wpm over 2027, a
-- plan of 3,585,000 words, 600k of it estimated from 2,000 pages at its own
-- 300 words a page (the setting, not the constant). 2028 is a leap year.
INSERT INTO users (id, name) VALUES ('zz-cap-a', 'Capacity check'), ('zz-cap-b', 'Capacity cases');
INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, words_per_page) VALUES
  ('zz-cap-a', 45, 185, 300);
INSERT INTO books (id, title, word_count, word_count_source, page_count) VALUES
  ('zz-ca-stated', 'Zz Ca Stated', 2985000, 'stated', NULL),
  ('zz-ca-est',    'Zz Ca Estimated', NULL, NULL, 2000),
  ('zz-ca-leap',   'Zz Ca Leap', 1000, 'stated', NULL);
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-cap-a', 'zz-ca-stated', 'to_read'), ('zz-cap-a', 'zz-ca-est', 'to_read'), ('zz-cap-a', 'zz-ca-leap', 'to_read');
INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
  ('zz-cap-a', 'zz-ca-stated', '2027-Q1', 1), ('zz-cap-a', 'zz-ca-est', '2027', NULL),
  ('zz-cap-a', 'zz-ca-leap', '2028', NULL);
-- zz-cap-b has no settings row (the defaults: 45, 185, 275) and one book per
-- case: a quarter, a bare year, On deck, Someday, an unknown (no count, no
-- pages), an implausible page count (16 pages: unknown, never estimated), a
-- removed book, a read book (counts), a listen-only read, a listen in progress
-- and a DNF (none of the three counts, D-112), a book in 2027-Q4 and 2028
-- (once, at the earlier), and a count stored as estimated.
INSERT INTO books (id, title, word_count, word_count_source, page_count) VALUES
  ('zz-cb-q1',       'Zz Cb Q1',        300000, 'stated', NULL),
  ('zz-cb-year',     'Zz Cb Year',      NULL, NULL, 400),
  ('zz-cb-deck',     'Zz Cb Deck',      50000, 'stated', NULL),
  ('zz-cb-someday',  'Zz Cb Someday',   70000, 'stated', NULL),
  ('zz-cb-unknown',  'Zz Cb Unknown',   NULL, NULL, NULL),
  ('zz-cb-tiny',     'Zz Cb Tiny',      NULL, NULL, 16),
  ('zz-cb-gone',     'Zz Cb Gone',      999999, 'stated', NULL),
  ('zz-cb-read',     'Zz Cb Read',      20000, 'stated', NULL),
  ('zz-cb-listened', 'Zz Cb Listened',  40000, 'stated', NULL),
  ('zz-cb-ear',      'Zz Cb Listening', 80000, 'stated', NULL),
  ('zz-cb-dnf',      'Zz Cb Dnf',       5000, 'stated', NULL),
  ('zz-cb-two',      'Zz Cb Two',       1000, 'stated', NULL),
  ('zz-cb-est',      'Zz Cb Est',       7000, 'estimated', 25);
UPDATE books SET deleted_at = now() WHERE id = 'zz-cb-gone';
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-cap-b', 'zz-cb-q1', 'to_read'), ('zz-cap-b', 'zz-cb-year', 'to_read'),
  ('zz-cap-b', 'zz-cb-deck', 'to_read'), ('zz-cap-b', 'zz-cb-someday', 'to_read'),
  ('zz-cap-b', 'zz-cb-unknown', 'to_read'), ('zz-cap-b', 'zz-cb-tiny', 'reading'),
  ('zz-cap-b', 'zz-cb-gone', 'to_read'), ('zz-cap-b', 'zz-cb-read', 'read'),
  ('zz-cap-b', 'zz-cb-listened', 'read'), ('zz-cap-b', 'zz-cb-ear', 'listening'),
  ('zz-cap-b', 'zz-cb-dnf', 'dnf'), ('zz-cap-b', 'zz-cb-two', 'to_read'), ('zz-cap-b', 'zz-cb-est', 'to_read');
INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format) VALUES
  ('zz-cap-b', 'zz-cb-read', '2027-08-01', 'exact', 'text'),
  ('zz-cap-b', 'zz-cb-listened', '2027-08-02', 'exact', 'audio');
INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
  ('zz-cap-b', 'zz-cb-q1', '2027-Q1', 1), ('zz-cap-b', 'zz-cb-gone', '2027-Q1', 2),
  ('zz-cap-b', 'zz-cb-year', '2027', NULL), ('zz-cap-b', 'zz-cb-deck', 'on_deck', 1),
  ('zz-cap-b', 'zz-cb-unknown', '2027-Q2', 1), ('zz-cap-b', 'zz-cb-tiny', '2027-Q2', 2),
  ('zz-cap-b', 'zz-cb-read', '2027-Q3', 1), ('zz-cap-b', 'zz-cb-listened', '2027-Q3', 2),
  ('zz-cap-b', 'zz-cb-ear', '2027-Q3', 3), ('zz-cap-b', 'zz-cb-dnf', '2027-Q3', 4),
  ('zz-cap-b', 'zz-cb-two', '2028', NULL), ('zz-cap-b', 'zz-cb-two', '2027-Q4', 1),
  ('zz-cap-b', 'zz-cb-est', '2027-Q4', 2);
DO $$
DECLARE c record; got text;
BEGIN
  -- The Check: 3,585,000 / 3,038,625 = 118% +/- 1%, and the share on estimates.
  SELECT * INTO c FROM plan_capacity_on('2026-06-15') WHERE user_id = 'zz-cap-a' AND period = '2027';
  IF c.capacity IS DISTINCT FROM 3038625::float8 OR c.planned_words IS DISTINCT FROM 3585000
     OR abs(c.load - 1.18) > 0.01 THEN
    RAISE EXCEPTION 'plan_capacity 2027 wrong: % planned of %, load %', c.planned_words, c.capacity, c.load;
  END IF;
  IF c.stated_words <> 2985000 OR c.estimated_words <> 600000
     OR abs(c.estimated_share - 600000.0 / 3585000) > 1e-9 THEN
    RAISE EXCEPTION 'plan_capacity estimates wrong: % stated, % estimated, share %',
      c.stated_words, c.estimated_words, c.estimated_share;
  END IF;
  SELECT string_agg(period || ':' || capacity || ':' || planned_words, ', ' ORDER BY period) INTO got
  FROM plan_capacity_on('2026-06-15') WHERE user_id = 'zz-cap-a';
  IF got IS DISTINCT FROM '2027:3038625:3585000, 2027-Q1:759656.25:2985000, 2027-Q2:759656.25:0, '
                       || '2027-Q3:759656.25:0, 2027-Q4:759656.25:0, 2028:3046950:1000, '
                       || '2028-Q1:761737.5:0, 2028-Q2:761737.5:0, 2028-Q3:761737.5:0, 2028-Q4:761737.5:0' THEN
    RAISE EXCEPTION 'plan_capacity periods wrong: %', got;
  END IF;

  -- The levels, the sources and what counts: period:books:stated:estimated:unknown:read.
  SELECT string_agg(period || ':' || books || ':' || stated_words || ':' || estimated_words || ':'
                    || unknown_books || ':' || read_books, ', ' ORDER BY period) INTO got
  FROM plan_capacity_on('2026-06-15') WHERE user_id = 'zz-cap-b';
  IF got IS DISTINCT FROM '2027:7:321000:117000:2:1, 2027-Q1:1:300000:0:0:0, 2027-Q2:2:0:0:2:0, '
                       || '2027-Q3:1:20000:0:0:1, 2027-Q4:2:1000:7000:0:0' THEN
    RAISE EXCEPTION 'plan_capacity cases wrong: %', got;
  END IF;
  SELECT * INTO c FROM plan_capacity_on('2026-06-15') WHERE user_id = 'zz-cap-b' AND period = '2027';
  IF c.capacity IS DISTINCT FROM 3038625::float8 OR c.planned_words <> 438000
     OR abs(c.estimated_share - 117000.0 / 438000) > 1e-9 THEN
    RAISE EXCEPTION 'plan_capacity defaults or share wrong: % of %, share %', c.planned_words, c.capacity, c.estimated_share;
  END IF;
  SELECT * INTO c FROM plan_capacity_on('2026-06-15') WHERE user_id = 'zz-cap-b' AND period = '2027-Q2';
  IF c.estimated_share IS NOT NULL OR c.load <> 0 THEN
    RAISE EXCEPTION 'plan_capacity: a quarter of unknowns has no share and no load: share %, load %', c.estimated_share, c.load;
  END IF;
  -- On 2027-08-15 (task 5.21, D-203): Q3 and 2027 count their days left, today
  -- included, at 8,325 a day, plus the 20k read in Q3 (zz-cb-read), so a read
  -- book takes no room: Q3 47 days, the year 139; Q2 is past, Q4 ahead, whole.
  SELECT string_agg(period || ':' || capacity, ', ' ORDER BY period) INTO got
  FROM plan_capacity_on('2027-08-15') WHERE user_id = 'zz-cap-b';
  IF got IS DISTINCT FROM '2027:1177175, 2027-Q1:759656.25, 2027-Q2:759656.25, 2027-Q3:411275, 2027-Q4:759656.25' THEN
    RAISE EXCEPTION 'plan_capacity_on: the period you are in counts the time left, wrong: %', got;
  END IF;
  SELECT string_agg(book_id || ':' || period || ':' || coalesce(word_source, 'unknown') || ':' || coalesce(words::text, '-'),
                    ', ' ORDER BY book_id) INTO got
  FROM plan_book_words WHERE user_id = 'zz-cap-b';
  IF got IS DISTINCT FROM 'zz-cb-est:2027-Q4:estimated:7000, zz-cb-q1:2027-Q1:stated:300000, '
                       || 'zz-cb-read:2027-Q3:stated:20000, zz-cb-tiny:2027-Q2:unknown:-, '
                       || 'zz-cb-two:2027-Q4:stated:1000, zz-cb-unknown:2027-Q2:unknown:-, '
                       || 'zz-cb-year:2027:estimated:110000' THEN
    RAISE EXCEPTION 'plan_book_words wrong: %', got;
  END IF;
END $$;

-- Task 1.14c (D-130, AC-3): the estimate comes from the page count extract
-- loaded, Hardcover's 320 here where Calibre's #pages said 600: 320 x your
-- words per page. A count under 50 makes no estimate, and a stated count stays
-- whatever the page count.
INSERT INTO users (id, name) VALUES ('zz-pc-user', 'Page count fixture') ON CONFLICT DO NOTHING;
INSERT INTO reading_settings (user_id, words_per_page) VALUES ('zz-pc-user', 300);
INSERT INTO books (id, title, word_count, word_count_source, page_count) VALUES
  ('zz-pc-print',  'Zz Pc Print',  NULL, NULL, 320),
  ('zz-pc-tiny',   'Zz Pc Tiny',   NULL, NULL, 40),
  ('zz-pc-stated', 'Zz Pc Stated', 250000, 'stated', 600);
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-pc-user', 'zz-pc-print', 'to_read'), ('zz-pc-user', 'zz-pc-tiny', 'to_read'),
  ('zz-pc-user', 'zz-pc-stated', 'to_read');
INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
  ('zz-pc-user', 'zz-pc-print', '2027-Q1', 1), ('zz-pc-user', 'zz-pc-tiny', '2027-Q1', 2),
  ('zz-pc-user', 'zz-pc-stated', '2027-Q1', 3);
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || coalesce(word_source, 'unknown') || ':' || coalesce(words::text, '-'),
                    ', ' ORDER BY book_id) INTO got
  FROM plan_book_words WHERE user_id = 'zz-pc-user';
  IF got IS DISTINCT FROM 'zz-pc-print:estimated:96000, zz-pc-stated:stated:250000, zz-pc-tiny:unknown:-' THEN
    RAISE EXCEPTION '1.14c: the estimate from the loaded page count wrong: %', got;
  END IF;
END $$;

-- The overage (task 2.7, D-37): plan_overage marks a quarter book past the rule
-- when its running end passes the quarter's capacity (759,656.25 at the
-- defaults), the rail's rule: the book the rule runs through is past it, an
-- unknown after it takes no room and is past it too, a book ending exactly
-- under it is not, and a bare-year book is in no quarter. Order is the
-- quarter's ordinal, not the words. On a day in 2026, so 2027-Q1 and Q2 are
-- whole quarters whatever the date (task 5.21).
INSERT INTO users (id, name) VALUES ('zz-ov-user', 'Overage fixture');
INSERT INTO books (id, title, word_count, word_count_source, page_count) VALUES
  ('zz-ov-a', 'Zz Ov A', 500000, 'stated', NULL), ('zz-ov-b', 'Zz Ov B', 200000, 'stated', NULL),
  ('zz-ov-c', 'Zz Ov C', 100000, 'stated', NULL), ('zz-ov-u', 'Zz Ov Unknown', NULL, NULL, NULL),
  ('zz-ov-d', 'Zz Ov D', 759656, 'stated', NULL), ('zz-ov-e', 'Zz Ov E', 1, 'stated', NULL),
  ('zz-ov-y', 'Zz Ov Year', 900000, 'stated', NULL);
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-ov-user', 'zz-ov-a', 'to_read'), ('zz-ov-user', 'zz-ov-b', 'to_read'), ('zz-ov-user', 'zz-ov-c', 'to_read'),
  ('zz-ov-user', 'zz-ov-u', 'to_read'), ('zz-ov-user', 'zz-ov-d', 'to_read'), ('zz-ov-user', 'zz-ov-e', 'reading'),
  ('zz-ov-user', 'zz-ov-y', 'to_read');
INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
  ('zz-ov-user', 'zz-ov-b', '2027-Q1', 1), ('zz-ov-user', 'zz-ov-a', '2027-Q1', 2),
  ('zz-ov-user', 'zz-ov-c', '2027-Q1', 3), ('zz-ov-user', 'zz-ov-u', '2027-Q1', 4),
  ('zz-ov-user', 'zz-ov-d', '2027-Q2', 1), ('zz-ov-user', 'zz-ov-e', '2027-Q2', 2),
  ('zz-ov-user', 'zz-ov-y', '2027', NULL);
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || period || ':' || ordinal || ':' || end_words || ':' || past_rule || ':' || status,
                    ', ' ORDER BY period, ordinal) INTO got
  FROM plan_overage_on('2026-06-15') WHERE user_id = 'zz-ov-user' AND year = 2027;
  IF got IS DISTINCT FROM 'zz-ov-b:2027-Q1:1:200000:false:to_read, zz-ov-a:2027-Q1:2:700000:false:to_read, '
                       || 'zz-ov-c:2027-Q1:3:800000:true:to_read, zz-ov-u:2027-Q1:4:800000:true:to_read, '
                       || 'zz-ov-d:2027-Q2:1:759656:false:to_read, zz-ov-e:2027-Q2:2:759657:true:reading' THEN
    RAISE EXCEPTION 'plan_overage wrong: %', got;
  END IF;
END $$;

-- The Up next queue (task 1.10): state and the blocked-by count are derived;
-- the stored ordinal is read back as it was written, whatever the run's state.
INSERT INTO users (id, name) VALUES ('zz-q-user', 'Queue fixture') ON CONFLICT DO NOTHING;
INSERT INTO runs (id, title) VALUES
  ('zz-q-fresh', 'Queue fresh'), ('zz-q-going', 'Queue going'), ('zz-q-done', 'Queue done'),
  ('zz-q-held', 'Queue held'), ('zz-q-pre1', 'Queue prereq 1'), ('zz-q-pre2', 'Queue prereq 2');
INSERT INTO issues (id, label) VALUES ('zz-q-i1', 'Zz Queue #1'), ('zz-q-i2', 'Zz Queue #2');
INSERT INTO run_issues (run_id, sequence, issue_id) VALUES
  ('zz-q-fresh', 1, 'zz-q-i1'), ('zz-q-going', 1, 'zz-q-i1'), ('zz-q-going', 2, 'zz-q-i2'),
  ('zz-q-done', 1, 'zz-q-i1'), ('zz-q-held', 1, 'zz-q-i1'),
  ('zz-q-pre1', 1, 'zz-q-i2'), ('zz-q-pre2', 1, 'zz-q-i2');
INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
SELECT 'zz-q-user', id, NULL, 'none' FROM run_issues
WHERE (run_id = 'zz-q-going' AND sequence = 1) OR run_id = 'zz-q-done';
INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES
  ('zz-q-held', 'zz-q-pre1', 'hard'), ('zz-q-held', 'zz-q-pre2', 'hard');
INSERT INTO run_queue (user_id, run_id, ordinal) VALUES
  ('zz-q-user', 'zz-q-held', 1), ('zz-q-user', 'zz-q-going', 2),
  ('zz-q-user', 'zz-q-fresh', 3), ('zz-q-user', 'zz-q-done', 4);
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(run_id || ':' || ordinal || ':' || state || ':' || readiness || ':' || blocked_by,
                    ', ' ORDER BY ordinal) INTO got
  FROM run_queue_state WHERE user_id = 'zz-q-user';
  IF got IS DISTINCT FROM 'zz-q-held:1:unstarted:blocked:2, zz-q-going:2:reading:ready_all:0, '
                       || 'zz-q-fresh:3:unstarted:ready_all:0, zz-q-done:4:read:ready_all:0' THEN
    RAISE EXCEPTION 'run_queue_state wrong: %', got;
  END IF;
  -- A soft-deleted run leaves the view; its row stays in run_queue.
  UPDATE runs SET deleted_at = now() WHERE id = 'zz-q-fresh';
  IF EXISTS (SELECT 1 FROM run_queue_state WHERE run_id = 'zz-q-fresh') THEN
    RAISE EXCEPTION 'run_queue_state shows a soft-deleted run';
  END IF;
END $$;

-- Series, authors and universes (task 1.15, D-42, D-43). author_progress and
-- universe_progress count live books only, a book with no status is unread,
-- and follow_state is the stored choice, NULL when nobody follows.
INSERT INTO authors (id, name) VALUES ('zz-f-author', 'Zz Author'), ('zz-f-nobody', 'Zz Nobody');
INSERT INTO book_universes (id, name) VALUES ('zz-f-verse', 'Zz Verse'), ('zz-f-empty', 'Zz Empty');
INSERT INTO book_series (id, name, author_id, total_books) VALUES
  ('zz-f-series', 'Zz Series', 'zz-f-author', 5), ('zz-f-quiet', 'Zz Quiet', NULL, NULL);
INSERT INTO books (id, title, author_id, series_id, universe_id) VALUES
  ('zz-f-read',     'Zz F Read',      'zz-f-author', 'zz-f-series', 'zz-f-verse'),
  ('zz-f-toread',   'Zz F To Read',   'zz-f-author', 'zz-f-series', 'zz-f-verse'),
  ('zz-f-nostatus', 'Zz F No Status', 'zz-f-author', 'zz-f-quiet',  'zz-f-verse'),
  ('zz-f-gone',     'Zz F Gone',      'zz-f-author', 'zz-f-series', 'zz-f-verse');
UPDATE books SET deleted_at = now() WHERE id = 'zz-f-gone';
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-user', 'zz-f-read', 'read'), ('zz-user', 'zz-f-toread', 'to_read'), ('zz-user', 'zz-f-gone', 'read');
INSERT INTO author_follows (user_id, author_id, state) VALUES ('zz-user', 'zz-f-author', 'reading');
INSERT INTO universe_follows (user_id, universe_id) VALUES ('zz-user', 'zz-f-verse');
INSERT INTO series_follows (user_id, series_id) VALUES ('zz-user', 'zz-f-quiet');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(author_id || ':' || books_listed || ':' || books_read || ':' || coalesce(round(pct::numeric, 3)::text, '-')
                    || ':' || coalesce(follow_state, '-'), ', ' ORDER BY author_id) INTO got
  FROM author_progress WHERE user_id = 'zz-user' AND author_id LIKE 'zz-f-%';
  IF got IS DISTINCT FROM 'zz-f-author:3:1:0.333:reading, zz-f-nobody:0:0:-:-' THEN
    RAISE EXCEPTION 'author_progress wrong: %', got;
  END IF;
  SELECT string_agg(universe_id || ':' || books_listed || ':' || books_read || ':' || coalesce(round(pct::numeric, 3)::text, '-')
                    || ':' || coalesce(follow_state, '-'), ', ' ORDER BY universe_id) INTO got
  FROM universe_progress WHERE user_id = 'zz-user' AND universe_id LIKE 'zz-f-%';
  IF got IS DISTINCT FROM 'zz-f-empty:0:0:-:-, zz-f-verse:3:1:0.333:tracking' THEN
    RAISE EXCEPTION 'universe_progress wrong: %', got;
  END IF;
  SELECT string_agg(series_id || ':' || books_listed || ':' || books_read || ':' || coalesce(follow_state, '-'),
                    ', ' ORDER BY series_id) INTO got
  FROM series_progress WHERE user_id = 'zz-user' AND series_id LIKE 'zz-f-%';
  IF got IS DISTINCT FROM 'zz-f-quiet:1:0:tracking, zz-f-series:2:1:-' THEN
    RAISE EXCEPTION 'series_progress follow_state wrong: %', got;
  END IF;
END $$;

-- A follow's state is tracking or reading, nothing else, in each of the three.
DO $$
BEGIN
  BEGIN
    INSERT INTO series_follows (user_id, series_id, state) VALUES ('zz-user', 'zz-f-series', 'done');
    RAISE EXCEPTION 'series_follows accepted state done';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO author_follows (user_id, author_id, state) VALUES ('zz-user', 'zz-f-nobody', 'done');
    RAISE EXCEPTION 'author_follows accepted state done';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO universe_follows (user_id, universe_id, state) VALUES ('zz-user', 'zz-f-empty', 'done');
    RAISE EXCEPTION 'universe_follows accepted state done';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

-- series_progress keeps every row and column it had before 1.15 and gains only
-- follow_state, last (AC-2): its pre-1.15 SELECT, run here, matches the view's
-- old columns row for row on every series, the followed fixture one included.
-- Task 5.50 (D-227 (4)) appends a reread pass's three after it, so CREATE OR
-- REPLACE still takes the view on a live database.
DO $$
DECLARE diff int; cols text;
BEGIN
  WITH before AS (
    SELECT
      u.id AS user_id, bs.id AS series_id, bs.name, a.name AS author,
      COUNT(b.id)                                           AS books_listed,
      COALESCE(bs.total_books, COUNT(b.id))                 AS total_books,
      COUNT(*) FILTER (WHERE st.status = 'read')            AS books_read,
      COUNT(*) FILTER (WHERE st.status = 'read')::float8
        / NULLIF(COALESCE(bs.total_books, COUNT(b.id)), 0)  AS pct
    FROM book_series bs
    CROSS JOIN users u
    LEFT JOIN authors a     ON a.id = bs.author_id
    LEFT JOIN books b       ON b.series_id = bs.id AND b.deleted_at IS NULL
    LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = u.id
    GROUP BY u.id, bs.id, bs.name, a.name, bs.total_books
  ), after AS (
    SELECT user_id, series_id, name, author, books_listed, total_books, books_read, pct FROM series_progress
  )
  SELECT count(*) INTO diff FROM (
    (SELECT * FROM before EXCEPT ALL SELECT * FROM after)
    UNION ALL
    (SELECT * FROM after EXCEPT ALL SELECT * FROM before)) d;
  IF diff <> 0 OR NOT EXISTS (SELECT 1 FROM series_progress WHERE series_id = 'zz-f-quiet') THEN
    RAISE EXCEPTION 'series_progress changed under 1.15: % rows differ', diff;
  END IF;
  SELECT string_agg(column_name, ',' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns WHERE table_name = 'series_progress';
  IF cols IS DISTINCT FROM 'user_id,series_id,name,author,books_listed,total_books,books_read,pct,follow_state,reread_from,pass_read,pass_total' THEN
    RAISE EXCEPTION 'series_progress columns wrong: %', cols;
  END IF;
END $$;

-- Calibre's genres cascade (task 1.18c, D-98): a book tagged with a path is in
-- every level above it, once, and direct only where it was tagged. A book
-- tagged both 'Fantasy' and two Fantasy subgenres has one 'Fantasy' row; a
-- book with no genres, or a soft-deleted one, has none.
INSERT INTO books (id, title) VALUES
  ('zz-g-ya', 'Zz Genre YA'), ('zz-g-both', 'Zz Genre Both'),
  ('zz-g-none', 'Zz Genre None'), ('zz-g-gone', 'Zz Genre Gone');
INSERT INTO book_genres (book_id, genre) VALUES
  ('zz-g-ya', 'Young Adult.Fantasy.Romantasy'),
  ('zz-g-both', 'Fantasy'), ('zz-g-both', 'Fantasy.Epic Fantasy'), ('zz-g-both', 'Fantasy.Urban Fantasy'),
  ('zz-g-gone', 'Horror');
UPDATE books SET deleted_at = now() WHERE id = 'zz-g-gone';
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || genre || ':' || depth || ':' || direct, ' ' ORDER BY book_id, depth, genre)
    INTO got FROM book_genre_tree WHERE book_id LIKE 'zz-g-%';
  IF got IS DISTINCT FROM 'zz-g-both:Fantasy:1:true zz-g-both:Fantasy.Epic Fantasy:2:true '
                       || 'zz-g-both:Fantasy.Urban Fantasy:2:true zz-g-ya:Young Adult:1:false '
                       || 'zz-g-ya:Young Adult.Fantasy:2:false zz-g-ya:Young Adult.Fantasy.Romantasy:3:true' THEN
    RAISE EXCEPTION 'book_genre_tree wrong: %', got;
  END IF;
END $$;

-- 4.5's Check (task 4.5, D-98): book_genre_levels is book_genre_tree, Calibre's
-- genres alone since TASK-089 dropped the workbook's column; folded per book
-- whatever its case ('Horror' and 'horror.Cosmic' are one 'Horror'), its name a
-- path's last segment. books_by_year counts a read once under each top-level
-- genre: the Check's first book under 'Fantasy' and 'Young Adult'; the second,
-- with no Calibre genre (once the workbook's 'Sci-Fi'), has no row in
-- book_genre_levels and is counted under NULL, as a bare book is (TASK-089 AC-5).
INSERT INTO users (id, name) VALUES ('zz-gy-user', 'Genre year fixture');
INSERT INTO books (id, title, word_count, word_count_source) VALUES
  ('zz-gy-cal',  'Zz GY Calibre',  100000, 'stated'),
  ('zz-gy-wb',   'Zz GY Workbook', 50000,  'stated'),
  ('zz-gy-case', 'Zz GY Case',     10000,  'stated'),
  ('zz-gy-bare', 'Zz GY Bare',     1000,   'stated');
INSERT INTO book_genres (book_id, genre) VALUES
  ('zz-gy-cal', 'Fantasy.Epic Fantasy'), ('zz-gy-cal', 'Young Adult.Fantasy.Romantasy'),
  ('zz-gy-case', 'Horror'), ('zz-gy-case', 'horror.Cosmic');
INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
  ('zz-gy-user', 'zz-gy-cal',  'read', '2025-06-01', 'exact'),
  ('zz-gy-user', 'zz-gy-wb',   'read', '2025-06-02', 'exact'),
  ('zz-gy-user', 'zz-gy-case', 'read', '2025-06-03', 'exact'),
  ('zz-gy-user', 'zz-gy-bare', 'read', '2025-06-04', 'exact');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(book_id || ':' || genre || ':' || depth || ':' || direct || ':' || name, ' '
                    ORDER BY book_id, genre COLLATE "C")
    INTO got FROM book_genre_levels WHERE book_id LIKE 'zz-gy-%';
  IF got IS DISTINCT FROM 'zz-gy-cal:Fantasy:1:false:Fantasy zz-gy-cal:Fantasy.Epic Fantasy:2:true:Epic Fantasy '
                       || 'zz-gy-cal:Young Adult:1:false:Young Adult zz-gy-cal:Young Adult.Fantasy:2:false:Fantasy '
                       || 'zz-gy-cal:Young Adult.Fantasy.Romantasy:3:true:Romantasy '
                       || 'zz-gy-case:Horror:1:true:Horror zz-gy-case:horror.Cosmic:2:true:Cosmic' THEN
    RAISE EXCEPTION 'book_genre_levels wrong: %', got;
  END IF;
  SELECT string_agg(COALESCE(genre, '(none)') || ':' || year || ':' || books || ':' || words, ', '
                    ORDER BY genre COLLATE "C" NULLS LAST)
    INTO got FROM books_by_year WHERE user_id = 'zz-gy-user';
  IF got IS DISTINCT FROM 'Fantasy:2025:1:100000, Horror:2025:1:10000, '
                       || 'Young Adult:2025:1:100000, (none):2025:2:51000' THEN
    RAISE EXCEPTION 'books_by_year by Calibre genre wrong: %', got;
  END IF;
END $$;

-- shelf_progress (task 2.2c) counts the live books on a books shelf and how many
-- are read: a soft-deleted book drops out of both counts, read or not; a book
-- with no status is unread; a titles shelf has no row; follow_state is the
-- shelf_follows row's, NULL with none.
INSERT INTO books (id, title) VALUES
  ('zz-sp-r', 'Zz Shelf Read'), ('zz-sp-u', 'Zz Shelf Unread'), ('zz-sp-n', 'Zz Shelf No status'),
  ('zz-sp-gone', 'Zz Shelf Gone');
UPDATE books SET deleted_at = now() WHERE id = 'zz-sp-gone';
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-user', 'zz-sp-r', 'read'), ('zz-user', 'zz-sp-u', 'to_read'), ('zz-user', 'zz-sp-gone', 'read');
INSERT INTO shelves (id, name, user_id, kind) VALUES
  ('zz-sp-shelf', 'Zz Shelf', 'zz-user', 'books'), ('zz-sp-empty', 'Zz Empty', 'zz-user', 'books'),
  ('zz-sp-titles', 'Zz Titles', 'zz-user', 'titles');
INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES
  ('zz-sp-shelf', 'zz-sp-r', 1), ('zz-sp-shelf', 'zz-sp-u', 2), ('zz-sp-shelf', 'zz-sp-n', 3),
  ('zz-sp-shelf', 'zz-sp-gone', 4);
INSERT INTO shelf_follows (shelf_id, state) VALUES ('zz-sp-shelf', 'reading');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(shelf_id || ':' || books_read || '/' || books_listed || ':' || coalesce(pct::text, '-')
                    || ':' || coalesce(follow_state, '-'), ' ' ORDER BY shelf_id)
    INTO got FROM shelf_progress WHERE shelf_id LIKE 'zz-sp-%';
  IF got IS DISTINCT FROM 'zz-sp-empty:0/0:-:- zz-sp-shelf:1/3:0.3333333333333333:reading' THEN
    RAISE EXCEPTION 'shelf_progress wrong (a soft-deleted book counts, or a titles shelf shows): %', got;
  END IF;
  IF (SELECT user_id FROM shelf_progress WHERE shelf_id = 'zz-sp-shelf') IS DISTINCT FROM 'zz-user' THEN
    RAISE EXCEPTION 'shelf_progress.user_id is not the shelf''s';
  END IF;
END $$;

-- subseries_progress (task 2.2h, D-117) counts the live books in a subseries
-- and how many are read: a soft-deleted book drops out of both counts; a book
-- with no status is unread; a subseries with no book has a row at 0/0;
-- follow_state is the subseries_follows row's, NULL with none.
INSERT INTO book_series (id, name) VALUES ('zz-ss-series', 'Zz Subseries Series');
INSERT INTO book_subseries (id, name, series_id) VALUES
  ('zz-ss-era', 'Zz Era', 'zz-ss-series'), ('zz-ss-empty', 'Zz Empty Era', 'zz-ss-series');
INSERT INTO books (id, title, series_id, subseries_id) VALUES
  ('zz-ss-r', 'Zz Era Read', 'zz-ss-series', 'zz-ss-era'), ('zz-ss-u', 'Zz Era Unread', 'zz-ss-series', 'zz-ss-era'),
  ('zz-ss-n', 'Zz Era No status', 'zz-ss-series', 'zz-ss-era'), ('zz-ss-gone', 'Zz Era Gone', 'zz-ss-series', 'zz-ss-era');
UPDATE books SET deleted_at = now() WHERE id = 'zz-ss-gone';
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-user', 'zz-ss-r', 'read'), ('zz-user', 'zz-ss-u', 'to_read'), ('zz-user', 'zz-ss-gone', 'read');
INSERT INTO subseries_follows (subseries_id, state) VALUES ('zz-ss-era', 'reading');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(subseries_id || ':' || series_id || ':' || books_read || '/' || books_listed || ':'
                    || coalesce(round(pct::numeric, 3)::text, '-') || ':' || coalesce(follow_state, '-'), ' ' ORDER BY subseries_id)
    INTO got FROM subseries_progress WHERE user_id = 'zz-user' AND subseries_id LIKE 'zz-ss-%';
  IF got IS DISTINCT FROM 'zz-ss-empty:zz-ss-series:0/0:-:- zz-ss-era:zz-ss-series:1/3:0.333:reading' THEN
    RAISE EXCEPTION 'subseries_progress wrong (a soft-deleted book counts?): %', got;
  END IF;
END $$;

-- *Not following* that sticks (task 2.2h, D-117): series_follows,
-- universe_follows and subseries_follows take 'off', and each progress view
-- reads it as no follow, NULL. author_follows and shelf_follows don't take it:
-- an author or a shelf is never followed for you, so its *Not following*
-- deletes the row. No table takes anything else.
UPDATE series_follows SET state = 'off' WHERE user_id = 'zz-user' AND series_id = 'zz-f-quiet';
UPDATE universe_follows SET state = 'off' WHERE user_id = 'zz-user' AND universe_id = 'zz-f-verse';
UPDATE subseries_follows SET state = 'off' WHERE subseries_id = 'zz-ss-era';
DO $$
DECLARE got text;
BEGIN
  SELECT coalesce(follow_state, '-') INTO got FROM series_progress WHERE user_id = 'zz-user' AND series_id = 'zz-f-quiet';
  IF got IS DISTINCT FROM '-' THEN RAISE EXCEPTION 'series_progress reads off as %', got; END IF;
  SELECT coalesce(follow_state, '-') INTO got FROM universe_progress WHERE user_id = 'zz-user' AND universe_id = 'zz-f-verse';
  IF got IS DISTINCT FROM '-' THEN RAISE EXCEPTION 'universe_progress reads off as %', got; END IF;
  SELECT coalesce(follow_state, '-') INTO got FROM subseries_progress WHERE user_id = 'zz-user' AND subseries_id = 'zz-ss-era';
  IF got IS DISTINCT FROM '-' THEN RAISE EXCEPTION 'subseries_progress reads off as %', got; END IF;
  -- The counts stay: off is about the follow, not the books.
  SELECT books_read || '/' || books_listed INTO got FROM subseries_progress WHERE user_id = 'zz-user' AND subseries_id = 'zz-ss-era';
  IF got IS DISTINCT FROM '1/3' THEN RAISE EXCEPTION 'subseries_progress counts changed at off: %', got; END IF;
  BEGIN
    INSERT INTO author_follows (user_id, author_id, state) VALUES ('zz-user', 'zz-f-nobody', 'off');
    RAISE EXCEPTION 'author_follows accepted state off';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO shelf_follows (shelf_id, state) VALUES ('zz-sp-empty', 'off');
    RAISE EXCEPTION 'shelf_follows accepted state off';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO subseries_follows (subseries_id, state) VALUES ('zz-ss-empty', 'done');
    RAISE EXCEPTION 'subseries_follows accepted state done';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

-- No catalog table carries a per-user fact (AC-4, hard rule 3). The four tables
-- a follow points at have exactly these columns: a task that adds one updates
-- this list, and a per-user one (a state, a done flag, a user_id) belongs in a
-- follow or progress table instead. A follow's state lives only in its own row,
-- so changing it is one write to the follow table, and follow_state follows it.
-- 1.18b (D-90, D-91) adds Calibre's id and groupings: facts about the book.
-- 2.10b adds added_at, when the book was added in the app: a fact about the book.
-- 3.5 (TASK-078) adds summary and subjects, Calibre's comments and tags: facts about the book.
-- 5.43 (TASK-251, D-224) adds hardcover_main_books and hardcover_complete,
-- Hardcover's count of a series' main books and whether it is complete: facts about the series.
-- 5.56 (TASK-288, D-251) adds title_by_hand and author_by_hand, a name you typed: facts about the
-- book's name in a single-user Ledger (D-91), which no sync replaces.
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(table_name || '(' || cols || ')', ' ' ORDER BY table_name) INTO got FROM (
    SELECT table_name, string_agg(column_name, ',' ORDER BY column_name) AS cols
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name IN ('books', 'authors', 'book_series', 'book_universes')
    GROUP BY table_name) t;
  IF got IS DISTINCT FROM 'authors(id,name) '
                       || 'book_series(author_id,hardcover_complete,hardcover_main_books,id,name,total_books) '
                       || 'book_universes(id,name) books(added_at,author_by_hand,author_id,book_type,calibre_id,cover_url,'
                       || 'deleted_at,hardcover_id,id,page_count,published_year,'
                       || 'series_id,series_position,subjects,subseries_id,subseries_position,summary,title,title_by_hand,universe_id,'
                       || 'universe_position,word_count,word_count_source)' THEN
    RAISE EXCEPTION 'catalog columns changed (a per-user fact belongs in a follow or progress table): %', got;
  END IF;
  UPDATE author_follows SET state = 'tracking' WHERE user_id = 'zz-user' AND author_id = 'zz-f-author';
  SELECT follow_state INTO got FROM author_progress WHERE user_id = 'zz-user' AND author_id = 'zz-f-author';
  IF got IS DISTINCT FROM 'tracking' THEN
    RAISE EXCEPTION 'author_progress.follow_state did not follow its follow row: %', got;
  END IF;
END $$;

-- follow_next (task 2.2d, D-108): for each series, subseries, universe, author
-- and books shelf followed as 'reading', its next book: the lowest position
-- (series, subseries, universe), shelf ordinal, or earliest published_year (an
-- author) among the live books neither read nor DNF, listed when it is unread
-- (to_read, unlisted, or no status); in hand (reading) means no row. A listen
-- is a read. 'tracking', 'off' and no follow have no row, nor does a follow
-- with nothing left. read and total are the progress view's; last_read_on is
-- the follow's latest dated finish. Its own user, so no fixture above leaks in;
-- a real subseries follow does (no user_id, D-91), so those are left out below.
INSERT INTO users (id, name) VALUES ('zz-fn', 'Zz Follow Next');
INSERT INTO authors (id, name) VALUES ('zz-fn-a', 'Zz Fn Author'), ('zz-fn-b', 'Zz Fn Other');
INSERT INTO book_universes (id, name) VALUES ('zz-fn-v', 'Zz Fn Verse');
INSERT INTO book_series (id, name, total_books) VALUES
  ('zz-fn-s', 'Zz Fn Series', 6), ('zz-fn-t', 'Zz Fn Tracked', NULL), ('zz-fn-u', 'Zz Fn Unfollowed', NULL),
  ('zz-fn-dnf', 'Zz Fn Dnf', NULL), ('zz-fn-rd', 'Zz Fn Reading', NULL), ('zz-fn-lis', 'Zz Fn Listened', NULL),
  ('zz-fn-del', 'Zz Fn Deleted', NULL), ('zz-fn-done', 'Zz Fn Done', NULL), ('zz-fn-off', 'Zz Fn Off', NULL),
  ('zz-fn-ser2', 'Zz Fn Parent', NULL);
INSERT INTO book_subseries (id, name, series_id) VALUES ('zz-fn-ss', 'Zz Fn Era', 'zz-fn-ser2');
INSERT INTO books (id, title, author_id, series_id, series_position) VALUES
  ('zz-fn-s1', 'Zz Fn S1', 'zz-fn-b', 'zz-fn-s', 1), ('zz-fn-s2', 'Zz Fn S2', 'zz-fn-b', 'zz-fn-s', 2),
  ('zz-fn-s4', 'Zz Fn S4', 'zz-fn-b', 'zz-fn-s', 4), ('zz-fn-s3', 'Zz Fn S3', 'zz-fn-b', 'zz-fn-s', 3),
  ('zz-fn-t1', 'Zz Fn T1', 'zz-fn-b', 'zz-fn-t', 1), ('zz-fn-t2', 'Zz Fn T2', 'zz-fn-b', 'zz-fn-t', 2),
  ('zz-fn-u1', 'Zz Fn U1', 'zz-fn-b', 'zz-fn-u', 1), ('zz-fn-u2', 'Zz Fn U2', 'zz-fn-b', 'zz-fn-u', 2),
  ('zz-fn-u3', 'Zz Fn U3', 'zz-fn-b', 'zz-fn-u', 3),
  ('zz-fn-d1', 'Zz Fn D1', 'zz-fn-b', 'zz-fn-dnf', 1), ('zz-fn-d2', 'Zz Fn D2', 'zz-fn-b', 'zz-fn-dnf', 2),
  ('zz-fn-d3', 'Zz Fn D3', 'zz-fn-b', 'zz-fn-dnf', 3),
  ('zz-fn-r1', 'Zz Fn R1', 'zz-fn-b', 'zz-fn-rd', 1), ('zz-fn-r2', 'Zz Fn R2', 'zz-fn-b', 'zz-fn-rd', 2),
  ('zz-fn-r3', 'Zz Fn R3', 'zz-fn-b', 'zz-fn-rd', 3),
  ('zz-fn-l1', 'Zz Fn L1', 'zz-fn-b', 'zz-fn-lis', 1), ('zz-fn-l2', 'Zz Fn L2', 'zz-fn-b', 'zz-fn-lis', 2),
  ('zz-fn-x1', 'Zz Fn X1', 'zz-fn-b', 'zz-fn-del', 1), ('zz-fn-x2', 'Zz Fn X2', 'zz-fn-b', 'zz-fn-del', 2),
  ('zz-fn-x3', 'Zz Fn X3', 'zz-fn-b', 'zz-fn-del', 3),
  ('zz-fn-y1', 'Zz Fn Y1', 'zz-fn-b', 'zz-fn-done', 1), ('zz-fn-y2', 'Zz Fn Y2', 'zz-fn-b', 'zz-fn-done', 2),
  ('zz-fn-o1', 'Zz Fn O1', 'zz-fn-b', 'zz-fn-off', 1);
UPDATE books SET deleted_at = now() WHERE id IN ('zz-fn-x2', 'zz-fn-y2');
-- An author's books by published year (a3 is earlier than a2; a4 has none, so last).
INSERT INTO books (id, title, author_id, published_year) VALUES
  ('zz-fn-a1', 'Zz Fn A1', 'zz-fn-a', 2001), ('zz-fn-a2', 'Zz Fn A2', 'zz-fn-a', 2010),
  ('zz-fn-a3', 'Zz Fn A3', 'zz-fn-a', 2005), ('zz-fn-a4', 'Zz Fn A4', 'zz-fn-a', NULL);
-- A universe by position: v3 (2) before v2 (3); v3 has no status row, which counts unread.
INSERT INTO books (id, title, author_id, universe_id, universe_position) VALUES
  ('zz-fn-v1', 'Zz Fn V1', 'zz-fn-b', 'zz-fn-v', 1), ('zz-fn-v2', 'Zz Fn V2', 'zz-fn-b', 'zz-fn-v', 3),
  ('zz-fn-v3', 'Zz Fn V3', 'zz-fn-b', 'zz-fn-v', 2);
INSERT INTO books (id, title, author_id, series_id, subseries_id, subseries_position) VALUES
  ('zz-fn-sub1', 'Zz Fn Sub1', 'zz-fn-b', 'zz-fn-ser2', 'zz-fn-ss', 1),
  ('zz-fn-sub2', 'Zz Fn Sub2', 'zz-fn-b', 'zz-fn-ser2', 'zz-fn-ss', 2);
INSERT INTO books (id, title, author_id) VALUES
  ('zz-fn-h1', 'Zz Fn H1', 'zz-fn-b'), ('zz-fn-h2', 'Zz Fn H2', 'zz-fn-b'), ('zz-fn-h3', 'Zz Fn H3', 'zz-fn-b');
INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
  ('zz-fn', 'zz-fn-s1', 'read', '2026-01-10', 'exact'), ('zz-fn', 'zz-fn-s2', 'read', '2026-03-05', 'exact'),
  ('zz-fn', 'zz-fn-a1', 'read', NULL, 'none');
INSERT INTO book_status (user_id, book_id, status) VALUES
  ('zz-fn', 'zz-fn-s3', 'to_read'), ('zz-fn', 'zz-fn-s4', 'to_read'),
  ('zz-fn', 'zz-fn-t1', 'read'), ('zz-fn', 'zz-fn-t2', 'to_read'),
  ('zz-fn', 'zz-fn-u1', 'read'), ('zz-fn', 'zz-fn-u2', 'read'), ('zz-fn', 'zz-fn-u3', 'to_read'),
  ('zz-fn', 'zz-fn-d1', 'read'), ('zz-fn', 'zz-fn-d2', 'dnf'), ('zz-fn', 'zz-fn-d3', 'to_read'),
  ('zz-fn', 'zz-fn-r1', 'read'), ('zz-fn', 'zz-fn-r2', 'reading'), ('zz-fn', 'zz-fn-r3', 'to_read'),
  ('zz-fn', 'zz-fn-l2', 'unlisted'),
  ('zz-fn', 'zz-fn-x1', 'read'), ('zz-fn', 'zz-fn-x2', 'to_read'), ('zz-fn', 'zz-fn-x3', 'to_read'),
  ('zz-fn', 'zz-fn-y1', 'read'), ('zz-fn', 'zz-fn-y2', 'to_read'),
  ('zz-fn', 'zz-fn-o1', 'to_read'),
  ('zz-fn', 'zz-fn-a2', 'to_read'), ('zz-fn', 'zz-fn-a3', 'to_read'), ('zz-fn', 'zz-fn-a4', 'to_read'),
  ('zz-fn', 'zz-fn-v1', 'read'), ('zz-fn', 'zz-fn-v2', 'to_read'),
  ('zz-fn', 'zz-fn-sub1', 'read'), ('zz-fn', 'zz-fn-sub2', 'to_read'),
  ('zz-fn', 'zz-fn-h1', 'read'), ('zz-fn', 'zz-fn-h2', 'to_read'), ('zz-fn', 'zz-fn-h3', 'to_read');
-- A listen is a read (1.23): finished from Listening, its read_events row is 'audio'.
INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
  VALUES ('zz-fn', 'zz-fn-l1', '2026-02-01', 'exact', 'audio');
INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
  VALUES ('zz-fn', 'zz-fn-l1', 'read', '2026-02-01', 'exact');
INSERT INTO shelves (id, name, user_id, kind) VALUES ('zz-fn-sh', 'Zz Fn Shelf', 'zz-fn', 'books');
INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES
  ('zz-fn-sh', 'zz-fn-h1', 1), ('zz-fn-sh', 'zz-fn-h2', 3), ('zz-fn-sh', 'zz-fn-h3', 2);
INSERT INTO series_follows (user_id, series_id, state) VALUES
  ('zz-fn', 'zz-fn-s', 'reading'), ('zz-fn', 'zz-fn-t', 'tracking'), ('zz-fn', 'zz-fn-dnf', 'reading'),
  ('zz-fn', 'zz-fn-rd', 'reading'), ('zz-fn', 'zz-fn-lis', 'reading'), ('zz-fn', 'zz-fn-del', 'reading'),
  ('zz-fn', 'zz-fn-done', 'reading'), ('zz-fn', 'zz-fn-off', 'off');
INSERT INTO author_follows (user_id, author_id, state) VALUES ('zz-fn', 'zz-fn-a', 'reading');
INSERT INTO universe_follows (user_id, universe_id, state) VALUES ('zz-fn', 'zz-fn-v', 'reading');
INSERT INTO subseries_follows (subseries_id, state) VALUES ('zz-fn-ss', 'reading');
INSERT INTO shelf_follows (shelf_id, state) VALUES ('zz-fn-sh', 'reading');
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(column_name, ',' ORDER BY ordinal_position) INTO got
  FROM information_schema.columns WHERE table_name = 'follow_next';
  -- pass (task 5.51): the follow is in a reread pass, last so CREATE OR REPLACE adds it to a live view.
  IF got IS DISTINCT FROM 'user_id,kind,entity_id,name,book_id,read,total,last_read_on,pass' THEN
    RAISE EXCEPTION 'follow_next columns wrong: %', got;
  END IF;
  -- AC-1, AC-2: one row per follow at reading with a next book, and only those.
  -- zz-fn-s lists s3 only (1-2 read, 3-4 to_read); zz-fn-t (tracking), zz-fn-u
  -- (unfollowed, 2 read) and zz-fn-off ('off') have none; the author lists a3,
  -- the earliest published unread; the shelf h3, its lowest unread ordinal; the
  -- universe v3, its lowest unread position, with no status row; zz-fn-dnf
  -- skips the DNF d2 for d3; zz-fn-rd, whose next book r2 is reading, has none;
  -- zz-fn-lis counts the listen l1 read and lists the unlisted l2; zz-fn-del
  -- skips the soft-deleted x2 for x3; zz-fn-done, every live book read, has none.
  -- A real row of any other kind has a user, so one here is a broken join: it stays in.
  SELECT string_agg(kind || ':' || entity_id || ':' || book_id || ':' || read || '/' || total, ' '
                    ORDER BY entity_id) INTO got
  FROM follow_next WHERE user_id = 'zz-fn' AND (kind <> 'subseries' OR entity_id LIKE 'zz-%');
  IF got IS DISTINCT FROM 'author:zz-fn-a:zz-fn-a3:1/4 series:zz-fn-del:zz-fn-x3:1/2 '
                       || 'series:zz-fn-dnf:zz-fn-d3:1/3 series:zz-fn-lis:zz-fn-l2:1/2 '
                       || 'series:zz-fn-s:zz-fn-s3:2/6 shelf:zz-fn-sh:zz-fn-h3:1/3 '
                       || 'subseries:zz-fn-ss:zz-fn-sub2:1/2 universe:zz-fn-v:zz-fn-v3:1/3' THEN
    RAISE EXCEPTION 'follow_next wrong: %', got;
  END IF;
  -- AC-2: read and total are series_progress's (a series' stated total_books).
  IF EXISTS (SELECT 1 FROM follow_next f JOIN series_progress p ON p.user_id = f.user_id AND p.series_id = f.entity_id
             WHERE f.user_id = 'zz-fn' AND f.kind = 'series'
               AND (f.read <> p.books_read OR f.total <> p.total_books)) THEN
    RAISE EXCEPTION 'follow_next read/total differ from series_progress';
  END IF;
  -- The name is the follow's; last_read_on its latest dated finish, NULL with only an undated one.
  SELECT name || ':' || coalesce(last_read_on::text, '-') INTO got FROM follow_next WHERE user_id = 'zz-fn' AND entity_id = 'zz-fn-s';
  IF got IS DISTINCT FROM 'Zz Fn Series:2026-03-05' THEN RAISE EXCEPTION 'follow_next name/last_read_on wrong: %', got; END IF;
  SELECT coalesce(last_read_on::text, '-') INTO got FROM follow_next WHERE user_id = 'zz-fn' AND entity_id = 'zz-fn-a';
  IF got IS DISTINCT FROM '-' THEN RAISE EXCEPTION 'follow_next dates an undated read: %', got; END IF;
  -- follow_queue holds every open book of a reading follow, in order: the one in
  -- hand first for zz-fn-rd, then its next; nothing read, DNF or removed.
  SELECT string_agg(book_id || ':' || coalesce(status, '-') || ':' || rank, ' ' ORDER BY rank, book_id) INTO got
  FROM follow_queue WHERE user_id = 'zz-fn' AND kind = 'series' AND entity_id IN ('zz-fn-rd', 'zz-fn-dnf', 'zz-fn-del');
  IF got IS DISTINCT FROM 'zz-fn-d3:to_read:1 zz-fn-r2:reading:1 zz-fn-x3:to_read:1 zz-fn-r3:to_read:2' THEN
    RAISE EXCEPTION 'follow_queue wrong: %', got;
  END IF;
END $$;

-- plan_suggestions (task 2.10b, D-104, D-108), on follow_next's fixture above:
-- groups 1-3 are follow_next's books, each once, the series kinds first (the
-- follow most recently read in first, then by name), then the shelf, then every
-- unread book of the author (earliest published first). Group 4 (task 5.38,
-- D-220) is zz-fn-b, unfollowed and last read 2026-03-05, inside three years of
-- 2026-11-10: its unread books no earlier group took and the series order
-- doesn't hold (s4 waits on s3; x2 and y2 are removed). zz-fn has no plan, no
-- release, no date added, no genre and no room, so groups 5-9 are empty; the
-- unlisted l2 is flagged. The test suite's test/plan-suggestions.test.ts holds
-- the roadmap Check's fixture.
-- Two kinds of real book are on zz-fn's sheet too, from tables with no user_id:
-- the next in a real subseries follow, and one to catch up on before a real
-- release. They are left out, and may rank between the fixture's, so its order
-- is its place among its own; that every rank runs 1..n is checked over them all.
DO $$
DECLARE got text;
BEGIN
  SELECT pg_get_function_result('plan_suggestions(text,text,bigint,date)'::regprocedure) INTO got;
  IF got IS DISTINCT FROM 'TABLE(book_id text, reason text, detail text, rank integer, status text, '
                       || 'unlisted boolean, period text, words integer, word_source text, '
                       || 'rec_rank integer, rec_reason text, rec_detail text, follows text[])' THEN
    RAISE EXCEPTION 'plan_suggestions columns wrong: %', got;
  END IF;
  SELECT string_agg(reason || ':' || book_id || ':' || place || CASE WHEN unlisted THEN ':unlisted' ELSE '' END, ' '
                    ORDER BY array_position(ARRAY['next_in_series', 'next_on_shelf', 'from_author', 'from_read_author'],
                                            reason), place)
    INTO got
  FROM (SELECT s.*, row_number() OVER (PARTITION BY s.reason ORDER BY s.rank) AS place
        FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10') s
        WHERE (s.book_id NOT LIKE 'zz-%' AND (s.reason = 'catch_up' OR s.follows[1] LIKE 'subseries:%')) IS NOT TRUE) mine;
  IF got IS DISTINCT FROM 'next_in_series:zz-fn-s3:1 next_in_series:zz-fn-l2:2:unlisted '
                       || 'next_in_series:zz-fn-x3:3 next_in_series:zz-fn-d3:4 next_in_series:zz-fn-sub2:5 '
                       || 'next_in_series:zz-fn-v3:6 next_on_shelf:zz-fn-h3:1 '
                       || 'from_author:zz-fn-a3:1 from_author:zz-fn-a2:2 from_author:zz-fn-a4:3 '
                       || 'from_read_author:zz-fn-h2:1 from_read_author:zz-fn-o1:2 from_read_author:zz-fn-r3:3 '
                       || 'from_read_author:zz-fn-t2:4 from_read_author:zz-fn-u3:5 from_read_author:zz-fn-v2:6' THEN
    RAISE EXCEPTION 'plan_suggestions wrong: %', got;
  END IF;
  SELECT string_agg(reason || ':' || book_id || ':' || rank || ' not ' || n, ' ' ORDER BY reason, n) INTO got
  FROM (SELECT s.*, row_number() OVER (PARTITION BY s.reason ORDER BY s.rank) AS n
        FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10') s) every_row
  WHERE rank <> n;
  IF got IS NOT NULL THEN
    RAISE EXCEPTION 'plan_suggestions ranks do not run 1..n in a group: %', got;
  END IF;
  SELECT detail INTO got FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10') WHERE book_id = 'zz-fn-s3';
  IF got IS DISTINCT FROM 'Next in Zz Fn Series · you''ve read 2 of 6' THEN
    RAISE EXCEPTION 'plan_suggestions detail wrong: %', got;
  END IF;
  -- Recommended (task 5.38c, D-220): every book of groups 1-4 above is ranked,
  -- the fixture's 16 among them, once each, 1..n with no gap; nothing else is.
  -- Catch up (5.59) is ranked too: the fixture has none, a real release may.
  SELECT count(rec_rank) FILTER (WHERE book_id LIKE 'zz-%') || '/'
         || (count(DISTINCT rec_rank) = count(rec_rank) AND min(rec_rank) = 1 AND max(rec_rank) = count(rec_rank))
         || '/' || count(*) FILTER (WHERE (rec_rank IS NULL) <> (reason NOT IN
              ('catch_up', 'next_in_series', 'next_on_shelf', 'from_author', 'from_read_author', 'on_deck')))
    INTO got
  FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10');
  IF got IS DISTINCT FROM '16/true/0' THEN
    RAISE EXCEPTION 'plan_suggestions rec_rank wrong: %', got;
  END IF;
END $$;

-- plan_sheet (task 5.58, D-253), on the same fixture: without the rest it is
-- plan_suggestions, row for row; with it, the same rows and then, under
-- 'everything', the to_read and unlisted books no group lists: here two by an
-- author never read, and not the book 2 that waits on one of them.
DO $$
DECLARE got text;
BEGIN
  INSERT INTO authors (id, name) VALUES ('zz-fn-new', 'Zz Fn New');
  INSERT INTO book_series (id, name) VALUES ('zz-fn-ps', 'Zz Fn Ps');
  INSERT INTO books (id, title, author_id, series_id, series_position) VALUES
    ('zz-fn-ps1', 'Zz Fn Ps1', 'zz-fn-new', 'zz-fn-ps', 1), ('zz-fn-ps2', 'Zz Fn Ps2', 'zz-fn-new', 'zz-fn-ps', 2),
    ('zz-fn-ps0', 'Zz Fn Ps0', 'zz-fn-new', NULL, NULL);
  INSERT INTO book_status (user_id, book_id, status) VALUES
    ('zz-fn', 'zz-fn-ps1', 'to_read'), ('zz-fn', 'zz-fn-ps2', 'to_read'), ('zz-fn', 'zz-fn-ps0', 'unlisted');
  SELECT count(*)::text INTO got FROM (
    (SELECT * FROM plan_sheet('zz-fn', '2027-Q2', 0, '2026-11-10', false)
     EXCEPT SELECT * FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10'))
    UNION ALL
    (SELECT * FROM plan_suggestions('zz-fn', '2027-Q2', 0, '2026-11-10')
     EXCEPT SELECT * FROM plan_sheet('zz-fn', '2027-Q2', 0, '2026-11-10', true) WHERE reason <> 'everything')) d;
  IF got IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'plan_sheet and plan_suggestions differ in % rows', got;
  END IF;
  SELECT string_agg(book_id || CASE WHEN unlisted THEN ':unlisted' ELSE '' END, ' ' ORDER BY book_id) INTO got
  FROM plan_sheet('zz-fn', '2027-Q2', 0, '2026-11-10', true)
  WHERE reason = 'everything' AND book_id LIKE 'zz-fn-ps%' AND detail IS NULL AND rec_rank IS NULL AND follows IS NULL;
  -- The To read book 1 is Waiting longest's since task 5.59 (TASK-297): it lists
  -- the oldest To read books no other group does. The Unlisted one is the rest's.
  IF got IS DISTINCT FROM 'zz-fn-ps0:unlisted' THEN
    RAISE EXCEPTION 'plan_sheet rest wrong: %', got;
  END IF;
  SELECT string_agg(book_id || ':' || reason, ' ' ORDER BY book_id) INTO got
  FROM plan_sheet('zz-fn', '2027-Q2', 0, '2026-11-10', true) WHERE book_id LIKE 'zz-fn-ps%';
  IF got IS DISTINCT FROM 'zz-fn-ps0:everything zz-fn-ps1:waiting_longest' THEN
    RAISE EXCEPTION 'plan_sheet groups wrong: %', got;
  END IF;
  -- plan_waiting and plan_placed (task 5.61), the series rule plan_sheet and the
  -- draft share: both books of the series wait; book 1 On deck, or planned at or
  -- before the target, is placed and waits no more; in the bare year after the
  -- target's quarter it waits still.
  SELECT string_agg(w.book_id || ':' || w.series_position, ' ' ORDER BY w.book_id) INTO got
  FROM plan_waiting('zz-fn', '2027-Q2') w WHERE w.series_id = 'zz-fn-ps';
  IF got IS DISTINCT FROM 'zz-fn-ps1:1 zz-fn-ps2:2' THEN
    RAISE EXCEPTION 'plan_waiting wrong: %', got;
  END IF;
  INSERT INTO reading_plan (user_id, book_id, period) VALUES ('zz-fn', 'zz-fn-ps1', '2027');
  SELECT (SELECT count(*) FROM plan_placed('zz-fn', '2027-Q2') WHERE book_id = 'zz-fn-ps1') || '/'
      || (SELECT count(*) FROM plan_placed('zz-fn', '2027') WHERE book_id = 'zz-fn-ps1') || '/'
      || (SELECT count(*) FROM plan_waiting('zz-fn', '2027-Q2') WHERE book_id = 'zz-fn-ps1') || '/'
      || (SELECT count(*) FROM plan_waiting('zz-fn', '2028-Q1') WHERE book_id = 'zz-fn-ps1') INTO got;
  IF got IS DISTINCT FROM '0/1/1/0' THEN
    RAISE EXCEPTION 'plan_placed for a bare year wrong: %', got;
  END IF;
  UPDATE reading_plan SET period = 'on_deck', ordinal = 1 WHERE book_id = 'zz-fn-ps1';
  SELECT string_agg(w.book_id, ' ' ORDER BY w.book_id) INTO got
  FROM plan_waiting('zz-fn', '2027-Q2') w WHERE w.series_id = 'zz-fn-ps';
  IF got IS DISTINCT FROM 'zz-fn-ps2' THEN
    RAISE EXCEPTION 'plan_waiting with book 1 On deck wrong: %', got;
  END IF;
  DELETE FROM reading_plan WHERE book_id = 'zz-fn-ps1';
  -- The fixture goes again: later blocks count its tables.
  DELETE FROM book_status WHERE book_id LIKE 'zz-fn-ps%';
  DELETE FROM books WHERE id LIKE 'zz-fn-ps%';
  DELETE FROM book_series WHERE id = 'zz-fn-ps';
  DELETE FROM authors WHERE id = 'zz-fn-new';
END $$;

-- Applying views.sql leaves every table analyzed. A table the planner has no
-- statistics for gets nested-loop plans that ran for minutes on a preview of
-- live (2026-10-02).
DO $$
DECLARE missing text;
BEGIN
  SELECT string_agg(relname, ', ' ORDER BY relname) INTO missing
  FROM pg_stat_user_tables
  WHERE schemaname = 'public' AND last_analyze IS NULL AND last_autoanalyze IS NULL;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'tables never analyzed after views.sql: %', missing;
  END IF;
END $$;

ROLLBACK;

\echo 'test_views.sql: all assertions passed'
