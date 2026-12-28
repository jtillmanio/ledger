// Task 0.9: no page runs more queries than it has distinct data needs, and no
// page waits on a query it could have started alongside the others. Each route's
// page function runs against the test database with every query counted: how
// many it sends, and in how many waves (a wave starts when nothing is in flight,
// so a wave is at least one round trip). Structure only, never a wall-clock time.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// The budget per route: raise it only with a reason in docs/02-architecture.md's
// Performance budget; lower it when a fix lands.
const BUDGET: Record<string, { queries: number; waves: number }> = {
  "/comics": { queries: 7, waves: 1 },
  // Status (task 1.9): all three tabs' rows in one wave, so the counts on the strip are the rows.
  "/comics/status": { queries: 4, waves: 1 },
  // Task 5.14 adds *Listen next* (the listen queue, one read) for Up next and its count, in the same wave.
  "/books/status": { queries: 5, waves: 1 },
  "/comics/runs": { queries: 2, waves: 1 },
  "/comics/[runId]": { queries: 3, waves: 1 },
  "/books/list": { queries: 5, waves: 1 },
  // The books dashboard (task 2.2): Now, the last finish, the shelf, the strip's blocks and figure,
  // On deck, the year, your pace and the inbox count, together; an empty year's capacity reuses the pace.
  // Task 2.2d adds *Or keep going* (follow_next) in the same wave; Now's *Next in* rides on Now's read.
  // Task 2.7 adds the year's stretch-year acceptance (one row), so the strip's overage can read settled.
  // Task 4.4 adds the last Calibre sync (one scalar row) for the stale-sync line, in the same wave.
  // Task 5.7 adds the wanted releases (Coming out's own query) for the rollup's line, in the same wave.
  // Task 5.15 (TASK-111) adds the parked review (one row) for the rollup's *Review N parked* line, in the same wave.
  // Task 5.27 (TASK-174) adds the quarter you're in against its days left (one row) for the pace line, in the same wave.
  // 16: task 5.34 (TASK-212) adds `planReminder`, one row, for *Plan Q1 2027 →*.
  // 17 and 2 waves: task 5.35 (TASK-213) asks `endedQuarterInHand`, one cheap read, before the wave, so the reads
  // below see a carried plan; the carry itself writes only on the first render of a new quarter.
  // 18: task 5.35 (TASK-214) adds `quarterClose`, one statement, for *Close Q4 2026: 3 books left →* and the plan line's *· 3 left*.
  // 19: task 5.45b (TASK-318) adds `unplannedInHand`, the books in hand with no plan row, for the strip's grey blocks, in the same wave.
  "/books": { queries: 19, waves: 2 },
  // The plan page (task 2.10): the year's capacity, the rail's books, the quarters' rows and your pace, together;
  // task 2.7 adds the year's acceptance row, for the capacity card and the settled hatch; task 5.27 the quarter's
  // pace (one row) for its line, in the same wave.
  // 7: task 5.34 (TASK-212) adds `planReminder`, for *Done planning* and *On deck* first.
  // 9 and 2 waves: task 5.35 (TASK-214) runs the carry here too (`endedQuarterInHand` before the wave, as the dashboard does) and
  // reads `quarterClose` in it, so the sheet on the due quarter can start with *Left from Q4*.
  // 10: task 5.45b (TASK-318) adds `unplannedInHand` for the rail and the quarter list, in the same wave.
  "/books/plan": { queries: 10, waves: 2 },
  // Top books (task 3.4b): the years and the year asked for (or this one), together; a second read only
  // when that year has no read, and the page opens the newest instead.
  "/books/top": { queries: 2, waves: 1 },
  // Coming out (task 5.7): the wanted books, in one read.
  "/books/releases": { queries: 1, waves: 1 },
  // Collection (task 5.54, TASK-284): both tabs' counts and the page of series and loose books, one statement (TASK-282).
  "/books/collection": { queries: 1, waves: 1 },
  // Shelves (task 5.1): every shelf with its counts and next three, one read. A shelf's page: the shelf and
  // its books, together (the books read checks the shelf is yours itself).
  "/books/shelves": { queries: 1, waves: 1 },
  "/books/shelves/[id]": { queries: 2, waves: 1 },
  // Series (task 5.9): every series with its counts and next unread, one read.
  // Task 5.9c adds the Started · All chips' counts (one aggregate), in the same wave as the list.
  // 3: task 5.37 (TASK-218) adds the started-series count for the line to that review, in the same wave.
  "/books/series": { queries: 3, waves: 1 },
  // One series' page (task 5.9, 2 of 3): its counts, follow, live books and gaps, one read.
  // 3: task 5.63 (TASK-305) adds what is left to finish (one read) and
  // the settings that say which quarter you plan now, for *Finish this series*, in the same wave.
  "/books/series/[id]": { queries: 3, waves: 1 },
  // Universes (task 5.11b): every universe with its counts and series, and the chips' and tab's counts, together.
  "/books/universes": { queries: 2, waves: 1 },
  // An author's and a universe's page (task 5.11): its counts, follow and live books, one read each.
  "/books/authors/[id]": { queries: 1, waves: 1 },
  "/books/universes/[id]": { queries: 1, waves: 1 },
  // Progress (task 5.12): every row of both tabs and On hold, for books and comics, in one statement.
  "/progress": { queries: 1, waves: 1 },
  // Task 5.15 (TASK-111) adds the parked review (one row) for the *Parked review* row, in the same wave.
  // 4: task 5.34 (TASK-212) adds `planReminder`, for the *Plan Q1 2027* row.
  // 6 and 2 waves: task 5.35 (TASK-214) runs the carry here too and reads `quarterClose` for the *Close Q4 2026* row.
  // 7: task 5.37 (TASK-218) adds the started-series count for the *Series you’ve started* row, in the same wave.
  // 8: task 5.56 (TASK-290) adds the names a source has for a book you named, for the *Book names* row, in the same wave.
  "/inbox": { queries: 8, waves: 2 },
  // The parked review (task 5.15, TASK-111): the parked books and the review's state, together.
  // 3: task 8.8 (TASK-200) adds the parked films and shows (`parkedTitles`) for the *Watch* group, in the same wave.
  "/parked": { queries: 3, waves: 1 },
  // The started-series review (task 5.37, TASK-218): every series it lists, one read.
  "/books/started": { queries: 1, waves: 1 },
  // Task 4.4 adds the last Calibre sync (one scalar row) for the *Calibre* row, in the same wave.
  "/settings": { queries: 3, waves: 1 },
  // The Calibre page (task 4.4): the runs and their counts, the books with no Calibre id, the newest runs' reports
  // (one read, not one per run), the authors of the books they created and, from task 4.6, the decisions on the
  // newest run's waiting books (one read, whatever is waiting), together.
  // 6: task 5.56 (TASK-290) adds the same read, for *Named differently*, in the same wave.
  "/settings/calibre": { queries: 6, waves: 1 },
  // Task 8.2 (TASK-185): one read chooses the first run's search or the header; from task 8.3 (TASK-187) that read
  // is the watch list itself, every title with its facts, credit and seasons. Task 8.3 (TASK-188) adds the facets:
  // the whole list's counts and what the filter chips offer, in the list's own wave. No titles is the first run.
  // Task 8.7 (TASK-196) moved the list here from /watch.
  // 3: task 8.3 (TASK-190) adds the saved views (one read, by name) for the toolbar row, in the same wave.
  "/watch/list": { queries: 3, waves: 1 },
  // A saved view open (task 8.3, TASK-190; `?view=<id>`): the views first, since the open view's filters are
  // among them and its list needs them; then its list (`watchViewRows`, one statement) and the facets, together.
  // Two waves rather than three: `watchViewList(id)` would read the view again before its list.
  "/watch/list?view": { queries: 3, waves: 2 },
  // The watch dashboard (task 8.7, TASK-196): whether anything is tracked (the first run), Now, Up next with its
  // chips, Paused and *2026 so far*, TASK-195's reads, and Position's franchise → seasons (TASK-197), one
  // statement each and all in one wave.
  // 7: task 8.8 (TASK-200) adds the parked review (one row) for the rollup's *Review N parked →*, in the same wave.
  // 8: task 8.9 (TASK-203) adds the running shows' count and the oldest check (`seasonsCheck`, one row) for *Checked
  // 3 days ago · Check for new seasons*, in the same wave. A press asks TMDB; a render never does.
  "/watch": { queries: 8, waves: 1 },
  // Watch status (task 8.8, TASK-198): In flight, Up next with its chips, and Done with Stopped, one statement
  // each and all in one wave, so the counts on the strip are the rows.
  // 4: task 8.9 (TASK-203) adds `seasonsCheck` for *Waiting for a new season*'s foot, in the same wave.
  "/watch/status": { queries: 4, waves: 1 },
  // The add screen (task 8.2): the page asks nothing; TMDB is asked by the route when you search.
  "/watch/add": { queries: 0, waves: 0 },
  // Music (task 9.2, TASK-231): whether any artist is followed, for the first run. Its Add asks nothing; MusicBrainz is
  // asked by the route when you search.
  "/music": { queries: 1, waves: 1 },
  "/music/add": { queries: 0, waves: 0 },
  // A film's or show's page and sheet (task 8.4, TASK-191): its facts, credits, record, seasons and history, one read.
  "/watch/title/[id]": { queries: 1, waves: 1 },
  // A show's season (task 8.4, TASK-192): the title's read, narrowed to one season, still one statement.
  "/watch/title/[id]/season/[n]": { queries: 1, waves: 1 },
  // Watch Shelves (task 8.6, TASK-202): your title shelves with their counts, one statement; a shelf's page is the
  // shelf and its titles, two statements in one wave (`titleShelfDetail`).
  "/watch/shelves": { queries: 1, waves: 1 },
  "/watch/shelves/[id]": { queries: 2, waves: 1 },
  // Watch Franchises (task 8.5, TASK-194): every franchise with its tree progress and counts, one statement; a
  // franchise's page is the franchise with its progress and its children, and its titles, two statements in one wave.
  "/watch/franchises": { queries: 1, waves: 1 },
  "/watch/franchise/[id]": { queries: 2, waves: 1 },
  // A person's page (task 8.10, TASK-206): the person and their titles in one statement (`watchPerson`); opening it
  // asks TMDB nothing, so nothing else.
  "/watch/person/[id]": { queries: 1, waves: 1 },
  "/login": { queries: 0, waves: 0 },
};

const count = { queries: 0, waves: 0, inFlight: 0 };

// The page asks the session cookie who is calling; the test is the owner.
// Settings reads the per-device Show covers cookie (task 4.3); a request-less render has no jar.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
}));

// Every query the app sends goes through this client: count it, and count a new
// wave whenever it starts with nothing else in flight. A query is sent when it is
// first awaited (postgres.js calls its `handle`), so a fragment, which is only ever
// put inside another query, is never sent and never counted.
vi.mock("@/db/index", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/db/index")>();
  const counted = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = real.sql(strings, ...(values as never[])) as ReturnType<typeof real.sql> & { handle: () => Promise<void> };
    const send = query.handle.bind(query);
    let sent = false;
    query.handle = () => {
      if (!sent) {
        sent = true;
        if (count.inFlight++ === 0) count.waves++;
        count.queries++;
        const settle = () => { count.inFlight--; };
        Promise.prototype.then.call(query, settle, settle);
      }
      return send();
    };
    return query;
  };
  return { ...real, sql: Object.assign(counted, real.sql) };
});

const sql = testSql();
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// Two runs on one track, P a hard prerequisite of A, an issue placed in both,
// and a book: enough for every query on every page to return rows.
beforeEach(async () => {
  await truncateAll(sql);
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
});

async function measure(render: () => Promise<unknown>) {
  Object.assign(count, { queries: 0, waves: 0, inFlight: 0 });
  await render();
  return { queries: count.queries, waves: count.waves };
}

const pages: [string, () => Promise<unknown>][] = [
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

describe("query budget per route (task 0.9)", () => {
  it.each(pages)("%s stays within its query and wave budget", async (route, render) => {
    const used = await measure(render);
    expect(used.queries, `${route} queries`).toBeLessThanOrEqual(BUDGET[route].queries);
    expect(used.waves, `${route} waves`).toBeLessThanOrEqual(BUDGET[route].waves);
  });

  it("counts what it claims to: a page's queries are seen, in order", async () => {
    // Guards the guard: if the mock stopped wrapping the app's client, every
    // budget above would pass at zero.
    const used = await measure(pages.find(([route]) => route === "/comics/[runId]")![1]);
    expect(used.queries).toBeGreaterThan(0);
    expect(used.waves).toBeGreaterThan(0);
  });

  it("counts a query with fragments in it once, and two queries one after the other as two waves", async () => {
    const { sql: app } = await import("../src/db");
    const one = await measure(async () => {
      const deep = app`1`;
      await app`SELECT ${app`${deep} + 1`}::int AS n`;
      return null;
    });
    expect(one).toEqual({ queries: 1, waves: 1 });
    const two = await measure(async () => { await app`SELECT 1`; await app`SELECT 2`; return null; });
    expect(two).toEqual({ queries: 2, waves: 2 });
    const together = await measure(async () => { await Promise.all([app`SELECT 1`, app`SELECT 2`]); return null; });
    expect(together).toEqual({ queries: 2, waves: 1 });
  });
});
