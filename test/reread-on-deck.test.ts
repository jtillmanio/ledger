// Task 5.39, part 1 of 2 (TASK-220, D-218 amending D-206's *never On deck*), against the TEST database: a
// Read book can be put On deck as a reread. It is 5.26's `reading_plan` row with `reread` set, at `on_deck`,
// joining On deck's end (5.33's rank) and counting against nothing; the book stays Read with its finish and
// its rank. Every reader that lists On deck lists it in its rank with a reread flag: the dashboard's
// `onDeck`, Status → Up next's `booksUpNext`, the Library's `sort=plan` and `plan_suggestions`' On deck
// group. *Read again* takes it off On deck (a book in hand has left the queue) and its undo puts it back;
// a reread planned in a quarter keeps its row when started (5.26). The browser half is TASK-221's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

/** A plan row's date added in an undo token (task 5.38c): an ISO time, as toISOString writes it. */
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const USER = "test-user";
/** The roadmap Check's day: 2027-Q1 is open (5.34: the next quarter opens two weeks before it starts). */
const DAY = "2026-12-20";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// Today is fixed, and the open-quarter rule (src/lib/plan-open.ts) runs as it does live.
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => DAY }));

const sql = testSql();
let plan: typeof import("../src/app/api/plan/route");
let progress: typeof import("../src/app/api/progress/book/route");
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/book-status-queries")
  & typeof import("../src/db/library-queries")
  & typeof import("../src/db/plan-pick-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  plan = await import("../src/app/api/plan/route");
  progress = await import("../src/app/api/progress/book/route");
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/book-status-queries")),
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/plan-pick-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES
    ('a', 'Alpha', 50000, 'stated'), ('b', 'Bravo', 60000, 'stated'), ('k', 'Kilo', 70000, 'stated'),
    ('r', 'Reread Me', 100000, 'stated'), ('x', 'Xray Done', 80000, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
    (${USER}, 'a', 'to_read'), (${USER}, 'b', 'to_read'), (${USER}, 'k', 'to_read')`;
  // Reread Me was read in 2024, ranked first that year; Xray Done was read too, and is planned for nothing.
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
    (${USER}, 'r', 'read', '2024-05-01', 'exact'), (${USER}, 'x', 'read', '2025-03-01', 'exact')`;
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank) VALUES
    (${USER}, 'r', '2024-05-01', 'exact', 1), (${USER}, 'x', '2025-03-01', 'exact', NULL)`;
  // Two books On deck; Kilo is planned in 2027-Q1, so the plan has a capacity to compare.
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
    (${USER}, 'a', 'on_deck', 1), (${USER}, 'b', 'on_deck', 2), (${USER}, 'k', '2027-Q1', 1)`;
});

const json = { "content-type": "application/json" };
const send = (handler: (r: Request) => Promise<Response>, method: string, url: string, body: unknown) =>
  handler(new Request(`http://ledger.test${url}`, { method, headers: json, body: JSON.stringify(body) }));
const planPost = (body: unknown) => send(plan.POST, "POST", "/api/plan", body);
const planPatch = (body: unknown) => send(plan.PATCH, "PATCH", "/api/plan", body);
const planDelete = (move: unknown) => send(plan.DELETE, "DELETE", "/api/plan", { move });
const statusPost = (body: unknown) => send(progress.POST, "POST", "/api/progress/book", body);
const statusDelete = (change: unknown) => send(progress.DELETE, "DELETE", "/api/progress/book", { change });

/** Every plan row, `book:period:ordinal[:reread]`, in a fixed order. */
async function rows() {
  return (await sql`SELECT book_id, period, ordinal, reread FROM reading_plan ORDER BY period, ordinal NULLS LAST, book_id`)
    .map((r) => `${r.book_id}:${r.period}:${r.ordinal ?? "-"}${r.reread ? ":reread" : ""}`);
}

/** Reread Me's status row and reads, as a string: what planning it may never change. */
async function readState() {
  const [s] = await sql`SELECT status, finished_on::text, finished_on_precision FROM book_status WHERE book_id = 'r'`;
  const reads = await sql`SELECT id, finished_on::text, year_rank, reread_of FROM read_events WHERE book_id = 'r' ORDER BY id`;
  return JSON.stringify({ s, reads });
}

/** Every row `plan_capacity` has on DAY, as a string. */
async function capacity() {
  return JSON.stringify(await sql`SELECT * FROM plan_capacity_on(${DAY}::date) WHERE user_id = ${USER} ORDER BY period`);
}

async function planOnDeck() {
  const res = await planPost({ bookId: "r", from: "someday", to: "on_deck" });
  expect(res.status).toBe(200);
  return (await res.json()).move;
}

const deck = ["a:on_deck:1", "b:on_deck:2"];
const third = [...deck, "r:on_deck:3:reread"];
const kilo = "k:2027-Q1:1";

describe("a Read book On deck as a reread (AC-1, the npm test half of the roadmap Check)", () => {
  it("joins On deck third, a reread, Read and ranked; onDeck lists it; capacity unchanged; to 2027-Q1 and back; Read again", async () => {
    const before = await readState();
    const room = await capacity();

    const move = await planOnDeck();
    expect(move).toMatchObject({ bookId: "r", from: "someday", to: "on_deck", placed: true, prior: [], reread: true });
    expect(await rows()).toEqual([kilo, ...third]);
    expect(await readState()).toBe(before);

    const { rows: listed, total } = await q.onDeck(USER, 10);
    expect(listed.map((b) => [b.id, b.ordinal, b.reread])).toEqual([["a", 1, false], ["b", 2, false], ["r", 3, true]]);
    expect(total).toBe(3);
    expect(await capacity()).toBe(room);

    // Into the open 2027-Q1 it stays a reread, and On deck closes up; the undo puts it back third.
    const res = await planPost({ bookId: "r", from: "on_deck", to: "2027-Q1" });
    expect(res.status).toBe(200);
    const toQ1 = (await res.json()).move;
    expect(toQ1).toMatchObject({ from: "on_deck", to: "2027-Q1", reread: true });
    expect(await rows()).toEqual([kilo, "r:2027-Q1:2:reread", ...deck]);
    expect((await planDelete(toQ1)).status).toBe(200);
    expect(await rows()).toEqual([kilo, ...third]);

    // *Read again*: Reading, and no plan row left.
    expect((await statusPost({ bookId: "r", status: "reading" })).status).toBe(200);
    const [s] = await sql`SELECT status FROM book_status WHERE book_id = 'r'`;
    expect(s.status).toBe("reading");
    expect(await sql`SELECT 1 FROM reading_plan WHERE book_id = 'r'`).toHaveLength(0);
    expect(await rows()).toEqual([kilo, ...deck]);
  });
});

describe("every On deck reader lists it in its rank, flagged (AC-2)", () => {
  it("booksUpNext, the Library's plan sort and plan_suggestions list it third with the flag, and in no other group", async () => {
    await planOnDeck();

    const { planned } = await q.booksUpNext(USER);
    const onDeck = planned.filter((b) => b.level === "on_deck");
    expect(onDeck.map((b) => [b.id, b.ordinal, b.reread])).toEqual([["a", 1, false], ["b", 2, false], ["r", 3, true]]);
    expect(planned.find((b) => b.id === "k")?.reread).toBe(false);
    // Up next's row draws a status control from these (task 5.39, TASK-221): the reread is Read with its finish, a plain row To read.
    expect(onDeck.map((b) => [b.id, b.status, b.finished_on, b.finished_on_precision])).toEqual([
      ["a", "to_read", null, "none"], ["b", "to_read", null, "none"], ["r", "read", "2024-05-01", "exact"],
    ]);

    // The Library's plan order: the dated book, then On deck in its rank, then the rest (task 5.33).
    const library = await q.listBooks(USER, { sort: "plan", dir: "asc" });
    expect(library.slice(0, 4).map((b) => [b.id, b.reread])).toEqual([["k", false], ["a", false], ["b", false], ["r", true]]);
    expect(library.find((b) => b.id === "x")?.reread).toBe(false);

    const suggested = (await q.planSuggestionViews(USER, "2027-Q1", DAY)).byReason;
    const group = suggested.filter((s) => s.reason === "on_deck");
    expect(group.map((s) => [s.id, s.rank, s.reread])).toEqual([["a", 1, false], ["b", 2, false], ["r", 3, true]]);
    // Its row says where it is, so the sheet's *Move here* moves the reread from On deck.
    expect(group[2]).toMatchObject({ status: "read", period: "on_deck" });
    expect(suggested.filter((s) => s.id === "r")).toHaveLength(1);
    expect(suggested.map((s) => s.id)).not.toContain("x");
  });

  it("plan_suggestions for a year still lists it when it has a done row in that year", async () => {
    // Read where it was planned in 2027-Q2: a done row, which a year's suggestions don't count against it (5.26's rule).
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'r', '2027-Q2', 1)`;
    await planOnDeck();
    const group = (await q.planSuggestionViews(USER, "2027", DAY)).byReason.filter((s) => s.reason === "on_deck");
    expect(group.map((s) => s.id)).toEqual(["a", "b", "r"]);
  });

  it("the overage moves to On deck still leave a planned reread where it is (2.7, 5.27 unchanged)", async () => {
    // The quarter DAY is in holds a reread and a book to read; a day's reading of one word puts both past the rule.
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 1, 1)`;
    await w.placeInPlan(USER, "k", "2026-Q4");
    expect((await planPost({ bookId: "r", from: "someday", to: "2026-Q4" })).status).toBe(200);
    const rest = await w.moveQuarterOverage(USER, "2026-Q4", "on_deck");
    expect(rest.map((m) => m.bookId)).toEqual(["k"]);
    expect(await rows()).toContain("r:2026-Q4:1:reread");
    expect(await rows()).not.toContain("r:on_deck:3:reread");
  });
});

describe("5.33's moves treat it as any On deck book (AC-3)", () => {
  it("Move to top gives r, a, b at 1-3, and its undo puts the order back", async () => {
    await planOnDeck();
    expect(await w.moveInQuarter(USER, "r", "on_deck", 1)).toBe(1);
    expect(await rows()).toEqual([kilo, "r:on_deck:1:reread", "a:on_deck:2", "b:on_deck:3"]);
    // The screen's undo of a reorder sends the book back to its old place.
    expect((await planPatch({ bookId: "r", period: "on_deck", to: 3 })).status).toBe(200);
    expect(await rows()).toEqual([kilo, ...third]);
  });

  it("to Someday takes its On deck row out and leaves it Read; the undo puts it back third", async () => {
    const before = await readState();
    await planOnDeck();
    const res = await planPost({ bookId: "r", from: "on_deck", to: "someday" });
    expect(res.status).toBe(200);
    const move = (await res.json()).move;
    expect(move).toMatchObject({ placed: false, prior: [{ period: "on_deck", ordinal: 3, reread: true }], reread: true });
    expect(await rows()).toEqual([kilo, ...deck]);
    expect(await readState()).toBe(before);
    expect((await planDelete(move)).status).toBe(200);
    expect(await rows()).toEqual([kilo, ...third]);
  });
});

describe("Read again (AC-4)", () => {
  it.each(["reading", "listening"])("as %s takes it off On deck, the others at 1-2; its undo puts it back third, Read", async (status) => {
    const before = await readState();
    await planOnDeck();
    const res = await statusPost({ bookId: "r", status });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.unplanned).toEqual([{ period: "on_deck", ordinal: 3, reread: true, addedAt: expect.stringMatching(STAMP) }]);
    expect(await rows()).toEqual([kilo, ...deck]);

    expect((await statusDelete(change)).status).toBe(200);
    expect(await rows()).toEqual([kilo, ...third]);
    expect(await readState()).toBe(before);
  });

  it("its undo refuses once the book has a planned reread again, changing nothing", async () => {
    await planOnDeck();
    const { change } = await (await statusPost({ bookId: "r", status: "reading" })).json();
    // Planned in 2027-Q1 since (a reread row of a book Reading counts as one).
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'r', '2027-Q1', 2, true)`;
    const after = await rows();
    expect((await statusDelete(change)).status).toBe(409);
    expect(await rows()).toEqual(after);
  });

  it("a reread planned in 2027-Q1 that is started keeps its 2027-Q1 row (5.26 unchanged)", async () => {
    expect((await planPost({ bookId: "r", from: "someday", to: "2027-Q1" })).status).toBe(200);
    const res = await statusPost({ bookId: "r", status: "reading" });
    expect(res.status).toBe(200);
    expect((await res.json()).change.unplanned).toEqual([]);
    expect(await rows()).toEqual([kilo, "r:2027-Q1:2:reread", ...deck]);
  });
});

describe("one reread per book, still (AC-5)", () => {
  it("On deck while its reread is planned in 2027-Q1 is refused, writing nothing", async () => {
    expect((await planPost({ bookId: "r", from: "someday", to: "2027-Q1" })).status).toBe(200);
    const before = await rows();
    expect((await planPost({ bookId: "r", from: "someday", to: "on_deck" })).status).toBe(404);
    expect(await rows()).toEqual(before);
  });

  it("On deck where it has a done row (it was On deck when read) is refused, writing nothing", async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'r', 'on_deck', 3)`;
    const before = await rows();
    expect((await planPost({ bookId: "r", from: "someday", to: "on_deck" })).status).toBe(404);
    expect(await rows()).toEqual(before);
  });
});
