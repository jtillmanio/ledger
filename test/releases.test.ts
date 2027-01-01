// @vitest-environment node
// Task 5.7, 1 of 2 (TASK-099; D-35, D-67, D-86): the Coming out page, against the TEST database. A book is
// wanted when it has a live `releases` row and no `book_status` row at all (owner, plan gate 2026-11-17: an
// Unlisted book with a release is NOT wanted). The list is *Out now* (a date on or before today, Eastern),
// then a group per month, then *No date yet*. *Got it* is a `to_read` write through POST /api/progress/book;
// its Undo (DELETE with the server's `change`) leaves no status row. The browser's half is
// test/e2e/releases.spec.ts.
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
// A Tuesday in Eastern time, with its UTC day already the 18th: nothing here is the database's UTC day.
const TODAY = "2026-11-17";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => USER,
  apiUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (orig) => ({ ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => TODAY }));

const sql = testSql();
let q: typeof import("../src/db/book-add-queries")
  & typeof import("../src/db/library-queries")
  & typeof import("../src/db/plan-pick-queries")
  & typeof import("../src/db/shared-queries");
let status: typeof import("../src/app/api/progress/book/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-add-queries")),
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/plan-pick-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  status = await import("../src/app/api/progress/book/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

/** One book per case: the id says what it is. Dates are TODAY's neighbours, as text, as the table stores them. */
const FIXTURE: [id: string, release: string | null][] = [
  ["due-today", TODAY],
  ["out-yesterday", "2026-11-16"],
  ["out-long-ago", "2025-03-01"],
  ["tomorrow", "2026-11-18"],
  ["in-three-months", "2027-02-17"],
  ["same-month-later", "2027-02-25"],
  ["next-year", "2027-12-01"],
  ["undated", null],
  ["removed", "2026-11-20"],
  ["someday", "2026-11-20"],
  ["read", "2026-11-10"],
  ["unlisted", "2026-11-10"],
  ["dnf", "2026-11-10"],
];

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('author', 'An Author')`;
  await sql`INSERT INTO books (id, title, author_id) SELECT id, 'Book ' || id, 'author' FROM unnest(${FIXTURE.map(([id]) => id)}::text[]) id`;
  for (const [id, release] of FIXTURE) await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, ${release})`;
  await sql`UPDATE books SET deleted_at = now() WHERE id = 'removed'`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
    (${USER}, 'someday', 'to_read'), (${USER}, 'read', 'read'), (${USER}, 'unlisted', 'unlisted'), (${USER}, 'dnf', 'dnf')`;
  // A book with no release at all is never wanted.
  await sql`INSERT INTO books (id, title) VALUES ('no-release', 'Book no-release')`;
});

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("wantedReleases: who is wanted and where it falls (AC-2)", () => {
  it("lists only live books with a release and no status row, whatever the status", async () => {
    const rows = await q.wantedReleases(USER, TODAY);
    expect(ids(rows).sort()).toEqual([
      "due-today", "in-three-months", "next-year", "out-long-ago", "out-yesterday", "same-month-later", "tomorrow", "undated",
    ]);
  });

  it("groups a book due today and an earlier one as out, the rest by YYYY-MM, a NULL date as none", async () => {
    const group = Object.fromEntries((await q.wantedReleases(USER, TODAY)).map((r) => [r.id, r.grp]));
    expect(group).toEqual({
      "due-today": "out", "out-yesterday": "out", "out-long-ago": "out",
      tomorrow: "2026-11", "in-three-months": "2027-02", "same-month-later": "2027-02", "next-year": "2027-12",
      undated: "none",
    });
  });

  it("orders Out now, then the months ascending, then No date yet; inside a group by date, then title", async () => {
    expect(ids(await q.wantedReleases(USER, TODAY))).toEqual([
      "out-long-ago", "out-yesterday", "due-today", "tomorrow", "in-three-months", "same-month-later", "next-year", "undated",
    ]);
  });

  it("takes the day it is given, so a later day moves a book into Out now", async () => {
    const rows = await q.wantedReleases(USER, "2026-11-18");
    expect(rows.find((r) => r.id === "tomorrow")?.grp).toBe("out");
    expect(rows.find((r) => r.id === "in-three-months")?.grp).toBe("2027-02");
  });

  it("a book leaves it the moment it has any status row, and a soft-deleted one is never there", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'due-today', 'to_read')`;
    expect(ids(await q.wantedReleases(USER, TODAY))).not.toContain("due-today");
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'undated'`;
    expect(ids(await q.wantedReleases(USER, TODAY))).not.toContain("undated");
  });

  it("carries what a row prints: author, series and position, universe, cover and the stored date", async () => {
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('saga', 'The Saga', 'author')`;
    await sql`UPDATE books SET series_id = 'saga', series_position = 3, cover_url = 'https://example.test/c.jpg' WHERE id = 'due-today'`;
    const row = (await q.wantedReleases(USER, TODAY)).find((r) => r.id === "due-today")!;
    expect(row).toMatchObject({
      title: "Book due-today", author: "An Author", series: "The Saga", series_position: 3, universe: null,
      cover_url: "https://example.test/c.jpg", release_date: TODAY,
    });
  });
});

describe("Got it is a to_read write and Undo leaves no row (AC-3)", () => {
  const json = (method: string, body: unknown) =>
    new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  const rowsOf = (id: string) => sql`SELECT status FROM book_status WHERE user_id = ${USER} AND book_id = ${id}`;

  it("POST to_read writes one row and the book leaves the list; DELETE with its change leaves none, and it is back", async () => {
    const res = await status.POST(json("POST", { bookId: "due-today", status: "to_read" }));
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change.prior).toBeNull();
    expect(await rowsOf("due-today")).toEqual([{ status: "to_read" }]);
    expect(ids(await q.wantedReleases(USER, TODAY))).not.toContain("due-today");

    expect((await status.DELETE(json("DELETE", { change }))).status).toBe(200);
    expect(await rowsOf("due-today")).toEqual([]);
    expect(ids(await q.wantedReleases(USER, TODAY))).toContain("due-today");
  });
});

// --- Task 5.7b, 1 of 2 (TASK-159; D-185): *Remove* soft-deletes a wanted book, and Undo brings it back ---------------

describe("5.7b Remove: DELETE /api/releases soft-deletes a wanted book; POST restore brings it back (AC-1, AC-2, AC-3)", () => {
  const route = () => import("../src/app/api/releases/route");
  const json = (method: string, body: unknown) =>
    new Request("http://test/api/releases", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  const remove = async (bookId: unknown) => (await route()).DELETE(json("DELETE", { bookId }));
  const restore = async (bookId: unknown) => (await route()).POST(json("POST", { bookId, restore: true }));
  const deletedAt = async (id: string) => (await sql`SELECT deleted_at FROM books WHERE id = ${id}`)[0].deleted_at as Date | null;
  const counts = async () => (await import("../src/components/ComingOutLine")).comingOutCounts(await q.wantedReleases(USER, TODAY), TODAY);

  it("AC-1: Remove sets deleted_at, the book leaves the list and the line's out-now count drops by one; Undo brings both back", async () => {
    const before = await counts();
    expect(before).toEqual({ out: 3, month: 1 });
    const res = await remove("due-today");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await deletedAt("due-today")).not.toBeNull();
    expect(ids(await q.wantedReleases(USER, TODAY))).not.toContain("due-today");
    expect(await counts()).toEqual({ out: 2, month: 1 });

    const back = await restore("due-today");
    expect(back.status).toBe(200);
    expect(await deletedAt("due-today")).toBeNull();
    expect(ids(await q.wantedReleases(USER, TODAY))).toContain("due-today");
    expect(await counts()).toEqual(before);
  });

  it("AC-1: a book due later this month leaves the line's this-month count, and comes back to it", async () => {
    expect((await remove("tomorrow")).status).toBe(200);
    expect(await counts()).toEqual({ out: 3, month: 0 });
    expect((await restore("tomorrow")).status).toBe(200);
    expect(await counts()).toEqual({ out: 3, month: 1 });
  });

  it("refuses a book with a status (409) or a plan row (409), and one not on Coming out (404), writing nothing", async () => {
    // Got it in another tab since the page drew: the book is on your list now.
    expect((await remove("someday")).status).toBe(409);
    expect(await deletedAt("someday")).toBeNull();
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'undated', '2027')`;
    expect((await remove("undated")).status).toBe(409);
    expect(await deletedAt("undated")).toBeNull();
    // No release, already removed, or no such book.
    expect((await remove("no-release")).status).toBe(404);
    expect(await deletedAt("no-release")).toBeNull();
    expect((await remove("removed")).status).toBe(404);
    expect((await remove("nobody")).status).toBe(404);
    expect((await remove("")).status).toBe(400);
    expect((await restore(42)).status).toBe(400);
  });

  it("Remove refuses a book you own or want a copy of (409, its own words), and Undo still brings back one removed with a copy (task 5.54)", async () => {
    for (const state of ["own", "want"]) {
      await sql`DELETE FROM book_copies`;
      await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('tomorrow', 'audio', ${state})`;
      const res = await remove("tomorrow");
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "You own or want a copy of that book." });
      expect(await deletedAt("tomorrow")).toBeNull();
      expect(ids(await q.wantedReleases(USER, TODAY))).toContain("tomorrow");
    }
    // A book removed before it had a copy still comes back: only Remove looks at copies.
    await sql`DELETE FROM book_copies`;
    expect((await remove("tomorrow")).status).toBe(200);
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('tomorrow', 'physical', 'want')`;
    expect((await restore("tomorrow")).status).toBe(200);
    expect(await deletedAt("tomorrow")).toBeNull();
  });

  it("Undo refuses, writing nothing, a book live again, one never removed, and one a status row reached since", async () => {
    expect((await restore("due-today")).status).toBe(404);
    expect(await deletedAt("due-today")).toBeNull();
    expect((await remove("tomorrow")).status).toBe(200);
    // A row written past the app (nothing in it writes to a removed book): Undo is not the place to resurrect it.
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'tomorrow', 'to_read')`;
    expect((await restore("tomorrow")).status).toBe(409);
    expect(await deletedAt("tomorrow")).not.toBeNull();
  });

  it("AC-2: a removed book is in no Library filter or search, no Add books search, no plan suggestion; its releases row is kept", async () => {
    const library = async (opts: Parameters<typeof q.listBooks>[1]) => ids(await q.listBooks(USER, opts));
    const addSearch = async () => ids(await q.librarySearch(USER, "Book", { hardcoverIds: [], titles: [], authors: [] }));
    const suggested = async () => (await q.planSuggestionViews(USER, "2027", TODAY)).byReason.map((s) => s.id);
    // Before: the Library counts a book with no status as To read, and both searches find it by its title.
    expect(await library({})).toContain("due-today");
    expect(await library({ status: "to_read" })).toContain("due-today");
    expect(await library({ q: "due-today" })).toContain("due-today");
    expect(await addSearch()).toContain("due-today");

    expect((await remove("due-today")).status).toBe(200);
    for (const opts of [{}, { q: "due-today" }, { level: "someday" as const }, { owned: "none" as const },
      ...["to_read", "reading", "unlisted", "parked", "read", "dnf"].map((status) => ({ status }))]) {
      expect(await library(opts), JSON.stringify(opts)).not.toContain("due-today");
    }
    expect(await addSearch()).not.toContain("due-today");
    expect(await suggested()).not.toContain("due-today");
    expect(await sql`SELECT release_date FROM releases WHERE book_id = 'due-today'`).toEqual([{ release_date: TODAY }]);
  });

  describe("AC-3: a later add of the same title and author restores the removed book, never a second one", () => {
    const hand = (title: string) => ({ title, author: "an author", series: null, position: null, pages: null, words: null });
    const rowsTitled = (title: string) => sql`SELECT id, deleted_at FROM books WHERE title = ${title} ORDER BY id`;

    it("By hand (addBook) to Someday brings the same row back on your list; the add's Undo removes it again", async () => {
      const w = {
        ...(await import("../src/db/book-add-undo")),
        ...(await import("../src/db/book-add-writes")),
        ...(await import("../src/db/plan-writes")),
      };
      expect((await remove("due-today")).status).toBe(200);
      const done = await w.addBook(USER, { hand: hand("BOOK DUE-TODAY") }, w.SOMEDAY);
      expect(done).toMatchObject({ ok: true, bookId: "due-today", created: ["due-today"], added: ["due-today"] });
      expect(await rowsTitled("Book due-today")).toEqual([{ id: "due-today", deleted_at: null }]);
      expect(await sql`SELECT status FROM book_status WHERE book_id = 'due-today'`).toEqual([{ status: "to_read" }]);

      expect(await w.undoAddBooks(USER, done as import("../src/db/book-add-writes").AddedEntry)).toBe(true);
      expect(await deletedAt("due-today")).not.toBeNull();
      expect(await sql`SELECT status FROM book_status WHERE book_id = 'due-today'`).toEqual([]);
      // Back where Remove left it: soft-deleted, its release kept, so the next add finds it again.
      expect(await sql`SELECT release_date FROM releases WHERE book_id = 'due-today'`).toEqual([{ release_date: TODAY }]);
      expect(await rowsTitled("Book due-today")).toHaveLength(1);
    });

    it("By hand to Coming out restores it with the new date, back on the list; its Undo removes it again", async () => {
      const w = {
        ...(await import("../src/db/book-add-undo")),
        ...(await import("../src/db/book-add-writes")),
      };
      // Hardcover had moved the date it was removed with (task 5.57): the add's own date has no move behind it.
      await sql`UPDATE releases SET source = 'hardcover', was_date = '2026-11-10', moved_on = '2026-11-12' WHERE book_id = 'tomorrow'`;
      expect((await remove("tomorrow")).status).toBe(200);
      const done = await w.addBook(USER, { hand: hand("Book tomorrow") }, { kind: "release", date: "2027-01-05", source: "hand" });
      expect(await sql`SELECT release_date, source, was_date, moved_on FROM releases WHERE book_id = 'tomorrow'`)
        .toEqual([{ release_date: "2027-01-05", source: "hand", was_date: null, moved_on: null }]);
      expect(done).toMatchObject({ ok: true, bookId: "tomorrow", created: ["tomorrow"], added: ["tomorrow"] });
      expect(await rowsTitled("Book tomorrow")).toEqual([{ id: "tomorrow", deleted_at: null }]);
      expect((await q.wantedReleases(USER, TODAY)).find((r) => r.id === "tomorrow")?.grp).toBe("2027-01");

      expect(await w.undoAddBooks(USER, done as import("../src/db/book-add-writes").AddedEntry)).toBe(true);
      expect(await deletedAt("tomorrow")).not.toBeNull();
      expect(await rowsTitled("Book tomorrow")).toHaveLength(1);
      // The release is the one it was removed with again (task 5.7c), never gone.
      expect(await sql`SELECT release_date::text, source, was_date::text, moved_on::text FROM releases WHERE book_id = 'tomorrow'`)
        .toEqual([{ release_date: "2026-11-18", source: "hardcover", was_date: "2026-11-10", moved_on: "2026-11-12" }]);
    });

    it("a paste (addBooks) restores it too, and a book the paste names twice is restored once", async () => {
      const w = {
        ...(await import("../src/db/book-add-writes")),
        ...(await import("../src/db/plan-writes")),
      };
      expect((await remove("undated")).status).toBe(200);
      const line = { title: "Book undated", author: "An Author", series: null, position: null };
      const done = await w.addBooks(USER, [line, { ...line }], w.SOMEDAY);
      expect(done).toMatchObject({ ok: true, created: ["undated"], matched: [], added: ["undated"] });
      expect(await rowsTitled("Book undated")).toEqual([{ id: "undated", deleted_at: null }]);
    });

    it("Remove's Undo after an add restored the book is refused, and the book stays as the add left it", async () => {
      const w = {
        ...(await import("../src/db/book-add-writes")),
        ...(await import("../src/db/plan-writes")),
      };
      expect((await remove("due-today")).status).toBe(200);
      await w.addBook(USER, { hand: hand("Book due-today") }, w.SOMEDAY);
      expect((await restore("due-today")).status).toBe(404);
      expect(await deletedAt("due-today")).toBeNull();
    });

    it("a book soft-deleted by anything but Remove (no release) is never restored: the add creates its own", async () => {
      const w = {
        ...(await import("../src/db/book-add-writes")),
        ...(await import("../src/db/plan-writes")),
      };
      await sql`UPDATE books SET deleted_at = now() WHERE id = 'no-release'`;
      await sql`UPDATE books SET author_id = 'author' WHERE id = 'no-release'`;
      const done = await w.addBook(USER, { hand: hand("Book no-release") }, w.SOMEDAY);
      expect(done).toMatchObject({ ok: true });
      expect((done as { bookId: string }).bookId).not.toBe("no-release");
      expect(await deletedAt("no-release")).not.toBeNull();
    });
  });

  // Task 5.7c (TASK-307): the add's Undo gives a restored book back what it was removed with.
  describe("5.7c: undoing an add that restored a removed book", () => {
    const books = () => import("../src/app/api/books/route");
    const bookReq = (method: string, body: unknown) =>
      new Request("http://test/api/books", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
    const item = (title: string) => ({ hand: { title, author: "An Author", series: null, position: null, pages: null, words: null } });
    const add = async (title: string, date: string | null) => {
      const res = await (await books()).POST(bookReq("POST", {
        item: item(title), destination: { kind: "release", ...(date === null ? { date } : { date, source: "hand" }) },
      }));
      expect(res.status).toBe(200);
      return await res.json();
    };
    const undo = async (entry: unknown) => (await (await books()).DELETE(bookReq("DELETE", entry))).status;
    const release = (id: string) => sql`SELECT release_date, source, was_date, moved_on FROM releases WHERE book_id = ${id}`;

    it("AC-1: Remove, add, Undo leaves the book soft-deleted with its original date, and a later add restores it again", async () => {
      expect((await remove("due-today")).status).toBe(200);
      const done = await add("Book due-today", "2027-02-02");
      expect(await undo(done)).toBe(200);
      expect(await deletedAt("due-today")).not.toBeNull();
      expect(await release("due-today")).toEqual([{ release_date: TODAY, source: null, was_date: null, moved_on: null }]);

      const again = await add("Book due-today", "2027-03-03");
      expect(again).toMatchObject({ bookId: "due-today", created: ["due-today"] });
      expect(await sql`SELECT id FROM books WHERE title = 'Book due-today'`).toEqual([{ id: "due-today" }]);
      expect(await deletedAt("due-today")).toBeNull();
    });

    it("AC-2: a moved Hardcover date comes back whole: date, source, was_date and moved_on", async () => {
      await sql`UPDATE releases SET source = 'hardcover', was_date = '2026-11-10', moved_on = '2026-11-12' WHERE book_id = 'tomorrow'`;
      const before = await release("tomorrow");
      expect((await remove("tomorrow")).status).toBe(200);
      const done = await add("Book tomorrow", "2027-01-05");
      expect(await undo(done)).toBe(200);
      expect(await release("tomorrow")).toEqual(before);
      expect(await deletedAt("tomorrow")).not.toBeNull();
    });

    it("a book removed with no date gets none back", async () => {
      expect((await remove("undated")).status).toBe(200);
      const done = await add("Book undated", "2027-01-05");
      expect(await undo(done)).toBe(200);
      expect(await release("undated")).toEqual([{ release_date: null, source: null, was_date: null, moved_on: null }]);
    });

    it("AC-4: a book the add created loses its release and is soft-deleted", async () => {
      const done = await add("A Brand New Book", "2027-01-05");
      expect(done.restored).toBeUndefined();
      expect(await undo(done)).toBe(200);
      expect(await release(done.bookId)).toEqual([]);
      expect(await deletedAt(done.bookId)).not.toBeNull();
    });

    it("AC-5: a malformed restored entry is a 400 and changes nothing", async () => {
      expect((await remove("tomorrow")).status).toBe(200);
      const done = await add("Book tomorrow", "2027-01-05");
      const was = done.restored[0];
      const state = async () => ({ release: await release("tomorrow"), deleted: await deletedAt("tomorrow") });
      const before = await state();
      for (const restored of [
        "tomorrow", [null], [{ ...was, bookId: "" }], [{ ...was, date: "2027-02-30" }], [{ ...was, date: "soon" }],
        [{ ...was, date: undefined }], [{ ...was, source: "calibre" }], [{ ...was, date: null, source: "hand" }],
        [{ ...was, wasDate: "2026-13-01", movedOn: "2026-11-12" }], [{ ...was, wasDate: "2026-11-10", movedOn: null }],
        [{ ...was, wasDate: null, movedOn: "2026-11-12" }],
      ]) {
        expect(await undo({ ...done, restored }), JSON.stringify(restored)).toBe(400);
      }
      expect(await state()).toEqual(before);
    });

    it("refuses (409) a restored entry naming a book the add didn't restore, or one twice", async () => {
      expect((await remove("tomorrow")).status).toBe(200);
      const done = await add("Book tomorrow", "2027-01-05");
      const was = done.restored[0];
      for (const restored of [[{ ...was, bookId: "due-today" }], [was, was]]) {
        expect(await undo({ ...done, restored }), JSON.stringify(restored)).toBe(409);
      }
      expect(await deletedAt("tomorrow")).toBeNull();
      expect(await release("tomorrow")).toEqual([{ release_date: "2027-01-05", source: "hand", was_date: null, moved_on: null }]);
    });
  });
});

describe("how a release is said", () => {
  it("a month heading is the month's name and year, and a malformed one prints as stored", async () => {
    const { releaseMonth } = await import("../src/lib/format");
    expect(releaseMonth("2026-12")).toBe("December 2026");
    expect(releaseMonth("2027-01")).toBe("January 2027");
    expect(releaseMonth("2027-13")).toBe("2027-13");
    expect(releaseMonth("Spring")).toBe("Spring");
  });

  it("a day is `17 Nov` this year and carries its year outside it; a malformed one prints as stored", async () => {
    const { releaseDay } = await import("../src/lib/format");
    const now = new Date("2026-11-17T12:00:00Z");
    expect(releaseDay("2026-11-17", now)).toBe("17 Nov");
    expect(releaseDay("2027-03-02", now)).toBe("2 Mar 2027");
    expect(releaseDay("2027-03", now)).toBe("2027-03");
    expect(releaseDay("TBA", now)).toBe("TBA");
  });
});

describe("the page (AC-2, AC-6)", () => {
  async function page() {
    const { default: Releases } = await import("../src/app/books/releases/page");
    const { UndoProvider } = await import("../src/components/Undo");
    const html = renderToStaticMarkup(createElement(UndoProvider, null, await Releases({ searchParams: Promise.resolve({}) })));
    const window = new Window();
    window.document.body.innerHTML = html;
    return window.document;
  }
  type Doc = Awaited<ReturnType<typeof page>>;
  const heads = (doc: Doc) => [...doc.querySelectorAll("h2.group-head")].map((h) => h.firstChild?.textContent?.trim());
  const under = (doc: Doc, head: string) => {
    const section = [...doc.querySelectorAll("section")].find((s) => s.querySelector("h2.group-head")?.firstChild?.textContent?.trim() === head);
    return [...(section?.querySelectorAll(".book-row .row-title") ?? [])].map((t) => t.textContent?.trim());
  };

  it("draws Out now first, then each month under its name, then No date yet, each book once", async () => {
    const doc = await page();
    expect(doc.querySelector("h1")?.textContent).toBe("Coming out");
    expect(heads(doc)).toEqual(["Out now", "November 2026", "February 2027", "December 2027", "No date yet"]);
    expect(under(doc, "Out now")).toEqual(["Book out-long-ago", "Book out-yesterday", "Book due-today"]);
    expect(under(doc, "November 2026")).toEqual(["Book tomorrow"]);
    expect(under(doc, "February 2027")).toEqual(["Book in-three-months", "Book same-month-later"]);
    expect(under(doc, "No date yet")).toEqual(["Book undated"]);
    expect(doc.querySelectorAll(".book-row")).toHaveLength(8);
  });

  it("a row: the title links to the book, the date is mono, and Got it is a button named for the book", async () => {
    const doc = await page();
    const row = [...doc.querySelectorAll(".book-row")].find((r) => r.textContent?.includes("Book due-today"))!;
    expect(row.querySelector(".row-title a")?.getAttribute("href")).toBe("/book/due-today");
    expect(row.querySelector(".row-sub")?.textContent).toBe("An Author");
    expect(row.querySelector(".row-meta.mono")?.textContent).toBe("17 Nov");
    const got = row.querySelector("button")!;
    expect(got.textContent).toBe("Got it");
    expect(got.getAttribute("aria-label")).toBe("Got it: Book due-today");
    expect(got.getAttribute("type")).toBe("button");
    // An undated row says nothing in the date's place.
    const undated = [...doc.querySelectorAll(".book-row")].find((r) => r.textContent?.includes("Book undated"))!;
    expect(undated.querySelector(".row-meta")?.textContent ?? "").toBe("");
  });

  it("the header's Add a book (task 5.28): a button beside the heading that opens a dialog, not a link to /books/add", async () => {
    const doc = await page();
    const head = doc.querySelector("main > .rel-head")!;
    expect(head.querySelector("h1")?.textContent).toBe("Coming out");
    const add = head.querySelector("button")!;
    expect(add.textContent).toBe("Add a book");
    expect(add.getAttribute("type")).toBe("button");
    expect(add.getAttribute("aria-haspopup")).toBe("dialog");
    expect(doc.querySelectorAll('a[href="/books/add"]')).toHaveLength(0);
  });

  it("empty: Nothing coming out, with one action, Add a book", async () => {
    await sql`DELETE FROM releases`;
    const doc = await page();
    expect(doc.querySelector("h1")?.textContent).toBe("Coming out");
    expect(doc.querySelector(".slate b")?.textContent).toBe("Nothing coming out");
    // Task 5.28: the action opens Add books as a sheet on Coming out, not /books/add; the header draws no second one.
    expect(doc.querySelectorAll(".slate a")).toHaveLength(0);
    expect([...doc.querySelectorAll("main button")].map((b) => [b.textContent, b.getAttribute("aria-haspopup"), b.closest(".slate") !== null]))
      .toEqual([["Add a book", "dialog", true]]);
    expect(doc.querySelectorAll(".book-row")).toHaveLength(0);
    expect(doc.querySelectorAll("h2.group-head")).toHaveLength(0);
  });

  it("loading: the loaded geometry in --sunk, busy, rows that are not .book-row", async () => {
    const { default: Loading } = await import("../src/app/books/releases/loading");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(Loading));
    const doc = window.document;
    expect(doc.querySelector("main")?.getAttribute("aria-busy")).toBe("true");
    expect(doc.querySelectorAll(".sk-bookrow").length).toBeGreaterThanOrEqual(5);
    expect(doc.querySelectorAll(".book-row")).toHaveLength(0);
  });

  it("error: a neutral alert and Try again, nothing danger", async () => {
    const { default: ReleasesError } = await import("../src/app/books/releases/error");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(ReleasesError, { error: new Error("x"), retry: () => {} }));
    const doc = window.document;
    expect(doc.querySelector('[role="alert"]')?.textContent).toMatch(/Couldn.t load what.s coming out/);
    expect(doc.querySelector("button")?.textContent).toBe("Try again");
    expect(doc.body.innerHTML).not.toMatch(/danger/);
  });
});

// Task 5.57b, 1 of 2 (TASK-324): a 1 January or 31 December of Hardcover's is its year alone. It has the year's own
// group, after that year's months, and is out once the year is over.
describe("5.57b: a year Hardcover knows alone has its own group", () => {
  const JAN_1 = "2027-01-01", DEC_31 = "2027-12-31";
  const want = async (id: string, date: string | null, source: "hardcover" | "hand" | null) => {
    await sql`INSERT INTO books (id, title) VALUES (${id}, ${`Book ${id}`})`;
    await sql`INSERT INTO releases (book_id, release_date, source) VALUES (${id}, ${date}, ${source})`;
  };
  const listed = async (day: string, sort?: string) => (await q.wantedReleases(USER, day, sort)).map((r) => [r.id, r.grp]);
  beforeEach(async () => {
    await sql`DELETE FROM releases`;
  });

  it("AC-1: a year alone is under its year, after its months, and not Out now on 2027-02-01; the same date typed is January 2027's", async () => {
    await want("alone", JAN_1, "hardcover");
    await want("typed", JAN_1, "hand");
    await want("sourceless", JAN_1, null);
    await want("november", "2027-11-30", "hardcover");
    await want("december", "2027-12-30", "hand");
    expect(await listed(TODAY)).toEqual([
      ["sourceless", "2027-01"], ["typed", "2027-01"], ["november", "2027-11"], ["december", "2027-12"], ["alone", "2027"],
    ]);
    expect(await listed("2027-02-01")).toEqual([
      ["sourceless", "out"], ["typed", "out"], ["november", "2027-11"], ["december", "2027-12"], ["alone", "2027"],
    ]);
  });

  it("AC-2: 31 December is the year alone too, under it to its last day; both are Out now on 2028-01-01, before a later date", async () => {
    await want("first", JAN_1, "hardcover");
    await want("last", DEC_31, "hardcover");
    await want("typed-last", DEC_31, "hand");
    await want("later", "2028-01-02", "hardcover");
    expect(await listed(TODAY)).toEqual([["typed-last", "2027-12"], ["first", "2027"], ["last", "2027"], ["later", "2028-01"]]);
    expect(await listed(DEC_31)).toEqual([["typed-last", "out"], ["first", "2027"], ["last", "2027"], ["later", "2028-01"]]);
    expect(await listed("2028-01-01")).toEqual([["typed-last", "out"], ["first", "out"], ["last", "out"], ["later", "2028-01"]]);
  });

  it("the dashboard's line doesn't count a year alone as coming this month, nor as out, until the year is over", async () => {
    const { comingOutCounts } = await import("../src/components/ComingOutLine");
    await want("first", JAN_1, "hardcover");
    await want("last", DEC_31, "hardcover");
    const counts = async (day: string) => comingOutCounts(await q.wantedReleases(USER, day), day);
    expect(await counts("2027-01-01")).toEqual({ out: 0, month: 0 });
    expect(await counts("2027-12-15")).toEqual({ out: 0, month: 0 });
    expect(await counts("2028-01-01")).toEqual({ out: 2, month: 0 });
  });

  it("the query and release-date.ts agree on what a year alone is, and on the day it is out", async () => {
    const { isReleased, isYearAlone } = await import("../src/lib/release-date");
    const DATES = [JAN_1, DEC_31, "2027-01-02", "2027-12-30", "2027-11-01", "2028-01-01", "2026-12-31", "2027-10-12"];
    const rows = DATES.flatMap((date) => (["hardcover", "hand", null] as const).map((source) => ({ id: `${date}-${source}`, date, source })));
    for (const r of rows) await want(r.id, r.date, r.source);
    for (const day of ["2026-12-31", JAN_1, "2027-02-01", DEC_31, "2028-01-01", "2029-01-01"]) {
      const said = new Map((await q.wantedReleases(USER, day)).map((r) => [r.id, r.grp]));
      for (const { id, date, source } of rows) {
        const grp = isReleased(date, source, day) ? "out" : date.slice(0, isYearAlone(date, source) ? 4 : 7);
        expect(said.get(id), `${id} on ${day}`).toBe(grp);
      }
    }
  });

  describe("on the page", () => {
    async function page(searchParams: { sort?: string } = {}) {
      const { default: Releases } = await import("../src/app/books/releases/page");
      const { UndoProvider } = await import("../src/components/Undo");
      const window = new Window();
      window.document.body.innerHTML = renderToStaticMarkup(createElement(UndoProvider, null, await Releases({ searchParams: Promise.resolve(searchParams) })));
      return window.document;
    }
    beforeEach(async () => {
      await want("january", "2028-01-15", "hardcover");
      await want("alone-b", JAN_1, "hardcover");
      await want("alone-a", DEC_31, "hardcover");
      await want("december", "2027-12-15", "hardcover");
    });

    it("AC-3, AC-5: December 2027, 2027, January 2028; the year is an h2 with its count, naming its section", async () => {
      const doc = await page();
      const heads = [...doc.querySelectorAll("h2.group-head")];
      expect(heads.map((h) => h.textContent)).toEqual(["December 2027 1", "2027 2", "January 2028 1"]);
      expect(heads[1].querySelector(".n")?.textContent).toBe("2");
      const year = heads[1].closest("section")!;
      expect(year.getAttribute("aria-labelledby")).toBe(heads[1].id);
      // By title inside the year: neither day is a real one.
      expect([...year.querySelectorAll(".row-title")].map((t) => t.textContent)).toEqual(["Book alone-a", "Book alone-b"]);
      expect([...year.querySelectorAll(".row-meta")].map((t) => t.textContent)).toEqual(["2027", "2027"]);
    });

    it("AC-4: any other sort is one list with no headings, a year alone keeping its year", async () => {
      const doc = await page({ sort: "title" });
      expect(doc.querySelectorAll("h2")).toHaveLength(0);
      expect(doc.querySelectorAll("main section")).toHaveLength(1);
      expect([...doc.querySelectorAll(".row-title")].map((t) => t.textContent)).toEqual(["Book alone-a", "Book alone-b", "Book december", "Book january"]);
      expect([...doc.querySelectorAll(".row-meta")].map((t) => t.textContent)).toEqual(["2027", "2027", "15 Dec 2027", "15 Jan 2028"]);
    });
  });
});

// Task 5.48 (D-227 (2)): Coming out sorts as the Library does, *Release date* first. Each row keeps its group, the
// page draws the groups only in their own order.
describe("wantedReleases sorted (roadmap 5.48 check)", () => {
  const WANTED = ["out-long-ago", "out-yesterday", "due-today", "tomorrow", "in-three-months", "same-month-later", "next-year", "undated"];
  beforeEach(async () => {
    // Titles that don't sort as the ids do, and lengths that don't run as the dates.
    for (const [n, id] of WANTED.entries()) {
      await sql`UPDATE books SET title = ${`${"HGFEDCBA"[n]} ${id}`}, word_count = ${(n % 3) * 1000 + n}, word_count_source = 'stated' WHERE id = ${id}`;
    }
  });

  it("with no sort, Out now, each month, No date yet; by Title A–Z; by Length longest first, as libraryOrder", async () => {
    expect(ids(await q.wantedReleases(USER, TODAY))).toEqual(WANTED);
    expect(ids(await q.wantedReleases(USER, TODAY, "title"))).toEqual([...WANTED].reverse());
    const long = [...WANTED].sort((a, b) => ((WANTED.indexOf(b) % 3) * 1000 + WANTED.indexOf(b)) - ((WANTED.indexOf(a) % 3) * 1000 + WANTED.indexOf(a)));
    expect(ids(await q.wantedReleases(USER, TODAY, "length"))).toEqual(long);
    // Each row still carries its group, whatever the order.
    expect((await q.wantedReleases(USER, TODAY, "title")).find((r) => r.id === "tomorrow")?.grp).toBe("2026-11");
  });

  it("a sort it doesn't offer (Finished: a wanted book has no status) is its own order", async () => {
    expect(ids(await q.wantedReleases(USER, TODAY, "finished"))).toEqual(WANTED);
    expect(ids(await q.wantedReleases(USER, TODAY, "plan"))).toEqual(WANTED);
  });
});
