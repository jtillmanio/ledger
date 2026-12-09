-- Task 5.38b (TASK-224, D-220 amending D-117's *past reads are not backfilled*): the series, subseries and
-- universes you had started follow themselves, once. Almost every read came in through the books cutover's load,
-- and only a finish in the app follows (2.2h), so most of what you were partway through followed nothing.
-- Each statement follows, as `reading`, every series, subseries and universe with a live book read and a live book
-- neither read nor DNF (followFinish's test at a finish, src/db/writes.ts), and no follow row. Read is a read_events
-- row (a listen included, D-85) or a `read` status with no log row: what book_reads counts. Base tables only: no view
-- exists yet when an empty database is migrated, and production's are only as new as its last Release.
-- ON CONFLICT DO NOTHING keeps every follow row already there, `off` (*Not following*) and `tracking` (*On hold*,
-- D-118) included, and any a finish writes before the Release; a second run writes nothing. Only follow rows are
-- written: no book, status, read or plan row. series_follows and universe_follows are per user; subseries_follows
-- has no user_id (D-91), so one row when any user qualifies. No down file: it drops and retypes nothing, and a
-- follow written here can't be told from one written since (owner, the plan gate); *Not following* is the way out.
INSERT INTO series_follows (user_id, series_id, state)
SELECT DISTINCT r.user_id, b.series_id, 'reading'
FROM (SELECT e.user_id, e.book_id FROM read_events e WHERE e.book_id IS NOT NULL
      UNION
      SELECT s.user_id, s.book_id FROM book_status s WHERE s.status = 'read') r
JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
WHERE b.series_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM books o
              LEFT JOIN book_status os ON os.user_id = r.user_id AND os.book_id = o.id
              WHERE o.series_id = b.series_id AND o.deleted_at IS NULL
                AND (os.status IS NULL OR os.status NOT IN ('read', 'dnf')))
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO subseries_follows (subseries_id, state)
SELECT DISTINCT b.subseries_id, 'reading'
FROM (SELECT e.user_id, e.book_id FROM read_events e WHERE e.book_id IS NOT NULL
      UNION
      SELECT s.user_id, s.book_id FROM book_status s WHERE s.status = 'read') r
JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
WHERE b.subseries_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM books o
              LEFT JOIN book_status os ON os.user_id = r.user_id AND os.book_id = o.id
              WHERE o.subseries_id = b.subseries_id AND o.deleted_at IS NULL
                AND (os.status IS NULL OR os.status NOT IN ('read', 'dnf')))
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO universe_follows (user_id, universe_id, state)
SELECT DISTINCT r.user_id, b.universe_id, 'reading'
FROM (SELECT e.user_id, e.book_id FROM read_events e WHERE e.book_id IS NOT NULL
      UNION
      SELECT s.user_id, s.book_id FROM book_status s WHERE s.status = 'read') r
JOIN books b ON b.id = r.book_id AND b.deleted_at IS NULL
WHERE b.universe_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM books o
              LEFT JOIN book_status os ON os.user_id = r.user_id AND os.book_id = o.id
              WHERE o.universe_id = b.universe_id AND o.deleted_at IS NULL
                AND (os.status IS NULL OR os.status NOT IN ('read', 'dnf')))
ON CONFLICT DO NOTHING;
