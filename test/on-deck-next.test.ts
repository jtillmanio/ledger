// Task 5.36, part 1 of 2 (TASK-215, D-218, F-68) against the TEST database: finishing a series book in the
// app from Reading or Listening puts the next unread book of the narrowest subseries or series it follows
// `reading` at the end of On deck, in the finish's transaction, when nobody has placed that book (To read at
// Someday, Unlisted or no status row; an Unlisted or status-less book becomes To read). The finish's Undo
// takes it back off; so does the take-back (`/api/plan/decked`, the toast chip's write, TASK-216), which
// leaves the follow and has its own undo. The finish's follows are test/follows.test.ts; On deck's order is
// test/on-deck-rank.test.ts.
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** Read before beforeAll points DATABASE_URL at it (the guard refuses the two being one after that): the lock-order
 * tests' second connection. */
const TEST_URL = requireTestUrl();
const secondConnection = () => postgres(TEST_URL, { max: 1, prepare: false, onnotice: () => {} });

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let w: typeof import("../src/db/book-read-writes")
  & typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-writes");
let book: typeof import("../src/app/api/progress/book/route");
let decked: typeof import("../src/app/api/plan/decked/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-read-writes")),
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  book = await import("../src/app/api/progress/book/route");
  decked = await import("../src/app/api/plan/decked/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// Mistborn, four books: 1 read, 2 Reading, 3 and 4 To read at Someday, nothing followed. Two other books
// are On deck already (x, y). Titles run against positions, so title order is never position order.
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('sanderson', 'Brandon Sanderson')`;
  await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES ('mistborn', 'Mistborn', 'sanderson', 4)`;
  await sql`
    INSERT INTO books (id, title, author_id, series_id, series_position) VALUES
      ('mb1', 'The Final Empire', 'sanderson', 'mistborn', 1),
      ('mb2', 'The Well of Ascension', 'sanderson', 'mistborn', 2),
      ('mb3', 'The Alloy of Law', 'sanderson', 'mistborn', 3),
      ('mb4', 'Shadows of Self', 'sanderson', 'mistborn', 4),
      ('x', 'Xi', NULL, NULL, NULL),
      ('y', 'Ypsilon', NULL, NULL, NULL)`;
  await sql`
    INSERT INTO book_status (user_id, book_id, status) VALUES
      (${USER}, 'mb1', 'read'), (${USER}, 'mb3', 'to_read'), (${USER}, 'mb4', 'to_read'),
      (${USER}, 'x', 'to_read'), (${USER}, 'y', 'to_read')`;
  await w.placeInPlan(USER, "x", "on_deck");
  await w.placeInPlan(USER, "y", "on_deck");
  await setStatus("mb2", "reading");
});

/** On deck's books in order, as `id:ordinal`. */
const deck = async () => (await sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = 'on_deck'
                                    ORDER BY ordinal, book_id`).map((r) => `${r.book_id}:${r.ordinal}`);
/** Every plan row, as `period:id@ordinal`. */
const planRows = async () => (await sql<{ r: string }[]>`
  SELECT period || ':' || book_id || '@' || COALESCE(ordinal::text, '-') AS r
  FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`).map((x) => x.r);
/** A book's status, `none` with no row. */
const statusOf = async (id: string) =>
  (await sql`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${id}`)[0]?.status ?? "none";
/** Every follow row of the three kinds a finish follows, as `kind:id:state`. */
const follows = async () => (await sql`
  SELECT 'series:' || series_id || ':' || state AS r FROM series_follows
  UNION ALL SELECT 'subseries:' || subseries_id || ':' || state FROM subseries_follows
  UNION ALL SELECT 'universe:' || universe_id || ':' || state FROM universe_follows
  ORDER BY 1`).map((x) => x.r);

const req = (url: string, method: string, body: unknown) =>
  new Request(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function setStatus(id: string, status: string, extra: Record<string, unknown> = {}) {
  const res = await book.POST(req("http://test/api/progress/book", "POST", {
    bookId: id, status, ...(status === "read" && { finish: { mode: "today" } }), ...extra,
  }));
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
  return res.json();
}
/** Finish a book Today through the status route; answers the route's whole body. */
const finish = (id: string) => setStatus(id, "read");
const undoStatus = (change: unknown) => book.DELETE(req("http://test/api/progress/book", "DELETE", { change }));
const takeBack = (d: unknown) => decked.POST(req("http://test/api/plan/decked", "POST", { decked: d }));
const putBack = (d: unknown) => decked.DELETE(req("http://test/api/plan/decked", "DELETE", { decked: d }));

describe("the roadmap Check's npm test half (AC-1)", () => {
  it("finishing book 2 of 4 of an unfollowed series puts book 3 On deck at ordinal 3, never book 4", async () => {
    expect(await follows()).toEqual([]);
    const body = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
    expect((await planRows()).some((r) => r.includes("mb4"))).toBe(false);
    expect(body.change.decked).toEqual({ bookId: "mb3", ordinal: 3, prior: "to_read" });
  });

  it("the finish's Undo leaves On deck at 1-2, no follow row and book 2 Reading", async () => {
    const { change } = await finish("mb2");
    expect(await follows()).toEqual(["series:mistborn:reading"]);
    const res = await undoStatus(change);
    expect(res.status).toBe(200);
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await follows()).toEqual([]);
    expect(await statusOf("mb2")).toBe("reading");
    expect(await statusOf("mb3")).toBe("to_read");
  });

  it("the chip's take-back takes book 3 off and leaves the series reading", async () => {
    const { change } = await finish("mb2");
    const res = await takeBack(change.decked);
    expect(res.status).toBe(200);
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await statusOf("mb3")).toBe("to_read");
    expect(await follows()).toEqual(["series:mistborn:reading"]);
  });

  it("with book 3 in 2027-Q1, On deck is unchanged", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'mb3', '2027-Q1', 1)`;
    const body = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await planRows()).toEqual(["2027-Q1:mb3@1", "on_deck:x@1", "on_deck:y@2"]);
    expect(body.change.decked).toBeNull();
    expect(body.onDeck).toBeNull();
  });

  it("with book 3 Parked, On deck is unchanged and book 4 is never placed", async () => {
    await sql`UPDATE book_status SET status = 'parked', parked_on = '2026-11-01' WHERE book_id = 'mb3'`;
    const body = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await statusOf("mb3")).toBe("parked");
    expect(body.change.decked).toBeNull();
    expect(body.onDeck).toBeNull();
  });

  it("with the series at off, On deck is unchanged", async () => {
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 'mistborn', 'off')`;
    const body = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(body.change.decked).toBeNull();
  });

  it("an Unlisted book 3 goes On deck as To read in the finish's transaction, and the chip puts it back Unlisted", async () => {
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'mb3'`;
    const { change } = await finish("mb2");
    expect(change.decked).toEqual({ bookId: "mb3", ordinal: 3, prior: "unlisted" });
    expect(await statusOf("mb3")).toBe("to_read");
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
    expect((await takeBack(change.decked)).status).toBe(200);
    expect(await statusOf("mb3")).toBe("unlisted");
    expect(await deck()).toEqual(["x:1", "y:2"]);
  });

  it("a placement that can't be written leaves the finish unwritten too", async () => {
    // One transaction: a plan row for book 3 that can't be written rolls the whole finish back, follows included.
    await sql`ALTER TABLE reading_plan ADD CONSTRAINT test_no_mb3 CHECK (book_id <> 'mb3')`;
    try {
      await expect(w.saveBookStatus(USER, { bookId: "mb2", status: "read", finish: { on: "2026-12-01", precision: "exact" } }))
        .rejects.toThrow();
      expect(await statusOf("mb2")).toBe("reading");
      expect(await statusOf("mb3")).toBe("to_read");
      expect(await deck()).toEqual(["x:1", "y:2"]);
      expect(await follows()).toEqual([]);
    } finally {
      await sql`ALTER TABLE reading_plan DROP CONSTRAINT test_no_mb3`;
    }
  });

  it("a subseries' next book is chosen over the series'", async () => {
    // Era Two is books 1 and 4: finishing book 1 from Reading, the subseries' next (4) wins over the series' (2).
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('era2', 'Era Two', 'mistborn')`;
    await sql`UPDATE books SET subseries_id = 'era2', subseries_position = 1 WHERE id = 'mb1'`;
    await sql`UPDATE books SET subseries_id = 'era2', subseries_position = 2 WHERE id = 'mb4'`;
    await sql`UPDATE book_status SET status = 'to_read' WHERE book_id IN ('mb1', 'mb2')`;
    await setStatus("mb1", "reading");
    const { change } = await finish("mb1");
    expect(await deck()).toEqual(["x:1", "y:2", "mb4:3"]);
    expect(change.decked).toEqual({ bookId: "mb4", ordinal: 3, prior: "to_read" });
  });

  it("a subseries with nothing left falls through to the series' next book", async () => {
    // Era One is books 1 and 2, already followed reading: after book 2 it has nothing open, so the series' book 3 goes.
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('era1', 'Era One', 'mistborn')`;
    await sql`UPDATE books SET subseries_id = 'era1' WHERE id IN ('mb1', 'mb2')`;
    await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('era1', 'reading')`;
    await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
  });

  it("finishing book 4 of 4 adds nothing", async () => {
    await sql`UPDATE book_status SET status = 'read' WHERE book_id IN ('mb2', 'mb3')`;
    await setStatus("mb4", "reading");
    const body = await finish("mb4");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(body.onDeck).toBeNull();
  });

  it("a book removed from the library is not one left: with 3 removed 4 goes On deck, and with both removed nothing is followed", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'mb3'`;
    const { change } = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2", "mb4:3"]);
    expect((await undoStatus(change)).status).toBe(200);
    expect(await follows()).toEqual([]);

    await sql`UPDATE books SET deleted_at = now() WHERE id = 'mb4'`;
    await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await follows()).toEqual([]);
  });

  it("a DNF adds nothing", async () => {
    const body = await setStatus("mb2", "dnf");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(body.onDeck).toBeNull();
  });

  it("a read loaded through the ETL adds nothing: the load writes rows, and nothing on those tables places a book", async () => {
    // etl/load.ps1 and load.sh put book_status and read_events in by psql \copy (run for real on the TEST database
    // in test/books-load.test.ts): no app code runs, so the placement, which is saveBookStatus's, can't. What could
    // still place a book from a load is a trigger on either table, which COPY fires as an INSERT does: there is none.
    expect(await sql`
      SELECT c.relname, t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relname IN ('book_status', 'read_events', 'reading_plan') AND NOT t.tgisinternal`).toEqual([]);
    // And the rows themselves, a finish from Reading as the load writes one, with book 3 placeable: nothing placed.
    expect(await statusOf("mb2")).toBe("reading");
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'mb2', '2026-11-01', 'exact')`;
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-11-01', finished_on_precision = 'exact',
              started_on = NULL, started_on_precision = 'none' WHERE book_id = 'mb2'`;
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(await statusOf("mb3")).toBe("to_read");
    expect(await follows()).toEqual([]);
  });
});

describe("the finish names the book it put On deck (AC-2)", () => {
  it("answers onDeck with the placed book's id and title", async () => {
    const body = await finish("mb2");
    expect(body.onDeck).toEqual({ id: "mb3", title: "The Alloy of Law" });
    expect(body.offer).not.toBeNull();
  });

  it("is null for a finish that placed none, a re-date and a DNF", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'mb3', '2027-Q1', 1)`;
    expect((await finish("mb2")).onDeck).toBeNull();
    // mb2 is Read now: read again with another finish is a re-date (a start sent too, so the finish isn't before it).
    const redate = await setStatus("mb2", "read", {
      start: { mode: "date", date: "2026-11-01" }, finish: { mode: "date", date: "2026-11-20" },
    });
    expect(redate.change.edited).not.toBeNull();
    expect(redate.onDeck).toBeNull();
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'mb4'`;
    expect((await setStatus("mb4", "dnf")).onDeck).toBeNull();
  });
});

describe("the take-back and its undo (AC-3)", () => {
  it("leaves On deck at 1-2, book 3 at Someday as To read, the series reading; its undo puts book 3 back at 3", async () => {
    const { change } = await finish("mb2");
    const res = await takeBack(change.decked);
    expect(res.status).toBe(200);
    const { decked: taken } = await res.json();
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect((await planRows()).some((r) => r.includes("mb3"))).toBe(false);
    expect(await statusOf("mb3")).toBe("to_read");
    expect(await follows()).toEqual(["series:mistborn:reading"]);
    expect((await putBack(taken)).status).toBe(200);
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
  });

  it("puts a book that had no status row back with none, and its undo makes it To read On deck again", async () => {
    await sql`DELETE FROM book_status WHERE book_id = 'mb3'`;
    const { change } = await finish("mb2");
    expect(change.decked).toEqual({ bookId: "mb3", ordinal: 3, prior: null });
    expect(await statusOf("mb3")).toBe("to_read");
    const res = await takeBack(change.decked);
    expect(res.status).toBe(200);
    expect(await statusOf("mb3")).toBe("none");
    expect((await putBack((await res.json()).decked)).status).toBe(200);
    expect(await statusOf("mb3")).toBe("to_read");
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
  });

  it("takes book 3 from where it is now On deck, and its undo puts it back there", async () => {
    const { change } = await finish("mb2");
    await w.moveInQuarter(USER, "mb3", "on_deck", 1);
    const res = await takeBack(change.decked);
    expect(res.status).toBe(200);
    const { decked: taken } = await res.json();
    expect(taken.ordinal).toBe(1);
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect((await putBack(taken)).status).toBe(200);
    expect(await deck()).toEqual(["mb3:1", "x:2", "y:3"]);
  });

  it("answers 409 and writes nothing on a book no longer On deck", async () => {
    const { change } = await finish("mb2");
    await w.planMove(USER, "mb3", "on_deck", "someday");
    const before = [await planRows(), await statusOf("mb3"), await follows()];
    expect((await takeBack(change.decked)).status).toBe(409);
    expect([await planRows(), await statusOf("mb3"), await follows()]).toEqual(before);
  });

  it("its undo answers 409 and writes nothing once the book has been placed again", async () => {
    const { change } = await finish("mb2");
    const { decked: taken } = await (await takeBack(change.decked)).json();
    await w.placeInPlan(USER, "mb3", "2027", undefined);
    const before = await planRows();
    expect((await putBack(taken)).status).toBe(409);
    expect(await planRows()).toEqual(before);
  });

  it("the finish's Undo refuses (409), changing nothing, once book 3 has been started or moved off On deck", async () => {
    const { change } = await finish("mb2");
    await setStatus("mb3", "reading");
    const started = [await planRows(), await statusOf("mb2"), await statusOf("mb3"), await follows()];
    expect((await undoStatus(change)).status).toBe(409);
    expect([await planRows(), await statusOf("mb2"), await statusOf("mb3"), await follows()]).toEqual(started);

    await setStatus("mb3", "to_read");
    await w.takeOutOfPlan(USER, "mb3", "on_deck");
    expect((await undoStatus(change)).status).toBe(409);
    expect(await statusOf("mb2")).toBe("read");
  });
});

describe("what places nothing (AC-4)", () => {
  it("book 3 already On deck keeps its ordinal and gets no second row", async () => {
    await w.placeInPlan(USER, "mb3", "on_deck");
    await w.moveInQuarter(USER, "mb3", "on_deck", 1);
    const body = await finish("mb2");
    expect(await deck()).toEqual(["mb3:1", "x:2", "y:3"]);
    expect(body.change.decked).toBeNull();
  });

  it("book 3 Reading places nothing, and never book 4", async () => {
    await setStatus("mb3", "reading");
    const body = await finish("mb2");
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(body.change.decked).toBeNull();
    expect(body.onDeck).toBeNull();
  });

  it("a book with no series and only a universe places nothing", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO books (id, title, universe_id, universe_position) VALUES ('el', 'Elantris', 'cosmere', 1), ('wb', 'Warbreaker', 'cosmere', 2)`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'wb', 'to_read')`;
    await setStatus("el", "reading");
    const body = await finish("el");
    expect(await follows()).toEqual(["universe:cosmere:reading"]);
    expect(await deck()).toEqual(["x:1", "y:2"]);
    expect(body.onDeck).toBeNull();
  });

  it("a past read logged with logPastRead places nothing", async () => {
    await sql`UPDATE book_status SET status = 'read', started_on = NULL, started_on_precision = 'none' WHERE book_id = 'mb2'`;
    const logged = await w.logPastRead(USER, { bookId: "mb2", finish: { on: "2024-05-01", precision: "exact" }, format: "text" });
    expect(logged).not.toBeNull();
    expect(await deck()).toEqual(["x:1", "y:2"]);
  });

  it("a Read book re-dated places nothing", async () => {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'mb2', '2026-11-01', 'exact')`;
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-11-01', finished_on_precision = 'exact',
              started_on = NULL, started_on_precision = 'none' WHERE book_id = 'mb2'`;
    const body = await setStatus("mb2", "read", { finish: { mode: "date", date: "2026-11-05" } });
    expect(body.change.edited).not.toBeNull();
    expect(await deck()).toEqual(["x:1", "y:2"]);
  });

  it("a reread finished from Reading puts the next unread book On deck, as a first read does", async () => {
    // Books 1 and 2 were read before; 2 is being read again.
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES
              (${USER}, 'mb1', '2024-01-01', 'exact'), (${USER}, 'mb2', '2024-02-01', 'exact')`;
    const body = await finish("mb2");
    expect(body.change.appended).not.toBeNull();
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
  });
});

// Task 5.46 (TASK-319, D-226): the placement stops where the finish's follow does, at the first of the subseries
// and the series with a live book neither read nor DNF. That level set to Not following (`off`) places nothing.
describe("a finish stops at a subseries you aren't following (roadmap 5.46)", () => {
  // The Check's names: subseries W (books 1 and 2) of series D (books 1 to 4), nothing planned, book 1 Reading.
  beforeEach(async () => {
    await sql`DELETE FROM reading_plan`;
    await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES ('d', 'Series D', 'sanderson', 4)`;
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('w', 'Subseries W', 'd')`;
    await sql`
      INSERT INTO books (id, title, author_id, series_id, series_position, subseries_id, subseries_position) VALUES
        ('d1', 'D Four', 'sanderson', 'd', 1, 'w', 1), ('d2', 'D Three', 'sanderson', 'd', 2, 'w', 2),
        ('d3', 'D Two', 'sanderson', 'd', 3, NULL, NULL), ('d4', 'D One', 'sanderson', 'd', 4, NULL, NULL)`;
    await sql`
      INSERT INTO book_status (user_id, book_id, status) VALUES
        (${USER}, 'd2', 'to_read'), (${USER}, 'd3', 'to_read'), (${USER}, 'd4', 'to_read')`;
    await setStatus("d1", "reading");
  });

  const followW = (state: string) => sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('w', ${state})`;
  const followD = (state: string) => sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 'd', ${state})`;

  it("with W off and book 2 left, finishing book 1 places no book On deck and writes no follow (AC-1, Check)", async () => {
    await followW("off");
    const body = await finish("d1");
    expect(await planRows()).toEqual([]);
    expect(await follows()).toEqual(["subseries:w:off"]);
    expect(body.change.decked).toBeNull();
    expect(body.onDeck).toBeNull();
  });

  it("with W not followed, the same finish follows W and puts book 2 On deck (AC-1, Check)", async () => {
    const body = await finish("d1");
    expect(await deck()).toEqual(["d2:1"]);
    expect(await follows()).toEqual(["subseries:w:reading"]);
    expect(body.onDeck).toEqual({ id: "d2", title: "D Three" });
  });

  it("with W off and book 2 read, finishing book 1 follows D and puts book 3 On deck (AC-1, Check)", async () => {
    await followW("off");
    await sql`UPDATE book_status SET status = 'read' WHERE book_id = 'd2'`;
    await finish("d1");
    expect(await deck()).toEqual(["d3:1"]);
    expect(await follows()).toEqual(["series:d:reading", "subseries:w:off"]);
  });

  it("a book in no subseries whose series is off with a book left places nothing (AC-2)", async () => {
    // Books 1 and 2 are read, so D's next is book 4, To read and unplaced: only the off keeps it off On deck.
    await followD("off");
    await sql`UPDATE book_status SET status = 'read', started_on = NULL, started_on_precision = 'none' WHERE book_id IN ('d1', 'd2')`;
    await setStatus("d3", "reading");
    const body = await finish("d3");
    expect(await planRows()).toEqual([]);
    expect(await follows()).toEqual(["series:d:off"]);
    expect(body.change.decked).toBeNull();
  });

  it("with W off and book 2 left, the finish's Undo leaves the status, the follows and the plan as they were (AC-3)", async () => {
    await followW("off");
    const state = async () => ({
      statuses: await sql`SELECT book_id, status, started_on, started_on_precision, finished_on, finished_on_precision
                          FROM book_status ORDER BY book_id`.then((r) => [...r]),
      reads: (await sql`SELECT id FROM read_events`).length,
      follows: await follows(), plan: await planRows(),
    });
    const before = await state();
    const { change } = await finish("d1");
    expect(await statusOf("d1")).toBe("read");
    expect(await planRows()).toEqual([]);
    expect((await undoStatus(change)).status).toBe(200);
    expect(await state()).toEqual(before);
    expect(await statusOf("d1")).toBe("reading");
  });

  it("with D followed reading by hand and W off with a book left, nothing goes On deck and both follows stay (AC-4)", async () => {
    await followD("reading");
    await followW("off");
    const body = await finish("d1");
    expect(await planRows()).toEqual([]);
    expect(await follows()).toEqual(["series:d:reading", "subseries:w:off"]);
    expect(body.onDeck).toBeNull();
  });
});

describe("lock order: the finish takes the next book's locks as a park does", () => {
  /** Run `body` in a transaction on a second connection; answers it and a promise that resolves once `body` signals. */
  function elsewhere(other: ReturnType<typeof secondConnection>, body: (t: ReturnType<typeof secondConnection>, held: () => void) => Promise<unknown>) {
    let held!: () => void;
    const ready = new Promise<void>((r) => (held = r));
    const done = other.begin((t) => body(t as unknown as ReturnType<typeof secondConnection>, held));
    return { ready, done };
  }
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const planLock = `ledger:plan:${USER}`;

  it("a park of book 3 holding its lock while the finish waits on it completes, and so does the finish", async () => {
    // The park's order: book 3's lock, then the plan's. A finish that took the plan lock before book 3's deadlocks here.
    const other = secondConnection();
    try {
      const park = elsewhere(other, async (t, held) => {
        await t`SELECT id FROM books WHERE id = 'mb3' FOR NO KEY UPDATE`;
        held();
        await pause(500);
        await t`SELECT pg_advisory_xact_lock(hashtext(${planLock}))`;
      });
      await park.ready;
      const settled = await Promise.allSettled([finish("mb2"), park.done]);
      expect(settled.map((s) => s.status), JSON.stringify(settled)).toEqual(["fulfilled", "fulfilled"]);
      expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
    } finally {
      await other.end();
    }
  });

  it("two finishes in one series pass each other's book by, without waiting on it", async () => {
    // Book 3 is being finished meanwhile, holding its lock, and its finish then wants book 2's (the next book it
    // judges). The finish of book 2 sees book 3 in hand and never waits on it, so neither deadlocks.
    await setStatus("mb3", "reading");
    const other = secondConnection();
    try {
      const finish3 = elsewhere(other, async (t, held) => {
        await t`SELECT id FROM books WHERE id = 'mb3' FOR NO KEY UPDATE`;
        held();
        await pause(500);
        await t`SELECT id FROM books WHERE id = 'mb2' FOR NO KEY UPDATE`;
      });
      await finish3.ready;
      const settled = await Promise.allSettled([finish("mb2"), finish3.done]);
      expect(settled.map((s) => s.status), JSON.stringify(settled)).toEqual(["fulfilled", "fulfilled"]);
      expect(await deck()).toEqual(["x:1", "y:2"]);
    } finally {
      await other.end();
    }
  });
});

describe("the undo payload (AC-5)", () => {
  it("refuses a malformed decked with 400 and changes nothing", async () => {
    const { change } = await finish("mb2");
    const before = [await planRows(), await statusOf("mb2"), await statusOf("mb3"), await follows()];
    for (const bad of [
      { ...change.decked, ordinal: 0 },
      { ...change.decked, prior: "parked" },
      { ...change.decked, bookId: "" },
      { ...change.decked, bookId: "mb2" },
      "mb3",
    ]) {
      expect((await undoStatus({ ...change, decked: bad })).status, JSON.stringify(bad)).toBe(400);
    }
    // Only a finish places one: a DNF's change claiming it is forged.
    expect((await undoStatus({ ...change, status: "dnf", appended: null, follows: [] })).status).toBe(400);
    expect([await planRows(), await statusOf("mb2"), await statusOf("mb3"), await follows()]).toEqual(before);
  });

  it("the take-back route refuses a malformed decked with 400", async () => {
    await finish("mb2");
    for (const bad of [undefined, { bookId: "mb3", ordinal: -1, prior: "to_read" }, { bookId: "mb3", ordinal: 3, prior: "dnf" }]) {
      expect((await takeBack(bad)).status).toBe(400);
      expect((await putBack(bad)).status).toBe(400);
    }
    expect(await deck()).toEqual(["x:1", "y:2", "mb3:3"]);
  });

  it("a change without the field, as sent before this task, still undoes as before", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'mb3', '2027-Q1', 1)`;
    const { change } = await finish("mb2");
    delete change.decked;
    expect((await undoStatus(change)).status).toBe(200);
    expect(await statusOf("mb2")).toBe("reading");
    expect(await follows()).toEqual([]);
  });
});
