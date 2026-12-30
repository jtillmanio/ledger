// Watch's rows on /progress: its shows and its franchises, as a piece of that page's one statement (6.82, D-282).
import { sql } from "./index";
import type { ProgressPiece } from "./progress-queries";
import { nextSeasonSql } from "./watch-queries";

/**
 * Watch needs no follow (task 8.8, TASK-199; D-109, MR-D23): a show whose `show_progress` state is `watching` is in
 * the middle (`read / total` its seasons watched of its seasons), `caught_up` (a returning show with every season out
 * watched) is *Waiting*, `watched` completed; `dropped`, `parked`, `to_watch` and a show with no season known are on no
 * tab, and a film is a row nowhere. A franchise, over `franchise_progress`, is in the middle with some but not all of
 * its titles watched, and completed with every one of two or more watched, or waiting when one of them is a caught-up
 * show (a returning show is not done). Both stand flat, nesting under nothing, and name their next as `ProgressNext`
 * says. A show's last day is its last touch, a franchise's the latest of its titles'. `progressRows` puts this in.
 */
export function watchProgress(): ProgressPiece {
  return {
    parts: sql`show_touch AS (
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
    )`,
    rows: sql`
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
      WHERE fs.section IS NOT NULL`,
  };
}
