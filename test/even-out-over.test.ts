// Roadmap 5.68 and code audit DBW-3 (D-280), against the TEST database, through the route: *Even out the quarters* in the
// year you're in moves only the books left to read in the quarter you're in and the later ones. A quarter already over
// keeps every book, a finished book stays where it was read, and the preview is what the write then leaves. With a book
// in two of the year's quarters the payload says so. The sheet's lines are test/rebalance-closed.test.tsx's.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const clock = vi.hoisted(() => ({ day: "2026-09-20" }));
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("../src/lib/auth")>()), apiUserId: async () => USER }));

const sql = testSql();
let route: typeof import("../src/app/api/plan/rebalance/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/plan/rebalance/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-09-20";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  // A minute a day, so 2026 is over; Q4 opened on the 17th (N = 2).
  await sql`INSERT INTO reading_settings (user_id, minutes_per_day, plan_opens_weeks) VALUES (${USER}, 1, 2)`;
});

/** A 100k book planned in 2026's quarter `n`, read on `on` or still to read. */
async function put(id: string, n: number, ordinal: number, on: string | null = null) {
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${id}, 100000, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, ${on ? "read" : "to_read"}, ${on}, ${on ? "exact" : "none"})`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${`2026-Q${n}`}, ${ordinal})`;
}
const layout = async () => {
  const quarters: string[][] = [[], [], [], []];
  for (const r of await sql`SELECT book_id, right(period, 1)::int AS q FROM reading_plan ORDER BY period, ordinal`) quarters[r.q - 1].push(r.book_id);
  return quarters;
};
const preview = async () => (await route.GET(new Request("http://x/api?year=2026"))).json();
const send = (method: "POST" | "DELETE", body: unknown) => route[method](new Request("http://x", { method, body: JSON.stringify(body) }));
/** Even out, checking the write leaves the words the preview said. */
async function evenOut() {
  const said = (await preview()).even;
  const res = await send("POST", { action: "even", year: 2026 });
  expect(res.status).toBe(200);
  expect((await layout()).map((b) => b.length * 100_000)).toEqual(said);
  return (await res.json()).undo;
}

it("5.68's Check: three books in Q3 and one in Q4 become two and two, none in Q1 or Q2, in the same order", async () => {
  await put("a", 3, 1); await put("b", 3, 2); await put("c", 3, 3); await put("d", 4, 1);
  const undo = await evenOut();
  expect(await layout()).toEqual([[], [], ["a", "b"], ["c", "d"]]);
  expect((await send("DELETE", { undo })).status).toBe(200);
  expect(await layout()).toEqual([[], [], ["a", "b", "c"], ["d"]]);
});

it("a book left in a quarter that is over stays, and so do the finished ones, whose words count to their quarter's share", async () => {
  await put("r1", 1, 1, "2026-02-10"); await put("left", 2, 1); await put("r2", 2, 2, "2026-05-10");
  await put("r3", 3, 1, "2026-08-10"); await put("a", 3, 2); await put("b", 3, 3); await put("c", 3, 4);
  await evenOut();
  // 400k over Q3 and Q4: r3's 100k leave Q3 room for one more.
  expect(await layout()).toEqual([["r1"], ["left", "r2"], ["r3", "a"], ["b", "c"]]);
});

it("in Q4 there is nowhere to move a book: the preview is the plan as it is, and the write moves nothing (DBW-3)", async () => {
  clock.day = "2026-11-10";
  await put("r1", 1, 1, "2026-02-10"); await put("r2", 2, 1, "2026-05-10"); await put("r3", 3, 1, "2026-08-10");
  for (let i = 1; i <= 5; i++) await put(`u${i}`, 4, i);
  const before = await layout();
  const said = await preview();
  expect(said.even).toEqual(said.quarters.map((p: { plannedWords: number }) => p.plannedWords));
  await evenOut();
  expect(await layout()).toEqual(before);
});

it("a book read in Q3 and planned again in Q4 is said before the press, as the write refuses it", async () => {
  await put("a", 3, 1); await put("b", 3, 2, "2026-08-10");
  expect((await preview()).twice).toBe(false);
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 'b', '2026-Q4', 1, true)`;
  expect((await preview()).twice).toBe(true);
  expect((await send("POST", { action: "even", year: 2026 })).status).toBe(409);
});
