// Task 8.3, part 4 of 5 (TASK-189, F-51; D-91): saved views of the watch list, against the TEST database. A
// view stores its name and filters (watch_views) and the titles it holds by hand (watch_view_titles); its
// members are worked out on every read, filter ∪ added − removed (src/db/watch-queries.ts, watchViewRows),
// never stored. The Check's data clauses are here; the screen, the *added* tag drawn and the reload are
// TASK-190's (test/e2e). The writes go through the routes, as the screen will send them.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { CATALOG_TABLES, USER_TABLES } from "../src/db/export-tables";
import { watchFilterHref } from "../src/lib/watch-filters";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user",
}));

const sql = testSql();
type Sql = typeof sql;
let q: typeof import("../src/db/watch-queries");
let views: typeof import("../src/app/api/watch/views/route");
let one: typeof import("../src/app/api/watch/views/[id]/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/watch-queries");
  views = await import("../src/app/api/watch/views/route");
  one = await import("../src/app/api/watch/views/[id]/route");
  appSql = (await import("../src/db")).sql;
});

const DISNEY = "Walt Disney Animation Studios";

// Two Disney Animation films, a Pixar short (no studio Disney's), a film of another studio, and a show Disney
// Animation made: the studio + film view matches the two films only.
beforeEach(async () => {
  await truncateAll(sql);
  await sql`TRUNCATE watch_views CASCADE`;
  await studioFilm("movie-1", "Frozen", [DISNEY]);
  await studioFilm("movie-2", "Encanto", [DISNEY]);
  await studioFilm("movie-3", "Bao", ["Pixar"]);
  await studioFilm("movie-4", "Heat", ["Warner Bros."]);
  await show(sql, "tv-5", 2, { name: "Big City Greens" });
  await sql`UPDATE titles SET studios = ${[DISNEY]}::text[] WHERE id = 'tv-5'`;
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

async function studioFilm(id: string, name: string, studios: string[], opts: { status?: string; watched?: string[] } = {}) {
  await film(sql, id, { name, ...opts });
  await sql`UPDATE titles SET studios = ${studios}::text[] WHERE id = ${id}`;
}

const json = (body: unknown) => JSON.stringify(body);
const post = (body: unknown) => views.POST(new Request("http://test/api/watch/views", { method: "POST", body: json(body) }));
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const patch = (id: string, body: unknown) =>
  one.PATCH(new Request(`http://test/api/watch/views/${id}`, { method: "PATCH", body: json(body) }), at(id));
const del = (id: string) => one.DELETE(new Request(`http://test/api/watch/views/${id}`, { method: "DELETE" }), at(id));

type Change = { kind: string; view?: { id: string } } & Record<string, unknown>;

/** POST a view and answer its id and change; fails the test when it isn't made. */
async function save(name: string, filters?: unknown): Promise<{ id: string; change: Change }> {
  const res = await post(filters === undefined ? { name } : { name, filters });
  expect(res.status).toBe(200);
  const { change } = await res.json();
  return { id: change.view.id, change };
}

/** A PATCH's change; fails the test unless it answers 200. */
async function write(id: string, body: unknown): Promise<Change> {
  const res = await patch(id, body);
  expect(res.status).toBe(200);
  return (await res.json()).change;
}

/** A view's list as the page opens it: the view from `watchViews()`, then its rows; null when there is no such view. */
async function openView(id: string) {
  const view = (await q.watchViews()).find((v) => v.id === id);
  return view ? q.watchViewRows(view) : null;
}
const memberIds = async (id: string) => (await openView(id))!.rows.map((r) => r.id);
const removedIds = async (id: string) => (await openView(id))!.removed.map((r) => r.id);
const handRows = () => sql`SELECT view_id, title_id, kind FROM watch_view_titles ORDER BY view_id, title_id`;
const viewRows = () => sql`SELECT id, name, filters FROM watch_views ORDER BY id`;

describe("the Check: a saved view (AC-1)", () => {
  it("a view saved as studio + film reopens with both filters set and includes a matching film added after it was saved", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    expect(id).toBe("disney-animated");

    const [view] = await q.watchViews();
    expect(view).toEqual({ id, name: "Disney Animated", filters: { kind: "movie", studio: DISNEY } });
    // The link that reopens it, on the list's page (task 8.7), has both filters set.
    expect(watchFilterHref(view.filters)).toBe(`/watch/list?kind=movie&studio=${encodeURIComponent(DISNEY).replace(/%20/g, "+")}`);
    expect(await memberIds(id)).toEqual(["movie-2", "movie-1"]); // Encanto, Frozen: by name

    await studioFilm("movie-6", "Moana", [DISNEY]); // added to the catalog after the view was saved
    expect(await memberIds(id)).toEqual(["movie-2", "movie-1", "movie-6"]);
    // The view stored no title: the new film joined through the filters alone.
    expect(await handRows()).toEqual([]);
  });

  it("deleting the view changes no title", async () => {
    await studioFilm("movie-7", "Wish", [DISNEY], { status: "watched", watched: ["2026-03-01"] });
    await season(sql, "tv-5", 1, "watched", { watched: "2026-02-01" });
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(id, { titleId: "movie-3", add: true });
    await write(id, { titleId: "movie-1", remove: true });
    const snapshot = () => Promise.all([
      sql`SELECT * FROM titles ORDER BY id`, sql`SELECT * FROM title_status ORDER BY title_id`,
      sql`SELECT * FROM season_status ORDER BY season_id`, sql`SELECT * FROM watch_events ORDER BY id`,
    ]);
    const before = await snapshot();

    const res = await del(id);
    expect(res.status).toBe(200);
    expect(await snapshot()).toEqual(before);
    expect(await viewRows()).toEqual([]);
    expect(await handRows()).toEqual([]);
    expect(await openView(id)).toBeNull();
    // Every title is still on the list, the removed one included.
    expect((await q.watchList()).map((r) => r.id)).toEqual(["movie-3", "tv-5", "movie-2", "movie-1", "movie-4", "movie-7"]);
  });

  it("a film added to the view by hand is a member, tagged added, though no filter matches it", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(id, { titleId: "movie-3", add: true }); // Bao: Pixar's

    const list = (await openView(id))!;
    expect(list.rows.map((r) => [r.id, r.added])).toEqual([["movie-3", true], ["movie-2", false], ["movie-1", false]]);
    // The list itself is as it was: the view's rows are its own.
    expect((await q.watchList({ kind: "movie", studio: DISNEY })).map((r) => r.id)).toEqual(["movie-2", "movie-1"]);
  });

  it("a matching film removed from the view is absent there, still on the unfiltered list, and Put back restores it", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(id, { titleId: "movie-1", remove: true });

    expect(await memberIds(id)).toEqual(["movie-2"]);
    expect(await removedIds(id)).toEqual(["movie-1"]); // under *Removed · 1*
    expect((await q.watchList()).map((r) => r.id)).toContain("movie-1");

    await write(id, { titleId: "movie-1", putBack: true });
    const list = (await openView(id))!;
    expect(list.rows.map((r) => [r.id, r.added])).toEqual([["movie-2", false], ["movie-1", false]]);
    expect(list.removed).toEqual([]);
    expect(await handRows()).toEqual([]);
  });

  it("a view with no filters holds exactly its additions", async () => {
    const { id } = await save("Hand-picked");
    expect((await q.watchViews())[0].filters).toEqual({});
    expect(await memberIds(id)).toEqual([]);

    await write(id, { titleId: "movie-4", add: true });
    await write(id, { titleId: "tv-5", add: true });
    const list = (await openView(id))!;
    expect(list.rows.map((r) => [r.id, r.added])).toEqual([["tv-5", true], ["movie-4", true]]);
    expect(list.removed).toEqual([]);

    // Removing one leaves exactly the other.
    await write(id, { titleId: "movie-4", remove: true });
    expect(await memberIds(id)).toEqual(["tv-5"]);
    expect(await removedIds(id)).toEqual([]);
  });

  it("filters are stored as the list's parser leaves them: unknown values dropped, never an error", async () => {
    const { id } = await save("Odd", { kind: "book", studio: DISNEY, length: "over-3h", genres: ["Animation", 7], extra: 1 });
    expect((await q.watchViews())[0].filters).toEqual({ studio: DISNEY, genres: ["Animation"] });
    expect(await viewRows()).toEqual([{ id, name: "Odd", filters: { studio: DISNEY, genres: ["Animation"] } }]);
  });
});

describe("storage (AC-2)", () => {
  it("neither table carries a user_id, and both are exported with the catalog", async () => {
    const cols = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('watch_views', 'watch_view_titles') ORDER BY table_name, ordinal_position`;
    expect(cols.map((c) => `${c.table_name}.${c.column_name}`)).toEqual([
      "watch_view_titles.view_id", "watch_view_titles.title_id", "watch_view_titles.kind",
      "watch_views.id", "watch_views.name", "watch_views.filters",
    ]);
    expect(CATALOG_TABLES).toContain("watch_views");
    expect(CATALOG_TABLES).toContain("watch_view_titles");
    expect(USER_TABLES as readonly string[]).not.toContain("watch_views");
  });

  it("a title soft-deleted after it was added by hand is a member of no view", async () => {
    const hand = await save("Hand-picked");
    const disney = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(hand.id, { titleId: "movie-4", add: true });
    await write(disney.id, { titleId: "movie-4", add: true });
    await write(disney.id, { titleId: "movie-1", remove: true });

    await sql`UPDATE titles SET deleted_at = now() WHERE id IN ('movie-4', 'movie-1')`;
    expect(await memberIds(hand.id)).toEqual([]);
    expect(await memberIds(disney.id)).toEqual(["movie-2"]);
    expect(await removedIds(disney.id)).toEqual([]);
    // And a removed title takes no write: 404, nothing written.
    const res = await patch(hand.id, { titleId: "movie-1", add: true });
    expect(res.status).toBe(404);
    expect((await handRows()).filter((r) => r.view_id === hand.id).map((r) => r.title_id)).toEqual(["movie-4"]);
  });
});

describe("a name in use (AC-3)", () => {
  it("renaming a view to a name another view has, case and spacing aside, is a 409 and writes nothing", async () => {
    await save("Disney Animated", { kind: "movie", studio: DISNEY });
    const nolan = await save("Nolan");
    const before = await viewRows();

    const res = await patch(nolan.id, { name: "  disney   ANIMATED " });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("You already have a view called Disney Animated.");
    expect(await viewRows()).toEqual(before);

    // Making one with that name is refused the same way.
    const made = await post({ name: "DISNEY animated" });
    expect(made.status).toBe(409);
    expect(await viewRows()).toEqual(before);

    // A view may take its own name back in another case; its id stays.
    const own = await patch(nolan.id, { name: "NOLAN" });
    expect(own.status).toBe(200);
    expect((await viewRows()).map((r) => [r.id, r.name])).toEqual([["disney-animated", "Disney Animated"], ["nolan", "NOLAN"]]);
  });
});

describe("adding a title the filters match (AC-4)", () => {
  it("carries no added tag, and removing it later hides it", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(id, { titleId: "movie-1", add: true });
    expect((await openView(id))!.rows.map((r) => [r.id, r.added])).toEqual([["movie-2", false], ["movie-1", false]]);

    await write(id, { titleId: "movie-1", remove: true });
    expect(await memberIds(id)).toEqual(["movie-2"]);
    expect(await removedIds(id)).toEqual(["movie-1"]);
    expect(await handRows()).toEqual([{ view_id: id, title_id: "movie-1", kind: "removed" }]);
  });
});

describe("undo", () => {
  const undo = (change: unknown) => post({ undo: change });

  it("a new view goes, while it holds nothing by hand", async () => {
    const a = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    expect((await undo(a.change)).status).toBe(200);
    expect(await viewRows()).toEqual([]);

    const b = await save("Nolan");
    await write(b.id, { titleId: "movie-4", add: true });
    expect((await undo(b.change)).status).toBe(409);
    expect((await viewRows()).map((r) => r.id)).toEqual(["nolan"]);
  });

  it("a rename goes back, unless it has been renamed since", async () => {
    const { id } = await save("Disney Animated");
    const renamed = await write(id, { name: "Disney" });
    expect((await undo(renamed)).status).toBe(200);
    expect((await viewRows())[0].name).toBe("Disney Animated");

    const again = await write(id, { name: "Disney" });
    await write(id, { name: "Mouse House" });
    expect((await undo(again)).status).toBe(409);
    expect((await viewRows())[0].name).toBe("Mouse House");
  });

  it("a deleted view comes back with its filters and its hand rows, unless its name is taken since", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    await write(id, { titleId: "movie-3", add: true });
    await write(id, { titleId: "movie-1", remove: true });
    const views0 = await viewRows();
    const hands0 = await handRows();

    const deleted = (await (await del(id)).json()).change;
    expect((await undo(deleted)).status).toBe(200);
    expect(await viewRows()).toEqual(views0);
    expect(await handRows()).toEqual(hands0);

    const again = (await (await del(id)).json()).change;
    await save("disney animated");
    expect((await undo(again)).status).toBe(409);
    expect((await viewRows()).map((r) => r.name)).toEqual(["disney animated"]);
  });

  it("a title's row goes back as it was, unless it has changed since", async () => {
    const { id } = await save("Disney Animated", { kind: "movie", studio: DISNEY });
    const added = await write(id, { titleId: "movie-3", add: true });
    expect(added).toMatchObject({ before: null, after: "added" });
    expect((await undo(added)).status).toBe(200);
    expect(await handRows()).toEqual([]);

    const removed = await write(id, { titleId: "movie-1", remove: true });
    const putBack = await write(id, { titleId: "movie-1", putBack: true });
    expect((await undo(putBack)).status).toBe(200);
    expect(await removedIds(id)).toEqual(["movie-1"]);
    await write(id, { titleId: "movie-1", add: true }); // moved on since `removed`
    expect((await undo(removed)).status).toBe(409);
    expect(await handRows()).toEqual([{ view_id: id, title_id: "movie-1", kind: "added" }]);
  });
});

describe("locks", () => {
  /** Until some lock on watch_views is waiting: the write under test has reached its lock. Asked on the open
   * transaction's connection, since the test pool has one. */
  async function untilWaiting(tx: Sql) {
    for (let i = 0; i < 200; i++) {
      const [w] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
        WHERE c.relname = 'watch_views' AND NOT l.granted`;
      if (w.n > 0) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error("the write never waited on watch_views");
  }

  it("a delete waits behind a name write's table lock instead of deadlocking with it", async () => {
    const { id } = await save("Disney Animated");
    let deleting: Promise<Response> | undefined;
    // A rename's order, held open here: the table lock, then the view's row.
    await sql.begin(async (tx) => {
      await tx`LOCK TABLE watch_views IN SHARE ROW EXCLUSIVE MODE`;
      deleting = del(id);
      await untilWaiting(tx as unknown as Sql);
      await tx`SELECT id FROM watch_views WHERE id = ${id} FOR UPDATE`;
    });
    expect((await deleting!).status).toBe(200);
    expect(await viewRows()).toEqual([]);
  });
});

describe("the routes refuse what they can't do, writing nothing", () => {
  it("400 for a malformed body, 404 for no such view", async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ name: "   " })).status).toBe(400);
    expect((await post({ name: "x".repeat(301) })).status).toBe(400);
    expect((await post({ name: "A", filters: [] })).status).toBe(400);
    expect((await post({ name: "A", extra: 1 })).status).toBe(400);
    expect((await post({ undo: { kind: "title", id: "v" } })).status).toBe(400);
    expect(await viewRows()).toEqual([]);

    const { id } = await save("Disney Animated");
    expect((await patch(id, {})).status).toBe(400);
    expect((await patch(id, { titleId: "movie-1", add: true, remove: true })).status).toBe(400);
    expect((await patch(id, { titleId: "movie-1", add: false })).status).toBe(400);
    expect((await patch("nope", { titleId: "movie-1", add: true })).status).toBe(404);
    expect((await patch(id, { titleId: "movie-404", add: true })).status).toBe(404);
    expect((await patch("nope", { name: "B" })).status).toBe(404);
    expect((await del("nope")).status).toBe(404);
    expect(await handRows()).toEqual([]);
  });
});
