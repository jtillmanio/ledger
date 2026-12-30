// Task 5.35, part 1 of 2 (TASK-213, D-210) against the TEST database: closing a quarter. When a quarter has ended, the
// books in hand (Reading, Listening, a planned reread being read) carry into the quarter you're in, to its top, once;
// every To read book left in it is decided (Next quarter, On deck, Someday, Park), each with an undo; and the review is due
// while any is left. The roadmap Check's `npm test` half is the first describe; TASK-214 draws the screens.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { UndoProvider } from "../src/components/Undo";
import { endedQuarter, quarterBefore, quarterStart } from "../src/lib/quarter-close";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// The decisions go through planMove, whose open-quarter check reads today(): each test sets the day it is about.
const clock = vi.hoisted(() => ({ day: "2027-01-01" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));
// The dashboard draws client components (the thumb bar, the status control) outside an app.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/books",
  useSearchParams: () => new URLSearchParams(),
}));

const sql = testSql();
let q: typeof import("../src/db/plan-queries");
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let route: typeof import("../src/app/api/plan/close/route");
let statusRoute: typeof import("../src/app/api/progress/book/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-queries");
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  route = await import("../src/app/api/plan/close/route");
  statusRoute = await import("../src/app/api/progress/book/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2027-01-01";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
});

type Status = "to_read" | "reading" | "listening" | "read" | "dnf";

/** A book with its status and, when given, its plan row (a planned reread's `reread`) and when its read began. */
async function book(id: string, status: Status, period: string | null, ordinal: number | null, x: { reread?: boolean; started?: string } = {}) {
  await sql`INSERT INTO books (id, title) VALUES (${id}, ${"Title " + id})`;
  await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
    VALUES (${USER}, ${id}, ${status}, ${x.started ?? null}, ${x.started ? "exact" : "none"})`;
  if (period) {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, ${id}, ${period}, ${ordinal}, ${x.reread ?? false})`;
  }
}

/** A period's plan as `[book, ordinal]`, in order. */
const plan = async (period: string) => (await sql<{ book_id: string; ordinal: number }[]>`
  SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = ${period} ORDER BY ordinal`)
  .map((r) => [r.book_id, r.ordinal]);
const statusOf = async (id: string) => (await sql<{ status: string }[]>`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${id}`)[0]?.status;

/**
 * The roadmap Check's fixture: 2026-Q4 holds two Read books, A Reading (third), C Read, B Listening (fifth), then To read
 * E and F; 2027-Q1 holds To read G and H. A and B were started in December.
 */
async function checkFixture() {
  await book("d1", "read", "2026-Q4", 1);
  await book("d2", "read", "2026-Q4", 2);
  await book("a", "reading", "2026-Q4", 3, { started: "2026-12-10" });
  await book("c", "read", "2026-Q4", 4);
  await book("b", "listening", "2026-Q4", 5, { started: "2026-12-20" });
  await book("e", "to_read", "2026-Q4", 6);
  await book("f", "to_read", "2026-Q4", 7);
  await book("g", "to_read", "2027-Q1", 1);
  await book("h", "to_read", "2027-Q1", 2);
}

const call = async (method: "POST" | "DELETE", body: unknown) => {
  const req = new Request("http://x/api/plan/close", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = await (method === "POST" ? route.POST(req) : route.DELETE(req));
  return { status: res.status, json: await res.json() };
};

describe("which quarter has just ended", () => {
  it("is the one before the quarter the day is in, until that quarter ends too", () => {
    expect(endedQuarter("2027-01-01")).toBe("2026-Q4");
    expect(endedQuarter("2027-03-31")).toBe("2026-Q4");
    expect(endedQuarter("2027-04-01")).toBe("2027-Q1");
    expect(endedQuarter("2026-12-31")).toBe("2026-Q3");
    expect(quarterBefore("2027-Q1")).toBe("2026-Q4");
    expect(quarterBefore("2027-Q3")).toBe("2027-Q2");
    expect(quarterStart("2027-Q1")).toBe("2027-01-01");
    expect(quarterStart("2026-Q4")).toBe("2026-10-01");
  });
});

describe("the roadmap Check, npm test half (AC-1)", () => {
  it("the carry puts A, B, G and H in 2027-Q1 at 1-4 and leaves C, E and F in 2026-Q4; a second run changes nothing; its undo restores both quarters exactly", async () => {
    await checkFixture();
    const before = { q4: await plan("2026-Q4"), q1: await plan("2027-Q1") };

    const carry = await w.carryEndedQuarter(USER, "2027-01-01");
    expect(carry).toMatchObject({ quarter: "2026-Q4", into: "2027-Q1" });
    expect(carry!.moves.map((m) => m.bookId)).toEqual(["a", "b"]);
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["b", 2], ["g", 3], ["h", 4]]);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3], ["e", 4], ["f", 5]]);
    // The carried books keep their status: in hand, now in the quarter you're in.
    expect(await statusOf("a")).toBe("reading");
    expect(await statusOf("b")).toBe("listening");

    // Again: nothing in hand is left in the ended quarter, so nothing is written.
    const after = { q4: await plan("2026-Q4"), q1: await plan("2027-Q1") };
    expect(await w.carryEndedQuarter(USER, "2027-01-01")).toBeNull();
    expect({ q4: await plan("2026-Q4"), q1: await plan("2027-Q1") }).toEqual(after);

    // Its undo, in one: both quarters read exactly as before.
    expect(await w.undoPlanMoves(USER, carry!.moves)).toBe(true);
    expect({ q4: await plan("2026-Q4"), q1: await plan("2027-Q1") }).toEqual(before);
  });

  it("the review is due and lists E and F; E Next quarter lands fifth, F Someday has no plan row and stays To read; then it is not due", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");

    const review = await q.quarterClose(USER, "2027-01-01");
    expect(review).toMatchObject({ quarter: "2026-Q4", into: "2027-Q1", due: true });
    expect(review.decide.map((b) => [b.id, b.ordinal])).toEqual([["e", 4], ["f", 5]]);
    // The books in hand the new quarter began with: A and B (started before 2027-01-01), in their plan order.
    expect(review.carried.map((b) => [b.id, b.ordinal])).toEqual([["a", 1], ["b", 2]]);

    const next = await call("POST", { bookId: "e", to: "next" });
    expect(next.status).toBe(200);
    expect(next.json.move).toMatchObject({ bookId: "e", from: "2026-Q4", to: "2027-Q1", placed: true });
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["b", 2], ["g", 3], ["h", 4], ["e", 5]]);
    expect((await q.quarterClose(USER, "2027-01-01")).due).toBe(true);

    const someday = await call("POST", { bookId: "f", to: "someday" });
    expect(someday.status).toBe(200);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3]]);
    expect(await sql`SELECT 1 FROM reading_plan WHERE book_id = 'f'`).toHaveLength(0);
    expect(await statusOf("f")).toBe("to_read");
    expect(await q.quarterClose(USER, "2027-01-01")).toMatchObject({ due: false, decide: [] });
  });

  it("GET answers the review the query does", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");
    const res = await route.GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ quarter: "2026-Q4", into: "2027-Q1", due: true });
    expect(body.decide.map((b: { id: string }) => b.id)).toEqual(["e", "f"]);
  });
});

describe("the carry runs once, from the new quarter's first day (AC-2)", () => {
  it("on 2026-12-31 it moves nothing: the quarter that ended is 2026-Q3, which holds nothing in hand", async () => {
    await checkFixture();
    const before = { q4: await plan("2026-Q4"), q1: await plan("2027-Q1") };
    expect(await w.carryEndedQuarter(USER, "2026-12-31")).toBeNull();
    expect({ q4: await plan("2026-Q4"), q1: await plan("2027-Q1") }).toEqual(before);
  });

  it("two first requests on 2027-01-01 make one carry: each carried book once, ordinals contiguous", async () => {
    await checkFixture();
    const results = await Promise.all([w.carryEndedQuarter(USER, "2027-01-01"), w.carryEndedQuarter(USER, "2027-01-01")]);
    expect(results.filter((r) => r !== null)).toHaveLength(1);
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["b", 2], ["g", 3], ["h", 4]]);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3], ["e", 4], ["f", 5]]);
  });

  it("a carried book already planned in the new quarter just leaves the old one and keeps its place", async () => {
    await book("a", "reading", "2026-Q4", 1, { started: "2026-12-10" });
    await book("x", "to_read", "2027-Q1", 1);
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', '2027-Q1', 2)`;
    const carry = await w.carryEndedQuarter(USER, "2027-01-01");
    expect(carry!.moves[0]).toMatchObject({ bookId: "a", placed: false });
    expect(await plan("2027-Q1")).toEqual([["x", 1], ["a", 2]]);
    expect(await plan("2026-Q4")).toEqual([]);
    expect(await w.undoPlanMoves(USER, carry!.moves)).toBe(true);
    expect(await plan("2026-Q4")).toEqual([["a", 1]]);
    expect(await plan("2027-Q1")).toEqual([["x", 1], ["a", 2]]);
  });
});

describe("the books dashboard's first render carries (the manual check)", () => {
  const render = async () => {
    const { default: Books } = await import("../src/app/books/page");
    return renderToStaticMarkup(createElement(UndoProvider, null, await Books()));
  };

  it("on 2027-01-01 the first load moves the books in hand to 2027-Q1's top; a load on 2026-12-31 moves nothing", async () => {
    await checkFixture();
    clock.day = "2026-12-31";
    await render();
    expect(await plan("2027-Q1")).toEqual([["g", 1], ["h", 2]]);
    clock.day = "2027-01-01";
    await render();
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["b", 2], ["g", 3], ["h", 4]]);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3], ["e", 4], ["f", 5]]);
    await render();
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["b", 2], ["g", 3], ["h", 4]]);
  });
});

describe("what carries, and what stays (AC-3)", () => {
  it("a planned reread being read carries with its reread flag, through the route's undo too; a Stopped book stays; the remainder is 1…N", async () => {
    await book("a", "reading", "2026-Q4", 1, { started: "2026-12-10" });
    await book("r", "reading", "2026-Q4", 2, { reread: true, started: "2026-12-12" });
    await book("s", "dnf", "2026-Q4", 3);
    await book("e", "to_read", "2026-Q4", 4);
    await book("g", "to_read", "2027-Q1", 1);

    const carry = await w.carryEndedQuarter(USER, "2027-01-01");
    expect(carry!.moves.map((m) => [m.bookId, m.reread ?? false])).toEqual([["a", false], ["r", true]]);
    expect(await plan("2027-Q1")).toEqual([["a", 1], ["r", 2], ["g", 3]]);
    expect(await sql`SELECT reread FROM reading_plan WHERE book_id = 'r'`).toEqual([{ reread: true }]);
    // The Stopped book stays, and the quarter closes up.
    expect(await plan("2026-Q4")).toEqual([["s", 1], ["e", 2]]);

    // The route's undo takes the carry's moves back, the reread's row as the reread it was.
    const undone = await call("DELETE", { moves: JSON.parse(JSON.stringify(carry!.moves)) });
    expect(undone.status).toBe(200);
    expect(await plan("2026-Q4")).toEqual([["a", 1], ["r", 2], ["s", 3], ["e", 4]]);
    expect(await sql`SELECT reread FROM reading_plan WHERE book_id = 'r'`).toEqual([{ reread: true }]);
    expect(await plan("2027-Q1")).toEqual([["g", 1]]);
  });

  it("a removed book, a Read book and a bare-year book are carried by no one", async () => {
    await book("gone", "reading", "2026-Q4", 1, { started: "2026-12-10" });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'gone'`;
    await book("done", "read", "2026-Q4", 2);
    await book("year", "reading", "2027", null);
    expect(await w.carryEndedQuarter(USER, "2027-01-01")).toBeNull();
    expect(await plan("2026-Q4")).toEqual([["gone", 1], ["done", 2]]);
  });
});

describe("a decision on a book left behind, and its undo (AC-4)", () => {
  it("On deck joins On deck's end and its undo puts the book back in 2026-Q4 at its ordinal, To read", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");
    await book("z", "to_read", "on_deck", 1);
    const before = await plan("2026-Q4");

    const { status, json } = await call("POST", { bookId: "e", to: "on_deck" });
    expect(status).toBe(200);
    expect(await plan("on_deck")).toEqual([["z", 1], ["e", 2]]);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3], ["f", 4]]);

    expect((await call("DELETE", { move: json.move })).status).toBe(200);
    expect(await plan("2026-Q4")).toEqual(before);
    expect(await plan("on_deck")).toEqual([["z", 1]]);
    expect(await statusOf("e")).toBe("to_read");
  });

  it("Park writes parked and removes the plan row, and the status route's undo of its change puts both back", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");
    const before = await plan("2026-Q4");

    const { status, json } = await call("POST", { bookId: "f", to: "park" });
    expect(status).toBe(200);
    expect(await statusOf("f")).toBe("parked");
    expect(await sql`SELECT 1 FROM reading_plan WHERE book_id = 'f'`).toHaveLength(0);
    expect(await plan("2026-Q4")).toEqual([["d1", 1], ["d2", 2], ["c", 3], ["e", 4]]);

    const undo = await statusRoute.DELETE(new Request("http://x/api/progress/book", {
      method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ change: json.change }),
    }));
    expect(undo.status).toBe(200);
    expect(await statusOf("f")).toBe("to_read");
    expect(await plan("2026-Q4")).toEqual(before);
  });

  it("Someday's undo puts the row back where it was; Next quarter's undo takes it out of the quarter you're in", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");
    const before = { q4: await plan("2026-Q4"), q1: await plan("2027-Q1") };

    const someday = await call("POST", { bookId: "e", to: "someday" });
    expect((await call("DELETE", { move: someday.json.move })).status).toBe(200);
    expect(await plan("2026-Q4")).toEqual(before.q4);

    const next = await call("POST", { bookId: "e", to: "next" });
    expect((await call("DELETE", { move: next.json.move })).status).toBe(200);
    expect({ q4: await plan("2026-Q4"), q1: await plan("2027-Q1") }).toEqual(before);
  });

  it("a book that isn't To read in the ended quarter answers 404 and writes nothing; a bad verb answers 400", async () => {
    await checkFixture();
    const before = { q4: await plan("2026-Q4"), q1: await plan("2027-Q1") };
    // G is in the quarter you're in, C is Read, A is Reading, and nothing is called nobody.
    for (const bookId of ["g", "c", "a", "nobody"]) {
      for (const to of ["next", "on_deck", "someday", "park"]) {
        expect((await call("POST", { bookId, to })).status, `${bookId} ${to}`).toBe(404);
      }
    }
    expect({ q4: await plan("2026-Q4"), q1: await plan("2027-Q1") }).toEqual(before);
    expect(await statusOf("g")).toBe("to_read");
    expect(await statusOf("c")).toBe("read");
    expect(await statusOf("a")).toBe("reading");
    expect((await call("POST", { bookId: "e", to: "tomorrow" })).status).toBe(400);
    expect((await call("POST", { to: "next" })).status).toBe(400);
    expect((await call("DELETE", {})).status).toBe(400);
  });
});

describe("when the review is due (AC-5)", () => {
  it("with every leftover book decided it is not due, and a quarter holding only Read books is not due", async () => {
    await checkFixture();
    await w.carryEndedQuarter(USER, "2027-01-01");
    for (const bookId of ["e", "f"]) expect((await call("POST", { bookId, to: "on_deck" })).status).toBe(200);
    expect((await q.quarterClose(USER, "2027-01-01")).due).toBe(false);

    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
    await book("r1", "read", "2026-Q4", 1);
    await book("r2", "read", "2026-Q4", 2);
    expect(await q.quarterClose(USER, "2027-01-01")).toMatchObject({ due: false, decide: [], carried: [] });
  });

  it("is about the quarter just ended only: a To read book left two quarters back doesn't count", async () => {
    await book("old", "to_read", "2026-Q3", 1);
    await book("e", "to_read", "2026-Q4", 1);
    expect((await q.quarterClose(USER, "2027-01-01")).decide.map((b) => b.id)).toEqual(["e"]);
    expect((await q.quarterClose(USER, "2027-04-01")).decide).toEqual([]);
  });
});
