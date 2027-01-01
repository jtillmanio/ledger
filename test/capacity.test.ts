// Task 2.1 (F-21, D-115): capacity against the TEST database. plan_capacity reads
// reading_settings live, so 2.0's settings write alone moves 2027's figure (2.0's
// Check, its second half); its capacity is the one Settings' *a year* card shows
// (wordsPerYear); a reader with no settings row reads the defaults; planCapacity
// answers a year nothing is planned in; and a read for one year filters by that
// year before the view aggregates (architecture § Operational posture).
// Task 2.3 adds the plan editor's preview and chip totals (AC-3): the same view's
// figures, the preview's read inside a move that is rolled back.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { DEFAULT_SETTINGS, wordsPerYear } from "../src/lib/settings";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// The year and quarter you're in count only the time left (task 5.21, D-203): every reader that takes today
// from today() reads this fixed 2026 day, so 2027's and 2031's figures are whole years and stay so. The view
// plan_capacity reads the real clock, so a test of it names the day (PINNED) through plan_capacity_on.
const PINNED = "2026-06-15";
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-06-15" }));

const sql = testSql();
let q: typeof import("../src/db/plan-pick-queries")
  & typeof import("../src/db/plan-queries")
  & typeof import("../src/db/shared-queries");
let w: typeof import("../src/db/plan-writes")
  & typeof import("../src/db/settings-writes");
let planRoute: typeof import("../src/app/api/plan/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/plan-pick-queries")),
    ...(await import("../src/db/plan-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  w = {
    ...(await import("../src/db/plan-writes")),
    ...(await import("../src/db/settings-writes")),
  };
  planRoute = await import("../src/app/api/plan/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

/** The roadmap's fixture (S-06): 3,585,000 words planned in 2027, 550k of them estimated from 2,000 pages. */
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source, page_count) VALUES
    ('stated', 'Stated', 3035000, 'stated', NULL), ('pages', 'Pages', NULL, NULL, 2000)`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'stated', 'to_read'), (${USER}, 'pages', 'to_read')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
    (${USER}, 'stated', '2027-Q2', 1), (${USER}, 'pages', '2027', NULL)`;
});

/** Every row the capacity figures read, other than the settings: unchanged by a settings edit. */
const inputs = () => sql`
  SELECT (SELECT json_agg(b ORDER BY b.id) FROM books b) AS books,
         (SELECT json_agg(p ORDER BY p.book_id, p.period) FROM reading_plan p) AS plan,
         (SELECT json_agg(s ORDER BY s.book_id) FROM book_status s) AS status,
         (SELECT count(*)::int FROM read_events) AS reads`;

describe("plan_capacity reads your settings live (task 2.1, AC-1, AC-2)", () => {
  it("at 45 min/day and 185 wpm, 2027 is 118% full, with the share on estimates", async () => {
    const { year, quarters } = await q.planCapacity(USER, 2027);
    expect(year.capacity).toBe(3_038_625);
    expect(year.plannedWords).toBe(3_585_000);
    expect(year.load).toBeCloseTo(1.18, 2);
    expect(year.estimatedWords).toBe(550_000);
    expect(year.estimatedShare).toBeCloseTo(550_000 / 3_585_000, 9);
    expect(quarters.map((x) => x.period)).toEqual(["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"]);
  });

  it("45 → 60 min/day moves 2027 to 4,051,500 and 88%, and each quarter to a quarter of it, with no other write", async () => {
    const before = await inputs();
    await w.saveReadingSettings(USER, { minutesPerDay: 60 });
    expect(await inputs()).toEqual(before);

    const { year, quarters } = await q.planCapacity(USER, 2027);
    expect(year.capacity).toBe(60 * 185 * 365);
    expect(year.capacity).toBe(4_051_500);
    expect(Math.abs(year.load - 0.88)).toBeLessThanOrEqual(0.01);
    expect(year.plannedWords).toBe(3_585_000);
    for (const quarter of quarters) expect(quarter.capacity).toBe(4_051_500 / 4);
    expect(quarters[1].plannedWords).toBe(3_035_000);
    expect(quarters[1].load).toBeCloseTo(3_035_000 / (4_051_500 / 4), 9);
  });

  it("the view's capacity is wordsPerYear's, the figure Settings shows, through every leap rule", async () => {
    await w.saveReadingSettings(USER, { minutesPerDay: 30, wordsPerMinute: 250 });
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES
      ('y2000', 'Y2000', 1, 'stated'), ('y2100', 'Y2100', 1, 'stated'), ('y0', 'Y0', 1, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
      (${USER}, 'y2000', 'to_read'), (${USER}, 'y2100', 'to_read'), (${USER}, 'y0', 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
      (${USER}, 'stated', '2028', NULL), (${USER}, 'y2000', '2000', NULL), (${USER}, 'y2100', '2100', NULL),
      (${USER}, 'y0', '0000', NULL)`;
    await sql`DELETE FROM reading_plan WHERE book_id = 'stated' AND period = '2027-Q2'`;
    const settings = await q.readingSettings(USER);
    // Every year a row is planned in: one the period CHECK admits (0000) can't make the view throw.
    const planned = await sql<{ year: number; capacity: number }[]>`
      SELECT year, capacity FROM plan_capacity_on(${PINNED}::date) WHERE user_id = ${USER} AND quarter IS NULL ORDER BY year`;
    expect(planned.map((r) => r.year)).toEqual([0, 2000, 2027, 2028, 2100]);
    for (const { year, capacity } of planned) expect(capacity, String(year)).toBe(wordsPerYear(settings, year));
    expect(wordsPerYear(settings, 2028)).toBe(30 * 250 * 366);
    expect(wordsPerYear(settings, 2100)).toBe(30 * 250 * 365);
    expect(wordsPerYear(settings, 2000)).toBe(30 * 250 * 366);
  });

  it("with no settings row, the defaults: words per page as well as the pace", async () => {
    const [row] = await sql`SELECT count(*)::int AS n FROM reading_settings`;
    expect(row.n).toBe(0);
    const { year } = await q.planCapacity(USER, 2027);
    expect(year.capacity).toBe(wordsPerYear(DEFAULT_SETTINGS, 2027));
    expect(year.estimatedWords).toBe(2000 * DEFAULT_SETTINGS.wordsPerPage);
    await w.saveReadingSettings(USER, { wordsPerPage: 300 });
    expect((await q.planCapacity(USER, 2027)).year.estimatedWords).toBe(600_000);
  });

  it("a year nothing is planned in is empty at your capacity", async () => {
    await w.saveReadingSettings(USER, { minutesPerDay: 60 });
    const { year, quarters } = await q.planCapacity(USER, 2031);
    expect(year).toMatchObject({ period: "2031", quarter: null, capacity: 4_051_500, plannedWords: 0, books: 0, load: 0, estimatedShare: null });
    expect(quarters.map((x) => [x.period, x.capacity, x.plannedWords])).toEqual(
      [1, 2, 3, 4].map((n) => [`2031-Q${n}`, 4_051_500 / 4, 0]));
  });
});

describe("the plan editor's preview and chip totals (task 2.3, AC-3)", () => {
  const get = async (params: Record<string, string>) => {
    const res = await planRoute.GET(new Request(`http://x/api/plan?${new URLSearchParams(params)}`));
    expect(res.status, JSON.stringify(params)).toBe(200);
    return res.json();
  };
  const Q = 3_038_625 / 4;

  beforeEach(async () => {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('small', 'Small', 150000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'small', 'to_read')`;
  });

  it("a preview answers the target's total after the move and how far over, writes nothing, and matches the move", async () => {
    const before = await inputs();
    // 2027's bare-year book (550k estimated) into Q2, which holds 3,035,000 already: over.
    const { budget: over } = await get({ bookId: "pages", from: "2027", to: "2027-Q2" });
    expect(over).toEqual({ period: "2027-Q2", plannedWords: 3_585_000, capacity: Q, over: 3_585_000 - Q });
    // A Someday book into an empty quarter: it fits.
    const { budget: fits } = await get({ bookId: "small", from: "someday", to: "2027-Q3" });
    expect(fits).toEqual({ period: "2027-Q3", plannedWords: 150_000, capacity: Q, over: null });
    expect(await inputs()).toEqual(before);

    await w.planMove(USER, "pages", "2027", "2027-Q2");
    const { quarters } = await q.planCapacity(USER, 2027);
    expect([quarters[1].plannedWords, quarters[1].capacity]).toEqual([over.plannedWords, over.capacity]);
  });

  it("a book not in the library yet previews by its words; a year nothing is planned in at your capacity", async () => {
    expect((await get({ words: "200000", to: "2027-Q2" })).budget)
      .toEqual({ period: "2027-Q2", plannedWords: 3_235_000, capacity: Q, over: 3_235_000 - Q });
    const year = wordsPerYear(DEFAULT_SETTINGS, 2031);
    expect((await get({ words: "200000", to: "2031" })).budget)
      .toEqual({ period: "2031", plannedWords: 200_000, capacity: year, over: null });
    expect((await get({ to: "2031-Q1" })).budget)
      .toEqual({ period: "2031-Q1", plannedWords: 0, capacity: year / 4, over: null });
  });

  it("a preview of a book that isn't where it says is 404", async () => {
    const res = await planRoute.GET(new Request("http://x/api/plan?bookId=small&from=2027&to=2027-Q2"));
    expect(res.status).toBe(404);
  });

  it("the chips: five years from the first, each year and quarter as planCapacity reads it, an empty year at your capacity", async () => {
    await w.saveReadingSettings(USER, { minutesPerDay: 60 });
    const { years } = await get({ firstYear: "2027" });
    expect(years.map((y: { year: { period: string } }) => y.year.period)).toEqual(["2027", "2028", "2029", "2030", "2031"]);
    // Each quarter also says the day it opens while it is closed (task 5.34, TASK-211): null here, where this file opens
    // every quarter; the days themselves are test/plan-opens-payload.test.ts's.
    const asChips = async (y: number) => {
      const cap = await q.planCapacity(USER, y);
      return { ...cap, quarters: cap.quarters.map((c) => ({ ...c, opensOn: null })) };
    };
    expect(years[0]).toEqual(await asChips(2027));
    for (const [i, y] of [2028, 2029, 2030, 2031].entries()) expect(years[i + 1], String(y)).toEqual(await asChips(y));
    expect(years[1].year).toMatchObject({ plannedWords: 0, capacity: 60 * 185 * 366 });
  });
});

describe("the period you're in counts from today (task 5.21, D-203)", () => {
  // 45 min x 185 wpm, the defaults: a day is 8,325 words; 2026 and 2027 have 365 days.
  const DAY = 45 * 185;
  const WHOLE_Q = (DAY * 365) / 4;
  const DEC_1 = "2026-12-01";
  const room = (p: { capacity: number; plannedWords: number }) => Math.floor(p.capacity - p.plannedWords);

  /** A book of `words` in `period`, to read, or read (a text read) on `readOn`. */
  async function planned(id: string, words: number, period: string, ordinal: number | null, readOn?: string) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${id}, ${words}, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${USER}, ${id}, ${readOn ? "read" : "to_read"}, ${readOn ?? null}, ${readOn ? "exact" : "none"})`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
  }

  it("on 2026-12-01, 2026-Q4 and 2026 have 31 days of room; 2027-Q1 a whole quarter; a read book takes none of it, a 100k one 100k (AC-1)", async () => {
    const empty = await q.planCapacity(USER, 2026, undefined, DEC_1);
    expect(room(empty.quarters[3])).toBe(31 * 45 * 185);
    expect(room(empty.quarters[3])).toBe(258_075);
    expect(room(empty.year)).toBe(258_075);
    expect(room((await q.planCapacity(USER, 2027, undefined, DEC_1)).quarters[0])).toBe(759_656);

    await planned("done", 300_000, "2026-Q4", 1, "2026-11-15");
    const withRead = await q.planCapacity(USER, 2026, undefined, DEC_1);
    expect(withRead.quarters[3].plannedWords).toBe(300_000);
    expect(room(withRead.quarters[3])).toBe(258_075);
    expect(room(withRead.year)).toBe(258_075);

    await planned("next", 100_000, "2026-Q4", 2);
    const both = await q.planCapacity(USER, 2026, undefined, DEC_1);
    expect(room(both.quarters[3])).toBe(158_075);
    expect(room(both.year)).toBe(158_075);
  });

  it("a year nothing counts in and a year the view holds answer 2026-Q4 alike, and Q1–Q3 as a whole quarter (AC-2)", async () => {
    const empty = await q.planCapacity(USER, 2026, undefined, DEC_1);
    await planned("spring", 100_000, "2026-Q2", 1);
    const held = await q.planCapacity(USER, 2026, undefined, DEC_1);
    for (const capacity of [empty, held]) {
      expect(capacity.quarters.map((x) => x.capacity)).toEqual([WHOLE_Q, WHOLE_Q, WHOLE_Q, 258_075]);
      expect(capacity.year.capacity).toBe(258_075);
    }
    // planYears reads the same figures, an empty year and a held one alike.
    const [y2026, y2027] = await q.planYears(USER, 2026, 2, DEC_1);
    expect(y2026).toEqual(held);
    expect(y2027.quarters[0].capacity).toBe(WHOLE_Q);
  });

  it("today counts: on 2026-12-31 2026-Q4 has one day; on 2027-01-01 it is past and whole again (AC-3)", async () => {
    for (const path of ["empty", "held"] as const) {
      if (path === "held") await planned("spring", 100_000, "2026-Q2", 1);
      const last = await q.planCapacity(USER, 2026, undefined, "2026-12-31");
      expect(last.quarters[3].capacity, path).toBe(8_325);
      expect(last.year.capacity, path).toBe(8_325);
      const after = await q.planCapacity(USER, 2026, undefined, "2027-01-01");
      expect(after.quarters[3].capacity, path).toBe(WHOLE_Q);
      expect(after.year.capacity, path).toBe(DAY * 365);
      // 2027-01-01 is 2027's first day: its Q1 is the quarter you're in, all 90 days of it left.
      expect((await q.planCapacity(USER, 2027, undefined, "2027-01-01")).quarters[0].capacity, path).toBe(90 * DAY);
    }
  });

  it("Fits the room left fills 2026-Q4's 31 days: 58,075 after 200k planned, so 50k fits and 100k never does (AC-4)", async () => {
    await planned("planned", 200_000, "2026-Q4", 1);
    for (const [id, words] of [["fifty", 50_000], ["hundred", 100_000]] as const) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${id}, ${words}, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
    }
    const q4 = (await q.planCapacity(USER, 2026, undefined, DEC_1)).quarters[3];
    expect(room(q4)).toBe(58_075);
    const fits = (await q.planSuggestionViews(USER, "2026-Q4", DEC_1)).byReason.filter((s) => s.reason === "fits_room").map((s) => s.id);
    expect(fits).toContain("fifty");
    expect(fits).not.toContain("hundred");
  });

  it("the views plan_capacity and plan_overage are their functions at the real Eastern day", async () => {
    // easternDay, not today(): this file fixes today() at PINNED, and the views read the clock.
    const { easternDay } = await import("../src/lib/finish-date");
    const day = easternDay(new Date());
    const thisYear = Number(day.slice(0, 4));
    const thisQuarter = `${thisYear}-Q${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1}`;
    // Only this test's two books: the fixture's 2027 plan is in the year you're in from 2027 on.
    await sql`DELETE FROM reading_plan`;
    // 1k fits even a quarter's last day (8,325 words); 3M passes a whole quarter.
    await planned("now", 1_000, thisQuarter, 1);
    await planned("big", 3_000_000, thisQuarter, 2);
    const view = await sql`SELECT * FROM plan_capacity WHERE user_id = ${USER} AND year = ${thisYear} ORDER BY quarter NULLS FIRST`;
    const on = await sql`SELECT * FROM plan_capacity_on(${day}::date) WHERE user_id = ${USER} AND year = ${thisYear} ORDER BY quarter NULLS FIRST`;
    expect(view).toEqual(on);
    expect((await q.planCapacity(USER, thisYear, undefined, day)).year.capacity).toBe(view[0].capacity);
    const overage = await sql`SELECT * FROM plan_overage WHERE user_id = ${USER} AND year = ${thisYear} ORDER BY quarter, ordinal`;
    expect(overage).toEqual(await sql`SELECT * FROM plan_overage_on(${day}::date) WHERE user_id = ${USER} AND year = ${thisYear} ORDER BY quarter, ordinal`);
    expect(overage.map((o) => o.past_rule)).toEqual([false, true]);
  });

  it("plan_overage_on rules the quarter you're in at its days left: 300k fits a whole quarter, not December's 31 days", async () => {
    await planned("long", 300_000, "2026-Q4", 1);
    const at = async (day: string) => (await sql`SELECT capacity, past_rule FROM plan_overage_on(${day}::date)
      WHERE user_id = ${USER} AND book_id = 'long'`)[0];
    expect(await at("2026-06-15")).toEqual({ capacity: WHOLE_Q, past_rule: false });
    expect(await at(DEC_1)).toEqual({ capacity: 258_075, past_rule: true });
    expect((await q.planOverage(USER, 2026, DEC_1)).books.map((b) => b.id)).toEqual(["long"]);
    expect((await q.planOverage(USER, 2026, "2026-06-15")).books).toEqual([]);
  });
});

describe("a book in hand you didn't plan takes room in the quarter you're in (task 5.45, D-224)", () => {
  // The roadmap's Check: today 2026-11-15, 2026-Q4 holds one 100k book to read; U is 200k, Reading at 40%, with no
  // plan row, so 120k left. The file's fixture plans 2027 only, so 2026 is "nothing planned" until P goes in.
  const DAY = "2026-11-15";
  type Cap = { planned_words: number; books: number; read_books: number; unknown_books: number; capacity: number };
  const cap = async (period: string) => (await sql<Cap[]>`
    SELECT planned_words, books, read_books, unknown_books, capacity FROM plan_capacity_on(${DAY}::date)
    WHERE user_id = ${USER} AND period = ${period}`)[0];
  const words = async (...periods: string[]) => Promise.all(periods.map(async (p) => (await cap(p))?.planned_words));
  const planRows = async () => (await sql`SELECT count(*)::int AS n FROM reading_plan`)[0].n;

  async function plannedP() {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('p', 'P', 100000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'p', 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'p', '2026-Q4', 1)`;
  }
  /** U, 200k (or `count` words, null for none), in `status`, at `percent` (null: no position). */
  async function inHand(status = "reading", percent: number | null = 40, count: number | null = 200_000) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('u', 'U', ${count}, ${count === null ? null : "stated"})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision, position_percent)
      VALUES (${USER}, 'u', ${status}, '2026-11-01', 'exact', ${percent})`;
  }

  it("Check (AC-1): 2026-Q4 and 2026 count U's 120k left beside the planned 100k; cleared 300k; Listening 100k; planned in 2027-Q1, there and not here; it runs ahead of the planned book; nothing is planned for you", async () => {
    await plannedP();
    expect(await words("2026-Q4", "2026")).toEqual([100_000, 100_000]);

    await inHand();
    const before = await planRows();
    expect(await words("2026-Q4", "2026")).toEqual([220_000, 220_000]);
    // book_position's own figure: the Check's 120k is 1.9b's words left, not a second rule.
    expect((await sql`SELECT words_left FROM book_position WHERE book_id = 'u'`)[0].words_left).toBe(120_000);
    // It takes room ahead of the quarter's ranked books: the planned book's running end is U's 120k + its 100k,
    // and U itself is no row of the overage, so *move the overage* never offers it.
    const overage = await sql`SELECT book_id, end_words FROM plan_overage_on(${DAY}::date) WHERE user_id = ${USER} AND period = '2026-Q4'`;
    expect(overage.map((o) => [o.book_id, Number(o.end_words)])).toEqual([["p", 220_000]]);
    expect(await planRows()).toBe(before);

    await sql`UPDATE book_status SET position_percent = NULL WHERE book_id = 'u'`;
    expect(await words("2026-Q4", "2026")).toEqual([300_000, 300_000]);

    await sql`UPDATE book_status SET status = 'listening', position_percent = 40 WHERE book_id = 'u'`;
    expect(await words("2026-Q4", "2026")).toEqual([100_000, 100_000]);

    // Planned in 2027-Q1, U is plan_book_words' book, at its words as a planned book's are (a planned book in hand
    // keeps its planned words: the plan gate's answer).
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'u'`;
    const q1Before = (await cap("2027-Q1")).planned_words;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'u', '2027-Q1', 1)`;
    expect(await words("2026-Q4", "2026")).toEqual([100_000, 100_000]);
    expect((await cap("2027-Q1")).planned_words).toBe(q1Before + 200_000);
    expect((await sql`SELECT period, words FROM plan_book_words WHERE book_id = 'u'`).map((r) => [r.period, r.words]))
      .toEqual([["2027-Q1", 200_000]]);
  });

  it("an On deck row is no plan (AC-2): U On deck and Reading at 40% counts its 120k in 2026-Q4", async () => {
    await plannedP();
    await inHand();
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'u', 'on_deck', 1)`;
    expect(await words("2026-Q4", "2026")).toEqual([220_000, 220_000]);
  });

  it("a year with nothing planned gets its rows (AC-3): 2026-Q4 and 2026 at 120k, one book, none read", async () => {
    expect(await cap("2026")).toBeUndefined();
    await inHand();
    for (const period of ["2026-Q4", "2026"]) {
      expect(await cap(period), period).toMatchObject({ planned_words: 120_000, books: 1, read_books: 0, unknown_books: 0 });
    }
    // The other quarters are there at 0, as for any year the view holds.
    expect(await words("2026-Q1", "2026-Q2", "2026-Q3")).toEqual([0, 0, 0]);
    // Its capacity is still its days left, 47 of 2026-Q4 at the defaults, today included: U takes room, not time.
    expect((await cap("2026-Q4")).capacity).toBe(47 * 45 * 185);
  });

  it("a book in hand of unknown words adds 0 and counts in unknown_books (AC-4), as a planned one does", async () => {
    await plannedP();
    await inHand("reading", 40, null);
    expect(await cap("2026-Q4")).toMatchObject({ planned_words: 100_000, books: 2, unknown_books: 1 });
    // Pages give it words as they give a planned book (275 a page by default), its position applied.
    await sql`UPDATE books SET page_count = 400 WHERE id = 'u'`;
    expect(await cap("2026-Q4")).toMatchObject({ planned_words: 100_000 + 400 * 275 * 0.6, books: 2, unknown_books: 0 });
  });

  it("the pace line counts it as left with the days left unchanged, and the rest of the quarter runs after it", async () => {
    await plannedP();
    const pace = async () => (await sql`SELECT left_words, fits_words FROM quarter_pace_on(${DAY}::date) WHERE user_id = ${USER}`)[0];
    const without = await pace();
    expect(without.left_words).toBe(100_000);
    await inHand();
    const withU = await pace();
    expect(withU.left_words).toBe(220_000);
    expect(withU.fits_words).toBe(without.fits_words);
    const rest = await sql`SELECT book_id, end_words FROM quarter_rest_on(${DAY}::date) WHERE user_id = ${USER}`;
    expect(rest.map((r) => [r.book_id, Number(r.end_words)])).toEqual([["p", 220_000]]);
  });

  it("a removed book and a finished one take no room: each change takes its 120k back out", async () => {
    await plannedP();
    await inHand();
    expect(await words("2026-Q4")).toEqual([220_000]);
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'u'`;
    expect(await words("2026-Q4")).toEqual([100_000]);
    await sql`UPDATE books SET deleted_at = NULL WHERE id = 'u'`;
    expect(await words("2026-Q4")).toEqual([220_000]);
    await sql`UPDATE book_status SET status = 'read', finished_on = ${DAY}, finished_on_precision = 'exact', position_percent = NULL WHERE book_id = 'u'`;
    expect(await words("2026-Q4")).toEqual([100_000]);
  });
});

type PlanNode = { "Node Type": string; "Relation Name"?: string; "Index Cond"?: string; Filter?: string; Plans?: PlanNode[] };
const nodes = (n: PlanNode): PlanNode[] => [n, ...(n.Plans ?? []).flatMap(nodes)];

describe("a read for one year filters by it before it aggregates (task 2.1)", () => {
  it("the years come from a scan of reading_plan that applies the year itself", async () => {
    const [row] = await sql.unsafe(`EXPLAIN (FORMAT JSON) SELECT * FROM plan_capacity WHERE user_id = '${USER}' AND year = 2027`);
    const conds = nodes((row["QUERY PLAN"] as { Plan: PlanNode }[])[0].Plan)
      .filter((n) => n["Relation Name"] === "reading_plan")
      .map((n) => [n["Index Cond"], n.Filter].filter(Boolean).join(" "));
    expect(conds.length).toBeGreaterThan(0);
    // A pushed-down qual, not a cost choice: the years plan_capacity aggregates come from a scan
    // that keeps 2027's rows only, so no other year is summed and thrown away. Which scans the
    // planner picks for the rest depends on the table's statistics, so they aren't asserted.
    expect(conds.some((c) => /\(period, 4\)\)::integer END = 2027\)/.test(c)), conds.join("\n")).toBe(true);
  });

  it("so does plan_capacity_on with the day as a bound parameter, the form planCapacity sends (task 5.21)", async () => {
    const [row] = await sql.unsafe(
      `EXPLAIN (FORMAT JSON) SELECT * FROM plan_capacity_on($1::date) WHERE user_id = $2 AND year = $3`, [PINNED, USER, 2027]);
    const conds = nodes((row["QUERY PLAN"] as { Plan: PlanNode }[])[0].Plan)
      .filter((n) => n["Relation Name"] === "reading_plan")
      .map((n) => [n["Index Cond"], n.Filter].filter(Boolean).join(" "));
    expect(conds.some((c) => /\(period, 4\)\)::integer END = (2027|\$3)\)/.test(c)), conds.join("\n")).toBe(true);
  });
});
