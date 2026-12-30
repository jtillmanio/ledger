// Books' rows on /progress: series, sub-series, universes, authors and shelves, as a piece of that page's one statement (6.82, D-282).
import { sql } from "./index";
import type { ProgressPiece } from "./progress-queries";

/**
 * Which groupings are listed, and where (task 5.12). `progressRows` puts this in.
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
 * A row's last day is its latest `book_reads.finished_on` over its live books, as `follow_queue.last_read_on`.
 */
export function bookProgress(userId: string): ProgressPiece {
  return {
    parts: sql`members AS (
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
    )`,
    rows: sql`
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
      LEFT JOIN pass_next pn ON br.rereading AND pn.kind = br.kind AND pn.entity_id = br.id`,
  };
}
