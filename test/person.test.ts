// Task 8.10 (TASK-206, F-54; frame B31) against the TEST database, with TMDB replaced by a stubbed fetch that counts
// its calls: a person's page read (`watchPerson`) and what it renders, the sheet's and the row's name links, the
// combined-credits parse, and *Their other work* (GET /api/watch/person/{id}). The roadmap Check's server half: a
// person credited as director on two listed films and as cast on one show reads three rows under two roles; the
// page renders with fetch failing the test (no TMDB call on open); the route makes exactly one. The browser half
// (the sheet's link, the button, the shelf copy, the floor) is test/e2e/person.spec.ts.
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import MOVIE from "./fixtures/tmdb-movie.json";
import { film, season, show } from "./watch-fixtures";

const USER = "test-user";
const KEY = "tmdb-test-key-5c1e90d2";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => "/watch/person/person-1",
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
  apiUserId: async () => USER,
}));

const sql = testSql();
let w: typeof import("../src/db/watch-queries");
let tmdb: typeof import("../src/lib/tmdb");
let personApi: typeof import("../src/app/api/watch/person/[id]/route");
let addApi: typeof import("../src/app/api/watch/titles/route");
let appSql: { end: () => Promise<void> };

type Call = { url: URL };
let calls: Call[];
/** TMDB's answers by path; replaced per test. */
let answers: Record<string, unknown>;

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/watch-queries");
  tmdb = await import("../src/lib/tmdb");
  personApi = await import("../src/app/api/watch/person/[id]/route");
  addApi = await import("../src/app/api/watch/titles/route");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  process.env.TMDB_API_KEY = KEY;
  calls = [];
  answers = {};
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== "https://api.themoviedb.org") throw new Error(`unexpected fetch ${url}`);
    calls.push({ url });
    const path = url.pathname.replace(/^\/3\//, "");
    return path in answers ? Response.json(answers[path]) : Response.json({ status_code: 34 }, { status: 404 });
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterEach(() => vi.unstubAllGlobals());

afterAll(async () => {
  delete process.env.TMDB_API_KEY;
  await appSql?.end();
  await sql.end();
});

async function credit(titleId: string, personId: string, name: string, role: string, ordinal: number | null = null) {
  await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${personId}, ${Number(personId.replace(/\D/g, ""))}, ${name})
    ON CONFLICT (id) DO NOTHING`;
  await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES (${titleId}, ${personId}, ${role}, ${ordinal})`;
}

/** The Check's person: director of two listed films (Arrival watched, Dune not) and cast on one show. */
async function seedVilleneuve() {
  await film(sql, "movie-1", { name: "Arrival", year: 2016, status: "watched", watched: ["2025-02-01"] });
  await film(sql, "movie-2", { name: "Dune", year: 2021, status: "to_watch" });
  await show(sql, "tv-3", 2, { name: "Cameo Show", year: 2019 });
  await season(sql, "tv-3", 1, "watching", { started: "2026-11-01" });
  await credit("movie-1", "person-1", "Denis Villeneuve", "director");
  await credit("movie-2", "person-1", "Denis Villeneuve", "director");
  await credit("tv-3", "person-1", "Denis Villeneuve", "cast", 4);
  // Someone else's film, which the page leaves out.
  await film(sql, "movie-4", { name: "Other", year: 2020 });
  await credit("movie-4", "person-9", "Someone Else", "director");
}

async function html(element: Promise<ReactElement>) {
  const { UndoProvider } = await import("../src/components/Undo");
  return renderToStaticMarkup(createElement(UndoProvider, null, await element));
}
const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("watchPerson: the titles crediting a person, by role (AC-1, AC-2)", () => {
  it("a person credited as director on two listed films and as cast on one show reads three rows under two roles", async () => {
    await seedVilleneuve();
    const { personGroups } = await import("../src/lib/watch-person");
    const p = (await w.watchPerson("person-1"))!;
    expect(p).toMatchObject({ id: "person-1", name: "Denis Villeneuve" });
    // *Their other work* asks for it by itself (`personTmdbId`); the page never reads it (task 6.50).
    expect(p).not.toHaveProperty("tmdb_id");
    expect(p.titles.map((t) => [t.role, t.id])).toEqual([
      ["director", "movie-2"], ["director", "movie-1"], ["cast", "tv-3"],
    ]);
    expect(personGroups(p.titles).map((g) => [g.heading, g.rows.length])).toEqual([["Director", 2], ["Cast", 1]]);
  });

  it("a role's count is watched / listed, each title with its own status, newest first", async () => {
    await seedVilleneuve();
    const { personGroups, personTotals } = await import("../src/lib/watch-person");
    const p = (await w.watchPerson("person-1"))!;
    const [director, cast] = personGroups(p.titles);
    expect([director.watched, director.listed]).toEqual([1, 2]);
    expect(director.rows.map((r) => [r.name, r.release_year, r.status])).toEqual([["Dune", 2021, "to_watch"], ["Arrival", 2016, "watched"]]);
    expect([cast.watched, cast.listed, cast.rows[0].status]).toEqual([0, 1, "watching"]);
    expect(personTotals(p.titles)).toEqual({ watched: 1, listed: 3 });
  });

  it("a title in two roles is a row in each, counted once on the page; a removed title is on no page", async () => {
    await seedVilleneuve();
    await credit("movie-2", "person-1", "Denis Villeneuve", "cast", 9);
    await film(sql, "movie-5", { name: "Gone", year: 2023, deleted: true });
    await credit("movie-5", "person-1", "Denis Villeneuve", "director");
    const { pageOrder, personTotals } = await import("../src/lib/watch-person");
    const p = (await w.watchPerson("person-1"))!;
    expect(p.titles.map((t) => [t.role, t.id])).toEqual([
      ["director", "movie-2"], ["director", "movie-1"], ["cast", "movie-2"], ["cast", "tv-3"],
    ]);
    expect(personTotals(p.titles)).toEqual({ watched: 1, listed: 3 });
    expect(pageOrder(p.titles)).toEqual(["movie-2", "movie-1", "tv-3"]);
  });

  it("reads null for no such person", async () => {
    expect(await w.watchPerson("person-404")).toBeNull();
  });
});

describe("the page, the sheet and the row render from the stored rows, asking TMDB nothing (AC-1)", () => {
  it("the person page draws its groups, counts and statuses, with fetch failing the test", async () => {
    await seedVilleneuve();
    const page = (await import("../src/app/watch/person/[id]/page")).default;
    const out = await html(page(params("person-1")));
    expect(calls).toEqual([]);
    expect(out).toContain("<h1 class=\"person-name\">Denis Villeneuve</h1>");
    expect(out).toContain("In your watchlist as a director and cast.");
    expect(out).toMatch(/person-figure">1 \/ 3</);
    expect(out).toMatch(/id="role-director">Director<\/h2><span class="mono small muted person-count">1 \/ 2/);
    expect(out).toMatch(/id="role-cast">Cast<\/h2><span class="mono small muted person-count">0 \/ 1/);
    expect(out).toContain('href="/watch/title/movie-2"');
    expect(out).toContain("✓</span>watched");
    expect(out).toContain(">Find their other work</button>");
    expect(out).toContain("Add these 3 to a shelf…");
    expect(out).not.toContain("Other");
  });

  it("a failed read draws the neutral error with Try again and the way back (AC-5)", async () => {
    const PersonPageError = (await import("../src/app/watch/person/[id]/error")).default;
    const out = renderToStaticMarkup(createElement(PersonPageError, { error: new Error("down"), reset: () => {} }));
    expect(out).toContain('<p class="detail-error" role="alert"><span aria-hidden="true">×</span> Couldn&#x27;t load this person.</p>');
    expect(out).toContain('<button type="button" class="btn sec">Try again</button>');
    expect(out).toContain('href="/watch/list"');
  });

  it("a film's sheet links its director and cast to their pages; the list row links its director", async () => {
    await seedVilleneuve();
    await credit("movie-1", "person-20", "Amy Adams", "cast", 1);
    const sheet = (await import("../src/app/@modal/(.)watch/title/[id]/page")).default;
    const out = await html(sheet(params("movie-1")));
    expect(calls).toEqual([]);
    expect(out).toMatch(/<p class="detail-by">Directed by <a [^>]*href="\/watch\/person\/person-1"[^>]*>Denis Villeneuve<\/a><\/p>/);
    expect(out).toMatch(/href="\/watch\/person\/person-20"[^>]*>Amy Adams<\/a>/);

    const TitleRow = (await import("../src/components/TitleRow")).default;
    const [row] = (await w.watchList()).filter((r) => r.id === "movie-1");
    expect(row.person_id).toBe("person-1");
    const rowHtml = await html(Promise.resolve(createElement(TitleRow, { row })));
    expect(rowHtml).toMatch(/Directed by <a [^>]*href="\/watch\/person\/person-1"[^>]*>Denis Villeneuve<\/a>/);
  });

  it("a saved view's Removed from this view row links its director too", async () => {
    await seedVilleneuve();
    await sql`DELETE FROM watch_views`;
    await sql`INSERT INTO watch_views (id, name, filters) VALUES ('v', 'Films', '{"kind":"movie"}')`;
    await sql`INSERT INTO watch_view_titles (view_id, title_id, kind) VALUES ('v', 'movie-1', 'removed')`;
    const list = (await import("../src/app/watch/list/page")).default;
    const out = await html(list({ searchParams: Promise.resolve({ view: "v" }) }));
    expect(calls).toEqual([]);
    const removed = out.slice(out.indexOf('class="view-removed"'));
    expect(removed).toMatch(/data-title-id="movie-1"[\s\S]*?Directed by <a [^>]*href="\/watch\/person\/person-1"[^>]*>Denis Villeneuve<\/a>/);
    await sql`DELETE FROM watch_views`;
  });
});

/** Daniel Kwan, who directs the fixture film and acts in a film billed fourth; a writer credit, a fifteenth-billed
 * role, and a show's cast credit, billed or not, besides: none of those last would land on his page once added. */
const KWAN = 910101;
const KWAN_CREDITS = {
  id: KWAN,
  cast: [
    { id: 777, media_type: "movie", title: "Billed Fourth", release_date: "2019-05-01", poster_path: "/c.jpg", order: 3 },
    { id: 888, media_type: "movie", title: "Far Down The Bill", release_date: "2018-01-01", order: 14 },
    { id: 666, media_type: "tv", name: "Guest Spot", first_air_date: "2020-01-01" },
    { id: 555, media_type: "tv", name: "Billed Show", first_air_date: "2021-01-01", order: 1 },
  ],
  crew: [
    { id: MOVIE.id, media_type: "movie", title: MOVIE.title, release_date: MOVIE.release_date, poster_path: "/e.jpg", job: "Director" },
    { id: MOVIE.id, media_type: "movie", title: MOVIE.title, release_date: MOVIE.release_date, job: "Director" },
    { id: 999, media_type: "movie", title: "Only Wrote It", release_date: "2024-01-01", job: "Writer" },
    { id: 4040, media_type: "movie", title: "Swiss Army Man", release_date: "2016-01-22", job: "Director" },
  ],
};

describe("toPersonCredits: a combined-credits answer, in the roles the add stores (AC-3)", () => {
  it("keeps a film's Director, a show's Creator and a film's top ten cast, each once, newest first; never a show's cast", () => {
    const tv = { id: 1, media_type: "tv", name: "Their Show", first_air_date: "2025-01-01", job: "Creator" };
    expect(tmdb.toPersonCredits({ ...KWAN_CREDITS, crew: [...KWAN_CREDITS.crew, tv] }).map((c) => [c.role, c.name, c.year])).toEqual([
      ["creator", "Their Show", 2025],
      ["director", MOVIE.title, 2022],
      ["cast", "Billed Fourth", 2019],
      ["director", "Swiss Army Man", 2016],
    ]);
  });

  it("an answer with neither list is a failure, not an empty one", async () => {
    answers[`person/${KWAN}/combined_credits`] = { id: KWAN };
    expect(await tmdb.readPersonCredits(KWAN)).toEqual({ status: "error", reason: "failed" });
  });
});

describe("GET /api/watch/person/{id}: their other work (AC-1, AC-3)", () => {
  async function other(id: string) {
    const res = await personApi.GET(new Request(`http://localhost/api/watch/person/${id}`), params(id));
    return { status: res.status, body: await res.json() };
  }

  async function seedKwan() {
    await film(sql, "movie-4040", { name: "Swiss Army Man", year: 2016, status: "watched", watched: [null] });
    await credit("movie-4040", `person-${KWAN}`, "Daniel Kwan", "director");
    answers[`person/${KWAN}/combined_credits`] = KWAN_CREDITS;
  }

  it("makes exactly one TMDB call and lists what the watchlist lacks, each with what the add takes", async () => {
    await seedKwan();
    const a = await other(`person-${KWAN}`);
    expect(a.status).toBe(200);
    expect(calls.map((c) => c.url.pathname)).toEqual([`/3/person/${KWAN}/combined_credits`]);
    expect(a.body).toEqual({
      status: "ok", imageBase: "https://image.tmdb.org/t/p/",
      results: [
        { id: `movie-${MOVIE.id}`, role: "director", kind: "movie", tmdbId: MOVIE.id, name: MOVIE.title, year: 2022, posterPath: "/e.jpg" },
        { id: "movie-777", role: "cast", kind: "movie", tmdbId: 777, name: "Billed Fourth", year: 2019, posterPath: "/c.jpg" },
      ],
    });
    expect(JSON.stringify(a.body)).not.toContain(KEY);
  });

  it("adding one puts it on the page under its role, and the next search leaves it out", async () => {
    await seedKwan();
    answers[`movie/${MOVIE.id}`] = MOVIE;
    const req = new Request("http://localhost/api/watch/titles", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "movie", tmdbId: MOVIE.id }),
    });
    expect((await addApi.POST(req)).status).toBe(200);
    const p = (await w.watchPerson(`person-${KWAN}`))!;
    expect(p.titles.map((t) => [t.role, t.id, t.status])).toEqual([
      ["director", `movie-${MOVIE.id}`, "to_watch"], ["director", "movie-4040", "watched"],
    ]);
    expect((await other(`person-${KWAN}`)).body.results.map((r: { id: string }) => r.id)).toEqual(["movie-777"]);
  });

  it("a film offered for their billed role lands under Cast, and leaves the offer", async () => {
    await seedKwan();
    // Billed Fourth as the add reads it: Kwan fourth in its cast, as the combined credits have them (order 3).
    answers["movie/777"] = {
      ...MOVIE, id: 777, title: "Billed Fourth", release_date: "2019-05-01", belongs_to_collection: null,
      credits: {
        cast: [...MOVIE.credits.cast, { adult: false, gender: 2, id: KWAN, name: "Daniel Kwan", character: "Him", credit_id: "k9", order: 3 }],
        crew: [],
      },
    };
    const req = new Request("http://localhost/api/watch/titles", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "movie", tmdbId: 777 }),
    });
    expect((await addApi.POST(req)).status).toBe(200);
    const p = (await w.watchPerson(`person-${KWAN}`))!;
    expect(p.titles.map((t) => [t.role, t.id, t.status])).toEqual([
      ["director", "movie-4040", "watched"], ["cast", "movie-777", "to_watch"],
    ]);
    expect((await other(`person-${KWAN}`)).body.results.map((r: { id: string }) => r.id)).toEqual([`movie-${MOVIE.id}`]);
  });

  it("no such person is a 404 that asks TMDB nothing; no key is a 503; TMDB failing a 502", async () => {
    expect((await other("person-404")).status).toBe(404);
    expect(calls).toEqual([]);
    await seedKwan();
    delete process.env.TMDB_API_KEY;
    expect(await other(`person-${KWAN}`)).toEqual({ status: 503, body: { status: "error", reason: "unconfigured" } });
    process.env.TMDB_API_KEY = KEY;
    answers = {};
    expect((await other(`person-${KWAN}`)).status).toBe(404);
    answers[`person/${KWAN}/combined_credits`] = "not json at all";
    expect((await other(`person-${KWAN}`)).status).toBe(502);
  });
});
