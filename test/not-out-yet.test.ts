// Code audit DBQ-1 and DBQ-6 (D-280), against the TEST database: a series' next book that isn't out yet is not put On
// deck by a finish, not offered under *Or keep going*, and not listed in the started-series review, so it stays on
// Coming out, where its date is checked. Nothing takes its place: the book after it isn't offered instead. Once it is
// out, all three work as before. `books_not_out` (etl/views.sql) is `isReleased`'s rule in SQL.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { isReleased } from "../src/lib/release-date";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const DAY = "2026-12-24";
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => "2026-12-24" }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("../src/lib/auth")>()), apiUserId: async () => USER }));

const sql = testSql();
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/shared-queries");
let book: typeof import("../src/app/api/progress/book/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  book = await import("../src/app/api/progress/book/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// A series: 1 read, 2 in hand, 3 the next, 4 after it. 3 and 4 have no status, as a book on Coming out has none.
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO book_series (id, name) VALUES ('s', 'Series')`;
  await sql`INSERT INTO books (id, title, series_id, series_position) VALUES
    ('s1', 'One', 's', 1), ('s2', 'Two', 's', 2), ('s3', 'Three', 's', 3), ('s4', 'Four', 's', 4)`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 's1', 'read'), (${USER}, 's2', 'reading')`;
});

const release = (date: string | null, source: string | null = date ? "hand" : null) =>
  sql`INSERT INTO releases (book_id, release_date, source) VALUES ('s3', ${date}, ${source})`;
const finishTwo = async () => {
  const res = await book.POST(new Request("http://x", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ bookId: "s2", status: "read", finish: { mode: "today" } }),
  }));
  expect(res.status).toBe(200);
  return res.json();
};
const onDeck = async () => (await sql`SELECT book_id FROM reading_plan WHERE period = 'on_deck'`).map((r) => r.book_id);
const comingOut = async () => (await q.wantedReleases(USER, DAY)).map((r) => r.id);
const keepGoing = async () => (await q.keepGoing(USER, "2026-Q4", 3, DAY)).map((r) => r.id);
const review = async () => (await sql`SELECT book_id FROM started_series(${DAY}::date)`).map((r) => r.book_id);

describe("a next book that isn't out", () => {
  it.each([
    ["dated ahead", "2027-05-04", "hand"],
    ["with no date", null, null],
    ["Hardcover's year alone, this year", "2026-01-01", "hardcover"],
  ])("%s: a finish leaves it on Coming out, and nothing offers it or the book after it", async (_which, date, source) => {
    await release(date, source);
    const body = await finishTwo();
    expect(body.onDeck).toBeNull();
    expect(body.change.decked).toBeNull();
    expect(await onDeck()).toEqual([]);
    expect(await comingOut()).toEqual(["s3"]);
    // The finish still follows the series.
    expect((await sql`SELECT state FROM series_follows`).map((r) => r.state)).toEqual(["reading"]);
    expect(await keepGoing()).toEqual([]);
    expect(await review()).toEqual([]);
  });

  it("one that is out is placed as before", async () => {
    await release("2026-12-24");
    expect((await finishTwo()).onDeck).toEqual({ id: "s3", title: "Three" });
    expect(await onDeck()).toEqual(["s3"]);
  });

  it("one that is out is offered, and listed for the review", async () => {
    await release("2026-12-24");
    await sql`UPDATE book_status SET status = 'read' WHERE book_id = 's2'`;
    expect(await review()).toEqual(["s3"]);
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 's', 'reading')`;
    expect(await keepGoing()).toEqual(["s3"]);
  });
});

it("books_not_out agrees with isReleased for every kind of date, and an undated book on your list counts as out", async () => {
  await release(null);
  const notOut = async (day = DAY) => (await sql`SELECT book_id FROM books_not_out(${USER}, ${day}::date)`).length > 0;
  for (const date of ["2025-12-31", "2026-01-01", "2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-03-02"]) {
    for (const source of ["hardcover", "hand"]) {
      await sql`UPDATE releases SET release_date = ${date}, source = ${source}`;
      for (const day of [DAY, "2027-01-01"]) expect(await notOut(day), `${date} ${source} on ${day}`).toBe(!isReleased(date, source, day));
    }
  }
  await sql`UPDATE releases SET release_date = NULL, source = NULL`;
  expect(await notOut()).toBe(true);
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 's3', 'to_read')`;
  expect(await notOut()).toBe(false);
});
