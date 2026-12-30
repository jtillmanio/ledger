// @vitest-environment node
// Task 5.57, 3 of 3 (TASK-293, D-252): release dates on Coming out follow Hardcover's. The check
// (`checkReleaseDates` for *Check dates*, `refreshReleases` on the backfill's last page) against the TEST database,
// with invented Hardcover answers and every request counted; then *Use Hardcover's date* and its Undo
// (PATCH /api/releases), what the page says of each date, and the words. The browser's half is
// test/e2e/releases.spec.ts.
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const TODAY = "2026-11-17";
const HC = "https://api.hardcover.app/v1/graphql";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
  apiUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => TODAY }));

const sql = testSql();
let backfill: typeof import("../src/db/backfill");
let check: typeof import("../src/app/api/releases/check/route");
let route: typeof import("../src/app/api/releases/route");
let q: typeof import("../src/db/shared-queries");
let words: typeof import("../src/lib/release-date");
let appSql: { end: () => Promise<void> };

/** Hardcover's date for each book id; an id left out is a book Hardcover doesn't have. */
let dates: Record<number, string | null>;
/** Answers instead of `dates` when set. */
let instead: (() => Response) | null;
/** The ids of each request that reached Hardcover. */
let asked: number[][];

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  backfill = await import("../src/db/backfill");
  check = await import("../src/app/api/releases/check/route");
  route = await import("../src/app/api/releases/route");
  q = await import("../src/db/shared-queries");
  words = await import("../src/lib/release-date");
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
  dates = {};
  instead = null;
  asked = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) !== HC) throw new Error(`unexpected fetch ${String(input)}`);
    const { variables } = JSON.parse(String(init?.body)) as { variables: { ids: number[] } };
    asked.push(variables.ids);
    return instead?.() ?? Response.json({ data: { books: variables.ids.filter((id) => id in dates)
      .map((id) => ({ id, release_date: dates[id] })) } });
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('author', 'An Author')`;
});

/** A book on Coming out, its id also its title. */
async function wanted(id: string, hardcoverId: number | null, date: string | null, source: "hardcover" | "hand" | null) {
  await sql`INSERT INTO books (id, title, author_id, hardcover_id) VALUES (${id}, ${id}, 'author', ${hardcoverId})`;
  await sql`INSERT INTO releases (book_id, release_date, source) VALUES (${id}, ${date}, ${source})`;
}
const release = async (id: string) => (await sql`
  SELECT release_date, source, was_date, moved_on::text FROM releases WHERE book_id = ${id}`)[0];
/** Every answer is `days` older. */
const age = (days: number) => sql`UPDATE hardcover_cache SET fetched_at = fetched_at - make_interval(days => ${days})`;

const sleep = async () => {};
async function run(opts: { deadline?: number } = {}) {
  const done = await backfill.checkReleaseDates({ sleep, ...opts });
  if (done.status !== "done") throw new Error(JSON.stringify(done));
  return done;
}

describe("the check (AC-1, AC-2, AC-3)", () => {
  it("a moved date is saved and the old one kept, with the Eastern day it moved", async () => {
    await wanted("moved", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-06-01" };
    expect(await run()).toMatchObject({ looked: 1, asked: 1, written: 1, failed: 0, differs: [],
      changed: [{ id: "moved", title: "moved", was: "2027-05-04", date: "2027-06-01" }] });
    expect(await release("moved")).toEqual({ release_date: "2027-06-01", source: "hardcover", was_date: "2027-05-04", moved_on: TODAY });
  });

  it("a filled empty date is Hardcover's and marks no move", async () => {
    await wanted("undated", 1, null, null);
    dates = { 1: "2027-06-01" };
    expect((await run()).changed).toEqual([{ id: "undated", title: "undated", was: null, date: "2027-06-01" }]);
    expect(await release("undated")).toEqual({ release_date: "2027-06-01", source: "hardcover", was_date: null, moved_on: null });
  });

  it("a typed date, and a dated one with no source, is unchanged and its difference reported", async () => {
    await wanted("typed", 1, "2027-05-04", "hand");
    await wanted("unsourced", 2, "2027-05-04", null);
    await wanted("agrees", 3, "2027-06-01", "hand");
    dates = { 1: "2027-06-01", 2: "2027-06-01", 3: "2027-06-01" };
    expect(await run()).toMatchObject({ changed: [], written: 0, differs: [
      { id: "typed", title: "typed", yours: "2027-05-04", theirs: "2027-06-01" },
      { id: "unsourced", title: "unsourced", yours: "2027-05-04", theirs: "2027-06-01" },
    ] });
    expect(await release("typed")).toEqual({ release_date: "2027-05-04", source: "hand", was_date: null, moved_on: null });
    expect(await release("unsourced")).toEqual({ release_date: "2027-05-04", source: null, was_date: null, moved_on: null });
  });

  it("a book asked less than 7 days ago makes no request; at 7 days it is asked again", async () => {
    await wanted("book", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-05-04" };
    await run();
    expect(asked).toEqual([[1]]);
    dates = { 1: "2027-06-01" };
    await age(6);
    expect(await run()).toMatchObject({ asked: 0, changed: [] });
    expect(asked).toHaveLength(1);
    await age(1);
    expect(await run()).toMatchObject({ asked: 1, written: 1 });
    expect(asked).toHaveLength(2);
  });

  it("asks 50 books to a request, and a 429 stops the run and keeps every date", async () => {
    for (let n = 1; n <= 60; n++) await wanted(`b${n}`, n, "2027-05-04", "hardcover");
    dates = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 1, "2027-06-01"]));
    let requests = 0;
    instead = () => ++requests === 1
      ? Response.json({ data: { books: asked[0].map((id) => ({ id, release_date: "2027-06-01" })) } })
      : new Response("slow down", { status: 429, headers: { "Retry-After": "60" } });
    expect(await backfill.checkReleaseDates({ sleep, deadline: Date.now() })).toEqual({ status: "stopped", retryIn: 60 });
    expect(asked.map((ids) => ids.length)).toEqual([50, 10]);
    expect((await sql`SELECT DISTINCT release_date, was_date FROM releases`)).toEqual([{ release_date: "2027-05-04", was_date: null }]);

    // Once the wait is over, only the ten it had not been told of are asked for.
    await sql`DELETE FROM hardcover_cache WHERE key = 'hold'`;
    instead = null;
    expect(await run()).toMatchObject({ looked: 60, asked: 10, written: 60 });
  });

  it("AC-2: a date that moved twice keeps the one before the last move", async () => {
    await wanted("twice", 1, "2027-05-04", "hardcover");
    for (const date of ["2027-06-01", "2027-07-06"]) {
      dates = { 1: date };
      await run();
      await age(7);
    }
    expect(await release("twice")).toMatchObject({ release_date: "2027-07-06", was_date: "2027-06-01" });
  });

  it("AC-3: Hardcover now giving no date, a malformed one, or no such book, keeps the date", async () => {
    await wanted("none", 1, "2027-05-04", "hardcover");
    await wanted("malformed", 2, "2027-05-04", "hardcover");
    await wanted("missing", 3, "2027-05-04", "hardcover");
    dates = { 1: null, 2: "2027-02-31" };
    expect(await run()).toMatchObject({ looked: 3, changed: [], differs: [], failed: 0 });
    expect(await sql`SELECT DISTINCT release_date, source, was_date FROM releases`)
      .toEqual([{ release_date: "2027-05-04", source: "hardcover", was_date: null }]);
  });

  it("an answer that fails keeps every date and is counted", async () => {
    await wanted("book", 1, "2027-05-04", "hardcover");
    instead = () => new Response("down", { status: 503 });
    expect(await run()).toMatchObject({ looked: 1, failed: 1, changed: [] });
    expect(await release("book")).toMatchObject({ release_date: "2027-05-04", was_date: null });
  });

  it("a date typed while the check asked is not replaced", async () => {
    await wanted("book", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-06-01" };
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (...args: Parameters<typeof fetch>) => {
      await sql`UPDATE releases SET release_date = '2027-09-09', source = 'hand' WHERE book_id = 'book'`;
      return real(...args);
    }));
    expect(await run()).toMatchObject({ written: 0, changed: [] });
    expect(await release("book")).toEqual({ release_date: "2027-09-09", source: "hand", was_date: null, moved_on: null });
  });
});

describe("who is asked, and what runs it (AC-5)", () => {
  it("a book you Got, removed, or Hardcover has no id for is not asked", async () => {
    await wanted("wanted", 1, "2027-05-04", "hardcover");
    await wanted("got", 2, "2027-05-04", "hardcover");
    await wanted("removed", 3, "2027-05-04", "hardcover");
    await wanted("unknown", null, null, null);
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'got', 'to_read')`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'removed'`;
    dates = { 1: "2027-06-01", 2: "2027-06-01", 3: "2027-06-01" };
    expect(await run()).toMatchObject({ looked: 1, written: 1 });
    expect(asked).toEqual([[1]]);
    expect(await release("got")).toMatchObject({ release_date: "2027-05-04" });
    expect(await release("removed")).toMatchObject({ release_date: "2027-05-04" });
  });

  it("a removed book added again is asked afresh: an answer older than the add never moves its date back", async () => {
    await wanted("Again", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-05-04" };
    await run();
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'Again'`;
    const w = await import("../src/db/book-add-writes");
    const hand = { title: "Again", author: "An Author", series: null, position: null, pages: null, words: null };
    expect(await w.addBook(USER, { hand }, { kind: "release", date: "2027-06-01", source: "hardcover" })).toMatchObject({ ok: true, bookId: "Again" });
    dates = { 1: "2027-06-01" };
    expect(await run()).toMatchObject({ asked: 1, changed: [] });
    expect(await release("Again")).toEqual({ release_date: "2027-06-01", source: "hardcover", was_date: null, moved_on: null });
  });

  it("the backfill's last page runs it: a dry run changes no releases row, a real one writes, and an earlier page doesn't", async () => {
    await wanted("moved", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-06-01" };
    const page = async (dryRun: boolean) => {
      const done = await backfill.backfillBooks({ dryRun, sleep });
      if (done.status === "refused") throw new Error(done.reason);
      return done;
    };
    const dry = await page(true);
    expect(dry.releases).toMatchObject({ looked: 1, written: 0, changed: [{ id: "moved", date: "2027-06-01" }] });
    expect(await release("moved")).toEqual({ release_date: "2027-05-04", source: "hardcover", was_date: null, moved_on: null });

    expect((await page(false)).releases).toMatchObject({ written: 1 });
    expect(await release("moved")).toMatchObject({ release_date: "2027-06-01", was_date: "2027-05-04" });

    // Two books with no Hardcover id, one a page: only the second page is the last.
    await sql`INSERT INTO books (id, title, author_id) VALUES ('x1', 'Unknown One', 'author'), ('x2', 'Unknown Two', 'author')`;
    instead = () => Response.json({ data: { search: { results: { hits: [] } } } });
    const first = await backfill.backfillBooks({ dryRun: false, limit: 1, sleep });
    if (first.status === "refused") throw new Error(first.reason);
    expect(first.next).toBe("x1");
    expect(first.releases).toBeUndefined();
  });

  it("POST /api/releases/check answers the report, a stop with its wait, and 503 with no token; a second press asks nothing", async () => {
    await wanted("moved", 1, "2027-05-04", "hardcover");
    dates = { 1: "2027-06-01" };
    const first = await check.POST();
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ status: "done", asked: 1, written: 1 });
    expect(await (await check.POST()).json()).toMatchObject({ status: "done", asked: 0, written: 0 });
    expect(asked).toHaveLength(1);

    await age(7);
    instead = () => new Response("slow down", { status: 429, headers: { "Retry-After": "45" } });
    expect(await (await check.POST()).json()).toEqual({ status: "stopped", retryIn: 45 });

    delete process.env.HARDCOVER_API_TOKEN;
    expect((await check.POST()).status).toBe(503);
  });
});

describe("Use Hardcover's date (AC-4)", () => {
  const YOURS = { date: "2027-05-04", source: "hand" };
  const THEIRS = { date: "2027-06-01", source: "hardcover" };
  const patch = async (body: unknown) => (await route.PATCH(new Request("http://t/api/releases", { method: "PATCH", body: JSON.stringify(body) }))).status;

  beforeEach(async () => {
    await wanted("typed", 1, YOURS.date, "hand");
    dates = { 1: THEIRS.date };
    await run();
  });

  it("saves it as Hardcover's, with no move, and Undo puts yours back, typed", async () => {
    expect(await patch({ bookId: "typed", from: YOURS, to: THEIRS })).toBe(200);
    expect(await release("typed")).toEqual({ release_date: THEIRS.date, source: "hardcover", was_date: null, moved_on: null });
    expect(await patch({ bookId: "typed", from: THEIRS, to: YOURS })).toBe(200);
    expect(await release("typed")).toEqual({ release_date: YOURS.date, source: "hand", was_date: null, moved_on: null });
  });

  it("a date with no source is yours too", async () => {
    await sql`UPDATE releases SET source = NULL WHERE book_id = 'typed'`;
    expect(await patch({ bookId: "typed", from: YOURS, to: THEIRS })).toBe(200);
    expect(await release("typed")).toMatchObject({ release_date: THEIRS.date, source: "hardcover" });
  });

  it("refuses, writing nothing: a date Hardcover didn't give, one changed since, a book you Got, one not there, a bad body", async () => {
    const before = await release("typed");
    expect(await patch({ bookId: "typed", from: YOURS, to: { date: "2030-01-02", source: "hardcover" } })).toBe(409);
    expect(await patch({ bookId: "typed", from: { date: "2027-05-05", source: "hand" }, to: THEIRS })).toBe(409);
    expect(await patch({ bookId: "typed", from: THEIRS, to: YOURS })).toBe(409);
    expect(await patch({ bookId: "nope", from: YOURS, to: THEIRS })).toBe(404);
    for (const body of [{}, { bookId: "typed" }, { bookId: "typed", from: YOURS, to: YOURS }, { bookId: "typed", from: YOURS, to: { date: null } },
      { bookId: "typed", from: YOURS, to: { date: "2027-02-31", source: "hardcover" } }]) expect(await patch(body)).toBe(400);
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'typed', 'to_read')`;
    expect(await patch({ bookId: "typed", from: YOURS, to: THEIRS })).toBe(409);
    expect(await release("typed")).toEqual(before);
  });
});

describe("what a row says", () => {
  const row = async (id: string) => (await q.wantedReleases(USER, TODAY)).find((r) => r.id === id)!;

  it("the old date shows for 30 days after the move, then goes", async () => {
    await wanted("moved", 1, "2027-06-01", "hardcover");
    const movedOn = (day: string) => sql`UPDATE releases SET was_date = '2027-05-04', moved_on = ${day} WHERE book_id = 'moved'`;
    await movedOn("2026-10-19");
    expect((await row("moved")).was_date).toBe("2027-05-04");
    await movedOn("2026-10-18");
    expect((await row("moved")).was_date).toBeNull();
  });

  it("Hardcover's date is there only beside a typed one that differs, however old the answer", async () => {
    await wanted("typed", 1, "2027-05-04", "hand");
    await wanted("theirs", 2, "2027-05-04", "hardcover");
    await wanted("undated", 3, null, null);
    await sql`INSERT INTO hardcover_cache (key, body, fetched_at) SELECT 'release:' || n, '{"date":"2027-06-01"}', now() - interval '90 days'
      FROM generate_series(1, 3) n`;
    expect((await row("typed")).hardcover_date).toBe("2027-06-01");
    expect((await row("theirs")).hardcover_date).toBeNull();
    expect((await row("undated")).hardcover_date).toBeNull();
    await sql`UPDATE releases SET release_date = '2027-06-01' WHERE book_id = 'typed'`;
    expect((await row("typed")).hardcover_date).toBeNull();
  });

  it("when dates were last checked is a wanted book's newest answer, null before any", async () => {
    await wanted("a", 1, null, null);
    await wanted("got", 2, null, null);
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'got', 'to_read')`;
    expect((await row("a")).checked_at).toBeNull();
    await sql`INSERT INTO hardcover_cache (key, body, fetched_at) VALUES
      ('release:1', '{"date":null}', '2026-11-10T12:00:00Z'), ('release:2', '{"date":null}', '2026-11-16T12:00:00Z')`;
    expect(new Date((await row("a")).checked_at!).toISOString()).toBe("2026-11-10T12:00:00.000Z");
  });

  it("offers Hardcover's date unless it is stale, or the year alone of the year you typed", () => {
    const offers = (yours: string, theirs: string) => words.offersHardcoverDate(yours, theirs, TODAY);
    expect(offers("2027-05-04", "2027-06-01")).toBe(true);
    expect(offers("2027-05-04", "2028-01-01")).toBe(true);
    expect(offers("2027-05-04", "2027-01-01")).toBe(false);
    expect(offers("2027-05-04", "2027-12-31")).toBe(false);
    expect(offers("2027-02-01", "2023-02-01")).toBe(false);
    expect(offers("2027-02-16", "2026-01-01")).toBe(false);
    // Yours has passed too: theirs is news.
    expect(offers("2026-11-10", "2026-11-03")).toBe(true);
  });

  it("the page: the year alone for Hardcover's 1 January, was …, the offer, and Check dates", async () => {
    await wanted("Year Alone", 1, "2027-01-01", "hardcover");
    await wanted("Typed New Year", 2, "2027-01-01", "hand");
    await wanted("Moved", 3, "2027-06-01", "hardcover");
    await wanted("Typed", 4, "2027-05-04", "hand");
    await wanted("Stale", 5, "2027-05-04", "hand");
    await sql`UPDATE releases SET was_date = '2027-05-04', moved_on = ${TODAY} WHERE book_id = 'Moved'`;
    await sql`INSERT INTO hardcover_cache (key, body) VALUES ('release:4', '{"date":"2027-06-01"}'), ('release:5', '{"date":"2023-02-01"}')`;
    const { default: Releases } = await import("../src/app/books/releases/page");
    const { UndoProvider } = await import("../src/components/Undo");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(UndoProvider, null, await Releases({ searchParams: Promise.resolve({}) })));
    const doc = window.document;
    const drawn = (title: string) => [...doc.querySelectorAll(".book-row")].find((r) => r.querySelector(".row-title")?.textContent === title)!;
    expect(drawn("Year Alone").querySelector(".row-meta")?.textContent).toBe("2027");
    expect(drawn("Typed New Year").querySelector(".row-meta")?.textContent).toBe("1 Jan 2027");
    expect(drawn("Moved").querySelector(".rel-was")?.textContent).toBe("was 4 May 2027");
    expect(drawn("Typed").querySelector(".rel-was")).toBeNull();
    expect(drawn("Typed").querySelector(".rel-theirs")?.textContent).toContain("Hardcover says 1 Jun 2027");
    expect(drawn("Typed").querySelector(".rel-theirs button")?.getAttribute("aria-label")).toBe("Use Hardcover's date: Typed");
    expect(drawn("Stale").querySelector(".rel-theirs")).toBeNull();
    expect(doc.querySelector(".rel-check button")?.textContent).toBe("Check dates");
    expect(doc.querySelector(".rel-check [role=status]")).not.toBeNull();
    // No page render asks Hardcover.
    expect(asked).toEqual([]);
  });

  it("what a check said, in words", () => {
    const base = { status: "done" as const, looked: 3, asked: 3, written: 0, failed: 0, changed: [], differs: [] };
    const moved = { id: "a", title: "A", was: "2027-05-04", date: "2027-06-01" };
    const filled = { id: "b", title: "B", was: null, date: "2027-06-01" };
    expect(words.checkedDatesWords(base)).toBe("No dates changed.");
    expect(words.checkedDatesWords({ ...base, asked: 0 })).toBe("No dates changed. Every book was asked about in the last 7 days.");
    expect(words.checkedDatesWords({ ...base, looked: 0, asked: 0 })).toBe("Hardcover doesn't know any of these books yet.");
    expect(words.checkedDatesWords({ ...base, changed: [moved] })).toBe("1 date moved.");
    expect(words.checkedDatesWords({ ...base, changed: [moved, moved, filled] })).toBe("2 dates moved, 1 filled in.");
    expect(words.checkedDatesWords({ ...base, changed: [filled], failed: 2 })).toBe("1 date filled in. 2 books couldn't be checked.");
    expect(words.checkedDatesWords({ status: "stopped", retryIn: 45 })).toBe("Hardcover asked us to wait. Try again in 45 seconds.");
  });
});
