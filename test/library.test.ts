// The made-up library that `npm run perf:queries` times the pages on (docs/UPKEEP.md § App speed): a schema change
// that breaks it should show here, not in a month's job. A fiftieth of the size, so it is quick.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { FORGET_ROW_COUNTS } from "./global-setup";
import { fillLibrary, LIBRARY } from "./library";
import { insertSample, pages, USER } from "./pages";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
}));

const sql = testSql();
beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  await truncateAll(sql);
  await insertSample(sql);
  await fillLibrary(sql, 0.02);
});
afterAll(async () => {
  await truncateAll(sql);
  await sql.unsafe(FORGET_ROW_COUNTS).simple(); // the fill ends in ANALYZE
  await (await import("../src/db")).sql.end();
  await sql.end();
});

it("fills every medium in proportion, beside the sample's rows", async () => {
  const [n] = await sql`
    SELECT (SELECT count(*)::int FROM issues) - 2 AS issues, (SELECT count(*)::int FROM books) - 1 AS books,
           (SELECT count(*)::int FROM run_issues WHERE run_id LIKE 'run-%') AS placements,
           (SELECT count(*)::int FROM issue_progress) AS read, (SELECT count(*)::int FROM reading_plan) AS planned,
           (SELECT count(*)::int FROM titles) - 1 AS titles, (SELECT count(*)::int FROM read_events) AS finishes`;
  expect(n.issues).toBe(Math.round(LIBRARY.issues * 0.02));
  expect(n.books).toBe(Math.round(LIBRARY.books * 0.02));
  expect(n.titles).toBe(Math.round(LIBRARY.movies * 0.02) + Math.round(LIBRARY.shows * 0.02));
  expect(n.placements).toBeGreaterThanOrEqual(n.issues);
  for (const some of [n.read, n.planned, n.finishes]) expect(some).toBeGreaterThan(0);
});

it("gives every page something it can render", async () => {
  const failed: string[] = [];
  for (const [route, render] of pages) await render().catch((e) => failed.push(`${route}: ${e.message}`));
  expect(failed).toEqual([]);
});
