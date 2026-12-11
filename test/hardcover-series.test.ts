// Task 5.43 (TASK-251, D-224): Hardcover's count of a series' main books and
// whether it is complete, read by src/lib/hardcover.ts from the series each
// book is in. The parser and the pick rule against the recorded answer in
// test/fixtures/hardcover-series.json (AC-2; etl/test_enrich_books.py reads the
// same file), and the request that asks for them: each book cached as
// `book:<id>` for 7 days, one request for the books not cached, a 429 held as
// every Hardcover request is. Against the TEST database with a stubbed fetch.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import RECORDED from "./fixtures/hardcover-series.json";

const HC = "https://api.hardcover.app/v1/graphql";
const sql = testSql();
let hc: typeof import("../src/lib/hardcover");
let appSql: { end: () => Promise<void> };

/** The variables of every request that reached Hardcover. */
let calls: { query: string; variables: Record<string, unknown> }[];
let hardcover: () => Response;

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database before anything imports it.
  process.env.DATABASE_URL = requireTestUrl();
  hc = await import("../src/lib/hardcover");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.HARDCOVER_API_TOKEN;
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.HARDCOVER_API_TOKEN = "hc-test-token";
  calls = [];
  hardcover = () => Response.json(RECORDED);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) !== HC) throw new Error(`unexpected fetch ${String(input)}`);
    calls.push(JSON.parse(String(init?.body)));
    return hardcover();
  }));
  await truncateAll(sql);
});

const byBook = () => hc.seriesByBook(RECORDED.data);
const featured = (id: number) => byBook().get(id)!.find((s) => s.featured)!;

describe("the parser (AC-2)", () => {
  it("reads 5 main books, not complete, for a book's featured series", () => {
    expect(featured(9001)).toMatchObject({ seriesId: 7001, name: "Series S", mainBooks: 5, complete: false });
    expect({ mainBooks: featured(9001).mainBooks, complete: featured(9001).complete }).toEqual({ mainBooks: 5, complete: false });
  });

  it("reads a series Hardcover calls complete, and every series a book is in, with its position", () => {
    expect(featured(9002)).toMatchObject({ name: "The Lord of the Rings", mainBooks: 3, complete: true });
    expect(byBook().get(369692)!.map((s) => [s.name, s.position, s.featured, s.mainBooks, s.complete])).toEqual([
      ["The Mistborn Saga", 1, false, 10, false],
      ["The Cosmere", 3, false, 36, false],
      ["The Mistborn Saga: The Original Trilogy", 1, true, 3, true],
    ]);
    expect(featured(2270949)).toMatchObject({ name: "The Stormlight Archive", position: 2.1, mainBooks: 10, complete: false });
  });

  it("drops a series with no id or name, and gives no count where Hardcover gives none", () => {
    const parsed = hc.seriesByBook({ books: [{ id: 5, book_series: [
      { position: 1, featured: true, series: { id: 1, name: "Kept", primary_books_count: null, is_completed: null } },
      { position: 2, featured: false, series: { id: null, name: "No Id" } },
      { position: 3, featured: false, series: { id: 2, name: "  " } },
      { position: 4, featured: false, series: null },
    ] }, { id: "x", book_series: [] }] });
    expect([...parsed.keys()]).toEqual([5]);
    expect(parsed.get(5)).toEqual([
      { seriesId: 1, name: "Kept", position: 1, featured: true, mainBooks: null, complete: false }]);
    expect(hc.seriesByBook(null).size).toBe(0);
  });
});

describe("which Hardcover series is the Ledger's (AC-2)", () => {
  const pick = (name: string, id: number) => hc.pickBookSeries(name, byBook().get(id)!)?.name ?? null;

  it("takes the series whose name is the Ledger series' own, not the featured one", () => {
    expect(pick("Series S", 9001)).toBe("Series S");
    expect(pick("The Cosmere", 9001)).toBe("The Cosmere");
    expect(pick("series s", 9001)).toBe("Series S");
  });

  it("matches a name once a leading The, a trailing Saga, Series or Trilogy, & and punctuation go", () => {
    expect(pick("Lord of the Rings", 9002)).toBe("The Lord of the Rings");
    expect(pick("Mistborn", 369692)).toBe("The Mistborn Saga");
    expect(pick("Cosmere", 369692)).toBe("The Cosmere");
    expect(pick("Stormlight Archive", 2270949)).toBe("The Stormlight Archive");
    expect(hc.seriesKey("The Witch & the Wolf: Series")).toBe("witch and the wolf");
  });

  it("matches nothing when no name is the Ledger's, rather than guess the featured one", () => {
    expect(pick("Discworld", 9001)).toBeNull();
    expect(pick("Mistborn Era One", 369692)).toBeNull();
    expect(hc.pickBookSeries("Anything", [])).toBeNull();
  });

  it("an exact name beats a near one; two series of one name take the featured, else neither", () => {
    const s = (seriesId: number, name: string, featured: boolean) =>
      ({ seriesId, name, position: 1, featured, mainBooks: 3, complete: false });
    expect(hc.pickBookSeries("The Expanse", [s(1, "Expanse", true), s(2, "The Expanse", false)])?.seriesId).toBe(2);
    expect(hc.pickBookSeries("Expanse", [s(1, "The Expanse", false), s(2, "Expanse Saga", true)])?.seriesId).toBe(2);
    expect(hc.pickBookSeries("Expanse", [s(1, "The Expanse", false), s(2, "Expanse Saga", false)])).toBeNull();
  });

  it("a series takes the Hardcover series most of its books picked, and a tie picks none", () => {
    const s = (seriesId: number) => ({ seriesId, name: `S${seriesId}`, position: 1, featured: true, mainBooks: seriesId, complete: false });
    expect(hc.pickSeries([s(1), s(2), s(2), null])?.seriesId).toBe(2);
    expect(hc.pickSeries([s(1), s(2)])).toBeNull();
    expect(hc.pickSeries([null, null])).toBeNull();
    expect(hc.pickSeries([])).toBeNull();
  });
});

describe("asking Hardcover for books' series", () => {
  it("asks once for the books not cached, caches each as book:<id>, and a book it lacks as none", async () => {
    const answer = await hc.seriesOfBooks([9001, 9002, 424242]);
    expect(answer.status).toBe("ok");
    if (answer.status !== "ok") return;
    expect(answer.cached).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0].variables).toEqual({ ids: [9001, 9002, 424242] });
    expect(calls[0].query).toMatch(/primary_books_count/);
    expect(calls[0].query).toMatch(/is_completed/);
    expect(answer.byBook.get(9001)?.find((x) => x.featured)).toMatchObject({ mainBooks: 5, complete: false });
    expect(answer.byBook.get(424242)).toEqual([]);
    const keys = await sql<{ key: string }[]>`SELECT key FROM hardcover_cache ORDER BY key`;
    expect(keys.map((k) => k.key)).toEqual(["book:424242", "book:9001", "book:9002"]);
  });

  it("serves a cached book for 7 days without a request, and asks again after", async () => {
    await hc.seriesOfBooks([9001, 9002]);
    calls = [];
    const again = await hc.seriesOfBooks([9001, 9002]);
    expect(again).toMatchObject({ status: "ok", cached: true });
    expect(calls).toEqual([]);

    await sql`UPDATE hardcover_cache SET fetched_at = now() - interval '8 days' WHERE key = 'book:9001'`;
    const stale = await hc.seriesOfBooks([9001, 9002]);
    expect(stale).toMatchObject({ status: "ok", cached: false });
    expect(calls.map((c) => c.variables)).toEqual([{ ids: [9001] }]);
  });

  it("holds a 429 as every request does, and an error caches nothing", async () => {
    hardcover = () => new Response("slow down", { status: 429, headers: { "Retry-After": "30" } });
    expect(await hc.seriesOfBooks([9001])).toEqual({ status: "rate_limited", retryIn: 30 });
    expect(await hc.seriesOfBooks([9002])).toMatchObject({ status: "rate_limited" });
    expect(calls).toHaveLength(1);

    await sql`DELETE FROM hardcover_cache`;
    hardcover = () => Response.json({ errors: [{ message: "nope" }] });
    expect(await hc.seriesOfBooks([9001])).toEqual({ status: "error" });
    expect(await sql`SELECT key FROM hardcover_cache`).toEqual([]);
  });

  it("asks nothing without HARDCOVER_API_TOKEN", async () => {
    delete process.env.HARDCOVER_API_TOKEN;
    expect(await hc.seriesOfBooks([9001])).toEqual({ status: "unconfigured" });
    expect(calls).toEqual([]);
  });
});
