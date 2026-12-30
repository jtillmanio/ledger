// Task 5.34, part 1 of 4 (TASK-209, D-210) against the TEST database: nothing joins a closed quarter.
// Every plan write that puts a book in a quarter goes through one check (`placeInPlan`, and `movePlan`
// when the book joins `to`), so 2.3's move, 1.4c's add, 2.7's moves and *Even out* are refused with
// the day the quarter opens and write nothing (the picker's preview writes nothing, so it isn't); a
// bare year, On deck and an open quarter still take the book. An undo is no new placement and still puts a book back; a reorder inside a
// closed quarter moves nothing in. Books already in a quarter that is now closed stay where they are.
// N is `reading_settings.plan_opens_weeks` (default 2). The pure rule is test/plan-open.test.ts.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

/** The Eastern day the writes read as today: each test sets it. */
const clock = vi.hoisted(() => ({ day: "2026-12-01" }));

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));

const sql = testSql();
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let planRoute: typeof import("../src/app/api/plan/route");
let rebalance: typeof import("../src/app/api/plan/rebalance/route");
let draft: typeof import("../src/app/api/plan/draft/route");
let series: typeof import("../src/app/api/plan/series/route");
let books: typeof import("../src/app/api/books/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  planRoute = await import("../src/app/api/plan/route");
  rebalance = await import("../src/app/api/plan/rebalance/route");
  draft = await import("../src/app/api/plan/draft/route");
  series = await import("../src/app/api/plan/series/route");
  books = await import("../src/app/api/books/route");
  bulk = await import("../src/app/api/books/bulk/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-12-01";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  for (const id of ["a", "b", "c", "d", "e", "f"]) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${`Book ${id}`}, 200000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  }
  // d and e were planned in 2027-Q2 before this task: a quarter that is closed on every day these tests use.
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'd', '2027-Q2', 1), (${USER}, 'e', '2027-Q2', 2)`;
});

/** Every plan row, as `period:id@ordinal`, in a stable order. */
const planRows = async () => (await sql<{ r: string }[]>`
  SELECT period || ':' || book_id || '@' || COALESCE(ordinal::text, '-') AS r
  FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`).map((x) => x.r);

const req = (method: string, body: unknown) =>
  new Request("http://ledger.test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function answer(res: Response) {
  return { status: res.status, body: await res.json() as Record<string, unknown> };
}

const move = async (bookId: string, from: string, to: string) => answer(await planRoute.POST(req("POST", { bookId, from, to })));

/** What a write threw, or "ok". */
async function thrown(write: Promise<unknown>) {
  try {
    await write;
  } catch (e) {
    return e;
  }
  return "ok";
}

describe("the Check: a write into 2027-Q2 is refused with its reason; 2027 and On deck are accepted (AC-1)", () => {
  it("placeInPlan into 2027-Q2 throws ClosedQuarter naming 18 Mar and writes nothing; 2027 and On deck take the book", async () => {
    const before = await planRows();
    const e = await thrown(w.placeInPlan(USER, "a", "2027-Q2"));
    expect(e).toBeInstanceOf(w.ClosedQuarter);
    expect((e as InstanceType<typeof w.ClosedQuarter>).answer()).toEqual({
      error: "Q2 2027 opens 18 Mar.", reason: "closed", period: "2027-Q2", opensOn: "2027-03-18",
    });
    expect(await planRows()).toEqual(before);

    expect(await w.placeInPlan(USER, "a", "2027")).toBe(true);
    expect(await w.placeInPlan(USER, "b", "on_deck")).toBe(true);
    expect(await planRows()).toEqual(["2027:a@-", "2027-Q2:d@1", "2027-Q2:e@2", "on_deck:b@1"]);
  });
});

describe("every way in refuses a closed quarter, naming the day it opens (AC-4)", () => {
  it("POST /api/plan moving a book into 2027-Q1 answers 409 naming 18 Dec and leaves reading_plan unchanged", async () => {
    const before = await planRows();
    const res = await move("a", "someday", "2027-Q1");
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ reason: "closed", period: "2027-Q1", opensOn: "2026-12-18" });
    expect(res.body.error).toContain("18 Dec");
    expect(await planRows()).toEqual(before);
  });

  it("the same book moves into 2027, then On deck, then 2026-Q4; from there 2027-Q1 is still refused", async () => {
    expect((await move("a", "someday", "2027")).status).toBe(200);
    expect((await move("a", "2027", "on_deck")).status).toBe(200);
    expect((await move("a", "on_deck", "2026-Q4")).status).toBe(200);
    expect(await planRows()).toEqual(["2026-Q4:a@1", "2027-Q2:d@1", "2027-Q2:e@2"]);

    // Between periods (`movePlan`): refused the same way, and a stays at 2026-Q4.
    const res = await move("a", "2026-Q4", "2027-Q1");
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("18 Dec");
    expect(await planRows()).toEqual(["2026-Q4:a@1", "2027-Q2:d@1", "2027-Q2:e@2"]);
  });

  it("the picker's preview writes nothing, so it still answers a closed quarter's figure: only the move is refused", async () => {
    const res = await answer(await planRoute.GET(new Request("http://ledger.test/api/plan?bookId=a&from=someday&to=2027-Q2")));
    expect(res.status).toBe(200);
    expect(res.body.budget).toMatchObject({ period: "2027-Q2", plannedWords: 600000 });
    expect(await planRows()).toEqual(["2027-Q2:d@1", "2027-Q2:e@2"]);
    expect((await move("a", "someday", "2027-Q2")).status).toBe(409);
  });

  it("an add with destination 2027-Q1 answers 409 naming 18 Dec; a book typed by hand is not created either", async () => {
    const before = await planRows();
    const used = await answer(await books.POST(req("POST", { item: { use: "c" }, destination: { kind: "period", period: "2027-Q1" } })));
    expect(used.status).toBe(409);
    expect(used.body.error).toContain("18 Dec");

    const hand = { hand: { title: "Fresh Book", author: "Hand Author", series: null, position: null, pages: null, words: null } };
    const typed = await answer(await books.POST(req("POST", { item: hand, destination: { kind: "period", period: "2027-Q1" } })));
    expect(typed.status).toBe(409);
    expect(await sql`SELECT id FROM books WHERE title = 'Fresh Book'`).toHaveLength(0);

    const pasted = await answer(await bulk.POST(req("POST", { items: [{ use: "c" }], destination: { kind: "period", period: "2027-Q1" } })));
    expect(pasted.status).toBe(409);
    expect(pasted.body).toMatchObject({ reason: "closed", opensOn: "2026-12-18" });
    expect(await planRows()).toEqual(before);

    // The same add into the quarter you're in is saved.
    expect((await books.POST(req("POST", { item: { use: "c" }, destination: { kind: "period", period: "2026-Q4" } }))).status).toBe(200);
    expect(await planRows()).toEqual(["2026-Q4:c@1", "2027-Q2:d@1", "2027-Q2:e@2"]);
  });

  it("a drafted quarter accepted into 2027-Q1 answers 409 naming 18 Dec, and none of its books is placed (5.61)", async () => {
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'b'`;
    const before = await planRows();
    const body = { period: "2027-Q1", books: [{ id: "a" }, { id: "b" }] };
    const res = await answer(await draft.POST(req("POST", body)));
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ reason: "closed", period: "2027-Q1", opensOn: "2026-12-18" });
    expect(await planRows()).toEqual(before);
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'b'`).toMatchObject([{ status: "unlisted" }]);

    clock.day = "2026-12-18";
    const opened = await answer(await draft.POST(req("POST", body)));
    expect(opened.status).toBe(200);
    // Its undo is no new placement: it works though the quarter is closed again.
    clock.day = "2026-12-01";
    expect((await draft.DELETE(req("DELETE", { undo: opened.body.undo }))).status).toBe(200);
    expect(await planRows()).toEqual(before);
  });

  it("a series split over 2027-Q1 and 2027 answers 409 naming 18 Dec, asked or accepted, and neither half is placed (5.63)", async () => {
    await sql`INSERT INTO book_series (id, name) VALUES ('s', 'Series')`;
    await sql`UPDATE books SET series_id = 's', series_position = CASE id WHEN 'a' THEN 1 ELSE 2 END WHERE id IN ('a', 'b')`;
    const before = await planRows();
    const closed = { reason: "closed", period: "2027-Q1", opensOn: "2026-12-18" };
    const asked = await answer(await series.GET(new Request("http://ledger.test/api?series=s&period=2027-Q1")));
    expect(asked).toMatchObject({ status: 409, body: closed });
    const body = { series: "s", period: "2027-Q1", quarter: ["a"], year: ["b"] };
    expect(await answer(await series.POST(req("POST", body)))).toMatchObject({ status: 409, body: closed });
    // The rest goes in a bare year, always open, but the split was for a quarter that isn't.
    expect(await answer(await series.POST(req("POST", { ...body, quarter: [], year: ["a", "b"] })))).toMatchObject({ status: 409, body: closed });
    expect(await planRows()).toEqual(before);

    clock.day = "2026-12-18";
    expect((await series.POST(req("POST", body))).status).toBe(200);
  });

  it("the undo of a move out of a closed quarter puts the book back at its ordinal", async () => {
    const out = await move("d", "2027-Q2", "2027");
    expect(out.status).toBe(200);
    expect(await planRows()).toEqual(["2027:d@-", "2027-Q2:e@1"]);
    const undone = await planRoute.DELETE(req("DELETE", { move: out.body.move }));
    expect(undone.status).toBe(200);
    expect(await planRows()).toEqual(["2027-Q2:d@1", "2027-Q2:e@2"]);
  });
});

describe("the setting: N is reading_settings.plan_opens_weeks", () => {
  it("with no row, 2 weeks: on 2026-12-18 2027-Q1 takes a book", async () => {
    clock.day = "2026-12-18";
    expect(await w.placeInPlan(USER, "a", "2027-Q1")).toBe(true);
  });

  it("with 0, 2027-Q1 is still closed on 2026-12-18 and opens 1 Jan", async () => {
    await sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${USER}, 0)`;
    clock.day = "2026-12-18";
    const res = await move("a", "someday", "2027-Q1");
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "Q1 2027 opens 1 Jan.", opensOn: "2027-01-01" });
    clock.day = "2027-01-01";
    expect((await move("a", "someday", "2027-Q1")).status).toBe(200);
  });
});

describe("books already in a quarter that is now closed (AC-5)", () => {
  it("keep their rows and ordinals, and reorder among themselves", async () => {
    expect(await w.placeInPlan(USER, "a", "2026-Q4")).toBe(true);
    expect(await planRows()).toEqual(["2026-Q4:a@1", "2027-Q2:d@1", "2027-Q2:e@2"]);
    expect(await w.reorderQuarter(USER, "2027-Q2", ["e", "d"])).toBe(true);
    const res = await planRoute.PATCH(req("PATCH", { bookId: "d", period: "2027-Q2", to: 1 }));
    expect(res.status).toBe(200);
    expect(await planRows()).toEqual(["2026-Q4:a@1", "2027-Q2:d@1", "2027-Q2:e@2"]);
  });

  it("a book already there doesn't join it: placing it again is the quiet false it was, not a refusal", async () => {
    expect(await w.placeInPlan(USER, "d", "2027-Q2")).toBe(false);
    const pasted = await answer(await bulk.POST(req("POST", { items: [{ use: "d" }], destination: { kind: "period", period: "2027-Q2" } })));
    expect(pasted.status).toBe(200);
    expect(await planRows()).toEqual(["2027-Q2:d@1", "2027-Q2:e@2"]);
  });

  it("the migration adds the setting and writes no reading_plan row", () => {
    const dir = join(__dirname, "..", "drizzle");
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql") && readFileSync(join(dir, f), "utf8").includes("plan_opens_weeks"));
    expect(files).toHaveLength(1);
    const up = readFileSync(join(dir, files[0]), "utf8");
    expect(up).toMatch(/ADD COLUMN "plan_opens_weeks" smallint DEFAULT 2 NOT NULL/);
    expect(up).not.toMatch(/reading_plan/i);
  });
});

describe("2.7's moves keep to open quarters", () => {
  /** a, b and c fill 2026-Q4 past its days left (600k against about 258k on 1 Dec, 117k on 18 Dec). */
  async function overfull() {
    for (const id of ["a", "b", "c"]) expect(await w.placeInPlan(USER, id, "2026-Q4")).toBe(true);
  }
  const rebalanceQuarter = async (action: string) =>
    answer(await rebalance.POST(req("POST", { action, period: "2026-Q4" })));

  it("Move the rest into the next quarter is refused whole while 2027-Q1 is closed, and moves them once it opens", async () => {
    await overfull();
    const before = await planRows();
    const res = await rebalanceQuarter("next");
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ reason: "closed", period: "2027-Q1", opensOn: "2026-12-18" });
    expect(await planRows()).toEqual(before);

    // On deck is always open.
    expect((await rebalanceQuarter("on_deck")).status).toBe(200);
    await sql`DELETE FROM reading_plan WHERE period IN ('on_deck', '2026-Q4')`;
    await overfull();

    clock.day = "2026-12-18";
    const opened = await rebalanceQuarter("next");
    expect(opened.status).toBe(200);
    expect((opened.body.moves as unknown[]).length).toBeGreaterThan(0);
    expect((await planRows()).some((r) => r.startsWith("2027-Q1:"))).toBe(true);
  });

  it("Even out the quarters is refused with the reason when it would fill a closed quarter, and moves nothing", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', '2027-Q1', 1), (${USER}, 'b', '2027-Q1', 2)`;
    const before = await planRows();
    const res = await answer(await rebalance.POST(req("POST", { action: "even", year: 2027 })));
    expect(res.status).toBe(409);
    expect(res.body.reason).toBe("closed");
    expect(await planRows()).toEqual(before);
  });

  it("an even-out's undo puts books back into a closed quarter: an undo is no new placement", async () => {
    // As an even-out of 2027 left them (say, on a day 2027-Q1 was open): d and e in 2027-Q1.
    await sql`UPDATE reading_plan SET period = '2027-Q1' WHERE period = '2027-Q2'`;
    const layout = { year: 2027, rows: [{ bookId: "d", period: "2027-Q2", ordinal: 1 }, { bookId: "e", period: "2027-Q2", ordinal: 2 }] };
    expect(await w.undoEvenOut(USER, layout)).toBe(true);
    expect(await planRows()).toEqual(["2027-Q2:d@1", "2027-Q2:e@2"]);
  });
});
