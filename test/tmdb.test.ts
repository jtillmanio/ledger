// Task 8.1, part 2 of 2 (TASK-183, F-51; data model 2.15, 2.20; D-28, D-74, D-213): the TMDB client
// (src/lib/tmdb.ts) and the catalog write its answers feed (src/db/watch-catalog.ts), against the
// TEST database, with TMDB replaced by a stubbed fetch that counts its calls and answers with the
// answers in test/fixtures/tmdb-*.json. The parse (AC-1), the write and its re-write (AC-2), the
// error answers (AC-3) and the key that never leaves the server (AC-1). The views' clauses of the
// roadmap Check are TASK-182's (test/watch-schema.test.ts); the attribution is
// test/e2e/watch-credit.spec.ts (AC-4, AC-5).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { TmdbTitle } from "../src/lib/tmdb";
import { testSql, truncateAll } from "./db";
import COLLECTION from "./fixtures/tmdb-collection-illustrative.json";
import MOVIE from "./fixtures/tmdb-movie.json";
import SEARCH from "./fixtures/tmdb-search-dune.json";
import TV from "./fixtures/tmdb-tv-two-seasons.json";

const KEY = "tmdb-test-key-5c1e90d2";
const sql = testSql();
let tmdb: typeof import("../src/lib/tmdb");
let catalog: typeof import("../src/db/watch-catalog");
let db: typeof import("../src/db").db;
let appSql: { end: () => Promise<void> };

type Call = { url: URL; authorization: string | null };
/** Every request that reached TMDB. */
let calls: Call[];
/** How TMDB answers a request; by default from the fixtures. */
let answer: (call: Call) => Response | Promise<Response>;

function fromFixtures({ url }: Call): Response {
  const path = url.pathname.replace(/^\/3\//, "");
  if (path === "search/multi") return Response.json(SEARCH);
  if (path === `tv/${TV.id}`) return Response.json(TV);
  if (path === `movie/${MOVIE.id}`) return Response.json(MOVIE);
  if (path === "configuration") {
    return Response.json({ images: { secure_base_url: "https://image.tmdb.org/t/p/", poster_sizes: ["w342"] } });
  }
  return Response.json({ success: false, status_code: 34 }, { status: 404 });
}

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database before anything imports it.
  process.env.DATABASE_URL = requireTestUrl();
  tmdb = await import("../src/lib/tmdb");
  catalog = await import("../src/db/watch-catalog");
  ({ db, sql: appSql } = await import("../src/db"));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.TMDB_API_KEY;
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.TMDB_API_KEY = KEY;
  calls = [];
  answer = fromFixtures;
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== "https://api.themoviedb.org") throw new Error(`unexpected fetch ${url}`);
    const call = { url, authorization: new Headers(init?.headers).get("authorization") };
    calls.push(call);
    return answer(call);
  }));
  await truncateAll(sql);
});

/** The catalog's write in a transaction of its own; the app's callers write more in theirs. */
const writeTitle = (title: TmdbTitle) => db.transaction((tx) => catalog.writeTitle(tx, title));

/** readTitle's parsed title, failing the test on any other answer. */
async function read(kind: "movie" | "tv", id: number) {
  const a = await tmdb.readTitle(kind, id);
  if (a.status !== "ok") throw new Error(`readTitle answered ${JSON.stringify(a)}`);
  return a.title;
}

describe("/search/multi parses into titles rows for a film and a show (AC-1)", () => {
  it("gives a movie row and a tv row, keyed kind-id, and drops the person", async () => {
    const a = await tmdb.searchTmdb("Dune");
    expect(a.status).toBe("ok");
    if (a.status !== "ok") return;
    expect(a.titles.map((t) => [t.id, t.tmdbId, t.kind, t.name, t.releaseYear])).toEqual([
      ["movie-438631", 438631, "movie", "Dune", 2021],
      ["tv-90228", 90228, "tv", "Dune: Prophecy", 2024],
    ]);
    expect(a.titles[0].posterPath).toBe("/d5NXSklXo0qyIYkgV94XAgMIckC.jpg");
    expect(calls.map((c) => [c.url.pathname, c.url.searchParams.get("query")])).toEqual([["/3/search/multi", "Dune"]]);
  });

  it("an empty query asks nothing and lists nothing", async () => {
    expect(await tmdb.searchTmdb("   ")).toEqual({ status: "ok", titles: [] });
    expect(calls).toEqual([]);
  });

  it("each search row inserts as a titles row", async () => {
    const a = await tmdb.searchTmdb("dune");
    if (a.status !== "ok") throw new Error("search failed");
    for (const t of a.titles) {
      await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year)
        VALUES (${t.id}, ${t.tmdbId}, ${t.kind}, ${t.name}, ${t.releaseYear ?? null})`;
    }
    expect(await sql`SELECT kind FROM titles ORDER BY kind`).toEqual([{ kind: "movie" }, { kind: "tv" }]);
  });
});

describe("/tv/{id} populates the full seasons array in one call (AC-1)", () => {
  it("one request, credits appended, every season TMDB lists", async () => {
    const t = await read("tv", TV.id);
    expect(calls).toHaveLength(1);
    expect(calls[0].url.pathname).toBe(`/3/tv/${TV.id}`);
    expect(calls[0].url.searchParams.get("append_to_response")).toBe("credits");
    expect(t.seasons.map((s) => [s.id, s.seasonNumber, s.name, s.episodeCount, s.airYear])).toEqual([
      ["tv-95396-s0", 0, "Specials", 2, 2022],
      ["tv-95396-s1", 1, "Season 1", 9, 2022],
      ["tv-95396-s2", 2, "Season 2", 10, 2025],
    ]);
  });

  it("a show's runtime is its typical episode, else its last episode's", () => {
    expect(tmdb.toTitle("tv", TV)?.title.runtime).toBe(76);
    expect(tmdb.toTitle("tv", { ...TV, episode_run_time: [48, 52] })?.title.runtime).toBe(48);
    expect(tmdb.toTitle("tv", { ...TV, episode_run_time: [], last_episode_to_air: null })?.title.runtime).toBeNull();
  });

  it("a film: its length, its directors from the crew, its collection, its IMDb id", async () => {
    const t = await read("movie", MOVIE.id);
    expect(t.title).toMatchObject({
      id: "movie-545611", kind: "movie", runtime: 140, releaseYear: 2022, tmdbStatus: "Released",
      genres: ["Action", "Adventure", "Science Fiction"], studios: ["A24", "AGBO"], networks: null,
      imdbId: "tt6710474", tmdbCollectionId: 999001,
    });
    expect(t.seasons).toEqual([]);
    expect(t.collection).toEqual({ id: 999001, name: "Illustrative Collection" });
    expect(tmdb.toTitle("movie", { ...MOVIE, belongs_to_collection: null })?.collection).toBeNull();
    expect(tmdb.toTitle("tv", TV)?.collection).toBeNull();
    expect(t.credits.filter((c) => c.role === "director").map((c) => [c.name, c.ordinal]))
      .toEqual([["Daniel Kwan", 1], ["Daniel Scheinert", 2]]);
    expect(t.credits.filter((c) => c.role === "cast").map((c) => c.name)).toEqual(["Film Cast One", "Film Cast Two"]);
  });

  it("a show's crew directors are not its credits: its creators are", async () => {
    const t = await read("tv", TV.id);
    expect(t.credits.filter((c) => c.role !== "cast").map((c) => [c.role, c.name, c.ordinal]))
      .toEqual([["creator", "Dan Erickson", 1]]);
  });

  it("a title TMDB doesn't have answers not_found", async () => {
    expect(await tmdb.readTitle("tv", 1)).toEqual({ status: "error", reason: "not_found" });
  });
});

describe("/collection/{id} lists a collection's films in release order (task 8.5, TASK-193)", () => {
  it("one request; the films by release date whatever TMDB's order, each once, an undated one last", async () => {
    answer = ({ url }) => (url.pathname === `/3/collection/${COLLECTION.id}` ? Response.json(COLLECTION) : fromFixtures({ url, authorization: null }));
    const a = await tmdb.readCollection(COLLECTION.id);
    expect(calls.map((c) => c.url.pathname)).toEqual([`/3/collection/${COLLECTION.id}`]);
    expect(a).toEqual({ status: "ok", collection: {
      id: 999001, name: "Illustrative Collection", posterPath: "/illustrative-collection.jpg",
      parts: [
        { tmdbId: 999100, name: "Illustrative Prequel", releaseDate: "2019-01-10" },
        { tmdbId: 545611, name: "Everything Everywhere All at Once", releaseDate: "2022-03-24" },
        { tmdbId: 999101, name: "Illustrative Two", releaseDate: "2024-05-01" },
      ],
    } });
    const parts = [{ id: 3, title: "Undated", release_date: "" }, { id: 2, title: "B", release_date: "2001-01-01" },
      { id: 2, title: "B again", release_date: "2001-01-01" }, { id: 1, title: "A", release_date: "2000-01-01" }];
    expect(tmdb.toCollection({ id: 7, name: "X", parts })?.parts.map((p) => p.tmdbId)).toEqual([1, 2, 3]);
    expect(tmdb.toCollection({ id: 7, parts })).toBeNull();
  });

  it("a collection TMDB doesn't have answers not_found", async () => {
    expect(await tmdb.readCollection(5)).toEqual({ status: "error", reason: "not_found" });
  });
});

describe("the catalog write: one /tv/{id} answer becomes titles, seasons, people and credits (AC-1, AC-2)", () => {
  const counts = async () => (await sql`SELECT
    (SELECT count(*)::int FROM titles) AS titles, (SELECT count(*)::int FROM seasons) AS seasons,
    (SELECT count(*)::int FROM people) AS people, (SELECT count(*)::int FROM title_credits) AS credits`)[0];

  it("fills runtime, genres, networks, studios and tmdb_status on one titles row", async () => {
    const id = await writeTitle(await read("tv", TV.id));
    expect(id).toBe("tv-95396");
    const rows = await sql`SELECT id, tmdb_id, kind, name, runtime, genres, networks, studios, tmdb_status,
      release_year, poster_path, fetched_at IS NOT NULL AS fetched FROM titles`;
    expect(rows).toEqual([{
      id: "tv-95396", tmdb_id: 95396, kind: "tv", name: "Severance", runtime: 76,
      genres: ["Drama", "Mystery", "Sci-Fi & Fantasy"], networks: ["Apple TV+"], studios: ["Red Hour", "Fifth Season"],
      tmdb_status: "Returning Series", release_year: 2022, poster_path: "/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg", fetched: true,
    }]);
  });

  it("writes the two seasons with their episode counts (and Specials, which show_progress doesn't count)", async () => {
    await writeTitle(await read("tv", TV.id));
    expect(await sql`SELECT id, season_number, episode_count FROM seasons ORDER BY season_number`).toEqual([
      { id: "tv-95396-s0", season_number: 0, episode_count: 2 },
      { id: "tv-95396-s1", season_number: 1, episode_count: 9 },
      { id: "tv-95396-s2", season_number: 2, episode_count: 10 },
    ]);
    expect(await sql`SELECT total_seasons, total_episodes FROM show_progress WHERE title_id = 'tv-95396'`)
      .toEqual([{ total_seasons: 2, total_episodes: 19 }]);
  });

  it("credits the creator and at most ten cast, in billing order", async () => {
    await writeTitle(await read("tv", TV.id));
    const credits = await sql`SELECT c.role, p.name, p.tmdb_id, c.ordinal FROM title_credits c
      JOIN people p ON p.id = c.person_id WHERE c.title_id = 'tv-95396' ORDER BY c.role DESC, c.ordinal`;
    expect(credits.filter((c) => c.role === "creator")).toEqual([
      { role: "creator", name: "Dan Erickson", tmdb_id: 2367935, ordinal: 1 },
    ]);
    const cast = credits.filter((c) => c.role === "cast");
    expect(cast.map((c) => [c.ordinal, c.name])).toEqual([
      [1, "Cast One"], [2, "Cast Two"], [3, "Cast Three"], [4, "Cast Four"], [5, "Cast Five"],
      [6, "Cast Six"], [7, "Cast Seven"], [8, "Cast Eight"], [9, "Cast Nine"], [10, "Cast Ten"],
    ]);
    expect(credits.some((c) => c.role === "director")).toBe(false);
  });

  it("writing the same answer again leaves the same row counts", async () => {
    const t = await read("tv", TV.id);
    await writeTitle(t);
    const first = await counts();
    expect(first).toEqual({ titles: 1, seasons: 3, people: 11, credits: 11 });
    await writeTitle(t);
    expect(await counts()).toEqual(first);
  });

  it("a re-read updates the title, keeps its added_at and every season's status row", async () => {
    await writeTitle(await read("tv", TV.id));
    await sql`INSERT INTO season_status (season_id, status, started_on) VALUES ('tv-95396-s1', 'watched', '2026-01-02')`;
    await sql`UPDATE titles SET added_at = '2026-01-01T12:00:00Z'`;
    // TMDB renames the show, drops Specials and adds a third season.
    const next = {
      ...TV, name: "Severance (renamed)", status: "Ended",
      seasons: [...TV.seasons.slice(1), { ...TV.seasons[2], id: 300004, name: "Season 3", episode_count: 8, season_number: 3 }],
    };
    answer = () => Response.json(next);
    await writeTitle(await read("tv", TV.id));
    expect(await sql`SELECT name, tmdb_status, added_at = '2026-01-01T12:00:00Z' AS kept FROM titles`)
      .toEqual([{ name: "Severance (renamed)", tmdb_status: "Ended", kept: true }]);
    expect((await sql`SELECT season_number FROM seasons ORDER BY 1`).map((r) => r.season_number)).toEqual([0, 1, 2, 3]);
    expect(await sql`SELECT season_id, status, started_on::text FROM season_status`)
      .toEqual([{ season_id: "tv-95396-s1", status: "watched", started_on: "2026-01-02" }]);
  });

  it("a re-read with a changed cast replaces the title's credits: who left goes, who joined comes in billing order", async () => {
    await writeTitle(await read("tv", TV.id));
    const recast = {
      ...TV,
      created_by: [],
      credits: {
        ...TV.credits,
        cast: [
          { ...TV.credits.cast[0], id: 900099, name: "Cast New", order: 0 },
          ...TV.credits.cast.filter((c) => c.id !== 900001 && c.id !== 900003),
        ],
      },
    };
    answer = () => Response.json(recast);
    await writeTitle(await read("tv", TV.id));
    const credits = await sql`SELECT c.role, p.name, c.ordinal FROM title_credits c JOIN people p ON p.id = c.person_id
      WHERE c.title_id = 'tv-95396' ORDER BY c.ordinal`;
    expect(credits.map((c) => [c.ordinal, c.name])).toEqual([
      [1, "Cast New"], [2, "Cast Two"], [3, "Cast Four"], [4, "Cast Five"], [5, "Cast Six"],
      [6, "Cast Seven"], [7, "Cast Eight"], [8, "Cast Nine"], [9, "Cast Ten"], [10, "Cast Eleven"],
    ]);
    expect(credits.every((c) => c.role === "cast")).toBe(true);
    // The people who left keep their people row: another title may credit them.
    expect(await sql`SELECT count(*)::int AS n FROM people WHERE tmdb_id IN (900001, 900003, 2367935)`).toEqual([{ n: 3 }]);
  });

  it("writes no status row: that is the add's", async () => {
    await writeTitle(await read("tv", TV.id));
    await writeTitle(await read("movie", MOVIE.id));
    expect(await sql`SELECT (SELECT count(*)::int FROM title_status) AS t, (SELECT count(*)::int FROM season_status) AS s`)
      .toEqual([{ t: 0, s: 0 }]);
  });

  it("one person credited on two titles is one people row", async () => {
    const shared = { ...MOVIE, credits: { ...MOVIE.credits, cast: [{ ...MOVIE.credits.cast[0], id: 900001, name: "Cast One" }] } };
    answer = (c) => (c.url.pathname.includes("movie") ? Response.json(shared) : fromFixtures(c));
    await writeTitle(await read("tv", TV.id));
    await writeTitle(await read("movie", MOVIE.id));
    expect(await sql`SELECT count(*)::int AS n FROM title_credits WHERE person_id = 'person-900001'`).toEqual([{ n: 2 }]);
    expect(await sql`SELECT count(*)::int AS n FROM people WHERE tmdb_id = 900001`).toEqual([{ n: 1 }]);
  });
});

describe("the client's answers when TMDB can't answer (AC-3)", () => {
  it("with TMDB_API_KEY unset it answers error, unconfigured, and makes no request", async () => {
    delete process.env.TMDB_API_KEY;
    expect(await tmdb.searchTmdb("dune")).toEqual({ status: "error", reason: "unconfigured" });
    expect(await tmdb.readTitle("tv", TV.id)).toEqual({ status: "error", reason: "unconfigured" });
    expect(tmdb.tmdbConfigured()).toBe(false);
    expect(calls).toEqual([]);
  });

  it("a 429 answers rate_limited with the retry seconds", async () => {
    answer = () => new Response("slow down", { status: 429, headers: { "Retry-After": "7" } });
    expect(await tmdb.searchTmdb("dune")).toEqual({ status: "rate_limited", retryIn: 7 });
    expect(await tmdb.readTitle("tv", TV.id)).toEqual({ status: "rate_limited", retryIn: 7 });
  });

  it("a timeout answers error", async () => {
    answer = () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
    expect(await tmdb.searchTmdb("dune")).toEqual({ status: "error", reason: "failed" });
    expect(await tmdb.readTitle("movie", MOVIE.id)).toEqual({ status: "error", reason: "failed" });
  });

  it("every request carries a timeout signal", async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    await tmdb.searchTmdb("dune");
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("a 500 or a body that isn't JSON answers error", async () => {
    answer = () => new Response("oops", { status: 500 });
    expect(await tmdb.readTitle("tv", TV.id)).toEqual({ status: "error", reason: "failed" });
    answer = () => new Response("<html>", { status: 200 });
    expect(await tmdb.searchTmdb("dune")).toEqual({ status: "error", reason: "failed" });
  });
});

describe("/configuration is fetched once for the image base URL", () => {
  it("asks once however often it is read, and falls back to TMDB's documented base when it can't", async () => {
    vi.resetModules();
    const fresh = await import("../src/lib/tmdb");
    expect(await fresh.imageBase()).toBe("https://image.tmdb.org/t/p/");
    expect(await fresh.imageBase()).toBe("https://image.tmdb.org/t/p/");
    expect(calls.map((c) => c.url.pathname)).toEqual(["/3/configuration"]);

    vi.resetModules();
    const unset = await import("../src/lib/tmdb");
    answer = () => Response.json({ images: { secure_base_url: "https://cdn.example/t/p" } });
    expect(await unset.imageBase()).toBe("https://cdn.example/t/p/");
  });

  it("a failed /configuration isn't kept: the next read asks again", async () => {
    vi.resetModules();
    const fresh = await import("../src/lib/tmdb");
    answer = () => new Response("down", { status: 503 });
    expect(await fresh.imageBase()).toBe(fresh.DEFAULT_IMAGE_BASE);
    answer = fromFixtures;
    await fresh.imageBase();
    expect(calls).toHaveLength(2);
  });
});

describe("a search hit's genres are named from TMDB's genre lists (task 8.2, TASK-184)", () => {
  const LISTS: Record<string, unknown> = {
    "/3/genre/movie/list": { genres: [{ id: 878, name: "Science Fiction" }, { id: 12, name: "Adventure" }] },
    "/3/genre/tv/list": { genres: [{ id: 10765, name: "Sci-Fi & Fantasy" }, { id: 18, name: "Drama" }] },
  };

  it("a search row carries /search/multi's genre ids", async () => {
    const a = await tmdb.searchTmdb("dune");
    if (a.status !== "ok") throw new Error("search failed");
    expect(a.titles.map((t) => t.genreIds)).toEqual([[878, 12], [10765, 18]]);
  });

  it("reads the films' and the shows' lists once, then keeps them", async () => {
    vi.resetModules();
    const fresh = await import("../src/lib/tmdb");
    answer = ({ url }) => Response.json(LISTS[url.pathname]);
    const names = await fresh.genreNames();
    expect([...names.entries()]).toEqual([
      [878, "Science Fiction"], [12, "Adventure"], [10765, "Sci-Fi & Fantasy"], [18, "Drama"],
    ]);
    await fresh.genreNames();
    expect(calls.map((c) => c.url.pathname).sort()).toEqual(["/3/genre/movie/list", "/3/genre/tv/list"]);
  });

  it("a list that can't be read isn't kept: the names that answered stand in, and the next read asks again", async () => {
    vi.resetModules();
    const fresh = await import("../src/lib/tmdb");
    answer = ({ url }) => url.pathname === "/3/genre/tv/list" ? new Response("down", { status: 503 }) : Response.json(LISTS[url.pathname]);
    expect([...(await fresh.genreNames()).keys()]).toEqual([878, 12]);
    answer = ({ url }) => Response.json(LISTS[url.pathname]);
    expect((await fresh.genreNames()).get(18)).toBe("Drama");
    expect(calls).toHaveLength(4);
  });
});

describe("the key never reaches the browser (AC-1)", () => {
  it("a v3 key goes as api_key; a v4 read token as a Bearer header", async () => {
    await tmdb.searchTmdb("dune");
    expect(calls[0].url.searchParams.get("api_key")).toBe(KEY);
    expect(calls[0].authorization).toBeNull();
    const token = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ4In0.c2lnbmF0dXJl";
    process.env.TMDB_API_KEY = token;
    await tmdb.searchTmdb("dune");
    expect(calls[1].authorization).toBe(`Bearer ${token}`);
    expect(calls[1].url.searchParams.has("api_key")).toBe(false);
  });

  it("no answer, ok or not, carries the key", async () => {
    const seen: unknown[] = [];
    seen.push(await tmdb.searchTmdb("dune"), await tmdb.readTitle("tv", TV.id), await tmdb.readTitle("movie", MOVIE.id));
    answer = () => new Response(`error for ${KEY}`, { status: 500 });
    seen.push(await tmdb.readTitle("tv", TV.id));
    answer = () => new Response(KEY, { status: 429, headers: { "Retry-After": "3" } });
    seen.push(await tmdb.searchTmdb("other"));
    answer = () => { throw new Error(`failed https://api.themoviedb.org/3/search/multi?api_key=${KEY}`); };
    seen.push(await tmdb.searchTmdb("again"));
    expect(calls.length).toBeGreaterThan(0);
    for (const s of seen) expect(JSON.stringify(s)).not.toContain(KEY);
  });

  it("the client is server-only, no NEXT_PUBLIC_ variable names TMDB, and no client component imports it", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
      const path = join(dir, f);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
    expect(readFileSync("src/lib/tmdb.ts", "utf8")).toMatch(/^import "server-only";$/m);
    const sources = [...files("src"), ".env.example"].map((f) => [f, readFileSync(f, "utf8")] as const);
    expect(sources.filter(([, text]) => /NEXT_PUBLIC_\w*TMDB/i.test(text)).map(([f]) => f)).toEqual([]);
    // A type import is erased; a value import would put the module, and its process.env read, in the bundle.
    expect(sources.filter(([, text]) => /^["']use client["']/.test(text)
      && /^import\s+(?!type\b)[^;]*from\s+["']@\/(lib\/tmdb|db\/watch-catalog)["']/m.test(text)).map(([f]) => f)).toEqual([]);
  });
});
