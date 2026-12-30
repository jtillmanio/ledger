// Task 5.62, part 1 of 2 (TASK-302, D-253, D-256) against the TEST database: how the last quarter went, read before the
// next is planned. *Done planning* records the books and words planned then on its quarter_planned row, the quarter's
// close (5.35) adds what it carried, and `quarterLookBack` answers them beside what was read and the pace you really
// read at. The roadmap Check's `npm test` half is the first describe; TASK-303 draws the card.
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { quarterDaysTo, readingPace } from "../src/lib/look-back";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// Done planning's open-quarter check, the carry's route and the settings' capacity read today(): each test sets its day.
const clock = vi.hoisted(() => ({ day: "2026-12-20" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let q: typeof import("../src/db/plan-queries");
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let planned: typeof import("../src/app/api/plan/planned/route");
let close: typeof import("../src/app/api/plan/close/route");
let lookBack: typeof import("../src/app/api/plan/look-back/route");
let settings: typeof import("../src/app/api/settings/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-queries");
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  planned = await import("../src/app/api/plan/planned/route");
  close = await import("../src/app/api/plan/close/route");
  lookBack = await import("../src/app/api/plan/look-back/route");
  settings = await import("../src/app/api/settings/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-12-20";
  await truncateAll(sql);
  await sql`TRUNCATE quarter_planned`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
});

/** A To read book of `words` (null: no count), planned at `ordinal` in `period` when given. */
async function book(id: string, words: number | null, period: string | null = null, ordinal: number | null = null) {
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${"Title " + id}, ${words}, ${words === null ? null : "stated"})`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  if (period) await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
}

/** A finished read in the log, and the book's status Read. */
async function read(id: string, on: string | null, x: { precision?: string; format?: string } = {}) {
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
    VALUES (${USER}, ${id}, ${on}, ${x.precision ?? "exact"}, ${x.format ?? "text"})`;
  await sql`UPDATE book_status SET status = 'read', finished_on = ${on}, finished_on_precision = ${x.precision ?? "exact"}
    WHERE user_id = ${USER} AND book_id = ${id}`;
}

const request = (path: string, method: string, body: unknown) => new Request(`http://x${path}`, {
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const donePlanning = async (period: string) => (await planned.POST(request("/api/plan/planned", "POST", { period }))).json();
const undoPlanning = async (period: string) => (await planned.DELETE(request("/api/plan/planned", "DELETE", { period }))).status;
const closing = async (method: "POST" | "DELETE", body: unknown) => {
  const res = await close[method](request("/api/plan/close", method, body));
  return { status: res.status, json: await res.json() };
};
const row = async (period: string) =>
  (await sql`SELECT books, words::int AS words, carried FROM quarter_planned WHERE period = ${period}`)[0];

/** The Check's quarter: 6 books and 600k planned for 2027-Q1, recorded; a-d (400k) finished in it, e and f in hand at its end. */
async function checkQuarter() {
  for (const [i, id] of ["a", "b", "c", "d", "e", "f"].entries()) await book(id, 100_000, "2027-Q1", i + 1);
  expect(await donePlanning("2027-Q1")).toMatchObject({ ok: true, recorded: true });
  await read("a", "2027-01-01");
  await read("b", "2027-01-30");
  await read("c", "2027-02-20");
  await read("d", "2027-03-31");
  await sql`UPDATE book_status SET status = 'reading', started_on = '2027-03-20', started_on_precision = 'exact' WHERE book_id IN ('e', 'f')`;
  clock.day = "2027-04-01";
}

describe("the roadmap Check, npm test half (AC-1)", () => {
  it("6 planned, 4 read, 400k of 600k, 2 carried and 24 minutes a day over 90 days; moving the carried books changes no figure", async () => {
    await checkQuarter();
    await w.carryEndedQuarter(USER, "2027-04-01");

    const back = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(back).toMatchObject({
      quarter: "2027-Q1", ended: true, days: 90,
      planned: { books: 6, words: 600_000 },
      read: { books: 4, words: 400_000 },
      carried: 2,
      // 400,000 words over 90 days at 185 a minute: 24.02.
      pace: { minutes: 24, offer: 24, setting: 45 },
    });

    expect(await w.planMove(USER, "e", "2027-Q2", "on_deck")).not.toBeNull();
    expect(await w.planMove(USER, "f", "2027-Q2", "2028")).not.toBeNull();
    expect(await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).toEqual(back);
  });

  it("a quarter with no record answers its reads and no planned figure, and so does one recorded before the figures were", async () => {
    await book("a", 100_000, "2027-Q1", 1);
    await read("a", "2027-02-01");
    const none = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(none).toMatchObject({ planned: null, carried: null, read: { books: 1, words: 100_000 } });

    await sql`INSERT INTO quarter_planned (period) VALUES ('2027-Q1')`;
    expect(await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).toEqual(none);
  });

  it("choosing the pace saves it and the target's capacity follows; Undo puts both back", async () => {
    await checkQuarter();
    const before = (await q.planCapacity(USER, 2027, undefined, "2027-04-01")).quarters[1].capacity;
    const { pace } = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    const save = async (minutesPerDay: number) =>
      (await (await settings.PATCH(request("/api/settings", "PATCH", { minutesPerDay }))).json()).settings.minutesPerDay;

    expect(await save(pace!.offer)).toBe(24);
    const after = (await q.planCapacity(USER, 2027, undefined, "2027-04-01")).quarters[1].capacity;
    // 2027-Q2 on its first day: 91 days left.
    expect([before, after]).toEqual([45 * 185 * 91, 24 * 185 * 91]);
    expect(await save(pace!.setting)).toBe(45);
    expect((await q.planCapacity(USER, 2027, undefined, "2027-04-01")).quarters[1].capacity).toBe(before);
  });
});

describe("what Done planning records (AC-2)", () => {
  it("undone and tapped again after two more books, the figures are the later ones; undone, they go with the row", async () => {
    await book("a", 100_000, "2027-Q1", 1);
    await donePlanning("2027-Q1");
    expect(await row("2027-Q1")).toEqual({ books: 1, words: 100_000, carried: 0 });

    expect(await undoPlanning("2027-Q1")).toBe(200);
    await book("b", 50_000, "2027-Q1", 2);
    // No count and no pages: a book, and no words, as the sheet's budget counts it.
    await book("c", null, "2027-Q1", 3);
    await donePlanning("2027-Q1");
    expect(await row("2027-Q1")).toEqual({ books: 3, words: 150_000, carried: 0 });

    expect(await undoPlanning("2027-Q1")).toBe(200);
    expect(await row("2027-Q1")).toBeUndefined();
  });

  it("a second press without an Undo keeps the first figures, and an empty plan is 0 and 0", async () => {
    await donePlanning("2027-Q1");
    expect(await row("2027-Q1")).toEqual({ books: 0, words: 0, carried: 0 });
    await book("a", 100_000, "2027-Q1", 1);
    expect(await donePlanning("2027-Q1")).toMatchObject({ recorded: false });
    expect(await row("2027-Q1")).toEqual({ books: 0, words: 0, carried: 0 });
  });

  it("the figures are the sheet's budget on that day: a book in hand you didn't plan is in them", async () => {
    clock.day = "2027-01-05";
    await book("a", 100_000, "2027-Q1", 1);
    await book("u", 80_000);
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'u'`;
    await donePlanning("2027-Q1");
    const sheet = (await q.planCapacity(USER, 2027, undefined, "2027-01-05")).quarters[0];
    expect([sheet.books, sheet.plannedWords]).toEqual([2, 180_000]);
    expect(await row("2027-Q1")).toEqual({ books: 2, words: 180_000, carried: 0 });
  });

  it("tapped once the quarter is over, it records no figures: its close has moved books out, so the plan can't be read", async () => {
    await checkQuarter();
    await w.carryEndedQuarter(USER, "2027-04-01");
    expect(await undoPlanning("2027-Q1")).toBe(200);
    expect(await donePlanning("2027-Q1")).toMatchObject({ recorded: true });
    expect(await row("2027-Q1")).toEqual({ books: null, words: null, carried: null });
    // The quarter you're in still records its own.
    await donePlanning("2027-Q2");
    expect(await row("2027-Q2")).toEqual({ books: 2, words: 200_000, carried: 0 });
  });

  it("migration 0058 fills nothing in: a quarter recorded before it keeps NULL figures, all three or none", async () => {
    const file = readdirSync("drizzle").find((f) => f.startsWith("0058_"))!;
    class Rollback extends Error {}
    let rows: unknown[] = [];
    await sql.begin(async (tx) => {
      await tx`DROP TABLE quarter_planned`;
      await tx`CREATE TABLE quarter_planned (period text PRIMARY KEY, planned_at timestamptz NOT NULL DEFAULT now())`;
      await tx`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
      for (const statement of readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint")) await tx.unsafe(statement);
      rows = [...await tx`SELECT period, books, words, carried FROM quarter_planned`];
      throw new Rollback();
    }).catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
    expect(rows).toEqual([{ period: "2026-Q4", books: null, words: null, carried: null }]);
    await expect(sql`INSERT INTO quarter_planned (period, books) VALUES ('2027-Q1', 3)`).rejects.toMatchObject({ code: "23514" });
  });
});

describe("what the quarter's close carried", () => {
  it("the carry and Next quarter each add to it, the other decisions don't, and their undo takes it back", async () => {
    await checkQuarter();
    await book("g", 10_000, "2027-Q1", 7);
    await book("h", 10_000, "2027-Q1", 8);
    const carried = async () => (await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).carried;
    expect(await carried()).toBe(0);

    const carry = await w.carryEndedQuarter(USER, "2027-04-01");
    expect(await carried()).toBe(2);
    expect((await closing("DELETE", { moves: JSON.parse(JSON.stringify(carry!.moves)) })).status).toBe(200);
    expect(await carried()).toBe(0);
    await w.carryEndedQuarter(USER, "2027-04-01");
    expect(await carried()).toBe(2);

    const next = await closing("POST", { bookId: "g", to: "next" });
    expect(await carried()).toBe(3);
    const deck = await closing("POST", { bookId: "h", to: "on_deck" });
    expect(await carried()).toBe(3);
    expect((await closing("DELETE", { move: deck.json.move })).status).toBe(200);
    expect(await carried()).toBe(3);
    expect((await closing("DELETE", { move: next.json.move })).status).toBe(200);
    expect(await carried()).toBe(2);
    // Undone already: refused, and the figure is left alone.
    expect((await closing("DELETE", { move: next.json.move })).status).toBe(409);
    expect(await carried()).toBe(2);
  });

  it("a quarter recorded without figures gains none from the carry", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2027-Q1')`;
    await book("e", 100_000, "2027-Q1", 1);
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'e'`;
    expect(await w.carryEndedQuarter(USER, "2027-04-01")).not.toBeNull();
    expect(await row("2027-Q1")).toEqual({ books: null, words: null, carried: null });
  });
});

describe("what counts as read", () => {
  it("a reread finished in the quarter is a read and its words count, and so are both reads of one book (AC-3)", async () => {
    await book("a", 100_000);
    await read("a", "2020-05-01");
    await read("a", "2027-01-10");
    await read("a", "2027-03-10");
    const back = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(back.read).toEqual({ books: 2, words: 200_000 });
    expect(back.pace!.minutes).toBe(12);
  });

  it("a quarter with no reads says so and offers no pace (AC-4)", async () => {
    await book("a", 100_000);
    // The days either side of the quarter are in another.
    await read("a", "2026-12-31");
    await read("a", "2027-04-01");
    expect(await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).toMatchObject({
      read: { books: 0, words: 0 }, noExactDay: 0, genres: [], noCount: [], pace: null,
    });
  });

  it("an approximate day is left out and counted as 1 with no exact day; an undated read is in no quarter (AC-5)", async () => {
    await book("a", 100_000);
    await book("b", 60_000);
    await book("c", 60_000);
    await read("a", "2027-02-01");
    await read("b", "2027-02-02", { precision: "approximate" });
    await read("c", null, { precision: "none" });
    const back = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(back).toMatchObject({ read: { books: 1, words: 100_000 }, noExactDay: 1, pace: { minutes: 6 } });
  });

  it("a listen is a read and its words count, but not in the pace, which the listens' budget never sees (D-112)", async () => {
    await book("a", 400_000);
    await book("l", 300_000);
    await read("a", "2027-02-01");
    await read("l", "2027-02-02", { format: "audio" });
    const back = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(back).toMatchObject({ read: { books: 2, words: 700_000 }, listened: 1, pace: { minutes: 24 } });
  });

  it("only listened to, the quarter has reads and no pace", async () => {
    await book("l", 300_000);
    await read("l", "2027-02-02", { format: "audio" });
    expect(await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).toMatchObject({ read: { books: 1 }, listened: 1, pace: null });
  });

  it("pages stand in for words from 50 pages, a book of unknown length is named as left out, and a removed book isn't read", async () => {
    await book("p", null);
    await sql`UPDATE books SET page_count = 400 WHERE id = 'p'`;
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 250)`;
    await book("x", null);
    await sql`UPDATE books SET page_count = 49 WHERE id = 'x'`;
    await book("gone", 100_000);
    await read("p", "2027-02-01");
    await read("x", "2027-02-02");
    await read("x", "2027-02-20");
    await read("gone", "2027-02-03");
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'gone'`;
    const back = await q.quarterLookBack(USER, "2027-Q2", "2027-04-01");
    expect(back.read).toEqual({ books: 3, words: 100_000 });
    // Read twice, named once.
    expect(back.noCount).toEqual([{ id: "x", title: "Title x" }]);
  });

  it("the genres read are each read's top-level genres, the most read first", async () => {
    await book("a", 1_000);
    await book("b", 1_000);
    await book("c", 1_000);
    await sql`INSERT INTO book_genres (book_id, genre) VALUES
      ('a', 'Fantasy.Epic'), ('b', 'Fantasy'), ('b', 'Horror'), ('c', 'Classics')`;
    await read("a", "2027-02-01");
    await read("b", "2027-02-02");
    expect((await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).genres)
      .toEqual([{ genre: "Fantasy", books: 2 }, { genre: "Horror", books: 1 }]);
  });

  it("while the quarter is still running, the pace is over its days so far and nothing is carried yet", async () => {
    await book("a", 400_000, "2027-Q1", 1);
    await donePlanning("2027-Q1");
    await read("a", "2027-02-01");
    // 2027-Q2 opens on 18 Mar: 77 days of Q1 have gone, today included.
    expect(await q.quarterLookBack(USER, "2027-Q2", "2027-03-18")).toMatchObject({
      ended: false, days: 77, planned: { books: 1, words: 400_000 }, carried: null, pace: { minutes: 28 },
    });
  });
});

describe("GET /api/plan/look-back, what the card reads (TASK-303)", () => {
  const get = async (query: string) => {
    const res = await lookBack.GET(new Request(`http://x/api/plan/look-back${query}`));
    return { status: res.status, cache: res.headers.get("cache-control"), json: await res.json() };
  };

  it("answers the look back, the books still to decide, and what the planned quarter holds at each pace", async () => {
    await checkQuarter();
    await w.carryEndedQuarter(USER, "2027-04-01");
    await book("g", 50_000, "2027-Q1", 5);
    const { status, cache, json } = await get("?period=2027-Q2");
    expect([status, cache]).toEqual([200, "no-store"]);
    expect(json).toMatchObject({
      planned: { books: 6, words: 600_000 }, read: { books: 4, words: 400_000 }, carried: 2, decide: ["Title g"],
      pace: { minutes: 24, offer: 24, setting: 45 },
    });
    // The quarter you're in, on its first day: 91 days at 185 words a minute.
    expect(json.holds).toEqual({ now: 45 * 185 * 91, offer: 24 * 185 * 91 });
  });

  it("holds is what the budget line then says: the capacity moves by the same words once the pace is saved", async () => {
    await checkQuarter();
    const capacity = async () => (await q.planCapacity(USER, 2027, undefined, "2027-04-01")).quarters[1].capacity;
    const { holds, pace } = (await get("?period=2027-Q2")).json;
    const before = await capacity();
    await settings.PATCH(request("/api/settings", "PATCH", { minutesPerDay: pace.offer }));
    expect(await capacity()).toBe(before + holds.offer - holds.now);
  });

  it("while the last quarter is running, nothing is to decide; with no pace, holds is null", async () => {
    clock.day = "2027-03-20";
    await book("a", 100_000, "2027-Q1", 1);
    expect((await get("?period=2027-Q2")).json).toMatchObject({ ended: false, decide: [], read: { books: 0 }, pace: null, holds: null });
  });

  it.each(["", "?period=2027", "?period=2027-Q5", "?period=on_deck", "?period=0000-Q1"])("%s is a 400", async (query) => {
    expect((await get(query)).status).toBe(400);
  });
});

describe("the pace's arithmetic", () => {
  it("counts a quarter's days to the day given, whole once it is over, none before it starts", () => {
    expect(quarterDaysTo("2027-Q1", "2027-04-01")).toBe(90);
    expect(quarterDaysTo("2027-Q1", "2027-03-31")).toBe(90);
    expect(quarterDaysTo("2027-Q1", "2027-01-01")).toBe(1);
    expect(quarterDaysTo("2027-Q1", "2026-12-31")).toBe(0);
    expect(quarterDaysTo("2028-Q1", "2028-06-01")).toBe(91);
    expect(quarterDaysTo("2026-Q4", "2027-01-01")).toBe(92);
  });

  it("a pace outside the setting's bounds offers the nearest one allowed (AC-6)", () => {
    const s = { minutesPerDay: 45, wordsPerMinute: 185 };
    // 900 minutes a day: the most the setting takes is 600.
    expect(readingPace(900 * 185 * 90, 90, s)).toEqual({ minutes: 900, offer: 600, setting: 45 });
    // Under half a minute rounds to 0: the least it takes is 1.
    expect(readingPace(1_000, 90, s)).toEqual({ minutes: 0, offer: 1, setting: 45 });
    expect(readingPace(0, 90, s)).toBeNull();
    expect(readingPace(1_000, 0, s)).toBeNull();
  });

  it("and the look back answers that offer, at your own words a minute (AC-6)", async () => {
    await sql`INSERT INTO reading_settings (user_id, words_per_minute, minutes_per_day) VALUES (${USER}, 100, 30)`;
    await book("a", 9_000_000);
    await read("a", "2027-02-01");
    expect((await q.quarterLookBack(USER, "2027-Q2", "2027-04-01")).pace).toEqual({ minutes: 1000, offer: 600, setting: 30 });
  });
});
