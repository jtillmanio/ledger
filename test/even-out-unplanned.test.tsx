// @vitest-environment happy-dom
// Task 5.45b (TASK-317, D-224): *Even out*'s line on the rebalance sheet counts the book in hand you didn't plan.
// The roadmap Check's fixture on the TEST database, answered by the route itself and drawn by the sheet: the
// quarter you're in holds One (92k), Two (read, 30k) and Three (100k), and the hero is Reading with no plan row
// (146k). The rule and the write are test/plan-rail.test.ts's and test/plan-acceptance.test.ts's.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { RebalanceBody } from "../src/components/RebalanceSheet";
import { SheetCloseProvider } from "../src/components/Sheet";
import { UndoProvider } from "../src/components/Undo";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// The 15th of June 2026, in Q2, with every quarter open: a closed one turns *Even out* off (test/rebalance-closed.test.tsx).
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-06-15" }));
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sql = testSql();
let route: typeof import("../src/app/api/plan/rebalance/route");
let appSql: { end: () => Promise<void> };
let container: HTMLDivElement;
let root: Root;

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
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  // A minute a day, so the year is over and the sheet has something to offer.
  await sql`INSERT INTO reading_settings (user_id, minutes_per_day) VALUES (${USER}, 1)`;
  for (const [id, title, words, status, ordinal] of [
    ["one", "One", 92_000, "to_read", 1], ["two", "Two", 30_000, "read", 2], ["three", "Three", 100_000, "to_read", 3],
    ["hero", "The Hero", 146_000, "reading", null],
  ] as const) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${title}, ${words}, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, ${status})`;
    if (ordinal) await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, '2026-Q2', ${ordinal})`;
  }
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal("fetch", (url: string) => route.GET(new Request(`http://x${url}`)));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("the Check's fixture (AC-1): the line has the hero's 146k in the quarter before and after, and drawing it plans nothing", async () => {
  const rows = await sql`SELECT * FROM reading_plan ORDER BY book_id`;
  await act(async () => {
    root.render(<UndoProvider><SheetCloseProvider value={() => {}}><RebalanceBody year={2026} /></SheetCloseProvider></UndoProvider>);
  });
  const line = () => container.querySelector('.rb-opt[data-action="even"] .rb-delta')?.textContent;
  await vi.waitFor(() => expect(line()).toBeDefined());
  // Q1 is over and Two is read, so it stays (5.68): with the hero that is 176k in Q2, more than its share of 368k over
  // three quarters, and Q3 and Q4 take the other two.
  expect(line()).toBe("Q1–Q4: 0 · 368 · 0 · 0 → 0 · 176 · 92 · 100. Same books, same 368k.");
  expect(await sql`SELECT * FROM reading_plan ORDER BY book_id`).toEqual(rows);
});
