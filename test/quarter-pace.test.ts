// Task 5.27 (TASK-174, D-204) against the TEST database: the quarter you're in warns when its words still to
// read are more than its days left hold (5.21's capacity, D-203), a Read book adds nothing to what is left,
// *Keep it* is a quarter_keep row that settles the line for the rest of that quarter only, and *Move the
// rest…* moves the quarter's books past its rule into the next quarter, in their order, or On deck.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const DEC_1 = "2026-12-01";

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
// The writes and the route read today(): fixed in the Check's December.
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-12-01" }));

const sql = testSql();
let q: typeof import("../src/db/plan-queries");
let w: typeof import("../src/db/plan-quarter-writes");
let route: typeof import("../src/app/api/plan/rebalance/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-queries");
  w = await import("../src/db/plan-quarter-writes");
  route = await import("../src/app/api/plan/rebalance/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`TRUNCATE quarter_keep`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
});

/** A book of `words` planned at `ordinal` in `period`: to read, or read (a text read) on `readOn`. */
async function planned(id: string, words: number, period: string, ordinal: number, readOn?: string) {
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${id}, ${words}, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, ${readOn ? "read" : "to_read"}, ${readOn ?? null}, ${readOn ? "exact" : "none"})`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
}

const quarter = (period: string) => sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${USER} AND period = ${period}
  ORDER BY ordinal`.then((rows) => rows.map((r) => [r.book_id as string, r.ordinal as number]));

const call = async (method: "GET" | "POST" | "DELETE", body?: unknown, query = "") => {
  const req = new Request(`http://x/api/plan/rebalance${query}`, {
    method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await (method === "GET" ? route.GET(req) : method === "POST" ? route.POST(req) : route.DELETE(req));
  return { status: res.status, json: await res.json() };
};

describe("the quarter you're in against its days left (AC-1, the Check's npm test half)", () => {
  it("on 2026-12-01, 300k to read in 2026-Q4 warns with 258,075 fitting; 200k does not", async () => {
    await planned("big", 300_000, "2026-Q4", 1);
    expect(await q.quarterPace(USER, DEC_1)).toEqual({
      period: "2026-Q4", left: 300_000, fits: 31 * 45 * 185, warn: true, kept: false,
    });
    expect((await q.quarterPace(USER, DEC_1))?.fits).toBe(258_075);

    await sql`UPDATE books SET word_count = 200000 WHERE id = 'big'`;
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 200_000, fits: 258_075, warn: false });
  });

  it("a Read book in the quarter adds nothing to what is left, and leaves what fits as it was", async () => {
    await planned("done", 400_000, "2026-Q4", 1, "2026-11-15");
    await planned("next", 200_000, "2026-Q4", 2);
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 200_000, fits: 258_075, warn: false });
    await sql`UPDATE books SET word_count = 300000 WHERE id = 'next'`;
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 300_000, fits: 258_075, warn: true });
  });

  it("answers only the quarter you're in: nothing for one that isn't, or for a year nothing counts in (AC-4)", async () => {
    expect(await q.quarterPace(USER, DEC_1)).toBeNull();
    await planned("later", 5_000_000, "2027-Q1", 1);
    // 2027 counts a book now, but 2026 still holds none: the quarter you're in has nothing to say.
    expect(await q.quarterPace(USER, DEC_1)).toBeNull();
    await planned("now", 1_000, "2026-Q3", 1);
    // 2026 counts now; its quarter you're in is Q4, empty, so it fits.
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ period: "2026-Q4", left: 0, warn: false });
  });
});

describe("Keep it (AC-1, AC-3)", () => {
  beforeEach(() => planned("big", 300_000, "2026-Q4", 1));

  it("POST keep settles the quarter, and its undo puts the warning back", async () => {
    const { status, json } = await call("POST", { action: "keep", period: "2026-Q4" });
    expect(status).toBe(200);
    expect(json.undo).toEqual({ kind: "keep", period: "2026-Q4" });
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ warn: true, kept: true });
    expect((await call("DELETE", { undo: json.undo })).status).toBe(200);
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ warn: true, kept: false });
  });

  it("lasts the rest of its quarter only: on 2027-01-01, 2026-Q4 says nothing and 2027-Q1 is amber again", async () => {
    await w.keepQuarter("2026-Q4");
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ period: "2026-Q4", kept: true });
    await planned("q1", 900_000, "2027-Q1", 1);
    // 2027-Q1 on its first day: 90 days at 8,325 is 749,250, and 900k is more.
    expect(await q.quarterPace(USER, "2027-01-01")).toEqual({
      period: "2027-Q1", left: 900_000, fits: 90 * 8_325, warn: true, kept: false,
    });
  });

  it("refuses a period that isn't a quarter", async () => {
    expect((await call("POST", { action: "keep", period: "2026" })).status).toBe(400);
  });
});

describe("the line's words (AC-2)", () => {
  it("names what is left and what fits by the quarter's last day, as the roadmap's sample, and never behind", async () => {
    const { paceText, quarterLastDay } = await import("../src/lib/plan-rail");
    expect(paceText({ period: "2026-Q4", left: 172_000, fits: 98_000 })).toBe("172k left to read, about 98k fits by 31 Dec.");
    expect(["2027-Q1", "2027-Q2", "2027-Q3", "2028-Q1"].map(quarterLastDay)).toEqual(["31 Mar", "30 Jun", "30 Sep", "31 Mar"]);
    // The Check's figures: 300k left against 258,075.
    expect(paceText({ period: "2026-Q4", left: 300_000, fits: 258_075 })).toBe("300k left to read, about 258k fits by 31 Dec.");
    expect(paceText({ period: "2026-Q4", left: 300_000, fits: 258_075 })).not.toMatch(/behind/i);
  });
});

describe("Move the rest… on the quarter (AC-1)", () => {
  // 100k, 200k, 50k in 2026-Q4: the rule (258,075) runs through b, so b and c are the rest.
  beforeEach(async () => {
    await planned("a", 100_000, "2026-Q4", 1);
    await planned("b", 200_000, "2026-Q4", 2);
    await planned("c", 50_000, "2026-Q4", 3);
    await planned("x", 10_000, "2027-Q1", 1);
  });

  it("GET ?period answers the quarter's figures, the books past what fits and the next quarter", async () => {
    const { status, json } = await call("GET", undefined, "?period=2026-Q4");
    expect(status).toBe(200);
    expect(json.pace).toMatchObject({ period: "2026-Q4", left: 350_000, fits: 258_075, warn: true });
    expect(json.overage.books.map((b: { id: string }) => b.id)).toEqual(["b", "c"]);
    expect(json.next).toEqual({ period: "2027-Q1", books: 1, opensOn: null });
  });

  it("next moves them to the next quarter's end in their order; the undo puts them back", async () => {
    const { status, json } = await call("POST", { action: "next", period: "2026-Q4" });
    expect(status).toBe(200);
    expect(await quarter("2026-Q4")).toEqual([["a", 1]]);
    expect(await quarter("2027-Q1")).toEqual([["x", 1], ["b", 2], ["c", 3]]);
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 100_000, warn: false });
    expect((await call("DELETE", { undo: json.undo })).status).toBe(200);
    expect(await quarter("2026-Q4")).toEqual([["a", 1], ["b", 2], ["c", 3]]);
    expect(await quarter("2027-Q1")).toEqual([["x", 1]]);
  });

  it("the rest is by the warning's own rule: a Read book ranked after the unread ones takes no room, so the unread one past what fits is found", async () => {
    await sql`DELETE FROM reading_plan WHERE period = '2026-Q4'`;
    await sql`DELETE FROM books WHERE id IN ('a', 'b', 'c')`;
    await planned("u", 300_000, "2026-Q4", 1);
    await planned("r", 100_000, "2026-Q4", 2, "2026-11-15");
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 300_000, fits: 258_075, warn: true });
    const { json } = await call("GET", undefined, "?period=2026-Q4");
    expect(json.overage.books.map((b: { id: string }) => b.id)).toEqual(["u"]);
    await call("POST", { action: "on_deck", period: "2026-Q4" });
    expect(await quarter("2026-Q4")).toEqual([["r", 1]]);
    expect(await q.quarterPace(USER, DEC_1)).toMatchObject({ left: 0, warn: false });
  });

  it("keeps only the quarter you're in, and a GET for another quarter answers no pace", async () => {
    expect((await call("POST", { action: "keep", period: "2027-Q1" })).status).toBe(409);
    expect((await sql`SELECT count(*)::int AS n FROM quarter_keep`)[0].n).toBe(0);
    const { json } = await call("GET", undefined, "?period=2027-Q1");
    expect(json.pace).toBeNull();
  });

  it("on_deck moves them out of every quarter; a book started stays", async () => {
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'c'`;
    await call("POST", { action: "on_deck", period: "2026-Q4" });
    expect(await quarter("2026-Q4")).toEqual([["a", 1], ["c", 2]]);
    expect(await quarter("on_deck")).toEqual([["b", 1]]);
  });
});
