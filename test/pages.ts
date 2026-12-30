// Every page of the app, called as Next calls it, and the least data that gives each of its queries a row.
// test/query-budget.test.ts counts their queries; test/query-times.perf.ts times them on a full library.
// Whoever renders them mocks next/headers and @/lib/auth, so that the caller is USER.
import type { TestSql } from "./db";

export const USER = "test-user";

/** Two runs on one track, P a hard prerequisite of A, an issue placed in both, and a book, show, shelf and so on:
 * the rows whose ids `pages` opens. Into empty tables. */
export async function insertSample(sql: TestSql) {
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO tracks (id, name) VALUES ('t', 'Track')`;
  for (const [run, issues] of [["a", ["x", "a2"]], ["p", ["x"]]] as const) {
    await sql`INSERT INTO runs (id, title) VALUES (${run}, ${"Run " + run})`;
    await sql`INSERT INTO run_tracks (run_id, track_id) VALUES (${run}, 't')`;
    for (const [n, issue] of issues.entries()) {
      await sql`INSERT INTO issues (id, label) VALUES (${issue}, ${"Issue #" + (n + 1)}) ON CONFLICT DO NOTHING`;
      await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${run}, ${n + 1}, ${issue})`;
    }
  }
  await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('a', 'p', 'hard')`;
  await sql`INSERT INTO books (id, title) VALUES ('b', 'Book')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('s', 'Shelf', ${USER}, 'books')`;
  await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('s', 'b', 1)`;
  // A series with a gap in it, for its page (task 5.9): book 'b' at #1 of a stated 2.
  await sql`INSERT INTO book_series (id, name, total_books) VALUES ('ser', 'Series', 2)`;
  await sql`UPDATE books SET series_id = 'ser', series_position = 1 WHERE id = 'b'`;
  // Its author and universe, for their pages (task 5.11).
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author')`;
  await sql`INSERT INTO book_universes (id, name) VALUES ('uni', 'Universe')`;
  await sql`UPDATE books SET author_id = 'au', universe_id = 'uni', universe_position = 1 WHERE id = 'b'`;
  // A show with a season, for its page (task 8.4).
  await sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES ('tv-1', 1, 'tv', 'Show')`;
  await sql`INSERT INTO seasons (id, title_id, season_number, name) VALUES ('tv-1-s1', 'tv-1', 1, 'Season 1')`;
  // A saved view holding the show by hand, for the list with a view open (task 8.3, TASK-190). truncateAll leaves
  // watch_views (no title cascades to it), so the last test's view goes first.
  await sql`DELETE FROM watch_views`;
  await sql`INSERT INTO watch_views (id, name, filters) VALUES ('v', 'View', '{"kind":"tv"}')`;
  await sql`INSERT INTO watch_view_titles (view_id, title_id, kind) VALUES ('v', 'tv-1', 'added')`;
  // A title shelf holding the show, for watch Shelves and its page (task 8.6, TASK-202).
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('ts', 'Title shelf', ${USER}, 'titles')`;
  await sql`INSERT INTO shelf_titles (shelf_id, title_id, ordinal) VALUES ('ts', 'tv-1', 1)`;
  // A franchise holding the show, for watch Franchises and its page (task 8.5, TASK-194).
  await sql`INSERT INTO franchises (id, name) VALUES ('fr', 'Franchise')`;
  await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES ('fr', 'tv-1', 1)`;
  // The show's creator, for their page (task 8.10, TASK-206).
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES ('person-1', 1, 'Creator')`;
  await sql`INSERT INTO title_credits (title_id, person_id, role) VALUES ('tv-1', 'person-1', 'creator')`;
}

export const pages: [string, () => Promise<unknown>][] = [
  ["/comics", async () => (await import("../src/app/comics/(dash)/page")).default()],
  ["/comics/runs", async () =>
    (await import("../src/app/comics/runs/page")).default({ searchParams: Promise.resolve({}) })],
  ["/comics/status", async () =>
    (await import("../src/app/comics/status/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/status", async () =>
    (await import("../src/app/books/status/page")).default({ searchParams: Promise.resolve({}) })],
  ["/comics/[runId]", async () =>
    (await import("../src/app/comics/[runId]/page")).default({ params: Promise.resolve({ runId: "a" }) })],
  ["/books", async () => (await import("../src/app/books/page")).default()],
  ["/books/list", async () =>
    (await import("../src/app/books/list/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/plan", async () =>
    (await import("../src/app/books/plan/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/top", async () =>
    (await import("../src/app/books/top/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/releases", async () => (await import("../src/app/books/releases/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/collection", async () =>
    (await import("../src/app/books/collection/page")).default({ searchParams: Promise.resolve({ tab: "own", format: "paper" }) })],
  ["/books/shelves", async () => (await import("../src/app/books/shelves/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/shelves/[id]", async () =>
    (await import("../src/app/books/shelves/[id]/page")).default({ params: Promise.resolve({ id: "s" }) })],
  ["/books/series", async () =>
    (await import("../src/app/books/series/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/series/[id]", async () =>
    (await import("../src/app/books/series/[id]/page")).default({ params: Promise.resolve({ id: "ser" }) })],
  ["/books/universes", async () =>
    (await import("../src/app/books/universes/page")).default({ searchParams: Promise.resolve({}) })],
  ["/books/authors/[id]", async () =>
    (await import("../src/app/books/authors/[id]/page")).default({
      params: Promise.resolve({ id: "au" }), searchParams: Promise.resolve({}),
    })],
  ["/books/universes/[id]", async () =>
    (await import("../src/app/books/universes/[id]/page")).default({
      params: Promise.resolve({ id: "uni" }), searchParams: Promise.resolve({}),
    })],
  ["/progress", async () =>
    (await import("../src/app/progress/page")).default({ searchParams: Promise.resolve({}) })],
  ["/inbox", async () => (await import("../src/app/inbox/page")).default()],
  ["/parked", async () => (await import("../src/app/parked/page")).default()],
  ["/books/started", async () => (await import("../src/app/books/started/page")).default()],
  ["/settings", async () => (await import("../src/app/settings/page")).default()],
  ["/settings/calibre", async () => (await import("../src/app/settings/calibre/page")).default()],
  ["/watch", async () => (await import("../src/app/watch/page")).default({ searchParams: Promise.resolve({}) })],
  ["/watch/list", async () => (await import("../src/app/watch/list/page")).default({ searchParams: Promise.resolve({}) })],
  ["/watch/list?view", async () =>
    (await import("../src/app/watch/list/page")).default({ searchParams: Promise.resolve({ view: "v" }) })],
  ["/watch/status", async () =>
    (await import("../src/app/watch/status/page")).default({ searchParams: Promise.resolve({}) })],
  ["/watch/add", async () =>
    (await import("../src/app/watch/add/page")).default({ searchParams: Promise.resolve({}) })],
  ["/music", async () => (await import("../src/app/music/page")).default()],
  ["/music/add", async () =>
    (await import("../src/app/music/add/page")).default({ searchParams: Promise.resolve({}) })],
  ["/watch/title/[id]", async () =>
    (await import("../src/app/watch/title/[id]/page")).default({ params: Promise.resolve({ id: "tv-1" }) })],
  ["/watch/title/[id]/season/[n]", async () =>
    (await import("../src/app/watch/title/[id]/season/[n]/page")).default({ params: Promise.resolve({ id: "tv-1", n: "1" }) })],
  ["/watch/shelves", async () => (await import("../src/app/watch/shelves/page")).default()],
  ["/watch/franchises", async () => (await import("../src/app/watch/franchises/page")).default()],
  ["/watch/franchise/[id]", async () =>
    (await import("../src/app/watch/franchise/[id]/page")).default({ params: Promise.resolve({ id: "fr" }), searchParams: Promise.resolve({}) })],
  ["/watch/shelves/[id]", async () =>
    (await import("../src/app/watch/shelves/[id]/page")).default({ params: Promise.resolve({ id: "ts" }) })],
  ["/watch/person/[id]", async () =>
    (await import("../src/app/watch/person/[id]/page")).default({ params: Promise.resolve({ id: "person-1" }) })],
  ["/login", async () =>
    (await import("../src/app/login/page")).default({ searchParams: Promise.resolve({}) })],
];
