// The /progress page's rows: books and comics here, watch's from its own module, in one statement (6.80, 6.82, D-282).
import { sql } from "./index";
import { listOrder } from "./library-queries";
import type { SqlPart } from "./query-parts";
import { watchProgress } from "./watch-progress-queries";
import type { Dir } from "@/lib/library-sort";
import type { Medium } from "@/lib/last-medium";
import type { ListSort } from "@/lib/list-sort";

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
  medium: Medium;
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
 * One medium's piece of `progressRows`' statement, written in the medium's own module (6.82, D-282). `parts` are its
 * named parts, `a AS (…), b AS (…)`, with no WITH and no comma at the end, every name its own; `rows` are the SELECTs
 * that list its rows. Neither is sent: the page is one query. The union matches columns by their place, so each SELECT
 * gives `listed`'s in its order: section, medium, kind, id, name, read, total, next, parent_kind, parent_id, last_on,
 * subseries, waiting, missing, rereading.
 */
export type ProgressPiece = { parts: SqlPart; rows: SqlPart };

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
 * - Watch's shows and franchises are its own piece: `watchProgress` says which are listed, and where (6.82).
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
  const watch = watchProgress();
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
    ), ${watch.parts}, listed AS (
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
      ${watch.rows}
    )
    SELECT l.section, l.medium, l.kind, l.id, l.name, l.read, l.total, l.next,
           l.parent_kind AS "parentKind", l.parent_id AS "parentId",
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
