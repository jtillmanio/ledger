// Made-up data at the size of the real library, for timing the pages' queries (`npm run perf:queries`,
// test/query-times.perf.ts). It adds to `insertSample`'s rows and hangs a share of its own on their ids, so the pages
// that open one run, series or shelf open a full one. Only the counts come from the library: every name is invented.
import type { TestSql } from "./db";
import { USER } from "./pages";

/** How many of each. Comics and books are the counts in CLAUDE.md; the rest is about what a few years of use adds. */
export const LIBRARY = {
  tracks: 20, runs: 258, issues: 10_131, placements: 10_754, creators: 1_500,
  books: 1_361, authors: 500, series: 300, universes: 20,
  movies: 400, shows: 200, people: 3_000, franchises: 40, artists: 150,
};

/** Fills the test database, `share` of the library's size. Into `insertSample`'s rows, and nothing else. */
export async function fillLibrary(sql: TestSql, share = 1) {
  const n = Object.fromEntries(Object.entries(LIBRARY).map(([k, v]) => [k, Math.max(3, Math.round(v * share))])) as typeof LIBRARY;

  // Comics: runs in blocks on tracks, most of them a chain of prerequisites; the placements past one per issue put
  // an issue in a second run. Half the runs are read, one in ten is under way.
  await sql`INSERT INTO tracks (id, name) SELECT 't' || i, 'Track ' || i FROM generate_series(1, ${n.tracks}::int) i`;
  await sql`INSERT INTO blocks (id, track_id, number) SELECT 't' || i || '-b' || b, 't' || i, b FROM generate_series(1, ${n.tracks}::int) i, generate_series(1, 4) b`;
  await sql`
    INSERT INTO runs (id, title, tier, block_id, sequence, spine, why, rating)
    SELECT 'run-' || i, 'Made-up run ' || i, 1 + i % 5, 't' || 1 + i % ${n.tracks}::int || '-b' || 1 + i / ${n.tracks}::int % 4, i, i % 3 = 0,
           repeat('Why this run matters. ', 10), CASE WHEN i % 10 < 5 THEN 1 + i % 5 END
    FROM generate_series(1, ${n.runs}::int) i`;
  await sql`INSERT INTO run_tracks (run_id, track_id) SELECT 'run-' || i, 't' || 1 + i % ${n.tracks}::int FROM generate_series(1, ${n.runs}::int) i`;
  await sql`
    INSERT INTO issues (id, label, cover_date, cover_date_source, story_title, story_title_source, cover_url)
    SELECT 'issue-' || i, 'Series ' || i / 40 || ' (' || 1961 + i / 40 % 60 || ') #' || 1 + i % 40,
           date '1961-01-01' + (i / 40 % 60) * 365 + i % 40 * 30, 'metron', 'Story ' || i, 'metron', 'https://example.invalid/' || i || '.jpg'
    FROM generate_series(1, ${n.issues}::int) i`;
  await sql`
    INSERT INTO run_issues (run_id, issue_id, sequence)
    SELECT run, issue, 2 + row_number() OVER (PARTITION BY run ORDER BY i)
    FROM (SELECT min(i) AS i, run, issue FROM (SELECT i, 'issue-' || 1 + (i - 1) % ${n.issues}::int AS issue,
                 CASE WHEN i <= ${n.issues}::int THEN 'run-' || 1 + (i - 1) * ${n.runs}::int / ${n.issues}::int
                      ELSE 'run-' || 1 + (i * 7) % ${n.runs}::int END AS run
          FROM generate_series(1, ${n.placements}::int) i) every GROUP BY run, issue) p`;
  await sql`INSERT INTO run_issues (run_id, issue_id, sequence) SELECT 'a', 'issue-' || i, 2 + i FROM generate_series(1, ${Math.min(120, n.issues)}::int) i`;
  await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) SELECT 'run-' || i, 'run-' || i - 1, CASE WHEN i % 4 = 0 THEN 'soft' ELSE 'hard' END FROM generate_series(2, ${n.runs}::int) i WHERE i % 6 > 0`;
  await sql`INSERT INTO creators (id, name) SELECT 'creator-' || i, 'Creator ' || i FROM generate_series(1, ${n.creators}::int) i`;
  await sql`
    INSERT INTO issue_credits (issue_id, creator_id, role, source)
    SELECT 'issue-' || i, 'creator-' || 1 + (i / 30 + r.at * 7) % ${n.creators}::int, r.role, 'metron'
    FROM generate_series(1, ${n.issues}::int) i,
         unnest(ARRAY['writer', 'artist', 'inker', 'colorist', 'letterer', 'cover']) WITH ORDINALITY r (role, at)`;
  await sql`
    INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
    SELECT ${USER}, id, now() - sequence * interval '9 hours' - run * interval '4 days', 'exact'
    FROM (SELECT id, sequence, substr(run_id, 5)::int AS run FROM run_issues WHERE run_id LIKE 'run-%') p
    WHERE run % 10 < 5 OR (run % 10 = 5 AND sequence < 15)`;
  await sql`INSERT INTO run_queue (user_id, run_id, ordinal) SELECT ${USER}, 'run-' || i * 10 - 1, i FROM generate_series(1, ${Math.min(20, Math.floor(n.runs / 10))}::int) i`;

  // Books: series of about four, three in five read, the last years dated, some reread or listened to.
  await sql`INSERT INTO authors (id, name) SELECT 'author-' || i, 'Author ' || i FROM generate_series(1, ${n.authors}::int) i`;
  await sql`INSERT INTO book_universes (id, name) SELECT 'universe-' || i, 'Universe ' || i FROM generate_series(1, ${n.universes}::int) i`;
  await sql`
    INSERT INTO book_series (id, name, author_id, hardcover_main_books, hardcover_complete)
    SELECT 'series-' || i, 'Book series ' || i, 'author-' || 1 + i % ${n.authors}::int, 3 + i % 6, i % 2 = 0 FROM generate_series(1, ${n.series}::int) i`;
  await sql`
    INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position, word_count, word_count_source,
                       published_year, page_count, cover_url, summary, calibre_id, hardcover_id)
    SELECT 'book-' || i, 'Made-up book ' || i, CASE WHEN i % 25 = 0 THEN 'au' ELSE 'author-' || 1 + s % ${n.authors}::int END,
           CASE WHEN i % 40 = 0 THEN 'ser' WHEN i % 10 < 8 THEN 'series-' || s END, CASE WHEN i % 40 = 0 THEN 1 + i / 40 WHEN i % 10 < 8 THEN 1 + i / ${n.series}::int END,
           CASE WHEN i % 30 = 0 THEN 'uni' WHEN i % 8 = 0 THEN 'universe-' || 1 + s % ${n.universes}::int END, CASE WHEN i % 30 = 0 OR i % 8 = 0 THEN i END,
           40000 + i * 97 % 200000, 'stated', 1960 + i % 66, 150 + i % 700, 'https://example.invalid/' || i || '.jpg', repeat('What happens in it. ', 20), i, i
    FROM (SELECT i, 1 + i % ${n.series}::int AS s FROM generate_series(1, ${n.books}::int) i) b`;
  await sql`
    INSERT INTO book_genres (book_id, genre)
    SELECT 'book-' || i, g FROM generate_series(1, ${n.books}::int) i,
      unnest(ARRAY['Fiction.Fantasy.Kind ' || i % 12, 'Fiction.Kind ' || i % 7]) g`;
  await sql`
    INSERT INTO book_status (user_id, book_id, status, rating, finished_on, finished_on_precision, started_on, started_on_precision, parked_on)
    SELECT ${USER}, 'book-' || i, st, CASE WHEN st = 'read' THEN 1 + i % 9 / 2.0 END,
           CASE WHEN st = 'read' THEN current_date - i END, CASE WHEN st = 'read' THEN 'exact' ELSE 'none' END,
           CASE WHEN st IN ('reading', 'listening') THEN current_date - i % 30 END, CASE WHEN st IN ('reading', 'listening') THEN 'exact' ELSE 'none' END,
           CASE WHEN st = 'parked' THEN current_date - 100 END
    FROM (SELECT i, CASE WHEN i % 450 = 7 THEN 'reading' WHEN i % 900 = 9 THEN 'listening' WHEN i % 60 = 11 THEN 'parked' WHEN i % 50 = 3 THEN 'dnf'
                         WHEN i % 5 < 3 THEN 'read' WHEN i % 5 = 3 THEN 'to_read' ELSE 'unlisted' END AS st
          FROM generate_series(1, ${n.books}::int) i) b`;
  await sql`
    INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision, format)
    SELECT ${USER}, book_id, finished_on - again * 700, 'exact', finished_on - again * 700 - 9, 'exact', CASE WHEN substr(book_id, 6)::int % 4 = 0 THEN 'audio' ELSE 'text' END
    FROM book_status, generate_series(0, 1) again WHERE status = 'read' AND (again = 0 OR substr(book_id, 6)::int % 9 = 0)`;
  // This quarter, the next and On deck, ten books each, and thirty for the year.
  await sql`
    INSERT INTO reading_plan (user_id, book_id, period, ordinal)
    SELECT ${USER}, book_id, period, CASE WHEN period !~ '^[0-9]{4}$' THEN row_number() OVER (PARTITION BY period ORDER BY at) END
    FROM (SELECT book_id, at, (ARRAY[to_char(current_date, 'YYYY-"Q"Q'), to_char(current_date + interval '3 months', 'YYYY-"Q"Q'), 'on_deck',
                                     to_char(current_date, 'YYYY'), to_char(current_date, 'YYYY'), to_char(current_date, 'YYYY')])[1 + at % 6] AS period
          FROM (SELECT book_id, (row_number() OVER (ORDER BY book_id))::int AS at FROM book_status WHERE status = 'to_read') b WHERE at <= 60) p`;
  await sql`INSERT INTO series_follows (user_id, series_id, state) SELECT ${USER}, 'series-' || i, CASE WHEN i % 3 = 0 THEN 'reading' ELSE 'tracking' END FROM generate_series(1, ${n.series}::int) i WHERE i % 2 = 0`;
  await sql`INSERT INTO author_follows (user_id, author_id) SELECT ${USER}, 'author-' || i FROM generate_series(1, ${n.authors}::int) i WHERE i % 10 = 0`;
  await sql`INSERT INTO universe_follows (user_id, universe_id) SELECT ${USER}, 'universe-' || i FROM generate_series(1, ${n.universes}::int) i WHERE i % 2 = 0`;
  await sql`INSERT INTO book_copies (book_id, format, state) SELECT 'book-' || i, CASE WHEN i % 2 = 0 THEN 'physical' ELSE 'audio' END, CASE WHEN i % 21 = 0 THEN 'want' ELSE 'own' END FROM generate_series(1, ${n.books}::int) i WHERE i % 3 = 0`;
  await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) SELECT 's', 'book-' || i, 1 + i FROM generate_series(1, ${Math.min(80, n.books)}::int) i`;

  // Watch: films and shows of four seasons, with a cast of ten; and the artists the first run asks about.
  await sql`
    INSERT INTO titles (id, tmdb_id, kind, name, overview, release_year, runtime, genres, networks)
    SELECT k.kind || '-m' || i, 1000 + i, k.kind, 'Made-up ' || k.kind || ' ' || i, repeat('What it is about. ', 15), 1980 + i % 47, 40 + i % 100,
           ARRAY['Genre ' || i % 9, 'Genre ' || i % 5 + 9], ARRAY['Network ' || i % 12]
    FROM (VALUES ('movie', ${n.movies}::int), ('tv', ${n.shows}::int)) k (kind, many), generate_series(1, k.many) i`;
  await sql`INSERT INTO seasons (id, title_id, season_number, name, episode_count, air_year) SELECT id || '-s' || s, id, s, 'Season ' || s, 10, release_year + s FROM titles, generate_series(1, 4) s WHERE id LIKE 'tv-m%'`;
  await sql`
    INSERT INTO title_status (title_id, kind, status, watched_on, rating)
    SELECT id, 'movie', CASE WHEN tmdb_id % 5 < 3 THEN 'watched' ELSE 'to_watch' END, CASE WHEN tmdb_id % 5 < 3 THEN current_date - (tmdb_id - 1000) * 3 END, CASE WHEN tmdb_id % 5 < 3 THEN 4 END
    FROM titles WHERE id LIKE 'movie-m%'`;
  await sql`
    INSERT INTO season_status (season_id, status, started_on, watched_on)
    SELECT s.id, CASE WHEN done THEN 'watched' WHEN s.season_number = 2 AND t.tmdb_id % 12 = 1 THEN 'watching' ELSE 'to_watch' END,
           CASE WHEN done OR (s.season_number = 2 AND t.tmdb_id % 12 = 1) THEN current_date - t.tmdb_id % 300 END, CASE WHEN done THEN current_date - t.tmdb_id % 300 END
    FROM titles t JOIN seasons s ON s.title_id = t.id CROSS JOIN LATERAL (SELECT t.tmdb_id % 3 = 0 OR (t.tmdb_id % 3 = 1 AND s.season_number = 1) AS done) d
    WHERE t.id LIKE 'tv-m%'`;
  await sql`INSERT INTO watch_events (title_id, watched_on) SELECT title_id, watched_on FROM title_status WHERE status = 'watched'`;
  await sql`INSERT INTO watch_events (season_id, watched_on) SELECT season_id, watched_on FROM season_status WHERE status = 'watched'`;
  await sql`INSERT INTO people (id, tmdb_id, name) SELECT 'person-m' || i, 1000 + i, 'Person ' || i FROM generate_series(1, ${n.people}::int) i`;
  await sql`
    INSERT INTO title_credits (title_id, person_id, role, ordinal)
    SELECT id, 'person-m' || 1 + (tmdb_id * 13 + c * 101) % ${n.people}::int, 'cast', c FROM titles, generate_series(1, 10) c WHERE id LIKE '%-m%'
    ON CONFLICT DO NOTHING`;
  await sql`INSERT INTO title_credits (title_id, person_id, role) SELECT id, 'person-1', 'director' FROM titles WHERE id LIKE 'movie-m%' AND tmdb_id % 10 = 0`;
  await sql`INSERT INTO franchises (id, name, hue) SELECT 'franchise-' || i, 'Franchise ' || i, 1 + i % 8 FROM generate_series(1, ${n.franchises}::int) i`;
  await sql`
    INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal)
    SELECT f, id, 1 + row_number() OVER (PARTITION BY f ORDER BY id)
    FROM (SELECT id, CASE WHEN tmdb_id % 20 = 0 THEN 'fr' ELSE 'franchise-' || 1 + tmdb_id % ${n.franchises}::int END AS f FROM titles WHERE id LIKE 'movie-m%') t`;
  await sql`INSERT INTO shelf_titles (shelf_id, title_id, ordinal) SELECT 'ts', id, 1 + row_number() OVER (ORDER BY id) FROM titles WHERE id LIKE '%-m%' AND tmdb_id % 8 = 0`;
  await sql`INSERT INTO artists (id, mbid, name, sort_name) SELECT 'artist-' || i, 'mbid-' || i, 'Artist ' || i, 'Artist ' || i FROM generate_series(1, ${n.artists}::int) i`;
  await sql`INSERT INTO artist_follows (artist_id, state) SELECT id, 'want' FROM artists`;
  await sql`ANALYZE`;
}
