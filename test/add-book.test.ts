// Task 1.4c: Add a book by search or by hand, to a destination, against the
// TEST database, with Hardcover (task 1.4f, D-94) replaced
// by a stubbed fetch that counts its calls. The search (POST /api/books/search),
// the add (POST /api/books) and its undo (DELETE /api/books), and Paste a
// list's destination and undo (POST /api/books/bulk). Hardcover's cache, hold,
// ISBNs and ranking are test/hardcover-search.test.ts; the screen is
// test/add-book-sheet.test.tsx.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { BookSearchAnswer } from "../src/app/api/books/search/route";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const HC = "https://api.hardcover.app/v1/graphql";

// The master list's rows hold the status control (task 1.5), which refreshes the page after a save.
// It plans in quarters years ahead; task 5.34's rule (only the quarter you're in and the next take books) is
// test/plan-closed-writes.test.ts's, so here every quarter is open.
vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let search: typeof import("../src/app/api/books/search/route");
let books: typeof import("../src/app/api/books/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let match: typeof import("../src/app/api/books/match/route");
let appSql: { end: () => Promise<void> };

/** Hardcover's search results for `the way of kings`: one Sanderson book with pages and a cover, one without either, one with no author. */
const WAY_OF_KINGS = {
  found: 3, hits: [
    { document: { id: "386446", title: "The Way of Kings", author_names: ["Brandon Sanderson"], compilation: false,
      users_count: 9000, release_year: 2010, pages: 1007, image: { url: "https://assets.hardcover.app/edition/386446/wok.jpeg" },
      featured_series: { position: 1, series: { name: "The Stormlight Archive" } }, series_names: ["The Stormlight Archive"] } },
    { document: { id: "999", title: "The Way of Kings", author_names: ["Someone Else"], compilation: false, users_count: 5, image: {} } },
    { document: { id: "1", title: "Authorless", author_names: [], compilation: false, users_count: 1, image: {} } },
  ],
};
const COVER = "https://assets.hardcover.app/edition/386446/wok.jpeg";

/** Every request that reached Hardcover, as its GraphQL variables. */
let calls: string[];
/** How Hardcover answers. */
let hardcover: () => Response | Promise<Response>;

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  process.env.HARDCOVER_API_TOKEN = "test-token";
  search = await import("../src/app/api/books/search/route");
  books = await import("../src/app/api/books/route");
  bulk = await import("../src/app/api/books/bulk/route");
  match = await import("../src/app/api/books/match/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.HARDCOVER_API_TOKEN;
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  calls = [];
  hardcover = () => Response.json({ data: { search: { results: WAY_OF_KINGS } } });
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url !== HC) throw new Error(`unexpected fetch ${url}`);
    calls.push(JSON.stringify(JSON.parse(String(init?.body)).variables));
    return hardcover();
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test'), ('someone-else', 'Other')`;
  await sql`INSERT INTO authors (id, name) VALUES ('joe-abercrombie', 'Joe Abercrombie')`;
  await sql`INSERT INTO books (id, title, author_id) VALUES ('the-blade-itself-joe-abercrombie', 'The Blade Itself', 'joe-abercrombie')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'the-blade-itself-joe-abercrombie', 'read')`;
  // The fixture's shelf (creating shelves is Phase 5).
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('cosmere', 'Cosmere', ${USER}, 'books')`;
});

const req = (method: string, body: unknown) =>
  new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function find(q: string) {
  const res = await search.POST(req("POST", { q }));
  expect(res.status).toBe(200);
  return await res.json() as BookSearchAnswer;
}

async function add(item: unknown, destination?: unknown) {
  const res = await books.POST(req("POST", { item, destination }));
  return { status: res.status, body: await res.json() };
}

async function undo(entry: unknown) {
  return (await books.DELETE(req("DELETE", entry))).status;
}

const COSMERE = { kind: "shelf", shelfId: "cosmere" };
const hand = (h: Record<string, unknown>) => ({ hand: { series: null, position: null, pages: null, words: null, ...h } });

const bookRows = () => sql`
  SELECT b.id, b.title, a.name AS author, b.hardcover_id, b.word_count, b.word_count_source,
         b.page_count, b.published_year, b.cover_url, b.deleted_at IS NOT NULL AS removed
  FROM books b LEFT JOIN authors a ON a.id = b.author_id ORDER BY b.id`;
const statuses = () => sql`SELECT book_id, status FROM book_status WHERE user_id = ${USER} ORDER BY book_id`;
const shelved = () => sql`SELECT shelf_id, book_id, ordinal FROM shelf_books ORDER BY shelf_id, ordinal`;

describe("adding a Hardcover result to the Cosmere shelf (AC-1)", () => {
  it("creates one books row with hardcover_id and one shelf_books row", async () => {
    const answer = await find("the way of kings");
    expect(answer.status).toBe("ok");
    expect(answer.library).toEqual([]);
    const wok = answer.hardcover[0];
    expect(wok).toMatchObject({ hardcoverId: 386446, title: "The Way of Kings", authors: ["Brandon Sanderson"], pages: 1007 });

    const done = await add({ hardcover: wok }, COSMERE);
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ ok: true, reused: false, created: ["the-way-of-kings-brandon-sanderson"] });
    const created = (await bookRows()).filter((b) => b.hardcover_id !== null);
    expect(created).toEqual([expect.objectContaining({
      id: "the-way-of-kings-brandon-sanderson", hardcover_id: 386446, author: "Brandon Sanderson",
      page_count: 1007, published_year: 2010, cover_url: COVER,
    })]);
    expect(await shelved()).toEqual([{ shelf_id: "cosmere", book_id: "the-way-of-kings-brandon-sanderson", ordinal: 1 }]);
    // A shelf add writes the shelf row, not a status.
    expect((await statuses()).map((s) => s.book_id)).toEqual(["the-blade-itself-joe-abercrombie"]);
  });

  it("adding the same book again from search reuses it, says so, and lists it as yours", async () => {
    const wok = (await find("the way of kings")).hardcover[0];
    await add({ hardcover: wok }, COSMERE);
    const again = await find("the way of kings");
    // Your copy comes first, and Hardcover's matching book is not offered a second time.
    expect(again.library.map((b) => [b.id, b.shelves])).toEqual([["the-way-of-kings-brandon-sanderson", 1]]);
    expect(again.hardcover.map((b) => b.hardcoverId)).toEqual([999]);

    // The same book sent again (a stale tab) is the same book: reused, by its hardcover_id, even renamed.
    const viaWork = await add({ hardcover: { ...wok, title: "Way of Kings" } }, COSMERE);
    expect(viaWork.body).toMatchObject({ ok: true, reused: true, bookId: "the-way-of-kings-brandon-sanderson", created: [], added: [] });
    // Its library row, added to Someday, reuses it too.
    const viaLibrary = await add({ use: again.library[0].id });
    expect(viaLibrary.body).toMatchObject({ ok: true, reused: true, created: [], added: ["the-way-of-kings-brandon-sanderson"] });
    expect((await bookRows()).filter((b) => b.hardcover_id !== null)).toHaveLength(1);
    expect(await shelved()).toHaveLength(1);
  });

  it("adding the same title and author by hand reuses it and says so, into Someday", async () => {
    await add({ hardcover: (await find("the way of kings")).hardcover[0] }, COSMERE);
    const byHand = await add(hand({ title: "the way of kings", author: "BRANDON SANDERSON" }));
    expect(byHand.body).toMatchObject({ ok: true, reused: true, bookId: "the-way-of-kings-brandon-sanderson", created: [],
      added: ["the-way-of-kings-brandon-sanderson"] });
    expect((await bookRows()).filter((b) => b.title.toLowerCase() === "the way of kings")).toHaveLength(1);
  });

  it("a by-hand book with no pages saves with a null word count and lands in Someday (to_read, no plan row)", async () => {
    const done = await add(hand({ title: "A Small Book of Something", author: "New Author" }));
    expect(done.body).toMatchObject({ ok: true, reused: false, created: ["a-small-book-of-something-new-author"] });
    const [row] = (await bookRows()).filter((b) => b.id === "a-small-book-of-something-new-author");
    expect(row).toMatchObject({ word_count: null, word_count_source: null, hardcover_id: null, page_count: null });
    expect(await statuses()).toContainEqual({ book_id: "a-small-book-of-something-new-author", status: "to_read" });
    expect(await sql`SELECT * FROM reading_plan`).toHaveLength(0);
  });

  it("a Hardcover failure writes nothing, and By hand still adds", async () => {
    hardcover = () => new Response("down", { status: 503 });
    const before = await bookRows();
    const answer = await find("the way of kings");
    expect(answer.status).toBe("error");
    expect(answer.hardcover).toEqual([]);
    expect(await bookRows()).toEqual(before);
    expect(await sql`SELECT key FROM hardcover_cache`).toEqual([]);

    hardcover = () => { throw new TypeError("fetch failed"); };
    expect((await find("the way of kings")).status).toBe("error");
    expect(await sql`SELECT key FROM hardcover_cache`).toEqual([]);

    const byHand = await add(hand({ title: "The Way of Kings", author: "Brandon Sanderson" }), COSMERE);
    expect(byHand.status).toBe(200);
    expect(await shelved()).toHaveLength(1);
  });

  it("your library's matches come back even when Hardcover fails", async () => {
    hardcover = () => new Response("down", { status: 500 });
    const answer = await find("abercrombie blade");
    expect(answer.status).toBe("error");
    expect(answer.library.map((b) => [b.id, b.status])).toEqual([["the-blade-itself-joe-abercrombie", "read"]]);
  });
});

describe("a library hit's universe (task 2.2l, AC-2)", () => {
  it("is the universe's name for a book in one, null for a book in none, beside its series and position", async () => {
    await sql`INSERT INTO authors (id, name) VALUES ('bs', 'Brandon Sanderson')`;
    await sql`INSERT INTO book_universes (id, name) VALUES ('cosmere', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name) VALUES ('mistborn', 'Mistborn')`;
    await sql`INSERT INTO books (id, title, author_id, universe_id, series_id, series_position, page_count)
              VALUES ('mb4', 'The Alloy of Law', 'bs', 'cosmere', 'mistborn', 4, 330),
                     ('lone', 'A Lone Alloy', 'bs', NULL, NULL, NULL, 250)`;
    const hits = (await find("alloy")).library;
    expect(hits.map((b) => [b.id, b.universe, b.series, b.series_position, b.page_count])).toEqual([
      // By title, as the search orders them.
      ["lone", null, null, null, 250], ["mb4", "Cosmere", "Mistborn", 4, 330]]);
  });
});

describe("word counts (AC-2)", () => {
  it("a Hardcover result with pages is estimated at pages × words_per_page", async () => {
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 300)`;
    await add({ hardcover: (await find("the way of kings")).hardcover[0] });
    const [row] = (await bookRows()).filter((b) => b.hardcover_id === 386446);
    expect(row).toMatchObject({ word_count: 1007 * 300, word_count_source: "estimated" });
  });

  it("with no reading settings row, the column default of 275 words a page", async () => {
    await add({ hardcover: (await find("the way of kings")).hardcover[0] });
    const [row] = (await bookRows()).filter((b) => b.hardcover_id === 386446);
    expect(row).toMatchObject({ word_count: 1007 * 275, word_count_source: "estimated" });
  });

  it("a Hardcover result with no pages has no count", async () => {
    await add({ hardcover: (await find("the way of kings")).hardcover.find((b) => b.hardcoverId === 999) });
    const [row] = (await bookRows()).filter((b) => b.hardcover_id === 999);
    expect(row).toMatchObject({ word_count: null, word_count_source: null });
  });

  it("a by-hand word count is stated; pages alone are estimated", async () => {
    await add(hand({ title: "Typed", author: "Hand Author", words: 123456, pages: 400 }));
    await add(hand({ title: "Paged", author: "Hand Author", pages: 200 }));
    const rows = new Map((await bookRows()).map((b) => [b.title, b]));
    expect(rows.get("Typed")).toMatchObject({ word_count: 123456, word_count_source: "stated", page_count: 400 });
    expect(rows.get("Paged")).toMatchObject({ word_count: 200 * 275, word_count_source: "estimated" });
  });

  it("By hand without a title or an author is refused, writing nothing", async () => {
    const before = await bookRows();
    expect((await add(hand({ title: "", author: "Someone" }))).status).toBe(400);
    expect((await add(hand({ title: "Something", author: "  " }))).status).toBe(400);
    expect(await bookRows()).toEqual(before);
  });
});

describe("destinations", () => {
  it("a reused book keeps the status it had: Someday writes nothing over `read`", async () => {
    const done = await add({ use: "the-blade-itself-joe-abercrombie" });
    expect(done.body).toMatchObject({ ok: true, reused: true, added: [], status: "read" });
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
  });

  it("a shelf joins at the end, and the same book twice is one row", async () => {
    await add({ use: "the-blade-itself-joe-abercrombie" }, COSMERE);
    await add(hand({ title: "Second", author: "Hand Author" }), COSMERE);
    const again = await add({ use: "the-blade-itself-joe-abercrombie" }, COSMERE);
    expect(again.body).toMatchObject({ added: [] });
    expect((await shelved()).map((s) => [s.book_id, s.ordinal])).toEqual([
      ["the-blade-itself-joe-abercrombie", 1], ["second-hand-author", 2]]);
  });

  it("another user's shelf, or a missing one, is refused, writing nothing", async () => {
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('theirs', 'Theirs', 'someone-else', 'books')`;
    const before = await bookRows();
    expect((await add(hand({ title: "X", author: "Y" }), { kind: "shelf", shelfId: "theirs" })).status).toBe(409);
    expect((await add(hand({ title: "X", author: "Y" }), { kind: "shelf", shelfId: "nope" })).status).toBe(409);
    expect(await bookRows()).toEqual(before);
  });
});

describe("a new shelf (task 5.1, TASK-097: the roadmap's Check, the new-shelf part)", () => {
  const shelfRows = () => sql`SELECT id, name FROM shelves WHERE user_id = ${USER} ORDER BY id`;
  const NEW = { kind: "new_shelf", name: "  Dark   Tower " };

  it("New shelf with a new name writes one shelves row and one shelf_books row; Undo leaves neither", async () => {
    const before = await shelfRows();
    const done = await add({ use: "the-blade-itself-joe-abercrombie" }, NEW);
    expect(done.status).toBe(200);
    // The answer names the shelf it made, so the undo can take it too.
    expect(done.body).toMatchObject({ ok: true, destination: { kind: "shelf", shelfId: "dark-tower" }, newShelf: true });
    expect(await shelfRows()).toEqual([...before, { id: "dark-tower", name: "Dark Tower" }]);
    expect(await shelved()).toEqual([{ shelf_id: "dark-tower", book_id: "the-blade-itself-joe-abercrombie", ordinal: 1 }]);

    // The screen sends the answer back as the undo, newShelf and all.
    expect(await undo(done.body)).toBe(200);
    expect(await shelfRows()).toEqual(before);
    expect(await shelved()).toEqual([]);
  });

  it("a name already in use, in any case, is a 409 that says why and writes nothing", async () => {
    const [shelvesBefore, booksBefore] = [await shelfRows(), await bookRows()];
    const done = await add(hand({ title: "The Gunslinger", author: "Stephen King" }), { kind: "new_shelf", name: "COSMERE" });
    expect(done.status).toBe(409);
    expect(done.body).toEqual({ reason: "taken", error: "You already have a shelf called Cosmere." });
    expect(await shelfRows()).toEqual(shelvesBefore);
    expect(await bookRows()).toEqual(booksBefore);
    expect(await shelved()).toEqual([]);
  });

  it("an empty or over-long name is a 400, writing nothing", async () => {
    const before = await shelfRows();
    for (const name of ["", "   ", "x".repeat(301), 7]) {
      expect((await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "new_shelf", name })).status).toBe(400);
    }
    expect(await shelfRows()).toEqual(before);
    expect(await shelved()).toEqual([]);
  });

  it("a name is stored as POST /api/shelves stores it: a dash stays a dash, and the same name is refused (schema review)", async () => {
    const done = await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "new_shelf", name: "Sci–Fi  Reads" });
    expect(done.status).toBe(200);
    expect((await shelfRows()).map((s) => s.name)).toContain("Sci–Fi Reads");
    const again = await add(hand({ title: "X", author: "Y" }), { kind: "new_shelf", name: "sci–fi reads" });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ reason: "taken", error: "You already have a shelf called Sci–Fi Reads." });
  });

  it("its undo is refused, changing nothing, once the new shelf has gained another book (schema review)", async () => {
    const done = await add({ use: "the-blade-itself-joe-abercrombie" }, NEW);
    await add(hand({ title: "Second", author: "Hand Author" }), { kind: "shelf", shelfId: "dark-tower" });
    const before = await shelved();
    expect(await undo(done.body)).toBe(409);
    expect((await shelfRows()).map((s) => s.id)).toContain("dark-tower");
    expect(await shelved()).toEqual(before);
  });

  it("an undo names the shelf the add made, never a new one; newShelf is a boolean", async () => {
    const done = await add({ use: "the-blade-itself-joe-abercrombie" }, NEW);
    const entry = done.body as Record<string, unknown>;
    expect(await undo({ ...entry, destination: NEW })).toBe(400);
    expect(await undo({ ...entry, newShelf: "yes" })).toBe(400);
    // Without newShelf the place goes and the shelf stays: the undo takes only what it is told the add wrote.
    expect(await undo({ ...entry, newShelf: undefined })).toBe(200);
    expect((await shelfRows()).map((s) => s.id)).toContain("dark-tower");
  });
});

describe("undo (AC-5)", () => {
  it("removes the shelf row and soft-deletes the book the add created", async () => {
    const done = await add({ hardcover: (await find("the way of kings")).hardcover[0] }, COSMERE);
    expect(await undo(done.body)).toBe(200);
    expect(await shelved()).toEqual([]);
    const [row] = (await bookRows()).filter((b) => b.id === "the-way-of-kings-brandon-sanderson");
    expect(row.removed).toBe(true);
  });

  it("removes the to_read status a Someday add wrote", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }));
    expect(await undo(done.body)).toBe(200);
    expect((await statuses()).map((s) => s.book_id)).toEqual(["the-blade-itself-joe-abercrombie"]);
    expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(true);
  });

  it("a reused book, and the status it already had, stay exactly as they were", async () => {
    // Reused onto a shelf: undo takes it off the shelf, and nothing else.
    const shelf = await add({ use: "the-blade-itself-joe-abercrombie" }, COSMERE);
    expect(shelf.body).toMatchObject({ reused: true, created: [], added: ["the-blade-itself-joe-abercrombie"] });
    const before = await bookRows();
    expect(await undo(shelf.body)).toBe(200);
    expect(await shelved()).toEqual([]);
    expect(await bookRows()).toEqual(before);
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);

    // Reused into Someday with a status of its own: nothing was written, so there is nothing to undo.
    const someday = await add({ use: "the-blade-itself-joe-abercrombie" });
    expect(someday.body).toMatchObject({ created: [], added: [] });
    expect(await undo(someday.body)).toBe(400);
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
  });

  it("refuses once the book has been read since, even when it is back to a bare To read (task 1.5)", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }));
    const { saveBookStatus } = await import("../src/db/book-status-writes");
    await saveBookStatus(USER, { bookId: "fresh-hand-author", status: "read", finish: { on: null, precision: "none" } });
    await saveBookStatus(USER, { bookId: "fresh-hand-author", status: "to_read" });
    expect(await undo(done.body)).toBe(409);
    expect(await sql`SELECT 1 FROM read_events WHERE book_id = 'fresh-hand-author'`).toHaveLength(1);
    expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
  });

  it("refuses, changing nothing, once the book has moved on", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }));
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'fresh-hand-author'`;
    expect(await undo(done.body)).toBe(409);
    expect(await statuses()).toContainEqual({ book_id: "fresh-hand-author", status: "reading" });
    expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);

    // Still to_read, but rated since: the row is the user's now, not the add's.
    const rated = await add(hand({ title: "Rated", author: "Hand Author" }));
    await sql`UPDATE book_status SET rating = 4 WHERE book_id = 'rated-hand-author'`;
    expect(await undo(rated.body)).toBe(409);
    expect(await sql`SELECT rating FROM book_status WHERE book_id = 'rated-hand-author'`).toEqual([{ rating: 4 }]);

    // A reused book planned since keeps its status.
    const reused = await add({ use: "the-blade-itself-joe-abercrombie" }, COSMERE);
    await sql`DELETE FROM book_status WHERE book_id = 'the-blade-itself-joe-abercrombie'`;
    const someday = await add({ use: "the-blade-itself-joe-abercrombie" });
    expect(someday.body).toMatchObject({ added: ["the-blade-itself-joe-abercrombie"], created: [] });
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'the-blade-itself-joe-abercrombie', '2027')`;
    expect(await undo(someday.body)).toBe(409);
    expect(await statuses()).toContainEqual({ book_id: "the-blade-itself-joe-abercrombie", status: "to_read" });
    expect(await undo(reused.body)).toBe(200);

    const onShelf = await add(hand({ title: "Shelved", author: "Hand Author" }), COSMERE);
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'shelved-hand-author', 'reading')`;
    expect(await undo(onShelf.body)).toBe(409);
    expect(await shelved()).toHaveLength(1);
  });

  it("refuses, keeping the book, once a Someday add's book is on a shelf", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }));
    await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('cosmere', 'fresh-hand-author', 1)`;
    expect(await undo(done.body)).toBe(409);
    expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
    expect(await shelved()).toEqual([{ shelf_id: "cosmere", book_id: "fresh-hand-author", ordinal: 1 }]);
  });

  it("refuses, changing nothing, once a shelf add's book is in the plan", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }), COSMERE);
    // The plan row alone: with a status too, the status check would refuse first and this one would go untested.
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'fresh-hand-author', '2027')`;
    expect(await undo(done.body)).toBe(409);
    expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
    expect(await shelved()).toHaveLength(1);
    expect(await sql`SELECT period FROM reading_plan WHERE book_id = 'fresh-hand-author'`).toEqual([{ period: "2027" }]);
  });
});

describe("a year or quarter (task 2.3, AC-5; the Check's Flip, R3-08)", () => {
  const plan = () => sql`SELECT book_id, period, ordinal FROM reading_plan WHERE user_id = ${USER} ORDER BY period, ordinal, book_id`;
  const Q1 = { kind: "period", period: "2027-Q1" };

  it("a new book into a quarter writes its to_read status and its plan row, at the quarter's end; undo takes both and closes up", async () => {
    const first = await add(hand({ title: "First", author: "Hand Author", words: 90000 }), Q1);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ destination: Q1, created: ["first-hand-author"], added: ["first-hand-author"],
      statused: ["first-hand-author"] });
    const second = await add(hand({ title: "Second", author: "Hand Author" }), Q1);
    expect(await plan()).toEqual([
      { book_id: "first-hand-author", period: "2027-Q1", ordinal: 1 },
      { book_id: "second-hand-author", period: "2027-Q1", ordinal: 2 },
    ]);
    expect(await statuses()).toContainEqual({ book_id: "first-hand-author", status: "to_read" });
    expect((await sql`SELECT level FROM to_read_level WHERE book_id = 'first-hand-author'`)[0].level).toBe("quarter");

    expect(await undo(first.body)).toBe(200);
    expect(await plan()).toEqual([{ book_id: "second-hand-author", period: "2027-Q1", ordinal: 1 }]);
    expect((await statuses()).map((s) => s.book_id)).not.toContain("first-hand-author");
    expect((await bookRows()).find((b) => b.id === "first-hand-author")!.removed).toBe(true);
    expect(second.status).toBe(200);
  });

  it("a library book with no status into a bare year: to_read and a 2027 row with no place", async () => {
    await sql`INSERT INTO books (id, title, author_id) VALUES ('red-seas', 'Red Seas', 'joe-abercrombie')`;
    const done = await add({ use: "red-seas" }, { kind: "period", period: "2027" });
    expect(done.body).toMatchObject({ created: [], added: ["red-seas"], statused: ["red-seas"] });
    expect(await plan()).toEqual([{ book_id: "red-seas", period: "2027", ordinal: null }]);
    expect(await statuses()).toContainEqual({ book_id: "red-seas", status: "to_read" });
    expect(await undo(done.body)).toBe(200);
    expect(await plan()).toEqual([]);
    expect((await statuses()).map((s) => s.book_id)).not.toContain("red-seas");
  });

  it("a book already read keeps its status and gets no plan row", async () => {
    const done = await add({ use: "the-blade-itself-joe-abercrombie" }, Q1);
    expect(done.body).toMatchObject({ added: [], statused: [], status: "read" });
    expect(await plan()).toEqual([]);
  });

  it("when the plan insert fails, the add writes no book_status row: one transaction", async () => {
    await sql`INSERT INTO books (id, title, author_id) VALUES ('red-seas', 'Red Seas', 'joe-abercrombie')`;
    const { addBook } = await import("../src/db/book-add-writes");
    // A period the reading_plan CHECK refuses, past the route's parser: the plan insert fails after the status is written.
    const failure = async (p: Promise<unknown>) => {
      const e = await p.then(() => null, (err) => err as { code?: string; cause?: { code?: string } });
      return e?.code ?? e?.cause?.code ?? null;
    };
    expect(await failure(addBook(USER, { use: "red-seas" }, { kind: "period", period: "2027-Q5" }))).toBe("23514");
    expect(await failure(addBook(USER, { hand: { title: "Fresh", author: "Hand Author", series: null, position: null, pages: null, words: null } },
      { kind: "period", period: "2027-Q5" })))
      .toBe("23514");
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
    expect(await plan()).toEqual([]);
    expect((await bookRows()).map((b) => b.id)).not.toContain("fresh-hand-author");
  });

  it("an undo refuses, changing nothing, once the book has moved to another period", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }), Q1);
    const { planMove } = await import("../src/db/plan-writes");
    await planMove(USER, "fresh-hand-author", "2027-Q1", "2028");
    expect(await undo(done.body)).toBe(409);
    expect(await plan()).toEqual([{ book_id: "fresh-hand-author", period: "2028", ordinal: null }]);
    expect(await statuses()).toContainEqual({ book_id: "fresh-hand-author", status: "to_read" });
  });
});

describe("adding a To read book that is already planned moves it (D-300)", () => {
  type Row = { book_id: string; period: string; ordinal: number | null; added_at: Date | null };
  const plan = () => sql<Row[]>`
    SELECT book_id, period, ordinal, added_at FROM reading_plan WHERE user_id = ${USER} ORDER BY period, ordinal, book_id`;
  const places = async () => (await plan()).map((r) => `${r.period}:${r.book_id}@${r.ordinal}`);
  const to = (period: string) => ({ kind: "period", period });
  const DECK = { kind: "on_deck" };
  const OLD = "2026-05-01T12:00:00.000Z";

  /** To read books, each at the places given, stamped long ago so a restored stamp can be told from a new one. */
  async function shelve(id: string, ...at: [string, number | null][]) {
    await sql`INSERT INTO books (id, title, author_id) VALUES (${id}, ${id}, 'joe-abercrombie')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
    for (const [period, ordinal] of at) {
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at) VALUES (${USER}, ${id}, ${period}, ${ordinal}, ${OLD})`;
    }
  }

  it("On deck, then 2028, then 2027 leaves it in 2027 alone; each undo puts back what its add replaced", async () => {
    await shelve("malice", ["on_deck", 1]);
    await shelve("ruin", ["on_deck", 2]);
    const start = await plan();

    const first = await add({ use: "malice" }, to("2028"));
    expect(first.body).toMatchObject({ added: ["malice"], statused: [],
      moved: [{ bookId: "malice", prior: [{ period: "on_deck", ordinal: 1, addedAt: expect.any(String) }] }] });
    expect(await places()).toEqual(["2028:malice@null", "on_deck:ruin@1"]);

    const second = await add({ use: "malice" }, to("2027"));
    expect(second.body.moved).toEqual([{ bookId: "malice", prior: [{ period: "2028", ordinal: null, addedAt: expect.any(String) }] }]);
    expect(await places()).toEqual(["2027:malice@null", "on_deck:ruin@1"]);
    expect((await sql`SELECT level, period FROM to_read_level WHERE book_id = 'malice'`)[0]).toMatchObject({ level: "year", period: "2027" });

    expect(await undo(second.body)).toBe(200);
    expect(await places()).toEqual(["2028:malice@null", "on_deck:ruin@1"]);
    expect(await undo(first.body)).toBe(200);
    expect(await plan()).toEqual(start);
  });

  it("a book left in several periods by older adds leaves every one of them, and its undo brings every one back", async () => {
    await shelve("malice", ["2028", null], ["2027-Q2", 1], ["on_deck", 1]);
    const start = await plan();
    const done = await add({ use: "malice" }, to("2027"));
    expect(await places()).toEqual(["2027:malice@null"]);
    expect(await undo(done.body)).toBe(200);
    expect(await plan()).toEqual(start);
  });

  it("several at once, from one quarter: the quarter closes up, and the undo restores its order and dates", async () => {
    for (const [i, id] of ["a", "b", "c", "d"].entries()) await shelve(id, ["2027-Q1", i + 1]);
    const start = await plan();
    for (const body of [
      { items: [{ line: 1, use: "b" }, { line: 2, use: "a" }, { line: 3, use: "d" }], destination: DECK },
      { picked: [{ use: "b" }, { use: "a" }, { use: "d" }], destination: DECK },
    ]) {
      const res = await bulk.POST(req("POST", body));
      expect(res.status).toBe(200);
      const done = await res.json();
      expect(await places()).toEqual(["2027-Q1:c@1", "on_deck:b@1", "on_deck:a@2", "on_deck:d@3"]);
      expect(await undo(done)).toBe(200);
      expect(await plan()).toEqual(start);
    }
  });

  it("one already in the chosen period is left as it is, and nothing is answered as moved", async () => {
    await shelve("malice", ["2027", null], ["2028", null]);
    const start = await plan();
    const done = await add({ use: "malice" }, to("2027"));
    expect(done.body).toMatchObject({ added: [] });
    expect(done.body).not.toHaveProperty("moved");
    expect(await plan()).toEqual(start);
  });

  it("Someday and a shelf leave its plan alone", async () => {
    await shelve("malice", ["2028", null]);
    const start = await plan();
    for (const destination of [{ kind: "someday" }, COSMERE]) {
      expect((await add({ use: "malice" }, destination)).body).not.toHaveProperty("moved");
      expect(await plan()).toEqual(start);
    }
  });

  it("a book being read keeps its plan row and gets no other", async () => {
    await shelve("malice", ["2028", null]);
    await sql`UPDATE book_status SET status = 'reading' WHERE book_id = 'malice'`;
    const start = await plan();
    expect((await add({ use: "malice" }, to("2027"))).body).toMatchObject({ added: [], status: "reading" });
    expect(await plan()).toEqual(start);
  });

  it("the undo refuses, changing nothing, once the book has moved on, is planned where it was, or isn't on your list", async () => {
    await shelve("malice", ["2028", null]);
    const { body } = await add({ use: "malice" }, to("2027"));
    const refuses = async () => {
      const before = [await plan(), await statuses()];
      expect(await undo(body)).toBe(409);
      expect([await plan(), await statuses()]).toEqual(before);
    };
    // Moved again since.
    await sql`UPDATE reading_plan SET period = '2029' WHERE book_id = 'malice'`;
    await refuses();
    // Back in the year it left, beside the add's own row.
    await sql`UPDATE reading_plan SET period = '2027' WHERE book_id = 'malice'`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'malice', '2028')`;
    await refuses();
    await sql`DELETE FROM reading_plan WHERE period = '2028'`;
    // Unlisted or Parked with its row still there: no undo puts either back in a plan.
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'malice'`;
    await refuses();
    await sql`UPDATE book_status SET status = 'parked', parked_on = '2026-11-01' WHERE book_id = 'malice'`;
    await refuses();
    await sql`UPDATE book_status SET status = 'to_read', parked_on = NULL WHERE book_id = 'malice'`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'malice'`;
    await refuses();
    await sql`UPDATE books SET deleted_at = NULL WHERE id = 'malice'`;
    expect(await undo(body)).toBe(200);
    expect(await places()).toEqual(["2028:malice@null"]);
  });

  it("a malformed moved is a 400, and one this add can't have written is refused, changing nothing", async () => {
    await shelve("malice", ["2028", null]);
    await shelve("ruin", ["2028", null]);
    const { body } = await add({ use: "malice" }, to("2027"));
    const start = await plan();
    const row = { period: "2028", ordinal: null };
    for (const moved of [
      "malice", [null], [{ bookId: "malice" }], [{ bookId: "", prior: [row] }], [{ bookId: "malice", prior: [] }],
      [{ bookId: "malice", prior: [{ period: "someday", ordinal: null }] }], [{ bookId: "malice", prior: [{ period: "2028", ordinal: 0 }] }],
      [{ bookId: "malice", prior: [{ ...row, addedAt: "yesterday" }] }],
    ]) expect(await undo({ ...body, moved })).toBe(400);
    for (const moved of [
      [{ bookId: "ruin", prior: [row] }], // not a book it placed
      [{ bookId: "malice", prior: [row] }, { bookId: "malice", prior: [{ period: "2029", ordinal: null }] }], // twice
      [{ bookId: "malice", prior: [{ period: "2027", ordinal: null }] }], // the add's own period
      [{ bookId: "malice", prior: [row, row] }], // one row twice
    ]) expect(await undo({ ...body, moved })).toBe(409);
    expect(await undo({ ...body, statused: ["malice"] })).toBe(409); // had no status, yet was planned
    expect(await undo({ ...body, destination: { kind: "someday" } })).toBe(409);
    expect(await plan()).toEqual(start);
  });
});

describe("Physical copy and Audiobook from Search and By hand (task 5.17b, TASK-122: AC-1, AC-2, AC-3)", () => {
  const owned = async () => (await sql<{ book_id: string; format: string }[]>`
    SELECT book_id, format FROM book_copies ORDER BY book_id, format`).map((r) => [r.book_id, r.format]);
  const plan = () => sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY book_id, period`;

  for (const format of ["physical", "audio"] as const) {
    const OWNED = { kind: "owned", format };

    it(`${format}: a library book with a status gets one row, its status and plan row as they were; Undo removes only the row`, async () => {
      await sql`INSERT INTO books (id, title, author_id) VALUES ('red-seas', 'Red Seas', 'joe-abercrombie')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'red-seas', 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'red-seas', '2027')`;
      const [statusBefore, planBefore] = [await statuses(), await plan()];

      const done = await add({ use: "red-seas" }, OWNED);
      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({
        ok: true, reused: true, status: "to_read", destination: OWNED, created: [], added: ["red-seas"], statused: [],
      });
      expect(await owned()).toEqual([["red-seas", format]]);
      expect(await statuses()).toEqual(statusBefore);
      expect(await plan()).toEqual(planBefore);

      expect(await undo(done.body)).toBe(200);
      expect(await owned()).toEqual([]);
      expect(await statuses()).toEqual(statusBefore);
      expect(await plan()).toEqual(planBefore);
      expect((await bookRows()).find((b) => b.id === "red-seas")!.removed).toBe(false);
    });

    it(`${format}: a Hardcover result the library lacks is created Unlisted with its row; Undo removes both and the book`, async () => {
      const wok = (await find("the way of kings")).hardcover[0];
      const done = await add({ hardcover: wok }, OWNED);
      const id = "the-way-of-kings-brandon-sanderson";
      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({ ok: true, reused: false, created: [id], added: [id], statused: [id] });
      expect((await bookRows()).filter((b) => b.id === id)).toEqual([expect.objectContaining({ hardcover_id: 386446, removed: false })]);
      expect(await statuses()).toContainEqual({ book_id: id, status: "unlisted" });
      expect(await owned()).toEqual([[id, format]]);
      expect(await plan()).toEqual([]);

      expect(await undo(done.body)).toBe(200);
      expect(await owned()).toEqual([]);
      expect((await statuses()).map((s) => s.book_id)).not.toContain(id);
      expect((await bookRows()).find((b) => b.id === id)!.removed).toBe(true);
    });

    it(`${format}: a typed book the library lacks is created Unlisted with its row; Undo removes both and the book`, async () => {
      const done = await add(hand({ title: "Fresh", author: "Hand Author", pages: 300 }), OWNED);
      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({ ok: true, reused: false, created: ["fresh-hand-author"], added: ["fresh-hand-author"],
        statused: ["fresh-hand-author"] });
      expect(await statuses()).toContainEqual({ book_id: "fresh-hand-author", status: "unlisted" });
      expect(await owned()).toEqual([["fresh-hand-author", format]]);
      expect(await plan()).toEqual([]);

      expect(await undo(done.body)).toBe(200);
      expect(await owned()).toEqual([]);
      expect((await statuses()).map((s) => s.book_id)).not.toContain("fresh-hand-author");
      expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(true);
    });
  }

  it("a library book that already had the row: the add writes nothing and its undo deletes nothing; the other format still writes", async () => {
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('the-blade-itself-joe-abercrombie', 'physical')`;
    const again = await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "owned", format: "physical" });
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ ok: true, reused: true, status: "read", created: [], added: [], statused: [] });
    expect(await owned()).toEqual([["the-blade-itself-joe-abercrombie", "physical"]]);
    // Nothing was written, so there is nothing to undo (as a Someday add to a book with a status).
    expect(await undo(again.body)).toBe(400);
    expect(await owned()).toEqual([["the-blade-itself-joe-abercrombie", "physical"]]);

    const audio = await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "owned", format: "audio" });
    expect(audio.body).toMatchObject({ created: [], added: ["the-blade-itself-joe-abercrombie"] });
    expect(await undo(audio.body)).toBe(200);
    // The row the book had before stays.
    expect(await owned()).toEqual([["the-blade-itself-joe-abercrombie", "physical"]]);
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
  });

  it("addBook no longer refuses an owned destination: its message is gone from the source (AC-3)", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(process.cwd(), "src");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(readFileSync(join(root, f), "utf8"), f).not.toContain("an owned format is a paste's destination only");
  });
});

describe("Want on paper and Want the audiobook from Search and By hand (task 5.54, TASK-283: AC-1, AC-3)", () => {
  const copies = async () => (await sql<{ book_id: string; format: string; name: string | null; state: string }[]>`
    SELECT book_id, format, name, state FROM book_copies ORDER BY book_id, format, name NULLS FIRST`)
    .map((r) => [r.book_id, r.format, r.name, r.state]);
  const plan = () => sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY book_id, period`;
  const book = (id: string) => sql`INSERT INTO books (id, title, author_id) VALUES (${id}, ${id}, 'joe-abercrombie')`;

  for (const [format, name] of [["physical", "Want on paper"], ["audio", "Want the audiobook"]] as const) {
    const WANT = { kind: "want", format };

    it(`${name}: a Hardcover result creates one book with no status and one wanted copy; Undo removes both`, async () => {
      const wok = (await find("the way of kings")).hardcover[0];
      const done = await add({ hardcover: wok }, WANT);
      const id = "the-way-of-kings-brandon-sanderson";
      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({ ok: true, reused: false, destination: WANT, created: [id], added: [id], statused: [] });
      expect(done.body.got).toBeUndefined();
      expect((await bookRows()).filter((b) => b.id === id)).toEqual([expect.objectContaining({ hardcover_id: 386446, removed: false })]);
      expect((await statuses()).map((r) => r.book_id)).not.toContain(id);
      expect(await copies()).toEqual([[id, format, null, "want"]]);
      expect(await plan()).toEqual([]);

      expect(await undo(done.body)).toBe(200);
      expect(await copies()).toEqual([]);
      expect((await bookRows()).find((b) => b.id === id)!.removed).toBe(true);
      expect((await statuses()).map((r) => r.book_id)).not.toContain(id);
    });

    it(`${name}: a typed book gets no status either, and Undo removes the book too`, async () => {
      const done = await add(hand({ title: "Fresh", author: "Hand Author" }), WANT);
      expect(done.body).toMatchObject({ created: ["fresh-hand-author"], added: ["fresh-hand-author"], statused: [] });
      expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
      expect(await copies()).toEqual([["fresh-hand-author", format, null, "want"]]);
      expect(await undo(done.body)).toBe(200);
      expect(await copies()).toEqual([]);
      expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(true);
    });

    it(`${name}: a book with a status gets a wanted copy and no status or plan row changes (AC-3); Undo removes only the copy`, async () => {
      await book("red-seas");
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'red-seas', 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, 'red-seas', '2027')`;
      const before = [await statuses(), await plan()];
      const done = await add({ use: "red-seas" }, WANT);
      expect(done.body).toMatchObject({ reused: true, status: "to_read", created: [], added: ["red-seas"], statused: [] });
      expect(await copies()).toEqual([["red-seas", format, null, "want"]]);
      expect([await statuses(), await plan()]).toEqual(before);
      expect(await undo(done.body)).toBe(200);
      expect(await copies()).toEqual([]);
      expect([await statuses(), await plan()]).toEqual(before);
      expect((await bookRows()).find((b) => b.id === "red-seas")!.removed).toBe(false);
    });
  }

  it("a book that wants or owns the format already: the add writes nothing and says which it found", async () => {
    await book("red-seas");
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('red-seas', 'audio', 'Full cast', 'want')`;
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('the-blade-itself-joe-abercrombie', 'audio')`;
    // Any wanted copy of the format counts, named or not (the owner's answer 3).
    const wanted = await add({ use: "red-seas" }, { kind: "want", format: "audio" });
    expect(wanted.body).toMatchObject({ ok: true, created: [], added: [], statused: [], has: "want" });
    const owns = await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "want", format: "audio" });
    expect(owns.body).toMatchObject({ created: [], added: [], has: "own" });
    expect(await copies()).toEqual([
      ["red-seas", "audio", "Full cast", "want"], ["the-blade-itself-joe-abercrombie", "audio", null, "own"]]);
    // Nothing was written, so there is nothing to undo.
    expect(await undo(wanted.body)).toBe(400);
    // The other format is still free: it writes one, with no status change.
    const paper = await add({ use: "the-blade-itself-joe-abercrombie" }, { kind: "want", format: "physical" });
    expect(paper.body).toMatchObject({ added: ["the-blade-itself-joe-abercrombie"] });
    expect(paper.body.has).toBeUndefined();
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
  });

  it("an undo refuses, changing nothing, once the created book has a status or another copy", async () => {
    for (const since of [
      () => sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'fresh-hand-author', 'to_read')`,
      () => sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'fresh-hand-author', 'unlisted')`,
      () => sql`INSERT INTO book_copies (book_id, format) VALUES ('fresh-hand-author', 'audio')`,
      () => sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('fresh-hand-author', 'audio', 'Full cast', 'want')`,
    ]) {
      await sql`TRUNCATE book_copies, book_status RESTART IDENTITY CASCADE`;
      await sql`DELETE FROM books WHERE id = 'fresh-hand-author'`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'the-blade-itself-joe-abercrombie', 'read')`;
      const done = await add(hand({ title: "Fresh", author: "Hand Author" }), { kind: "want", format: "physical" });
      await since();
      const before = [await copies(), await statuses()];
      expect(await undo(done.body)).toBe(409);
      expect([await copies(), await statuses()]).toEqual(before);
      expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
    }
  });

  it("an undo refuses a want entry that carries a status or a got, and a forged format", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }), { kind: "want", format: "physical" });
    expect(await undo({ ...done.body, statused: ["fresh-hand-author"] })).toBe(409);
    expect(await undo({ ...done.body, got: [{ bookId: "fresh-hand-author", unlisted: false }] })).toBe(409);
    // A copy of the other format, or an owned one, is not what this add wrote.
    expect(await undo({ ...done.body, destination: { kind: "want", format: "audio" } })).toBe(409);
    expect(await undo({ ...done.body, destination: { kind: "owned", format: "physical" }, statused: ["fresh-hand-author"] })).toBe(409);
    expect(await copies()).toEqual([["fresh-hand-author", "physical", null, "want"]]);
    expect(await undo(done.body)).toBe(200);
  });

  it("the want destination is a 400 where the route doesn't know the format", async () => {
    const res = await books.POST(req("POST", { item: { use: "the-blade-itself-joe-abercrombie" }, destination: { kind: "want", format: "ebook" } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("{ kind: 'want', format: 'physical' or 'audio' }");
  });
});

describe("an add to a format you own uses up a copy you wanted (task 5.54, TASK-283, D-260)", () => {
  const copies = async () => (await sql<{ book_id: string; format: string; name: string | null; state: string }[]>`
    SELECT book_id, format, name, state FROM book_copies ORDER BY book_id, format, name NULLS FIRST`)
    .map((r) => [r.book_id, r.format, r.name, r.state]);
  const BOOK = "red-seas";
  const OWN = { kind: "owned", format: "audio" };
  const wantIt = async (name: string | null = null) => {
    await sql`INSERT INTO books (id, title, author_id) VALUES (${BOOK}, 'Red Seas', 'joe-abercrombie') ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES (${BOOK}, 'audio', ${name}, 'want')`;
  };

  it("a book with no status: the wanted copy becomes the owned one, the book Unlisted, and Undo wants it again with no status", async () => {
    await wantIt();
    const [{ id }] = await sql<{ id: number }[]>`SELECT id FROM book_copies WHERE book_id = ${BOOK}`;
    const done = await add({ use: BOOK }, OWN);
    expect(done.body).toMatchObject({ created: [], added: [BOOK], statused: [], got: [{ bookId: BOOK, unlisted: true }] });
    // One row, the same one: no second copy beside it.
    expect(await copies()).toEqual([[BOOK, "audio", null, "own"]]);
    expect(await sql`SELECT id FROM book_copies WHERE book_id = ${BOOK}`).toEqual([{ id }]);
    expect(await statuses()).toContainEqual({ book_id: BOOK, status: "unlisted" });

    expect(await undo(done.body)).toBe(200);
    expect(await copies()).toEqual([[BOOK, "audio", null, "want"]]);
    expect(await sql`SELECT id FROM book_copies WHERE book_id = ${BOOK}`).toEqual([{ id }]);
    expect((await statuses()).map((r) => r.book_id)).not.toContain(BOOK);
  });

  it("a book with a status keeps it: got says it gave none, and Undo leaves the status", async () => {
    await wantIt();
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${BOOK}, 'to_read')`;
    const done = await add({ use: BOOK }, OWN);
    expect(done.body.got).toEqual([{ bookId: BOOK, unlisted: false }]);
    expect(await undo(done.body)).toBe(200);
    expect(await copies()).toEqual([[BOOK, "audio", null, "want"]]);
    expect(await statuses()).toContainEqual({ book_id: BOOK, status: "to_read" });
  });

  it("a named wanted copy stays wanted: the add writes its own unnamed one, and Undo deletes it", async () => {
    await wantIt("Full cast");
    const done = await add({ use: BOOK }, OWN);
    expect(done.body.got).toBeUndefined();
    expect(await copies()).toEqual([[BOOK, "audio", null, "own"], [BOOK, "audio", "Full cast", "want"]]);
    expect(await undo(done.body)).toBe(200);
    expect(await copies()).toEqual([[BOOK, "audio", "Full cast", "want"]]);
  });

  it("Undo refuses, changing nothing, once the status started, has a place, moved on or the copy was named", async () => {
    for (const since of [
      () => sql`UPDATE book_status SET status = 'listening', started_on = '2026-12-01', started_on_precision = 'exact' WHERE book_id = ${BOOK}`,
      () => sql`UPDATE book_status SET position_percent = 40 WHERE book_id = ${BOOK}`,
      () => sql`UPDATE book_status SET rating = 4 WHERE book_id = ${BOOK}`,
      () => sql`UPDATE book_copies SET name = 'Jim Dale' WHERE book_id = ${BOOK}`,
      () => sql`INSERT INTO book_copies (book_id, format, name) VALUES (${BOOK}, 'audio', 'Full cast')`,
    ]) {
      await sql`TRUNCATE book_copies, book_status RESTART IDENTITY CASCADE`;
      await sql`DELETE FROM books WHERE id = ${BOOK}`;
      await wantIt();
      const done = await add({ use: BOOK }, OWN);
      await since();
      const before = [await copies(), await sql`SELECT * FROM book_status`];
      expect(await undo(done.body)).toBe(409);
      expect([await copies(), await sql`SELECT * FROM book_status`]).toEqual(before);
    }
  });

  it("a got that isn't in added, or names a created book, is refused", async () => {
    await wantIt();
    const done = await add({ use: BOOK }, OWN);
    expect(await undo({ ...done.body, got: [{ bookId: "the-blade-itself-joe-abercrombie", unlisted: false }] })).toBe(409);
    expect(await undo({ ...done.body, got: [{ bookId: BOOK, unlisted: true }, { bookId: BOOK, unlisted: true }] })).toBe(409);
    expect(await copies()).toEqual([[BOOK, "audio", null, "own"]]);
    expect(await undo(done.body)).toBe(200);
  });
});

describe("an add's undo to Someday, a plan period or a shelf refuses once its book has a copy (task 5.54, TASK-283, answer 1)", () => {
  const destinations: [string, unknown][] = [
    ["Someday", undefined], ["On deck", { kind: "on_deck" }], ["a quarter", { kind: "period", period: "2027-Q2" }], ["a shelf", COSMERE],
  ];
  for (const [name, destination] of destinations) {
    for (const [what, since] of [
      ["an owned copy", "INSERT INTO book_copies (book_id, format) VALUES ('fresh-hand-author', 'physical')"],
      ["a wanted copy", "INSERT INTO book_copies (book_id, format, state) VALUES ('fresh-hand-author', 'audio', 'want')"],
    ] as const) {
      it(`${name}: answers 409 and removes nothing once the created book has ${what}`, async () => {
        const done = await add(hand({ title: "Fresh", author: "Hand Author" }), destination);
        expect(done.status).toBe(200);
        await sql.unsafe(since);
        const before = [await bookRows(), await statuses(), await shelved()];
        expect(await undo(done.body)).toBe(409);
        expect([await bookRows(), await statuses(), await shelved()]).toEqual(before);
        expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
        expect(await sql`SELECT count(*)::int AS n FROM book_copies`).toEqual([{ n: 1 }]);
      });
    }
  }
});

describe("an add's undo refuses a book the Calibre sync linked since (task 5.17b, TASK-122: AC-5)", () => {
  const plan = () => sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY book_id, period`;
  const destinations: [string, unknown][] = [
    ["Someday", undefined], ["On deck", { kind: "on_deck" }], ["a quarter", { kind: "period", period: "2027-Q2" }], ["a shelf", COSMERE],
  ];
  for (const [name, destination] of destinations) {
    it(`${name}: answers 409 and changes nothing once the created book has a calibre_id`, async () => {
      const done = await add(hand({ title: "Fresh", author: "Hand Author" }), destination);
      expect(done.status).toBe(200);
      expect(done.body.created).toEqual(["fresh-hand-author"]);
      await sql`UPDATE books SET calibre_id = 4242 WHERE id = 'fresh-hand-author'`;
      const before = [await bookRows(), await statuses(), await plan(), await shelved()];

      const res = await books.DELETE(req("DELETE", done.body));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "Couldn't undo. Something has changed since." });
      expect([await bookRows(), await statuses(), await plan(), await shelved()]).toEqual(before);
      expect((await bookRows()).find((b) => b.id === "fresh-hand-author")!.removed).toBe(false);
      expect(await sql`SELECT calibre_id FROM books WHERE id = 'fresh-hand-author'`).toEqual([{ calibre_id: 4242 }]);
    });
  }
});

describe("undo names only what an add wrote", () => {
  it("refuses a created book the add didn't also place, changing nothing", async () => {
    const done = await add(hand({ title: "Fresh", author: "Hand Author" }));
    const forged = { ...done.body, created: [...done.body.created, "the-blade-itself-joe-abercrombie"] };
    expect(await undo(forged)).toBe(409);
    expect((await bookRows()).filter((b) => b.removed)).toEqual([]);
    expect(await statuses()).toContainEqual({ book_id: "fresh-hand-author", status: "to_read" });
  });
});

describe("Paste a list (task 1.4's, through 1.4c)", () => {
  async function paste(items: unknown[], destination?: unknown) {
    const res = await bulk.POST(req("POST", { items, destination }));
    return { status: res.status, body: await res.json() };
  }

  it("goes to the shelf Add to names", async () => {
    const done = await paste([{ title: "Mistborn", author: "Brandon Sanderson", series: null, position: null },
      { use: "the-blade-itself-joe-abercrombie" }], COSMERE);
    expect(done.status).toBe(200);
    // In paste order.
    expect((await shelved()).map((s) => [s.book_id, s.ordinal])).toEqual([
      ["mistborn-brandon-sanderson", 1], ["the-blade-itself-joe-abercrombie", 2]]);
    // A shelf paste writes no status.
    expect((await statuses()).map((s) => s.book_id)).toEqual(["the-blade-itself-joe-abercrombie"]);
  });

  it("its undo removes the statuses it wrote and the books it created, and keeps a status that was there", async () => {
    const done = await paste([{ title: "Mistborn", author: "Brandon Sanderson", series: null, position: null },
      { use: "the-blade-itself-joe-abercrombie" }]);
    expect(done.body).toMatchObject({ created: ["mistborn-brandon-sanderson"], added: ["mistborn-brandon-sanderson"] });
    expect(await undo(done.body)).toBe(200);
    expect(await statuses()).toEqual([{ book_id: "the-blade-itself-joe-abercrombie", status: "read" }]);
    expect((await bookRows()).find((b) => b.id === "mistborn-brandon-sanderson")!.removed).toBe(true);
  });
});

describe("Coming out (task 5.7, TASK-100)", () => {
  /** The page's Eastern day, pinned: next month is December. */
  const TODAY = "2026-11-17";
  const releaseRows = () => sql`SELECT book_id, release_date FROM releases ORDER BY book_id`;
  const wanted = async () => (await import("../src/db/shared-queries")).wantedReleases(USER, TODAY);
  const comingOut = (date: string | null, source = "hand") => ({ kind: "release", date, ...(date !== null && { source }) });
  const sources = async () => (await sql`SELECT release_date, source, was_date, moved_on FROM releases`).map((r) => ({ ...r }));

  it("by hand with a date next month writes one books row, one releases row and no status; listed under that month; Undo removes both (AC-2)", async () => {
    const before = (await bookRows()).length;
    const done = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"));
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({
      destination: comingOut("2026-12-06"), created: ["wind-and-truth-brandon-sanderson"],
      added: ["wind-and-truth-brandon-sanderson"], statused: [],
    });
    expect((await bookRows()).length).toBe(before + 1);
    expect(await releaseRows()).toEqual([{ book_id: "wind-and-truth-brandon-sanderson", release_date: "2026-12-06" }]);
    expect(await sql`SELECT 1 FROM book_status WHERE book_id = 'wind-and-truth-brandon-sanderson'`).toHaveLength(0);
    expect((await wanted()).map((r) => [r.id, r.grp])).toEqual([["wind-and-truth-brandon-sanderson", "2026-12"]]);

    expect(await undo(done.body)).toBe(200);
    expect(await releaseRows()).toEqual([]);
    expect((await bookRows()).find((b) => b.id === "wind-and-truth-brandon-sanderson")!.removed).toBe(true);
    expect(await wanted()).toEqual([]);
  });

  it("with no date yet writes a NULL release_date, listed under No date yet (AC-3)", async () => {
    const done = await add(hand({ title: "Doors of Stone", author: "Patrick Rothfuss" }), comingOut(null));
    expect(done.status).toBe(200);
    expect(await releaseRows()).toEqual([{ book_id: "doors-of-stone-patrick-rothfuss", release_date: null }]);
    expect((await wanted()).map((r) => [r.id, r.grp])).toEqual([["doors-of-stone-patrick-rothfuss", "none"]]);
    expect(await undo(done.body)).toBe(200);
    expect(await releaseRows()).toEqual([]);
  });

  const DATED = { hardcover: { hardcoverId: 7001, title: "The Glass Tide", authors: ["Ada Marsh"], year: 2027, pages: 300, coverUrl: null } };

  it("5.57: a result dated 2027-05-04 is written with source hardcover, and Undo takes the row and the book (AC-1, AC-5)", async () => {
    const done = await add(DATED, comingOut("2027-05-04", "hardcover"));
    expect(done.status).toBe(200);
    expect(done.body.destination).toEqual({ kind: "release", date: "2027-05-04", source: "hardcover" });
    expect(await sources()).toEqual([{ release_date: "2027-05-04", source: "hardcover", was_date: null, moved_on: null }]);
    expect(await undo(done.body)).toBe(200);
    expect(await sources()).toEqual([]);
    expect((await bookRows()).find((b) => b.id === "the-glass-tide-ada-marsh")!.removed).toBe(true);
  });

  it("5.57: a date typed over it is written with source hand; no date yet has no source (AC-1)", async () => {
    await add(DATED, comingOut("2027-05-09"));
    expect(await sources()).toEqual([{ release_date: "2027-05-09", source: "hand", was_date: null, moved_on: null }]);
    await sql`DELETE FROM releases`;
    await add(hand({ title: "Doors of Stone", author: "Patrick Rothfuss" }), comingOut(null));
    expect(await sources()).toEqual([{ release_date: null, source: null, was_date: null, moved_on: null }]);
  });

  it("5.57: no date and no choice, a date with no source, and a source with no date are 400s that write nothing (AC-1)", async () => {
    const before = await bookRows();
    for (const destination of [
      { kind: "release" }, { kind: "release", source: "hardcover" }, { kind: "release", date: "2027-05-04" },
      { kind: "release", date: "2027-05-04", source: "calibre" }, { kind: "release", date: "2027-05-04", source: null },
      { kind: "release", date: null, source: "hardcover" },
    ]) {
      expect((await add(DATED, destination)).status, JSON.stringify(destination)).toBe(400);
    }
    expect(await sources()).toEqual([]);
    expect(await bookRows()).toEqual(before);
  });

  it("5.57: Undo is refused when the same date has another source since", async () => {
    const done = await add(DATED, comingOut("2027-05-04", "hardcover"));
    await sql`UPDATE releases SET source = 'hand'`;
    expect(await undo(done.body)).toBe(409);
    expect(await sources()).toMatchObject([{ release_date: "2027-05-04", source: "hand" }]);
  });

  it("a reused book with no status gets the row, and its undo removes only that row", async () => {
    await sql`INSERT INTO books (id, title, author_id) VALUES ('before-they-are-hanged', 'Before They Are Hanged', 'joe-abercrombie')`;
    const done = await add({ use: "before-they-are-hanged" }, comingOut("2026-11-01"));
    expect(done.body).toMatchObject({ reused: true, created: [], added: ["before-they-are-hanged"] });
    expect((await wanted()).map((r) => [r.id, r.grp])).toEqual([["before-they-are-hanged", "out"]]);
    expect(await undo(done.body)).toBe(200);
    expect(await releaseRows()).toEqual([]);
    expect((await bookRows()).find((b) => b.id === "before-they-are-hanged")!.removed).toBe(false);
  });

  it("a reused book that has a status writes nothing (owner, Q1); one that has a release keeps its date (Q2)", async () => {
    const read = await add({ use: "the-blade-itself-joe-abercrombie" }, comingOut("2026-12-06"));
    expect(read.body).toMatchObject({ reused: true, status: "read", created: [], added: [] });
    expect(await releaseRows()).toEqual([]);

    await sql`INSERT INTO books (id, title, author_id) VALUES ('before-they-are-hanged', 'Before They Are Hanged', 'joe-abercrombie')`;
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('before-they-are-hanged', '2027-03-01')`;
    const again = await add({ use: "before-they-are-hanged" }, comingOut("2026-12-06"));
    expect(again.body).toMatchObject({ reused: true, status: null, created: [], added: [] });
    expect(await releaseRows()).toEqual([{ book_id: "before-they-are-hanged", release_date: "2027-03-01" }]);
  });

  it("Undo is refused, changing nothing, once Got it has given the book a status", async () => {
    const done = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"));
    const { saveBookStatus } = await import("../src/db/book-status-writes");
    await saveBookStatus(USER, { bookId: "wind-and-truth-brandon-sanderson", status: "to_read" });
    expect(await undo(done.body)).toBe(409);
    expect(await releaseRows()).toEqual([{ book_id: "wind-and-truth-brandon-sanderson", release_date: "2026-12-06" }]);
    expect((await bookRows()).find((b) => b.id === "wind-and-truth-brandon-sanderson")!.removed).toBe(false);
  });

  it("Undo waits for a Got it in flight, then refuses: the book stays, with its status and its release", async () => {
    const done = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"));
    const id = "wind-and-truth-brandon-sanderson";
    let undone: Promise<number> | null = null;
    // A status write as saveBookStatus makes it (lockBook: the book FOR NO KEY UPDATE, no add lock), held open
    // while the undo starts: the undo has to wait for it, and then see what it wrote.
    await sql.begin(async (tx) => {
      await tx`SELECT id FROM books WHERE id = ${id} AND deleted_at IS NULL FOR NO KEY UPDATE`;
      undone = undo(done.body);
      await new Promise((r) => setTimeout(r, 300));
      await tx`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
    });
    expect(await undone).toBe(409);
    expect(await releaseRows()).toEqual([{ book_id: id, release_date: "2026-12-06" }]);
    expect((await bookRows()).find((b) => b.id === id)!.removed).toBe(false);
  });

  it("Undo is refused once Calibre has linked the book it made (task 4.4's sync would skip it for good)", async () => {
    const done = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"));
    await sql`UPDATE books SET calibre_id = 4242 WHERE id = 'wind-and-truth-brandon-sanderson'`;
    expect(await undo(done.body)).toBe(409);
    expect(await releaseRows()).toEqual([{ book_id: "wind-and-truth-brandon-sanderson", release_date: "2026-12-06" }]);
    expect((await bookRows()).find((b) => b.id === "wind-and-truth-brandon-sanderson")!.removed).toBe(false);
  });

  it("Undo is refused when the release row isn't the one it wrote", async () => {
    const done = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"));
    await sql`UPDATE releases SET release_date = '2027-01-10' WHERE book_id = 'wind-and-truth-brandon-sanderson'`;
    expect(await undo(done.body)).toBe(409);
    expect(await releaseRows()).toEqual([{ book_id: "wind-and-truth-brandon-sanderson", release_date: "2027-01-10" }]);
  });

  it("a date that isn't a real calendar day is refused, writing nothing", async () => {
    for (const date of ["2026-02-30", "2026-13-01", "12/06/2026", "2026-12-6", "", 20261206]) {
      const res = await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut(date as string));
      expect(res.status, String(date)).toBe(400);
    }
    expect(await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), { kind: "release" })).toMatchObject({ status: 400 });
    expect(await releaseRows()).toEqual([]);
    expect((await bookRows()).map((b) => b.id)).toEqual(["the-blade-itself-joe-abercrombie"]);
    // A leap day is a real one.
    expect((await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2028-02-29"))).status).toBe(200);
    expect(await releaseRows()).toEqual([{ book_id: "wind-and-truth-brandon-sanderson", release_date: "2028-02-29" }]);
  });

  it("Paste a list doesn't offer it: the bulk add refuses the destination (owner, Q3)", async () => {
    const res = await bulk.POST(req("POST", {
      items: [{ title: "Wind and Truth", author: "Brandon Sanderson", series: null, position: null }],
      destination: comingOut("2026-12-06"),
    }));
    expect(res.status).toBe(400);
    expect(await releaseRows()).toEqual([]);
    // The same book and destination one at a time, as Search and By hand send it, is taken.
    expect((await add(hand({ title: "Wind and Truth", author: "Brandon Sanderson" }), comingOut("2026-12-06"))).status).toBe(200);
  });
});

describe("metadata pending wherever the row appears (AC-4)", () => {
  /** One row's HTML from a server render, found by its title. */
  const rowOf = (html: string, split: string, title: string) => {
    const found = html.split(split).slice(1).find((r) => r.includes(`>${title}<`));
    if (!found) throw new Error(`no row for ${title}`);
    return found;
  };

  it("on the master list, a by-hand book has the dashed cover and the line; a Hardcover one has its cover box, the image itself arriving on the client (task 4.3)", async () => {
    await add(hand({ title: "A Small Book of Something", author: "New Author" }));
    await add({ hardcover: (await find("the way of kings")).hardcover[0] });
    const Books = (await import("../src/app/books/list/page")).default;
    const { UndoProvider } = await import("../src/components/Undo");
    // The layout's UndoProvider: each row's status control pushes its undo there (task 1.5).
    const html = renderToStaticMarkup(createElement(UndoProvider, null,
      await Books({ searchParams: Promise.resolve({}) })));
    const thin = rowOf(html, 'class="row book-row"', "A Small Book of Something");
    expect(thin).toContain('data-enrich="pending"');
    expect(thin).toContain(">metadata pending<");
    const full = rowOf(html, 'class="row book-row"', "The Way of Kings");
    expect(full).not.toContain("data-enrich");
    // The server HTML is the placeholder: CoverImage draws the <img> after hydration, only when covers are allowed.
    expect(full).not.toContain("<img");
    expect(full).toMatch(/class="cv rcv none"/);
  });

  it("in your library's search answers, a book with no external record is pending", async () => {
    await add(hand({ title: "A Small Book of Something", author: "New Author" }));
    const answer = await find("small book");
    expect(answer.library.map((b) => [b.title, b.pending])).toEqual([["A Small Book of Something", true]]);
  });

  it("on a run's spine, an issue with no Metron record (as Add issues creates it) is pending", async () => {
    await sql`INSERT INTO runs (id, title) VALUES ('thor', 'Thor')`;
    await sql`INSERT INTO issues (id, label, metron_id) VALUES ('thor-1966-337', 'Thor (1966) #337', 14525),
                                                         ('thor-1966-338', 'Thor (1966) #338', NULL)`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('thor', 1, 'thor-1966-337'), ('thor', 2, 'thor-1966-338')`;
    const { runDetail } = await import("../src/db/comics-queries");
    const RunSpine = (await import("../src/components/IssueRow")).default;
    const { UndoProvider } = await import("../src/components/Undo");
    const detail = (await runDetail(USER, "thor"))!;
    const html = renderToStaticMarkup(createElement(UndoProvider, null,
      createElement(RunSpine, { runId: "thor", title: "Thor", issues: detail.issues })));
    const thin = rowOf(html, '<div class="iss"', "Thor (1966) #338");
    expect(thin).toContain('data-enrich="pending"');
    expect(thin).toContain(">metadata pending<");
    expect(rowOf(html, '<div class="iss"', "Thor (1966) #337")).not.toContain("data-enrich");
  });
});

describe("a Hardcover result under your own title or author (task 5.56, TASK-289)", () => {
  const MINE = "Kings, Mostly";
  const named = () => sql`
    SELECT b.title, a.name AS author, b.title_by_hand, b.author_by_hand, b.hardcover_id, b.cover_url, b.page_count,
           s.source, s.title AS their_title, s.author AS their_author
    FROM books b JOIN authors a ON a.id = b.author_id LEFT JOIN book_source_names s ON s.book_id = b.id
    WHERE b.hardcover_id = 386446`;
  const wok = async () => (await find("the way of kings")).hardcover[0];
  const YOURS = {
    title: MINE, author: "Brandon Sanderson", title_by_hand: true, author_by_hand: false, hardcover_id: 386446, cover_url: COVER,
    page_count: 1007, source: "hardcover", their_title: "The Way of Kings", their_author: "Brandon Sanderson",
  };

  it("the add saves your title with Hardcover's id, cover and pages, and Hardcover's name beside it (AC-1)", async () => {
    const done = await add({ hardcover: { ...await wok(), title: MINE, hardcoverTitle: "The Way of Kings" } });
    expect(done.body).toMatchObject({ ok: true, reused: false, title: MINE });
    expect([...await named()]).toEqual([YOURS]);
  });

  it("an add of several saves both names too (AC-1)", async () => {
    const res = await bulk.POST(req("POST", {
      picked: [{ hardcover: { ...await wok(), title: MINE, hardcoverTitle: "The Way of Kings" } }], destination: { kind: "someday" },
    }));
    expect(res.status).toBe(200);
    expect([...await named()]).toEqual([YOURS]);
  });

  it("names sent equal to Hardcover's record nothing as yours", async () => {
    await add({ hardcover: { ...await wok(), hardcoverTitle: "The Way of Kings", hardcoverAuthor: "Brandon Sanderson" } });
    expect([...await named()]).toEqual([{ ...YOURS, title: "The Way of Kings", title_by_hand: false, source: null, their_title: null, their_author: null }]);
  });

  it("a Hardcover name that is no name is refused, writing nothing", async () => {
    for (const bad of [{ hardcoverTitle: " " }, { hardcoverAuthor: 4 }, { hardcoverTitle: "x".repeat(301) }]) {
      expect((await add({ hardcover: { ...await wok(), title: MINE, ...bad } })).status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    }
    expect([...await named()]).toEqual([]);
  });

  const asked = async (body: unknown) => {
    const res = await match.POST(req("POST", body));
    return { status: res.status, body: await res.json() };
  };

  it("a title and author you typed that are a book you have: match names it, and the add reuses it (AC-2)", async () => {
    const mine = { id: "the-blade-itself-joe-abercrombie", title: "The Blade Itself" };
    expect(await asked({ title: "the blade itself", authors: ["Joe Abercrombie"] })).toEqual({ status: 200, body: { book: mine, author: null } });
    // Spelled another way, it is still the author you have, by the name the add will use.
    expect((await asked({ title: "The Blade Itself", authors: ["joe  Abercrombie"] })).body).toEqual({ book: mine, author: "Joe Abercrombie" });
    const before = (await bookRows()).length;
    const done = await add({ hardcover: { ...await wok(), title: "The Blade Itself", authors: ["Joe Abercrombie"],
      hardcoverTitle: "The Way of Kings", hardcoverAuthor: "Brandon Sanderson" } });
    expect(done.body).toMatchObject({ ok: true, reused: true, bookId: mine.id, created: [] });
    expect(await bookRows()).toHaveLength(before);
  });

  it("match answers null for another author's title and for a removed book, and refuses a request with no name", async () => {
    expect((await asked({ title: "The Blade Itself", authors: ["Marcus Sakey"] })).body).toEqual({ book: null, author: null });
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'the-blade-itself-joe-abercrombie'`;
    expect((await asked({ title: "The Blade Itself", authors: ["Joe Abercrombie"] })).body).toEqual({ book: null, author: null });
    for (const bad of [null, { title: "", authors: ["A"] }, { title: "T", authors: [] }, { title: "T", authors: [""] }, { title: "T" }]) {
      expect((await asked(bad)).status, JSON.stringify(bad)).toBe(400);
    }
  });
});
