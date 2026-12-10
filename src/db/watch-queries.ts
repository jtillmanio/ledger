import { sql } from "./index";
import { today } from "@/lib/finish-date";
import { bandRange, type WatchFilter } from "@/lib/watch-filters";

/*
 * The watch dashboard's reads (task 8.7, TASK-195; F-53; D-40, D-65, D-179, D-213, FP-D12, MR-Q7). Raw SQL
 * over show_progress and the watch tables, as src/db/queries.ts is for the other media; beside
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
export const PAUSED_AFTER_DAYS = 28;

/** Up next's slot shows five (frames B1–B6); the total counts the rest. */
export const UP_NEXT_ROWS = 5;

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
};

/**
 * Now (D-179: the season is the unit): one row per show with a season `watching`, its lowest such season,
 * while the show's state is `watching` and it isn't Paused; then each film whose status is `watching`. The
 * most recently started first; a film has no start, so it follows the seasons, oldest added first.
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
           started_on::text AS started_on, release_year, runtime, backdrop_path, poster_path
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
    JOIN seasons s ON s.title_id = t.id AND s.season_number = COALESCE((
      SELECT MIN(w.season_number) FROM seasons w JOIN season_status ws ON ws.season_id = w.id
      WHERE w.title_id = t.id AND w.season_number >= 1 AND ws.status = 'watching'), sp.next_season)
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
 * `person` the first director (a film) or creator (a show). `status` is a film's `title_status` (`to_watch`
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
 * `title_credits` (in `role` when one is given); and a length band, on a film's `runtime` or a show's
 * `show_progress.total_seasons`, so a title with no figure is in no band. A value that is NULL here is no filter.
 */
export async function watchList(filter: WatchFilter = {}): Promise<ListRow[]> {
  const kind = filter.kind ?? null;
  const genres = filter.genres?.length ? filter.genres : null;
  const network = filter.network ? [filter.network] : null;
  const studio = filter.studio ? [filter.studio] : null;
  const person = filter.person ?? null;
  const role = filter.person ? (filter.role ?? null) : null;
  const band = filter.kind && filter.length ? bandRange(filter.kind, filter.length) : null;
  const banded = band !== null;
  const min = band?.min ?? null;
  const max = band?.max ?? null;
  return sql<ListRow[]>`
    SELECT t.kind, t.id, t.name, t.release_year,
           CASE WHEN t.kind = 'tv' THEN t.networks[1] ELSE t.studios[1] END AS place,
           t.runtime, t.poster_path,
           (SELECT p.name FROM title_credits c JOIN people p ON p.id = c.person_id
            WHERE c.title_id = t.id AND c.role = CASE WHEN t.kind = 'tv' THEN 'creator' ELSE 'director' END
            ORDER BY c.ordinal NULLS LAST, p.name, p.id LIMIT 1) AS person,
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
             WHERE s.title_id = t.id AND s.season_number >= 1), '[]'::json) AS seasons
    FROM titles t
    LEFT JOIN title_status ts  ON ts.title_id = t.id
    LEFT JOIN show_progress sp ON sp.title_id = t.id
    WHERE t.deleted_at IS NULL AND (t.kind = 'movie' OR sp.title_id IS NOT NULL)
      AND (${kind}::text IS NULL OR t.kind = ${kind}::text)
      AND (${genres}::text[] IS NULL OR t.genres @> ${genres}::text[])
      AND (${network}::text[] IS NULL OR t.networks @> ${network}::text[])
      AND (${studio}::text[] IS NULL OR t.studios @> ${studio}::text[])
      AND (${person}::text IS NULL OR EXISTS (
        SELECT 1 FROM title_credits c
        WHERE c.title_id = t.id AND c.person_id = ${person}::text AND (${role}::text IS NULL OR c.role = ${role}::text)))
      AND (NOT ${banded}::boolean OR (
        CASE WHEN t.kind = 'movie' THEN t.runtime ELSE sp.total_seasons END >= COALESCE(${min}::int, 0)
        AND CASE WHEN t.kind = 'movie' THEN t.runtime ELSE sp.total_seasons END <= COALESCE(${max}::int, 2147483647)))
    ORDER BY lower(t.name), t.name, t.id
  `;
}

/** A show's season on its sheet: the list's, with the days its status row keeps. */
export type DetailSeason = ListSeason & { name: string | null; started_on: string | null; watched_on: string | null };

/** One watch in a title's history: a film's, or a season's (`season_number`). `id` is the `watch_events` row,
 * null for a status row's day no logged watch carries; `rewatch` is every watch of the item after its first. */
export type HistoryWatch = { id: number | null; season_number: number | null; watched_on: string | null; rewatch: boolean };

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
  people: string[];
  cast: string[];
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
};

/** The top billed a sheet names (frame B20: *top cast*). */
export const SHEET_CAST = 5;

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
           COALESCE((SELECT array_agg(p.name ORDER BY c.ordinal NULLS LAST, p.name, p.id)
                     FROM title_credits c JOIN people p ON p.id = c.person_id
                     WHERE c.title_id = t.id AND c.role = CASE WHEN t.kind = 'tv' THEN 'creator' ELSE 'director' END),
                    '{}') AS people,
           COALESCE((SELECT array_agg(x.name ORDER BY x.ordinal, x.name, x.id) FROM (
                       SELECT p.name, p.id, c.ordinal FROM title_credits c JOIN people p ON p.id = c.person_id
                       WHERE c.title_id = t.id AND c.role = 'cast'
                       ORDER BY c.ordinal, p.name, p.id LIMIT ${SHEET_CAST}) x),
                    '{}') AS "cast",
           CASE WHEN t.kind = 'tv' THEN COALESCE(sp.state, 'unknown') ELSE COALESCE(ts.status, 'to_watch') END AS status,
           ts.rating, ts.notes,
           CASE WHEN t.kind = 'movie' THEN ts.watched_on::text END AS watched_on,
           sp.total_seasons, sp.total_episodes, sp.watched_seasons, sp.next_season,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', s.id, 'number', s.season_number, 'name', s.name, 'episodes', s.episode_count,
                      'air_year', s.air_year, 'status', COALESCE(ss.status, 'to_watch'), 'rating', ss.rating,
                      'started_on', ss.started_on, 'watched_on', ss.watched_on)
                    ORDER BY s.season_number)
             FROM seasons s LEFT JOIN season_status ss ON ss.season_id = s.id
             WHERE s.title_id = t.id AND s.season_number >= 1), '[]'::json) AS seasons,
           COALESCE((
             SELECT json_agg(json_build_object(
                      'id', r.id, 'season_number', r.season_number, 'watched_on', r.watched_on, 'rewatch', r.rewatch)
                    ORDER BY r.watched_on ASC NULLS FIRST, r.season_number NULLS FIRST, r.id ASC NULLS FIRST)
             FROM ranked r), '[]'::json) AS history
    FROM t
    LEFT JOIN title_status ts  ON ts.title_id = t.id
    LEFT JOIN show_progress sp ON sp.title_id = t.id
  `;
  return row ?? null;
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
  /** The chosen person's name (`filter.person`), null with none or when no such person is stored. */
  person: string | null;
};

/** Each chip lists at most this many names, the most common first: the page's payload stays bounded (D-175). */
export const FACET_LIMIT = 200;

/**
 * The watch list's facets (task 8.3, TASK-188): over the whole list, not the filtered one, so choosing a chip
 * never hides the others. One statement: the live films and shows (the list's own rule), the genres, networks
 * and studios they carry, most titles first then by name, and the chosen person's name. A removed title is in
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

/**
 * Whether anything is tracked (task 8.2, TASK-185): a live `titles` row, a film or a show. With none, /watch
 * opens on the TMDB search, never a *no items* message (frame B27); a removed title doesn't count (hard rule 4).
 */
export async function watchTracksAny(): Promise<boolean> {
  const [row] = await sql<{ any: boolean }[]>`SELECT EXISTS (SELECT 1 FROM titles WHERE deleted_at IS NULL) AS any`;
  return row.any;
}
