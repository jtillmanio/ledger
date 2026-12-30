// Code audit DBW-1 and VIEW-2 (D-280), against the TEST database: a book planned in a quarter and read there, then
// started again. Its finished plan row stays where it was read, through the quarter's close (5.35), and still counts as
// read there; the new read counts where it is planned, or in the quarter you're in when it isn't. Everything goes
// through the app's routes and the carry a page's render runs. The rule is `plan_finished` (etl/views.sql).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const clock = vi.hoisted(() => ({ day: "2026-12-10" }));
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("../src/lib/auth")>()), apiUserId: async () => USER }));

const sql = testSql();
let status: typeof import("../src/app/api/progress/book/route");
let plan: typeof import("../src/app/api/plan/route");
let carry: typeof import("../src/db/carry");
let q: typeof import("../src/db/plan-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  status = await import("../src/app/api/progress/book/route");
  plan = await import("../src/app/api/plan/route");
  carry = await import("../src/db/carry");
  q = await import("../src/db/plan-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// X, 100k words, To read; G is planned in 2027-Q1 already.
beforeEach(async () => {
  clock.day = "2026-12-10";
  await truncateAll(sql);
  await sql`DELETE FROM quarter_planned`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  for (const id of ["x", "g"]) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${`Book ${id}`}, 100000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  }
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'g', '2027-Q1', 1)`;
  await sql`INSERT INTO quarter_planned (period, books, words, carried) VALUES ('2026-Q4', 1, 100000, 0)`;
});

const send = async (route: { POST: (r: Request) => Promise<Response> }, body: unknown) => {
  const res = await route.POST(new Request("http://x", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
};
const place = (to: string) => send(plan, { bookId: "x", from: "someday", to });
const start = (as = "reading") => send(status, { bookId: "x", status: as });
const finish = (f: Record<string, string | number>) => send(status, { bookId: "x", status: "read", finish: f });
const render = () => carry.carryOnRender(USER, clock.day);
const rows = async () => (await sql<{ r: string }[]>`
  SELECT period || ':' || book_id || '@' || ordinal || CASE WHEN reread THEN ' reread' ELSE '' END AS r
  FROM reading_plan ORDER BY period, ordinal`).map((r) => r.r);
/** A period's books, those read, and words, as the plan counts them on the day; null when it has no row. */
const counted = async (period: string) => {
  const [r] = await sql`SELECT books, read_books, planned_words FROM plan_capacity_on(${clock.day}::date)
    WHERE user_id = ${USER} AND period = ${period}`;
  return r ? [r.books, r.read_books, r.planned_words] : null;
};
const carried = async () => (await sql`SELECT carried FROM quarter_planned WHERE period = '2026-Q4'`)[0].carried;

/** Planned in 2026-Q4, started and finished there. */
async function readInQ4(f: Record<string, string | number> = { mode: "date", date: "2026-12-20" }) {
  await place("2026-Q4");
  await start();
  clock.day = "2026-12-24";
  await finish(f);
}

describe("the quarter's close leaves a finished book's row where it was read (DBW-1)", () => {
  it.each([
    ["on a day", { mode: "date", date: "2026-12-20" }],
    ["with no date", { mode: "none" }],
    ["in the year alone", { mode: "year", year: 2026 }],
  ])("read again in January after a finish %s", async (_how, f) => {
    await readInQ4(f as Record<string, string | number>);
    clock.day = "2027-01-20";
    await start();
    expect(await render()).toBeNull();
    expect(await rows()).toEqual(["2026-Q4:x@1", "2027-Q1:g@1"]);
    expect(await carried()).toBe(0);
    expect(await counted("2026-Q4")).toEqual([1, 1, 100_000]);
  });

  it("with the reread planned in Q1, both rows stay, and finishing it takes out only the reread's", async () => {
    await readInQ4();
    clock.day = "2027-01-20";
    await place("2027-Q1");
    await start();
    expect(await render()).toBeNull();
    expect(await rows()).toEqual(["2026-Q4:x@1", "2027-Q1:g@1", "2027-Q1:x@2 reread"]);
    await finish({ mode: "none" });
    expect(await rows()).toEqual(["2026-Q4:x@1", "2027-Q1:g@1"]);
  });

  it("a first read still in hand is carried as before, and so is a book read long ago and planned again", async () => {
    await place("2026-Q4");
    await start();
    // An undated read from before: which read the row is for isn't known, so it stays the one in hand's.
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES
      (${USER}, 'x', '2019-05-01', 'exact'), (${USER}, 'x', NULL, 'none')`;
    clock.day = "2027-01-20";
    expect((await render())?.moves.map((m) => m.bookId)).toEqual(["x"]);
    expect(await rows()).toEqual(["2027-Q1:x@1", "2027-Q1:g@2"]);
    expect(await carried()).toBe(1);
  });
});

describe("while you read it again, the finished row counts as read (VIEW-2)", () => {
  /** Read in 2026-Q1, now July. */
  async function readInQ1() {
    clock.day = "2026-02-01";
    await place("2026-Q1");
    await start();
    clock.day = "2026-02-25";
    await finish({ mode: "date", date: "2026-02-20" });
    clock.day = "2026-07-10";
  }

  it("starting a planned reread changes no figure: a read in Q1, and one to read in Q3", async () => {
    await readInQ1();
    await place("2026-Q3");
    const figures = async () => [await counted("2026"), await counted("2026-Q1"), await counted("2026-Q3")];
    const before = await figures();
    expect(before).toEqual([[2, 1, 200_000], [1, 1, 100_000], [1, 0, 100_000]]);
    await start();
    expect(await figures()).toEqual(before);
  });

  it("a reread you didn't plan takes its room in the quarter you're in, and the read one keeps its place", async () => {
    await readInQ1();
    await start();
    expect(await counted("2026-Q1")).toEqual([1, 1, 100_000]);
    expect(await counted("2026-Q3")).toEqual([1, 0, 100_000]);
    expect((await q.unplannedInHand(USER, "2026-Q3", clock.day)).map((b) => b.id)).toEqual(["x"]);
    // By ear it takes no reading time (D-112): the read in Q1 is all that counts.
    await start("listening");
    expect(await counted("2026-Q1")).toEqual([1, 1, 100_000]);
    expect(await counted("2026-Q3")).toEqual([0, 0, 0]);
  });

  it("a bare year's row is finished the same way", async () => {
    await place("2026");
    await start();
    clock.day = "2026-12-24";
    await finish({ mode: "date", date: "2026-12-20" });
    clock.day = "2027-02-01";
    await start();
    expect(await counted("2026")).toEqual([1, 1, 100_000]);
    expect(await counted("2027-Q1")).toEqual([2, 0, 200_000]);
  });
});
