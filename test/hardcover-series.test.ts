// Task 5.43 (TASK-251, D-224): Hardcover's count of a series' main books and
// whether it is complete, read by src/lib/hardcover.ts from the series each
// book is in. The parser and the pick rule against the recorded answer in
// test/fixtures/hardcover-series.json (AC-2; etl/test_enrich_books.py reads the
// same file), and the request that asks for them: each book cached as
// `book:<id>` for 7 days, one request for the books not cached, a 429 held as
// every Hardcover request is. Against the TEST database with a stubbed fetch.
//
// Task 5.55 (TASK-285, D-250): a whole series, or everything by an author, from
// POST /api/books/search/list. What lists and in what order (AC-1, AC-2), what
// your library has of it in one query (AC-3), and the cache, the hold and the
// failures (AC-4), with the invented answers in test/fixtures/hardcover-lists.json.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { BookListAnswer } from "../src/app/api/books/search/list/route";
import { partOrAdaptation } from "../src/lib/book-match";
import { testSql, truncateAll } from "./db";
import LISTS from "./fixtures/hardcover-lists.json";
import RECORDED from "./fixtures/hardcover-series.json";

const HC = "https://api.hardcover.app/v1/graphql";
const USER = "test-user";
const TOKEN = "hc-test-token";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let hc: typeof import("../src/lib/hardcover");
let queries: typeof import("../src/db/book-add-queries");
let route: typeof import("../src/app/api/books/search/list/route");
let appSql: { end: () => Promise<void> };

/** The variables of every request that reached Hardcover. */
let calls: { query: string; variables: Record<string, unknown> }[];
let hardcover: () => Response;

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database before anything imports it.
  process.env.DATABASE_URL = requireTestUrl();
  hc = await import("../src/lib/hardcover");
  queries = await import("../src/db/book-add-queries");
  route = await import("../src/app/api/books/search/list/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.HARDCOVER_API_TOKEN;
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.HARDCOVER_API_TOKEN = TOKEN;
  calls = [];
  hardcover = () => Response.json(RECORDED);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) !== HC) throw new Error(`unexpected fetch ${String(input)}`);
    calls.push(JSON.parse(String(init?.body)));
    return hardcover();
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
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

const post = (body: unknown) => route.POST(new Request("http://test/api/books/search/list", {
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
async function list(body: unknown): Promise<BookListAnswer> {
  const res = await post(body);
  expect(res.status).toBe(200);
  return await res.json() as BookListAnswer;
}
const titles = (books: { title: string }[]) => books.map((b) => b.title);
const cacheRows = () => sql<{ key: string; body: unknown }[]>`SELECT key, body FROM hardcover_cache ORDER BY key`;

type RawBook = Record<string, unknown> & { id: number; title: string };
type RawEntry = { position: number | null; compilation: boolean; book: RawBook };
const entries = LISTS.series.data.series[0].book_series as unknown as RawEntry[];
const written = LISTS.author.data.books as unknown as RawBook[];
/** The invented series with these entries in place of its own. */
const seriesAnswer = (book_series: RawEntry[]) => () =>
  Response.json({ data: { series: [{ id: 7001, name: "The Lantern Cycle", book_series }] } });
const authorAnswer = (books: RawBook[]) => () =>
  Response.json({ data: { authors: [{ id: 8001, name: "Ada Quill" }], books } });
/** An entry like book 1's, with its own id, title, position and whatever else differs. */
const entry = (id: number, title: string, position: number | null, more: Record<string, unknown> = {}): RawEntry =>
  ({ position, compilation: false, book: { ...entries.find((e) => e.book.id === 7101)!.book, subtitle: null, id, title, ...more } });

describe("a whole series (TASK-285, AC-1)", () => {
  beforeEach(() => { hardcover = () => Response.json(LISTS.series); });

  it("lists its five main books in order and the novella apart, with no boxed set and no second record", async () => {
    const answer = await list({ series: 7001 });
    expect(answer).toMatchObject({ status: "ok", name: "The Lantern Cycle", more: false });
    expect(answer.books.map((b) => [b.position, b.hardcoverId, b.title])).toEqual([
      [1, 7101, "The First Lantern"], [2, 7102, "The Second Lantern"], [3, 7103, "The Third Lantern"],
      [4, 7104, "The Fourth Lantern"], [5, 7105, "The Fifth Lantern"]]);
    expect(answer.extras.map((b) => [b.position, b.title])).toEqual([[2.5, "A Small Flame"]]);
  });

  it("gives each book as a search result has it, in the series asked for, a narrator no author", async () => {
    const { books } = await list({ series: 7001 });
    expect(books[0]).toEqual({
      hardcoverId: 7101, title: "The First Lantern", subtitle: "Book One of the Lantern Cycle", authors: ["Ada Quill"], authorIds: [8001],
      series: "The Lantern Cycle", seriesId: 7001, position: 1, year: 2001, releaseDate: null, pages: 300,
      coverUrl: "https://assets.hardcover.app/edition/7101/cover.jpeg", library: null,
    });
    expect(books[3]).toMatchObject({ authors: ["Ada Quill", "Bo Inkwell"], authorIds: [8001, 8002] });
  });

  it("a series' and an author's list carry each book's release date (task 5.57)", async () => {
    const book = { id: 7901, title: "The Glass Tide", release_date: "2027-05-04", users_count: 5, compilation: false,
      contributions: [{ contribution: null, author: { id: 8001, name: "Ada Quill" } }] };
    hardcover = () => Response.json({ data: /authors\(/.test(calls.at(-1)!.query)
      ? { authors: [{ id: 8001, name: "Ada Quill" }], books: [book] }
      : { series: [{ id: 7009, name: "Tides", book_series: [{ position: 1, compilation: false, book }] }] } });
    expect((await list({ series: 7009 })).books.map((b) => b.releaseDate)).toEqual(["2027-05-04"]);
    expect((await list({ author: 8001 })).books.map((b) => b.releaseDate)).toEqual(["2027-05-04"]);
    for (const call of calls) expect(call.query).toMatch(/\brelease_date\b/);
  });

  it("asks Hardcover once, for that series, and again only after 7 days", async () => {
    const first = await list({ series: 7001 });
    expect(calls).toHaveLength(1);
    expect(calls[0].variables).toMatchObject({ id: 7001 });
    expect((await cacheRows()).map((r) => r.key)).toEqual(["series:7001"]);
    expect(await list({ series: 7001 })).toEqual(first);
    expect(calls).toHaveLength(1);

    await sql`UPDATE hardcover_cache SET fetched_at = now() - interval '8 days'`;
    await list({ series: 7001 });
    expect(calls).toHaveLength(2);
  });

  it("leaves out a part, a dramatization, a play and a record Hardcover marks as another's", async () => {
    hardcover = seriesAnswer([...entries,
      entry(7201, "Die erste Laterne, erster Band", 1.1, { is_partial_book: true }),
      entry(7202, "The First Lantern, Part 1 of 2", 1.2, { is_partial_book: null }),
      entry(7203, "The Third Lantern: The Play", null),
      entry(7204, "La troisième lanterne", null, { canonical_id: 7103 }),
      entry(7205, "The Lantern Cycle Boxed Set", null),
    ]);
    const answer = await list({ series: 7001 });
    expect(answer.books).toHaveLength(5);
    expect(titles(answer.extras)).toEqual(["A Small Flame"]);
  });

  it("lists extras by position, one with none last, two at one position both, and no title twice", async () => {
    hardcover = seriesAnswer([
      entry(7211, "A Lantern Companion", null), entry(7212, "Wick", 2.5), ...entries,
      entry(7213, "The Third Lantern", null), entry(7214, "A Small Flame", null, { users_count: 1 }), entry(7215, "Before the Lantern", 0.5),
    ]);
    const { books, extras } = await list({ series: 7001 });
    expect(books).toHaveLength(5);
    expect(titles(extras)).toEqual(["Before the Lantern", "Wick", "A Small Flame", "A Lantern Companion"]);
  });

  it("says there is more when the series is longer than one request asks for", async () => {
    const long = Array.from({ length: 201 }, (_, i) => entry(9000 + i, `Issue ${i + 1}`, i + 1));
    hardcover = seriesAnswer(long);
    const answer = await list({ series: 7001 });
    expect(answer.books).toHaveLength(200);
    expect(answer.more).toBe(true);
    expect(calls[0].variables).toEqual({ id: 7001, limit: 201 });
  });

  it("a series Hardcover doesn't have lists nothing", async () => {
    hardcover = () => Response.json({ data: { series: [] } });
    expect(await list({ series: 4242 })).toMatchObject({ status: "ok", name: null, books: [], extras: [], more: false });
  });
});

describe("a title that is a part or an adaptation (4.7's, AC-1)", () => {
  it.each(["Guards! Guards!: The Play", "The Eye of the World, Part 2 of 2: To The Blight", "Words of Radiance (5 of 5) [Dramatized Adaptation]",
    "The Lantern Cycle Boxed Set", "Lanterns Box Set: Books 1-3"])("%s is one", (title) => expect(partOrAdaptation(title)).toBe(true));

  it.each(["Guards! Guards!", "The Playbook", "Henry IV, Part 1", "Piranesi: The Complete Etchings", "The Player of Games", "Part of the Furniture",
    "Small Gods: A Discworld Graphic Novel"])("%s is not", (title) => expect(partOrAdaptation(title)).toBe(false));

  it("a novel whose subtitle is Play still lists", async () => {
    hardcover = seriesAnswer([entry(7221, "Lords of Lanterns", 1, { subtitle: "Play" })]);
    expect(titles((await list({ series: 7001 })).books)).toEqual(["Lords of Lanterns"]);
  });
});

describe("the request leaves out what a list never shows, so its limit counts real books (TASK-285)", () => {
  it.each([["series", 7001, LISTS.series], ["author", 8001, LISTS.author]])("%s", async (kind, id, body) => {
    hardcover = () => Response.json(body);
    await list({ [kind]: id });
    for (const rule of ["compilation: {_eq: false}", "canonical_id: {_is_null: true}", "{is_partial_book: {_eq: false}}"]) {
      expect(calls[0].query).toContain(rule);
    }
  });
});

describe("everything by an author (TASK-285, AC-2)", () => {
  beforeEach(() => { hardcover = () => Response.json(LISTS.author); });

  it("lists each real book once, by year, a missing year last", async () => {
    const answer = await list({ author: 8001 });
    expect(answer).toMatchObject({ status: "ok", name: "Ada Quill", extras: [], more: false });
    // Salt Roads is the most read of its two records; the compilation and the anthology with no author are out.
    expect(answer.books.map((b) => [b.year, b.hardcoverId, b.title])).toEqual([
      [1998, 7301, "Salt Roads"], [2001, 7101, "The First Lantern"], [2015, 7303, "Fenlight"], [null, 7302, "Unwritten"]]);
    expect(answer.books[1]).toMatchObject({ series: "The Lantern Cycle", seriesId: 7001, position: 1 });
    expect(answer.books[0]).toMatchObject({ series: null, seriesId: null, position: null });
  });

  it("asks once, for the 100 most read, caches it under the author, and says when there are more", async () => {
    hardcover = authorAnswer(Array.from({ length: 101 }, (_, i) => ({ ...written[2], id: 9000 + i, title: `Novel ${i + 1}`, users_count: 500 - i })));
    const answer = await list({ author: 8001 });
    expect(answer.books).toHaveLength(100);
    expect(titles(answer.books)).not.toContain("Novel 101");
    expect(answer.more).toBe(true);
    await list({ author: 8001 });
    expect(calls).toHaveLength(1);
    expect(calls[0].variables).toEqual({ id: 8001, limit: 101 });
    expect(calls[0].query).toMatch(/order_by: \[\{users_count: desc/);
    expect((await cacheRows()).map((r) => r.key)).toEqual(["author:8001"]);
  });

  it("two books whose titles have no Latin letter are two books", async () => {
    hardcover = authorAnswer([{ ...written[2], id: 7401, title: "Слова" }, { ...written[2], id: 7402, title: "Клятва" }]);
    expect((await list({ author: 8001 })).books).toHaveLength(2);
  });
});

describe("what your library has of the list (TASK-285, AC-3)", () => {
  async function libraryBook(id: string, title: string, author: string, more: { hardcoverId?: number; calibreId?: number; deleted?: boolean } = {}) {
    const authorId = author.toLowerCase().replace(/[^a-z]+/g, "-");
    await sql`INSERT INTO authors (id, name) VALUES (${authorId}, ${author}) ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO books (id, title, author_id, hardcover_id, calibre_id, deleted_at)
      VALUES (${id}, ${title}, ${authorId}, ${more.hardcoverId ?? null}, ${more.calibreId ?? null}, ${more.deleted ? new Date() : null})`;
  }
  beforeEach(() => { hardcover = () => Response.json(LISTS.series); });

  it("says which you have, by Hardcover's id or by title and any author, with its status and the formats you own", async () => {
    await libraryBook("first", "Lantern the First", "Someone Else", { hardcoverId: 7101, calibreId: 12 });
    await libraryBook("second", "The Second Lantern", "Ada Quill");
    await libraryBook("fourth", "the fourth lantern", "Bo Inkwell");
    await libraryBook("flame", "A Small Flame", "Ada Quill");
    await libraryBook("third-other", "The Third Lantern", "A Different Writer");
    await libraryBook("fifth-removed", "The Fifth Lantern", "Ada Quill", { hardcoverId: 7105, deleted: true });
    // Two audiobooks of one book say audio once, and a copy only wanted isn't owned (5.53, D-249).
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('first', 'audio', NULL, 'own'), ('first', 'audio', 'Full cast', 'own'),
      ('first', 'physical', NULL, 'own'), ('flame', 'audio', NULL, 'own'), ('flame', 'physical', NULL, 'want')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'first', 'read'), (${USER}, 'fourth', 'reading')`;

    const { books, extras } = await list({ series: 7001 });
    const none = { wanted: [], shelves: [], planned: false, releasing: false };
    expect(books.map((b) => b.library)).toEqual([
      { id: "first", title: "Lantern the First", status: "read", owned: ["physical", "audio", "ebook"], ...none },
      { id: "second", title: "The Second Lantern", status: null, owned: [], ...none },
      null,
      { id: "fourth", title: "the fourth lantern", status: "reading", owned: [], ...none },
      null,
    ]);
    expect(extras[0].library).toEqual({ id: "flame", title: "A Small Flame", status: null, owned: ["audio"], ...none, wanted: ["physical"] });
  });

  it("says what *Select all* needs: wanted copies, your shelves, a plan row and a release (TASK-287)", async () => {
    await libraryBook("second", "The Second Lantern", "Ada Quill");
    await libraryBook("fourth", "The Fourth Lantern", "Ada Quill");
    await sql`INSERT INTO users (id, name) VALUES ('other', 'Other')`;
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('second', 'audio', NULL, 'want'), ('second', 'audio', 'Full cast', 'want')`;
    await sql`INSERT INTO shelves (id, name, user_id, kind, deleted_at) VALUES ('kept', 'Kept', ${USER}, 'books', NULL),
      ('gone', 'Gone', ${USER}, 'books', now()), ('theirs', 'Theirs', 'other', 'books', NULL)`;
    await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('kept', 'second', 1), ('gone', 'second', 1), ('theirs', 'second', 1)`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'second', '2027-Q1', 1), ('other', 'fourth', '2027', NULL)`;
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('second', NULL)`;

    const { books } = await list({ series: 7001 });
    expect(books[1].library).toMatchObject({ wanted: ["audio"], shelves: ["kept"], planned: true, releasing: true });
    expect(books[3].library).toMatchObject({ wanted: [], shelves: [], planned: false, releasing: false });
  });

  it("a book with Hardcover's id is yours before one with the title", async () => {
    await libraryBook("a-by-title", "The First Lantern", "Ada Quill");
    await libraryBook("z-by-id", "Lantern One", "Ada Quill", { hardcoverId: 7101 });
    expect((await list({ series: 7001 })).books[0].library?.id).toBe("z-by-id");
  });

  it("takes one query however long the list is", async () => {
    await libraryBook("second", "The Second Lantern", "Ada Quill");
    const seen: string[] = [];
    const logged = (await import("../src/db")).sql as unknown as { options: { debug: unknown } };
    const before = logged.options.debug;
    logged.options.debug = (_c: number, query: string) => { seen.push(query); };
    try {
      const books = Array.from({ length: 60 }, (_, i) => ({ hardcoverId: 7101 + i, title: i === 1 ? "The Second Lantern" : `T${i}`, authors: ["Ada Quill", "Bo Inkwell"] }));
      const mine = await queries.libraryMatches(USER, books);
      expect([...mine.keys()]).toEqual([7102]);
    } finally {
      logged.options.debug = before;
    }
    expect(seen).toHaveLength(1);
  });
});

describe("when Hardcover can't answer (TASK-285, AC-4)", () => {
  it.each([{ series: 7001 }, { author: 8001 }])("%o: no token asks nothing and answers unconfigured", async (asked) => {
    delete process.env.HARDCOVER_API_TOKEN;
    expect(await list(asked)).toMatchObject({ status: "unconfigured", name: null, books: [], extras: [] });
    expect(calls).toEqual([]);
    expect(await cacheRows()).toEqual([]);
  });

  it("a 429 is kept as the hold, shared with every other request, and answers the seconds left", async () => {
    hardcover = () => new Response("slow down", { status: 429, headers: { "Retry-After": "30" } });
    expect(await list({ series: 7001 })).toMatchObject({ status: "rate_limited", retryIn: 30, books: [] });
    expect(await cacheRows()).toEqual([{ key: "hold", body: { retryAfter: 30 } }]);
    const held = await list({ author: 8001 });
    expect(held.status).toBe("rate_limited");
    expect(held.retryIn).toBeGreaterThan(0);
    expect(held.retryIn).toBeLessThanOrEqual(30);
    expect(calls).toHaveLength(1);
  });

  it("a request that throws, a 500, GraphQL errors or an answer of another shape is error, and writes no row", async () => {
    const failures: (() => Response)[] = [
      () => { throw new TypeError("fetch failed"); },
      () => new Response("down", { status: 500 }),
      () => Response.json({ errors: [{ message: "bad query" }] }),
      () => Response.json({ data: {} }),
    ];
    for (const failure of failures) {
      for (const asked of [{ series: 7001 }, { author: 8001 }]) {
        hardcover = failure;
        expect(await list(asked)).toMatchObject({ status: "error", books: [], extras: [] });
      }
    }
    expect(calls).toHaveLength(8);
    expect(await cacheRows()).toEqual([]);
  });

  it("anything but one whole id is a 400 that asks nothing", async () => {
    for (const body of [null, {}, { series: 0 }, { series: "7001" }, { author: 1.5 }, { series: 2 ** 31 }, { series: 7001, author: 8001 }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it("no answer carries the token", async () => {
    hardcover = () => Response.json(LISTS.series);
    const res = await post({ series: 7001 });
    expect(await res.text() + [...res.headers].join()).not.toContain(TOKEN);
  });
});
