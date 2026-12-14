// Task 8.5, part 1 of 2 (TASK-193, F-52; data model 2.5d; D-91) against the TEST database, with TMDB replaced by
// a stubbed fetch that counts its calls: the offer in the add's answer (POST /api/watch/titles), accepting it
// (POST /api/watch/franchises { fromTitle }: *Join*, or *Create* with every film of the TMDB collection in release
// order), franchises made by hand holding films and shows together, nesting one level, a franchise's titles in
// release and story order, each write's undo, and franchise_progress counting a fully watched show as watched.
// The franchise page and the offer on screen are TASK-194's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";
import COLLECTION from "./fixtures/tmdb-collection-illustrative.json";
import MOVIE from "./fixtures/tmdb-movie.json";
import TV from "./fixtures/tmdb-tv-two-seasons.json";

const USER = "test-user";
const KEY = "tmdb-test-key-3e7b05a9";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let addApi: typeof import("../src/app/api/watch/titles/route");
let franchiseApi: typeof import("../src/app/api/watch/franchises/route");
let oneApi: typeof import("../src/app/api/watch/franchises/[id]/route");
let appSql: { end: () => Promise<void> };

/** The collection's other two films, as /movie/{id} answers them. */
const PREQUEL = { ...MOVIE, id: 999100, title: "Illustrative Prequel", release_date: "2019-01-10", imdb_id: null };
const SEQUEL = { ...MOVIE, id: 999101, title: "Illustrative Two", release_date: "2024-05-01", imdb_id: null };
/** A film in no collection. */
const LONE = { ...MOVIE, id: 999200, title: "A Lone Film", belongs_to_collection: null, imdb_id: null };

let calls: URL[];
let answers: Record<string, unknown>;

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  addApi = await import("../src/app/api/watch/titles/route");
  franchiseApi = await import("../src/app/api/watch/franchises/route");
  oneApi = await import("../src/app/api/watch/franchises/[id]/route");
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
    [`movie/${MOVIE.id}`]: MOVIE, [`movie/${PREQUEL.id}`]: PREQUEL, [`movie/${SEQUEL.id}`]: SEQUEL,
    [`movie/${LONE.id}`]: LONE, [`tv/${TV.id}`]: TV, [`collection/${COLLECTION.id}`]: COLLECTION,
  };
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== "https://api.themoviedb.org") throw new Error(`unexpected fetch ${url}`);
    calls.push(url);
    const path = url.pathname.replace(/^\/3\//, "");
    const a = answers[path];
    if (a instanceof Response) return a;
    return path in answers ? Response.json(a) : Response.json({ status_code: 34 }, { status: 404 });
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

type Answer = { status: number; body: Record<string, unknown> };

async function call(fn: (r: Request, ctx: never) => Promise<Response>, method: string, body: unknown, id?: string): Promise<Answer> {
  const req = new Request("http://localhost/api/watch", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = await fn(req, { params: Promise.resolve({ id }) } as never);
  return { status: res.status, body: await res.json() };
}

const add = (body: unknown) => call(addApi.POST as never, "POST", body);
const post = (body: unknown) => call(franchiseApi.POST as never, "POST", body);
const patch = (id: string, body: unknown) => call(oneApi.PATCH as never, "PATCH", body, id);
const undo = (change: unknown) => post({ undo: change });

async function make(name: string, parentId?: string): Promise<string> {
  const a = await post(parentId === undefined ? { name } : { name, parentId });
  expect(a.status).toBe(200);
  return a.body.id as string;
}

/** A franchise's titles in release order: [title, release, chronology]. */
const membersOf = async (id: string) => (await sql`
  SELECT title_id, release_ordinal, chronology_ordinal FROM franchise_titles WHERE franchise_id = ${id}
  ORDER BY release_ordinal`).map((r) => [r.title_id, r.release_ordinal, r.chronology_ordinal]);

const progressOf = async (id: string) => {
  const [row] = await sql`SELECT watched_titles, total_titles FROM franchise_progress WHERE franchise_id = ${id}`;
  return `${row.watched_titles} of ${row.total_titles}`;
};

const counts = async () => (await sql`SELECT
  (SELECT count(*)::int FROM franchises) AS franchises, (SELECT count(*)::int FROM franchise_titles) AS members,
  (SELECT count(*)::int FROM titles WHERE deleted_at IS NULL) AS titles`)[0];

describe("adding a film in a TMDB collection offers to create or join that franchise (AC-1, roadmap Check)", () => {
  it("a film whose collection has no franchise yet: the add's answer offers Create, naming the collection", async () => {
    const a = await add({ kind: "movie", tmdbId: MOVIE.id });
    expect(a.status).toBe(200);
    expect(a.body.offer).toEqual({ kind: "create", collectionId: 999001, name: "Illustrative Collection" });
    expect(a.body).not.toHaveProperty("collection");
    expect(await counts()).toMatchObject({ franchises: 0, members: 0 });
  });

  it("a film whose collection has a franchise it isn't in: the offer is Join, naming that franchise", async () => {
    await sql`INSERT INTO franchises (id, name, tmdb_collection_id) VALUES ('illustrative', 'Illustrative', 999001)`;
    const a = await add({ kind: "movie", tmdbId: MOVIE.id });
    expect(a.body.offer).toEqual({ kind: "join", collectionId: 999001, franchiseId: "illustrative", name: "Illustrative" });
  });

  it("no offer for a film already in its collection's franchise, a film in no collection, or a show", async () => {
    await sql`INSERT INTO franchises (id, name, tmdb_collection_id) VALUES ('illustrative', 'Illustrative', 999001)`;
    await add({ kind: "movie", tmdbId: MOVIE.id });
    await post({ fromTitle: `movie-${MOVIE.id}` });
    expect((await add({ kind: "movie", tmdbId: MOVIE.id })).body.offer).toBeNull();
    expect((await add({ kind: "movie", tmdbId: LONE.id })).body.offer).toBeNull();
    expect((await add({ kind: "tv", tmdbId: TV.id })).body.offer).toBeNull();
  });
});

describe("accepting the offer (AC-3)", () => {
  it("accepting Create makes the franchise with the collection's films in release order, adding the two the Ledger lacked", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    calls = [];
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, franchiseId: "illustrative-collection", name: "Illustrative Collection", joined: false });
    const [f] = await sql`SELECT name, parent_id, tmdb_collection_id, poster_path FROM franchises`;
    expect(f).toEqual({ name: "Illustrative Collection", parent_id: null, tmdb_collection_id: 999001, poster_path: "/illustrative-collection.jpg" });
    // TMDB lists them 2024, 2022, 2019: the franchise holds them by release date, unplaced in story order.
    expect(await membersOf("illustrative-collection")).toEqual([
      ["movie-999100", 1, null], ["movie-545611", 2, null], ["movie-999101", 3, null],
    ]);
    // The two films the Ledger didn't have are added as an add with no status chosen adds them.
    expect(await sql`SELECT t.id, t.name, ts.status FROM titles t JOIN title_status ts ON ts.title_id = t.id
      WHERE t.deleted_at IS NULL ORDER BY t.id`).toEqual([
      { id: "movie-545611", name: "Everything Everywhere All at Once", status: "to_watch" },
      { id: "movie-999100", name: "Illustrative Prequel", status: "to_watch" },
      { id: "movie-999101", name: "Illustrative Two", status: "to_watch" },
    ]);
    expect(calls.map((u) => u.pathname).sort()).toEqual(["/3/collection/999001", "/3/movie/999100", "/3/movie/999101"]);
  });

  it("joining a collection's franchise with a film already in it records no second row", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    await post({ fromTitle: `movie-${MOVIE.id}` });
    const before = await membersOf("illustrative-collection");
    calls = [];
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ franchiseId: "illustrative-collection", joined: true });
    expect((await sql`SELECT count(*)::int AS n FROM franchise_titles WHERE title_id = 'movie-545611'`)[0].n).toBe(1);
    expect(await membersOf("illustrative-collection")).toEqual(before);
    expect(calls).toEqual([]); // a Join asks TMDB nothing
  });

  it("accepting Join adds the film at its place in release order, and its undo takes it out again", async () => {
    await film(sql, "movie-999100", { year: 2019, status: "to_watch" });
    await film(sql, "movie-999101", { year: 2024, status: "to_watch" });
    await sql`INSERT INTO franchises (id, name, tmdb_collection_id) VALUES ('illustrative', 'Illustrative', 999001)`;
    await sql`INSERT INTO franchise_titles VALUES ('illustrative', 'movie-999100', 1, NULL), ('illustrative', 'movie-999101', 2, 1)`;
    await add({ kind: "movie", tmdbId: MOVIE.id });
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    expect(a.body.joined).toBe(true);
    expect(await membersOf("illustrative")).toEqual([["movie-999100", 1, null], ["movie-545611", 2, null], ["movie-999101", 3, 1]]);
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await membersOf("illustrative")).toEqual([["movie-999100", 1, null], ["movie-999101", 2, 1]]);
  });

  it("undoing a Create deletes the franchise and takes out the films it added; the film you added stays", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await counts()).toEqual({ franchises: 0, members: 0, titles: 1 });
    expect(await sql`SELECT id FROM titles WHERE deleted_at IS NOT NULL ORDER BY id`)
      .toEqual([{ id: "movie-999100" }, { id: "movie-999101" }]);
  });

  it("a Create's undo is refused, changing nothing, once a film it added has been watched", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    await sql`UPDATE title_status SET status = 'watched' WHERE title_id = 'movie-999101'`;
    const u = await undo(a.body.change);
    expect(u.status).toBe(409);
    expect(await counts()).toEqual({ franchises: 1, members: 3, titles: 3 });
  });

  it("a TMDB failure on any of the collection's films writes nothing", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    answers[`movie/${SEQUEL.id}`] = new Response("oops", { status: 500 });
    const a = await post({ fromTitle: `movie-${MOVIE.id}` });
    expect(a.status).toBe(502);
    expect(await counts()).toEqual({ franchises: 0, members: 0, titles: 1 });
  });

  it("two accepts of one collection at once: one creates, the other joins, and neither fails", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    const both = await Promise.all([post({ fromTitle: `movie-${MOVIE.id}` }), post({ fromTitle: `movie-${MOVIE.id}` })]);
    expect(both.map((a) => a.status)).toEqual([200, 200]);
    expect(both.map((a) => a.body.joined).sort()).toEqual([false, true]);
    expect(await counts()).toEqual({ franchises: 1, members: 3, titles: 3 });
  });

  it("a Create and an add of a film sharing its cast, at once, both succeed (people locked in one order)", async () => {
    await add({ kind: "movie", tmdbId: MOVIE.id });
    const [accepted, added] = await Promise.all([post({ fromTitle: `movie-${MOVIE.id}` }), add({ kind: "movie", tmdbId: LONE.id })]);
    expect([accepted.status, added.status]).toEqual([200, 200]);
    expect((await sql`SELECT count(*)::int AS n FROM people`)[0].n).toBeGreaterThan(0);
    expect(await counts()).toEqual({ franchises: 1, members: 3, titles: 4 });
  });

  it("a film in no collection is a 400, a missing film a 404, and neither writes", async () => {
    await add({ kind: "movie", tmdbId: LONE.id });
    expect((await post({ fromTitle: `movie-${LONE.id}` })).status).toBe(400);
    expect((await post({ fromTitle: "movie-1" })).status).toBe(404);
    expect(await counts()).toMatchObject({ franchises: 0, members: 0 });
  });
});

describe("a hand-made franchise holds films and shows together (AC-1, roadmap Check)", () => {
  it("accepts both a film and a show", async () => {
    await film(sql, "movie-1", { year: 2016, status: "watched" });
    await show(sql, "tv-2", 2, { year: 2022 });
    const id = await make("Star Saga");
    expect(id).toBe("star-saga");
    expect((await patch(id, { titleId: "movie-1", add: true })).status).toBe(200);
    expect((await patch(id, { titleId: "tv-2", add: true })).status).toBe(200);
    expect(await sql`SELECT t.id, t.kind FROM franchise_titles ft JOIN titles t ON t.id = ft.title_id
      WHERE ft.franchise_id = ${id} ORDER BY ft.release_ordinal`).toEqual([{ id: "movie-1", kind: "movie" }, { id: "tv-2", kind: "tv" }]);
  });

  it("a title is placed by its year among the others; one already there adds no second row; a removed title is a 404", async () => {
    await film(sql, "movie-1", { year: 2010 });
    await film(sql, "movie-2", { year: 2020 });
    await show(sql, "tv-3", 1, { year: 2015 });
    await film(sql, "movie-4", { deleted: true });
    const id = await make("Saga");
    for (const t of ["movie-1", "movie-2", "tv-3", "tv-3"]) await patch(id, { titleId: t, add: true });
    expect(await membersOf(id)).toEqual([["movie-1", 1, null], ["tv-3", 2, null], ["movie-2", 3, null]]);
    expect((await patch(id, { titleId: "movie-4", add: true })).status).toBe(404);
    expect((await patch("no-such", { titleId: "movie-1", add: true })).status).toBe(404);
  });
});

describe("franchise_progress counts a fully-watched show as watched via show_progress (AC-1, AC-4)", () => {
  it("two films and a show, one film watched and every season of the show watched: 2 of 3", async () => {
    await film(sql, "movie-1", { year: 2016, status: "watched", watched: ["2026-01-02"] });
    await film(sql, "movie-2", { year: 2018, status: "to_watch" });
    await show(sql, "tv-3", 2, { year: 2022, tmdbStatus: "Ended" });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-02-01" });
    await season(sql, "tv-3", 2, "watched", { watched: "2026-03-01" });
    const id = await make("Saga");
    for (const t of ["movie-1", "movie-2", "tv-3"]) await patch(id, { titleId: t, add: true });
    expect(await progressOf(id)).toBe("2 of 3");
  });

  it("a show caught up (every season out watched, more coming) counts too; one season of two doesn't", async () => {
    await show(sql, "tv-1", 2, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-1", 1, "watched");
    await season(sql, "tv-1", 2, "watched");
    await show(sql, "tv-2", 2, { tmdbStatus: "Ended" });
    await season(sql, "tv-2", 1, "watched");
    const id = await make("Shows");
    for (const t of ["tv-1", "tv-2"]) await patch(id, { titleId: t, add: true });
    expect(await progressOf(id)).toBe("1 of 2");
  });
});

describe("nesting is one level only (AC-2)", () => {
  it("nesting under a franchise that already has a parent answers 400 and writes nothing", async () => {
    const top = await make("Top");
    const mid = await make("Mid", top);
    const leaf = await make("Leaf");
    const a = await patch(leaf, { parentId: mid });
    expect(a.status).toBe(400);
    expect(String(a.body.error)).toMatch(/one level/);
    expect(await sql`SELECT id, parent_id FROM franchises ORDER BY id`).toEqual([
      { id: "leaf", parent_id: null }, { id: "mid", parent_id: "top" }, { id: "top", parent_id: null },
    ]);
    // Making one under a nested franchise is refused the same way.
    expect((await post({ name: "Deeper", parentId: mid })).status).toBe(400);
    expect((await sql`SELECT count(*)::int AS n FROM franchises`)[0].n).toBe(3);
  });

  it("a franchise with franchises under it can't be nested, nor one under itself; a missing parent is a 404", async () => {
    const top = await make("Top");
    await make("Mid", top);
    const other = await make("Other");
    expect((await patch(top, { parentId: other })).status).toBe(400);
    expect((await patch(other, { parentId: other })).status).toBe(400);
    expect((await patch(other, { parentId: "no-such" })).status).toBe(404);
    expect((await sql`SELECT parent_id FROM franchises WHERE id = ${top}`)[0].parent_id).toBeNull();
  });

  it("nesting one level, its undo, and taking it out again with null", async () => {
    const top = await make("Top");
    const leaf = await make("Leaf");
    const a = await patch(leaf, { parentId: top });
    expect(a.status).toBe(200);
    expect((await sql`SELECT parent_id FROM franchises WHERE id = ${leaf}`)[0].parent_id).toBe(top);
    expect((await undo(a.body.change)).status).toBe(200);
    expect((await sql`SELECT parent_id FROM franchises WHERE id = ${leaf}`)[0].parent_id).toBeNull();
    await patch(leaf, { parentId: top });
    expect((await patch(leaf, { parentId: null })).status).toBe(200);
    expect((await sql`SELECT parent_id FROM franchises WHERE id = ${leaf}`)[0].parent_id).toBeNull();
  });
});

describe("a franchise's titles in release and story order, and each write's undo", () => {
  async function three() {
    for (const [i, t] of ["movie-1", "movie-2", "movie-3"].entries()) await film(sql, t, { year: 2000 + i });
    const id = await make("Saga");
    for (const t of ["movie-1", "movie-2", "movie-3"]) await patch(id, { titleId: t, add: true });
    return id;
  }

  it("moves a title in release order, and the undo puts every title back", async () => {
    const id = await three();
    const a = await patch(id, { titleId: "movie-3", release: 1 });
    expect(await membersOf(id)).toEqual([["movie-3", 1, null], ["movie-1", 2, null], ["movie-2", 3, null]]);
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await membersOf(id)).toEqual([["movie-1", 1, null], ["movie-2", 2, null], ["movie-3", 3, null]]);
    expect((await patch(id, { titleId: "movie-1", release: 4 })).status).toBe(400);
  });

  it("places titles in story order, unplaces one with null, and the rest close up", async () => {
    const id = await three();
    await patch(id, { titleId: "movie-3", chronology: 1 });
    await patch(id, { titleId: "movie-1", chronology: 1 });
    expect(await membersOf(id)).toEqual([["movie-1", 1, 1], ["movie-2", 2, null], ["movie-3", 3, 2]]);
    await patch(id, { titleId: "movie-1", chronology: null });
    expect(await membersOf(id)).toEqual([["movie-1", 1, null], ["movie-2", 2, null], ["movie-3", 3, 1]]);
    expect((await patch(id, { titleId: "movie-2", chronology: 3 })).status).toBe(400);
  });

  it("removing a title closes the gap; its undo puts it back where it was; a title not in it is a 404", async () => {
    const id = await three();
    await patch(id, { titleId: "movie-3", chronology: 1 });
    const a = await patch(id, { titleId: "movie-2", remove: true });
    expect(await membersOf(id)).toEqual([["movie-1", 1, null], ["movie-3", 2, 1]]);
    expect((await undo(a.body.change)).status).toBe(200);
    expect(await membersOf(id)).toEqual([["movie-1", 1, null], ["movie-2", 2, null], ["movie-3", 3, 1]]);
    expect((await patch(id, { titleId: "movie-9", remove: true })).status).toBe(404);
  });

  it("an undo is a 409, changing nothing, once the titles have moved since", async () => {
    const id = await three();
    const a = await patch(id, { titleId: "movie-2", remove: true });
    await patch(id, { titleId: "movie-3", release: 1 });
    const now = await membersOf(id);
    expect((await undo(a.body.change)).status).toBe(409);
    expect(await membersOf(id)).toEqual(now);
  });

  it("rename and a hand-made franchise's undo; a forged undo or a malformed body is a 400", async () => {
    const id = await make("  Saga   One ");
    expect((await sql`SELECT name FROM franchises WHERE id = ${id}`)[0].name).toBe("Saga One");
    const r = await patch(id, { name: "Saga Two" });
    expect((await undo(r.body.change)).status).toBe(200);
    expect((await sql`SELECT name FROM franchises WHERE id = ${id}`)[0].name).toBe("Saga One");
    const created = await post({ name: "Gone" });
    expect((await undo(created.body.change)).status).toBe(200);
    expect((await sql`SELECT id FROM franchises ORDER BY id`)).toEqual([{ id }]);

    expect((await undo({ kind: "members", id, before: [{ titleId: "x", release: 2, chronology: null }], after: [] })).status).toBe(400);
    expect((await undo({ kind: "collection", franchise: { id, name: "x", parentId: null }, collectionId: 1, members: [], adds: [{}] })).status).toBe(400);
    expect((await post({ name: "" })).status).toBe(400);
    expect((await patch(id, { titleId: "movie-1", add: true, remove: true })).status).toBe(400);
    expect((await patch(id, { titleId: "movie-1", release: 0 })).status).toBe(400);
    // A NUL byte, which Postgres text refuses, is a 400 too, never a 500.
    expect((await patch(id, { name: "Saga\u0000" })).status).toBe(400);
    expect((await post({ name: "Saga\u0000" })).status).toBe(400);
    expect((await undo({ kind: "rename", id, before: "a\u0000", after: "Saga One" })).status).toBe(400);
    expect((await sql`SELECT name FROM franchises WHERE id = ${id}`)[0].name).toBe("Saga One");
  });
});
