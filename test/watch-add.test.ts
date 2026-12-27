// Task 8.2, part 1 of 2 (TASK-184, F-51; data model 2.15, 2.20; D-28, D-64, D-213, D-215) against the
// TEST database, with TMDB replaced by a stubbed fetch that counts its calls: the add
// (POST/DELETE /api/watch/titles) and the search (POST /api/watch/search). An add reads one
// /movie|tv/{id} answer and writes the title, its seasons, the status chosen at the add (a film's
// title_status; a show's *Watched through S{n}* as season_status = watched for seasons 1…n, each with
// an undated watch_events row) and the inbox note it came from, in one transaction; its undo takes
// out what it wrote and reopens the note. A re-add updates the catalog and fills only what is empty.
// The screen, its states and *Save to inbox* in the browser are TASK-185's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import MOVIE from "./fixtures/tmdb-movie.json";
import SEARCH from "./fixtures/tmdb-search-dune.json";
import TV from "./fixtures/tmdb-tv-two-seasons.json";

const USER = "test-user";
const KEY = "tmdb-test-key-8f2a61c4";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let addApi: typeof import("../src/app/api/watch/titles/route");
let searchApi: typeof import("../src/app/api/watch/search/route");
let statusApi: typeof import("../src/app/api/watch/status/route");
let appSql: { end: () => Promise<void> };

/** Severance with its two numbered seasons and no Specials: "a show with 2 seasons". */
const TWO = { ...TV, seasons: TV.seasons.filter((s) => s.season_number >= 1) };
/** A three-season show, its own TMDB id. */
const THREE = {
  ...TWO, id: 95400, name: "Three Seasons", status: "Ended",
  seasons: [...TWO.seasons, { ...TWO.seasons[1], id: 300009, name: "Season 3", season_number: 3, air_date: "2027-01-10" }],
};
const GENRES = {
  movie: { genres: [{ id: 878, name: "Science Fiction" }, { id: 12, name: "Adventure" }] },
  tv: { genres: [{ id: 10765, name: "Sci-Fi & Fantasy" }, { id: 18, name: "Drama" }] },
};

type Call = { url: URL; headers: Headers };
let calls: Call[];
/** TMDB's answers by path; replaced per test. */
let answers: Record<string, unknown>;
let answer: (call: Call) => Response | Promise<Response>;

function byPath({ url }: Call): Response {
  const path = url.pathname.replace(/^\/3\//, "");
  return path in answers ? Response.json(answers[path]) : Response.json({ status_code: 34 }, { status: 404 });
}

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  addApi = await import("../src/app/api/watch/titles/route");
  searchApi = await import("../src/app/api/watch/search/route");
  statusApi = await import("../src/app/api/watch/status/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.TMDB_API_KEY;
  await appSql?.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.TMDB_API_KEY = KEY;
  calls = [];
  answers = {
    [`tv/${TWO.id}`]: TWO, [`tv/${THREE.id}`]: THREE, [`movie/${MOVIE.id}`]: MOVIE, "search/multi": SEARCH,
    "genre/movie/list": GENRES.movie, "genre/tv/list": GENRES.tv,
    configuration: { images: { secure_base_url: "https://image.tmdb.org/t/p/" } },
  };
  answer = byPath;
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== "https://api.themoviedb.org") throw new Error(`unexpected fetch ${url}`);
    const call = { url, headers: new Headers(init?.headers) };
    calls.push(call);
    return answer(call);
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

type Answer = { status: number; body: Record<string, unknown>; headers: Headers };

async function send(api: { POST: (r: Request) => Promise<Response>; DELETE?: (r: Request) => Promise<Response> },
  method: "POST" | "DELETE", body: unknown): Promise<Answer> {
  const req = new Request("http://localhost/api/watch", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = method === "POST" ? await api.POST(req) : await api.DELETE!(req);
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const add = (body: unknown) => send(addApi, "POST", body);
const undo = (change: unknown) => send(addApi, "DELETE", { change });
const search = (q: unknown) => send(searchApi, "POST", { q });
const titlePaths = () => calls.map((c) => c.url.pathname).filter((p) => /^\/3\/(tv|movie)\/\d+$/.test(p));

async function note(text: string, extra: { resolved?: boolean } = {}) {
  const [row] = await sql`INSERT INTO inbox (user_id, raw_text, kind, resolved_at)
    VALUES (${USER}, ${text}, 'watch', ${extra.resolved ? sql`now() - interval '1 day'` : null}) RETURNING id`;
  return row.id as number;
}

async function noteRow(id: number) {
  const [row] = await sql`SELECT resolved_at, title_id, book_id, run_id FROM inbox WHERE id = ${id}`;
  return row;
}

describe("an add writes the title and its seasons from one TMDB call (AC-1, roadmap Check)", () => {
  it("adding a show with 2 seasons creates 1 titles row and 2 seasons rows from a single TMDB call", async () => {
    const a = await add({ kind: "tv", tmdbId: TWO.id });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, titleId: `tv-${TWO.id}`, kind: "tv", name: "Severance", created: true });
    expect(calls.map((c) => c.url.pathname)).toEqual([`/3/tv/${TWO.id}`]);
    expect(await sql`SELECT id, kind, deleted_at FROM titles`).toEqual([{ id: `tv-${TWO.id}`, kind: "tv", deleted_at: null }]);
    expect(await sql`SELECT id, season_number FROM seasons ORDER BY season_number`).toEqual([
      { id: `tv-${TWO.id}-s1`, season_number: 1 }, { id: `tv-${TWO.id}-s2`, season_number: 2 },
    ]);
  });

  it("re-adding updates the title and its seasons rather than duplicating them", async () => {
    await add({ kind: "tv", tmdbId: TWO.id });
    answers[`tv/${TWO.id}`] = {
      ...TWO, name: "Severance (renamed)", seasons: TWO.seasons.map((s) => ({ ...s, episode_count: s.episode_count + 1 })),
    };
    const again = await add({ kind: "tv", tmdbId: TWO.id });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ created: false, name: "Severance (renamed)" });
    expect(titlePaths()).toEqual([`/3/tv/${TWO.id}`, `/3/tv/${TWO.id}`]);
    expect(await sql`SELECT name FROM titles`).toEqual([{ name: "Severance (renamed)" }]);
    expect(await sql`SELECT season_number, episode_count FROM seasons ORDER BY season_number`).toEqual([
      { season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 11 },
    ]);
  });

  it("a removed title comes back as the same row, live again, and its undo removes it again", async () => {
    const first = await add({ kind: "movie", tmdbId: MOVIE.id });
    expect((await undo(first.body.change)).status).toBe(200);
    expect(await sql`SELECT deleted_at IS NOT NULL AS removed FROM titles`).toEqual([{ removed: true }]);

    const back = await add({ kind: "movie", tmdbId: MOVIE.id, status: "watched" });
    expect(back.body).toMatchObject({ created: true, status: "watched" });
    expect(await sql`SELECT id, deleted_at FROM titles`).toEqual([{ id: `movie-${MOVIE.id}`, deleted_at: null }]);
    expect((await undo(back.body.change)).status).toBe(200);
    expect(await sql`SELECT deleted_at IS NOT NULL AS removed FROM titles`).toEqual([{ removed: true }]);
    expect(await sql`SELECT * FROM title_status`).toEqual([]);
  });
});

describe("the status chosen at the add (AC-2)", () => {
  it("Watched through S2 on a three-season show marks seasons 1 and 2 only; the show is watching, next S3", async () => {
    const a = await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 2 });
    expect(a.status).toBe(200);
    expect(a.body.status).toBe("watching");
    const id = `tv-${THREE.id}`;
    expect(await sql`SELECT season_id, status, watched_on FROM season_status ORDER BY season_id`).toEqual([
      { season_id: `${id}-s1`, status: "watched", watched_on: null },
      { season_id: `${id}-s2`, status: "watched", watched_on: null },
    ]);
    expect(await sql`SELECT state, next_season, watched_seasons FROM show_progress WHERE title_id = ${id}`)
      .toEqual([{ state: "watching", next_season: 3, watched_seasons: 2 }]);
    // Each season marked at the add is logged, its day unknown, as 8.3's watched mark with no day.
    expect(await sql`SELECT season_id, title_id, watched_on, rewatch_of FROM watch_events ORDER BY season_id`).toEqual([
      { season_id: `${id}-s1`, title_id: null, watched_on: null, rewatch_of: null },
      { season_id: `${id}-s2`, title_id: null, watched_on: null, rewatch_of: null },
    ]);
    expect(await sql`SELECT * FROM title_status`).toEqual([]);
  });

  it("Watched through never marks Specials (season 0), which TMDB lists and the catalog keeps", async () => {
    answers[`tv/${TV.id}`] = TV;
    await add({ kind: "tv", tmdbId: TV.id, watchedThrough: 2 });
    expect(await sql`SELECT season_number FROM seasons ORDER BY season_number`)
      .toEqual([{ season_number: 0 }, { season_number: 1 }, { season_number: 2 }]);
    expect(await sql`SELECT season_id FROM season_status ORDER BY season_id`)
      .toEqual([{ season_id: `tv-${TV.id}-s1` }, { season_id: `tv-${TV.id}-s2` }]);
    expect(await sql`SELECT season_id FROM watch_events ORDER BY season_id`)
      .toEqual([{ season_id: `tv-${TV.id}-s1` }, { season_id: `tv-${TV.id}-s2` }]);
  });

  it("a film added as to_watch has one title_status row saying to_watch, and nothing logged", async () => {
    const a = await add({ kind: "movie", tmdbId: MOVIE.id, status: "to_watch" });
    expect(a.body).toMatchObject({ status: "to_watch", created: true });
    expect(await sql`SELECT title_id, kind, status FROM title_status`)
      .toEqual([{ title_id: `movie-${MOVIE.id}`, kind: "movie", status: "to_watch" }]);
    expect(await sql`SELECT * FROM watch_events`).toEqual([]);
  });

  it("a film added as watched is logged once, its day unknown", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id, status: "watched" });
    expect(await sql`SELECT status, watched_on FROM title_status`).toEqual([{ status: "watched", watched_on: null }]);
    expect(await sql`SELECT title_id, watched_on FROM watch_events`).toEqual([{ title_id: `movie-${MOVIE.id}`, watched_on: null }]);
  });

  it("a show with no Watched through has no status rows and reads to_watch", async () => {
    const a = await add({ kind: "tv", tmdbId: THREE.id });
    expect(a.body.status).toBe("to_watch");
    expect(await sql`SELECT * FROM season_status`).toEqual([]);
  });

  it("refuses, writing nothing, a season past the show's last, a show's status and a film's Watched through", async () => {
    for (const body of [
      { kind: "tv", tmdbId: THREE.id, watchedThrough: 4 },
      { kind: "tv", tmdbId: THREE.id, status: "watched" },
      { kind: "movie", tmdbId: MOVIE.id, watchedThrough: 1 },
      { kind: "movie", tmdbId: MOVIE.id, status: "dropped" },
      { kind: "book", tmdbId: 1 },
      { kind: "tv", tmdbId: "95400" },
      { kind: "tv", tmdbId: THREE.id, watchedThrough: -1 },
    ]) {
      expect((await add(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await sql`SELECT id FROM titles`).toEqual([]);
  });

  it("a re-add fills only what is empty: a status already there stays", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id, status: "to_watch" });
    const again = await add({ kind: "movie", tmdbId: MOVIE.id, status: "watched" });
    expect(again.body).toMatchObject({ created: false, status: "to_watch" });
    expect(await sql`SELECT status FROM title_status`).toEqual([{ status: "to_watch" }]);
    expect(await sql`SELECT * FROM watch_events`).toEqual([]);

    await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 1 });
    const more = await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 2 });
    // Season 1 had its row and keeps it, logged once; season 2 had none and gets one.
    expect(await sql`SELECT season_id FROM watch_events WHERE season_id IS NOT NULL ORDER BY season_id`)
      .toEqual([{ season_id: `tv-${THREE.id}-s1` }, { season_id: `tv-${THREE.id}-s2` }]);
    expect((await undo(more.body.change)).status).toBe(200);
    expect(await sql`SELECT season_id FROM season_status`).toEqual([{ season_id: `tv-${THREE.id}-s1` }]);
    expect(await sql`SELECT deleted_at FROM titles WHERE id = ${`tv-${THREE.id}`}`).toEqual([{ deleted_at: null }]);
  });
});

describe("the inbox note the add came from (AC-3)", () => {
  it("an open Watch note is resolved and linked to the title by the add; its undo takes the status rows and reopens it", async () => {
    const id = await note("severance");
    const a = await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 2, note: id });
    expect(a.body.note).toBe(id);
    const resolved = await noteRow(id);
    expect(resolved.resolved_at).not.toBeNull();
    expect(resolved).toMatchObject({ title_id: `tv-${THREE.id}`, book_id: null, run_id: null });

    expect(await undo(a.body.change)).toMatchObject({ status: 200, body: { ok: true } });
    expect(await sql`SELECT * FROM season_status`).toEqual([]);
    expect(await sql`SELECT * FROM watch_events`).toEqual([]);
    expect(await noteRow(id)).toEqual({ resolved_at: null, title_id: null, book_id: null, run_id: null });
    expect(await sql`SELECT deleted_at IS NOT NULL AS removed FROM titles`).toEqual([{ removed: true }]);
  });

  it("a film's undo removes its title_status row and reopens the note", async () => {
    const id = await note("everything everywhere");
    const a = await add({ kind: "movie", tmdbId: MOVIE.id, status: "to_watch", note: id });
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await sql`SELECT * FROM title_status`).toEqual([]);
    expect((await noteRow(id)).resolved_at).toBeNull();
  });

  it("a note already resolved is left alone, and the undo doesn't reopen it", async () => {
    const id = await note("andor", { resolved: true });
    const before = await noteRow(id);
    const a = await add({ kind: "movie", tmdbId: MOVIE.id, note: id });
    expect(a.status).toBe(200);
    expect(a.body.note).toBeNull();
    expect(await noteRow(id)).toEqual(before);
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await noteRow(id)).toEqual(before);
  });

  it("a refused or failed add leaves the note open and writes no title", async () => {
    const id = await note("three");
    expect((await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 9, note: id })).status).toBe(400);
    answer = () => new Response("down", { status: 500 });
    expect((await add({ kind: "tv", tmdbId: THREE.id, note: id })).status).toBe(502);
    expect((await noteRow(id)).resolved_at).toBeNull();
    expect(await sql`SELECT id FROM titles`).toEqual([]);
  });

  it("the undo refuses, changing nothing, once a status it wrote has changed or the title has gained one", async () => {
    const film = await add({ kind: "movie", tmdbId: MOVIE.id, status: "to_watch" });
    expect((await send(statusApi, "POST", { titleId: `movie-${MOVIE.id}`, status: "watching" })).status).toBe(200);
    expect((await undo(film.body.change)).status).toBe(409);
    expect(await sql`SELECT status FROM title_status`).toEqual([{ status: "watching" }]);
    expect(await sql`SELECT deleted_at FROM titles WHERE kind = 'movie'`).toEqual([{ deleted_at: null }]);

    const id = await note("three");
    const show = await add({ kind: "tv", tmdbId: THREE.id, note: id });
    expect((await send(statusApi, "POST", { seasonId: `tv-${THREE.id}-s1`, status: "watched" })).status).toBe(200);
    expect((await undo(show.body.change)).status).toBe(409);
    expect(await sql`SELECT deleted_at FROM titles WHERE kind = 'tv'`).toEqual([{ deleted_at: null }]);
    expect((await noteRow(id)).title_id).toBe(`tv-${THREE.id}`);

    const seen = await add({ kind: "tv", tmdbId: TWO.id, watchedThrough: 1 });
    // A rewatch logged since: the add's event is no longer the season's newest.
    expect((await send(statusApi, "POST", { seasonId: `tv-${TWO.id}-s1`, status: "watched", rewatch: true })).status).toBe(200);
    expect((await undo(seen.body.change)).status).toBe(409);
    expect(await sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = ${`tv-${TWO.id}-s1`}`).toEqual([{ n: 2 }]);
  });

  it("a re-add's undo refuses once a rewatch is logged on a season it marked, though the row is unchanged", async () => {
    await add({ kind: "tv", tmdbId: THREE.id });
    const marked = await add({ kind: "tv", tmdbId: THREE.id, watchedThrough: 1 });
    expect(marked.body.created).toBe(false);
    const s1 = `tv-${THREE.id}-s1`;
    // A rewatch leaves the status row exactly as the add wrote it, and appends a second watch.
    expect((await send(statusApi, "POST", { seasonId: s1, status: "watched", rewatch: true })).status).toBe(200);
    expect(await sql`SELECT status, watched_on FROM season_status WHERE season_id = ${s1}`).toEqual([{ status: "watched", watched_on: null }]);
    expect((await undo(marked.body.change)).status).toBe(409);
    expect(await sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = ${s1}`).toEqual([{ n: 2 }]);
    expect(await sql`SELECT season_id FROM season_status`).toEqual([{ season_id: s1 }]);
  });

  it("a film's undo refuses once a rewatch is logged on it, though the row is unchanged", async () => {
    const id = `movie-${MOVIE.id}`;
    // Already in the catalog, with no status: the add makes the row, not the title, so only the watch can refuse.
    await sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES (${id}, ${MOVIE.id}, 'movie', 'A film')`;
    const film = await add({ kind: "movie", tmdbId: MOVIE.id, status: "watched" });
    expect(film.body).toMatchObject({ created: false, status: "watched" });
    expect((await send(statusApi, "POST", { titleId: id, status: "watched", rewatch: true })).status).toBe(200);
    expect((await undo(film.body.change)).status).toBe(409);
    expect(await sql`SELECT status, watched_on FROM title_status`).toEqual([{ status: "watched", watched_on: null }]);
    expect(await sql`SELECT count(*)::int AS n FROM watch_events`).toEqual([{ n: 2 }]);
  });

  it("a forged undo is a 400", async () => {
    for (const change of [null, {}, { titleId: "movie-1", kind: "season" }, { titleId: "", kind: "movie", created: true }]) {
      expect((await undo(change)).status).toBe(400);
    }
  });
});

describe("search answers tracked titles with their status, and TMDB's failures with no row (AC-4)", () => {
  it("each result carries its kind, year, poster and genres; a tracked one its status and title id", async () => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name) VALUES ('movie-438631', 438631, 'movie', 'Dune')`;
    await sql`INSERT INTO title_status (title_id, kind, status) VALUES ('movie-438631', 'movie', 'watched')`;
    const a = await search("Dune");
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ query: "Dune", status: "ok", imageBase: "https://image.tmdb.org/t/p/" });
    expect(a.body.results).toEqual([
      {
        id: "movie-438631", tmdbId: 438631, kind: "movie", name: "Dune", year: 2021,
        posterPath: "/d5NXSklXo0qyIYkgV94XAgMIckC.jpg", genres: ["Science Fiction", "Adventure"], seasons: null,
        tracked: { titleId: "movie-438631", status: "watched" },
      },
      {
        id: "tv-90228", tmdbId: 90228, kind: "tv", name: "Dune: Prophecy", year: 2024,
        posterPath: "/oyE5PmJX4ZPsc3p6oRWGTXuHpCd.jpg", genres: ["Sci-Fi & Fantasy", "Drama"], seasons: null, tracked: null,
      },
    ]);
    expect(await sql`SELECT id FROM titles`).toEqual([{ id: "movie-438631" }]);
  });

  it("a show result answers its season count from one details call each; a failed details call answers null and the search still answers (TASK-185)", async () => {
    // Specials (season 0) are TMDB's and the catalog's, never a choice on Watched through.
    answers["tv/90228"] = { ...THREE, id: 90228, name: "Dune: Prophecy", seasons: [{ ...THREE.seasons[0], id: 1, season_number: 0, name: "Specials" }, ...THREE.seasons] };
    const a = await search("dune");
    expect(a.status).toBe(200);
    expect((a.body.results as { id: string; seasons: number | null }[]).map((r) => [r.id, r.seasons])).toEqual([
      ["movie-438631", null], ["tv-90228", 3],
    ]);
    // One /tv/{id} read for the one show, none for the film, and no credits appended: a count is all it asks.
    expect(titlePaths()).toEqual(["/3/tv/90228"]);
    expect(calls.find((c) => c.url.pathname === "/3/tv/90228")!.url.searchParams.get("append_to_response")).toBeNull();

    delete answers["tv/90228"]; // TMDB 404s the details call
    const failed = await search("dune");
    expect(failed.status).toBe(200);
    expect((failed.body.results as { seasons: number | null }[]).map((r) => r.seasons)).toEqual([null, null]);
    answer = (c) => (c.url.pathname === "/3/tv/90228" ? new Response("down", { status: 500 }) : byPath(c));
    expect((await search("dune")).status).toBe(200);
    answer = (c) => (c.url.pathname === "/3/tv/90228" ? new Response("slow", { status: 429, headers: { "Retry-After": "5" } }) : byPath(c));
    expect((await search("dune")).status).toBe(200);
    expect(await sql`SELECT id FROM titles`).toEqual([]);
  });

  it("asks for the season counts of at most ten shows a search lists", async () => {
    const hits = Array.from({ length: 12 }, (_, i) => ({ id: 5000 + i, media_type: "tv", name: `Show ${i}`, first_air_date: "2020-01-01", genre_ids: [] }));
    answers["search/multi"] = { results: hits };
    for (const h of hits) answers[`tv/${h.id}`] = { ...TWO, id: h.id };
    const a = await search("show");
    expect(a.status).toBe(200);
    expect(titlePaths()).toHaveLength(10);
    const counts = (a.body.results as { seasons: number | null }[]).map((r) => r.seasons);
    expect(counts.slice(0, 10)).toEqual(Array(10).fill(2));
    expect(counts.slice(10)).toEqual([null, null]);
  });

  it("a tracked show answers its show_progress state; a removed title is not tracked", async () => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, tmdb_status) VALUES ('tv-90228', 90228, 'tv', 'Dune: Prophecy', 'Ended')`;
    await sql`INSERT INTO seasons (id, title_id, season_number) VALUES ('tv-90228-s1', 'tv-90228', 1), ('tv-90228-s2', 'tv-90228', 2)`;
    await sql`INSERT INTO season_status (season_id, status) VALUES ('tv-90228-s1', 'watched')`;
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, deleted_at) VALUES ('movie-438631', 438631, 'movie', 'Dune', now())`;
    const { results } = (await search("dune")).body as { results: { id: string; tracked: unknown }[] };
    expect(results.map((r) => [r.id, r.tracked])).toEqual([
      ["movie-438631", null], ["tv-90228", { titleId: "tv-90228", status: "watching" }],
    ]);
  });

  it("TMDB failing answers an error status and writes no row, for the search and the add", async () => {
    answer = () => new Response("down", { status: 500 });
    expect(await search("dune")).toMatchObject({ status: 502, body: { status: "error", reason: "failed" } });
    expect(await add({ kind: "tv", tmdbId: TWO.id })).toMatchObject({ status: 502, body: { status: "error", reason: "failed" } });
    answer = byPath;
    expect(await add({ kind: "tv", tmdbId: 1 })).toMatchObject({ status: 404, body: { status: "error", reason: "not_found" } });
    delete process.env.TMDB_API_KEY;
    expect(await search("dune")).toMatchObject({ status: 503, body: { status: "error", reason: "unconfigured" } });
    expect(await add({ kind: "movie", tmdbId: MOVIE.id })).toMatchObject({ status: 503 });
    expect(await sql`SELECT id FROM titles`).toEqual([]);
  });

  it("TMDB rate-limited answers 429 with the retry seconds", async () => {
    answer = () => new Response("slow down", { status: 429, headers: { "Retry-After": "7" } });
    for (const a of [await search("dune"), await add({ kind: "tv", tmdbId: TWO.id })]) {
      expect(a.status).toBe(429);
      expect(a.body).toEqual({ status: "rate_limited", retryIn: 7 });
      expect(a.headers.get("Retry-After")).toBe("7");
    }
    expect(await sql`SELECT id FROM titles`).toEqual([]);
  });

  it("an empty or overlong query is a 400 that asks TMDB nothing", async () => {
    for (const q of ["", "   ", 5, "x".repeat(201)]) expect((await search(q)).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("no answer of either route carries the key's name or value, in its body or its headers", async () => {
    const seen: Answer[] = [await search("dune"), await add({ kind: "tv", tmdbId: TWO.id })];
    answer = () => new Response(`error for ${KEY}`, { status: 500 });
    seen.push(await search("dune"), await add({ kind: "movie", tmdbId: MOVIE.id }));
    answer = () => new Response(KEY, { status: 429, headers: { "Retry-After": "3" } });
    seen.push(await search("dune"), await add({ kind: "movie", tmdbId: MOVIE.id }));
    answer = () => { throw new Error(`failed https://api.themoviedb.org/3/search/multi?api_key=${KEY}`); };
    seen.push(await search("dune"), await add({ kind: "movie", tmdbId: MOVIE.id }));
    // The search lists a show and its season count is read, and that read fails with the key in its body.
    answer = (c) => (c.url.pathname === "/3/tv/90228" ? new Response(`error for ${KEY}`, { status: 500 }) : byPath(c));
    seen.push(await search("dune"));
    expect(calls.length).toBeGreaterThan(0);
    for (const a of seen) {
      const text = JSON.stringify(a.body) + JSON.stringify([...a.headers.entries()]);
      expect(text).not.toContain(KEY);
      expect(text).not.toContain("TMDB_API_KEY");
    }
  });
});
