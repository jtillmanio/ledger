// Task 9.3, part 1 of 3 (TASK-232, F-55; data model 2.21; D-65, D-67, D-75, D-244, D-248) against the TEST
// database: an album's status, its listens and its track marks through /api/music/status, and their undo.
// Every *listened* appends a listen_events row whose relisten_of is the listen before it, leaves one
// album_status row, and marks the album's unmarked tracks (MR-Q9: a skipped track stays skipped). An undo puts
// back exactly what its write changed, and is a 409 once the album has changed since. The artist page and the
// album sheet are TASK-233's; *Park* is TASK-234's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { easternDay, today } from "../src/lib/finish-date";
import { testSql, truncateAll } from "./db";

/** Who the request is from; null for a cookie the auth check refuses. */
let user: string | null = "test-user";
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => user,
}));

const sql = testSql();
let route: typeof import("../src/app/api/music/status/route");
let writes: typeof import("../src/db/music-writes");
let hideApi: typeof import("../src/app/api/music/not-for-me/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/music/status/route");
  writes = await import("../src/db/music-writes");
  hideApi = await import("../src/app/api/music/not-for-me/route");
  appSql = (await import("../src/db")).sql;
});

const ALBUM = "horizon-sempiternal";
const OTHER = "horizon-amo";

beforeEach(async () => {
  user = "test-user";
  await truncateAll(sql);
  await sql`INSERT INTO artists (id, mbid, name, sort_name) VALUES ('horizon', 'mb-horizon', 'Horizon', 'Horizon')`;
  await sql`INSERT INTO artist_follows (artist_id, state) VALUES ('horizon', 'want')`;
  await sql`INSERT INTO albums (id, mbid, artist_id, title, primary_type, first_release_date) VALUES
    (${ALBUM}, 'mb-1', 'horizon', 'Sempiternal', 'Album', '2013-04-01'),
    (${OTHER}, 'mb-2', 'horizon', 'amo', 'Album', '2019')`;
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

/** Give an album tracks 1…n; their ids, in position order. */
async function tracks(albumId: string, n: number): Promise<number[]> {
  for (let p = 1; p <= n; p++) {
    await sql`INSERT INTO album_tracks (album_id, position, recording_mbid, title) VALUES (${albumId}, ${p}, ${`rec-${albumId}-${p}`}, ${`Track ${p}`})`;
  }
  return (await sql`SELECT id FROM album_tracks WHERE album_id = ${albumId} ORDER BY position`).map((r) => r.id as number);
}

type Answer = { status: number; body: Record<string, unknown> };

async function call(api: { POST: (r: Request) => Promise<Response>; DELETE: (r: Request) => Promise<Response> }, method: "POST" | "DELETE", body: unknown): Promise<Answer> {
  const req = new Request("http://localhost/api/music/status", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = method === "POST" ? await api.POST(req) : await api.DELETE(req);
  return { status: res.status, body: await res.json() };
}

const post = (body: unknown) => call(route, "POST", body);
const undo = (change: unknown) => call(route, "DELETE", { change });

async function ok(body: Record<string, unknown>) {
  const res = await post(body);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.change as Record<string, unknown>;
}

// Days as text: the test client would answer a `date` as a Date at UTC midnight.
const statusRows = () => sql`SELECT album_id, status, rating, notes, parked_on::text FROM album_status ORDER BY album_id`;
const events = () => sql`SELECT id, album_id, listened_on::text, relisten_of FROM listen_events ORDER BY id`;
/** Each track's mark by position: `listened`, `skipped` or null for unmarked. */
const marks = async (albumId: string) => (await sql`
  SELECT ts.status FROM album_tracks t LEFT JOIN album_track_status ts ON ts.track_id = t.id
  WHERE t.album_id = ${albumId} ORDER BY t.position`).map((r) => r.status as string | null);
const progress = async () => (await sql`SELECT listed_albums, listened_albums FROM artist_progress WHERE artist_id = 'horizon'`)[0];
/** Everything a music status write can touch. */
const everything = async () => ({
  rows: [...(await statusRows())], events: [...(await events())],
  marks: [...(await sql`SELECT track_id, status FROM album_track_status ORDER BY track_id`)],
});
const row = (status: string, extra: Record<string, unknown> = {}) =>
  ({ album_id: ALBUM, status, rating: null, notes: null, parked_on: null, ...extra });

describe("an album listened twice (AC-1, the roadmap Check)", () => {
  it("two listens append two events, leave one status row, and artist_progress counts the album once", async () => {
    expect(await progress()).toEqual({ listed_albums: 2, listened_albums: 0 });
    await ok({ albumId: ALBUM, status: "listened" });
    await ok({ albumId: ALBUM, status: "listened" });
    expect(await events()).toHaveLength(2);
    expect(await statusRows()).toEqual([row("listened")]);
    expect(await progress()).toEqual({ listed_albums: 2, listened_albums: 1 });
  });

  it("a status, a rating and notes go together on one row, only the fields sent written", async () => {
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-11-19", rating: 4.5, notes: "the one" });
    expect(await statusRows()).toEqual([row("listened", { rating: 4.5, notes: "the one" })]);
    await ok({ albumId: ALBUM, rating: 5 });
    expect(await statusRows()).toEqual([row("listened", { rating: 5, notes: "the one" })]);
    await ok({ albumId: ALBUM, status: "skipped" });
    expect(await statusRows()).toEqual([row("skipped", { rating: 5, notes: "the one" })]);
    await ok({ albumId: ALBUM, status: "to_listen", rating: null, notes: null });
    expect(await statusRows()).toEqual([row("to_listen")]);
    // Only *listened* logs a listen, and leaving it keeps the log.
    expect((await events()).map((e) => e.listened_on)).toEqual(["2026-11-19"]);
  });

  it("a rating on an album with no row makes one, still to listen", async () => {
    await ok({ albumId: ALBUM, rating: 0.5 });
    expect(await statusRows()).toEqual([row("to_listen", { rating: 0.5 })]);
    expect(await events()).toEqual([]);
  });
});

describe("the listen log (AC-2)", () => {
  it("a relisten names the listen before it; the first names none", async () => {
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-10-01" });
    await ok({ albumId: OTHER, status: "listened", listenedOn: "2026-11-01" });
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-12-01" });
    const [first, other, second] = await events();
    expect(first).toMatchObject({ album_id: ALBUM, listened_on: "2026-10-01", relisten_of: null });
    expect(other).toMatchObject({ album_id: OTHER, relisten_of: null });
    expect(second).toMatchObject({ album_id: ALBUM, listened_on: "2026-12-01", relisten_of: first.id });
  });

  it("links a listen to the one just before its day, an undated one first, as a rewatch does (8.3)", async () => {
    for (const on of ["2026-10-01", "2026-12-01", "2026-11-01", "2026-11-01", null, "2026-12-10"]) {
      await ok({ albumId: ALBUM, status: "listened", listenedOn: on });
    }
    const [oct, dec, nov, nov2, undated, last] = await events();
    expect(dec.relisten_of).toBe(oct.id);
    expect(nov.relisten_of).toBe(oct.id);
    expect(nov2.relisten_of).toBe(nov.id); // two on one day: the later logged follows the earlier
    expect(undated).toMatchObject({ listened_on: null, relisten_of: null });
    expect(last.relisten_of).toBe(dec.id); // the latest by day, though three were logged after it
  });

  it("a listen's day is today, Eastern, when left out", async () => {
    await ok({ albumId: ALBUM, status: "listened" });
    expect((await events())[0].listened_on).toBe(today());
  });

  it("today is the Eastern day in the evening, when UTC is already on the next", async () => {
    // 9:30 pm on 30 November in New York; 1 December in UTC.
    await writes.saveAlbumStatus({ albumId: ALBUM, status: "listened" }, new Date("2026-12-01T02:30:00Z"));
    expect((await events()).map((e) => e.listened_on)).toEqual(["2026-11-30"]);
  });

  it("listened again after going back to To listen is a relisten too", async () => {
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-10-01" });
    await ok({ albumId: ALBUM, status: "to_listen" });
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-12-01" });
    const [first, second] = await events();
    expect(second.relisten_of).toBe(first.id);
    expect(await statusRows()).toEqual([row("listened")]);
  });
});

describe("track marks (AC-3)", () => {
  const L = "listened";
  it("marks tracks 5–11, leaves track 4 skipped, and its undo puts them back and removes the event", async () => {
    const ids = await tracks(ALBUM, 11);
    const others = await tracks(OTHER, 2);
    for (const n of [1, 2, 3]) await ok({ trackId: ids[n - 1], status: "listened" });
    await ok({ trackId: ids[3], status: "skipped" });
    // A track's mark says nothing of the album: no row, no listen.
    expect(await statusRows()).toEqual([]);
    const before = await everything();

    const change = await ok({ albumId: ALBUM, status: "listened" });
    expect(await marks(ALBUM)).toEqual([L, L, L, "skipped", L, L, L, L, L, L, L]);
    expect(await marks(OTHER)).toEqual([null, null]);
    expect(others).toHaveLength(2);
    expect(await events()).toHaveLength(1);

    expect((await undo(change)).status).toBe(200);
    expect(await marks(ALBUM)).toEqual([L, L, L, "skipped", null, null, null, null, null, null, null]);
    expect(await events()).toEqual([]);
    expect(await everything()).toEqual(before);
  });

  it("a relisten marks what is unmarked since, and its undo leaves the first listen and its marks", async () => {
    const ids = await tracks(ALBUM, 3);
    await ok({ albumId: ALBUM, status: "listened", listenedOn: "2026-10-01", rating: 4 });
    await ok({ trackId: ids[1], status: null });
    expect(await marks(ALBUM)).toEqual([L, null, L]);
    const before = await everything();
    const change = await ok({ albumId: ALBUM, status: "listened" });
    expect(await marks(ALBUM)).toEqual([L, L, L]);
    expect((await undo(change)).status).toBe(200);
    expect(await everything()).toEqual(before);
  });

  it("skipped and to listen leave the tracks as they are", async () => {
    const ids = await tracks(ALBUM, 2);
    await ok({ trackId: ids[0], status: "listened" });
    await ok({ albumId: ALBUM, status: "skipped" });
    await ok({ albumId: ALBUM, status: "to_listen" });
    expect(await marks(ALBUM)).toEqual([L, null]);
  });

  it("a track's undo puts back its mark: none, or the one before", async () => {
    const [id] = await tracks(ALBUM, 1);
    const first = await ok({ trackId: id, status: "listened" });
    expect((await undo(first)).status).toBe(200);
    expect(await marks(ALBUM)).toEqual([null]);
    await ok({ trackId: id, status: "listened" });
    const second = await ok({ trackId: id, status: "skipped" });
    expect(await marks(ALBUM)).toEqual(["skipped"]);
    expect((await undo(second)).status).toBe(200);
    expect(await marks(ALBUM)).toEqual([L]);
    const cleared = await ok({ trackId: id, status: null });
    expect(await marks(ALBUM)).toEqual([null]);
    expect((await undo(cleared)).status).toBe(200);
    expect(await marks(ALBUM)).toEqual([L]);
  });
});

describe("refusals write nothing (AC-4)", () => {
  it("answers 401 for a write, a track's mark or an undo with no valid session, changing nothing", async () => {
    const [id] = await tracks(ALBUM, 1);
    const change = await ok({ albumId: ALBUM, status: "listened" });
    const before = await everything();
    user = null;
    expect((await post({ albumId: OTHER, status: "listened" })).status).toBe(401);
    expect((await post({ trackId: id, status: "skipped" })).status).toBe(401);
    expect((await undo(change)).status).toBe(401);
    expect(await everything()).toEqual(before);
  });

  it.each([0, 0.4, 0.75, 5.5, 6, -1, "4", true])("answers 400 for a rating of %j", async (rating) => {
    expect((await post({ albumId: ALBUM, rating })).status).toBe(400);
    expect((await post({ albumId: ALBUM, status: "listened", rating })).status).toBe(400);
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });
  });

  it("takes every half step from 0.5 to 5", async () => {
    for (let r = 0.5; r <= 5; r += 0.5) await ok({ albumId: ALBUM, rating: r });
    expect(await statusRows()).toEqual([row("to_listen", { rating: 5 })]);
  });

  it.each(["watched", "listening", "parked", "not_for_me", "", null, 3])("answers 400 for an album status of %j", async (status) => {
    expect((await post({ albumId: ALBUM, status })).status).toBe(400);
    expect((await post({ albumId: ALBUM, status, rating: 4 })).status).toBe(400);
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });
  });

  it("answers 400 for a day that isn't one, after today, or without listened", async () => {
    const tomorrow = easternDay(new Date(Date.now() + 36 * 3_600_000));
    for (const body of [
      { status: "listened", listenedOn: "2026-02-30" }, { status: "listened", listenedOn: tomorrow },
      { status: "skipped", listenedOn: "2026-11-01" }, { rating: 4, listenedOn: "2026-11-01" },
    ]) expect((await post({ albumId: ALBUM, ...body })).status, JSON.stringify(body)).toBe(400);
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });
  });

  it("answers 400 for a malformed write, and for anything but a mark on a track", async () => {
    const [id] = await tracks(ALBUM, 1);
    for (const body of [
      null, {}, { albumId: ALBUM }, { albumId: "Not A Slug", status: "listened" }, { status: "listened" },
      { albumId: ALBUM, trackId: id, status: "listened" }, { albumId: ALBUM, notes: 7 },
      { trackId: id }, { trackId: String(id), status: "listened" }, { trackId: 0, status: "listened" },
      { trackId: id, status: "to_listen" }, { trackId: id, status: "listened", rating: 4 },
      { trackId: id, status: "listened", listenedOn: "2026-11-01" },
    ]) expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });
  });

  it("answers 404 for an album or a track that isn't there, or is removed, or whose artist is", async () => {
    const [id] = await tracks(ALBUM, 1);
    const gone = async () => {
      expect((await post({ albumId: ALBUM, status: "listened" })).status).toBe(404);
      expect((await post({ trackId: id, status: "listened" })).status).toBe(404);
    };
    expect((await post({ albumId: "no-such-album", status: "listened" })).status).toBe(404);
    expect((await post({ trackId: id + 100, status: "listened" })).status).toBe(404);
    await sql`UPDATE albums SET deleted_at = now() WHERE id = ${ALBUM}`;
    await gone();
    await sql`UPDATE albums SET deleted_at = NULL`;
    await sql`UPDATE artists SET deleted_at = now()`;
    await gone();
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });
  });

  it("an album Not for me takes no status here (9.9 brings one back), though its rating may change", async () => {
    expect((await call(hideApi, "POST", { albumIds: [ALBUM] })).status).toBe(200);
    for (const status of ["to_listen", "listened", "skipped"]) expect((await post({ albumId: ALBUM, status })).status).toBe(400);
    expect(await statusRows()).toEqual([row("not_for_me")]);
    expect(await events()).toEqual([]);
    await ok({ albumId: ALBUM, rating: 2 });
    expect(await statusRows()).toEqual([row("not_for_me", { rating: 2 })]);
  });
});

describe("a parked album (its CHECK; TASK-234 parks one)", () => {
  it("leaves Parked with its day cleared, a rating alone keeps it, and each undo puts the day back", async () => {
    await sql`INSERT INTO album_status (album_id, status, parked_on) VALUES (${ALBUM}, 'parked', '2026-08-01')`;
    const parked = row("parked", { parked_on: "2026-08-01" });
    const rated = await ok({ albumId: ALBUM, rating: 3 });
    expect(await statusRows()).toEqual([{ ...parked, rating: 3 }]);
    expect((await undo(rated)).status).toBe(200);
    const back = await ok({ albumId: ALBUM, status: "to_listen" });
    expect(await statusRows()).toEqual([row("to_listen")]);
    expect((await undo(back)).status).toBe(200);
    expect(await statusRows()).toEqual([parked]);
  });
});

describe("undo (AC-4)", () => {
  it("puts back no row at all, or the row as it was", async () => {
    const first = await ok({ albumId: ALBUM, status: "skipped" });
    expect((await undo(first)).status).toBe(200);
    expect(await everything()).toEqual({ rows: [], events: [], marks: [] });

    await ok({ albumId: ALBUM, status: "to_listen", rating: 3, notes: "later" });
    const before = await everything();
    const change = await ok({ albumId: ALBUM, status: "listened", rating: 5, notes: null });
    expect((await undo(change)).status).toBe(200);
    expect(await everything()).toEqual(before);
  });

  it.each<[string, (ids: number[]) => Record<string, unknown>]>([
    ["another listen", () => ({ albumId: ALBUM, status: "listened" })],
    ["another status", () => ({ albumId: ALBUM, status: "skipped" })],
    ["a rating", () => ({ albumId: ALBUM, rating: 1 })],
    ["notes", () => ({ albumId: ALBUM, notes: "since" })],
    ["a track it marked, unmarked", (ids) => ({ trackId: ids[0], status: null })],
    ["a track it left skipped, listened", (ids) => ({ trackId: ids[1], status: "listened" })],
  ])("answers 409 and changes nothing once the album has had %s since", async (_, later) => {
    const ids = await tracks(ALBUM, 3);
    await ok({ trackId: ids[1], status: "skipped" });
    const change = await ok({ albumId: ALBUM, status: "listened" });
    await ok(later(ids));
    const now = await everything();
    expect((await undo(change)).status).toBe(409);
    expect(await everything()).toEqual(now);
  });

  it("refuses a rating's undo after a relisten, which leaves the row as it was", async () => {
    await ok({ albumId: ALBUM, status: "listened" });
    const rated = await ok({ albumId: ALBUM, rating: 4 });
    await ok({ albumId: ALBUM, status: "listened" });
    const now = await everything();
    expect((await undo(rated)).status).toBe(409);
    expect(await everything()).toEqual(now);
  });

  it("refuses a second undo, one after Not for me, and one on a removed album", async () => {
    const change = await ok({ albumId: ALBUM, status: "to_listen" });
    expect((await call(hideApi, "POST", { albumIds: [ALBUM] })).status).toBe(200);
    expect((await undo(change)).status).toBe(409);
    expect(await statusRows()).toEqual([row("not_for_me")]);

    const other = await ok({ albumId: OTHER, status: "listened" });
    await sql`UPDATE albums SET deleted_at = now() WHERE id = ${OTHER}`;
    expect((await undo(other)).status).toBe(409);
    expect(await events()).toHaveLength(1);
    await sql`UPDATE albums SET deleted_at = NULL`;
    expect((await undo(other)).status).toBe(200);
    expect((await undo(other)).status).toBe(409);
  });

  it("another album's writes don't stop it", async () => {
    const change = await ok({ albumId: ALBUM, status: "listened" });
    await ok({ albumId: OTHER, status: "listened" });
    expect((await undo(change)).status).toBe(200);
    expect((await events()).map((e) => e.album_id)).toEqual([OTHER]);
    expect((await statusRows()).map((r) => r.album_id)).toEqual([OTHER]);
  });

  it("answers 400 for a change no write could have answered", async () => {
    const ids = await tracks(ALBUM, 2);
    const album = await ok({ albumId: ALBUM, status: "listened" });
    const track = await ok({ trackId: ids[0], status: "skipped" });
    const after = album.after as Record<string, unknown>;
    const now = await everything();
    for (const change of [
      undefined, null, {}, { ...album, albumId: "Not A Slug" }, { ...album, kind: "artist" },
      { ...album, prior: { status: "listening", rating: null, notes: null, parkedOn: null } },
      { ...album, prior: { status: "to_listen", rating: 9, notes: null, parkedOn: null } },
      { ...album, prior: { status: "to_listen", rating: null, notes: null, parkedOn: "2026-08-01" } },
      { ...album, prior: { status: "parked", rating: null, notes: null, parkedOn: null } },
      { ...album, appended: 2147483648 }, { ...album, appended: (after.event as number) + 1 },
      { ...album, marked: [99999] }, { ...album, marked: ["1"] },
      { ...album, after: { ...after, row: null } }, { ...album, after: { ...after, listened: [ids[0], ids[0]] } },
      { ...track, trackId: "1" }, { ...track, prior: "parked" }, { ...track, after: null },
    ]) expect((await undo(change)).status, JSON.stringify(change)).toBe(400);
    expect(await everything()).toEqual(now);
  });
});
