// Task 5.37, part 1 of 2 (TASK-217, D-218, F-68) against the TEST database: the series you were partway through,
// listed once for review (`started_series`, read by `startedSeries`), grouped by your last finish, each settled by
// *On deck* (its next book to the end of On deck, the series followed `reading`) or *Skip* (nothing but the reviewed
// row), each with an exact Undo, through `/api/books/started`. TASK-218 draws the review. 5.36's placement itself is
// test/on-deck-next.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** The day the tests run on (Eastern), so the groups don't move with the calendar. */
const DAY = "2026-12-07";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let q: typeof import("../src/db/follow-queries");
let route: typeof import("../src/app/api/books/started/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // Midday Eastern on DAY: the route reads today() (D-67).
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${DAY}T17:00:00Z`));
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/follow-queries");
  route = await import("../src/app/api/books/started/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.useRealTimers();
  await appSql.end();
  await sql.end();
});

type Book = { id: string; series: string; pos: number; status?: string; finished?: string | null; title?: string };

/** A series and its books, each with its status (none when omitted); a Read book's finish is `finished`, undated
 * when null. Titles run against positions unless given, so title order is never position order. */
async function series(id: string, books: Book[], follow?: string) {
  await sql`INSERT INTO book_series (id, name, author_id) VALUES (${id}, ${`Series ${id.toUpperCase()}`}, 'auth')`;
  for (const b of books) {
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
              VALUES (${b.id}, ${b.title ?? `${String.fromCharCode(90 - b.pos)} ${b.id}`}, 'auth', ${b.series}, ${b.pos})`;
    if (!b.status) continue;
    const dated = b.status === "read" && b.finished;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
              VALUES (${USER}, ${b.id}, ${b.status}, ${dated ? b.finished! : null},
                      ${b.status !== "read" ? "none" : dated ? "exact" : "none"})`;
  }
  if (follow) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, ${follow})`;
}
const bk = (series: string, pos: number, status?: string, finished: string | null = null): Book =>
  ({ id: `${series}${pos}`, series, pos, status, finished });

async function base() {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('auth', 'An Author')`;
  // One book On deck already, so a decked book's place is the end, not the start.
  await sql`INSERT INTO books (id, title) VALUES ('x', 'Xi')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'x', 'to_read')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'x', 'on_deck', 1)`;
}

/** The roadmap Check's six series. */
async function checkFixture() {
  await base();
  await series("a", [bk("a", 1, "read", "2025-05-01"), bk("a", 2, "to_read"), bk("a", 3, "to_read")]);
  await series("b", [bk("b", 1, "read", "2026-02-01"), bk("b", 2, "read", "2026-03-01"), bk("b", 3, "unlisted")]);
  await series("c", [bk("c", 1, "read", "2026-01-10"), bk("c", 2, "to_read")]);
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'c2', '2026-Q4', 1)`;
  await series("d", [bk("d", 1, "read", "2024-01-01"), bk("d", 2, "read", "2024-02-01"), bk("d", 3, "read", "2024-03-01")]);
  await series("e", [bk("e", 1, "read", "2026-04-01"), bk("e", 2, "to_read")], "off");
  await series("f", [bk("f", 1, "read", "2026-10-01"), bk("f", 2, "to_read")], "tracking");
}

const req = (method: string, body?: unknown) => new Request("http://test/api/books/started", {
  method, headers: { "content-type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }),
});
type Listed = { series_id: string; book_id: string; unlisted: boolean; group: string; read: number; total: number };
const list = async (): Promise<{ series: Listed[]; count: number }> => (await route.GET()).json();
const listedIds = async () => (await list()).series.map((s) => s.series_id);
const decide = (seriesId: string, bookId: string, decision: string) => route.POST(req("POST", { seriesId, bookId, decision }));
const undo = (u: unknown) => route.DELETE(req("DELETE", { undo: u }));

/** On deck in order, as `id:ordinal`. */
const deck = async () => (await sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = 'on_deck'
                                    ORDER BY ordinal`).map((r) => `${r.book_id}:${r.ordinal}`);
/** Every plan row, as `period:id@ordinal`. */
const planRows = async () => (await sql<{ r: string }[]>`
  SELECT period || ':' || book_id || '@' || COALESCE(ordinal::text, '-') AS r FROM reading_plan ORDER BY 1`).map((x) => x.r);
/** Every status row, as `id:status`. */
const statuses = async () => (await sql<{ r: string }[]>`
  SELECT book_id || ':' || status AS r FROM book_status ORDER BY 1`).map((x) => x.r);
const statusOf = async (id: string) =>
  (await sql`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${id}`)[0]?.status ?? "none";
/** Every series follow, as `id:state`. */
const follows = async () => (await sql<{ r: string }[]>`
  SELECT series_id || ':' || state AS r FROM series_follows ORDER BY 1`).map((x) => x.r);
/** Every reviewed row, as `id:decision:day`. */
const reviewed = async () => (await sql<{ r: string }[]>`
  SELECT series_id || ':' || decision || ':' || reviewed_on::text AS r FROM series_reviewed ORDER BY 1`).map((x) => x.r);
/** Everything a decision may write, for "writes nothing". */
const everything = async () => ({ plan: await planRows(), statuses: await statuses(), follows: await follows(), reviewed: await reviewed() });

describe("the roadmap Check's npm test half (AC-1)", () => {
  beforeEach(checkFixture);

  it("lists A with book 2, B with book 3 tagged Unlisted, and F, not C, D or E; A is under Last year", async () => {
    const { series: rows, count } = await list();
    expect(rows.map((s) => s.series_id).sort()).toEqual(["a", "b", "f"]);
    expect(count).toBe(3);
    const a = rows.find((s) => s.series_id === "a")!;
    expect(a).toMatchObject({ book_id: "a2", unlisted: false, group: "last_year", read: 1, total: 3 });
    expect(rows.find((s) => s.series_id === "b")).toMatchObject({ book_id: "b3", unlisted: true, group: "this_year" });
    expect(rows.find((s) => s.series_id === "f")).toMatchObject({ book_id: "f2", unlisted: false });
  });

  it("On deck on A puts book 2 at the end of On deck, sets A reading and takes A off the list; its Undo puts back all three", async () => {
    const res = await decide("a", "a2", "on_deck");
    expect(res.status).toBe(200);
    const { undo: u } = await res.json();
    expect(await deck()).toEqual(["x:1", "a2:2"]);
    expect(await follows()).toEqual(["e:off", "f:tracking", "a:reading"].sort());
    expect(await reviewed()).toEqual([`a:on_deck:${DAY}`]);
    expect(await listedIds()).not.toContain("a");

    expect((await undo(u)).status).toBe(200);
    expect(await deck()).toEqual(["x:1"]);
    expect(await statusOf("a2")).toBe("to_read");
    expect(await follows()).toEqual(["e:off", "f:tracking"]);
    expect(await reviewed()).toEqual([]);
    expect(await listedIds()).toContain("a");
  });

  it("Skip on F writes no plan or status row and F stays off the list after a reload; its Undo lists it again", async () => {
    const before = await everything();
    const res = await decide("f", "f2", "skip");
    expect(res.status).toBe(200);
    const { undo: u } = await res.json();
    const after = await everything();
    expect(after.plan).toEqual(before.plan);
    expect(after.statuses).toEqual(before.statuses);
    expect(after.follows).toEqual(before.follows);
    expect(after.reviewed).toEqual([`f:skip:${DAY}`]);
    expect(await listedIds()).not.toContain("f");
    expect(await listedIds()).not.toContain("f"); // a reload reads it again

    expect((await undo(u)).status).toBe(200);
    expect(await listedIds()).toContain("f");
    expect(await everything()).toEqual(before);
  });

  it("On deck on F, followed tracking, sets it reading, and the Undo puts tracking back", async () => {
    const { undo: u } = await (await decide("f", "f2", "on_deck")).json();
    expect(u).toMatchObject({ decision: "on_deck", follow: "tracking" });
    expect(await follows()).toContain("f:reading");
    expect((await undo(u)).status).toBe(200);
    expect(await follows()).toContain("f:tracking");
  });

  it("answers 400 for a body that isn't a decision or an undo, writing nothing", async () => {
    const before = await everything();
    expect((await decide("a", "a2", "later")).status).toBe(400);
    expect((await route.POST(req("POST", { seriesId: "a" }))).status).toBe(400);
    expect((await undo({ seriesId: "a", decision: "on_deck" })).status).toBe(400);
    expect(await everything()).toEqual(before);
  });
});

describe("groups by the last dated finish (AC-2)", () => {
  beforeEach(async () => {
    await base();
    await series("g1", [bk("g1", 1, "read", "2026-03-01"), bk("g1", 2, "to_read")]);
    await series("g2", [bk("g2", 1, "read", "2025-06-01"), bk("g2", 2, "to_read")]);
    await series("g3", [bk("g3", 1, "read", "2022-01-01"), bk("g3", 2, "to_read")]);
    await series("g4", [bk("g4", 1, "read", null), bk("g4", 2, "to_read")]);
    // A second this-year series read later, and an earlier read in g1 that its later one outranks.
    await series("g5", [bk("g5", 1, "read", "2026-09-01"), bk("g5", 2, "to_read")]);
    await series("g6", [bk("g6", 1, "read", "2026-11-30"), bk("g6", 2, "read", "2023-01-01"), bk("g6", 3)]);
  });

  it("files them This year, Last year, Earlier, No date in that order, the later finish first, today pinned", async () => {
    const rows = await q.startedSeries(USER, DAY);
    expect(rows.map((r) => `${r.group}:${r.series_id}`)).toEqual([
      "this_year:g6", "this_year:g5", "this_year:g1", "last_year:g2", "earlier:g3", "no_date:g4",
    ]);
    // The finish orders the rows and files them; no screen shows it, so it isn't answered (task 6.50).
    for (const r of rows) expect(r).not.toHaveProperty("last_read_on");
  });

  it("reads the year from the day it is given, not the clock", async () => {
    const rows = await q.startedSeries(USER, "2027-01-02");
    expect(rows.find((r) => r.series_id === "g1")?.group).toBe("last_year");
    expect(rows.find((r) => r.series_id === "g2")?.group).toBe("earlier");
  });

  it("counts exactly the rows it lists", async () => {
    const rows = await q.startedSeries(USER, DAY);
    expect(await q.startedSeriesCount(USER, DAY)).toBe(rows.length);
    expect(rows.length).toBe(6);
    await decide("g3", "g32", "skip");
    expect(await q.startedSeriesCount(USER, DAY)).toBe((await q.startedSeries(USER, DAY)).length);
    expect(await q.startedSeriesCount(USER, DAY)).toBe(5);
  });
});

describe("On deck on an Unlisted next book (AC-3)", () => {
  beforeEach(checkFixture);

  it("moves book 3 from Unlisted to To read at On deck's end, follows B reading, and the Undo puts back each", async () => {
    const res = await decide("b", "b3", "on_deck");
    expect(res.status).toBe(200);
    const { undo: u } = await res.json();
    expect(u).toMatchObject({ decision: "on_deck", decked: { bookId: "b3", ordinal: 2, prior: "unlisted" }, follow: null });
    expect(await statusOf("b3")).toBe("to_read");
    expect(await deck()).toEqual(["x:1", "b3:2"]);
    expect(await follows()).toContain("b:reading");

    expect((await undo(u)).status).toBe(200);
    expect(await statusOf("b3")).toBe("unlisted");
    expect((await planRows()).some((r) => r.includes("b3"))).toBe(false);
    expect((await follows()).some((r) => r.startsWith("b:"))).toBe(false);
    expect(await listedIds()).toContain("b");
  });

  it("a status-less next book gets To read, and its Undo takes the row away again", async () => {
    await sql`DELETE FROM book_status WHERE book_id = 'b3'`;
    const { undo: u } = await (await decide("b", "b3", "on_deck")).json();
    expect(u.decked.prior).toBeNull();
    expect(await statusOf("b3")).toBe("to_read");
    expect((await undo(u)).status).toBe(200);
    expect(await statusOf("b3")).toBe("none");
  });
});

describe("a stale decision is refused (AC-4)", () => {
  beforeEach(checkFixture);

  it("On deck on A after book 2 was placed in 2026-Q4 since the list was read answers 409 and writes nothing", async () => {
    expect(await listedIds()).toContain("a");
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a2', '2026-Q4', 2)`;
    const before = await everything();
    expect((await decide("a", "a2", "on_deck")).status).toBe(409);
    expect(await everything()).toEqual(before);
  });

  it("On deck naming a book that is no longer first (book 2 read since) answers 409 and writes nothing", async () => {
    await sql`UPDATE book_status SET status = 'read' WHERE book_id = 'a2'`;
    const before = await everything();
    expect((await decide("a", "a2", "on_deck")).status).toBe(409);
    expect((await decide("a", "a2", "skip")).status).toBe(409);
    expect(await everything()).toEqual(before);
  });

  it("a second decision on a reviewed series answers 409 and writes nothing", async () => {
    expect((await decide("a", "a2", "skip")).status).toBe(200);
    const before = await everything();
    expect((await decide("a", "a2", "on_deck")).status).toBe(409);
    expect((await decide("a", "a2", "skip")).status).toBe(409);
    expect(await everything()).toEqual(before);
    expect(before.reviewed).toEqual([`a:skip:${DAY}`]);
  });

  it("an On deck Undo refuses once the book has been started, and writes nothing", async () => {
    const { undo: u } = await (await decide("a", "a2", "on_deck")).json();
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'a2'`;
    const before = await everything();
    expect((await undo(u)).status).toBe(409);
    expect(await everything()).toEqual(before);
  });

  it.each(["off", "tracking"])("an On deck Undo refuses once the series' follow has been set %s, and writes nothing", async (state) => {
    const { undo: u } = await (await decide("a", "a2", "on_deck")).json();
    await sql`UPDATE series_follows SET state = ${state} WHERE series_id = 'a'`;
    const before = await everything();
    expect(before.follows).toContain(`a:${state}`);
    expect((await undo(u)).status).toBe(409);
    expect(await everything()).toEqual(before);
  });

  it("an On deck Undo naming a book of another series refuses, and writes nothing", async () => {
    const { undo: u } = await (await decide("a", "a2", "on_deck")).json();
    const before = await everything();
    expect((await undo({ ...u, decked: { bookId: "x", ordinal: 1, prior: "to_read" } })).status).toBe(409);
    expect(await everything()).toEqual(before);
    expect((await undo(u)).status).toBe(200);
  });

  it("an Undo refuses a second time, once the decision is already undone", async () => {
    const { undo: u } = await (await decide("f", "f2", "skip")).json();
    expect((await undo(u)).status).toBe(200);
    expect((await undo(u)).status).toBe(409);
  });
});

describe("the next book's words", () => {
  it("are its own count when it has one, worked out from its pages when it has only those, and unknown under 50 pages", async () => {
    await base();
    const facts: [string, number | null, string | null, number | null][] = [
      ["w1", 120_000, "stated", 400], ["w2", 90_000, "estimated", 400], ["w3", null, null, 300], ["w4", null, null, 49],
    ];
    for (const [s, words, source, pages] of facts) {
      await series(s, [bk(s, 1, "read", "2026-01-01"), bk(s, 2, "to_read")]);
      await sql`UPDATE books SET word_count = ${words}, word_count_source = ${source}, page_count = ${pages} WHERE id = ${`${s}2`}`;
    }
    const rows = await q.startedSeries(USER, DAY);
    expect(rows.map((r) => [r.series_id, r.words, r.estimated])).toEqual([
      ["w1", 120_000, false], ["w2", 90_000, true],
      ["w3", 300 * 275, true], // the default 275 words a page
      ["w4", null, false],
    ]);
  });
});

describe("soft-deleted books and the table's shape (AC-5)", () => {
  beforeEach(async () => {
    await base();
    // H's only read book is soft-deleted; I's book 2 is, so book 3 is next and the total counts two.
    await series("h", [bk("h", 1, "read", "2026-01-01"), bk("h", 2, "to_read")]);
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'h1'`;
    await series("i", [bk("i", 1, "read", "2026-01-01"), bk("i", 2, "to_read"), bk("i", 3, "to_read")]);
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'i2'`;
  });

  it("a soft-deleted book counts neither as read nor as the next book", async () => {
    const rows = await q.startedSeries(USER, DAY);
    expect(rows.map((r) => r.series_id)).toEqual(["i"]);
    expect(rows[0]).toMatchObject({ book_id: "i3", read: 1, total: 2 });
  });

  it("a series whose only read book is soft-deleted is not listed, nor dated by it", async () => {
    expect((await q.startedSeries(USER, DAY)).some((r) => r.series_id === "h")).toBe(false);
    await sql`UPDATE books SET deleted_at = NULL WHERE id = 'h1'`;
    expect((await q.startedSeries(USER, DAY)).find((r) => r.series_id === "h")).toMatchObject({ book_id: "h2", group: "this_year" });
  });

  it("series_reviewed has no user_id", async () => {
    const cols = (await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'series_reviewed'
                            ORDER BY column_name`).map((r) => r.column_name);
    expect(cols).toEqual(["decision", "reviewed_on", "series_id"]);
  });
});
