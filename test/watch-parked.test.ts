// Task 8.8, part 3 of 3 (TASK-200, F-66; D-105, D-182, D-213) against the TEST database: parking a film or a
// show. *Park* is a `title_status.status` of `parked` with `parked_on` the Eastern day (D-213 (1)), offered to a
// film to watch or being watched and to a show whose state is `to_watch` or `watching`, never a season. A parked
// title is on none of the status tabs and in neither Up next (the tab's or the dashboard's), and its Undo puts
// it back where it was. It comes back in /parked's *Watch* group (`parkedTitles`), longest parked first, where
// *To watch* puts it back on your list and *Off the watchlist* removes it (a soft delete, its history kept),
// each with an Undo. The one parked review counts every medium: a parked show alone makes it due.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { today } from "../src/lib/finish-date";
import { parkedReviewLine } from "../src/lib/inbox";
import { titleParkable } from "../src/lib/parked";
import { testSql, truncateAll } from "./db";
import { daysBefore, film, season, show } from "./watch-fixtures";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let status: typeof import("../src/app/api/watch/status/route");
let parked: typeof import("../src/app/api/parked/watch/route");
let w: typeof import("../src/db/watch-queries");
let ww: typeof import("../src/db/watch-writes");
let q: typeof import("../src/db/shared-queries");
let writes: typeof import("../src/db/settings-writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  status = await import("../src/app/api/watch/status/route");
  parked = await import("../src/app/api/parked/watch/route");
  w = await import("../src/db/watch-queries");
  ww = await import("../src/db/watch-writes");
  q = await import("../src/db/shared-queries");
  writes = await import("../src/db/settings-writes");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

type Answer = { status: number; body: Record<string, unknown> };

async function call(route: { POST: (r: Request) => Promise<Response>; DELETE: (r: Request) => Promise<Response> },
  method: "POST" | "DELETE", body: unknown): Promise<Answer> {
  const req = new Request("http://localhost/api", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = method === "POST" ? await route.POST(req) : await route.DELETE(req);
  return { status: res.status, body: await res.json() };
}

/** A status write through /api/watch/status; its change, which the Undo sends back. */
async function write(body: Record<string, unknown>) {
  const res = await call(status, "POST", body);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.change;
}
const undo = async (change: unknown) => expect((await call(status, "DELETE", { change })).status).toBe(200);

const DAY = today();
const tabNext = async () => (await w.watchStatusNext()).rows.map((r) => r.id);
const dashNext = async () => (await w.watchUpNext({}, 10, DAY)).rows.map((r) => r.id);
const row = async (id: string) =>
  (await sql`SELECT status, parked_on::text FROM title_status WHERE title_id = ${id}`)[0] ?? null;

/** Three films to watch, added on three days: Up next reads them oldest first. */
async function threeFilms() {
  await film(sql, "movie-1", { added: daysBefore(DAY, 30) });
  await film(sql, "movie-2", { added: daysBefore(DAY, 20), status: "to_watch" });
  await film(sql, "movie-3", { added: daysBefore(DAY, 10) });
}

describe("Park (AC-2)", () => {
  it("parking a to_watch film takes it off Up next on /watch/status and the dashboard; its Undo puts it back in the same place", async () => {
    await threeFilms();
    expect(await tabNext()).toEqual(["movie-1", "movie-2", "movie-3"]);
    expect(await dashNext()).toEqual(["movie-1", "movie-2", "movie-3"]);

    const change = await write({ titleId: "movie-2", status: "parked" });
    expect(await row("movie-2")).toEqual({ status: "parked", parked_on: DAY });
    expect(await tabNext()).toEqual(["movie-1", "movie-3"]);
    expect(await dashNext()).toEqual(["movie-1", "movie-3"]);

    await undo(change);
    expect(await row("movie-2")).toEqual({ status: "to_watch", parked_on: null });
    expect(await tabNext()).toEqual(["movie-1", "movie-2", "movie-3"]);
    expect(await dashNext()).toEqual(["movie-1", "movie-2", "movie-3"]);
  });

  it("parks a film with no status row (it reads to_watch), and its Undo takes the row away again", async () => {
    await film(sql, "movie-1");
    const change = await write({ titleId: "movie-1", status: "parked" });
    expect(await row("movie-1")).toEqual({ status: "parked", parked_on: DAY });
    await undo(change);
    expect(await row("movie-1")).toBeNull();
  });

  it("parks a film being watched: it leaves In flight's Films", async () => {
    await film(sql, "movie-1", { status: "watching" });
    expect((await w.watchInFlight()).films.map((f) => f.id)).toEqual(["movie-1"]);
    await write({ titleId: "movie-1", status: "parked" });
    expect((await w.watchInFlight()).films).toEqual([]);
  });

  it("parks a show not started or mid-way: it leaves Up next and In flight, and clearing it puts each back", async () => {
    await show(sql, "tv-1", 3, { added: daysBefore(DAY, 9) });
    await show(sql, "tv-2", 3, { added: daysBefore(DAY, 8) });
    await season(sql, "tv-2", 1, "watched", { watched: daysBefore(DAY, 2) });
    expect(await tabNext()).toEqual(["tv-1"]);
    expect((await w.watchInFlight()).watching.map((s) => s.id)).toEqual(["tv-2"]);

    await write({ titleId: "tv-1", status: "parked" });
    await write({ titleId: "tv-2", status: "parked" });
    expect(await row("tv-2")).toEqual({ status: "parked", parked_on: DAY });
    expect(await tabNext()).toEqual([]);
    expect(await dashNext()).toEqual([]);
    expect((await w.watchInFlight()).watching).toEqual([]);
    expect((await w.watchDone()).done.map((d) => d.id)).toEqual([]);

    await write({ titleId: "tv-1", status: null });
    await write({ titleId: "tv-2", status: null });
    expect(await row("tv-2")).toEqual({ status: null, parked_on: null });
    expect(await tabNext()).toEqual(["tv-1"]);
    expect((await w.watchInFlight()).watching.map((s) => s.id)).toEqual(["tv-2"]);
  });

  it("refuses to park a film watched or dropped, a show watched, caught up or with no season, or a season", async () => {
    await film(sql, "movie-1", { status: "watched" });
    await film(sql, "movie-2", { status: "dropped" });
    await show(sql, "tv-1", 1, { tmdbStatus: "Ended" });
    await season(sql, "tv-1", 1, "watched");
    await show(sql, "tv-2", 1, { tmdbStatus: "Returning Series" });
    await season(sql, "tv-2", 1, "watched");
    await show(sql, "tv-3", 0);
    await show(sql, "tv-4", 2);
    // Each title is refused by the park rule itself (its message), not by "parked" being no status at all.
    for (const titleId of ["movie-1", "movie-2", "tv-1", "tv-2", "tv-3"]) {
      const res = await call(status, "POST", { titleId, status: "parked" });
      expect(res.status, titleId).toBe(400);
      expect(res.body.error, titleId).toBe("only a film or a show to watch or being watched can be parked");
    }
    const season1 = await call(status, "POST", { seasonId: "tv-4-s1", status: "parked" });
    expect(season1.status).toBe(400);
    expect((await sql`SELECT title_id FROM title_status WHERE status = 'parked'`).length).toBe(0);
    // The refusal is selective: the same show as a whole, to watch, parks.
    await write({ titleId: "tv-4", status: "parked" });
    expect(await row("tv-4")).toEqual({ status: "parked", parked_on: DAY });
  });

  it("the browser's Park offer is the server's rule (titleParkable = TITLE_PARKS_FROM)", () => {
    for (const s of ["to_watch", "watching", "watched", "dropped", "parked", "caught_up", "unknown", null, undefined]) {
      expect(titleParkable(s), String(s)).toBe(ww.TITLE_PARKS_FROM.includes(s as string));
    }
  });
});

describe("the review's Watch group (AC-3)", () => {
  it("lists parked films and shows, the one parked longest first, with what each row says", async () => {
    await film(sql, "movie-1", { name: "Arrival", year: 2016 });
    await show(sql, "tv-1", 3, { name: "Twin Peaks" });
    await season(sql, "tv-1", 1, "watched");
    await show(sql, "tv-2", 5, { name: "The Wire" });
    await film(sql, "movie-2", { name: "Not parked" });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES
      ('movie-1', 'movie', 'parked', ${daysBefore(DAY, 120)}),
      ('tv-1', 'tv', 'parked', ${daysBefore(DAY, 60)}),
      ('tv-2', 'tv', 'parked', ${daysBefore(DAY, 90)})`;
    await film(sql, "movie-9", { name: "Removed", deleted: true });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('movie-9', 'movie', 'parked', ${daysBefore(DAY, 400)})`;

    expect(await w.parkedTitles()).toEqual([
      expect.objectContaining({ id: "movie-1", kind: "movie", name: "Arrival", release_year: 2016, parked_on: daysBefore(DAY, 120), mid_way: false }),
      expect.objectContaining({ id: "tv-2", kind: "tv", name: "The Wire", total_seasons: 5, last_watched: null, mid_way: false }),
      expect.objectContaining({ id: "tv-1", kind: "tv", name: "Twin Peaks", total_seasons: 3, last_watched: 1, mid_way: true }),
    ]);
  });

  it("To watch returns a parked film to Up next in its place, and its Undo parks it again on its day", async () => {
    await threeFilms();
    const parkedOn = daysBefore(DAY, 120);
    await sql`UPDATE title_status SET status = 'parked', parked_on = ${parkedOn} WHERE title_id = 'movie-2'`;
    expect(await tabNext()).toEqual(["movie-1", "movie-3"]);

    const change = await write({ titleId: "movie-2", status: "to_watch" });
    expect(await tabNext()).toEqual(["movie-1", "movie-2", "movie-3"]);
    expect(await dashNext()).toEqual(["movie-1", "movie-2", "movie-3"]);
    expect(await w.parkedTitles()).toEqual([]);

    await undo(change);
    expect(await row("movie-2")).toEqual({ status: "parked", parked_on: parkedOn });
    expect((await w.parkedTitles()).map((t) => t.id)).toEqual(["movie-2"]);
  });

  it("Off the watchlist removes a parked title, keeping its rows and watches; its Undo brings it back parked", async () => {
    await show(sql, "tv-1", 2, { name: "Twin Peaks" });
    await season(sql, "tv-1", 1, "watched", { watched: daysBefore(DAY, 300) });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on, rating) VALUES ('tv-1', 'tv', 'parked', ${daysBefore(DAY, 60)}, 4)`;

    const res = await call(parked, "POST", { titleId: "tv-1" });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await sql`SELECT deleted_at IS NOT NULL AS gone FROM titles WHERE id = 'tv-1'`)[0].gone).toBe(true);
    expect(await sql`SELECT status, rating FROM title_status WHERE title_id = 'tv-1'`).toEqual([{ status: "parked", rating: 4 }]);
    expect((await sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = 'tv-1-s1'`)[0].n).toBe(1);
    expect(await w.parkedTitles()).toEqual([]);
    expect((await q.parkedReview(USER)).watch).toBe(0);

    expect((await call(parked, "DELETE", { change: res.body.change })).status).toBe(200);
    expect((await sql`SELECT deleted_at IS NULL AS live FROM titles WHERE id = 'tv-1'`)[0].live).toBe(true);
    expect((await w.parkedTitles()).map((t) => t.id)).toEqual(["tv-1"]);
    // A second Undo of the same change finds the title live: it changes nothing.
    { const no = await call(parked, "DELETE", { change: res.body.change }); expect([no.status, no.body]).toEqual([409, { error: "This title has changed since." }]); }
  });

  it("an Undo of Off the watchlist refuses once the title was brought back and removed again since, changing nothing", async () => {
    await film(sql, "movie-1", { name: "Arrival" });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('movie-1', 'movie', 'parked', ${daysBefore(DAY, 60)})`;
    const first = await call(parked, "POST", { titleId: "movie-1" });
    expect(first.status).toBe(200);
    // An add brings the title back (writeAdd clears deleted_at); it is taken off the watchlist again.
    await sql`UPDATE titles SET deleted_at = NULL WHERE id = 'movie-1'`;
    const second = await call(parked, "POST", { titleId: "movie-1" });
    expect(second.status).toBe(200);
    const removedAt = (await sql`SELECT deleted_at FROM titles WHERE id = 'movie-1'`)[0].deleted_at;

    { const no = await call(parked, "DELETE", { change: first.body.change }); expect([no.status, no.body]).toEqual([409, { error: "This title has changed since." }]); }
    expect((await sql`SELECT deleted_at FROM titles WHERE id = 'movie-1'`)[0].deleted_at).toEqual(removedAt);
    // The latest remove's own Undo still works.
    expect((await call(parked, "DELETE", { change: second.body.change })).status).toBe(200);
    expect((await sql`SELECT deleted_at FROM titles WHERE id = 'movie-1'`)[0].deleted_at).toBeNull();
  });

  it("Off the watchlist refuses a title that isn't parked (400) and one that is missing or removed (404), writing nothing", async () => {
    await film(sql, "movie-1", { status: "to_watch" });
    await film(sql, "movie-2", { deleted: true });
    expect((await call(parked, "POST", { titleId: "movie-1" })).status).toBe(400);
    expect((await call(parked, "POST", { titleId: "movie-2" })).status).toBe(404);
    expect((await call(parked, "POST", { titleId: "nope" })).status).toBe(404);
    expect((await call(parked, "POST", {})).status).toBe(400);
    expect((await call(parked, "DELETE", { change: { titleId: "movie-1" } })).status).toBe(400);
    expect((await sql`SELECT count(*)::int AS n FROM titles WHERE deleted_at IS NOT NULL`)[0].n).toBe(1);
  });
});

describe("the one review counts watch (AC-4)", () => {
  it("with only a parked show the review is due and counts 1, for the Inbox and the watch dashboard; Done reviewing ends it", async () => {
    await show(sql, "tv-1", 2);
    await write({ titleId: "tv-1", status: "parked" });

    const review = await q.parkedReview(USER);
    expect(review).toMatchObject({ parked: 1, books: 0, watch: 1, due: true });
    expect(parkedReviewLine(review)).toBe("1 parked");

    await writes.markParkedReviewed(USER);
    expect(await q.parkedReview(USER)).toMatchObject({ parked: 1, watch: 1, due: false });
  });

  it("counts books and watch together, and says so across two media", async () => {
    await sql`INSERT INTO books (id, title) VALUES ('b1', 'Alpha'), ('b2', 'Bravo')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES
      (${USER}, 'b1', 'parked', ${daysBefore(DAY, 14)}), (${USER}, 'b2', 'parked', ${daysBefore(DAY, 14)})`;
    await film(sql, "movie-1");
    await write({ titleId: "movie-1", status: "parked" });
    await film(sql, "movie-2", { deleted: true });
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('movie-2', 'movie', 'parked', ${DAY})`;

    const review = await q.parkedReview(USER);
    expect(review).toMatchObject({ parked: 3, books: 2, watch: 1 });
    expect(parkedReviewLine(review)).toBe("3 parked across two media");
  });
});
