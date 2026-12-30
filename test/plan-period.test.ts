// Task 1.7 (D-37, D-38): one period column on reading_plan, against the TEST
// database. A period reads back through plan_period; the CHECKs refuse what
// isn't a quarter, a year or on_deck, an ordinal on a bare year and none on a
// quarter or On deck (ranked since task 5.33, D-210);
// to_read_level puts each to_read book at one level. Every ordinal move goes
// through src/db/plan-writes.ts's plan helpers, and Add books' *On deck* writes the
// book, its status and its plan row in one transaction. The migration's
// up → down → up is test/plan-period-migration.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

/** A plan row's date added in an undo token (task 5.38c): an ISO time, as toISOString writes it. */
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const USER = "test-user";
const CHECK = "23514";

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let w: typeof import("../src/db/book-add-writes")
  & typeof import("../src/db/plan-writes");
let q: typeof import("../src/db/plan-queries");
let books: typeof import("../src/app/api/books/route");
let planRoute: typeof import("../src/app/api/plan/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-add-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  q = await import("../src/db/plan-queries");
  books = await import("../src/app/api/books/route");
  planRoute = await import("../src/app/api/plan/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title) VALUES ('a', 'Alpha'), ('b', 'Beta'), ('c', 'Gamma'), ('d', 'Delta'), ('e', 'Epsilon')`;
  await sql`INSERT INTO book_status (user_id, book_id, status)
            SELECT ${USER}, id, 'to_read' FROM books`;
});

/** A quarter's books in order, with their ordinals. */
async function quarter(period: string) {
  return (await sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = ${period} ORDER BY ordinal`)
    .map((r) => [r.book_id as string, r.ordinal as number]);
}

async function rowOf(bookId: string) {
  return (await sql`SELECT period, ordinal FROM reading_plan WHERE book_id = ${bookId} ORDER BY period`)
    .map((r) => [r.period as string, r.ordinal as number | null]);
}

/** The Postgres error code a statement fails with. */
async function code(statement: Promise<unknown>) {
  try {
    await statement;
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "ok";
}

describe("a period reads back through plan_period (roadmap 1.7 check)", () => {
  it("2027-Q1 is 2027, quarter 1, level quarter; 2027 is a year; on_deck has no year", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
              (${USER}, 'a', '2027-Q1', 1), (${USER}, 'b', '2027', NULL), (${USER}, 'c', 'on_deck', 1)`;
    const rows = await sql`SELECT book_id, period, year, quarter, level, ordinal FROM plan_period ORDER BY book_id`;
    expect(rows.map((r) => [r.book_id, r.period, r.year, r.quarter, r.level, r.ordinal])).toEqual([
      ["a", "2027-Q1", 2027, 1, "quarter", 1],
      ["b", "2027", 2027, null, "year", null],
      ["c", "on_deck", null, null, "on_deck", 1],
    ]);
  });

  it("refuses 2027-Q5, 2027-03 and someday, a quarter or On deck with no ordinal, and a year with one", async () => {
    const insert = (period: string, ordinal: number | null) =>
      sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', ${period}, ${ordinal})`;
    expect(await code(insert("2027-Q5", 1))).toBe(CHECK);
    expect(await code(insert("2027-03", null))).toBe(CHECK);
    expect(await code(insert("someday", null))).toBe(CHECK);
    expect(await code(insert("2027-Q1", null))).toBe(CHECK);
    expect(await code(insert("2027", 1))).toBe(CHECK);
    expect(await code(insert("on_deck", null))).toBe(CHECK);
    expect(await sql`SELECT * FROM reading_plan`).toEqual([]);
  });

  it("plan_granularity no longer exists", async () => {
    expect(await sql`SELECT column_name FROM information_schema.columns
                     WHERE table_name = 'reading_settings' AND column_name = 'plan_granularity'`).toEqual([]);
    expect(await sql`SELECT column_name FROM information_schema.columns
                     WHERE table_name = 'reading_plan' AND column_name IN ('planned_year', 'planned_quarter')`).toEqual([]);
  });
});

describe("to_read_level", () => {
  it("puts a to_read book with no plan row at someday, and one planned 2027 and on_deck at year", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
              (${USER}, 'b', '2027', NULL), (${USER}, 'b', 'on_deck', 1),
              (${USER}, 'c', 'on_deck', 2),
              (${USER}, 'd', '2028', NULL), (${USER}, 'd', '2027-Q3', 1),
              (${USER}, 'e', '2027', NULL), (${USER}, 'e', '2027-Q2', 1)`;
    const rows = await sql`SELECT book_id, level, period, year, quarter, ordinal FROM to_read_level
                           WHERE user_id = ${USER} ORDER BY book_id`;
    expect(rows.map((r) => [r.book_id, r.level, r.period, r.year, r.quarter, r.ordinal])).toEqual([
      ["a", "someday", null, null, null, null],
      ["b", "year", "2027", 2027, null, null],
      ["c", "on_deck", "on_deck", null, null, 2],
      // The earliest by date: 2027-Q3 before 2028, and a quarter before its own bare year.
      ["d", "quarter", "2027-Q3", 2027, 3, 1],
      ["e", "quarter", "2027-Q2", 2027, 2, 1],
    ]);
  });

  it("has one row per to_read book, and none for a book read, or removed", async () => {
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'a'`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'b'`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'c', '2027', NULL), (${USER}, 'c', '2028', NULL)`;
    const rows = await sql`SELECT book_id, level FROM to_read_level WHERE user_id = ${USER} ORDER BY book_id`;
    expect(rows.map((r) => [r.book_id, r.level])).toEqual([["c", "year"], ["d", "someday"], ["e", "someday"]]);
    expect(await sql`SELECT book_id FROM plan_period WHERE book_id = 'b'`).toEqual([]);
  });
});

describe("the plan helpers keep every quarter 1…N (roadmap 1.7 check)", () => {
  it("adding three books to 2027-Q1 gives 1–3, and one to 2027-Q2 gives it 1 there", async () => {
    for (const id of ["c", "a", "b"]) expect(await w.placeInPlan(USER, id, "2027-Q1")).toBe(true);
    expect(await quarter("2027-Q1")).toEqual([["c", 1], ["a", 2], ["b", 3]]);
    await w.placeInPlan(USER, "d", "2027-Q2");
    expect(await quarter("2027-Q2")).toEqual([["d", 1]]);
  });

  it("a year takes no ordinal, on_deck joins its end (task 5.33), and placing a book where it is already writes nothing", async () => {
    await w.placeInPlan(USER, "a", "2027");
    await w.placeInPlan(USER, "b", "on_deck");
    expect(await w.placeInPlan(USER, "b", "on_deck")).toBe(false);
    expect(await rowOf("a")).toEqual([["2027", null]]);
    expect(await rowOf("b")).toEqual([["on_deck", 1]]);
  });

  it("moving Q1's #2 to Q2 leaves Q1 at 1–2 and makes it Q2's 2", async () => {
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.placeInPlan(USER, "d", "2027-Q2");
    expect(await w.planMove(USER, "b", "2027-Q1", "2027-Q2")).not.toBeNull();
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
    expect(await quarter("2027-Q2")).toEqual([["d", 1], ["b", 2]]);
  });

  it("moving a quarter book to 2027 gives it a null ordinal, to on_deck its end, and closes the gap", async () => {
    for (const id of ["a", "b", "c", "d"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.planMove(USER, "a", "2027-Q1", "2027");
    expect(await rowOf("a")).toEqual([["2027", null]]);
    expect(await quarter("2027-Q1")).toEqual([["b", 1], ["c", 2], ["d", 3]]);
    await w.planMove(USER, "c", "2027-Q1", "on_deck");
    expect(await rowOf("c")).toEqual([["on_deck", 1]]);
    expect(await quarter("2027-Q1")).toEqual([["b", 1], ["d", 2]]);
  });

  it("moving from a year into a quarter appends it, and a move from where the book isn't writes nothing", async () => {
    await w.placeInPlan(USER, "a", "2027-Q1");
    await w.placeInPlan(USER, "b", "2027");
    expect(await w.planMove(USER, "b", "2027", "2027-Q1")).not.toBeNull();
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2]]);
    expect(await w.planMove(USER, "c", "2027", "2027-Q1")).toBeNull();
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2]]);
  });

  it("taking a book out of a quarter closes the gap, and taking out one that isn't there writes nothing", async () => {
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.placeInPlan(USER, "b", "on_deck");
    expect(await w.takeOutOfPlan(USER, "b", "2027-Q1")).toBe(true);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
    expect(await rowOf("b")).toEqual([["on_deck", 1]]);
    expect(await w.takeOutOfPlan(USER, "b", "2027-Q1")).toBe(false);
    expect(await w.takeOutOfPlan(USER, "d", "2027-Q1")).toBe(false);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
  });

  it("move to top on Q1's #2 gives a contiguous 1–2 with it first", async () => {
    for (const id of ["a", "b"]) await w.placeInPlan(USER, id, "2027-Q1");
    expect(await w.moveInQuarter(USER, "b", "2027-Q1", 1)).toBe(1);
    expect(await quarter("2027-Q1")).toEqual([["b", 1], ["a", 2]]);
    for (const id of ["c", "d"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.moveInQuarter(USER, "d", "2027-Q1", 1);
    expect(await quarter("2027-Q1")).toEqual([["d", 1], ["b", 2], ["a", 3], ["c", 4]]);
  });

  it.each(["2027-Q1", "on_deck"] as const)("position 1 puts the third book of %s first and the rest keep their order (task 6.50)", async (period) => {
    for (const id of ["a", "b", "c", "d"]) await w.placeInPlan(USER, id, period);
    expect(await w.moveInQuarter(USER, "c", period, 1)).toBe(1);
    expect(await quarter(period)).toEqual([["c", 1], ["a", 2], ["b", 3], ["d", 4]]);
  });

  it("a reorder rewrites the quarter 1…N, and refuses a list that isn't exactly the quarter's books", async () => {
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    expect(await w.reorderQuarter(USER, "2027-Q1", ["c", "a", "b"])).toBe(true);
    expect(await quarter("2027-Q1")).toEqual([["c", 1], ["a", 2], ["b", 3]]);
    expect(await w.reorderQuarter(USER, "2027-Q1", ["a", "b"])).toBe(false);
    expect(await w.reorderQuarter(USER, "2027-Q1", ["a", "b", "d"])).toBe(false);
    expect(await w.reorderQuarter(USER, "2027-Q1", ["a", "a", "b"])).toBe(false);
    expect(await quarter("2027-Q1")).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });

  it("two concurrent reorders of one quarter, with appends and a move beside them, never leave duplicate ordinals", async () => {
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    for (let round = 0; round < 5; round++) {
      await Promise.all([
        w.reorderQuarter(USER, "2027-Q1", ["c", "b", "a"]),
        w.reorderQuarter(USER, "2027-Q1", ["b", "a", "c"]),
        w.moveInQuarter(USER, "c", "2027-Q1", 1),
      ]);
      const got = await quarter("2027-Q1");
      expect(got.map(([, n]) => n)).toEqual([1, 2, 3]);
      expect(got.map(([id]) => id).sort()).toEqual(["a", "b", "c"]);
    }
    // Appends race for the same max + 1.
    await Promise.all([
      w.placeInPlan(USER, "d", "2027-Q1"),
      w.placeInPlan(USER, "e", "2027-Q1"),
      w.planMove(USER, "a", "2027-Q1", "2027-Q2"),
    ]);
    expect((await quarter("2027-Q1")).map(([, n]) => n)).toEqual([1, 2, 3, 4]);
  });
});

describe("move to Someday (AC-3)", () => {
  it("deletes the book's plan rows, closes each gap, and leaves its book_status row unchanged", async () => {
    await sql`UPDATE book_status SET rating = 4, notes = 'keep me' WHERE book_id = 'b'`;
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.placeInPlan(USER, "b", "2028");
    const before = await sql`SELECT * FROM book_status WHERE book_id = 'b'`;
    expect((await w.moveToSomeday(USER, "b")).sort()).toEqual(["2027-Q1", "2028"]);
    expect(await rowOf("b")).toEqual([]);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
    expect(await sql`SELECT * FROM book_status WHERE book_id = 'b'`).toEqual(before);
    const [level] = await sql`SELECT level FROM to_read_level WHERE book_id = 'b'`;
    expect(level.level).toBe("someday");
  });
});

describe("Add books' On deck (AC-1, AC-4)", () => {
  const post = (body: unknown) => books.POST(new Request("http://x/api/books", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  const del = (body: unknown) => books.DELETE(new Request("http://x/api/books", {
    method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  const HAND = { hand: { title: "Piranesi", author: "Susanna Clarke", series: null, position: null, pages: null, words: null } };

  it("writes the new book, its to_read status and its on_deck row in one add, and to_read_level reports on_deck", async () => {
    const res = await post({ item: HAND, destination: { kind: "on_deck" } });
    expect(res.status).toBe(200);
    const added = await res.json();
    expect(added).toMatchObject({ destination: { kind: "on_deck" }, created: ["piranesi-susanna-clarke"],
      added: ["piranesi-susanna-clarke"], statused: ["piranesi-susanna-clarke"] });
    const [level] = await sql`SELECT level, period, ordinal FROM to_read_level WHERE book_id = 'piranesi-susanna-clarke'`;
    expect(level).toEqual({ level: "on_deck", period: "on_deck", ordinal: 1 });

    // Its undo takes all three away again.
    const undo = await del({ destination: added.destination, created: added.created, added: added.added, statused: added.statused });
    expect(undo.status).toBe(200);
    expect(await sql`SELECT * FROM reading_plan`).toEqual([]);
    expect(await sql`SELECT * FROM book_status WHERE book_id = 'piranesi-susanna-clarke'`).toEqual([]);
    expect((await sql`SELECT deleted_at FROM books WHERE id = 'piranesi-susanna-clarke'`)[0].deleted_at).not.toBeNull();
  });

  it("a book already to_read keeps its status and gains the row; its undo takes only the row", async () => {
    await sql`UPDATE book_status SET rating = 5 WHERE book_id = 'a'`;
    const res = await post({ item: { use: "a" }, destination: { kind: "on_deck" } });
    const added = await res.json();
    expect([added.created, added.added, added.statused]).toEqual([[], ["a"], []]);
    expect(await rowOf("a")).toEqual([["on_deck", 1]]);
    expect((await del({ destination: added.destination, created: [], added: ["a"], statused: [] })).status).toBe(200);
    expect(await rowOf("a")).toEqual([]);
    expect((await sql`SELECT status, rating FROM book_status WHERE book_id = 'a'`)[0]).toEqual({ status: "to_read", rating: 5 });
  });

  it("a book already read keeps its status and gets no plan row", async () => {
    await sql`UPDATE book_status SET status = 'read', finished_on = '2024-03-11', finished_on_precision = 'exact' WHERE book_id = 'a'`;
    const added = await (await post({ item: { use: "a" }, destination: { kind: "on_deck" } })).json();
    expect([added.created, added.added, added.statused, added.status]).toEqual([[], [], [], "read"]);
    expect(await sql`SELECT * FROM reading_plan`).toEqual([]);
  });

  it("refuses the undo when the book has moved since, and changes nothing", async () => {
    const added = await (await post({ item: HAND, destination: { kind: "on_deck" } })).json();
    await w.planMove(USER, "piranesi-susanna-clarke", "on_deck", "2027-Q1");
    const undo = await del({ destination: added.destination, created: added.created, added: added.added, statused: added.statused });
    expect(undo.status).toBe(409);
    expect(await rowOf("piranesi-susanna-clarke")).toEqual([["2027-Q1", 1]]);
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'piranesi-susanna-clarke'`).toEqual([{ status: "to_read" }]);
  });

  it("a paste On deck that refuses writes no book, status or plan row", async () => {
    const res = await w.addBooks(USER, [
      { title: "Piranesi", author: "Susanna Clarke", series: null, position: null }, { use: "gone-book" },
    ], { kind: "on_deck" });
    expect(res).toEqual({ ok: false, reason: "gone", missing: ["gone-book"] });
    expect(await sql`SELECT * FROM books WHERE id = 'piranesi-susanna-clarke'`).toEqual([]);
    expect(await sql`SELECT * FROM reading_plan`).toEqual([]);
  });

  it("a paste On deck places every book it names", async () => {
    const res = await w.addBooks(USER, [
      { title: "Piranesi", author: "Susanna Clarke", series: null, position: null }, { use: "b" },
    ], { kind: "on_deck" });
    expect(res).toMatchObject({ ok: true, created: ["piranesi-susanna-clarke"], added: ["piranesi-susanna-clarke", "b"],
      statused: ["piranesi-susanna-clarke"] });
    const levels = await sql`SELECT book_id, level FROM to_read_level WHERE level <> 'someday' ORDER BY book_id`;
    expect(levels.map((r) => [r.book_id, r.level])).toEqual([["b", "on_deck"], ["piranesi-susanna-clarke", "on_deck"]]);
  });
});

/* ── Task 2.3: the plan editor's writes ───────────────────────────────────────────────── */

const call = (method: "POST" | "DELETE", body: unknown) => planRoute[method](new Request("http://x/api/plan", {
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
}));
const preview = (params: Record<string, string>) =>
  planRoute.GET(new Request(`http://x/api/plan?${new URLSearchParams(params)}`));
const move = async (bookId: string, from: string, to: string) => {
  const res = await call("POST", { bookId, from, to });
  expect(res.status, `${bookId} ${from} → ${to}`).toBe(200);
  return (await res.json()).move;
};
/** Every reading_plan row, to show a request wrote nothing. */
const planRows = () => sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY book_id, period`;
/** A period's planned words, as 2.1's planCapacity answers them. */
async function total(period: string) {
  const { year, quarters } = await q.planCapacity(USER, Number(period.slice(0, 4)));
  return [year, ...quarters].find((p) => p.period === period)!.plannedWords;
}

describe("the general move (task 2.3, roadmap Check, AC-1, AC-2)", () => {
  /** The roadmap Check's fixture: A, B (150k) and C in 2027 Q1, D in 2028 Q2. */
  beforeEach(async () => {
    await sql`UPDATE books SET word_count = v.words, word_count_source = 'stated'
              FROM (VALUES ('a', 100000), ('b', 150000), ('c', 80000), ('d', 120000)) v(id, words) WHERE books.id = v.id`;
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    await w.placeInPlan(USER, "d", "2028-Q2");
  });

  it("moving B from 2027 Q1 to 2028 Q2: the preview first, then each total by exactly 150k, B last, Q1 closed up; undo puts it back", async () => {
    expect([await total("2027-Q1"), await total("2027"), await total("2028-Q2"), await total("2028")])
      .toEqual([330_000, 330_000, 120_000, 120_000]);
    const rows = await planRows();

    // The preview, before the move is confirmed: the destination's total after it, and nothing written.
    const res = await preview({ bookId: "b", from: "2027-Q1", to: "2028-Q2" });
    expect(res.status).toBe(200);
    const { budget } = await res.json();
    expect(budget).toMatchObject({ period: "2028-Q2", plannedWords: 270_000, over: null });
    expect(await planRows()).toEqual(rows);

    const moved = await move("b", "2027-Q1", "2028-Q2");
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
    expect(await quarter("2028-Q2")).toEqual([["d", 1], ["b", 2]]);
    expect([await total("2027-Q1"), await total("2027"), await total("2028-Q2"), await total("2028")])
      .toEqual([180_000, 180_000, 270_000, 270_000]);
    // The preview's figure is the one the views give after the move.
    expect(await total("2028-Q2")).toBe(budget.plannedWords);

    expect((await call("DELETE", { move: moved })).status).toBe(200);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2], ["c", 3]]);
    expect(await quarter("2028-Q2")).toEqual([["d", 1]]);
    expect(await planRows()).toEqual(rows);
  });

  it("undo puts the book back at its old place even after the quarter has gained a book", async () => {
    const moved = await move("b", "2027-Q1", "2028-Q2");
    await w.placeInPlan(USER, "e", "2027-Q1");
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2], ["e", 3]]);
    expect((await call("DELETE", { move: moved })).status).toBe(200);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2], ["c", 3], ["e", 4]]);
  });

  it("undo refuses, changing nothing, once the book has moved on", async () => {
    const moved = await move("b", "2027-Q1", "2028-Q2");
    await move("b", "2028-Q2", "2029");
    const rows = await planRows();
    expect((await call("DELETE", { move: moved })).status).toBe(409);
    expect(await planRows()).toEqual(rows);
  });

  it("On deck and Someday need no year or quarter, and answer no budget", async () => {
    for (const [bookId, from, to] of [["e", "someday", "on_deck"], ["a", "2027-Q1", "someday"]]) {
      const res = await preview({ bookId, from, to });
      expect(res.status, to).toBe(200);
      expect((await res.json()).budget, to).toBeNull();
    }
    await move("e", "someday", "on_deck");
    expect(await rowOf("e")).toEqual([["on_deck", 1]]);
    await move("e", "on_deck", "someday");
    expect(await rowOf("e")).toEqual([]);
    await move("a", "2027-Q1", "on_deck");
    expect(await rowOf("a")).toEqual([["on_deck", 1]]);
    expect(await quarter("2027-Q1")).toEqual([["b", 1], ["c", 2]]);
  });

  it("No quarter yet writes a bare year", async () => {
    await move("e", "someday", "2027");
    const [row] = await sql`SELECT period, year, quarter, level, ordinal FROM plan_period WHERE book_id = 'e'`;
    expect(row).toEqual({ period: "2027", year: 2027, quarter: null, level: "year", ordinal: null });
    await move("b", "2027-Q1", "2027");
    expect(await rowOf("b")).toEqual([["2027", null]]);
  });

  it("a Someday book joins the end of a quarter; a book that isn't a to-read Someday book is 404, writing nothing", async () => {
    await move("e", "someday", "2027-Q1");
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2], ["c", 3], ["e", 4]]);
    await sql`INSERT INTO books (id, title) VALUES ('f', 'Phi'), ('g', 'Gee'), ('h', 'Aitch')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
              VALUES (${USER}, 'f', 'read', '2025-01-01', 'exact')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'h', 'dnf')`;
    // A Read book from Someday is planned as a reread since task 5.26 (test/plan-reread.test.ts).
    expect((await call("POST", { bookId: "f", from: "someday", to: "2027" })).status).toBe(200);
    expect(await sql`SELECT period, reread FROM reading_plan WHERE book_id = 'f'`).toEqual([{ period: "2027", reread: true }]);
    const rows = await planRows();
    // DNF, no status at all, planned already, or not in the period named.
    expect((await call("POST", { bookId: "h", from: "someday", to: "2027" })).status).toBe(404);
    expect((await call("POST", { bookId: "g", from: "someday", to: "2027" })).status).toBe(404);
    expect((await call("POST", { bookId: "a", from: "someday", to: "2027" })).status).toBe(404);
    expect((await call("POST", { bookId: "a", from: "2027-Q2", to: "2027" })).status).toBe(404);
    expect(await planRows()).toEqual(rows);
  });
});

describe("GET /api/plan?bookId= is the picker's book (task 2.3, part 2, AC-2)", () => {
  const book = async (bookId: string) => {
    const res = await preview({ bookId });
    return { status: res.status, body: await res.json() };
  };

  it("answers the title, author, status, level and period, with the stated words", async () => {
    await sql`INSERT INTO authors (id, name) VALUES ('au', 'Ann Author')`;
    await sql`UPDATE books SET author_id = 'au', word_count = 150000, word_count_source = 'stated' WHERE id = 'b'`;
    await w.placeInPlan(USER, "b", "2027-Q1");
    const rows = await planRows();
    expect(await book("b")).toEqual({ status: 200, body: { book: {
      id: "b", title: "Beta", author: "Ann Author", status: "to_read", level: "quarter", period: "2027-Q1",
      // Task 5.26: a Read book's planned reread; none for a To read book.
      reread_period: null,
      universe: null, series: null, series_position: null, words: 150_000, estimated: false,
      // Task 5.9b: the ids the header's names link by; null for what the book is not in.
      author_id: "au", series_id: null, universe_id: null,
    } } });
    expect(await planRows()).toEqual(rows);
  });

  it("answers the book's universe, series and position for the header's line (task 2.2l, AC-2)", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name) VALUES ('mistborn', 'Mistborn')`;
    await sql`UPDATE books SET universe_id = 'cosmere', series_id = 'mistborn', series_position = 4 WHERE id = 'a'`;
    await sql`UPDATE books SET series_id = 'mistborn' WHERE id = 'b'`;
    expect((await book("a")).body.book).toMatchObject({ universe: "Cosmere", series: "Mistborn", series_position: 4 });
    // A series with no universe, and no position yet: each is its own column.
    expect((await book("b")).body.book).toMatchObject({ universe: null, series: "Mistborn", series_position: null });
    expect((await book("c")).body.book).toMatchObject({ universe: null, series: null, series_position: null });
  });

  it("estimates a Someday book's words from its pages at your words per page, and says so; under 50 pages it has none", async () => {
    await sql`UPDATE books SET page_count = 400 WHERE id = 'c'`;
    await sql`UPDATE books SET page_count = 49 WHERE id = 'd'`;
    expect((await book("c")).body.book).toMatchObject({ level: "someday", period: null, words: 110_000, estimated: true });
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 300)`;
    expect((await book("c")).body.book).toMatchObject({ words: 120_000, estimated: true });
    expect((await book("d")).body.book).toMatchObject({ words: null, estimated: false });
  });

  it("gives the words and estimate plan_book_words gives the same book once it has a plan row, so the two rules cannot drift", async () => {
    await sql`UPDATE books SET page_count = 400 WHERE id = 'a'`;                       // pages x words per page
    await sql`UPDATE books SET page_count = 49 WHERE id = 'b'`;                        // under 50 pages: unknown
    await sql`UPDATE books SET word_count = 90000, word_count_source = 'stated' WHERE id = 'c'`;
    await sql`UPDATE books SET word_count = 70000, word_count_source = 'estimated', page_count = 10 WHERE id = 'd'`;
    for (const settings of [false, true]) {
      if (settings) await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 320)`;
      for (const id of ["a", "b", "c", "d"]) {
        await sql`DELETE FROM reading_plan WHERE book_id = ${id}`;
        const asked = (await book(id)).body.book;
        await w.placeInPlan(USER, id, "2027-Q1");
        const [view] = await sql`SELECT words, word_source FROM plan_book_words WHERE book_id = ${id}`;
        expect([id, settings, asked.words, asked.estimated])
          .toEqual([id, settings, view.words, view.word_source === "estimated"]);
      }
    }
  });

  it("reads On deck as its own level, and a book that isn't to read as no level", async () => {
    await w.placeInPlan(USER, "a", "on_deck");
    expect((await book("a")).body.book).toMatchObject({ status: "to_read", level: "on_deck", period: "on_deck" });
    await sql`UPDATE book_status SET status = 'dnf' WHERE book_id = 'e'`;
    expect((await book("e")).body.book).toMatchObject({ status: "dnf", level: null, period: null });
  });

  it("is 404 for a book that is removed or unknown, and 400 for a month or a split period", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'a'`;
    expect((await book("a")).status).toBe(404);
    expect((await book("nope")).status).toBe(404);
    expect((await preview({ bookId: "b", month: "03" })).status).toBe(400);
    // The book alone is the picker's book; with a `from` but no `to` it is a malformed preview, still 400.
    expect((await preview({ bookId: "b", from: "2027-Q1" })).status).toBe(400);
  });
});

describe("one period value, never a year apart or a month (AC-4)", () => {
  it("a move carrying a month, or a year and a quarter as separate values, answers 400 and writes nothing", async () => {
    for (const body of [
      { bookId: "a", from: "someday", to: "2027-03" },
      { bookId: "a", from: "someday", to: "2027-Q1-03" },
      { bookId: "a", from: "someday", to: "2027-Q1", month: 3 },
      { bookId: "a", from: "someday", to: "2027", quarter: 1 },
      { bookId: "a", from: "someday", year: 2027, quarter: 1 },
      { bookId: "a", from: "someday", to: "2027-Q1", year: 2027 },
    ]) {
      expect((await call("POST", body)).status, JSON.stringify(body)).toBe(400);
      expect((await preview(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, String(v)])))).status,
        `preview ${JSON.stringify(body)}`).toBe(400);
    }
    expect(await planRows()).toEqual([]);
  });

  it("an add whose destination carries a year and quarter apart, or a month, answers 400 and writes nothing", async () => {
    const statuses = await sql`SELECT * FROM book_status ORDER BY book_id`;
    for (const destination of [
      { kind: "period", year: 2027, quarter: 1 },
      { kind: "period", period: "2027", quarter: 1 },
      { kind: "period", period: "2027-03" },
      { kind: "period", period: "2027-Q1", month: 3 },
      { kind: "period", period: "on_deck" },
    ]) {
      const res = await books.POST(new Request("http://x/api/books", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ item: { use: "a" }, destination }),
      }));
      expect(res.status, JSON.stringify(destination)).toBe(400);
    }
    expect(await planRows()).toEqual([]);
    expect(await sql`SELECT * FROM book_status ORDER BY book_id`).toEqual(statuses);
  });
});

describe("Someday from the plan (AC-4)", () => {
  it("deletes the plan row, leaves book_status as it was, and its undo restores the old ordinal", async () => {
    await sql`UPDATE book_status SET rating = 4, notes = 'keep me', finished_on = '2020-05-01', finished_on_precision = 'exact'
              WHERE book_id = 'b'`;
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    const status = await sql`SELECT * FROM book_status WHERE book_id = 'b'`;

    const moved = await move("b", "2027-Q1", "someday");
    // placeInPlan stamped the row (task 5.38c): the token carries it for the undo.
    expect(moved.prior).toEqual([{ period: "2027-Q1", ordinal: 2, addedAt: expect.stringMatching(STAMP) }]);
    expect(await rowOf("b")).toEqual([]);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["c", 2]]);
    expect(await sql`SELECT * FROM book_status WHERE book_id = 'b'`).toEqual(status);
    expect((await sql`SELECT level FROM to_read_level WHERE book_id = 'b'`)[0].level).toBe("someday");

    expect((await call("DELETE", { move: moved })).status).toBe(200);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2], ["c", 3]]);
    expect(await sql`SELECT * FROM book_status WHERE book_id = 'b'`).toEqual(status);
  });

  it("its undo refuses, changing nothing, once the book is read, Unlisted, without a status or removed", async () => {
    for (const id of ["a", "b", "c"]) await w.placeInPlan(USER, id, "2027-Q1");
    const moved = await move("b", "2027-Q1", "someday");
    const rows = await planRows();
    const cases: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      ["read",
        () => sql`UPDATE book_status SET status = 'read', finished_on = '2026-01-02', finished_on_precision = 'exact' WHERE book_id = 'b'`,
        () => sql`UPDATE book_status SET status = 'to_read', finished_on = NULL, finished_on_precision = 'none' WHERE book_id = 'b'`],
      ["unlisted", () => sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'b'`,
        () => sql`UPDATE book_status SET status = 'to_read' WHERE book_id = 'b'`],
      ["no status", () => sql`DELETE FROM book_status WHERE book_id = 'b'`,
        () => sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'b', 'to_read')`],
      ["removed", () => sql`UPDATE books SET deleted_at = now() WHERE id = 'b'`,
        () => sql`UPDATE books SET deleted_at = NULL WHERE id = 'b'`],
    ];
    for (const [what, change, back] of cases) {
      await change();
      expect((await call("DELETE", { move: moved })).status, what).toBe(409);
      expect(await planRows(), what).toEqual(rows);
      await back();
    }
    // Back as the move left it, the undo goes through.
    expect((await call("DELETE", { move: moved })).status).toBe(200);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2], ["c", 3]]);
  });

  it("a crafted undo never plans an Unlisted book; a book being read moved between periods undoes as usual", async () => {
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'e'`;
    const crafted = { bookId: "e", from: "2027-Q1", to: "2028", placed: false, prior: [{ period: "2027-Q1", ordinal: 1 }] };
    expect((await call("DELETE", { move: crafted })).status).toBe(409);
    expect(await planRows()).toEqual([]);

    for (const id of ["a", "b"]) await w.placeInPlan(USER, id, "2027-Q1");
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'a'`;
    const moved = await move("a", "2027-Q1", "2028");
    expect((await call("DELETE", { move: moved })).status).toBe(200);
    expect(await quarter("2027-Q1")).toEqual([["a", 1], ["b", 2]]);
  });
});

/* ── Task 2.8: Place the unquartered ─────────────────────────────────────────────────── */

describe("Place them (task 2.8, roadmap Check, AC-1, AC-2, AC-3)", () => {
  /** 2027 holds A (100k) in Q3, and bare-year books of 200k (C), 150k (D) and 90k (B); E has no count at all. */
  beforeEach(async () => {
    await sql`UPDATE books SET word_count = v.words, word_count_source = 'stated'
              FROM (VALUES ('a', 100000), ('b', 90000), ('c', 200000), ('d', 150000)) v(id, words) WHERE books.id = v.id`;
    await w.placeInPlan(USER, "a", "2027-Q3");
    for (const id of ["b", "c", "d", "e"]) await w.placeInPlan(USER, id, "2027");
  });

  const unplaced = async (year: string) => {
    const res = await preview({ unplaced: year });
    return { status: res.status, body: await res.json() };
  };
  /** The fifth lane's count: the year's bare-year books as plan_book_words counts them. */
  const lane = async () => Number((await sql`SELECT count(*)::int AS n FROM plan_book_words
    WHERE user_id = ${USER} AND period = '2027'`)[0].n);

  it("offers the year's bare-year books largest first, the one with no count last, with each quarter's total", async () => {
    const rows = await planRows();
    const { status, body } = await unplaced("2027");
    expect(status).toBe(200);
    expect(body.books.map((b: { id: string; words: number | null }) => [b.id, b.words]))
      .toEqual([["c", 200_000], ["d", 150_000], ["b", 90_000], ["e", null]]);
    expect(body.books[0]).toMatchObject({ title: "Gamma", estimated: false });
    expect(body.quarters.map((p: { period: string; plannedWords: number }) => [p.period, p.plannedWords]))
      .toEqual([["2027-Q1", 0], ["2027-Q2", 0], ["2027-Q3", 100_000], ["2027-Q4", 0]]);
    expect(body.year).toMatchObject({ period: "2027", plannedWords: 540_000 });
    // Read only.
    expect(await planRows()).toEqual(rows);
  });

  it("is 400 for anything but a year, and a year with nothing bare is an empty list", async () => {
    for (const bad of ["2027-Q1", "on_deck", "27", ""]) expect((await unplaced(bad)).status, bad).toBe(400);
    expect((await unplaced("2028")).body.books).toEqual([]);
  });

  it("placing a book writes period 2027-Q3 at Q3's next ordinal, replacing its bare-year row, and the lane drops by one", async () => {
    expect(await lane()).toBe(4);
    expect(await rowOf("c")).toEqual([["2027", null]]);
    await move("c", "2027", "2027-Q3");
    expect(await rowOf("c")).toEqual([["2027-Q3", 2]]);
    expect(await quarter("2027-Q3")).toEqual([["a", 1], ["c", 2]]);
    expect(await lane()).toBe(3);
    // The quarter's total grew by the book's words; the year's did not move.
    expect(await total("2027-Q3")).toBe(300_000);
    expect(await total("2027")).toBe(540_000);
    expect((await unplaced("2027")).body.books.map((b: { id: string }) => b.id)).toEqual(["d", "b", "e"]);
  });

  it("stopping after one leaves every other book's bare-year row untouched", async () => {
    const others = () => sql`SELECT book_id, period, ordinal FROM reading_plan WHERE book_id <> 'c' ORDER BY book_id, period`;
    const before = await others();
    await move("c", "2027", "2027-Q1");
    expect(await others()).toEqual(before);
    for (const id of ["b", "d", "e"]) expect(await rowOf(id), id).toEqual([["2027", null]]);
  });
});
