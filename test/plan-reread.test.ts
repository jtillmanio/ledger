// Task 5.26 (TASK-173): plan a reread, against the TEST database. A Read book can be planned again for a
// quarter or a year: a `reading_plan` row with `reread` set (a Read book's row without it means *planned there
// and finished*). It stays Read with its finish and its rank; its words count against the period once, as words
// still to read; the read that finishes it (Read again, then Read) logs a second read with `reread_of` and takes
// the row out, the quarter closing up, and that finish's undo puts it back. Moving it to Someday, and the undo of
// planning it, touch that row alone. The Library's menu and the browser half are test/e2e/plan-reread.spec.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

/** A plan row's date added in an undo token (task 5.38c): an ISO time, as toISOString writes it. */
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const USER = "test-user";
const DAY = "2026-12-03";
/** *Read again* on a fixed day (its start), so the 2027 finish below always comes after it. */
const SPRING = new Date("2027-04-01T16:00:00Z");

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let plan: typeof import("../src/app/api/plan/route");
let progress: typeof import("../src/app/api/progress/book/route");
let w: typeof import("../src/db/book-read-writes")
  & typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/book-status-queries")
  & typeof import("../src/db/library-queries")
  & typeof import("../src/db/plan-pick-queries")
  & typeof import("../src/db/plan-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  plan = await import("../src/app/api/plan/route");
  progress = await import("../src/app/api/progress/book/route");
  w = {
    ...(await import("../src/db/book-read-writes")),
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/book-status-queries")),
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/plan-pick-queries")),
    ...(await import("../src/db/plan-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

let firstRead: number;

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES
    ('r', 'Reread Me', 100000, 'stated'), ('t', 'Tango', 50000, 'stated'), ('u', 'Uniform', 60000, 'stated'),
    ('x', 'Xray Done', 70000, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 't', 'to_read'), (${USER}, 'u', 'to_read')`;
  // Read once, in 2024, ranked first that year.
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
            VALUES (${USER}, 'r', 'read', '2024-05-01', 'exact'), (${USER}, 'x', 'read', '2025-03-01', 'exact')`;
  [{ id: firstRead }] = await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank)
            VALUES (${USER}, 'r', '2024-05-01', 'exact', 1) RETURNING id`;
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
            VALUES (${USER}, 'x', '2025-03-01', 'exact')`;
  // 2027-Q2 already holds two books to read; Reread Me was planned in 2027-Q1 and finished there (a done row).
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
    (${USER}, 't', '2027-Q2', 1), (${USER}, 'u', '2027-Q2', 2), (${USER}, 'r', '2027-Q1', 1)`;
});

const json = { "content-type": "application/json" };
const planPost = (body: Record<string, unknown>) =>
  plan.POST(new Request("http://ledger.test/api/plan", { method: "POST", headers: json, body: JSON.stringify(body) }));
const planDelete = (move: unknown) =>
  plan.DELETE(new Request("http://ledger.test/api/plan", { method: "DELETE", headers: json, body: JSON.stringify({ move }) }));
const statusPost = (body: Record<string, unknown>) =>
  progress.POST(new Request("http://ledger.test/api/progress/book", { method: "POST", headers: json, body: JSON.stringify(body) }));
const statusDelete = (change: unknown) =>
  progress.DELETE(new Request("http://ledger.test/api/progress/book", { method: "DELETE", headers: json, body: JSON.stringify({ change }) }));

/** Every plan row, `book:period:ordinal[:reread]`, in a fixed order. */
async function rows() {
  return (await sql`SELECT book_id, period, ordinal, reread FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`)
    .map((r) => `${r.book_id}:${r.period}:${r.ordinal ?? "-"}${r.reread ? ":reread" : ""}`);
}

/** Reread Me's status row and reads, as a string: what nothing but a read may change. */
async function readState() {
  const [s] = await sql`SELECT status, finished_on::text, finished_on_precision FROM book_status WHERE book_id = 'r'`;
  const reads = await sql`SELECT id, finished_on::text, year_rank, reread_of FROM read_events WHERE book_id = 'r' ORDER BY id`;
  return JSON.stringify({ s, reads });
}

async function capacity(period: string) {
  const [c] = await sql`SELECT planned_words, books, read_books FROM plan_capacity_on(${DAY}::date)
                        WHERE user_id = ${USER} AND period = ${period}`;
  return c;
}

async function planReread(to = "2027-Q2") {
  const res = await planPost({ bookId: "r", from: "someday", to });
  expect(res.status).toBe(200);
  return (await res.json()).move;
}

describe("a Read book planned for a reread (AC-1, data)", () => {
  it("is listed in 2027-Q2, marked a reread, and its words count against the quarter once", async () => {
    const before = await readState();
    const move = await planReread();
    expect(move).toMatchObject({ bookId: "r", from: "someday", to: "2027-Q2", placed: true, prior: [], reread: true });
    // It joins the end of the quarter; the done row in 2027-Q1 stays as it was.
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q2:3:reread"]);

    const listed = (await q.planRows(USER, 2027)).filter((r) => r.period === "2027-Q2");
    expect(listed.map((r) => [r.id, r.reread])).toEqual([["t", false], ["u", false], ["r", true]]);
    // Its 100k counts in 2027-Q2 once, as words still to read; the 2027-Q1 read stays a read there.
    expect(await capacity("2027-Q2")).toMatchObject({ planned_words: 210000, books: 3, read_books: 0 });
    expect(await capacity("2027-Q1")).toMatchObject({ planned_words: 100000, books: 1, read_books: 1 });
    expect(await capacity("2027")).toMatchObject({ planned_words: 310000, books: 4, read_books: 1 });
    expect(await readState()).toBe(before);
  });

  it("counts a book whose every read was a listen too: the reread is still to come", async () => {
    await sql`UPDATE read_events SET format = 'audio' WHERE book_id = 'r'`;
    await sql`DELETE FROM reading_plan WHERE book_id = 'r'`;
    await planReread();
    expect(await capacity("2027-Q2")).toMatchObject({ planned_words: 210000, books: 3 });
  });

  it("marking it read again logs a second read with reread_of, leaves no reread row, and keeps the first read", async () => {
    await planReread();
    await w.moveInQuarter(USER, "r", "2027-Q2", 1);
    // *Read again*: Reading, then Read with a finish.
    const again = await w.saveBookStatus(USER, { bookId: "r", status: "reading" }, SPRING);
    expect(again?.unplanned).toEqual([]);
    expect(await rows()).toContain("r:2027-Q2:1:reread");
    const done = await w.saveBookStatus(USER, { bookId: "r", status: "read", finish: { on: "2027-05-10", precision: "exact" } });
    expect(done?.unplanned).toEqual([{ period: "2027-Q2", ordinal: 1, reread: true, addedAt: expect.stringMatching(STAMP) }]);

    const reads = await sql`SELECT id, finished_on::text AS finished_on, year_rank, reread_of FROM read_events
                            WHERE book_id = 'r' ORDER BY id`;
    expect(reads).toHaveLength(2);
    expect(reads[0]).toMatchObject({ id: firstRead, finished_on: "2024-05-01", year_rank: 1, reread_of: null });
    expect(reads[1]).toMatchObject({ finished_on: "2027-05-10", year_rank: null, reread_of: firstRead });
    // No reread row; the quarter closed up; the 2027-Q1 done row is untouched.
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2"]);
    const [s] = await sql`SELECT status, finished_on::text AS finished_on FROM book_status WHERE book_id = 'r'`;
    expect(s).toEqual({ status: "read", finished_on: "2027-05-10" });
  });

  it("the Check as written: a Read book with no other plan row, planned in 2027-Q2 and read again, leaves no plan row", async () => {
    await sql`DELETE FROM reading_plan WHERE book_id = 'r'`;
    const before = await readState();
    await planReread();
    expect(await sql`SELECT count(*)::int AS n FROM reading_plan WHERE book_id = 'r'`).toEqual([{ n: 1 }]);
    await w.saveBookStatus(USER, { bookId: "r", status: "reading" }, SPRING);
    await w.saveBookStatus(USER, { bookId: "r", status: "read", finish: { on: "2027-05-10", precision: "exact" } });
    expect(await sql`SELECT count(*)::int AS n FROM reading_plan WHERE book_id = 'r'`).toEqual([{ n: 0 }]);
    const reads = await sql`SELECT id, finished_on::text AS finished_on, year_rank, reread_of FROM read_events
                            WHERE book_id = 'r' ORDER BY id`;
    expect(reads.map((r) => [r.id === firstRead, r.finished_on, r.year_rank, r.reread_of]))
      .toEqual([[true, "2024-05-01", 1, null], [false, "2027-05-10", null, firstRead]]);
    expect(JSON.parse(before).reads[0]).toMatchObject({ id: firstRead, finished_on: "2024-05-01", year_rank: 1 });
  });

  it("the finish's undo puts the reread row back at its place, through the route", async () => {
    await planReread();
    await w.moveInQuarter(USER, "r", "2027-Q2", 1);
    expect((await statusPost({ bookId: "r", status: "reading" })).status).toBe(200);
    const res = await statusPost({ bookId: "r", status: "read", finish: { mode: "today" } });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.unplanned).toEqual([{ period: "2027-Q2", ordinal: 1, reread: true, addedAt: expect.stringMatching(STAMP) }]);
    expect(await rows()).not.toContain("r:2027-Q2:1:reread");

    expect((await statusDelete(change)).status).toBe(200);
    expect(await rows()).toEqual(["r:2027-Q1:1", "r:2027-Q2:1:reread", "t:2027-Q2:2", "u:2027-Q2:3"]);
    expect(await sql`SELECT count(*)::int AS n FROM read_events WHERE book_id = 'r'`).toEqual([{ n: 1 }]);
  });

  it("refuses a finish's undo once the book has a planned reread again", async () => {
    await planReread();
    await w.saveBookStatus(USER, { bookId: "r", status: "reading" }, SPRING);
    const done = await w.saveBookStatus(USER, { bookId: "r", status: "read", finish: { on: "2027-05-10", precision: "exact" } });
    await planReread("2028");
    expect(await w.undoBookStatus(USER, done!)).toBe(false);
    expect(await rows()).toContain("r:2028:-:reread");
  });

  it("a change claiming a reread row without a read appended is not a status write's answer", async () => {
    const res = await statusDelete({
      bookId: "r", status: "read", prior: null, appended: null, edited: null, backfilled: null,
      unplanned: [{ period: "2027-Q2", ordinal: 1, reread: true }],
    });
    expect(res.status).toBe(400);
  });

  it("a past read logged leaves the planned reread where it is", async () => {
    await planReread();
    await w.logPastRead(USER, { bookId: "r", finish: { on: "2020-01-05", precision: "exact" }, format: "text" });
    expect(await rows()).toContain("r:2027-Q2:3:reread");
  });
});

describe("in the Library (AC-2)", () => {
  it("stays Read with its finish date and is in no To read count or level", async () => {
    const someday = (await q.booksUpNext(USER)).someday;
    await planReread();

    const [found] = (await q.listBooks(USER, { q: "Reread Me" })).filter((b) => b.id === "r");
    expect(found).toMatchObject({ status: "read", finished_on: "2024-05-01", read_year: 2024 });
    expect((await q.listBooks(USER, { status: "to_read" })).map((b) => b.id)).not.toContain("r");
    for (const level of ["quarter", "year", "on_deck", "someday"] as const) {
      expect((await q.listBooks(USER, { status: "to_read", level })).map((b) => b.id)).not.toContain("r");
    }
    expect(await sql`SELECT * FROM to_read_level WHERE book_id = 'r'`).toHaveLength(0);
    const upNext = await q.booksUpNext(USER);
    expect(upNext.someday).toBe(someday);
    // Up next lists it where it is planned, flagged (task 5.32): on your plan, in no To read count.
    expect(upNext.planned.filter((b) => b.id === "r").map((b) => [b.period, b.reread])).toEqual([["2027-Q2", true]]);
  });
});

describe("Up next lists a planned reread in its place (task 5.32, AC-1, AC-5)", () => {
  it("quarterShelf and booksUpNext list it at its place in the quarter, a reread; Someday's count is as it was", async () => {
    const before = (await q.booksUpNext(USER)).someday;
    await planReread();
    await w.moveInQuarter(USER, "r", "2027-Q2", 2);

    const shelf = await q.quarterShelf(USER, "2027-Q2");
    expect(shelf.map((b) => [b.id, b.ordinal, b.reread])).toEqual([["t", 1, false], ["r", 2, true], ["u", 3, false]]);
    const { planned, someday } = await q.booksUpNext(USER);
    expect(planned.filter((b) => b.period === "2027-Q2").map((b) => [b.id, b.ordinal, b.reread]))
      .toEqual([["t", 1, false], ["r", 2, true], ["u", 3, false]]);
    // Its row's control starts from Read with the finish it has; Someday (none here) doesn't count it.
    expect(planned.find((b) => b.id === "r")).toMatchObject({ status: "read", finished_on: "2024-05-01", finished_on_precision: "exact" });
    expect(someday).toBe(before);
  });

  it("a book read where it was planned (no reread row) is still on neither, nor one in hand", async () => {
    expect(await q.quarterShelf(USER, "2027-Q1")).toEqual([]);
    expect((await q.booksUpNext(USER)).planned.map((b) => b.id)).toEqual(["t", "u"]);
    await planReread();
    await w.saveBookStatus(USER, { bookId: "r", status: "reading" }, SPRING);
    expect((await q.quarterShelf(USER, "2027-Q2")).map((b) => b.id)).toEqual(["t", "u"]);
    expect((await q.booksUpNext(USER)).planned.map((b) => b.id)).toEqual(["t", "u"]);
  });

  it("one planned for a year alone is in that year's lane, after its quarters", async () => {
    await planReread("2027");
    expect((await q.booksUpNext(USER)).planned.map((b) => [b.id, b.level, b.reread]))
      .toEqual([["t", "quarter", false], ["u", "quarter", false], ["r", "year", true]]);
  });

  it("a removed book's reread is on neither", async () => {
    await planReread();
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'r'`;
    expect((await q.quarterShelf(USER, "2027-Q2")).map((b) => b.id)).toEqual(["t", "u"]);
    expect((await q.booksUpNext(USER)).planned.map((b) => b.id)).toEqual(["t", "u"]);
  });

  it("reordering the quarter it shows in saves, the reread kept in the order (AC-5)", async () => {
    await planReread();
    const patch = await plan.PATCH(new Request("http://ledger.test/api/plan", {
      method: "PATCH", headers: json, body: JSON.stringify({ bookId: "r", period: "2027-Q2", to: 1 }),
    }));
    expect(patch.status).toBe(200);
    expect((await q.booksUpNext(USER)).planned.map((b) => [b.id, b.ordinal, b.reread]))
      .toEqual([["r", 1, true], ["t", 2, false], ["u", 3, false]]);
    expect((await q.quarterShelf(USER, "2027-Q2"))[0].id).toBe("r");
  });
});

describe("a move off Read takes the planned reread out of the plan (task 5.32, AC-3, AC-4)", () => {
  /** Reread Me second of three in 2027-Q2, its done row in 2027-Q1. */
  const middle = ["r:2027-Q1:1", "t:2027-Q2:1", "r:2027-Q2:2:reread", "u:2027-Q2:3"];
  const without = ["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2"];
  beforeEach(async () => {
    await planReread();
    await w.moveInQuarter(USER, "r", "2027-Q2", 2);
  });

  it.each(["dnf", "to_read"])("to %s: its row goes and the others are 1 and 2; Undo puts all three back in order, Read", async (status) => {
    const before = await readState();
    expect(await rows()).toEqual(middle);
    const res = await statusPost({ bookId: "r", status });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.unplanned).toEqual([{ period: "2027-Q2", ordinal: 2, reread: true, addedAt: expect.stringMatching(STAMP) }]);
    // Its done row in 2027-Q1 is no reread: it stays.
    expect(await rows()).toEqual(without);

    expect((await statusDelete(change)).status).toBe(200);
    expect(await rows()).toEqual(middle);
    expect(await readState()).toBe(before);
  });

  it("to DNF from On deck and from a year alone too, each put back by its Undo", async () => {
    for (const [from, to, row] of [["2027-Q2", "on_deck", "r:on_deck:1:reread"], ["on_deck", "2028", "r:2028:-:reread"]]) {
      expect((await planPost({ bookId: "r", from, to })).status).toBe(200);
      const { change } = await (await statusPost({ bookId: "r", status: "dnf" })).json();
      expect(await rows()).toEqual(without);
      expect((await statusDelete(change)).status).toBe(200);
      expect(await rows()).toContain(row);
    }
  });

  it("its Undo refuses once the book has a planned reread again, changing nothing", async () => {
    const { change } = await (await statusPost({ bookId: "r", status: "dnf" })).json();
    await sql`INSERT INTO reading_plan (user_id, book_id, period, reread) VALUES (${USER}, 'r', '2028', true)`;
    const after = await rows();
    expect((await statusDelete(change)).status).toBe(409);
    expect(await rows()).toEqual(after);
  });

  it.each(["reading", "listening"])("*Read again* as %s keeps its row, and so does its Undo (AC-4); the earlier read stays (AC-2)", async (status) => {
    const before = await readState();
    const { change } = await (await statusPost({ bookId: "r", status })).json();
    expect(change.unplanned).toEqual([]);
    expect(await rows()).toEqual(middle);
    const [s] = await sql`SELECT status FROM book_status WHERE book_id = 'r'`;
    expect(s.status).toBe(status);
    expect(await sql`SELECT id, finished_on::text AS finished_on, year_rank FROM read_events WHERE book_id = 'r'`)
      .toEqual([{ id: firstRead, finished_on: "2024-05-01", year_rank: 1 }]);
    expect((await statusDelete(change)).status).toBe(200);
    expect(await rows()).toEqual(middle);
    expect(await readState()).toBe(before);
  });

  it("a re-date keeps its row, and a To read book set to DNF keeps its own, as today", async () => {
    await w.saveBookStatus(USER, { bookId: "r", status: "read", finish: { on: "2024-06-01", precision: "exact" } });
    const done = await w.saveBookStatus(USER, { bookId: "t", status: "dnf" });
    expect(done?.unplanned).toEqual([]);
    expect(await rows()).toEqual(middle);
  });

  it("the undo route takes one reread row on a To read or DNF change from Read, and nothing else", async () => {
    const { change } = await (await statusPost({ bookId: "r", status: "dnf" })).json();
    const row = change.unplanned[0];
    const forged = [
      { ...change, unplanned: [{ ...row, reread: false }] },
      { ...change, unplanned: [row, { ...row, period: "2028", ordinal: null }] },
      { ...change, prior: { ...change.prior, status: "to_read" } },
      { ...change, prior: null },
      { ...change, status: "reading" },
    ];
    for (const c of forged) expect((await statusDelete(c)).status).toBe(400);
    expect(await rows()).toEqual(without);
  });
});

describe("on the plan page (AC-3)", () => {
  it("taking it out of the plan leaves its status, reads, rank and done row unchanged", async () => {
    const before = await readState();
    await planReread();
    expect((await q.planRows(USER, 2027)).find((r) => r.id === "r" && r.period === "2027-Q2")?.reread).toBe(true);

    const res = await planPost({ bookId: "r", from: "2027-Q2", to: "someday" });
    expect(res.status).toBe(200);
    const { move } = await res.json();
    expect(move).toMatchObject({ placed: false, prior: [{ period: "2027-Q2", ordinal: 3, reread: true }], reread: true });
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2"]);
    expect(await readState()).toBe(before);

    // Its undo puts the reread back where it was, a reread still.
    expect((await planDelete(move)).status).toBe(200);
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q2:3:reread"]);
  });

  it("moves between periods as a reread, and never onto a period where it has a done row", async () => {
    await planReread();
    const moved = await w.planMove(USER, "r", "2027-Q2", "2027-Q3");
    expect(moved).toMatchObject({ placed: true, prior: [{ period: "2027-Q2", ordinal: 3, reread: true }], reread: true });
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q3:1:reread"]);
    expect(await w.planMove(USER, "r", "2027-Q3", "2027-Q1")).toBeNull();
    expect(await w.undoPlanMove(USER, moved!)).toBe(true);
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q2:3:reread"]);
  });
});

describe("the undo of Plan for… on a Read book (AC-4)", () => {
  it("removes the plan row it wrote and nothing else", async () => {
    const before = await readState();
    const rowsBefore = await rows();
    const move = await planReread();
    expect((await planDelete(move)).status).toBe(200);
    expect(await rows()).toEqual(rowsBefore);
    expect(await readState()).toBe(before);
  });

  it("refuses once the reread has moved on, changing nothing", async () => {
    const move = await planReread();
    await w.planMove(USER, "r", "2027-Q2", "2027-Q4");
    expect((await planDelete(move)).status).toBe(409);
    expect(await rows()).toContain("r:2027-Q4:1:reread");
  });
});

describe("what a planned reread refuses", () => {
  it("one reread per book, never onto a done row's period, and a To read book is never one", async () => {
    await planReread();
    expect((await planPost({ bookId: "r", from: "someday", to: "2028" })).status).toBe(404);
    await sql`DELETE FROM reading_plan WHERE book_id = 'r' AND reread`;
    expect((await planPost({ bookId: "r", from: "someday", to: "2027-Q1" })).status).toBe(404);
    // A To read book from Someday is still a plain plan row.
    await sql`DELETE FROM reading_plan WHERE book_id = 't'`;
    const res = await planPost({ bookId: "t", from: "someday", to: "2028" });
    expect((await res.json()).move.reread).toBeUndefined();
    expect(await rows()).toContain("t:2028:-");
    // The database holds one reread per book whatever writes it.
    await planReread("2027-Q3");
    await expect(sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'r', '2029', NULL, true)`)
      .rejects.toThrow(/reading_plan_one_reread/);
  });

  it("On deck too (task 5.39, D-218, amending D-206): from Someday and from a quarter, a reread still", async () => {
    expect(await planReread("on_deck")).toMatchObject({ to: "on_deck", reread: true });
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:on_deck:1:reread"]);
    expect((await planPost({ bookId: "r", from: "on_deck", to: "2027-Q2" })).status).toBe(200);
    expect(await rows()).toContain("r:2027-Q2:3:reread");
    expect((await planPost({ bookId: "r", from: "2027-Q2", to: "on_deck" })).status).toBe(200);
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:on_deck:1:reread"]);
  });

  it("moving the overage On deck leaves a planned reread where it is; into the next year it goes as a reread", async () => {
    await planReread();
    // A day's reading of one word: every quarter book is past its rule.
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 1, 1)`;
    const deck = await w.moveOverage(USER, 2027, "on_deck");
    expect(deck.map((m) => m.bookId).sort()).toEqual(["t", "u"]);
    expect(await rows()).toEqual(["r:2027-Q1:1", "r:2027-Q2:1:reread", "t:on_deck:1", "u:on_deck:2"]);
    expect(await w.undoPlanMoves(USER, deck)).toBe(true);
    const next = await w.moveOverage(USER, 2027, "next");
    expect(next.find((m) => m.bookId === "r")).toMatchObject({ reread: true, to: "2028" });
    expect(await rows()).toContain("r:2028:-:reread");
    expect(await w.undoPlanMoves(USER, next)).toBe(true);
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q2:3:reread"]);
  });

  it("Started on a Read book whose read the status holds alone logs that read and leaves the planned reread", async () => {
    // A workbook read: Read in book_status with no log row (D-65).
    await sql`DELETE FROM read_events WHERE book_id = 'x'`;
    await sql`DELETE FROM reading_plan WHERE book_id = 'x'`;
    expect((await planPost({ bookId: "x", from: "someday", to: "2028" })).status).toBe(200);
    const edit = await w.saveBookStatus(USER, { bookId: "x", status: "read", start: { on: "2025-02-01", precision: "exact" } });
    expect(edit?.appended).not.toBeNull();
    expect(edit?.unplanned).toEqual([]);
    expect(await rows()).toContain("x:2028:-:reread");
  });

  it("an undo's reread flag is a boolean or missing", async () => {
    const move = await planReread();
    expect((await planDelete({ ...move, reread: "yes" })).status).toBe(400);
    expect((await planDelete({ ...move, prior: [{ period: "2027-Q2", ordinal: 1, reread: 1 }] })).status).toBe(400);
  });

  it("a park from Reading again takes the reread out, and its undo puts it back a reread", async () => {
    await planReread();
    await w.saveBookStatus(USER, { bookId: "r", status: "reading" });
    const parked = await w.saveBookStatus(USER, { bookId: "r", status: "parked" });
    expect(parked?.unplanned).toEqual([
      // The fixture's Q1 row was loaded, with no date added, so its token names none; the reread placed in Q2 has one.
      { period: "2027-Q1", ordinal: 1 }, { period: "2027-Q2", ordinal: 3, reread: true, addedAt: expect.stringMatching(STAMP) },
    ]);
    expect(await w.undoBookStatus(USER, parked!)).toBe(true);
    expect(await rows()).toEqual(["r:2027-Q1:1", "t:2027-Q2:1", "u:2027-Q2:2", "r:2027-Q2:3:reread"]);
  });
});

describe("the plan sheet and the picker find a Read book (task 5.26)", () => {
  it("planSearch lists a Read book with its reread period, and leaves it out where its reread is", async () => {
    const hit = (await q.planSearch(USER, "2027-Q3", "Reread")).find((h) => h.id === "r");
    expect(hit).toMatchObject({ status: "read", period: null, level: null });
    // A done row in 2027-Q1 doesn't count against the year: the book can still be planned in 2027.
    expect((await q.planSearch(USER, "2027", "Reread")).map((h) => h.id)).toContain("r");
    // Never into the period its done row holds.
    expect((await q.planSearch(USER, "2027-Q1", "Reread")).map((h) => h.id)).not.toContain("r");

    await planReread();
    expect((await q.planSearch(USER, "2027-Q3", "Reread")).find((h) => h.id === "r")?.period).toBe("2027-Q2");
    expect((await q.planSearch(USER, "2027-Q2", "Reread")).map((h) => h.id)).not.toContain("r");
    expect((await q.planSearch(USER, "2027", "Reread")).map((h) => h.id)).not.toContain("r");
    // A DNF book is still left out.
    await sql`UPDATE book_status SET status = 'dnf' WHERE book_id = 'x'`;
    expect((await q.planSearch(USER, "2027-Q3", "Xray")).map((h) => h.id)).not.toContain("x");
  });

  it("planBook answers a Read book's reread period", async () => {
    expect((await q.planBook(USER, "r"))?.reread_period).toBeNull();
    await planReread();
    expect(await q.planBook(USER, "r")).toMatchObject({ status: "read", level: null, reread_period: "2027-Q2" });
  });
});
