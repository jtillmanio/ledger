// Task 8.3, part 1 of 5 (TASK-186, F-51; data model 2.5b, 2.17, 2.20; D-67, D-91, D-213) against the
// TEST database: the watch status writes through /api/watch/status and their undos. A film's status is
// its own row; a show's state is derived from its seasons in show_progress, and its own row takes only a
// rating, notes and `dropped`. Every *watched* mark appends a watch_events row; marking something already
// watched, with `rewatch`, appends a rewatch whose rewatch_of is the previous watch and leaves the status row as it is;
// without it, the same mark sent twice, nothing is logged.
// The list, filters and saved views are TASK-187 to TASK-190's; parking is 8.8's (TASK-200).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { today } from "../src/lib/finish-date";
import { testSql, truncateAll } from "./db";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user",
}));

const sql = testSql();
let route: typeof import("../src/app/api/watch/status/route");
let writes: typeof import("../src/db/watch-writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/watch/status/route");
  writes = await import("../src/db/watch-writes");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

async function film(id: string, extra: { deleted?: boolean } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, deleted_at)
    VALUES (${id}, ${Number(id.replace(/\D/g, ""))}, 'movie', ${id}, ${extra.deleted ? sql`now()` : null})`;
}

/** A show with seasons 1…n, each of eight episodes. */
async function show(id: string, seasons: number, extra: { deleted?: boolean } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, tmdb_status, deleted_at)
    VALUES (${id}, ${Number(id.replace(/\D/g, ""))}, 'tv', ${id}, 'Ended', ${extra.deleted ? sql`now()` : null})`;
  for (let n = 1; n <= seasons; n++) {
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES (${`${id}-s${n}`}, ${id}, ${n}, 8)`;
  }
}

type Answer = { status: number; body: Record<string, unknown> };

async function call(method: "POST" | "DELETE", body: unknown): Promise<Answer> {
  const req = new Request("http://localhost/api/watch/status", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = method === "POST" ? await route.POST(req) : await route.DELETE(req);
  return { status: res.status, body: await res.json() };
}

const post = (body: Record<string, unknown>) => call("POST", body);
const undo = (change: unknown) => call("DELETE", { change });

async function ok(body: Record<string, unknown>) {
  const res = await post(body);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.change;
}

const progress = async (id: string) =>
  (await sql`SELECT watched_seasons, next_season, state FROM show_progress WHERE title_id = ${id}`)[0];
// Days as text: the test client would answer a `date` as a Date at UTC midnight.
const titleRows = () => sql`SELECT title_id, kind, status, watched_on::text, rating, notes, parked_on::text
  FROM title_status ORDER BY title_id`;
const seasonRows = () => sql`SELECT season_id, status, started_on::text, watched_on::text, rating, notes
  FROM season_status ORDER BY season_id`;
const events = () => sql`SELECT id, title_id, season_id, watched_on::text, rewatch_of FROM watch_events ORDER BY id`;

/** Nothing in any watch status table: the refused write wrote nothing. */
async function nothingWritten() {
  expect(await titleRows()).toEqual([]);
  expect(await seasonRows()).toEqual([]);
  expect(await events()).toEqual([]);
}

describe("the Check's data clauses (AC-1)", () => {
  it("marking every season watched flips the show's derived state to watched, with nothing in title_status", async () => {
    await show("tv-1", 3);
    for (const n of [1, 2, 3]) await ok({ seasonId: `tv-1-s${n}`, status: "watched", watchedOn: "2026-11-0" + n });
    expect(await progress("tv-1")).toEqual({ watched_seasons: 3, next_season: null, state: "watched" });
    expect(await titleRows()).toEqual([]);
    // Each mark is logged, a season's own event, never the show's.
    expect((await events()).map((e) => [e.title_id, e.season_id, e.watched_on, e.rewatch_of])).toEqual([
      [null, "tv-1-s1", "2026-11-01", null], [null, "tv-1-s2", "2026-11-02", null], [null, "tv-1-s3", "2026-11-03", null],
    ]);
  });

  it("marking one of three seasons watched gives watching with next_season = 2", async () => {
    await show("tv-1", 3);
    await ok({ seasonId: "tv-1-s1", status: "watched" });
    expect(await progress("tv-1")).toEqual({ watched_seasons: 1, next_season: 2, state: "watching" });
    expect(await titleRows()).toEqual([]);
    expect(await seasonRows()).toEqual([
      { season_id: "tv-1-s1", status: "watched", started_on: null, watched_on: today(), rating: null, notes: null },
    ]);
  });

  it("a film with no seasons reports from title_status, written with its kind", async () => {
    await film("movie-1");
    await sql`INSERT INTO franchises (id, name) VALUES ('f-1', 'F')`;
    await sql`INSERT INTO franchise_titles (franchise_id, title_id) VALUES ('f-1', 'movie-1')`;
    await ok({ titleId: "movie-1", status: "watched", watchedOn: "2026-12-01", rating: 4.5 });
    expect(await titleRows()).toEqual([
      { title_id: "movie-1", kind: "movie", status: "watched", watched_on: "2026-12-01", rating: 4.5, notes: null, parked_on: null },
    ]);
    expect(await seasonRows()).toEqual([]);
    expect((await sql`SELECT watched_titles FROM franchise_progress WHERE franchise_id = 'f-1'`)[0].watched_titles).toBe(1);
  });

  it("marking a watched film watched again appends a rewatch of the first and leaves one title_status row as it was", async () => {
    await film("movie-1");
    await ok({ titleId: "movie-1", status: "watched", watchedOn: "2026-10-01" });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true, watchedOn: "2026-12-01" });
    const [first, second] = await events();
    expect(await events()).toHaveLength(2);
    expect(first).toMatchObject({ title_id: "movie-1", watched_on: "2026-10-01", rewatch_of: null });
    expect(second).toMatchObject({ title_id: "movie-1", watched_on: "2026-12-01", rewatch_of: first.id });
    // The status row is as the first watch left it.
    expect(await titleRows()).toEqual([
      { title_id: "movie-1", kind: "movie", status: "watched", watched_on: "2026-10-01", rating: null, notes: null, parked_on: null },
    ]);
  });

  it("links a rewatch to the watch just before its day, books' order: a past day between two, an undated one first", async () => {
    await film("movie-1");
    await ok({ titleId: "movie-1", status: "watched", watchedOn: "2026-10-01" });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true, watchedOn: "2026-12-01" });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true, watchedOn: "2026-11-01" });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true, watchedOn: "2026-11-01" });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true, watchedOn: null });
    const [oct, dec, nov, nov2, undated] = await events();
    expect(dec.rewatch_of).toBe(oct.id);
    expect(nov.rewatch_of).toBe(oct.id);
    expect(nov2.rewatch_of).toBe(nov.id); // two on one day: the later logged follows the earlier
    expect(undated.rewatch_of).toBeNull(); // an undated watch sorts first, before any dated one
  });
});

describe("a show's own row takes only a rating, notes and dropped (AC-2)", () => {
  it("answers 400 for watching, watched or to_watch on a show, and writes nothing", async () => {
    await show("tv-1", 2);
    for (const status of ["watching", "watched", "to_watch"]) {
      const res = await post({ titleId: "tv-1", status });
      expect(res.status, status).toBe(400);
    }
    await nothingWritten();
    expect((await progress("tv-1")).state).toBe("to_watch");
  });

  it("writes dropped, which show_progress reads first, and its undo removes the row it made", async () => {
    await show("tv-1", 2);
    await ok({ seasonId: "tv-1-s1", status: "watched" });
    const change = await ok({ titleId: "tv-1", status: "dropped" });
    expect(await titleRows()).toEqual([
      { title_id: "tv-1", kind: "tv", status: "dropped", watched_on: null, rating: null, notes: null, parked_on: null },
    ]);
    expect((await progress("tv-1")).state).toBe("dropped");

    expect((await undo(change)).status).toBe(200);
    expect(await titleRows()).toEqual([]);
    expect((await progress("tv-1")).state).toBe("watching");
  });

  it("keeps a show's rating and notes with a NULL status, and clearing the drop keeps them", async () => {
    await show("tv-1", 2);
    await ok({ titleId: "tv-1", rating: 5, notes: "Best thing on" });
    await ok({ titleId: "tv-1", status: "dropped" });
    const change = await ok({ titleId: "tv-1", status: null });
    expect(await titleRows()).toEqual([
      { title_id: "tv-1", kind: "tv", status: null, watched_on: null, rating: 5, notes: "Best thing on", parked_on: null },
    ]);
    // Its undo puts the drop back, rating and notes untouched.
    expect((await undo(change)).status).toBe(200);
    expect((await titleRows())[0]).toMatchObject({ status: "dropped", rating: 5, notes: "Best thing on" });
  });
});

describe("the undos (AC-3)", () => {
  it("a season's watched mark undone deletes the event it appended and restores the prior season_status", async () => {
    await show("tv-1", 3);
    await ok({ seasonId: "tv-1-s2", status: "watching", rating: 3.5 });
    const before = await seasonRows();
    expect(before).toEqual([
      { season_id: "tv-1-s2", status: "watching", started_on: today(), watched_on: null, rating: 3.5, notes: null },
    ]);
    const change = await ok({ seasonId: "tv-1-s2", status: "watched", watchedOn: "2026-12-05" });
    expect(await events()).toHaveLength(1);
    expect((await seasonRows())[0]).toMatchObject({ status: "watched", watched_on: "2026-12-05" });

    expect((await undo(change)).status).toBe(200);
    expect(await events()).toEqual([]);
    expect(await seasonRows()).toEqual(before);
  });

  it("a season that had no row loses the row its mark made", async () => {
    await show("tv-1", 1);
    const change = await ok({ seasonId: "tv-1-s1", status: "watched" });
    expect((await undo(change)).status).toBe(200);
    expect(await seasonRows()).toEqual([]);
    expect(await events()).toEqual([]);
  });

  it("a rewatch undone deletes only the rewatch event", async () => {
    await show("tv-1", 1);
    await ok({ seasonId: "tv-1-s1", status: "watched", watchedOn: "2026-09-01" });
    const [first] = await events();
    const rows = await seasonRows();
    const change = await ok({ seasonId: "tv-1-s1", status: "watched", rewatch: true, watchedOn: "2026-12-01" });
    expect((await events())[1]).toMatchObject({ season_id: "tv-1-s1", rewatch_of: first.id });

    expect((await undo(change)).status).toBe(200);
    expect(await events()).toEqual([first]);
    expect(await seasonRows()).toEqual(rows);
  });

  it("refuses an undo with a 409, changing nothing, once the row or the log has moved on", async () => {
    await film("movie-1");
    const watched = await ok({ titleId: "movie-1", status: "watched", watchedOn: "2026-10-01" });
    await ok({ titleId: "movie-1", rating: 4 });
    { const no = await undo(watched); expect([no.status, no.body]).toEqual([409, { error: "This title has changed since." }]); }

    const rated = await ok({ titleId: "movie-1", rating: 3 });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true }); // a rewatch: the row stays, the log moves on
    expect((await undo(rated)).status).toBe(200); // the rating's undo still applies: it appended nothing
    const rewatch = await ok({ titleId: "movie-1", status: "watched", rewatch: true });
    await ok({ titleId: "movie-1", status: "watched", rewatch: true });
    const logged = await events();
    { const no = await undo(rewatch); expect([no.status, no.body]).toEqual([409, { error: "This title has changed since." }]); }
    expect(await events()).toEqual(logged);
  });
});

describe("refused writes (AC-4)", () => {
  it("answers 400 for a rating outside 0.5 to 5 in half steps, and writes nothing", async () => {
    await film("movie-1");
    for (const rating of [0, 5.5, 4.3, -1, "4", true]) {
      const res = await post({ titleId: "movie-1", status: "watched", rating });
      expect(res.status, String(rating)).toBe(400);
    }
    await nothingWritten();
  });

  it("takes 0.5 and 5, and null clears a rating", async () => {
    await film("movie-1");
    await ok({ titleId: "movie-1", rating: 0.5 });
    expect((await titleRows())[0]).toMatchObject({ status: "to_watch", rating: 0.5 });
    await ok({ titleId: "movie-1", rating: 5 });
    expect((await titleRows())[0].rating).toBe(5);
    await ok({ titleId: "movie-1", rating: null });
    expect((await titleRows())[0].rating).toBeNull();
  });

  it("answers 404 for a soft-deleted or missing title, a missing season, or a soft-deleted show's season, and writes nothing", async () => {
    await film("movie-1", { deleted: true });
    await show("tv-2", 1, { deleted: true });
    for (const body of [
      { titleId: "movie-1", status: "watched" },
      { titleId: "movie-99", status: "watched" },
      { seasonId: "tv-9-s1", status: "watched" },
      { seasonId: "tv-2-s1", status: "watched" },
      { titleId: "tv-2", status: "dropped" },
    ]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(404);
    }
    await nothingWritten();
  });

  it("answers 400 for a malformed write: a status the kind doesn't take, a future or stray date, two targets, nothing to write", async () => {
    await film("movie-1");
    await show("tv-1", 1);
    for (const body of [
      { seasonId: "tv-1-s1", status: "parked" },
      { titleId: "movie-1", status: null },
      { titleId: "movie-1", status: "caught_up" },
      { seasonId: "tv-1-s1", status: "dropped" },
      { titleId: "movie-1", status: "watched", watchedOn: "2999-01-01" },
      { titleId: "movie-1", status: "watched", watchedOn: "2026-02-30" },
      { titleId: "movie-1", status: "watching", watchedOn: "2026-12-01" },
      { titleId: "movie-1", status: "watching", rewatch: true },
      { titleId: "movie-1", status: "watched", rewatch: "yes" },
      { titleId: "movie-1", seasonId: "tv-1-s1", status: "watched" },
      { titleId: "movie-1" },
      { titleId: "movie-1", notes: 7 },
    ]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    await nothingWritten();
  });

  it("the write itself refuses tomorrow as a watch day, by the Eastern calendar, and writes nothing", async () => {
    await film("movie-1");
    // 9:30 pm on 30 November in New York; already 1 December in UTC. The route has its own check in front of this one.
    const now = new Date("2026-12-01T02:30:00Z");
    await expect(writes.saveWatchStatus({ target: { titleId: "movie-1" }, status: "watched", watchedOn: "2026-12-01" }, now))
      .rejects.toThrow(writes.RefusedWatch);
    await nothingWritten();
  });

  it("answers 400 for an undo that isn't a write's answer, a parked row with no day among them", async () => {
    await film("movie-1");
    const real = await ok({ titleId: "movie-1", status: "watching" }) as Record<string, unknown>;
    const parkedNoDay = { status: "parked", watchedOn: null, startedOn: null, rating: null, notes: null, parkedOn: null };
    for (const change of [
      null, {},
      { target: { titleId: "movie-1" }, kind: "movie", prior: null, after: { status: "nope" }, appended: null },
      { ...real, prior: parkedNoDay },
      { ...real, kind: "season" },
    ]) {
      expect((await undo(change)).status, JSON.stringify(change)).toBe(400);
    }
    expect((await titleRows())[0].status).toBe("watching");
  });
});

describe("a season's start and an unknown day", () => {
  it("stamps started_on with today on entering watching, keeps it while watching, and takes an unknown watch day as NULL", async () => {
    await show("tv-1", 1);
    await ok({ seasonId: "tv-1-s1", status: "watching" });
    await sql`UPDATE season_status SET started_on = '2026-11-20'`;
    await ok({ seasonId: "tv-1-s1", status: "watching" });
    expect((await seasonRows())[0].started_on).toBe("2026-11-20");
    await ok({ seasonId: "tv-1-s1", status: "watched", watchedOn: null });
    expect((await seasonRows())[0]).toMatchObject({ status: "watched", started_on: "2026-11-20", watched_on: null });
    expect((await events())[0].watched_on).toBeNull();
  });

  it("clears a film's parked_on when its status changes, and the undo puts it back", async () => {
    await film("movie-1");
    await sql`INSERT INTO title_status (title_id, kind, status, parked_on) VALUES ('movie-1', 'movie', 'parked', '2026-11-01')`;
    const change = await ok({ titleId: "movie-1", status: "watching" });
    expect((await titleRows())[0]).toMatchObject({ status: "watching", parked_on: null });
    expect((await undo(change)).status).toBe(200);
    expect((await titleRows())[0]).toMatchObject({ status: "parked", parked_on: "2026-11-01" });
  });
});
