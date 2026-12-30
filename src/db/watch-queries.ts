import { sql } from "./index";
import { today } from "@/lib/finish-date";
import { INT_MAX } from "@/lib/row-id";
import { PROVIDER_KINDS, PROVIDER_REGION } from "@/lib/tmdb";
import { ENDED_STATUSES } from "@/lib/watch-seasons";
import { bandRange, isFiltered, parseWatchFilter, type WatchFilter } from "@/lib/watch-filters";
import { STREAM_KINDS, type WhereSnapshot } from "@/lib/where-to-watch";

/** The provider kinds in TMDB's order, which a snapshot's rows are listed in (streaming first). */
const KIND_ORDER = [...PROVIDER_KINDS];
/** The kinds the list's *Where to watch* filter and its choices read: streaming, never rent or buy (TASK-205). */
const STREAMS = [...STREAM_KINDS];
/** The TMDB statuses of a show that will not gain a season: *Check for new seasons* skips them (TASK-203). */
const ENDED = [...ENDED_STATUSES];

/*
 * The watch dashboard's reads (task 8.7, TASK-195; F-53; D-40, D-65, D-179, D-213, FP-D12, MR-Q7). Raw SQL
 * over show_progress and the watch tables, as the other `*-queries.ts` modules are for theirs; beside
 * watch-writes.ts. Nothing here carries a user_id (D-91), and soft-deleted titles are in nothing (hard rule
 * 4: show_progress filters them, the film halves say so).
 *
 * Each show lands in at most one of Now, Up next and Paused: a started show untouched for more than
 * PAUSED_AFTER_DAYS is Paused, and leaves the other two. Its last touch is derived, never stored (D-213 (3)):
 * the latest of its seasons' `season_status.watched_on` and `started_on` and their `watch_events.watched_on`.
 * Dropped and parked shows are out of all three through their show_progress state, and a film through its
 * status. Each read is one statement: test/query-budget.test.ts counts every `sql` call, a fragment included,
 * so the last-touch subquery is written out in each read that needs it.
 */

/** Paused is a started show untouched for more than four weeks (FP-D12): 29 days is Paused, 28 is not. */
const PAUSED_AFTER_DAYS = 28;

/**
 * A show's next season number, one rule on every screen (task 8.8, TASK-199; TASK-198's open question): the season
 * under way, the lowest whose status is `watching`, else `show_progress.next_season`, the first not watched. With S1
 * watched, S2 not begun and S3 watching, it is S3: the dashboard's Paused, `/watch/status`'s *Watching* and
 * `/progress`'s row (`watchProgress`, in watch-progress-queries.ts) all say so. A SQL expression, taking the show's
 * id and its `show_progress` alias, so each read keeps its one statement; pass it through `sql.unsafe`, never a
 * user's text.
 */
export const nextSeasonSql = (titleId: string, progress: string): string => `COALESCE((
  SELECT MIN(w.season_number) FROM seasons w JOIN season_status ws ON ws.season_id = w.id
  WHERE w.title_id = ${titleId} AND w.season_number >= 1 AND ws.status = 'watching'), ${progress}.next_season)`;

/** Up next's slot shows five (frames B1–B6); the total counts the rest. */
const UP_NEXT_ROWS = 5;

/** One Now row: a show's season in flight, or a film being watched (owner, TASK-195's plan gate). The season
 * fields are NULL on a film; `started_on` is the Eastern day the season entered `watching`. */
export type WatchNowRow = {
  kind: "tv" | "movie";
  id: string;
  name: string;
  season_id: string | null;
  season_number: number | null;
  network: string | null;
  episodes: number | null;
  air_year: number | null;
  watched_seasons: number | null;
  total_seasons: number | null;
  started_on: string | null;
  release_year: number | null;
  runtime: number | null;
  backdrop_path: string | null;
  poster_path: string | null;
  /** The title's US where-to-watch snapshot, for the hero's *Where to watch* line (task 8.9, TASK-205; B1). */
  where: WhereSnapshot;
};

/**
 * Now (D-179: the season is the unit): one row per show with a season `watching`, its lowest such season,
 * while the show's state is `watching` and it isn't Paused; then each film whose status is `watching`. The
 * most recently started first; a film has no start, so it follows the seasons, oldest added first. Each row
 * carries its title's US where-to-watch snapshot (task 8.9, TASK-205) in this statement, so the hero's line
 * costs the dashboard no read of its own.
 */
export async function watchNow(day = today()): Promise<WatchNowRow[]> {
  return sql<WatchNowRow[]>`
    WITH touch AS (
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_touched
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    ), shows AS (
      SELECT DISTINCT ON (t.id)
        t.id, t.name, s.id AS season_id, s.season_number, t.networks[1] AS network, s.episode_count AS episodes,
        s.air_year, sp.watched_seasons, sp.total_seasons, ss.started_on, t.release_year, t.runtime,
        t.backdrop_path, t.poster_path, t.added_at
      FROM show_progress sp
      JOIN titles t         ON t.id = sp.title_id
      JOIN seasons s        ON s.title_id = t.id AND s.season_number >= 1
      JOIN season_status ss ON ss.season_id = s.id AND ss.status = 'watching'
      LEFT JOIN touch tc    ON tc.title_id = t.id
      WHERE sp.state = 'watching'
        AND NOT (tc.last_touched IS NOT NULL AND tc.last_touched < ${day}::date - ${PAUSED_AFTER_DAYS}::int)
      ORDER BY t.id, s.season_number
    ), now AS (
      SELECT 'tv' AS kind, id, name, season_id, season_number, network, episodes, air_year, watched_seasons,
             total_seasons, started_on, release_year, runtime, backdrop_path, poster_path, added_at
      FROM shows
      UNION ALL
      SELECT 'movie', t.id, t.name, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL::date, t.release_year, t.runtime,
             t.backdrop_path, t.poster_path, t.added_at
      FROM titles t
      JOIN title_status ts ON ts.title_id = t.id AND ts.status = 'watching'
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL
    )
    SELECT kind, id, name, season_id, season_number, network, episodes, air_year, watched_seasons, total_seasons,
           started_on::text AS started_on, release_year, runtime, backdrop_path, poster_path,
           json_build_object(
             'checked_at', (SELECT pc.fetched_at FROM title_provider_checks pc
                            WHERE pc.title_id = now.id AND pc.region = ${PROVIDER_REGION}),
             'providers', COALESCE((
               SELECT json_agg(json_build_object('provider', tp.provider, 'kind', tp.kind)
                               ORDER BY array_position(${KIND_ORDER}::text[], tp.kind), tp.provider)
               FROM title_providers tp WHERE tp.title_id = now.id AND tp.region = ${PROVIDER_REGION}), '[]'::json)
           ) AS "where"
    FROM now
    ORDER BY started_on DESC NULLS LAST, added_at, id
  `;
}

/** One Up next row: a show's `next_season` is the season *Start S{n}* opens (NULL on a film). */
export type UpNextRow = {
  kind: "tv" | "movie";
  id: string;
  name: string;
  next_season: number | null;
  network: string | null;
  release_year: number | null;
  runtime: number | null;
  poster_path: string | null;
};

/** A genre chip: how many titles in the queue (for the kind chosen) carry it. */
export type UpNextGenre = { genre: string; titles: number };

export type UpNext = { rows: UpNextRow[]; total: number; genres: UpNextGenre[] };

/** *All · Film · TV* (D-179) and a genre chip: undefined is All, and no genre. */
export type UpNextFilter = { kind?: "movie" | "tv"; genre?: string };

/**
 * Up next (D-179: no stored order, no Reorder): shows in state `to_watch` or `watching` with a next season,
 * none of it under way and not Paused, and films `to_watch` (a film with no status row is `to_watch`, as
 * watch-writes' blank row is), oldest added first. The kind narrows the queue; the genre narrows it again
 * without reordering it. `total` counts every row the filters leave; the chips count the queue for the kind
 * before the genre narrows it, so choosing one never hides the others. Most titles first, then by name.
 */
export async function watchUpNext(filter: UpNextFilter = {}, limit = UP_NEXT_ROWS, day = today()): Promise<UpNext> {
  const kind = filter.kind ?? null;
  const genre = filter.genre ?? null;
  const [row] = await sql<UpNext[]>`
    WITH touch AS (
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_touched
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    ), queue AS (
      SELECT 'tv' AS kind, t.id, t.name, sp.next_season, t.networks[1] AS network, t.release_year, t.runtime,
             t.poster_path, t.genres, t.added_at
      FROM show_progress sp
      JOIN titles t      ON t.id = sp.title_id
      LEFT JOIN touch tc ON tc.title_id = t.id
      WHERE sp.state IN ('to_watch', 'watching') AND sp.next_season IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM seasons s JOIN season_status ss ON ss.season_id = s.id
          WHERE s.title_id = t.id AND s.season_number >= 1 AND ss.status = 'watching')
        AND NOT (sp.state = 'watching' AND tc.last_touched IS NOT NULL
                 AND tc.last_touched < ${day}::date - ${PAUSED_AFTER_DAYS}::int)
      UNION ALL
      SELECT 'movie', t.id, t.name, NULL, NULL, t.release_year, t.runtime, t.poster_path, t.genres, t.added_at
      FROM titles t
      LEFT JOIN title_status ts ON ts.title_id = t.id
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL AND COALESCE(ts.status, 'to_watch') = 'to_watch'
    ), kinds AS (
      SELECT * FROM queue WHERE ${kind}::text IS NULL OR kind = ${kind}::text
    ), shown AS (
      SELECT * FROM kinds WHERE ${genre}::text IS NULL OR ${genre}::text = ANY (genres)
    )
    SELECT
      (SELECT COALESCE(json_agg(json_build_object(
                'kind', r.kind, 'id', r.id, 'name', r.name, 'next_season', r.next_season, 'network', r.network,
                'release_year', r.release_year, 'runtime', r.runtime, 'poster_path', r.poster_path)
              ORDER BY r.added_at, r.id), '[]'::json)
       FROM (SELECT * FROM shown ORDER BY added_at, id LIMIT ${limit}) r) AS rows,
      (SELECT COUNT(*)::int FROM shown) AS total,
      (SELECT COALESCE(json_agg(json_build_object('genre', c.genre, 'titles', c.titles)
              ORDER BY c.titles DESC, c.genre), '[]'::json)
       FROM (SELECT g AS genre, COUNT(DISTINCT kinds.id)::int AS titles
             FROM kinds, unnest(kinds.genres) g GROUP BY g) c) AS genres
  `;
  return row;
}

/** One Paused row: the season its verb marks (the one under way, else the next) and when it was last touched. */
export type PausedRow = {
  id: string;
  name: string;
  season_id: string;
  season_number: number;
  network: string | null;
  poster_path: string | null;
  last_touched: string;
};

/**
 * Paused (FP-D12, MR-Q7): shows in state `watching` (started, with a season left, not caught up, dropped or
 * parked) last touched more than PAUSED_AFTER_DAYS before `day`. A show with no known date is never Paused:
 * nothing says it is untouched. The most recently touched first.
 */
export async function watchPaused(day = today()): Promise<PausedRow[]> {
  return sql<PausedRow[]>`
    WITH touch AS (
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_touched
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    )
    SELECT t.id, t.name, s.id AS season_id, s.season_number, t.networks[1] AS network, t.poster_path,
           tc.last_touched::text AS last_touched
    FROM show_progress sp
    JOIN titles t  ON t.id = sp.title_id
    JOIN touch tc  ON tc.title_id = t.id
    JOIN seasons s ON s.title_id = t.id AND s.season_number = ${sql.unsafe(nextSeasonSql("t.id", "sp"))}
    WHERE sp.state = 'watching' AND tc.last_touched < ${day}::date - ${PAUSED_AFTER_DAYS}::int
    ORDER BY tc.last_touched DESC, t.id
  `;
}

/** *2026 so far*: three counts, all of one year. */
export type WatchYear = { films: number; seasons: number; shows: number };

/**
 * *2026 so far* (§14.1, FP-D12's rollup): the year's film and season watches from `watch_events`, each watch
 * counted, a rewatch in its own year (D-65's rule for reads; owner, TASK-195's plan gate), Specials (season 0)
 * aside; and the shows finished: a show whose state is `watched` or `caught_up` (everything out so far seen),
 * by the year its last season was finished. An undated watch is in no year; a removed title in nothing.
 */
export async function watchYearSoFar(year: number): Promise<WatchYear> {
  const [row] = await sql<WatchYear[]>`
    SELECT
      (SELECT COUNT(*) FROM watch_events e
       JOIN titles t ON t.id = e.title_id AND t.kind = 'movie' AND t.deleted_at IS NULL
       WHERE extract(year FROM e.watched_on) = ${year})::int AS films,
      (SELECT COUNT(*) FROM watch_events e
       JOIN seasons s ON s.id = e.season_id AND s.season_number >= 1
       JOIN titles t  ON t.id = s.title_id AND t.deleted_at IS NULL
       WHERE extract(year FROM e.watched_on) = ${year})::int AS seasons,
      (SELECT COUNT(*) FROM show_progress sp
       WHERE sp.state IN ('watched', 'caught_up')
         AND (SELECT extract(year FROM MAX(ss.watched_on))
              FROM seasons s JOIN season_status ss ON ss.season_id = s.id
              WHERE s.title_id = sp.title_id AND s.season_number >= 1) = ${year})::int AS shows
  `;
  return row;
}

/** A season on Position's show rail: its number and its own status (`to_watch` when it has no row). */
export type PositionSeason = { number: number; status: "to_watch" | "watching" | "watched" };

/** A franchise title on Position's coarse rail: a film is one unit, a show its seasons (D-179). */
export type PositionTitle = {
  id: string;
  name: string;
  kind: "tv" | "movie";
  units: number;
  /** As `franchise_progress` counts it: a film `watched`, a show `watched` or `caught_up`. */
  watched: boolean;
  /** A show's seasons watched and its seasons, for the share its cell fills; NULL on a film. */
  watched_seasons: number | null;
  total_seasons: number | null;
};

export type PositionFranchise = {
  id: string;
  name: string;
  hue: number | null;
  /** `franchise_progress`: its live titles, and those watched. */
  total: number;
  watched: number;
  /** Its live titles in release order. */
  titles: PositionTitle[];
};

/** One show's Position: the season under way (Now's), every season, and its franchise, NULL when in none. */
export type WatchPositionRow = {
  id: string;
  name: string;
  season_number: number;
  seasons: PositionSeason[];
  franchise: PositionFranchise | null;
};

/**
 * Position (task 8.7, TASK-197; D-179, MR-D10; STYLE_GUIDE §17.3, frames B1 and B2): for each show Now holds (the
 * same shows, by Now's own filter), franchise → seasons. The coarse rail is the franchise's live titles in release
 * order, with the count `franchise_progress` gives; the fine rail is the show's seasons. A show in two franchises
 * (a nested one and its parent, 2.5d) takes the nested one, the narrower position, then the first by id. One
 * statement, so it joins the dashboard's one wave; the page draws the first show in Now.
 */
export async function watchPosition(day = today()): Promise<WatchPositionRow[]> {
  return sql<WatchPositionRow[]>`
    WITH touch AS (
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_touched
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    ), shows AS (
      SELECT DISTINCT ON (t.id) t.id, t.name, s.season_number
      FROM show_progress sp
      JOIN titles t         ON t.id = sp.title_id
      JOIN seasons s        ON s.title_id = t.id AND s.season_number >= 1
      JOIN season_status ss ON ss.season_id = s.id AND ss.status = 'watching'
      LEFT JOIN touch tc    ON tc.title_id = t.id
      WHERE sp.state = 'watching'
        AND NOT (tc.last_touched IS NOT NULL AND tc.last_touched < ${day}::date - ${PAUSED_AFTER_DAYS}::int)
      ORDER BY t.id, s.season_number
    ), fr AS (
      SELECT DISTINCT ON (ft.title_id) ft.title_id, f.id, f.name, f.hue
      FROM franchise_titles ft
      JOIN franchises f ON f.id = ft.franchise_id
      WHERE ft.title_id IN (SELECT id FROM shows)
      ORDER BY ft.title_id, (f.parent_id IS NULL), f.id
    )
    SELECT sh.id, sh.name, sh.season_number,
      (SELECT COALESCE(json_agg(json_build_object('number', s.season_number, 'status', COALESCE(ss.status, 'to_watch'))
                                ORDER BY s.season_number), '[]'::json)
       FROM seasons s LEFT JOIN season_status ss ON ss.season_id = s.id
       WHERE s.title_id = sh.id AND s.season_number >= 1) AS seasons,
      CASE WHEN fr.id IS NULL THEN NULL ELSE json_build_object(
        'id', fr.id, 'name', fr.name, 'hue', fr.hue, 'total', fp.total_titles, 'watched', fp.watched_titles,
        'titles', (
          SELECT COALESCE(json_agg(json_build_object(
                   'id', t.id, 'name', t.name, 'kind', t.kind,
                   'units', CASE WHEN t.kind = 'tv' THEN GREATEST(COALESCE(p.total_seasons, 0), 1) ELSE 1 END,
                   'watched', COALESCE((t.kind = 'movie' AND ts.status = 'watched')
                                       OR (t.kind = 'tv' AND p.state IN ('watched', 'caught_up')), false),
                   'watched_seasons', p.watched_seasons, 'total_seasons', p.total_seasons)
                 ORDER BY ft.release_ordinal NULLS LAST, t.id), '[]'::json)
          FROM franchise_titles ft
          JOIN titles t              ON t.id = ft.title_id AND t.deleted_at IS NULL
          LEFT JOIN title_status ts  ON ts.title_id = t.id
          LEFT JOIN show_progress p  ON p.title_id = t.id
          WHERE ft.franchise_id = fr.id)
      ) END AS franchise
    FROM shows sh
    LEFT JOIN fr                    ON fr.title_id = sh.id
    LEFT JOIN franchise_progress fp ON fp.franchise_id = fr.id
    ORDER BY sh.id
  `;
}

/** A show's season on the watch list: its own status (`to_watch` when it has no row) and rating. */
export type ListSeason = {
  id: string;
  number: number;
  episodes: number | null;
  air_year: number | null;
  status: "to_watch" | "watching" | "watched";
  rating: number | null;
};

/**
 * One watch list row (task 8.3, TASK-187). `place` is a show's first network or a film's first studio;
 * `person` the first director (a film) or creator (a show), and `person_id` theirs, which the row's name links to
 * (the person page, task 8.10). `status` is a film's `title_status` (`to_watch`
 * with no row) or a show's `show_progress` state, derived from its seasons, never stored (2.20). `rating` is
 * the title's own; `watched_on` a film's first watch day (NULL on a show). The totals, watched count and next
 * season are show_progress's, NULL on a film, and `seasons` is empty on one.
 */
export type ListRow = {
  kind: "movie" | "tv";
  id: string;
  name: string;
  release_year: number | null;
  place: string | null;
  runtime: number | null;
  poster_path: string | null;
  person: string | null;
  person_id: string | null;
  status: string;
  rating: number | null;
  watched_on: string | null;
  total_seasons: number | null;
  total_episodes: number | null;
  watched_seasons: number | null;
  next_season: number | null;
  seasons: ListSeason[];
};

/**
 * The watch list (task 8.3, TASK-187; F-51): every live film and show (hard rule 4: show_progress leaves out
 * a removed show, the film half says so), by name. One statement: the credit and the seasons are subqueries,
 * so a show with ten seasons is still one row. The first director or creator is the lowest billing ordinal,
 * then the name (TMDB bills no ordinal for crew, so the name decides). Season 0, TMDB's Specials, is not
 * listed, as show_progress doesn't count it.
 *
 * `filter` (TASK-188, `src/lib/watch-filters.ts`) narrows it in the same statement: the kind; every genre
 * named (`genres @>`), the network and the studio (`@>`, each on its GIN index); a person, through `EXISTS` on
 * `title_credits` (in `role` when one is given); a length band, on a film's `runtime` or a show's
 * `show_progress.total_seasons`, so a title with no figure is in no band; and where to watch (task 8.9,
 * TASK-205), through `EXISTS` on the title's latest US snapshot (`title_providers`, which every refresh
 * replaces), streaming kinds only: a title Netflix only rents is not *on Netflix*. A value that is NULL here is
 * no filter.
 */
export async function watchList(filter: WatchFilter = {}): Promise<ListRow[]> {
  return (await listRows(filter, null)).map(listRow);
}

/** A list row with what a saved view adds: `hand` is its `watch_view_titles` kind in the view (NULL with none,
 * and always without a view), `matched` whether the filters match it. */
type HandRow = ListRow & { hand: "added" | "removed" | null; matched: boolean };

/** A list row as `watchList` answers it, without the view's two columns. */
function listRow({ hand: _h, matched: _m, ...row }: HandRow): ListRow {
  void _h;
  void _m;
  return row;
}

/**
 * The list's one statement (TASK-187, TASK-188), for `watchList` and, with `viewId`, for a saved view
 * (TASK-189). Without a view, the rows the filters match. With one, the live titles the view could hold: the
 * filters' matches when it has any (a view with none matches nothing: it is all hand-picked), and its `added`
 * titles, each with its `hand` row and whether the filters match it; `watchViewRows` splits members from
 * removed. One statement and no fragment either way, so `/watch/list` reads its list in one query, a view's
 * included (test/query-budget.test.ts).
 */
async function listRows(filter: WatchFilter, viewId: string | null): Promise<HandRow[]> {
  const filtered = isFiltered(filter);
  const kind = filter.kind ?? null;
  const genres = filter.genres?.length ? filter.genres : null;
  const network = filter.network ? [filter.network] : null;
  const studio = filter.studio ? [filter.studio] : null;
  const provider = filter.provider ?? null;
  const person = filter.person ?? null;
  const role = filter.person ? (filter.role ?? null) : null;
  const band = filter.kind && filter.length ? bandRange(filter.kind, filter.length) : null;
  const banded = band !== null;
  const min = band?.min ?? null;
  const max = band?.max ?? null;
  return sql<HandRow[]>`
    SELECT t.kind, t.id, t.name, t.release_year,
           CASE WHEN t.kind = 'tv' THEN t.networks[1] ELSE t.studios[1] END AS place,
           t.runtime, t.poster_path, pc.name AS person, pc.id AS person_id,
           CASE WHEN t.kind = 'tv' THEN sp.state ELSE COALESCE(ts.status, 'to_watch') END AS status,
           ts.rating,
           CASE WHEN t.kind = 'movie' THEN ts.watched_on::text END AS watched_on,
           sp.total_seasons, sp.total_episodes, sp.watched_seasons, sp.next_season,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', s.id, 'number', s.season_number, 'episodes', s.episode_count, 'air_year', s.air_year,
                      'status', COALESCE(ss.status, 'to_watch'), 'rating', ss.rating)
                    ORDER BY s.season_number)
             FROM seasons s LEFT JOIN season_status ss ON ss.season_id = s.id
             WHERE s.title_id = t.id AND s.season_number >= 1), '[]'::json) AS seasons,
           vt.kind AS hand, m.matched
    FROM titles t
    LEFT JOIN title_status ts  ON ts.title_id = t.id
    LEFT JOIN show_progress sp ON sp.title_id = t.id
    LEFT JOIN watch_view_titles vt ON vt.view_id = ${viewId}::text AND vt.title_id = t.id
    LEFT JOIN LATERAL (
      SELECT p.id, p.name FROM title_credits c JOIN people p ON p.id = c.person_id
      WHERE c.title_id = t.id AND c.role = CASE WHEN t.kind = 'tv' THEN 'creator' ELSE 'director' END
      ORDER BY c.ordinal NULLS LAST, p.name, p.id LIMIT 1) pc ON true
    CROSS JOIN LATERAL (SELECT (
          (${kind}::text IS NULL OR t.kind = ${kind}::text)
      AND (${genres}::text[] IS NULL OR t.genres @> ${genres}::text[])
      AND (${network}::text[] IS NULL OR t.networks @> ${network}::text[])
      AND (${studio}::text[] IS NULL OR t.studios @> ${studio}::text[])
      AND (${provider}::text IS NULL OR EXISTS (
        SELECT 1 FROM title_providers tp
        WHERE tp.title_id = t.id AND tp.region = ${PROVIDER_REGION} AND tp.provider = ${provider}::text
          AND tp.kind = ANY(${STREAMS}::text[])))
      AND (${person}::text IS NULL OR EXISTS (
        SELECT 1 FROM title_credits c
        WHERE c.title_id = t.id AND c.person_id = ${person}::text AND (${role}::text IS NULL OR c.role = ${role}::text)))
      AND (NOT ${banded}::boolean OR (
        CASE WHEN t.kind = 'movie' THEN t.runtime ELSE sp.total_seasons END >= COALESCE(${min}::int, 0)
        AND CASE WHEN t.kind = 'movie' THEN t.runtime ELSE sp.total_seasons END <= COALESCE(${max}::int, ${INT_MAX}::int)))
    ) AS matched) m
    WHERE t.deleted_at IS NULL AND (t.kind = 'movie' OR sp.title_id IS NOT NULL)
      AND CASE WHEN ${viewId}::text IS NULL THEN m.matched
               ELSE (${filtered}::boolean AND m.matched) OR vt.kind IS NOT DISTINCT FROM 'added' END
    ORDER BY lower(t.name), t.name, t.id
  `;
}

/** A saved view (task 8.3, TASK-189): its name and its filters, as `parseWatchFilter` leaves them. */
export type WatchView = { id: string; name: string; filters: WatchFilter };

/**
 * A view's stored `filters` (or a request's) as a `WatchFilter`, by the URL parser's rules
 * (`src/lib/watch-filters.ts`): a value it doesn't know is dropped, never an error, so a hand-edited row still
 * opens. Anything that isn't an object is no filter.
 */
export function storedFilter(raw: unknown): WatchFilter {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : undefined);
  const texts = (v: unknown) => (Array.isArray(v) ? v.filter((g): g is string => typeof g === "string") : undefined);
  return parseWatchFilter({
    kind: text(o.kind), genre: texts(o.genres), network: text(o.network), studio: text(o.studio),
    provider: text(o.provider), person: text(o.person), role: text(o.role), length: text(o.length),
  });
}

/** Every saved view, by name (the toolbar's row), each with its filters. */
export async function watchViews(): Promise<WatchView[]> {
  const rows = await sql<{ id: string; name: string; filters: unknown }[]>`
    SELECT id, name, filters FROM watch_views ORDER BY lower(name), name, id
  `;
  return rows.map((r) => ({ id: r.id, name: r.name, filters: storedFilter(r.filters) }));
}

/** A list row in a view: `added` when it is there by hand, an `added` row the view's filters don't match (or
 * the view has none). */
export type ViewRow = ListRow & { added: boolean };

/** A view's list: its members, and the titles removed from it that the filters would show (*Removed · 2*). */
export type ViewList = { view: WatchView; rows: ViewRow[]; removed: ListRow[] };

/**
 * A saved view's list (task 8.3, TASK-189; F-51): its members are worked out here, on every read, never stored
 * (hard rule 2): the filters' matches, plus its `added` titles, minus its `removed` ones (*filter ∪ added −
 * removed*). A view with no filters holds exactly its additions; a title added to the catalog later that
 * matches joins on its own; a removed title (soft-deleted) is in no view (hard rule 4). Sorted as the list.
 * Two statements, one after the other: the view's filters, then its list. Null when there is no such view.
 */
export async function watchViewList(id: string): Promise<ViewList | null> {
  const [row] = await sql<{ id: string; name: string; filters: unknown }[]>`
    SELECT id, name, filters FROM watch_views WHERE id = ${id}
  `;
  if (!row) return null;
  return watchViewRows({ id: row.id, name: row.name, filters: storedFilter(row.filters) });
}

/**
 * `watchViewList`'s list for a view already read (`watchViews()` answers each one's filters): one statement, so
 * the list page, which reads `watchViews()` for its toolbar row anyway, opens a view in two waves, not three
 * (task 8.3, TASK-190; `test/query-budget.test.ts`).
 */
export async function watchViewRows(view: WatchView): Promise<ViewList> {
  const rows = await listRows(view.filters, view.id);
  // No filters match nothing here (an empty filter is the whole list to `watchList`): every addition is by hand.
  const filtered = isFiltered(view.filters);
  return {
    view,
    rows: rows.filter((r) => r.hand !== "removed")
      .map((r) => ({ ...listRow(r), added: r.hand === "added" && !(filtered && r.matched) })),
    removed: rows.filter((r) => r.hand === "removed").map(listRow),
  };
}

/** A show's season on its sheet: the list's, with the days its status row keeps, and (for the season's own sheet,
 * task 8.4, TASK-192) TMDB's overview of it and your note. */
export type DetailSeason = ListSeason & {
  name: string | null;
  started_on: string | null;
  watched_on: string | null;
  overview: string | null;
  notes: string | null;
};

/** One watch in a title's history: a film's, or a season's (`season_number`). `id` is the `watch_events` row,
 * null for a status row's day no logged watch carries; `rewatch` is every watch of the item after its first. */
export type HistoryWatch = { id: number | null; season_number: number | null; watched_on: string | null; rewatch: boolean };

/** A person a sheet names, with the id their name links to (the person page, task 8.10). */
export type Credited = { id: string; name: string };

/**
 * A film or a show on its sheet (task 8.4, TASK-191). `places` is a show's networks or a film's studios;
 * `people` its creators or directors, by billing, then name; `cast` the top five billed. `status` is a film's
 * `title_status` (`to_watch` with no row) or a show's `show_progress` state, derived, never stored (2.20);
 * `watched_on` a film's first watch day. The totals, watched count and next season are show_progress's, NULL on
 * a film, whose `seasons` is empty.
 */
export type TitleDetail = {
  kind: "movie" | "tv";
  id: string;
  name: string;
  overview: string | null;
  release_year: number | null;
  runtime: number | null;
  tmdb_status: string | null;
  genres: string[];
  places: string[];
  poster_path: string | null;
  people: Credited[];
  cast: Credited[];
  status: string;
  rating: number | null;
  notes: string | null;
  watched_on: string | null;
  total_seasons: number | null;
  total_episodes: number | null;
  watched_seasons: number | null;
  next_season: number | null;
  seasons: DetailSeason[];
  history: HistoryWatch[];
  /** Where to watch (task 8.9, TASK-205): the US snapshot, its check's time and its rows. */
  where: WhereSnapshot;
  /** When TMDB last answered for this title (`titles.fetched_at`): *Check for new seasons*'s date (TASK-203). */
  fetched_at: string | null;
  /** The franchises it is in (task 8.5, TASK-194), by name: the sheet's *Franchises* row. A removed title keeps none. */
  franchises: { id: string; name: string }[];
};

/** The top billed a sheet names (frame B20: *top cast*). */
const SHEET_CAST = 5;

/**
 * A film's or a show's sheet (task 8.4, TASK-191; F-29, design § 13): its facts, credits, record, a show's
 * seasons (season 0, TMDB's Specials, aside, as show_progress counts it) and its history, in one statement from
 * what is stored: no TMDB call (ui.md). Null for a missing or soft-deleted title (hard rule 4).
 *
 * The history is every `watch_events` row of the film or the show's seasons, oldest first, an undated watch
 * before a dated one (the status write's order, `watchBefore`), then as logged. A film or season that is
 * `watched` with no logged watch on its stored day (a seed or an import, TASK-186's note) reads that day as
 * a watch, and so as its first when it is the oldest: nothing is backfilled. Like `book_reads` reading a read
 * status with no log row, but stricter about the day: `book_reads` adds the status's day only when the book has
 * no log row at all, this adds it unless a logged watch carries it, so a seeded watch with a later rewatch keeps
 * both. Each item's first watch is its first; every later one a rewatch.
 */
export async function watchTitle(id: string): Promise<TitleDetail | null> {
  const [row] = await sql<TitleDetail[]>`
    WITH t AS (
      SELECT * FROM titles WHERE id = ${id} AND deleted_at IS NULL
    ), items AS (
      SELECT t.id AS item, NULL::int AS season_number FROM t WHERE t.kind = 'movie'
      UNION ALL
      SELECT s.id, s.season_number FROM seasons s JOIN t ON s.title_id = t.id WHERE s.season_number >= 1
    ), stored AS (
      SELECT i.item, i.season_number, COALESCE(ts.watched_on, ss.watched_on) AS watched_on
      FROM items i
      LEFT JOIN title_status ts  ON ts.title_id = i.item AND ts.status = 'watched'
      LEFT JOIN season_status ss ON ss.season_id = i.item AND ss.status = 'watched'
      WHERE ts.title_id IS NOT NULL OR ss.season_id IS NOT NULL
    ), watches AS (
      SELECT e.id, i.item, i.season_number, e.watched_on
      FROM items i JOIN watch_events e ON e.title_id = i.item OR e.season_id = i.item
      UNION ALL
      SELECT NULL, st.item, st.season_number, st.watched_on
      FROM stored st
      WHERE NOT EXISTS (
        SELECT 1 FROM watch_events e
        WHERE (e.title_id = st.item OR e.season_id = st.item) AND e.watched_on IS NOT DISTINCT FROM st.watched_on)
    ), ranked AS (
      SELECT w.*, row_number() OVER (
               PARTITION BY w.item ORDER BY w.watched_on ASC NULLS FIRST, w.id ASC NULLS FIRST) > 1 AS rewatch
      FROM watches w
    )
    SELECT t.kind, t.id, t.name, t.overview, t.release_year, t.runtime, t.tmdb_status,
           COALESCE(t.genres, '{}') AS genres,
           COALESCE(CASE WHEN t.kind = 'tv' THEN t.networks ELSE t.studios END, '{}') AS places,
           t.poster_path,
           COALESCE((SELECT json_agg(json_build_object('id', p.id, 'name', p.name) ORDER BY c.ordinal NULLS LAST, p.name, p.id)
                     FROM title_credits c JOIN people p ON p.id = c.person_id
                     WHERE c.title_id = t.id AND c.role = CASE WHEN t.kind = 'tv' THEN 'creator' ELSE 'director' END),
                    '[]'::json) AS people,
           COALESCE((SELECT json_agg(json_build_object('id', x.id, 'name', x.name) ORDER BY x.ordinal, x.name, x.id) FROM (
                       SELECT p.name, p.id, c.ordinal FROM title_credits c JOIN people p ON p.id = c.person_id
                       WHERE c.title_id = t.id AND c.role = 'cast'
                       ORDER BY c.ordinal, p.name, p.id LIMIT ${SHEET_CAST}) x),
                    '[]'::json) AS "cast",
           CASE WHEN t.kind = 'tv' THEN COALESCE(sp.state, 'unknown') ELSE COALESCE(ts.status, 'to_watch') END AS status,
           ts.rating, ts.notes,
           CASE WHEN t.kind = 'movie' THEN ts.watched_on::text END AS watched_on,
           sp.total_seasons, sp.total_episodes, sp.watched_seasons, sp.next_season,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', s.id, 'number', s.season_number, 'name', s.name, 'episodes', s.episode_count,
                      'air_year', s.air_year, 'status', COALESCE(ss.status, 'to_watch'), 'rating', ss.rating,
                      'started_on', ss.started_on, 'watched_on', ss.watched_on,
                      'overview', s.overview, 'notes', ss.notes)
                    ORDER BY s.season_number)
             FROM seasons s LEFT JOIN season_status ss ON ss.season_id = s.id
             WHERE s.title_id = t.id AND s.season_number >= 1), '[]'::json) AS seasons,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', r.id, 'season_number', r.season_number, 'watched_on', r.watched_on, 'rewatch', r.rewatch)
                    ORDER BY r.watched_on ASC NULLS FIRST, r.season_number NULLS FIRST, r.id ASC NULLS FIRST)
             FROM ranked r), '[]'::json) AS history,
           json_build_object(
             'checked_at', (SELECT pc.fetched_at FROM title_provider_checks pc
                            WHERE pc.title_id = t.id AND pc.region = ${PROVIDER_REGION}),
             'providers', COALESCE((
               SELECT json_agg(json_build_object('provider', tp.provider, 'kind', tp.kind)
                               ORDER BY array_position(${KIND_ORDER}::text[], tp.kind), tp.provider)
               FROM title_providers tp WHERE tp.title_id = t.id AND tp.region = ${PROVIDER_REGION}), '[]'::json)
           ) AS "where",
           to_json(t.fetched_at) AS fetched_at,
           COALESCE((SELECT json_agg(json_build_object('id', f.id, 'name', f.name) ORDER BY lower(f.name), f.id)
                     FROM franchise_titles ft JOIN franchises f ON f.id = ft.franchise_id
                     WHERE ft.title_id = t.id), '[]'::json) AS franchises
    FROM t
    LEFT JOIN title_status ts  ON ts.title_id = t.id
    LEFT JOIN show_progress sp ON sp.title_id = t.id
  `;
  return row ?? null;
}

/** One season of a show on its own sheet (task 8.4, TASK-192): the show it belongs to, the season, and its watches. */
export type SeasonSheet = { title: { id: string; name: string }; season: DetailSeason; history: HistoryWatch[] };

/**
 * A season's sheet (task 8.4, TASK-192; F-29, design § 13, frames B23–B24): `watchTitle` narrowed to one season,
 * so its watches follow the show sheet's rules exactly (oldest first, an undated one first, a stored day no logged
 * watch carries read as the first, each item's first a *First watch*). One statement, nothing from TMDB (ui.md).
 * Null for a missing or removed show, a film, and a season number the show doesn't have (season 0, TMDB's
 * Specials, is not one: show_progress doesn't count it).
 */
export async function watchSeason(id: string, number: number): Promise<SeasonSheet | null> {
  const t = await watchTitle(id);
  if (!t || t.kind !== "tv") return null;
  const season = t.seasons.find((s) => s.number === number);
  if (!season) return null;
  return { title: { id: t.id, name: t.name }, season, history: t.history.filter((h) => h.season_number === number) };
}

/** A chip's choice: a genre, network or studio, and how many listed titles carry it. */
export type FacetCount = { name: string; titles: number };

/** What the filter chips offer, and the counts the lede and the empty state read. */
export type WatchFacets = {
  total: number;
  films: number;
  shows: number;
  genres: FacetCount[];
  networks: FacetCount[];
  studios: FacetCount[];
  /** The services some listed title streams on in its latest US snapshot (task 8.9, TASK-205). */
  providers: FacetCount[];
  /** The chosen person's name (`filter.person`), null with none or when no such person is stored. */
  person: string | null;
};

/** Each chip lists at most this many names, the most common first: the page's payload stays bounded (D-175). */
const FACET_LIMIT = 200;

/**
 * The watch list's facets (task 8.3, TASK-188): over the whole list, not the filtered one, so choosing a chip
 * never hides the others. One statement: the live films and shows (the list's own rule), the genres, networks
 * and studios they carry and the services they stream on (their latest US snapshot, task 8.9, TASK-205), most
 * titles first then by name, and the chosen person's name. A removed title is in
 * nothing (hard rule 4).
 */
export async function watchFacets(person?: string): Promise<WatchFacets> {
  const [row] = await sql<WatchFacets[]>`
    WITH listed AS (
      SELECT t.id, t.kind, t.genres, t.networks, t.studios
      FROM titles t LEFT JOIN show_progress sp ON sp.title_id = t.id
      WHERE t.deleted_at IS NULL AND (t.kind = 'movie' OR sp.title_id IS NOT NULL)
    )
    SELECT
      (SELECT COUNT(*)::int FROM listed) AS total,
      (SELECT COUNT(*)::int FROM listed WHERE kind = 'movie') AS films,
      (SELECT COUNT(*)::int FROM listed WHERE kind = 'tv') AS shows,
      (SELECT COALESCE(json_agg(json_build_object('name', c.name, 'titles', c.titles) ORDER BY c.titles DESC, c.name), '[]'::json)
       FROM (SELECT g AS name, COUNT(DISTINCT listed.id)::int AS titles FROM listed, unnest(listed.genres) g
             GROUP BY g ORDER BY 2 DESC, 1 LIMIT ${FACET_LIMIT}) c) AS genres,
      (SELECT COALESCE(json_agg(json_build_object('name', c.name, 'titles', c.titles) ORDER BY c.titles DESC, c.name), '[]'::json)
       FROM (SELECT n AS name, COUNT(DISTINCT listed.id)::int AS titles FROM listed, unnest(listed.networks) n
             GROUP BY n ORDER BY 2 DESC, 1 LIMIT ${FACET_LIMIT}) c) AS networks,
      (SELECT COALESCE(json_agg(json_build_object('name', c.name, 'titles', c.titles) ORDER BY c.titles DESC, c.name), '[]'::json)
       FROM (SELECT s AS name, COUNT(DISTINCT listed.id)::int AS titles FROM listed, unnest(listed.studios) s
             GROUP BY s ORDER BY 2 DESC, 1 LIMIT ${FACET_LIMIT}) c) AS studios,
      (SELECT COALESCE(json_agg(json_build_object('name', c.name, 'titles', c.titles) ORDER BY c.titles DESC, c.name), '[]'::json)
       FROM (SELECT tp.provider AS name, COUNT(DISTINCT listed.id)::int AS titles
             FROM listed JOIN title_providers tp ON tp.title_id = listed.id
             WHERE tp.region = ${PROVIDER_REGION} AND tp.kind = ANY(${STREAMS}::text[])
             GROUP BY tp.provider ORDER BY 2 DESC, 1 LIMIT ${FACET_LIMIT}) c) AS providers,
      (SELECT name FROM people WHERE id = ${person ?? null}::text) AS person
  `;
  return row;
}

/** One match of the person field: a person in one role, with the live titles crediting them in it. */
export type PersonMatch = { id: string; name: string; role: "director" | "creator" | "cast"; titles: number };

/** The person field offers at most this many (person, role) pairs. */
export const PEOPLE_LIMIT = 8;

/**
 * The person field's matches (task 8.3, TASK-188): up to `PEOPLE_LIMIT` pairs whose name contains `q`, a name
 * that starts with it first, then the most titles. They come from `title_credits`, so only what the add stored:
 * a show's or film's director or creator, and its cast as TMDB bills it, capped at ten (`CAST_LIMIT`). A removed
 * title counts for nothing. `q` is matched as typed: `%` and `_` are not wildcards.
 */
export async function watchPeople(q: string): Promise<PersonMatch[]> {
  const text = q.trim().toLowerCase();
  if (text === "") return [];
  const escaped = text.replace(/[\\%_]/g, (c) => `\\${c}`);
  return sql<PersonMatch[]>`
    SELECT p.id, p.name, c.role, COUNT(DISTINCT t.id)::int AS titles
    FROM people p
    JOIN title_credits c ON c.person_id = p.id
    JOIN titles t        ON t.id = c.title_id AND t.deleted_at IS NULL
    WHERE lower(p.name) LIKE ${`%${escaped}%`}
    GROUP BY p.id, p.name, c.role
    ORDER BY (lower(p.name) LIKE ${`${escaped}%`}) DESC, COUNT(DISTINCT t.id) DESC, p.name, p.id, c.role
    LIMIT ${PEOPLE_LIMIT}
  `;
}

/** One title on a person's page, in one role: `status` as the list reads it (a film's `title_status`, `to_watch`
 * with none; a show's `show_progress` state). A title crediting the person in two roles is a row in each. */
export type PersonTitle = {
  role: "director" | "creator" | "cast";
  id: string;
  kind: "movie" | "tv";
  name: string;
  release_year: number | null;
  poster_path: string | null;
  status: string;
};

/** A person's page (task 8.10): who, and the titles in your watchlist crediting them. */
export type PersonPage = { id: string; name: string; titles: PersonTitle[] };

/**
 * A person's page (task 8.10, TASK-206; F-54, frame B31): the person and every live title in the watchlist that
 * credits them (`title_credits`), by role (director, creator, then cast), newest first, an undated title last, then
 * by name. One statement from what is stored: opening the page asks TMDB nothing (ui.md). The counts the page shows
 * are worked out from these rows on each read, never stored (`src/lib/watch-person.ts`). A removed title is on no
 * page (hard rule 4), and a show is listed as the watch list lists it, through `show_progress`. Null for no such
 * person; a person whose titles are all removed has a page with none.
 */
export async function watchPerson(id: string): Promise<PersonPage | null> {
  const [row] = await sql<PersonPage[]>`
    SELECT p.id, p.name,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'role', c.role, 'id', t.id, 'kind', t.kind, 'name', t.name, 'release_year', t.release_year,
                      'poster_path', t.poster_path,
                      'status', CASE WHEN t.kind = 'tv' THEN COALESCE(sp.state, 'unknown') ELSE COALESCE(ts.status, 'to_watch') END)
                    ORDER BY array_position(ARRAY['director', 'creator', 'cast'], c.role),
                             t.release_year DESC NULLS LAST, lower(t.name), t.id)
             FROM title_credits c
             JOIN titles t              ON t.id = c.title_id AND t.deleted_at IS NULL
             LEFT JOIN title_status ts  ON ts.title_id = t.id
             LEFT JOIN show_progress sp ON sp.title_id = t.id
             WHERE c.person_id = p.id AND (t.kind = 'movie' OR sp.title_id IS NOT NULL)), '[]'::json) AS titles
    FROM people p
    WHERE p.id = ${id}
  `;
  return row ?? null;
}

/** A stored person's TMDB id, for *Their other work* (task 8.10); null for no such person. */
export async function personTmdbId(id: string): Promise<number | null> {
  const [row] = await sql<{ tmdb_id: number }[]>`SELECT tmdb_id FROM people WHERE id = ${id}`;
  return row?.tmdb_id ?? null;
}

/**
 * Whether anything is tracked (task 8.2, TASK-185): a live `titles` row, a film or a show. With none, /watch
 * opens on the TMDB search, never a *no items* message (frame B27); a removed title doesn't count (hard rule 4).
 */
export async function watchTracksAny(): Promise<boolean> {
  const [row] = await sql<{ any: boolean }[]>`SELECT EXISTS (SELECT 1 FROM titles WHERE deleted_at IS NULL) AS any`;
  return row.any;
}

/** The shows *Check for new seasons* would read, and when the oldest of them was last read. */
export type SeasonsCheck = { shows: number; checked_at: string | null };

/**
 * The line before *Check now* (task 8.9, TASK-203; MR-Q22): how many live shows are still running (`tmdb_status`
 * not *Ended* or *Canceled*, an unknown status counting as running) and the oldest `titles.fetched_at` among
 * them, NULL when one was never read. The oldest, so *Checked 3 days ago* is true of every show it names. Stored
 * facts only: no TMDB call on a render (ui.md).
 */
export async function seasonsCheck(): Promise<SeasonsCheck> {
  const [row] = await sql<SeasonsCheck[]>`
    SELECT count(*)::int AS shows,
           to_json(CASE WHEN count(*) FILTER (WHERE fetched_at IS NULL) > 0 THEN NULL ELSE min(fetched_at) END) AS checked_at
    FROM titles
    WHERE kind = 'tv' AND deleted_at IS NULL AND (tmdb_status IS NULL OR tmdb_status <> ALL(${ENDED}::text[]))
  `;
  return row;
}

// --- /watch/status (task 8.8, TASK-198; F-12; D-177, D-179, MR-D15; frames B7–B15): the three tabs' reads. ---
// Each tab is one statement, and the page reads all three in one wave, so every tab's count on the strip is the
// rows that tab draws (task 1.9). A show's tab follows its show_progress state, derived from its seasons and
// never written (2.20); a film's its title_status (none reads `to_watch`, as watch-writes' blank row is).
// `parked` (TASK-200) and `unknown` (no season known) are on no tab, and a removed title is in nothing.

/** A show under *Watching*: the season its verb marks is its next one, the season under way, else the first not
 * watched (`nextSeasonSql`). */
export type FlightShow = {
  id: string;
  name: string;
  network: string | null;
  poster_path: string | null;
  season_id: string;
  next_season: number;
  watched_seasons: number;
  total_seasons: number;
};

/** A film under *Films*: being watched. Nothing stores the day a film was started. */
export type FlightFilm = { id: string; name: string; release_year: number | null; runtime: number | null; poster_path: string | null };

/** A show under *Waiting for a new season* (MR-D15): every season out watched, the show still running. */
export type WaitingShow = { id: string; name: string; network: string | null; poster_path: string | null; last_season: number };

export type InFlight = { watching: FlightShow[]; films: FlightFilm[]; waiting: WaitingShow[] };

/**
 * In flight (frames B7, B15): *Watching*, every show in state `watching`, the dashboard's Paused ones too (Paused
 * is the dashboard's situation, not a status), the most recently touched first (its last touch as `watchNow`
 * derives it, D-213 (3)), the undated last; *Films*, each film `watching`, oldest added first; and *Waiting for a
 * new season*, each `caught_up` show (returning or in production with every season out watched), by name.
 */
export async function watchInFlight(): Promise<InFlight> {
  const [row] = await sql<InFlight[]>`
    WITH touch AS (
      SELECT s.title_id, GREATEST(MAX(ss.watched_on), MAX(ss.started_on), MAX(e.watched_on)) AS last_touched
      FROM seasons s
      LEFT JOIN season_status ss ON ss.season_id = s.id
      LEFT JOIN watch_events e   ON e.season_id = s.id
      GROUP BY s.title_id
    ), watching AS (
      SELECT t.id, t.name, t.networks[1] AS network, t.poster_path, s.id AS season_id, s.season_number AS next_season,
             sp.watched_seasons, sp.total_seasons, tc.last_touched
      FROM show_progress sp
      JOIN titles t      ON t.id = sp.title_id
      JOIN seasons s     ON s.title_id = t.id AND s.season_number = ${sql.unsafe(nextSeasonSql("t.id", "sp"))}
      LEFT JOIN touch tc ON tc.title_id = t.id
      WHERE sp.state = 'watching'
    ), films AS (
      SELECT t.id, t.name, t.release_year, t.runtime, t.poster_path, t.added_at
      FROM titles t
      JOIN title_status ts ON ts.title_id = t.id AND ts.status = 'watching'
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL
    ), waiting AS (
      SELECT t.id, t.name, t.networks[1] AS network, t.poster_path,
             (SELECT MAX(s.season_number) FROM seasons s WHERE s.title_id = t.id AND s.season_number >= 1) AS last_season
      FROM show_progress sp
      JOIN titles t ON t.id = sp.title_id
      WHERE sp.state = 'caught_up'
    )
    SELECT
      (SELECT COALESCE(json_agg(json_build_object(
                'id', id, 'name', name, 'network', network, 'poster_path', poster_path, 'season_id', season_id,
                'next_season', next_season, 'watched_seasons', watched_seasons, 'total_seasons', total_seasons)
              ORDER BY last_touched DESC NULLS LAST, lower(name), id), '[]'::json) FROM watching) AS watching,
      (SELECT COALESCE(json_agg(json_build_object(
                'id', id, 'name', name, 'release_year', release_year, 'runtime', runtime, 'poster_path', poster_path)
              ORDER BY added_at, id), '[]'::json) FROM films) AS films,
      (SELECT COALESCE(json_agg(json_build_object(
                'id', id, 'name', name, 'network', network, 'poster_path', poster_path, 'last_season', last_season)
              ORDER BY lower(name), id), '[]'::json) FROM waiting) AS waiting
  `;
  return row;
}

/** An Up next row on the status screen: `place` is a show's first network or a film's first studio, and
 * `added_on` the Eastern day it was added, which orders the tab. */
export type StatusNextRow = {
  kind: "tv" | "movie";
  id: string;
  name: string;
  next_season: number | null;
  place: string | null;
  release_year: number | null;
  runtime: number | null;
  total_seasons: number | null;
  poster_path: string | null;
  added_on: string;
};

export type StatusNext = { rows: StatusNextRow[]; genres: UpNextGenre[] };

/**
 * Up next (frames B9, B14; D-179: no stored order, no Reorder): every film `to_watch` and every show in state
 * `to_watch` (nothing started), oldest added first. Unlike the dashboard's Up next, a started show waiting on its
 * next season isn't here: it is In flight (the Check: a show with 1 of 3 seasons watched is in In flight only).
 * The kind narrows the tab and the genre narrows it again without reordering it; the chips count the tab for
 * the kind before the genre narrows it, so choosing one never hides the others. Most titles first, then by name.
 */
export async function watchStatusNext(filter: UpNextFilter = {}): Promise<StatusNext> {
  const kind = filter.kind ?? null;
  const genre = filter.genre ?? null;
  const [row] = await sql<StatusNext[]>`
    WITH queue AS (
      SELECT 'tv' AS kind, t.id, t.name, sp.next_season, t.networks[1] AS place, t.release_year, t.runtime,
             sp.total_seasons, t.poster_path, t.genres, t.added_at
      FROM show_progress sp
      JOIN titles t ON t.id = sp.title_id
      WHERE sp.state = 'to_watch'
      UNION ALL
      SELECT 'movie', t.id, t.name, NULL, t.studios[1], t.release_year, t.runtime, NULL, t.poster_path, t.genres,
             t.added_at
      FROM titles t
      LEFT JOIN title_status ts ON ts.title_id = t.id
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL AND COALESCE(ts.status, 'to_watch') = 'to_watch'
    ), kinds AS (
      SELECT * FROM queue WHERE ${kind}::text IS NULL OR kind = ${kind}::text
    ), shown AS (
      SELECT * FROM kinds WHERE ${genre}::text IS NULL OR ${genre}::text = ANY (genres)
    )
    SELECT
      (SELECT COALESCE(json_agg(json_build_object(
                'kind', kind, 'id', id, 'name', name, 'next_season', next_season, 'place', place,
                'release_year', release_year, 'runtime', runtime, 'total_seasons', total_seasons,
                'poster_path', poster_path, 'added_on', (added_at AT TIME ZONE 'America/New_York')::date::text)
              ORDER BY added_at, id), '[]'::json) FROM shown) AS rows,
      (SELECT COALESCE(json_agg(json_build_object('genre', c.genre, 'titles', c.titles)
              ORDER BY c.titles DESC, c.genre), '[]'::json)
       FROM (SELECT g AS genre, COUNT(DISTINCT kinds.id)::int AS titles
             FROM kinds, unnest(kinds.genres) g GROUP BY g) c) AS genres
  `;
  return row;
}

/** A Done row: a film's latest watch day, or a show's last season finished (`last_season`, NULL on a film);
 * `year` is that day's, NULL when it is unknown. `rating` is the title's own. */
export type DoneRow = {
  kind: "tv" | "movie";
  id: string;
  name: string;
  poster_path: string | null;
  watched_on: string | null;
  year: number | null;
  last_season: number | null;
  rating: number | null;
};

/** A *Stopped* row: a dropped film or show; a show's `last_watched` is its highest season watched, how far it got (NULL on a film,
 * or with none watched). A number, not a count: a season can be skipped. */
export type StoppedRow = {
  kind: "tv" | "movie";
  id: string;
  name: string;
  poster_path: string | null;
  release_year: number | null;
  last_watched: number | null;
};

export type WatchDone = { done: DoneRow[]; stopped: StoppedRow[] };

/**
 * Done (frame B10): every film `watched` and every show in state `watched` (every season watched, the show over),
 * most recent first and the undated last. A film's day is its latest logged watch, else its stored day (a seed or
 * an import logged none); a show's the latest of its seasons'. A caught-up show isn't here: it waits In flight.
 * *Stopped* is every `dropped` film and show, by name.
 */
export async function watchDone(): Promise<WatchDone> {
  const [row] = await sql<WatchDone[]>`
    WITH done AS (
      SELECT 'movie' AS kind, t.id, t.name, t.poster_path,
             COALESCE((SELECT MAX(e.watched_on) FROM watch_events e WHERE e.title_id = t.id), ts.watched_on) AS watched_on,
             NULL::int AS last_season, ts.rating
      FROM titles t
      JOIN title_status ts ON ts.title_id = t.id AND ts.status = 'watched'
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL
      UNION ALL
      SELECT 'tv', t.id, t.name, t.poster_path,
             (SELECT MAX(ss.watched_on) FROM seasons s JOIN season_status ss ON ss.season_id = s.id
              WHERE s.title_id = t.id AND s.season_number >= 1),
             (SELECT MAX(s.season_number) FROM seasons s WHERE s.title_id = t.id AND s.season_number >= 1),
             ts.rating
      FROM show_progress sp
      JOIN titles t ON t.id = sp.title_id
      LEFT JOIN title_status ts ON ts.title_id = t.id
      WHERE sp.state = 'watched'
    ), stopped AS (
      SELECT 'movie' AS kind, t.id, t.name, t.poster_path, t.release_year, NULL::int AS last_watched
      FROM titles t
      JOIN title_status ts ON ts.title_id = t.id AND ts.status = 'dropped'
      WHERE t.kind = 'movie' AND t.deleted_at IS NULL
      UNION ALL
      SELECT 'tv', t.id, t.name, t.poster_path, t.release_year,
             (SELECT MAX(s.season_number) FROM seasons s
              JOIN season_status ss ON ss.season_id = s.id AND ss.status = 'watched'
              WHERE s.title_id = t.id AND s.season_number >= 1)
      FROM show_progress sp
      JOIN titles t ON t.id = sp.title_id
      WHERE sp.state = 'dropped'
    )
    SELECT
      (SELECT COALESCE(json_agg(json_build_object(
                'kind', kind, 'id', id, 'name', name, 'poster_path', poster_path, 'watched_on', watched_on::text,
                'year', extract(year FROM watched_on)::int, 'last_season', last_season, 'rating', rating)
              ORDER BY watched_on DESC NULLS LAST, lower(name), id), '[]'::json) FROM done) AS done,
      (SELECT COALESCE(json_agg(json_build_object(
                'kind', kind, 'id', id, 'name', name, 'poster_path', poster_path, 'release_year', release_year,
                'last_watched', last_watched)
              ORDER BY lower(name), id), '[]'::json) FROM stopped) AS stopped
  `;
  return row;
}

/**
 * One row of the parked review's *Watch* group (task 8.8, TASK-200, D-182; frame F1): a parked film or show,
 * with what its row says. `mid_way` is a show with a season watched or under way (derived, never stored, as a
 * book's *parked mid-read* is): its review offers *Pick it back up* where a title not begun has *To watch*.
 */
export type ParkedTitle = {
  id: string;
  kind: "movie" | "tv";
  name: string;
  release_year: number | null;
  poster_path: string | null;
  /** The Eastern day it was parked, for *Parked 4 months*. */
  parked_on: string;
  /** A show's seasons (1 and up); null for a film. */
  total_seasons: number | null;
  /** A show's highest season watched; null for a film or a show with none watched. */
  last_watched: number | null;
  mid_way: boolean;
};

/**
 * Every parked film and show (task 8.8, TASK-200, D-182), for `/parked`: the one parked longest first, then by
 * name. A removed title is in nothing (hard rule 4).
 */
export async function parkedTitles(): Promise<ParkedTitle[]> {
  return sql<ParkedTitle[]>`
    SELECT t.id, t.kind, t.name, t.release_year, t.poster_path, ts.parked_on::text AS parked_on,
           CASE WHEN t.kind = 'tv' THEN COALESCE(sp.total_seasons, 0) END AS total_seasons,
           m.last_watched,
           (t.kind = 'tv' AND (m.last_watched IS NOT NULL OR m.under_way)) AS mid_way
    FROM title_status ts
    JOIN titles t ON t.id = ts.title_id AND t.deleted_at IS NULL
    LEFT JOIN show_progress sp ON sp.title_id = t.id
    LEFT JOIN LATERAL (
      SELECT MAX(s.season_number) FILTER (WHERE ss.status = 'watched') AS last_watched,
             COALESCE(bool_or(ss.status = 'watching'), false) AS under_way
      FROM seasons s
      JOIN season_status ss ON ss.season_id = s.id
      WHERE s.title_id = t.id AND s.season_number >= 1
    ) m ON true
    WHERE ts.status = 'parked'
    ORDER BY ts.parked_on, lower(t.name), t.id`;
}

/** How many of them there are, as a piece of `parkedReview`'s one statement (6.82): `parkedTitles`' own rule. */
export const parkedTitleCount = () => sql`(SELECT COUNT(*)::int
       FROM title_status ts
       JOIN titles t ON t.id = ts.title_id AND t.deleted_at IS NULL
       WHERE ts.status = 'parked')`;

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

/**
 * A title shelf for the picker (*Add these to a shelf…*) and the Shelves page (B30): its name, how many live
 * titles it holds, and how many of them are films and how many shows.
 */
export type TitleShelfSummary = { id: string; name: string; titles: number; films: number; shows: number };

/**
 * Your title shelves, by name (task 8.6, TASK-201; TASK-202 adds the films and shows), each with the live titles
 * on it: counted here on every read, never stored (hard rule 2), and a soft-deleted title or shelf is left out
 * (hard rule 4). A book shelf and another reader's shelf are no part of it.
 */
export async function titleShelves(userId: string): Promise<TitleShelfSummary[]> {
  return sql<TitleShelfSummary[]>`
    SELECT s.id, s.name, COALESCE(c.titles, 0) AS titles, COALESCE(c.films, 0) AS films, COALESCE(c.shows, 0) AS shows
    FROM shelves s
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS titles,
             (COUNT(*) FILTER (WHERE t.kind = 'movie'))::int AS films,
             (COUNT(*) FILTER (WHERE t.kind = 'tv'))::int AS shows
      FROM shelf_titles st JOIN titles t ON t.id = st.title_id AND t.deleted_at IS NULL
      WHERE st.shelf_id = s.id
    ) c ON true
    WHERE s.user_id = ${userId} AND s.kind = 'titles' AND s.deleted_at IS NULL
    ORDER BY lower(s.name), s.id
  `;
}

/** A title on a shelf's page: what the list shows of it, and why it is on this shelf. */
export type ShelfTitleRow = {
  kind: "movie" | "tv";
  id: string;
  name: string;
  release_year: number | null;
  poster_path: string | null;
  /** This placement's note: the same title on another shelf has its own. */
  note: string | null;
};

/** One of your title shelves with its live titles in shelf order. */
export type TitleShelfDetail = { id: string; name: string; description: string | null; rows: ShelfTitleRow[] };

/**
 * One of your title shelves with its live titles in shelf order (task 8.6, TASK-201), films and shows together,
 * each with its note; null when it isn't one of your live title shelves. A title soft-deleted after it was
 * shelved keeps its row (and its place) and is left out here. Two statements, one wave.
 */
export async function titleShelfDetail(userId: string, shelfId: string): Promise<TitleShelfDetail | null> {
  const [[shelf], rows] = await Promise.all([
    sql<{ id: string; name: string; description: string | null }[]>`
      SELECT id, name, description FROM shelves
      WHERE id = ${shelfId} AND user_id = ${userId} AND kind = 'titles' AND deleted_at IS NULL`,
    sql<ShelfTitleRow[]>`
      SELECT t.kind, t.id, t.name, t.release_year, t.poster_path, st.note
      FROM shelf_titles st
      JOIN shelves s ON s.id = st.shelf_id AND s.user_id = ${userId} AND s.kind = 'titles' AND s.deleted_at IS NULL
      JOIN titles t ON t.id = st.title_id AND t.deleted_at IS NULL
      WHERE st.shelf_id = ${shelfId}
      ORDER BY st.ordinal, t.id`,
  ]);
  return shelf ? { ...shelf, rows } : null;
}
