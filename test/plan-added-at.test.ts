// Task 5.38c, part 1 (TASK-225; D-220): On deck's date added. reading_plan.added_at says when a row entered its period:
// the plan helpers in src/db/plan-writes.ts stamp it as a book joins a period (placeInPlan, movePlan into a period it isn't
// in, 5.35's carry), nothing restamps it within one (a reorder, *Move to top*), and every undo puts back the value it
// took, the undo tokens carrying it (`addedAt`, only when the row had one). A loaded row has none: the column has no
// default and load.ps1's \copy names its columns. *Recommended* reads it (test/plan-recommended.test.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { quarterOf } from "../src/lib/plan-open";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** The Eastern day the writes run on, fixed so which quarters are open (task 5.34) never depends on the clock. */
const DAY = "2026-12-09";
const clock = vi.hoisted(() => ({ day: "2026-12-09" }));
/** An earlier stamp, as a row placed on 2026-10-01 has. */
const EARLIER = "2026-10-01T16:00:00.000Z";

vi.mock("@/lib/finish-date", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/finish-date")>()),
  today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let w: typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/follow-writes")
  & typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let planRoute: typeof import("../src/app/api/plan/route");
let deckedRoute: typeof import("../src/app/api/plan/decked/route");
let progressRoute: typeof import("../src/app/api/progress/book/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/follow-writes")),
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  planRoute = await import("../src/app/api/plan/route");
  deckedRoute = await import("../src/app/api/plan/decked/route");
  progressRoute = await import("../src/app/api/progress/book/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author')`;
  for (const id of ["a", "b", "c"]) {
    await sql`INSERT INTO books (id, title, author_id) VALUES (${id}, ${"Title " + id}, 'au')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  }
});

/** The row's added_at as an ISO string, null when it has none; undefined when there is no row. */
async function stamp(id: string, period: string): Promise<string | null | undefined> {
  const [row] = await sql`SELECT added_at FROM reading_plan WHERE user_id = ${USER} AND book_id = ${id} AND period = ${period}`;
  return row ? (row.added_at === null ? null : (row.added_at as Date).toISOString()) : undefined;
}

/** A plan row written as a load writes it, with no added_at, or with `addedAt` as if placed then. */
async function row(id: string, period: string, ordinal: number | null, addedAt: string | null = null) {
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at)
    VALUES (${USER}, ${id}, ${period}, ${ordinal}, ${addedAt}::timestamptz)`;
}

const dbNow = async () => ((await sql`SELECT clock_timestamp() AS t`)[0].t as Date).getTime();

describe("the column (AC-1, AC-3)", () => {
  it("is a nullable timestamptz with no default, so a loaded On deck row has none", async () => {
    const [col] = await sql`
      SELECT data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_name = 'reading_plan' AND column_name = 'added_at'`;
    expect(col).toEqual({ data_type: "timestamp with time zone", is_nullable: "YES", column_default: null });
    // load.ps1's \copy names user_id, book_id, period and ordinal only: the row a load writes.
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', 'on_deck', 1)`;
    expect(await stamp("a", "on_deck")).toBeNull();
  });
});

describe("the plan helpers stamp a book joining a period (AC-3)", () => {
  it("placeInPlan on On deck stamps added_at with the time of the write", async () => {
    const before = await dbNow();
    expect(await w.placeInPlan(USER, "a", "on_deck")).toBe(true);
    const after = await dbNow();
    const at = new Date((await stamp("a", "on_deck"))!).getTime();
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(after);
  });

  it("a quarter row is stamped too", async () => {
    const quarter = quarterOf(DAY);
    const before = await dbNow();
    expect(await w.placeInPlan(USER, "a", quarter)).toBe(true);
    expect(new Date((await stamp("a", quarter))!).getTime()).toBeGreaterThanOrEqual(before);
  });

  it("a reorder within On deck leaves it: moveInQuarter, reorderQuarter", async () => {
    await row("a", "on_deck", 1, EARLIER);
    await row("b", "on_deck", 2, null);
    await row("c", "on_deck", 3, "2026-11-01T17:00:00.000Z");
    expect(await w.moveInQuarter(USER, "c", "on_deck", 1)).toBe(1);
    expect(await w.reorderQuarter(USER, "on_deck", ["b", "a", "c"])).toBe(true);
    expect(await w.moveInQuarter(USER, "c", "on_deck", 1)).toBe(1);
    expect([await stamp("a", "on_deck"), await stamp("b", "on_deck"), await stamp("c", "on_deck")])
      .toEqual([EARLIER, null, "2026-11-01T17:00:00.000Z"]);
  });

  it("taking a book out closes the gap and leaves the others' stamps", async () => {
    await row("a", "on_deck", 1, EARLIER);
    await row("b", "on_deck", 2, "2026-11-01T17:00:00.000Z");
    expect(await w.takeOutOfPlan(USER, "a", "on_deck")).toBe(true);
    expect(await stamp("b", "on_deck")).toBe("2026-11-01T17:00:00.000Z");
  });
});

describe("a move and its undo (AC-3)", () => {
  it("moving a book from 2027-Q1 to On deck stamps it anew; the move's Undo restores the old value", async () => {
    await row("a", "2027-Q1", 1, EARLIER);
    const before = await dbNow();
    const move = (await w.planMove(USER, "a", "2027-Q1", "on_deck"))!;
    expect(move.prior).toEqual([{ period: "2027-Q1", ordinal: 1, addedAt: EARLIER }]);
    expect(new Date((await stamp("a", "on_deck"))!).getTime()).toBeGreaterThanOrEqual(before);
    expect(await w.undoPlanMove(USER, move)).toBe(true);
    expect(await stamp("a", "on_deck")).toBeUndefined();
    expect(await stamp("a", "2027-Q1")).toBe(EARLIER);
  });

  it("a move onto a period the book is already in keeps that row's stamp; the undo puts the other back with its own", async () => {
    await row("a", "2027", null, EARLIER);
    await row("a", "on_deck", 1, "2026-11-01T17:00:00.000Z");
    const move = (await w.planMove(USER, "a", "2027", "on_deck"))!;
    expect(move.placed).toBe(false);
    expect(await stamp("a", "on_deck")).toBe("2026-11-01T17:00:00.000Z");
    expect(await w.undoPlanMove(USER, move)).toBe(true);
    expect(await stamp("a", "2027")).toBe(EARLIER);
  });

  it("a row with no stamp moves and comes back with none, and its token names none (a loaded row's)", async () => {
    await row("a", "2027-Q1", 1, null);
    const move = (await w.planMove(USER, "a", "2027-Q1", "2027"))!;
    expect(move.prior).toEqual([{ period: "2027-Q1", ordinal: 1 }]);
    expect(await w.undoPlanMove(USER, move)).toBe(true);
    expect(await stamp("a", "2027-Q1")).toBeNull();
  });

  it("through the route: POST answers the stamp in the token, and DELETE with it puts it back", async () => {
    await row("a", "2027-Q1", 1, EARLIER);
    const call = (method: "POST" | "DELETE", body: unknown) =>
      planRoute[method](new Request("http://test/api/plan", { method, body: JSON.stringify(body) }));
    const res = await call("POST", { bookId: "a", from: "2027-Q1", to: "on_deck" });
    expect(res.status).toBe(200);
    const { move } = await res.json();
    expect(move.prior).toEqual([{ period: "2027-Q1", ordinal: 1, addedAt: EARLIER }]);
    expect((await call("DELETE", { move })).status).toBe(200);
    expect(await stamp("a", "2027-Q1")).toBe(EARLIER);
  });

  it("parsePlanMove keeps a stamp and refuses one that isn't a time", () => {
    const isEnd = (v: unknown): v is string => typeof v === "string";
    const base = { bookId: "a", from: "2027-Q1", to: "on_deck", placed: true };
    expect(w.parsePlanMove({ ...base, prior: [{ period: "2027-Q1", ordinal: 1, addedAt: EARLIER }] }, isEnd)?.prior)
      .toEqual([{ period: "2027-Q1", ordinal: 1, addedAt: EARLIER }]);
    expect(w.parsePlanMove({ ...base, prior: [{ period: "2027-Q1", ordinal: 1 }] }, isEnd)?.prior)
      .toEqual([{ period: "2027-Q1", ordinal: 1 }]);
    for (const addedAt of ["yesterday", 5, "", true]) {
      expect(w.parsePlanMove({ ...base, prior: [{ period: "2027-Q1", ordinal: 1, addedAt }] }, isEnd), String(addedAt))
        .toBeUndefined();
    }
  });
});

describe("the other undos put back the stamp they took (AC-3)", () => {
  it("a park's undo puts each plan row back with its stamp", async () => {
    await row("a", "on_deck", 1, EARLIER);
    await row("a", "2027", null, null);
    const change = (await w.saveBookStatus(USER, { bookId: "a", status: "parked" }))!;
    expect(change.unplanned).toEqual(expect.arrayContaining([
      { period: "on_deck", ordinal: 1, addedAt: EARLIER }, { period: "2027", ordinal: null },
    ]));
    expect(await stamp("a", "on_deck")).toBeUndefined();
    expect(await w.undoBookStatus(USER, change)).toBe(true);
    expect([await stamp("a", "on_deck"), await stamp("a", "2027")]).toEqual([EARLIER, null]);
  });

  it("the take-back's undo puts a decked book back On deck with the stamp it had", async () => {
    await row("b", "on_deck", 1, "2026-11-01T17:00:00.000Z");
    await row("a", "on_deck", 2, EARLIER);
    const call = (method: "POST" | "DELETE", decked: unknown) =>
      deckedRoute[method](new Request("http://test/api/plan/decked", { method, body: JSON.stringify({ decked }) }));
    const res = await call("POST", { bookId: "a", ordinal: 2, prior: "to_read" });
    expect(res.status).toBe(200);
    const { decked } = await res.json();
    expect(decked).toEqual({ bookId: "a", ordinal: 2, prior: "to_read", addedAt: EARLIER });
    expect(await stamp("a", "on_deck")).toBeUndefined();
    expect((await call("DELETE", decked)).status).toBe(200);
    expect(await stamp("a", "on_deck")).toBe(EARLIER);
  });

  it("through the status route: a park answers each row's stamp, and its undo puts them back", async () => {
    await row("a", "on_deck", 1, EARLIER);
    const call = (method: "POST" | "DELETE", body: unknown) =>
      progressRoute[method](new Request("http://test/api/progress/book", { method, body: JSON.stringify(body) }));
    const res = await call("POST", { bookId: "a", status: "parked" });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.unplanned).toEqual([{ period: "on_deck", ordinal: 1, addedAt: EARLIER }]);
    expect((await call("DELETE", { change: { ...change, unplanned: [{ period: "on_deck", ordinal: 1, addedAt: "soon" }] } })).status)
      .toBe(400);
    expect((await call("DELETE", { change })).status).toBe(200);
    expect(await stamp("a", "on_deck")).toBe(EARLIER);
  });

  it("isDecked keeps a stamp and refuses one that isn't a time", () => {
    expect(w.isDecked({ bookId: "a", ordinal: 1, prior: null, addedAt: EARLIER })).toBe(true);
    expect(w.isDecked({ bookId: "a", ordinal: 1, prior: null })).toBe(true);
    for (const addedAt of ["soon", 5, ""]) expect(w.isDecked({ bookId: "a", ordinal: 1, prior: null, addedAt })).toBe(false);
  });
});

describe("the carry and Even out (AC-3)", () => {
  it("5.35's carry stamps a book joining the quarter you're in; its undo puts back the ended quarter's stamp", async () => {
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'a'`;
    await row("a", "2026-Q3", 1, EARLIER);
    const before = await dbNow();
    const carry = (await w.carryEndedQuarter(USER, DAY))!;
    expect(carry).toMatchObject({ quarter: "2026-Q3", into: "2026-Q4" });
    expect(carry.moves[0].prior).toEqual([{ period: "2026-Q3", ordinal: 1, addedAt: EARLIER }]);
    expect(new Date((await stamp("a", "2026-Q4"))!).getTime()).toBeGreaterThanOrEqual(before);
    expect(await w.undoPlanMoves(USER, carry.moves)).toBe(true);
    expect([await stamp("a", "2026-Q3"), await stamp("a", "2026-Q4")]).toEqual([EARLIER, undefined]);
  });

  it("Even out moves books between quarters and each keeps its stamp; so does its undo", async () => {
    await sql`UPDATE books SET word_count = 300000, word_count_source = 'stated' WHERE id IN ('a', 'b')`;
    // Late September, with Q4 open: only the quarter you're in and the later one share out (task 5.68).
    clock.day = "2026-09-20";
    await row("a", "2026-Q3", 1, null);
    await row("b", "2026-Q3", 2, EARLIER);
    const layout = (await w.evenOutQuarters(USER, 2026))!;
    clock.day = DAY;
    const now = await sql`SELECT book_id, period, added_at FROM reading_plan WHERE user_id = ${USER} ORDER BY book_id`;
    // Two books of 300k over two quarters: b moved.
    expect(now.map((r) => [r.book_id, r.period])).toEqual([["a", "2026-Q3"], ["b", "2026-Q4"]]);
    expect([await stamp("a", "2026-Q3"), await stamp("b", "2026-Q4")]).toEqual([null, EARLIER]);
    expect(await w.undoEvenOut(USER, layout)).toBe(true);
    expect([await stamp("a", "2026-Q3"), await stamp("b", "2026-Q3")]).toEqual([null, EARLIER]);
  });
});
