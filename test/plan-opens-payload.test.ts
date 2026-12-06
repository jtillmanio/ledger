// Task 5.34, part 3 of 4 (TASK-211, D-210) against the TEST database: the payloads the screens that place
// a book read carry each quarter's opening day, so no client works the rule out (task Context). The
// picker's chips (`GET /api/plan?firstYear=`) and *Place them* (`GET /api/plan?unplaced=`) answer
// `opensOn` on every quarter: the day it opens while it is closed, null once it takes books. N is
// `reading_settings.plan_opens_weeks` (default 2). The pure rule is test/plan-open.test.ts; the screens
// drawing it are test/plan-picker-closed.test.tsx, test/plan-page.test.tsx and the browser specs.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

/** The Eastern day the routes read as today: each test sets it. */
const clock = vi.hoisted(() => ({ day: "2026-12-18" }));

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));

const sql = testSql();
let planRoute: typeof import("../src/app/api/plan/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  planRoute = await import("../src/app/api/plan/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-12-18";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

type Quarter = { period: string; opensOn: string | null; plannedWords: number };

async function get(query: string) {
  const res = await planRoute.GET(new Request(`http://ledger.test/api/plan?${query}`));
  expect(res.status).toBe(200);
  return res.json();
}

/** Each quarter of the chips' years as `period → opensOn`. */
async function chips(firstYear: number) {
  const { years } = await get(`firstYear=${firstYear}`) as { years: { quarters: Quarter[] }[] };
  return Object.fromEntries(years.flatMap((y) => y.quarters.map((q) => [q.period, q.opensOn])));
}

describe("the picker's chips carry each quarter's opening day (AC-2, AC-4)", () => {
  it("N = 2, today 2026-12-18: 2026-Q4 and 2027-Q1 open; 2027-Q2-Q4 closed until 18 Mar, 17 Jun and 17 Sep", async () => {
    const opens = await chips(2026);
    expect(opens["2026-Q4"]).toBeNull();
    expect(opens["2027-Q1"]).toBeNull();
    expect(opens["2027-Q2"]).toBe("2027-03-18");
    expect(opens["2027-Q3"]).toBe("2027-06-17");
    expect(opens["2027-Q4"]).toBe("2027-09-17");
    // A quarter already over is never closed, and every later year is closed throughout.
    expect(opens["2026-Q1"]).toBeNull();
    expect(opens["2028-Q1"]).toBe("2027-12-18");
  });

  it("the day before, 2027-Q1 is still closed, opening 18 Dec", async () => {
    clock.day = "2026-12-17";
    expect((await chips(2026))["2027-Q1"]).toBe("2026-12-18");
  });

  it("with N = 0 and today 2026-12-18, 2027-Q1 opens on its first day, 1 Jan", async () => {
    await sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${USER}, 0)`;
    const opens = await chips(2026);
    expect(opens["2026-Q4"]).toBeNull();
    expect(opens["2027-Q1"]).toBe("2027-01-01");
  });

  it("a year with books planned carries the same days as an empty one", async () => {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('a', 'Book a', 200000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'a', 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'a', '2027-Q2', 1)`;
    const { years } = await get("firstYear=2027") as { years: { quarters: Quarter[] }[] };
    const q2 = years[0].quarters[1];
    expect(q2).toMatchObject({ period: "2027-Q2", opensOn: "2027-03-18", plannedWords: 200_000 });
    expect(years[0].quarters[0].opensOn).toBeNull();
  });
});

describe("Place them's quarters carry the same days", () => {
  it("GET ?unplaced=2027 on 2026-12-18: Q1 open, Q2-Q4 with their days", async () => {
    const body = await get("unplaced=2027") as { quarters: Quarter[] };
    expect(body.quarters.map((q) => q.opensOn)).toEqual([null, "2027-03-18", "2027-06-17", "2027-09-17"]);
  });
});
