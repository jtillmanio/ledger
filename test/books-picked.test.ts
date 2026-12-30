// Task 5.55, 2 of 3 (TASK-286, D-250) against the TEST database: the results checked in Search, and a series'
// or an author's list, added in one step (`POST /api/books/bulk { picked }`, `addPicked` in src/db/book-add-writes.ts)
// and undone in one (`DELETE /api/books`). Library books are used as they are, a Hardcover result is your book
// when it matches one (D-61) and is created otherwise, with what the search showed; two items that are one book
// are written once; 100 is the most one add takes, in a fixed number of queries. Listing a series is
// test/hardcover-series.test.ts (TASK-285), the screen TASK-287's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

/** The Eastern day the writes read as today, and every query any client sends (postgres' `debug` hook, AC-6). */
const clock = vi.hoisted(() => ({ day: "2026-12-01", queries: 0 }));

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("postgres", async (orig) => {
  const real = (await orig<typeof import("postgres")>()).default;
  const counted = (url: string, options: Record<string, unknown> = {}) =>
    real(url, { ...options, debug: () => { clock.queries++; } });
  return { default: Object.assign(counted, real) };
});

const sql = testSql();
let bulk: typeof import("../src/app/api/books/bulk/route");
let books: typeof import("../src/app/api/books/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  bulk = await import("../src/app/api/books/bulk/route");
  books = await import("../src/app/api/books/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

const COVER = "https://assets.hardcover.app/edition/";
/** A Hardcover result of *The Long Watch* by Ada Marsh, as a series list (TASK-285) answers it. */
const hc = (hardcoverId: number, title: string, position: number | null, more: Record<string, unknown> = {}) => ({
  hardcoverId, title, subtitle: null, authors: ["Ada Marsh"], authorIds: [7], series: "The Long Watch", seriesId: 9,
  position, year: 2000 + position!, pages: 300 + hardcoverId, coverUrl: `${COVER}${hardcoverId}.jpg`, ...more,
});

const LANTERN = "lantern-ada-marsh";
const EMBER = "ember-ada-marsh";

beforeEach(async () => {
  clock.day = "2026-12-01";
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('ada-marsh', 'Ada Marsh')`;
  await sql`INSERT INTO book_series (id, name, author_id) VALUES ('the-long-watch', 'The Long Watch', 'ada-marsh')`;
  // Book 1, owned on paper (Hardcover's id on it); book 2 in the library, To read, unowned (no Hardcover id).
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, hardcover_id)
            VALUES (${LANTERN}, 'Lantern', 'ada-marsh', 'the-long-watch', 1, 101),
                   (${EMBER}, 'Ember', 'ada-marsh', 'the-long-watch', 2, NULL)`;
  await sql`INSERT INTO book_copies (book_id, format) VALUES (${LANTERN}, 'physical')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${LANTERN}, 'read'), (${USER}, ${EMBER}, 'to_read')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('keep', 'Keep', ${USER}, 'books')`;
});

const req = (method: string, body: unknown) =>
  new Request("http://test/api/books/bulk", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function pick(picked: unknown, destination?: unknown) {
  const res = await bulk.POST(req("POST", { picked, destination }));
  return { status: res.status, body: await res.json() };
}
const undo = async (entry: unknown) => (await books.DELETE(req("DELETE", entry))).status;

const PHYSICAL = { kind: "owned", format: "physical" };
const bookRows = () => sql`
  SELECT b.id, b.title, b.series_id, b.series_position, b.hardcover_id, b.cover_url, b.page_count, b.word_count,
         b.word_count_source, b.published_year, b.deleted_at IS NOT NULL AS removed
  FROM books b ORDER BY b.id`;
const copies = () => sql`SELECT book_id, format, state, name FROM book_copies ORDER BY book_id, format`;
const statuses = () => sql`SELECT book_id, status FROM book_status WHERE user_id = ${USER} ORDER BY book_id`;
/** Every table an add writes, so a refusal can be shown to write nothing. */
const everything = async () => ({
  books: await bookRows(), copies: await copies(), statuses: await statuses(),
  series: await sql`SELECT id FROM book_series ORDER BY id`,
  plan: await sql`SELECT book_id, period, ordinal FROM reading_plan ORDER BY period, ordinal`,
  shelved: await sql`SELECT shelf_id, book_id, ordinal FROM shelf_books ORDER BY shelf_id, ordinal`,
  releases: await sql`SELECT book_id, release_date FROM releases ORDER BY book_id`,
});

describe("five of a series to Physical copy in one add, and one Undo (the roadmap's Check, AC-1)", () => {
  const FIVE = [{ use: LANTERN }, { hardcover: hc(102, "Ember", 2) }, { hardcover: hc(103, "Cinder", 3) },
    { hardcover: hc(104, "Flint", 4) }, { hardcover: hc(105, "Tinder", 5) }];
  const MADE = ["cinder-ada-marsh", "flint-ada-marsh", "tinder-ada-marsh"];

  it("creates three books, writes four copies and answers book 1 as already owned; one Undo removes them and leaves books 1 and 2", async () => {
    const before = await everything();
    const done = await pick(FIVE, PHYSICAL);
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ ok: true, destination: PHYSICAL, created: MADE, statused: MADE,
      has: [{ bookId: LANTERN, has: "own" }] });
    expect([...done.body.added].sort()).toEqual([EMBER, ...MADE].sort());
    // Each item's book, in the order sent: book 2 matched by its title and author (D-61), not created.
    expect(done.body.books).toEqual([
      { bookId: LANTERN, title: "Lantern", reused: true }, { bookId: EMBER, title: "Ember", reused: true },
      { bookId: MADE[0], title: "Cinder", reused: false }, { bookId: MADE[1], title: "Flint", reused: false },
      { bookId: MADE[2], title: "Tinder", reused: false }]);
    expect((await bookRows()).filter((b) => MADE.includes(b.id))).toHaveLength(3);
    // Four copies written: books 2 to 5; book 1's own copy was there already.
    expect((await copies()).map((c) => [c.book_id, c.format, c.state])).toEqual([
      [EMBER, "physical", "own"], [LANTERN, "physical", "own"],
      ...MADE.map((id) => [id, "physical", "own"])].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    // Book 2 keeps its status; the three made are Unlisted (D-152).
    expect(await statuses()).toEqual([
      { book_id: "cinder-ada-marsh", status: "unlisted" }, { book_id: EMBER, status: "to_read" },
      { book_id: "flint-ada-marsh", status: "unlisted" }, { book_id: LANTERN, status: "read" },
      { book_id: "tinder-ada-marsh", status: "unlisted" }]);

    expect(await undo(done.body)).toBe(200);
    const after = await everything();
    expect(after.books.filter((b) => !b.removed)).toEqual(before.books);
    expect(after.books.filter((b) => b.removed).map((b) => b.id)).toEqual(MADE);
    expect({ ...after, books: before.books }).toEqual(before);
  });

  it("101 books is a 400 that writes nothing; 100 is taken", async () => {
    const before = await everything();
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ hardcover: hc(1000 + i, `Watch ${i}`, i + 1) }));
    const refused = await pick(many(101), PHYSICAL);
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/1 to 100/);
    expect(await everything()).toEqual(before);
    const done = await pick(many(100), PHYSICAL);
    expect(done.status).toBe(200);
    expect(done.body.created).toHaveLength(100);
  });

  it("a paste still takes up to 500 lines, as it did", async () => {
    const lines = Array.from({ length: 101 }, (_, i) => ({ title: `Line ${i}`, author: "Ada Marsh", series: null, position: null }));
    const res = await bulk.POST(req("POST", { items: lines }));
    expect(res.status).toBe(200);
  });
});

describe("four new books of a new series to Someday (AC-2)", () => {
  it("creates four books and one series, with covers, pages and estimated words as a single add saves them", async () => {
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 250)`;
    const four = [1, 2, 3, 4].map((n) => ({ hardcover: hc(200 + n, `Glass ${n}`, n, { series: "Glass Coast", seriesId: 20 }) }));
    const done = await pick(four);
    expect(done.status).toBe(200);
    const made = (await bookRows()).filter((b) => b.title.startsWith("Glass"));
    expect(made).toEqual([1, 2, 3, 4].map((n) => expect.objectContaining({
      title: `Glass ${n}`, series_id: "glass-coast", series_position: n, hardcover_id: 200 + n,
      cover_url: `${COVER}${200 + n}.jpg`, page_count: 500 + n, word_count: (500 + n) * 250, word_count_source: "estimated",
      published_year: 2000 + n,
    })));
    expect((await sql`SELECT id, name, author_id FROM book_series ORDER BY id`).map((s) => s.id)).toEqual(["glass-coast", "the-long-watch"]);
    expect((await statuses()).filter((s) => s.book_id.startsWith("glass")).map((s) => s.status)).toEqual(Array(4).fill("to_read"));
  });

  it("a single add saves a Hardcover result's series and place too (TASK-285's note)", async () => {
    const res = await books.POST(req("POST", { item: { hardcover: hc(301, "Salt", 3, { series: "Glass Coast" }) } }));
    expect(res.status).toBe(200);
    expect((await bookRows()).find((b) => b.title === "Salt")).toMatchObject({ series_id: "glass-coast", series_position: 3 });
  });
});

describe("to a quarter (AC-3)", () => {
  beforeEach(async () => {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${EMBER}, '2026-Q4', 1)`;
  });

  it("the books join its end in the order sent", async () => {
    await sql`DELETE FROM book_copies`;
    await sql`UPDATE book_status SET status = 'to_read' WHERE book_id = ${LANTERN}`;
    const done = await pick([{ hardcover: hc(110, "Brand", 9) }, { use: LANTERN }, { hardcover: hc(111, "Ash", 8) }],
      { kind: "period", period: "2026-Q4" });
    expect(done.status).toBe(200);
    expect((await sql`SELECT book_id, ordinal FROM reading_plan WHERE period = '2026-Q4' ORDER BY ordinal`)
      .map((r) => [r.book_id, r.ordinal])).toEqual([[EMBER, 1], ["brand-ada-marsh", 2], [LANTERN, 3], ["ash-ada-marsh", 4]]);
  });

  it("to a closed quarter it is a 409 that writes nothing (D-211)", async () => {
    const before = await everything();
    const refused = await pick([{ hardcover: hc(110, "Brand", 9) }, { use: EMBER }], { kind: "period", period: "2027-Q2" });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: "closed", period: "2027-Q2" });
    expect(await everything()).toEqual(before);
  });
});

describe("refusals and undo", () => {
  it("one library book removed meanwhile: nothing is written and the answer names it (AC-4)", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = ${EMBER}`;
    const before = await everything();
    const refused = await pick([{ hardcover: hc(103, "Cinder", 3) }, { use: EMBER }, { use: LANTERN }], PHYSICAL);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe("Ember is no longer in your library. Search again.");
    expect(refused.body.missing).toEqual([{ id: EMBER, title: "Ember" }]);
    expect(await everything()).toEqual(before);
  });

  it("an Undo after one created book was started is refused and changes nothing, as a paste's is (AC-5)", async () => {
    for (const destination of [PHYSICAL, undefined]) {
      await sql`DELETE FROM book_status WHERE book_id LIKE 'cinder%' OR book_id LIKE 'flint%'`;
      await sql`DELETE FROM book_copies WHERE book_id LIKE 'cinder%' OR book_id LIKE 'flint%'`;
      await sql`DELETE FROM books WHERE id LIKE 'cinder%' OR id LIKE 'flint%'`;
      const done = await pick([{ hardcover: hc(103, "Cinder", 3) }, { hardcover: hc(104, "Flint", 4) }], destination);
      expect(done.status).toBe(200);
      await sql`UPDATE book_status SET status = 'reading', started_on = '2026-12-01', started_on_precision = 'exact'
                WHERE book_id = 'flint-ada-marsh'`;
      const before = await everything();
      expect(await undo(done.body)).toBe(409);
      expect(await everything()).toEqual(before);
    }
  });

  it("two items that are one book are written once: the same Hardcover id, or the same title and first author", async () => {
    const done = await pick([{ hardcover: hc(120, "Spark", 6) }, { hardcover: hc(120, "Spark", 6) },
      { hardcover: hc(121, "spark", 6) }, { use: EMBER }, { use: EMBER }], { kind: "shelf", shelfId: "keep" });
    expect(done.status).toBe(200);
    expect(done.body.created).toEqual(["spark-ada-marsh"]);
    expect(done.body.books.map((b: { bookId: string }) => b.bookId))
      .toEqual(["spark-ada-marsh", "spark-ada-marsh", "spark-ada-marsh", EMBER, EMBER]);
    expect((await sql`SELECT book_id, ordinal FROM shelf_books ORDER BY ordinal`).map((r) => [r.book_id, r.ordinal]))
      .toEqual([["spark-ada-marsh", 1], [EMBER, 2]]);
  });

  it("a Hardcover result your library has by its id is that book, under the library's title", async () => {
    const done = await pick([{ hardcover: hc(101, "Lantern (Long Watch #1)", 1) }], { kind: "want", format: "audio" });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ created: [], added: [LANTERN], books: [{ bookId: LANTERN, title: "Lantern", reused: true }] });
  });

  it("Coming out gives each book its own day; its undo checks each against its own, and refuses a changed one", async () => {
    const out = { kind: "release", date: null };
    const items = [{ hardcover: hc(130, "Dusk", 7), releaseDate: "2027-03-02", releaseSource: "hardcover" }, { hardcover: hc(131, "Dawn", 8) }];
    const done = await pick(items, out);
    expect(done.status).toBe(200);
    expect(done.body.dates).toEqual([{ bookId: "dusk-ada-marsh", date: "2027-03-02", source: "hardcover" }]);
    expect((await sql`SELECT book_id, release_date, source FROM releases ORDER BY book_id`).map((r) => [r.book_id, r.release_date, r.source]))
      .toEqual([["dawn-ada-marsh", null, null], ["dusk-ada-marsh", "2027-03-02", "hardcover"]]);
    // Sent without the day it wrote, the undo looks for the destination's and refuses, changing nothing.
    const before = await everything();
    expect(await undo({ ...done.body, dates: undefined })).toBe(409);
    expect(await undo({ ...done.body, dates: [{ bookId: "dusk-ada-marsh", date: "2027-03-03", source: "hardcover" }] })).toBe(409);
    expect(await undo({ ...done.body, dates: [{ bookId: "dusk-ada-marsh", date: "2027-03-02", source: "hand" }] })).toBe(409);
    expect(await undo({ ...done.body, dates: [{ bookId: "dusk-ada-marsh", date: "2027-03-02" }] })).toBe(400);
    expect(await everything()).toEqual(before);
    expect(await undo(done.body)).toBe(200);
    expect(await sql`SELECT book_id FROM releases`).toEqual([]);
  });

  it("one day from Hardcover and typed are told apart: only the typed one is in dates, and one Undo takes both (task 5.57)", async () => {
    const done = await pick([{ hardcover: hc(130, "Dusk", 7) }, { hardcover: hc(131, "Dawn", 8), releaseDate: "2027-03-02", releaseSource: "hand" }],
      { kind: "release", date: "2027-03-02", source: "hardcover" });
    expect(done.status).toBe(200);
    expect(done.body.dates).toEqual([{ bookId: "dawn-ada-marsh", date: "2027-03-02", source: "hand" }]);
    expect((await sql`SELECT book_id, source FROM releases ORDER BY book_id`).map((r) => [r.book_id, r.source]))
      .toEqual([["dawn-ada-marsh", "hand"], ["dusk-ada-marsh", "hardcover"]]);
    expect(await undo(done.body)).toBe(200);
    expect(await sql`SELECT book_id FROM releases`).toEqual([]);
  });

  it("a book Remove took off Coming out comes back with its own day, and one Undo takes it off again (schema review)", async () => {
    await sql`INSERT INTO books (id, title, author_id, deleted_at) VALUES ('dusk-ada-marsh', 'Dusk', 'ada-marsh', now())`;
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('dusk-ada-marsh', '2027-01-01')`;
    const done = await pick([{ hardcover: hc(130, "Dusk", 7), releaseDate: "2027-05-05", releaseSource: "hardcover" }, { hardcover: hc(131, "Dawn", 8) }],
      { kind: "release", date: null });
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ created: ["dusk-ada-marsh", "dawn-ada-marsh"],
      books: [{ bookId: "dusk-ada-marsh", title: "Dusk", reused: false }, { bookId: "dawn-ada-marsh", reused: false }],
      dates: [{ bookId: "dusk-ada-marsh", date: "2027-05-05", source: "hardcover" }] });
    expect((await sql`SELECT book_id, release_date FROM releases ORDER BY book_id`).map((r) => [r.book_id, r.release_date]))
      .toEqual([["dawn-ada-marsh", null], ["dusk-ada-marsh", "2027-05-05"]]);
    expect(await undo(done.body)).toBe(200);
    expect((await bookRows()).filter((b) => ["dusk-ada-marsh", "dawn-ada-marsh"].includes(b.id)).map((b) => b.removed)).toEqual([true, true]);
  });

  it("5.7c AC-3: two removed books restored by one add of several go back off, each with its own date", async () => {
    await sql`INSERT INTO books (id, title, author_id, deleted_at)
              VALUES ('dusk-ada-marsh', 'Dusk', 'ada-marsh', now()), ('dawn-ada-marsh', 'Dawn', 'ada-marsh', now())`;
    await sql`INSERT INTO releases (book_id, release_date, source)
              VALUES ('dusk-ada-marsh', '2027-01-01', 'hand'), ('dawn-ada-marsh', '2027-02-02', 'hardcover')`;
    const releasesNow = async () => (await sql`SELECT book_id, release_date, source FROM releases ORDER BY book_id`)
      .map((r) => [r.book_id, r.release_date, r.source]);
    const before = await releasesNow();
    const done = await pick([{ hardcover: hc(130, "Dusk", 7), releaseDate: "2027-05-05", releaseSource: "hand" }, { hardcover: hc(131, "Dawn", 8) }],
      { kind: "release", date: "2027-06-06", source: "hardcover" });
    expect(done.status).toBe(200);
    expect(await undo(done.body)).toBe(200);
    expect(await releasesNow()).toEqual(before);
    expect((await bookRows()).filter((b) => ["dusk-ada-marsh", "dawn-ada-marsh"].includes(b.id)).map((b) => b.removed)).toEqual([true, true]);
  });

  it("to a format you own, a wanted copy is used up and named in got; one Undo wants it again (TASK-283's note)", async () => {
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${EMBER}, 'physical', 'want')`;
    const done = await pick([{ use: EMBER }, { hardcover: hc(103, "Cinder", 3) }], PHYSICAL);
    expect(done.status).toBe(200);
    expect(done.body.got).toEqual([{ bookId: EMBER, unlisted: false }]);
    expect((await copies()).filter((c) => c.book_id === EMBER).map((c) => c.state)).toEqual(["own"]);
    expect(await undo(done.body)).toBe(200);
    expect((await copies()).filter((c) => c.book_id === EMBER).map((c) => c.state)).toEqual(["want"]);
    expect((await statuses()).find((s) => s.book_id === EMBER)?.status).toBe("to_read");
    expect((await bookRows()).find((b) => b.id === "cinder-ada-marsh")?.removed).toBe(true);
  });

  it("an undo refuses dates on any destination but Coming out, and a malformed one", async () => {
    const done = await pick([{ hardcover: hc(140, "Moth", 1) }]);
    expect(await undo({ ...done.body, dates: [{ bookId: "moth-ada-marsh", date: null }] })).toBe(409);
    expect(await undo({ ...done.body, dates: [{ bookId: "moth-ada-marsh", date: "soon" }] })).toBe(400);
    expect(await undo(done.body)).toBe(200);
  });

  it("a malformed item, release day or destination is a 400 that writes nothing", async () => {
    const before = await everything();
    for (const [picked, destination] of [
      [[], undefined], [[{ hardcover: hc(150, "", 1) }], undefined], [[{ use: EMBER, releaseDate: "2027-02-30", releaseSource: "hand" }], undefined],
      [[{ use: EMBER, releaseDate: "2027-02-20" }], undefined], [[{ use: EMBER, releaseSource: "hand" }], undefined],
      [[{ use: EMBER, releaseDate: null, releaseSource: "hardcover" }], undefined], [[{ use: EMBER }], { kind: "release" }],
      [[{ hardcover: hc(150, "Vane", 1, { coverUrl: "https://evil.example/x.jpg" }) }], undefined],
      [[{ hardcover: hc(150, "Vane", -1) }], undefined], [[{ title: "Vane", author: "Ada Marsh" }], undefined],
      [[{ use: EMBER }], { kind: "owned", format: "ebook" }],
    ] as const) {
      const refused = await pick(picked, destination);
      expect(refused.status).toBe(400);
      // The add of several's own answer, not a paste's (test audit): it names what picked may hold.
      expect(refused.body.error).toMatch(/^picked is a list of 1 to 100: \{ use \} or \{ hardcover/);
    }
    expect(await everything()).toEqual(before);
  });
});

describe("a fixed number of queries (AC-6)", () => {
  /** n items, half library books with no copy or place, half new Hardcover results. */
  async function seed(n: number) {
    await sql`INSERT INTO books (id, title, author_id)
              SELECT 'shelf-' || g, 'Shelf ' || g, 'ada-marsh' FROM generate_series(1, ${n / 2}) g`;
    return [
      ...Array.from({ length: n / 2 }, (_, i) => ({ use: `shelf-${i + 1}` })),
      ...Array.from({ length: n / 2 }, (_, i) => ({ hardcover: hc(5000 + i, `Fresh ${i}`, i + 1) })),
    ];
  }
  async function counted(n: number, destination: unknown) {
    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO authors (id, name) VALUES ('ada-marsh', 'Ada Marsh')`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('keep', 'Keep', ${USER}, 'books')`;
    const items = await seed(n);
    clock.queries = 0;
    const done = await pick(items, destination);
    const queries = clock.queries;
    expect(done.status).toBe(200);
    expect(done.body.created).toHaveLength(n / 2);
    return queries;
  }

  for (const [name, destination] of [["Physical copy", PHYSICAL], ["Want the audiobook", { kind: "want", format: "audio" }],
    ["Someday", undefined], ["a shelf", { kind: "shelf", shelfId: "keep" }]] as const) {
    it(`${name}: 100 books take as many queries as 2`, async () => {
      const two = await counted(2, destination);
      const hundred = await counted(100, destination);
      expect(two).toBeGreaterThan(0);
      expect(hundred).toBe(two);
    });
  }
});

describe("one add or several save the same (task 5.55b, TASK-323)", () => {
  const openNote = async (text = "that Murphy mentioned") => (await sql`
    INSERT INTO inbox (user_id, raw_text, kind) VALUES (${USER}, ${text}, 'books') RETURNING id`)[0].id as number;
  const noteRow = async (id: number) => (await sql`SELECT resolved_at IS NOT NULL AS resolved, book_id FROM inbox WHERE id = ${id}`)[0];
  async function pickNoted(picked: unknown, note: unknown, destination?: unknown) {
    const res = await bulk.POST(req("POST", { picked, destination, note }));
    return { status: res.status, body: await res.json() };
  }
  const two = () => [{ hardcover: hc(103, "Cinder", 3) }, { hardcover: hc(104, "Flint", 4) }];
  const seriesOf = async (title: string) => (await bookRows()).filter((b) => b.title === title)
    .map((b) => [b.series_id, b.series_position]);

  it("a result in a series added alone and by the bar creates a book with the same series and position (AC-1)", async () => {
    const one = hc(301, "Salt", 3, { series: "Glass Coast" });
    expect((await books.POST(req("POST", { item: { hardcover: one } }))).status).toBe(200);
    const alone = await seriesOf("Salt");
    await sql`DELETE FROM book_status WHERE book_id = 'salt-ada-marsh'`;
    await sql`DELETE FROM books WHERE id = 'salt-ada-marsh'`;
    expect((await pick([{ hardcover: one }])).status).toBe(200);
    expect(alone).toEqual([["glass-coast", 3]]);
    expect(await seriesOf("Salt")).toEqual(alone);
  });

  it("a result in no series is created with none, by either (AC-2)", async () => {
    const none = { series: null, seriesId: null, position: null, year: 2001, pages: 300 };
    expect((await books.POST(req("POST", { item: { hardcover: hc(302, "Alone", 1, none) } }))).status).toBe(200);
    expect((await pick([{ hardcover: hc(303, "Apart", 1, none) }])).status).toBe(200);
    expect(await seriesOf("Alone")).toEqual([[null, null]]);
    expect(await seriesOf("Apart")).toEqual([[null, null]]);
  });

  it("a book you have keeps its series and number, by either (AC-3)", async () => {
    const other = hc(101, "Lantern", 9, { series: "Glass Coast" });
    expect((await books.POST(req("POST", { item: { hardcover: other }, destination: PHYSICAL }))).status).toBe(200);
    expect((await pick([{ hardcover: other }], { kind: "shelf", shelfId: "keep" })).status).toBe(200);
    expect(await seriesOf("Lantern")).toEqual([["the-long-watch", 1]]);
  });

  it("adding two checked books from a note resolves it into the first, and one Undo removes both and reopens it (AC-1)", async () => {
    const id = await openNote();
    const done = await pickNoted(two(), id);
    expect(done.status).toBe(200);
    expect(done.body.note).toBe(id);
    expect(await noteRow(id)).toEqual({ resolved: true, book_id: "cinder-ada-marsh" });
    expect(await undo({ ...done.body, note: { id, bookId: done.body.books[0].bookId } })).toBe(200);
    expect(await noteRow(id)).toEqual({ resolved: false, book_id: null });
    expect((await bookRows()).filter((b) => ["Cinder", "Flint"].includes(b.title)).map((b) => b.removed)).toEqual([true, true]);
  });

  it("the note is resolved in the add's own transaction: a resolve that fails leaves no book (AC-1)", async () => {
    const id = await openNote();
    await sql`CREATE FUNCTION e2e_refuse_note() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''refused''; END'`;
    await sql`CREATE TRIGGER e2e_refuse_note BEFORE UPDATE ON inbox FOR EACH ROW EXECUTE FUNCTION e2e_refuse_note()`;
    try {
      await expect(bulk.POST(req("POST", { picked: two(), note: id }))).rejects.toThrow();
      expect((await bookRows()).filter((b) => ["Cinder", "Flint"].includes(b.title))).toEqual([]);
    } finally {
      await sql`DROP TRIGGER e2e_refuse_note ON inbox`;
      await sql`DROP FUNCTION e2e_refuse_note()`;
    }
  });

  it("an add that is refused leaves the note open (AC-1)", async () => {
    const id = await openNote();
    await sql`UPDATE books SET deleted_at = now() WHERE id = ${EMBER}`;
    expect((await pickNoted([{ hardcover: hc(103, "Cinder", 3) }, { use: EMBER }], id)).status).toBe(409);
    expect((await pickNoted(two(), id, { kind: "period", period: "2027-Q2" })).status).toBe(409);
    expect((await pickNoted(two(), id, { kind: "shelf", shelfId: "gone" })).status).toBe(409);
    expect(await noteRow(id)).toEqual({ resolved: false, book_id: null });
  });

  it("a note resolved already is left as it was, the answer names none, and Undo leaves it resolved (AC-4)", async () => {
    const id = await openNote();
    await sql`UPDATE inbox SET resolved_at = now(), book_id = ${EMBER} WHERE id = ${id}`;
    const done = await pickNoted(two(), id);
    expect(done.status).toBe(200);
    expect(done.body.note).toBeNull();
    expect(await undo(done.body)).toBe(200);
    expect(await noteRow(id)).toEqual({ resolved: true, book_id: EMBER });
  });

  it("a note that isn't a note's id is a 400 that writes nothing (AC-5)", async () => {
    const before = await everything();
    for (const note of ["7", 0, -1, 1.5, {}, true]) {
      expect((await pickNoted(two(), note)).status, JSON.stringify(note)).toBe(400);
    }
    expect(await everything()).toEqual(before);
  });
});
