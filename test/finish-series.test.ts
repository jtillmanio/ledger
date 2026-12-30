// Task 5.63, part 1 of 2 (TASK-304, F-65, D-253): what is left of a series, how it splits between the open quarter and
// the bare year, and planning it. The rules are src/lib/finish-series.ts, proved here on plain books; the read, the
// write and its one undo go through GET and POST /api/plan/series against the TEST database.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { type FinishBook, finishOffer, moveLine, outOfOrder, restYear, splitSeries, waitsForMore } from "../src/lib/finish-series";
import type { SeriesFinish } from "../src/db/plan-recipe-queries";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const Q1 = "2027-Q1";
const clock = vi.hoisted(() => ({ day: "2026-12-20" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

let sql: ReturnType<typeof testSql>;
let q: typeof import("../src/db/plan-queries");
let route: typeof import("../src/app/api/plan/series/route");
let draft: typeof import("../src/app/api/plan/draft/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  const url = requireTestUrl();
  sql = testSql();
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = url;
  q = await import("../src/db/plan-queries");
  route = await import("../src/app/api/plan/series/route");
  draft = await import("../src/app/api/plan/draft/route");
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-12-20";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO book_series (id, name) VALUES ('s', 'The Series'), ('other', 'Another')`;
});

type Seed = { words?: number | null; position?: number | null; status?: string | null; series?: string | null };
async function book(id: string, { words = 100_000, position = null, status = "to_read", series = "s" }: Seed = {}) {
  await sql`INSERT INTO books (id, title, series_id, series_position, word_count, word_count_source)
    VALUES (${id}, ${`Book ${id}`}, ${series}, ${position}, ${words}, ${words === null ? null : "stated"})`;
  if (status === null) return;
  await sql`INSERT INTO book_status (user_id, book_id, status, parked_on, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, ${status}, ${status === "parked" ? "2026-11-01" : null},
            ${status === "read" ? "2024-05-01" : null}, ${status === "read" ? "exact" : "none"})`;
}
const plan = (id: string, period: string, ordinal: number | null = null) =>
  sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;

/** The Check's six 100k books, 1 read. */
async function six() {
  for (const n of [1, 2, 3, 4, 5, 6]) await book(`b${n}`, { position: n, status: n === 1 ? "read" : "to_read" });
}

/** Leave `period` with `words` of room: a filler book, in no series, takes the rest of its capacity. */
async function room(period: string, words: number) {
  const { quarters } = await q.planCapacity(USER, Number(period.slice(0, 4)), undefined, clock.day);
  const c = quarters[Number(period.slice(-1)) - 1];
  await book(`fill-${period}`, { series: null, words: Math.floor(c.capacity - c.plannedWords) - words });
  await plan(`fill-${period}`, period, 1);
}

const ask = async (series = "s", period = Q1) => {
  const res = await route.GET(new Request(`http://x/api/plan/series?${new URLSearchParams({ series, period })}`));
  return { status: res.status, json: await res.json() };
};
const offer = async (period = Q1): Promise<SeriesFinish> => {
  const { status, json } = await ask("s", period);
  expect(status).toBe(200);
  return json;
};
async function accept(quarter: string[], year: string[], period = Q1) {
  const res = await route.POST(new Request("http://x/api/plan/series", {
    method: "POST", body: JSON.stringify({ series: "s", period, quarter, year }), headers: { "content-type": "application/json" },
  }));
  return { status: res.status, json: await res.json() };
}
/** Undo is the draft route's, which takes any batch back. */
const undo = async (token: unknown) => (await draft.DELETE(new Request("http://x/api/plan/draft", {
  method: "DELETE", body: JSON.stringify({ undo: token }), headers: { "content-type": "application/json" },
}))).status;

/** Every plan row of the series, `period:id`, and every row the write or its undo could touch, whole. */
const planned = async () => (await sql<{ r: string }[]>`
  SELECT p.period || ':' || p.book_id AS r FROM reading_plan p JOIN books b ON b.id = p.book_id
  WHERE b.series_id = 's' ORDER BY p.period, p.ordinal NULLS LAST, p.book_id`).map((x) => x.r);
const everything = async () => JSON.stringify([
  await sql`SELECT * FROM reading_plan ORDER BY period, ordinal, book_id`,
  await sql`SELECT * FROM book_status ORDER BY book_id`,
]);

describe("the roadmap Check (AC-1)", () => {
  it("four books and 400k are left to plan: 2 and 3 in 2027-Q1, 4 and 6 in 2027; accepting writes them, one Undo removes them", async () => {
    await six();
    await plan("b5", "2027");
    await room(Q1, 250_000);
    const before = await everything();

    const o = await offer();
    expect(o.room).toBe(250_000);
    expect(o.capacity).toBe((await q.planCapacity(USER, 2027, undefined, clock.day)).quarters[0].capacity);
    expect([o.read, o.total]).toEqual([1, 6]);
    expect(o.toPlan).toEqual({ books: 4, words: 400_000, unknown: 0 });
    expect(o.left).toEqual({ books: 5, words: 500_000, unknown: 0 });
    expect(o.split).toEqual({ quarter: ["b2", "b3"], year: ["b4", "b6"] });
    expect(o.year).toBe("2027");
    expect(o.books.map((b) => [b.id, b.state, b.period])).toEqual([
      ["b2", "plan", null], ["b3", "plan", null], ["b4", "plan", null], ["b5", "planned", "2027"], ["b6", "plan", null],
    ]);
    expect(o.outOfOrder).toEqual([]);
    expect(await everything()).toBe(before); // asking writes nothing

    const { status, json } = await accept(o.split.quarter, o.split.year);
    expect(status).toBe(200);
    expect(await planned()).toEqual(["2027:b4", "2027:b5", "2027:b6", "2027-Q1:b2", "2027-Q1:b3"]);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });

  it("with none planned and 2027-Q4 the target, the rest go in 2028", async () => {
    clock.day = "2027-10-01";
    await six();
    await room("2027-Q4", 250_000);
    const o = await offer("2027-Q4");
    expect(o.year).toBe("2028");
    expect(o.split).toEqual({ quarter: ["b2", "b3"], year: ["b4", "b5", "b6"] });
    expect((await accept(o.split.quarter, o.split.year, "2027-Q4")).status).toBe(200);
    expect(await planned()).toEqual(["2027-Q4:b2", "2027-Q4:b3", "2028:b4", "2028:b5", "2028:b6"]);
  });

  it("with no room, all go in the year", async () => {
    await six();
    await room(Q1, 0);
    const o = await offer();
    expect(o.split).toEqual({ quarter: [], year: ["b2", "b3", "b4", "b5", "b6"] });
    expect((await accept([], o.split.year)).status).toBe(200);
    expect(await planned()).toEqual(["2027:b2", "2027:b3", "2027:b4", "2027:b5", "2027:b6"]);
  });

  it("a book already planned counts in how long it takes", async () => {
    await book("b1", { position: 1, words: 759_656 });
    await book("b2", { position: 2, words: 759_656 });
    await plan("b1", "2027");
    expect(await offer()).toMatchObject({ quarters: 2, toPlan: { words: 759_656 }, left: { words: 1_519_312 } });
  });

  it("how long it takes is the words left over a full quarter's capacity, rounded up, even in the quarter you're in", async () => {
    // A full 2027 quarter at the default pace: 45 x 185 x 365 / 4 = 759,656.25 words.
    await book("b1", { position: 1, words: 759_656 });
    expect((await offer()).quarters).toBe(1);
    await book("b2", { position: 2, words: 1 });
    expect((await offer()).quarters).toBe(2);
    clock.day = "2027-03-25";
    expect((await offer()).quarters).toBe(2);
  });
});

describe("the line you moved (AC-2)", () => {
  it("the write takes the split sent, not the one offered", async () => {
    await six();
    await room(Q1, 250_000);
    expect((await accept(["b2", "b3", "b4"], ["b5", "b6"])).status).toBe(200);
    expect(await planned()).toEqual(["2027:b5", "2027:b6", "2027-Q1:b2", "2027-Q1:b3", "2027-Q1:b4"]);
  });

  it.each([
    ["a later book in the quarter, an earlier in the year", ["b2", "b4"], ["b3", "b5", "b6"]],
    ["the quarter's books turned round", ["b3", "b2"], ["b4", "b5", "b6"]],
    ["the year's books turned round", ["b2"], ["b3", "b5", "b4", "b6"]],
  ])("refuses %s, writing nothing", async (_, quarter, year) => {
    await six();
    const before = await everything();
    const { status, json } = await accept(quarter, year);
    expect(status).toBe(400);
    expect(json.error).toMatch(/series order/);
    expect(await everything()).toBe(before);
  });

  it.each([
    ["one was planned since", async () => { await plan("b3", "2028"); }, "Book b3 is planned in 2028 already"],
    ["one was parked since", async () => { await sql`UPDATE book_status SET status = 'parked', parked_on = '2026-12-19' WHERE book_id = 'b3'`; }, "Book b3 is parked"],
    ["one was finished since", async () => { await sql`UPDATE book_status SET status = 'read' WHERE book_id = 'b3'`; }, "Book b3 has been read"],
    ["the series has a new book", async () => { await book("b7", { position: 7 }); }, "Book b7 is left to plan too"],
    ["one left the series", async () => { await sql`UPDATE books SET series_id = 'other' WHERE id = 'b3'`; }, "A book in this split isn't in the series now"],
    ["one was removed", async () => { await sql`UPDATE books SET deleted_at = now() WHERE id = 'b3'`; }, "A book in this split isn't in the series now"],
  ])("409 naming the book when %s, writing nothing", async (_, change, says) => {
    await six();
    await change();
    const before = await everything();
    const { status, json } = await accept(["b2", "b3"], ["b4", "b5", "b6"]);
    expect(status).toBe(409);
    expect(json).toMatchObject({ reason: "changed" });
    expect(json.error).toContain(says);
    expect(await everything()).toBe(before);
  });
});

describe("the order holds (AC-3, AC-4)", () => {
  it("a third book too long for the room takes the fourth, which would fit, into the year with it (AC-3)", async () => {
    await book("b1", { position: 1 });
    await book("b2", { position: 2 });
    await book("b3", { position: 3, words: 300_000 });
    await book("b4", { position: 4, words: 10_000 });
    await room(Q1, 250_000);
    expect((await offer()).split).toEqual({ quarter: ["b1", "b2"], year: ["b3", "b4"] });
  });

  it("a book of unknown length is listed with no words, adds nothing, and goes in the year with all after it (AC-4)", async () => {
    await book("b1", { position: 1 });
    await book("b2", { position: 2, words: null });
    await book("b3", { position: 3, words: 10_000 });
    await room(Q1, 250_000);
    const o = await offer();
    expect(o.books.map((b) => b.words)).toEqual([100_000, null, 10_000]);
    expect(o.toPlan).toEqual({ books: 3, words: 110_000, unknown: 1 });
    expect(o.split).toEqual({ quarter: ["b1"], year: ["b2", "b3"] });
  });

  it("a novella keeps its place between the main books, and a book with no position comes last", async () => {
    await book("last", { position: null });
    await book("b3", { position: 3 });
    await book("novella", { position: 2.5, words: 20_000 });
    await book("b2", { position: 2 });
    expect((await offer()).books.map((b) => b.id)).toEqual(["b2", "novella", "b3", "last"]);
  });
});

describe("nothing left (AC-5)", () => {
  const facts = (complete: boolean | null, main: number | null, total: number | null) =>
    sql`UPDATE book_series SET hardcover_complete = ${complete}, hardcover_main_books = ${main}, total_books = ${total} WHERE id = 's'`;

  it.each([
    ["Hardcover calls it complete", true, 2, null, false],
    ["Hardcover counts a book you don't have", true, 3, null, true],
    ["Hardcover calls it complete with no count, a book more stated", true, null, 3, true],
    ["Hardcover calls it complete with no count, none missing", true, null, 2, false],
    ["Hardcover says it isn't complete", false, 2, 2, true],
    ["no Hardcover data, the stated total read", null, null, 2, false],
    ["no Hardcover data, more stated", null, null, 3, true],
    ["nothing says", null, null, null, true],
  ])("the answer is empty; %s", async (_, complete, main, total, waiting) => {
    await book("b1", { position: 1, status: "read" });
    await book("b2", { position: 2, status: "dnf" });
    await facts(complete, main, total);
    const o = await offer();
    expect(o).toMatchObject({
      books: [], split: { quarter: [], year: [] }, outOfOrder: [], quarters: 0, waiting,
      left: { books: 0, words: 0, unknown: 0 }, toPlan: { books: 0, words: 0, unknown: 0 },
    });
  });

  it("a book on Coming out that isn't out is listed as that, not planned or counted, and you wait for it", async () => {
    await book("b1", { position: 1, status: "read" });
    await book("dated", { position: 2, status: null });
    await book("undated", { position: 3, status: null });
    await book("out", { position: 4, status: null });
    await facts(true, 4, null);
    await sql`INSERT INTO releases (book_id, release_date, source)
      VALUES ('dated', '2027-05-04', 'hand'), ('undated', NULL, NULL), ('out', '2026-12-20', 'hand')`;
    const o = await offer();
    expect(o.books.map((b) => [b.id, b.state])).toEqual([["dated", "not_out"], ["undated", "not_out"], ["out", "plan"]]);
    expect(o.left.books).toBe(1);
    expect(o.waiting).toBe(true);
    const before = await everything();
    expect((await accept(["dated"], ["out"])).json.error).toContain("Book dated isn't out yet");
    expect(await everything()).toBe(before);
  });
});

describe("a book that isn't out yet but is on your plan or Parked", () => {
  it.each([
    ["planned", "to_read", "2027"],
    ["planned", "to_read", "2027-Q2"],
    ["parked", "parked", null],
  ])("%s (%s, %s): it stays as it is, you wait for it, and it is in neither total", async (state, status, period) => {
    await book("b1", { position: 1 });
    await book("b2", { position: 2, status });
    if (period) await plan("b2", period, period.length > 4 ? 1 : null);
    await sql`INSERT INTO releases (book_id, release_date, source) VALUES ('b2', '2027-05-04', 'hardcover')`;
    await sql`UPDATE book_series SET hardcover_complete = true, hardcover_main_books = 2 WHERE id = 's'`;
    const o = await offer();
    expect(o.books[1]).toMatchObject({ id: "b2", state, period, notOut: true });
    expect(o.waiting).toBe(true);
    expect(o.left).toEqual({ books: 1, words: 100_000, unknown: 0 });
    clock.day = "2027-05-04"; // out today: nothing to wait for
    expect((await offer("2027-Q2")).waiting).toBe(false);
  });

  it("one you are reading already, before its date, is left to read", async () => {
    await book("b1", { position: 1, status: "reading" });
    await sql`INSERT INTO releases (book_id, release_date, source) VALUES ('b1', '2027-05-04', 'hand')`;
    await sql`UPDATE book_series SET hardcover_complete = true, hardcover_main_books = 1 WHERE id = 's'`;
    expect(await offer()).toMatchObject({ waiting: false, left: { books: 1 }, books: [{ state: "in_hand", notOut: false }] });
  });
});

describe("what a book already is", () => {
  it("one On deck moves to its period, and Undo puts it back at its place (AC-6)", async () => {
    await book("x", { series: null });
    await book("y", { series: null });
    await book("b1", { position: 1 });
    await plan("x", "on_deck", 1);
    await plan("b1", "on_deck", 2);
    await plan("y", "on_deck", 3);
    const before = await everything();
    const o = await offer();
    expect(o.books).toMatchObject([{ id: "b1", state: "plan", period: "on_deck" }]);
    const { status, json } = await accept(["b1"], []);
    expect(status).toBe(200);
    expect(await planned()).toEqual(["2027-Q1:b1"]);
    expect(await undo(json.undo)).toBe(200);
    expect(await everything()).toBe(before);
  });

  it("a Parked book is listed as that, one in hand is left to read, and neither is planned; an Unlisted one is", async () => {
    await book("hand", { position: 1, status: "reading" });
    await book("ear", { position: 2, status: "listening" });
    await book("parked", { position: 3, status: "parked" });
    await book("unlisted", { position: 4, status: "unlisted" });
    await book("bare", { position: 5, status: null });
    const o = await offer();
    expect(o.books.map((b) => [b.id, b.state])).toEqual([
      ["hand", "in_hand"], ["ear", "in_hand"], ["parked", "parked"], ["unlisted", "plan"], ["bare", "plan"],
    ]);
    expect(o.left).toEqual({ books: 4, words: 400_000, unknown: 0 });
    expect(o.toPlan).toEqual({ books: 2, words: 200_000, unknown: 0 });
    expect((await accept(["unlisted"], ["bare"])).status).toBe(200);
    expect(await sql`SELECT book_id FROM book_status WHERE status = 'to_read' ORDER BY 1`).toMatchObject([{ book_id: "bare" }, { book_id: "unlisted" }]);
  });

  it("a book planned twice shows its earliest period", async () => {
    await book("b1", { position: 1 });
    await plan("b1", "2028");
    await plan("b1", "2027-Q2", 1);
    expect((await offer()).books).toMatchObject([{ id: "b1", state: "planned", period: "2027-Q2", ordinal: 1 }]);
  });

  it("a reread pass adds none of its Read books", async () => {
    await book("b1", { position: 1, status: "read" });
    await book("b2", { position: 2 });
    await sql`INSERT INTO series_follows (user_id, series_id, state, reread_from) VALUES (${USER}, 's', 'reading', '2026-12-01')`;
    expect((await offer()).books.map((b) => b.id)).toEqual(["b2"]);
  });

  it("a book planned out of order stays put and is named with the earlier one", async () => {
    await six();
    await plan("b5", Q1, 1);
    const o = await offer();
    // b5 is in the quarter already: 2, 3 and 4 join after it, so it comes before 2.
    expect(o.outOfOrder).toEqual([{ id: "b5", earlier: "b2" }]);
  });
});

describe("the rules on plain books", () => {
  const b = (id: string, o: Partial<FinishBook> = {}): FinishBook =>
    ({ id, title: id, position: null, words: 1, estimated: false, state: "plan", period: null, ordinal: null, notOut: false, ...o });
  const at = (id: string, period: string, ordinal: number | null = null) => b(id, { state: "planned", period, ordinal });

  it("the rest of a quarter goes in its year, of a fourth quarter in the next", () => {
    expect(["2027-Q1", "2027-Q3", "2027-Q4"].map(restYear)).toEqual(["2027", "2027", "2028"]);
  });

  it("a book exactly the room fits", () => {
    expect(splitSeries([b("a", { words: 5 }), b("c", { words: 5 })], 10)).toEqual({ quarter: ["a", "c"], year: [] });
    expect(splitSeries([b("a", { words: 5 }), b("c", { words: 6 })], 10)).toEqual({ quarter: ["a"], year: ["c"] });
  });

  it("moving the line changes what is out of order", () => {
    const books = [b("a"), b("c"), at("d", "2027-Q2", 1)];
    expect(outOfOrder(books, { quarter: ["a", "c"], year: [] }, Q1)).toEqual([]);
    expect(outOfOrder(books, { quarter: ["a"], year: ["c"] }, Q1)).toEqual([{ id: "d", earlier: "c" }]);
  });

  it("in one bare year there is no order; in one quarter the ordinals are it; a fourth quarter's rest passes its year", () => {
    expect(outOfOrder([b("a"), at("d", "2027")], { quarter: [], year: ["a"] }, Q1)).toEqual([]);
    expect(outOfOrder([at("a", "2027-Q2", 2), at("d", "2027-Q2", 1)], { quarter: [], year: [] }, Q1)).toEqual([{ id: "d", earlier: "a" }]);
    expect(outOfOrder([at("a", "2027-Q2", 1), at("d", "2027-Q2", 2)], { quarter: [], year: [] }, Q1)).toEqual([]);
    expect(outOfOrder([b("a"), at("d", "2027")], { quarter: [], year: ["a"] }, "2027-Q4")).toEqual([{ id: "d", earlier: "a" }]);
  });

  it("a missing novella is nothing to wait for: only main books are counted", () => {
    const books = [b("a", { position: 1, state: "done" }), b("n", { position: 1.5, state: "done" })];
    expect(waitsForMore(books, { hardcoverComplete: true, hardcoverMainBooks: 1, totalBooks: null })).toBe(false);
    expect(waitsForMore(books, { hardcoverComplete: true, hardcoverMainBooks: 2, totalBooks: null })).toBe(true);
  });
});

describe("what the route refuses", () => {
  it("a series that isn't there is a 404, for the read and the write", async () => {
    expect((await ask("nope")).status).toBe(404);
    const res = await route.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ series: "nope", period: Q1, quarter: ["a"], year: [] }) }));
    expect(res.status).toBe(404);
  });

  it.each([
    [{ series: "s", period: "2027", quarter: ["b2"], year: [] }],
    [{ period: Q1, quarter: ["b2"], year: [] }],
    [{ series: "s", period: Q1, quarter: [], year: [] }],
    [{ series: "s", period: Q1, quarter: ["b2"], year: ["b2"] }],
    [{ series: "s", period: Q1, quarter: "b2", year: [] }],
    [{ series: "s", period: Q1, quarter: ["b2"] }],
  ])("%j is a 400", async (sent) => {
    const res = await route.POST(new Request("http://x", { method: "POST", body: JSON.stringify(sent) }));
    expect(res.status).toBe(400);
  });

  it("a period that isn't a quarter, or no series, is a 400 to read", async () => {
    expect((await ask("s", "2027")).status).toBe(400);
    expect((await ask("", Q1)).status).toBe(400);
  });
});

describe("the screen's rules (TASK-305)", () => {
  const b = (id: string, state: FinishBook["state"]): FinishBook => ({
    id, title: id, position: null, words: 5, estimated: false, state, period: null, ordinal: null, notOut: state === "not_out",
  });

  it("the line moves one book at a time, in series order, and stops at either end", () => {
    const split = { quarter: ["a", "b"], year: ["c"] };
    expect(moveLine(split, 1)).toEqual({ quarter: ["a", "b", "c"], year: [] });
    expect(moveLine(moveLine(split, 1), 1)).toEqual({ quarter: ["a", "b", "c"], year: [] });
    expect(moveLine(split, -1)).toEqual({ quarter: ["a"], year: ["b", "c"] });
    expect(moveLine({ quarter: [], year: ["a"] }, -1)).toEqual({ quarter: [], year: ["a"] });
  });

  it("the page offers it while a book is left to plan or planned, the last one by name, and nothing once read (AC-4)", () => {
    expect(finishOffer([b("a", "done"), b("c", "plan")])).toBe("last");
    expect(finishOffer([b("a", "plan"), b("c", "plan")])).toBe("finish");
    expect(finishOffer([b("a", "done"), b("c", "planned")])).toBe("finish");
    expect(finishOffer([b("a", "plan"), b("c", "not_out")]), "one more is coming: not the last").toBe("finish");
    expect(finishOffer([b("a", "done"), b("c", "done")])).toBeNull();
    expect(finishOffer([b("a", "in_hand"), b("c", "parked"), b("d", "not_out")])).toBeNull();
    expect(finishOffer([])).toBeNull();
  });
});
