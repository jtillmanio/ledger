// Task 1.21 (docs/05-roadmap.md § 1.21, D-83, D-86): Unlisted, the books you
// have but haven't put on your list, against the TEST database. `unlisted` is a
// fifth book_status value below Someday: search and its own chip find it, and
// no other list, level, status tab or year counts it. *Add to Someday* and an
// add to Someday or On deck promote it to `to_read`; each undo puts it back.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { bookKey, parseBooks } from "../src/lib/book-parse";
import { buildBookReview, type BookAnswers } from "../src/lib/book-review";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let q: typeof import("../src/db/book-status-queries")
  & typeof import("../src/db/book-top-queries")
  & typeof import("../src/db/grouping-queries")
  & typeof import("../src/db/library-queries");
let status: typeof import("../src/app/api/progress/book/route");
let books: typeof import("../src/app/api/books/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-status-queries")),
    ...(await import("../src/db/book-top-queries")),
    ...(await import("../src/db/grouping-queries")),
    ...(await import("../src/db/library-queries")),
  };
  status = await import("../src/app/api/progress/book/route");
  books = await import("../src/app/api/books/route");
  bulk = await import("../src/app/api/books/bulk/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

const UNLISTED = "elantris";
const SOMEDAY = "warbreaker";
const READ = "the-final-empire";

/** The roadmap Check's fixture: one `unlisted`, one `to_read` and one `read`
 * book, all Sanderson's and all Fantasy; the read one and the Unlisted one in
 * one series, so it reads 1 / 2. */
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('brandon-sanderson', 'Brandon Sanderson')`;
  await sql`INSERT INTO book_series (id, name, author_id) VALUES ('selish', 'Selish', 'brandon-sanderson')`;
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position) VALUES
    (${UNLISTED}, 'Elantris', 'brandon-sanderson', 'selish', 2),
    (${SOMEDAY}, 'Warbreaker', 'brandon-sanderson', NULL, NULL),
    (${READ}, 'The Final Empire', 'brandon-sanderson', 'selish', 1)`;
  await sql`INSERT INTO book_genres (book_id, genre) VALUES (${UNLISTED}, 'Fantasy'), (${SOMEDAY}, 'Fantasy'), (${READ}, 'Fantasy')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
    (${USER}, ${UNLISTED}, 'unlisted', NULL, 'none'),
    (${USER}, ${SOMEDAY}, 'to_read', NULL, 'none'),
    (${USER}, ${READ}, 'read', '2025-03-01', 'exact')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('cosmere', 'Cosmere', ${USER}, 'books')`;
});

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();
const json = (method: string, body: unknown) =>
  new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const statusOf = async (id: string) =>
  ((await sql`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${id}`)[0]?.status ?? null) as string | null;
const plan = (id: string) => sql`SELECT period FROM reading_plan WHERE user_id = ${USER} AND book_id = ${id}`;

describe("the AC-1 fixture: lists, counts, search, levels, status tabs, series and author progress", () => {
  it("Everything lists two, the Unlisted chip lists one with the count 1, and a search finds it", async () => {
    const everything = await q.listBooks(USER);
    expect(ids(everything)).toEqual([READ, SOMEDAY].sort());
    // The `N shown` line reads the window total.
    expect(everything[0].total).toBe(2);

    const unlisted = await q.listBooks(USER, { status: "unlisted" });
    expect(ids(unlisted)).toEqual([UNLISTED]);
    expect(unlisted[0].status).toBe("unlisted");
    expect((await q.listCounts(USER)).unlisted).toBe(1);

    expect(ids(await q.listBooks(USER, { q: "Elantris" }))).toEqual([UNLISTED]);
    expect(ids(await q.listBooks(USER, { q: "Sanderson" }))).toEqual([UNLISTED, SOMEDAY, READ].sort());
    // The genre chips are lists too: no Unlisted there.
    expect(ids(await q.listBooks(USER, { genre: "Fantasy" }))).toEqual([READ, SOMEDAY].sort());
    // An empty search box is no search.
    expect(ids(await q.listBooks(USER, { q: "  " }))).toEqual([READ, SOMEDAY].sort());
  });

  it("the chip counts only live books (Hard rule 4)", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = ${UNLISTED}`;
    expect((await q.listCounts(USER)).unlisted).toBe(0);
    expect(ids(await q.listBooks(USER, { status: "unlisted" }))).toEqual([]);
  });

  it("To read and its Someday level list only the to_read book; Top books' 2025 only the read one", async () => {
    expect(ids(await q.listBooks(USER, { status: "to_read" }))).toEqual([SOMEDAY]);
    expect(ids(await q.listBooks(USER, { status: "to_read", level: "someday" }))).toEqual([SOMEDAY]);
    expect((await q.topBooksYear(USER, 2025)).map((r) => r.book_id)).toEqual([READ]);
    expect((await q.topBookYears(USER)).years).toEqual([{ year: 2025, reads: 1 }]);
    expect(await sql`SELECT year, books::int AS books FROM books_by_year WHERE user_id = ${USER}`).toEqual([{ year: 2025, books: 1 }]);
  });

  it("to_read_level, the status tabs and the plan rail never return it", async () => {
    expect(await sql`SELECT book_id, level FROM to_read_level WHERE user_id = ${USER}`)
      .toEqual([{ book_id: SOMEDAY, level: "someday" }]);
    expect(ids(await q.booksInFlight(USER))).toEqual([]);
    expect((await q.booksUpNext(USER)).someday).toBe(1);
    // A plan row on each: the plan rail draws the to_read book and never the Unlisted one.
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES
      (${USER}, ${SOMEDAY}, '2027'), (${USER}, ${UNLISTED}, '2027')`;
    expect(ids((await q.booksUpNext(USER)).planned)).toEqual([SOMEDAY]);
    expect(await sql`SELECT book_id FROM to_read_level WHERE user_id = ${USER}`).toEqual([{ book_id: SOMEDAY }]);
    expect(ids(await q.booksDone(USER))).toEqual([READ]);
  });

  it("a series holding one read and one Unlisted book reads 1 / 2; the author counts it listed, not read", async () => {
    const [series] = (await q.seriesList(USER)).filter((s) => s.id === "selish");
    expect(`${series.read} / ${series.total}`).toBe("1 / 2");
    const [author] = await sql`SELECT books_listed::int AS books_listed, books_read::int AS books_read FROM author_progress
                               WHERE user_id = ${USER} AND author_id = 'brandon-sanderson'`;
    expect(author).toEqual({ books_listed: 3, books_read: 1 });
  });
});

describe("Add to Someday on an Unlisted row", () => {
  it("writes one to_read row, and Undo puts back unlisted", async () => {
    const res = await status.POST(json("POST", { bookId: UNLISTED, status: "to_read" }));
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.prior).toMatchObject({ status: "unlisted" });
    expect(await sql`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${UNLISTED}`)
      .toEqual([{ status: "to_read" }]);
    expect(ids(await q.listBooks(USER, { status: "unlisted" }))).toEqual([]);

    const undo = await status.DELETE(json("DELETE", { change }));
    expect(undo.status).toBe(200);
    expect(await statusOf(UNLISTED)).toBe("unlisted");
  });

  it("its Undo refuses, changing nothing, once the book has been planned since", async () => {
    const { change } = await (await status.POST(json("POST", { bookId: UNLISTED, status: "to_read" }))).json();
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, ${UNLISTED}, '2027')`;
    expect((await status.DELETE(json("DELETE", { change }))).status).toBe(409);
    expect(await statusOf(UNLISTED)).toBe("to_read");
  });

  it("an undo on a book that had no status row refuses, changing nothing, once it has been planned since (task 2.3, AC-5)", async () => {
    // Plan rows with no book_status row: what the undo must never leave.
    const orphans = () => sql`SELECT p.book_id FROM reading_plan p
      LEFT JOIN book_status s ON s.user_id = p.user_id AND s.book_id = p.book_id WHERE s.book_id IS NULL`;
    await sql`INSERT INTO books (id, title, author_id) VALUES ('mistborn', 'Mistborn', 'brandon-sanderson'),
      ('emperors-soul', 'The Emperor''s Soul', 'brandon-sanderson')`;
    for (const [id, set, period] of [["mistborn", "to_read", "2027-Q1"], ["emperors-soul", "reading", "2027"]]) {
      const { change } = await (await status.POST(json("POST", { bookId: id, status: set }))).json();
      expect(change.prior, id).toBeNull();
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
                VALUES (${USER}, ${id}, ${period}, ${period.includes("-Q") ? 1 : null})`;
      expect((await status.DELETE(json("DELETE", { change }))).status, id).toBe(409);
      expect(await statusOf(id), id).toBe(set);
      expect(await plan(id), id).toEqual([{ period }]);
    }
    expect(await orphans()).toEqual([]);

    // Unplanned, the same undo still takes the row away.
    await sql`DELETE FROM reading_plan WHERE book_id = 'mistborn'`;
    await sql`DELETE FROM book_status WHERE book_id = 'mistborn'`;
    const { change } = await (await status.POST(json("POST", { bookId: "mistborn", status: "to_read" }))).json();
    expect((await status.DELETE(json("DELETE", { change }))).status).toBe(200);
    expect(await statusOf("mistborn")).toBeNull();
  });

  it("a status POST never sets unlisted: only an undo writes it", async () => {
    const res = await status.POST(json("POST", { bookId: SOMEDAY, status: "unlisted" }));
    expect(res.status).toBe(400);
    expect(await statusOf(SOMEDAY)).toBe("to_read");
  });
});

describe("Add books promotes an Unlisted book to Someday or On deck (AC-3)", () => {
  const add = (destination: unknown) => books.POST(json("POST", { item: { use: UNLISTED }, destination }));
  const paste = (destination: unknown) => bulk.POST(json("POST", { items: [{ use: UNLISTED }], destination }));
  const undo = (entry: Record<string, unknown>) => books.DELETE(json("DELETE", entry));
  const entryOf = (r: Record<string, unknown>, destination: unknown) =>
    ({ destination, created: r.created, added: r.added, statused: r.statused, promoted: r.promoted });

  for (const [how, send] of [["Search", add], ["Paste a list", paste]] as const) {
    it(`${how} to Someday: to_read, no plan row, reported as added; Undo puts back unlisted`, async () => {
      const someday = { kind: "someday" };
      const res = await send(someday);
      expect(res.status).toBe(200);
      const result = await res.json();
      expect(result.added).toEqual([UNLISTED]);
      expect(await statusOf(UNLISTED)).toBe("to_read");
      expect(await plan(UNLISTED)).toEqual([]);

      expect((await undo(entryOf(result, someday))).status).toBe(200);
      expect(await statusOf(UNLISTED)).toBe("unlisted");
    });

    it(`${how} to On deck: to_read with one on_deck row; Undo puts back unlisted and takes the row out`, async () => {
      const onDeck = { kind: "on_deck" };
      const res = await send(onDeck);
      expect(res.status).toBe(200);
      const result = await res.json();
      expect(result.added).toEqual([UNLISTED]);
      expect(await statusOf(UNLISTED)).toBe("to_read");
      expect(await plan(UNLISTED)).toEqual([{ period: "on_deck" }]);

      expect((await undo(entryOf(result, onDeck))).status).toBe(200);
      expect(await statusOf(UNLISTED)).toBe("unlisted");
      expect(await plan(UNLISTED)).toEqual([]);
    });

    it(`${how} to a quarter or a year (task 2.3): to_read with that period's row; Undo puts back unlisted`, async () => {
      for (const period of ["2027-Q1", "2027"]) {
        const target = { kind: "period", period };
        const res = await send(target);
        expect(res.status, period).toBe(200);
        const result = await res.json();
        expect(result.promoted, period).toEqual([UNLISTED]);
        expect(await statusOf(UNLISTED), period).toBe("to_read");
        expect(await plan(UNLISTED), period).toEqual([{ period }]);

        expect((await undo(entryOf(result, target))).status, period).toBe(200);
        expect(await statusOf(UNLISTED), period).toBe("unlisted");
        expect(await plan(UNLISTED), period).toEqual([]);
      }
    });
  }

  it("a shelf leaves it Unlisted, with one shelf_books row", async () => {
    const res = await add({ kind: "shelf", shelfId: "cosmere" });
    expect(res.status).toBe(200);
    expect(await statusOf(UNLISTED)).toBe("unlisted");
    expect(await sql`SELECT shelf_id FROM shelf_books WHERE book_id = ${UNLISTED}`).toEqual([{ shelf_id: "cosmere" }]);
  });

  it("to_read, reading and read books added to Someday keep their status", async () => {
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = ${UNLISTED}`;
    for (const [id, kept] of [[SOMEDAY, "to_read"], [UNLISTED, "reading"], [READ, "read"]] as const) {
      const res = await books.POST(json("POST", { item: { use: id }, destination: { kind: "someday" } }));
      const result = await res.json();
      expect(result.added).toEqual([]);
      expect(await statusOf(id)).toBe(kept);
    }
  });

  it("an undo refuses, changing nothing, once the promoted book has been planned since", async () => {
    const res = await add({ kind: "someday" });
    const result = await res.json();
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, ${UNLISTED}, '2027')`;
    expect((await undo(entryOf(result, { kind: "someday" }))).status).toBe(409);
    expect(await statusOf(UNLISTED)).toBe("to_read");
  });

  it("an undo refuses, changing nothing, once the promoted book has a read logged since", async () => {
    const res = await add({ kind: "someday" });
    const result = await res.json();
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
              VALUES (${USER}, ${UNLISTED}, NULL, 'none')`;
    expect((await undo(entryOf(result, { kind: "someday" }))).status).toBe(409);
    expect(await statusOf(UNLISTED)).toBe("to_read");
  });
});

describe("the paste review offers an Unlisted match", () => {
  it("reads as not on your list yet, and adds it", () => {
    const lines = parseBooks("Elantris - Brandon Sanderson");
    const answers: BookAnswers = new Map([[bookKey("Elantris", "Brandon Sanderson"), {
      match: { bookId: UNLISTED, title: "Elantris", author: "Brandon Sanderson", status: "unlisted" }, near: null,
    }]]);
    const review = buildBookReview(lines, { answers, choices: {} });
    expect(review.rows[0].why).toBe("In your library, not on your list yet: adds it to Someday.");
    expect(review.writes).toEqual([{ line: 1, use: UNLISTED }]);
    expect(review.count).toBe(1);
  });

  it("a near match that is Unlisted counts as one more on the list", () => {
    const lines = parseBooks("Elantriss - Brandon Sanderson");
    const answers: BookAnswers = new Map([[bookKey("Elantriss", "Brandon Sanderson"), {
      match: null, near: { bookId: UNLISTED, title: "Elantris", author: "Brandon Sanderson", status: "unlisted", similarity: 0.8 },
    }]]);
    const key = `1:Elantriss - Brandon Sanderson`;
    const review = buildBookReview(lines, { answers, choices: { [key]: "use" } });
    expect(review.writes).toEqual([{ line: 1, use: UNLISTED }]);
    expect(review.count).toBe(1);
  });
});
