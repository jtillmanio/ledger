// Task 4.4, part 1 of 3 (TASK-081, F-33, D-87, D-89, D-90, D-130, D-133)
// against the TEST database: POST /api/calibre/sync takes Calibre's records,
// applies them as 1.18 would (Calibre wins on a book's data; the Ledger wins
// on reads), answers what the Ledger holds for each Calibre book with what
// differs from Calibre's, and logs each run as one calibre_syncs row. The
// payloads stand in for TASK-082's command; its fixture library proves the
// run end to end, and TASK-083 the page and the dashboard line.
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { CalibreRecord, SyncPayload, SyncResult } from "../src/db/calibre-sync";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const session = { user: USER as string | null };

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => session.user,
}));

const sql = testSql();
let route: typeof import("../src/app/api/calibre/sync/route");
let writes: typeof import("../src/db/book-read-writes")
  & typeof import("../src/db/book-release-writes")
  & typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/calibre-writes");
let queries: typeof import("../src/db/library-queries")
  & typeof import("../src/db/shared-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/calibre/sync/route");
  writes = {
    ...(await import("../src/db/book-read-writes")),
    ...(await import("../src/db/book-release-writes")),
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/calibre-writes")),
  };
  queries = {
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  session.user = USER;
  delete process.env.HARDCOVER_API_TOKEN;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("the sync reached the network"); }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.HARDCOVER_API_TOKEN;
  await appSql.end();
  await sql.end();
});

async function post(body: unknown) {
  return route.POST(new Request("http://ledger.test/api/calibre/sync", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
}

async function sync(payload: SyncPayload): Promise<SyncResult> {
  const res = await post(payload);
  expect(res.status).toBe(200);
  return await res.json() as SyncResult;
}

const payloadOf = (records: CalibreRecord[], extra: Partial<SyncPayload> = {}): SyncPayload =>
  ({ records, calibreIds: records.map((r) => r.calibreId), missingColumns: [], ...extra });

async function author(id: string, name: string) {
  await sql`INSERT INTO authors (id, name) VALUES (${id}, ${name}) ON CONFLICT DO NOTHING`;
}

async function book(b: { id: string; title: string; authorId: string; calibreId?: number | null; words?: number | null }) {
  await sql`INSERT INTO books (id, title, author_id, calibre_id, word_count, word_count_source)
    VALUES (${b.id}, ${b.title}, ${b.authorId}, ${b.calibreId ?? null}, ${b.words ?? null}, ${b.words == null ? null : "stated"})`;
}

async function status(bookId: string, s: string, finishedOn: string | null = null) {
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${bookId}, ${s}, ${finishedOn}, ${finishedOn ? "exact" : "none"})`;
}

async function read(bookId: string, on: string) {
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, ${bookId}, ${on}, 'exact')`;
}

/** What TASK-082's command does with an answer: write each `out` into Calibre. */
function written(records: CalibreRecord[], result: SyncResult): CalibreRecord[] {
  return records.map((r) => {
    const next = { ...r };
    for (const w of result.report.out.filter((o) => o.calibreId === r.calibreId)) {
      if (w.column === "#read") next.read = w.to as boolean;
      if (w.column === "#date_read") {
        next.dateRead = w.to as string | null;
        next.precision = result.holdings.find((h) => h.calibreId === r.calibreId)!.precision;
      }
      if (w.column === "#listened_date") {
        next.dateListened = w.to as string | null;
        next.listenedPrecision = result.holdings.find((h) => h.calibreId === r.calibreId)!.listenedPrecision;
      }
      if (w.column === "#ledger_status") next.ledgerStatus = w.to as string;
      if (w.column === "#owned") next.owned = w.to as string[];
    }
    return next;
  });
}

/** Everything the sync may write, to compare a second run against the first. */
async function snapshot() {
  return {
    books: await sql`SELECT id, title, author_id, series_id, series_position, universe_id, subseries_id, word_count,
      word_count_source, page_count, calibre_id, summary, subjects, deleted_at FROM books ORDER BY id`,
    authors: await sql`SELECT * FROM authors ORDER BY id`,
    status: await sql`SELECT book_id, status, finished_on::text, finished_on_precision FROM book_status ORDER BY book_id`,
    reads: await sql`SELECT book_id, finished_on::text, finished_on_precision, format FROM read_events ORDER BY id`,
    genres: await sql`SELECT * FROM book_genres ORDER BY book_id, genre`,
    owned: await sql`SELECT * FROM book_copies ORDER BY book_id, format`,
  };
}

describe("the Check's Ledger side (AC-1)", () => {
  // Four Calibre books: one matching a Ledger book with a changed title and word count, one the
  // Ledger lacks and marked read, one whose #date_read Calibre changed after the Ledger logged a
  // different read, and one the Ledger has read and owns on paper.
  const records: CalibreRecord[] = [
    { calibreId: 1, title: "Mistborn: The Final Empire", authors: ["Brandon Sanderson"], words: 214000, read: false, ledgerStatus: "to_read" },
    { calibreId: 2, title: "Piranesi", authors: ["Susanna Clarke"], words: 85000, read: true, dateRead: "2024-03-05", precision: "exact" },
    { calibreId: 3, title: "The Way of Kings", authors: ["Brandon Sanderson"], read: true, dateRead: "2024-01-10", precision: "exact", ledgerStatus: "read" },
    { calibreId: 4, title: "Warbreaker", authors: ["Brandon Sanderson"], read: null, dateRead: null, ledgerStatus: null, owned: null },
  ];

  beforeEach(async () => {
    await author("brandon-sanderson", "Brandon Sanderson");
    await book({ id: "mistborn", title: "Mistborn", authorId: "brandon-sanderson", calibreId: 1, words: 200000 });
    await status("mistborn", "to_read");
    await book({ id: "way-of-kings", title: "The Way of Kings", authorId: "brandon-sanderson", calibreId: 3 });
    await read("way-of-kings", "2023-08-02");
    await status("way-of-kings", "read", "2023-08-02");
    await book({ id: "warbreaker", title: "Warbreaker", authorId: "brandon-sanderson", calibreId: 4 });
    await read("warbreaker", "2022-05-01");
    await status("warbreaker", "read", "2022-05-01");
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('warbreaker', 'physical')`;
  });

  it("creates the new book with its one read, renames and recounts the matched book, and keeps the Ledger's reads", async () => {
    const result = await sync(payloadOf(records));

    const [piranesi] = await sql`SELECT b.id, b.calibre_id, b.word_count, b.word_count_source, a.name AS author
      FROM books b JOIN authors a ON a.id = b.author_id WHERE b.title = 'Piranesi'`;
    expect(piranesi).toMatchObject({ calibre_id: 2, word_count: 85000, word_count_source: "stated", author: "Susanna Clarke" });
    // Read, with its first read, as 1.18 loads one (owner, at the plan gate).
    expect(await sql`SELECT status, finished_on::text, finished_on_precision FROM book_status WHERE book_id = ${piranesi.id}`)
      .toEqual([{ status: "read", finished_on: "2024-03-05", finished_on_precision: "exact" }]);
    expect(await sql`SELECT finished_on::text, finished_on_precision, format FROM read_events WHERE book_id = ${piranesi.id}`)
      .toEqual([{ finished_on: "2024-03-05", finished_on_precision: "exact", format: "text" }]);

    expect(await sql`SELECT title, word_count, word_count_source FROM books WHERE id = 'mistborn'`)
      .toEqual([{ title: "Mistborn: The Final Empire", word_count: 214000, word_count_source: "stated" }]);

    // The Ledger's read stays; Calibre's changed date goes back out.
    expect(await sql`SELECT finished_on::text FROM read_events WHERE book_id = 'way-of-kings'`).toEqual([{ finished_on: "2023-08-02" }]);
    expect(result.report.out.filter((o) => o.calibreId === 3))
      .toEqual([{ calibreId: 3, bookId: "way-of-kings", title: "The Way of Kings", column: "#date_read", from: "2024-01-10", to: "2023-08-02" }]);

    // The four values for the book read in the Ledger.
    expect(result.holdings.find((h) => h.calibreId === 4)).toEqual({
      calibreId: 4, bookId: "warbreaker", read: true, finishedOn: "2022-05-01", precision: "exact",
      listenedOn: null, listenedPrecision: "none", status: "read", owned: ["physical"],
    });
    expect(result.report.out.filter((o) => o.calibreId === 4).map((o) => [o.column, o.from, o.to])).toEqual([
      ["#read", false, true], ["#date_read", null, "2022-05-01"], ["#ledger_status", null, "read"], ["#owned", [], ["physical"]],
    ]);

    // One log entry listing each change.
    const logs = await sql<{ id: number; report: SyncResult["report"] }[]>`SELECT id, report FROM calibre_syncs`;
    expect(logs).toHaveLength(1);
    expect(logs[0].id).toBe(result.id);
    expect(logs[0].report).toEqual(result.report);
    expect(result.report.in.map((c) => [c.kind, c.calibreId])).toEqual([["created", 2], ["updated", 1]]);
    expect(result.report.in.find((c) => c.calibreId === 1)!.changes).toEqual([
      { field: "title", from: "Mistborn", to: "Mistborn: The Final Empire" },
      { field: "word count", from: 200000, to: 214000 },
    ]);
  });

  it("a second run, after the command wrote the answer, changes nothing on either side and logs that", async () => {
    const first = await sync(payloadOf(records));
    const before = await snapshot();
    const second = await sync(payloadOf(written(records, first)));
    expect(second.report.in).toEqual([]);
    expect(second.report.out).toEqual([]);
    expect(await snapshot()).toEqual(before);
    expect(second.holdings).toEqual(first.holdings);
    const logs = await sql<{ report: SyncResult["report"] }[]>`SELECT report FROM calibre_syncs ORDER BY id`;
    expect(logs).toHaveLength(2);
    expect(logs[1].report.in).toEqual([]);
    expect(logs[1].report.out).toEqual([]);
  });

  it("names a missing #owned column and writes nothing to it", async () => {
    const result = await sync(payloadOf(records, { missingColumns: ["#owned"] }));
    expect(result.report.skippedColumns).toEqual(["#owned"]);
    expect(result.report.out.some((o) => o.column === "#owned")).toBe(false);
    expect(result.report.out.filter((o) => o.calibreId === 4).map((o) => o.column)).toEqual(["#read", "#date_read", "#ledger_status"]);
  });
});

describe("the gate and a bad body (AC-3)", () => {
  const records: CalibreRecord[] = [{ calibreId: 2, title: "Piranesi", authors: ["Susanna Clarke"] }];

  it("answers 401 without a session and writes nothing", async () => {
    session.user = null;
    const res = await post(payloadOf(records));
    expect(res.status).toBe(401);
    expect(await sql`SELECT id FROM books`).toEqual([]);
    expect(await sql`SELECT id FROM calibre_syncs`).toEqual([]);
  });

  it.each([
    ["no records", { calibreIds: [] }],
    ["an id outside calibreIds", { records, calibreIds: [9] }],
    ["an unknown column", { records, calibreIds: [2], missingColumns: ["#rating"] }],
    ["a malformed date", { records: [{ ...records[0], dateRead: "March 2024" }], calibreIds: [2] }],
    ["a day not on the calendar", { records: [{ ...records[0], read: true, dateRead: "2026-02-31" }], calibreIds: [2] }],
    ["the year 0000", { records: [{ ...records[0], read: true, dateRead: "0000" }], calibreIds: [2] }],
    ["one Calibre id sent twice", { records: [records[0], { ...records[0], title: "Piranesi Again" }], calibreIds: [2] }],
  ])("answers 400 for %s and writes nothing", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(await sql`SELECT id FROM books`).toEqual([]);
    expect(await sql`SELECT id FROM calibre_syncs`).toEqual([]);
  });
});

// The books cutover's first sync against production (task 1.26, 2026-12-01) was 8.1 MB, past Vercel's
// 4.5 MB request limit (413 FUNCTION_PAYLOAD_TOO_LARGE); gzipped it is 2.5 MB. The command sends it
// gzipped, and the route takes either.
describe("a gzipped body", () => {
  const records: CalibreRecord[] = [{ calibreId: 2, title: "Piranesi", authors: ["Susanna Clarke"], summary: "A house of statues. ".repeat(50) }];
  const gzipped = (body: Uint8Array | string, encoding = "gzip") => route.POST(new Request("http://ledger.test/api/calibre/sync", {
    method: "POST", headers: { "content-type": "application/json", "content-encoding": encoding }, body: body as BodyInit,
  }));

  it("is synced as the same body sent plain, one log row", async () => {
    const res = await gzipped(gzipSync(JSON.stringify(payloadOf(records))));
    expect(res.status).toBe(200);
    const result = await res.json() as SyncResult;
    expect(result.report.in.map((i) => [i.kind, i.title])).toEqual([["created", "Piranesi"]]);
    expect(await sql`SELECT title FROM books`).toEqual([{ title: "Piranesi" }]);
    expect(await sql`SELECT count(*)::int AS n FROM calibre_syncs`).toEqual([{ n: 1 }]);
  });

  it("answers 400 for a body that isn't gzip, and one that unpacks past the cap, and writes nothing", async () => {
    expect((await gzipped("not gzip at all")).status).toBe(400);
    const huge = gzipSync(Buffer.alloc(65 * 1024 * 1024, 32));
    expect((await gzipped(huge)).status).toBe(400);
    expect((await gzipped(gzipSync(JSON.stringify(payloadOf(records))), "br")).status).toBe(400);
    expect(await sql`SELECT id FROM books`).toEqual([]);
    expect(await sql`SELECT id FROM calibre_syncs`).toEqual([]);
  });
});

describe("what waits, and what is gone (AC-4)", () => {
  const near: CalibreRecord = { calibreId: 5, title: "The Way of Kings: Book One", authors: ["Brandon Sanderson"], words: 383389 };

  beforeEach(async () => {
    await author("brandon-sanderson", "Brandon Sanderson");
    await book({ id: "way-of-kings", title: "The Way of Kings", authorId: "brandon-sanderson" });
    await status("way-of-kings", "to_read");
  });

  it("holds a near spelling, creating nothing; a merge applies on the next run, which never asks again", async () => {
    const first = await sync(payloadOf([near]));
    expect(first.report.waiting).toEqual([{
      kind: "near spelling", calibreId: 5, title: "The Way of Kings: Book One", author: "Brandon Sanderson",
      bookId: "way-of-kings", bookTitle: "The Way of Kings", similarity: expect.any(Number),
    }]);
    expect(first.report.in).toEqual([]);
    expect(first.holdings).toEqual([]);
    expect((await sql`SELECT id FROM books`).map((r) => r.id)).toEqual(["way-of-kings"]);

    expect(await writes.decideCalibrePair(5, "merge", "way-of-kings")).toBe(true);
    const second = await sync(payloadOf([near]));
    expect(second.report.waiting).toEqual([]);
    expect(await sql`SELECT id, title, calibre_id, word_count FROM books`)
      .toEqual([{ id: "way-of-kings", title: "The Way of Kings: Book One", calibre_id: 5, word_count: 383389 }]);
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'way-of-kings'`).toEqual([{ status: "to_read" }]);

    const third = await sync(payloadOf([near]));
    expect(third.report.waiting).toEqual([]);
    expect(third.report.in).toEqual([]);
  });

  it("a separate decision creates Calibre's book at Unlisted beside the Ledger's", async () => {
    await sync(payloadOf([near]));
    expect(await writes.decideCalibrePair(5, "separate", null)).toBe(true);
    const result = await sync(payloadOf([near]));
    expect(result.report.waiting).toEqual([]);
    expect(await sql`SELECT b.title, b.calibre_id, s.status FROM books b JOIN book_status s ON s.book_id = b.id ORDER BY b.title`)
      .toEqual([
        { title: "The Way of Kings", calibre_id: null, status: "to_read" },
        { title: "The Way of Kings: Book One", calibre_id: 5, status: "unlisted" },
      ]);
  });

  it("a merge into a missing book is refused", async () => {
    expect(await writes.decideCalibrePair(5, "merge", "no-such-book")).toBe(false);
    expect(await sql`SELECT * FROM calibre_decisions`).toEqual([]);
  });

  it("one title under another author waits too", async () => {
    const result = await sync(payloadOf([{ calibreId: 6, title: "The Way of Kings", authors: ["Someone Else"] }]));
    expect(result.report.waiting.map((w) => [w.kind, w.bookId])).toEqual([["same title", "way-of-kings"]]);
    expect((await sql`SELECT id FROM books`).length).toBe(1);
  });

  it("a book whose Calibre id has left Calibre stays live and is listed", async () => {
    await book({ id: "elantris", title: "Elantris", authorId: "brandon-sanderson", calibreId: 9 });
    const result = await sync(payloadOf([]));
    expect(result.report.gone).toEqual([{ bookId: "elantris", title: "Elantris", calibreId: 9 }]);
    expect(await sql`SELECT deleted_at, calibre_id FROM books WHERE id = 'elantris'`).toEqual([{ deleted_at: null, calibre_id: 9 }]);
  });

  it("two Calibre books on one Ledger book: the second waits and writes nothing", async () => {
    await book({ id: "elantris", title: "Elantris", authorId: "brandon-sanderson", calibreId: 9 });
    // Calibre id 9 is still in the library, unchanged (not sent); id 10 is a second copy.
    const result = await sync(payloadOf([{ calibreId: 10, title: "Elantris", authors: ["Brandon Sanderson"], words: 1 }],
      { calibreIds: [9, 10] }));
    expect(result.report.waiting.map((w) => [w.kind, w.calibreId, w.bookId])).toEqual([["two calibre books", 10, "elantris"]]);
    expect(result.report.gone).toEqual([]);
    expect(await sql`SELECT calibre_id, word_count FROM books WHERE id = 'elantris'`).toEqual([{ calibre_id: 9, word_count: null }]);
  });

  it("two merges into one Ledger book in one run: the first takes it, the second waits", async () => {
    const other: CalibreRecord = { calibreId: 6, title: "The Way of Kings (Leatherbound)", authors: ["Brandon Sanderson"], words: 2 };
    expect(await writes.decideCalibrePair(5, "merge", "way-of-kings")).toBe(true);
    expect(await writes.decideCalibrePair(6, "merge", "way-of-kings")).toBe(true);
    const result = await sync(payloadOf([near, other]));
    expect(result.report.waiting.map((w) => [w.kind, w.calibreId, w.bookId])).toEqual([["two calibre books", 6, "way-of-kings"]]);
    expect(await sql`SELECT title, calibre_id, word_count FROM books`)
      .toEqual([{ title: "The Way of Kings: Book One", calibre_id: 5, word_count: 383389 }]);
  });
});

describe("what Calibre owns of a book (D-87, D-90)", () => {
  beforeEach(async () => {
    await author("brandon-sanderson", "Brandon Sanderson");
    await book({ id: "mistborn", title: "Mistborn", authorId: "brandon-sanderson", calibreId: 1, words: 200000 });
    await status("mistborn", "to_read");
  });

  it("two series whose names differ in punctuation alone keep their own books (task 5.19, AC-5)", async () => {
    await sql`INSERT INTO book_series (id, name, author_id) VALUES ('foo-x', 'Foo.', 'brandon-sanderson'), ('foo', 'Foo', 'brandon-sanderson')`;
    await book({ id: "one", title: "One", authorId: "brandon-sanderson", calibreId: 2 });
    await sql`UPDATE books SET series_id = 'foo', series_position = 1 WHERE id = 'mistborn'`;
    await sql`UPDATE books SET series_id = 'foo-x', series_position = 1 WHERE id = 'one'`;
    const rec = (calibreId: number, title: string, series: string): CalibreRecord =>
      ({ calibreId, title, authors: ["Brandon Sanderson"], series, seriesIndex: 1 });
    const where = async () => (await sql`SELECT id, series_id FROM books ORDER BY id`).map((r) => [r.id, r.series_id]);
    const result = await sync(payloadOf([rec(1, "Mistborn", "Foo"), rec(2, "One", "Foo.")]));
    expect(await where()).toEqual([["mistborn", "foo"], ["one", "foo-x"]]);
    expect(result.report.in.flatMap((r) => r.changes).filter((c) => c.field.startsWith("series"))).toEqual([]);
    // Two of one name: each book stays where it is.
    await sql`UPDATE book_series SET name = 'Foo' WHERE id = 'foo-x'`;
    await sync(payloadOf([rec(1, "Mistborn", "Foo"), rec(2, "One", "Foo")]));
    expect(await where()).toEqual([["mistborn", "foo"], ["one", "foo-x"]]);
    await sql`UPDATE book_series SET name = 'Foo.' WHERE id = 'foo-x'`;
    // A spelling neither has is the loose match it always was: no third series, and nobody moves.
    await sync(payloadOf([rec(1, "Mistborn", "Foo!"), rec(2, "One", "Foo!")]));
    expect(await where()).toEqual([["mistborn", "foo"], ["one", "foo-x"]]);
    // A book Calibre adds, or moves, goes to the exact name.
    await sync(payloadOf([rec(1, "Mistborn", "Foo."), rec(2, "One", "Foo."), rec(3, "Two", "Foo.")]));
    expect((await where()).map(([, series]) => series)).toEqual(["foo-x", "foo-x", "foo-x"]);
    expect(await sql`SELECT id FROM book_series`).toHaveLength(2);
  });

  it("a new author whose id three others hold takes the next one free (task 6.75)", async () => {
    await author("jane-doe", "Someone Else");
    await author("jane-doe-x", "A Third");
    await author("jane-doe-x-x", "A Fourth");
    await sync(payloadOf([{ calibreId: 7, title: "A Book of Her Own", authors: ["Jane Doe"] }]));
    expect(await sql`SELECT id FROM authors WHERE name = 'Jane Doe'`).toEqual([{ id: "jane-doe-x-x-x" }]);
    expect(await sql`SELECT author_id FROM books WHERE calibre_id = 7`).toEqual([{ author_id: "jane-doe-x-x-x" }]);
  });

  it("replaces the series, subseries, universe and genres, and leaves out what the payload leaves out", async () => {
    const rec: CalibreRecord = {
      calibreId: 1, title: "Mistborn", authors: ["Brandon Sanderson"], series: "Mistborn", seriesIndex: 1,
      subseries: "Era One", subseriesIndex: 1, superseries: "Cosmere", superseriesIndex: 5,
      genres: ["Fantasy.Epic Fantasy", "fantasy.epic fantasy", "Fantasy"],
    };
    const result = await sync(payloadOf([rec]));
    expect(await sql`SELECT b.series_position, s.name AS series, ss.name AS subseries, b.subseries_position,
        u.name AS universe, b.universe_position, b.word_count
      FROM books b JOIN book_series s ON s.id = b.series_id JOIN book_subseries ss ON ss.id = b.subseries_id
      JOIN book_universes u ON u.id = b.universe_id WHERE b.id = 'mistborn'`).toEqual([{
      series_position: 1, series: "Mistborn", subseries: "Era One", subseries_position: 1, universe: "Cosmere",
      universe_position: 5, word_count: 200000,
    }]);
    expect((await sql`SELECT genre FROM book_genres WHERE book_id = 'mistborn' ORDER BY genre`).map((r) => r.genre))
      .toEqual(["Fantasy", "Fantasy.Epic Fantasy"]);
    expect(result.report.in[0].changes.map((c) => c.field))
      .toEqual(["series", "series index", "subseries", "subseries index", "universe", "universe position", "genres"]);

    // Calibre cleared the series: the book leaves it, and its subseries with it.
    const cleared = await sync(payloadOf([{ ...rec, series: null, subseries: null }]));
    expect(await sql`SELECT series_id, series_position, subseries_id FROM books WHERE id = 'mistborn'`)
      .toEqual([{ series_id: null, series_position: null, subseries_id: null }]);
    expect(cleared.report.in[0].changes.map((c) => c.field)).toEqual(["series", "series index", "subseries", "subseries index"]);
  });

  it("stores the comments as the summary and the tags as the subjects; none is NULL; the log names no text (task 3.5)", async () => {
    const rec: CalibreRecord = {
      calibreId: 1, title: "Mistborn", authors: ["Brandon Sanderson"],
      summary: "  The Final Empire.\n\nA heist.  ", tags: ["Heist", "fantasy", "Fantasy", " Allomancy "],
    };
    const first = await sync(payloadOf([
      rec,
      { calibreId: 2, title: "Elantris", authors: ["Brandon Sanderson"], summary: "Fallen city.", tags: ["Cosmere"] },
      { calibreId: 3, title: "Warbreaker", authors: ["Brandon Sanderson"], summary: null, tags: [] },
    ]));
    expect(await sql`SELECT calibre_id, summary, subjects FROM books ORDER BY calibre_id`).toEqual([
      { calibre_id: 1, summary: "The Final Empire.\n\nA heist.", subjects: ["Allomancy", "fantasy", "Heist"] },
      { calibre_id: 2, summary: "Fallen city.", subjects: ["Cosmere"] }, // created
      { calibre_id: 3, summary: null, subjects: null },
    ]);
    const mistborn = first.report.in.find((c) => c.bookId === "mistborn")!;
    expect(mistborn.changes).toEqual([
      { field: "summary", from: null, to: "5 words" },
      { field: "subjects", from: null, to: ["Allomancy", "fantasy", "Heist"] },
    ]);
    expect(JSON.stringify(first.report)).not.toContain("Final Empire");
    expect((await sql`SELECT report::text AS r FROM calibre_syncs`).map((r) => r.r).join()).not.toContain("Final Empire");

    // The same again changes nothing; Calibre clearing them clears them; a record without the fields leaves them.
    const again = await sync(payloadOf([rec]));
    expect(again.report.in).toEqual([]);
    await sync(payloadOf([{ ...rec, summary: "", tags: [] }]));
    expect(await sql`SELECT summary, subjects FROM books WHERE id = 'mistborn'`).toEqual([{ summary: null, subjects: null }]);
    await sql`UPDATE books SET summary = 'Kept.', subjects = ${["Kept"]} WHERE id = 'mistborn'`;
    await sync(payloadOf([{ calibreId: 1, title: "Mistborn", authors: ["Brandon Sanderson"] }]));
    expect(await sql`SELECT summary, subjects FROM books WHERE id = 'mistborn'`).toEqual([{ summary: "Kept.", subjects: ["Kept"] }]);
  });

  it("refuses a summary that isn't text", async () => {
    const res = await post(payloadOf([{ calibreId: 1, title: "Mistborn", authors: [], summary: 5 } as unknown as CalibreRecord]));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "records[0].summary must be text or null" });
  });

  it("a record repeating an earlier one's title and author is skipped, as calibre.py skips it", async () => {
    const result = await sync(payloadOf([
      { calibreId: 1, title: "Mistborn", authors: ["Brandon Sanderson"] },
      { calibreId: 11, title: "Mistborn", authors: ["Brandon Sanderson"], words: 1 },
    ]));
    expect(result.report.skipped).toEqual([{ reason: "repeats a title and author", calibreId: 11, title: "Mistborn" }]);
    expect(await sql`SELECT id, word_count FROM books`).toEqual([{ id: "mistborn", word_count: 200000 }]);
  });

  it("skips a book removed in the Ledger and lists it, never creating it again", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'mistborn'`;
    const result = await sync(payloadOf([{ calibreId: 1, title: "Mistborn", authors: ["Brandon Sanderson"], words: 1 }]));
    expect(result.report.skipped).toEqual([{ reason: "removed in the Ledger", calibreId: 1, title: "Mistborn" }]);
    expect(result.holdings).toEqual([]);
    expect(await sql`SELECT id, word_count, deleted_at IS NOT NULL AS removed FROM books`)
      .toEqual([{ id: "mistborn", word_count: 200000, removed: true }]);
  });

  it("skips a comic and lists it", async () => {
    const result = await sync(payloadOf([{ calibreId: 7, title: "Saga Volume 1", authors: ["Brian K. Vaughan"], type: "Comic" }]));
    expect(result.report.skipped).toEqual([{ reason: "comic", calibreId: 7, title: "Saga Volume 1" }]);
    expect((await sql`SELECT id FROM books`).map((r) => r.id)).toEqual(["mistborn"]);
  });

  it("a new Fan Fiction book keeps its type, and a year-only read is July 1st approximate", async () => {
    await sync(payloadOf([{ calibreId: 8, title: "A Story", authors: ["A Fan"], type: "Fan Fiction", read: true, dateRead: "2019", precision: "approximate" }]));
    expect(await sql`SELECT b.book_type, r.finished_on::text, r.finished_on_precision FROM books b
      JOIN read_events r ON r.book_id = b.id WHERE b.calibre_id = 8`)
      .toEqual([{ book_type: "Fan Fiction", finished_on: "2019-07-01", finished_on_precision: "approximate" }]);
  });

  it("a new book's read with a day Calibre calls approximate, a month and year, stays approximate", async () => {
    await sync(payloadOf([{ calibreId: 9, title: "Elantris", authors: ["Brandon Sanderson"], read: true, dateRead: "2019-03-01", precision: "approximate" }]));
    expect(await sql`SELECT r.finished_on::text, r.finished_on_precision, s.finished_on_precision AS status_precision
      FROM books b JOIN read_events r ON r.book_id = b.id JOIN book_status s ON s.book_id = b.id WHERE b.calibre_id = 9`)
      .toEqual([{ finished_on: "2019-03-01", finished_on_precision: "approximate", status_precision: "approximate" }]);
  });
});

describe("a new book's page count (D-130)", () => {
  /** A Typesense search answer holding one book. */
  const hit = (id: number, title: string, author: string, pages: number | null) => ({
    found: 1, page: 1, hits: [{ document: {
      id: String(id), title, subtitle: null, author_names: [author], compilation: false, users_count: 100,
      release_year: 2020, pages, image: { url: `https://assets.hardcover.app/edition/${id}/x.jpeg` },
      featured_series: {}, series_names: [],
    } }],
  });

  beforeEach(async () => {
    process.env.HARDCOVER_API_TOKEN = "hc-test-token";
    for (const [key, body] of [
      ["search:piranesi susanna clarke", hit(444001, "Piranesi", "Susanna Clarke", 272)],
      ["search:small gods terry pratchett", hit(555002, "Small Gods", "Terry Pratchett", null)],
      ["search:a book nobody knows no one", { found: 0, page: 1, hits: [] }],
    ] as const) {
      await sql`INSERT INTO hardcover_cache (key, body) VALUES (${key}, ${sql.json(body)})`;
    }
  });

  it("takes Hardcover's count over Calibre's #pages, Calibre's when Hardcover has none, and waits when it can't ask", async () => {
    const result = await sync(payloadOf([
      { calibreId: 2, title: "Piranesi", authors: ["Susanna Clarke"], pages: 310 },
      { calibreId: 3, title: "Small Gods", authors: ["Terry Pratchett"], pages: 420 },
      { calibreId: 4, title: "A Book Nobody Knows", authors: ["No One"], pages: 150 },
      { calibreId: 5, title: "Not Cached", authors: ["Some Author"], pages: 99 },
    ]));
    expect(await sql`SELECT calibre_id, page_count, hardcover_id FROM books ORDER BY calibre_id`).toEqual([
      { calibre_id: 2, page_count: 272, hardcover_id: 444001 },
      { calibre_id: 3, page_count: 420, hardcover_id: 555002 },
      { calibre_id: 4, page_count: 150, hardcover_id: null },
      // The network failed: NULL, for the backfill, which fills only what is empty.
      { calibre_id: 5, page_count: null, hardcover_id: null },
    ]);
    expect(result.report.notes).toEqual(["Not Cached: Hardcover wasn't asked, so its page count waits for the backfill"]);
  });

  it("looks up at most MAX_LOOKUPS books; the rest wait for the backfill", async () => {
    const { syncCalibre } = await import("../src/db/calibre-sync");
    const result = await syncCalibre(USER, payloadOf([
      { calibreId: 2, title: "Piranesi", authors: ["Susanna Clarke"], pages: 310 },
      { calibreId: 3, title: "Small Gods", authors: ["Terry Pratchett"], pages: 420 },
    ]), { maxLookups: 1 });
    expect(await sql`SELECT calibre_id, page_count FROM books ORDER BY calibre_id`)
      .toEqual([{ calibre_id: 2, page_count: 272 }, { calibre_id: 3, page_count: null }]);
    expect(result.report.notes).toEqual(["Small Gods: Hardcover wasn't asked, so its page count waits for the backfill"]);
  });
});

describe("a sync whose lookups run out of time", () => {
  it("creates every book, and those it had no time to ask about wait for the backfill", async () => {
    process.env.HARDCOVER_API_TOKEN = "hc-test-token";
    await sql`DELETE FROM hardcover_cache`;
    const { syncCalibre } = await import("../src/db/calibre-sync");
    const began = Date.now();
    let clock = began;
    let asked = 0;
    const now = vi.spyOn(Date, "now").mockImplementation(() => clock);
    vi.stubGlobal("fetch", vi.fn(async () => { asked++; clock += 10_000; throw new DOMException("timed out", "TimeoutError"); }));
    try {
      const records = Array.from({ length: 20 }, (_, i) => ({ calibreId: i + 1, title: `Slow Book ${i + 1}`, authors: ["Some Author"] }));
      await syncCalibre(USER, payloadOf(records), { sleep: async (ms) => { clock += ms; } });
      expect(asked).toBeLessThan(8);
      expect(clock - began).toBeLessThan(75_000);
      expect((await sql`SELECT count(*)::int AS n FROM books`)[0].n).toBe(20);
    } finally {
      now.mockRestore();
    }
  });
});

describe("a year-only date read (task 4.4b)", () => {
  // `missingColumns` is empty throughout (payloadOf's default): no column is skipped, as once
  // CALIBRE_SYNC_READS is on. Calibre shows 2024 alone; the Ledger holds a day in some year.
  const yearOnly = (extra: Partial<CalibreRecord> = {}): CalibreRecord => ({
    calibreId: 7, title: "Piranesi", authors: ["Susanna Clarke"], read: true, dateRead: "2024", precision: "approximate",
    ledgerStatus: "read", ...extra,
  });
  const dateWrites = (r: SyncResult) => r.report.out.filter((o) => o.column === "#date_read");

  beforeEach(async () => {
    await author("susanna-clarke", "Susanna Clarke");
    await book({ id: "piranesi", title: "Piranesi", authorId: "susanna-clarke", calibreId: 7 });
  });

  async function finishedOn(day: string) {
    await read("piranesi", day);
    await status("piranesi", "read", day);
  }

  it("is in step with a Ledger finish in that year, on the first run and the second", async () => {
    await finishedOn("2024-03-14");
    const records = [yearOnly()];
    const first = await sync(payloadOf(records));
    expect(dateWrites(first)).toEqual([]);
    expect(first.report.out).toEqual([]);
    const second = await sync(payloadOf(written(records, first)));
    expect(dateWrites(second)).toEqual([]);
    const logs = await sql<{ report: SyncResult["report"] }[]>`SELECT report FROM calibre_syncs ORDER BY id`;
    expect(logs.map((l) => l.report.out.filter((o) => o.column === "#date_read"))).toEqual([[], []]);
    expect(await sql`SELECT finished_on::text, finished_on_precision FROM read_events WHERE book_id = 'piranesi'`)
      .toEqual([{ finished_on: "2024-03-14", finished_on_precision: "exact" }]);
  });

  it("goes out as the Ledger's day when the finish is in another year", async () => {
    await finishedOn("2023-11-02");
    const result = await sync(payloadOf([yearOnly()]));
    expect(dateWrites(result)).toEqual([
      { calibreId: 7, bookId: "piranesi", title: "Piranesi", column: "#date_read", from: "2024-07-01", to: "2023-11-02" },
    ]);
  });

  it("is written as before when Calibre's date is a day, not a year", async () => {
    await finishedOn("2024-03-14");
    const result = await sync(payloadOf([yearOnly({ dateRead: "2024-07-01", precision: "exact" })]));
    expect(dateWrites(result).map((o) => [o.from, o.to])).toEqual([["2024-07-01", "2024-03-14"]]);
  });

  it("is written when Calibre's date is a month and year: the stored day is compared", async () => {
    await finishedOn("2024-03-14");
    const result = await sync(payloadOf([yearOnly({ dateRead: "2024-03-10", precision: "approximate" })]));
    expect(dateWrites(result).map((o) => [o.from, o.to])).toEqual([["2024-03-10", "2024-03-14"]]);
  });

  it("never hides a missing finish: a read with no date clears the column as today", async () => {
    await status("piranesi", "read");
    const result = await sync(payloadOf([yearOnly()]));
    expect(result.report.out.filter((o) => o.column === "#read" || o.column === "#date_read").map((o) => [o.column, o.from, o.to]))
      .toEqual([["#date_read", "2024-07-01", null]]);
  });

  it("never hides a missing finish: a book with no read at all changes #read and clears the date", async () => {
    const result = await sync(payloadOf([yearOnly()]));
    expect(result.report.out.filter((o) => o.column === "#read" || o.column === "#date_read").map((o) => [o.column, o.from, o.to]))
      .toEqual([["#read", true, false], ["#date_read", "2024-07-01", null]]);
  });

  it("makes a book new to the Ledger one read on July 1st, approximate", async () => {
    const records = [yearOnly({ calibreId: 8, title: "Jonathan Strange", authors: ["Susanna Clarke"] })];
    const result = await sync(payloadOf(records));
    expect(result.report.in.map((c) => [c.kind, c.calibreId])).toEqual([["created", 8]]);
    expect(await sql`SELECT r.finished_on::text, r.finished_on_precision FROM read_events r JOIN books b ON b.id = r.book_id
      WHERE b.calibre_id = 8`).toEqual([{ finished_on: "2024-07-01", finished_on_precision: "approximate" }]);
    expect(dateWrites(result)).toEqual([]);
  });
});

describe("a new author (task 4.6b)", () => {
  // The Ledger knows Susanna Clarke (with one Calibre book, Piranesi) and has never heard of Ann Leckie.
  beforeEach(async () => {
    await author("susanna-clarke", "Susanna Clarke");
    await book({ id: "piranesi", title: "Piranesi", authorId: "susanna-clarke", calibreId: 20, words: 80000 });
    await status("piranesi", "to_read");
  });

  const leckie = (calibreId: number, title: string): CalibreRecord => ({ calibreId, title, authors: ["Ann Leckie"], read: false });
  const strange: CalibreRecord = { calibreId: 22, title: "Jonathan Strange & Mr Norrell", authors: ["Susanna Clarke"], read: false };
  const created = (r: SyncResult) => r.report.in.filter((c) => c.kind === "created");

  it("the Check: a book by an author the Ledger lacks says newAuthor true, one by a known author false (AC-1)", async () => {
    const result = await sync(payloadOf([leckie(21, "Ancillary Justice"), strange]));
    expect(created(result).map((c) => [c.calibreId, c.newAuthor])).toEqual([[21, true], [22, false]]);
    // The stored report says the same: the page reads it from the log.
    const [log] = await sql<{ report: SyncResult["report"] }[]>`SELECT report FROM calibre_syncs`;
    expect(log.report.in.filter((c) => c.kind === "created").map((c) => c.newAuthor)).toEqual([true, false]);
  });

  it("two books by one new author both say newAuthor: the author is new to the run; an update carries no key (AC-2)", async () => {
    const renamed: CalibreRecord = { calibreId: 20, title: "Piranesi: A Novel", authors: ["Susanna Clarke"], words: 85000, read: false };
    const result = await sync(payloadOf([leckie(21, "Ancillary Justice"), leckie(23, "Ancillary Sword"), renamed]));
    expect(created(result).map((c) => [c.calibreId, c.newAuthor])).toEqual([[21, true], [23, true]]);
    const updated = result.report.in.filter((c) => c.kind === "updated");
    expect(updated.map((c) => c.calibreId)).toEqual([20]);
    expect(Object.keys(updated[0])).not.toContain("newAuthor");
    // One author row for the two books: the second found the author the first created.
    expect(await sql`SELECT count(*)::int AS n FROM authors WHERE name = 'Ann Leckie'`).toEqual([{ n: 1 }]);
  });

  it("writes no new column and no new row: the same rows as before, the report differing only by newAuthor (AC-3)", async () => {
    const count = async () => {
      const [r] = await sql<{ books: number; authors: number; syncs: number }[]>`SELECT
        (SELECT count(*)::int FROM books) AS books, (SELECT count(*)::int FROM authors) AS authors,
        (SELECT count(*)::int FROM calibre_syncs) AS syncs`;
      return r;
    };
    const before = await count();
    const result = await sync(payloadOf([leckie(21, "Ancillary Justice"), strange]));
    // What the sync wrote before this change for this payload: two books, one author (Ann Leckie), one log row.
    expect(await count()).toEqual({ books: before.books + 2, authors: before.authors + 1, syncs: before.syncs + 1 });
    // Each created entry is the five keys it always had, plus newAuthor and nothing else.
    for (const c of created(result)) {
      expect(Object.keys(c).sort()).toEqual(["bookId", "calibreId", "changes", "kind", "newAuthor", "title"]);
    }
    // No column of books or authors holds it (hard rule 2).
    expect(await sql`SELECT column_name FROM information_schema.columns
      WHERE table_name IN ('books', 'authors') AND column_name ILIKE '%new%author%'`).toEqual([]);
  });
});

describe("a wanted book Calibre has (task 5.7b, D-185)", () => {
  // The owner waits for The Strength of the Few (a release, no status: Coming out lists it) and has
  // Wind and Truth To read. Both land in Calibre, matched by title and author: the sync gives each its id.
  const TODAY = "2026-11-29";
  const wanted: CalibreRecord = { calibreId: 30, title: "The Strength of the Few", authors: ["James Islington"], read: false };
  const planned: CalibreRecord = { calibreId: 31, title: "Wind and Truth", authors: ["Brandon Sanderson"], read: false };
  const statusChange = { field: "status", from: null, to: "unlisted" };
  const comingOut = async () => (await queries.wantedReleases(USER, TODAY)).map((r) => r.id);

  beforeEach(async () => {
    await author("james-islington", "James Islington");
    await author("brandon-sanderson", "Brandon Sanderson");
    await book({ id: "strength-of-the-few", title: "The Strength of the Few", authorId: "james-islington" });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('strength-of-the-few', '2026-11-11')`;
    await book({ id: "wind-and-truth", title: "Wind and Truth", authorId: "brandon-sanderson" });
    await status("wind-and-truth", "to_read");
  });

  it("the Check's sync clauses: the wanted book becomes Unlisted, listed under in; leaves Coming out for the Library's Unlisted; a To read book keeps its status (AC-1)", async () => {
    expect(await comingOut()).toEqual(["strength-of-the-few"]);

    const result = await sync(payloadOf([wanted, planned]));

    expect(await sql`SELECT book_id, status, finished_on, finished_on_precision FROM book_status ORDER BY book_id`).toEqual([
      { book_id: "strength-of-the-few", status: "unlisted", finished_on: null, finished_on_precision: "none" },
      { book_id: "wind-and-truth", status: "to_read", finished_on: null, finished_on_precision: "none" },
    ]);
    const entry = (bookId: string) => result.report.in.find((c) => c.bookId === bookId);
    expect(entry("strength-of-the-few")).toMatchObject({ kind: "updated", calibreId: 30, title: "The Strength of the Few" });
    expect(entry("strength-of-the-few")!.changes).toContainEqual(statusChange);
    expect(entry("wind-and-truth")!.changes.some((c) => c.field === "status")).toBe(false);
    // The stored log says the same: the Calibre page reads it from there.
    const [log] = await sql<{ report: SyncResult["report"] }[]>`SELECT report FROM calibre_syncs`;
    expect(log.report.in.find((c) => c.bookId === "strength-of-the-few")!.changes).toContainEqual(statusChange);

    expect(await comingOut()).toEqual([]);
    expect((await queries.listBooks(USER, { status: "unlisted" })).map((b) => b.id)).toEqual(["strength-of-the-few"]);
    // And the status goes back to Calibre as the Ledger now holds it.
    expect(result.holdings.find((h) => h.calibreId === 30)!.status).toBe("unlisted");
  });

  it("a wanted book Calibre marks read gets what today's sync gives a matched read: no unlisted row over it (AC-2)", async () => {
    const result = await sync(payloadOf([{ ...wanted, read: true, dateRead: "2026-11-20", precision: "exact" }]));
    expect(await sql`SELECT * FROM book_status WHERE book_id = 'strength-of-the-few'`).toEqual([]);
    expect(await sql`SELECT * FROM read_events WHERE book_id = 'strength-of-the-few'`).toEqual([]);
    expect(result.report.in.flatMap((c) => c.changes).some((c) => c.field === "status" || c.field === "read")).toBe(false);
    // Today's rule for a matched book: Calibre's id and data come in, the Ledger's reads and status stay.
    expect(await sql`SELECT calibre_id FROM books WHERE id = 'strength-of-the-few'`).toEqual([{ calibre_id: 30 }]);
    expect(result.holdings.find((h) => h.calibreId === 30)).toMatchObject({ read: false, status: null });
    expect(await comingOut()).toEqual(["strength-of-the-few"]);
  });

  it("the same sync run twice: the second writes nothing for the book and lists nothing under in (AC-3)", async () => {
    const records = [wanted, planned];
    const first = await sync(payloadOf(records));
    expect(first.report.in.find((c) => c.bookId === "strength-of-the-few")!.changes).toContainEqual(statusChange);
    const before = await snapshot();
    const second = await sync(payloadOf(records));
    expect(await snapshot()).toEqual(before);
    expect(second.report.in).toEqual([]);
    expect(await sql`SELECT status FROM book_status WHERE book_id = 'strength-of-the-few'`).toEqual([{ status: "unlisted" }]);
  });
});

describe("#listened_date: the latest listen's finish goes out (task 4.4c, D-184)", () => {
  // `missingColumns` is empty unless a test says otherwise: no column held, as once CALIBRE_SYNC_READS
  // is on (the command holds it before then; test/calibre-sync-command.test.ts proves that side).
  const heard: CalibreRecord = { calibreId: 40, title: "Piranesi", authors: ["Susanna Clarke"], read: true, ledgerStatus: "read" };
  const seen: CalibreRecord = { calibreId: 41, title: "Jonathan Strange", authors: ["Susanna Clarke"], read: true, ledgerStatus: "read" };
  const listenWrites = (r: SyncResult) => r.report.out.filter((o) => o.column === "#listened_date");

  async function finished(bookId: string, on: string | null, format: "text" | "audio", precision = on ? "exact" : "none") {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, ${bookId}, ${on}, ${precision}, ${format})`;
  }

  beforeEach(async () => {
    await author("susanna-clarke", "Susanna Clarke");
    await book({ id: "piranesi", title: "Piranesi", authorId: "susanna-clarke", calibreId: 40 });
    await book({ id: "jonathan-strange", title: "Jonathan Strange", authorId: "susanna-clarke", calibreId: 41 });
  });

  it("the Check's write clauses: a text read 2026-03-01 and a listen 2026-05-02 give #date_read and #listened_date 2026-05-02; a text read alone gives no #listened_date (AC-1)", async () => {
    await finished("piranesi", "2026-03-01", "text");
    await finished("piranesi", "2026-05-02", "audio");
    await status("piranesi", "read", "2026-05-02");
    await finished("jonathan-strange", "2026-03-01", "text");
    await status("jonathan-strange", "read", "2026-03-01");
    const records = [heard, seen];

    const first = await sync(payloadOf(records));

    expect(first.holdings.map((h) => [h.calibreId, h.finishedOn, h.listenedOn, h.listenedPrecision])).toEqual([
      [40, "2026-05-02", "2026-05-02", "exact"],
      [41, "2026-03-01", null, "none"],
    ]);
    expect(first.report.out.filter((o) => o.calibreId === 40).map((o) => [o.column, o.from, o.to])).toEqual([
      ["#date_read", null, "2026-05-02"], ["#listened_date", null, "2026-05-02"],
    ]);
    expect(first.report.out.filter((o) => o.calibreId === 41).map((o) => o.column)).toEqual(["#date_read"]);
    expect(first.report.skippedColumns).toEqual([]);

    // The command writes it; the next run finds the two sides alike, and nothing in the Ledger moved.
    const before = await snapshot();
    const second = await sync(payloadOf(written(records, first)));
    expect(second.report.out).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it("the latest listen by finish, not the newest row: an older listen logged later doesn't go out", async () => {
    await finished("piranesi", "2026-05-02", "audio");
    await finished("piranesi", "2025-01-09", "audio");
    await finished("piranesi", null, "audio");
    await status("piranesi", "read", "2026-05-02");
    const result = await sync(payloadOf([{ ...heard, dateRead: "2026-05-02", precision: "exact" }]));
    expect(listenWrites(result).map((o) => [o.from, o.to])).toEqual([[null, "2026-05-02"]]);
  });

  it("a book with no dated listen clears Calibre's #listened_date", async () => {
    await finished("piranesi", null, "audio");
    await finished("piranesi", "2026-03-01", "text");
    await status("piranesi", "read", "2026-03-01");
    const result = await sync(payloadOf([{ ...heard, dateRead: "2026-03-01", precision: "exact", dateListened: "2025-10-04", listenedPrecision: "exact" }]));
    expect(listenWrites(result).map((o) => [o.from, o.to])).toEqual([["2025-10-04", null]]);
  });

  it("a year-only #listened_date in step with an approximate listen in that year writes nothing (AC-4, 4.4b's rule)", async () => {
    await finished("piranesi", "2025-07-01", "audio", "approximate");
    await status("piranesi", "read");
    const records = [{ ...heard, dateRead: "2025", precision: "approximate" as const, dateListened: "2025", listenedPrecision: "approximate" as const }];
    const first = await sync(payloadOf(records));
    expect(first.holdings[0]).toMatchObject({ listenedOn: "2025-07-01", listenedPrecision: "approximate" });
    expect(listenWrites(first)).toEqual([]);
    expect(first.report.out).toEqual([]);
    // In another year it goes out as the Ledger's day, as #date_read does: on a run with no record
    // (AC-4's first run). With the first run's record, Calibre's change would come in (D-184, below).
    await sql`DELETE FROM calibre_sync_reads`;
    const other = await sync(payloadOf([{ ...records[0], dateRead: "2024", dateListened: "2024" }]));
    expect(listenWrites(other).map((o) => [o.from, o.to])).toEqual([["2024-07-01", "2025-07-01"]]);
  });

  it("a library without #listened_date: named in the log, nothing written to it, the rest written (AC-1)", async () => {
    await finished("piranesi", "2026-05-02", "audio");
    await status("piranesi", "read", "2026-05-02");
    const result = await sync(payloadOf([heard], { missingColumns: ["#listened_date"] }));
    expect(result.report.skippedColumns).toEqual(["#listened_date"]);
    expect(listenWrites(result)).toEqual([]);
    expect(result.report.out.map((o) => o.column)).toEqual(["#date_read"]);
  });

  it("refuses a #listened_date that isn't a real date or year, or a precision that isn't one", async () => {
    for (const bad of [{ dateListened: "2026-02-30" }, { dateListened: 2026 }, { listenedPrecision: "roughly" }]) {
      const res = await post(payloadOf([{ ...heard, ...bad } as unknown as CalibreRecord]));
      expect(res.status).toBe(400);
    }
    expect(await sql`SELECT * FROM calibre_syncs`).toEqual([]);
  });
});

describe("a date changed on either side: the side that changed wins (task 4.4c, D-184)", () => {
  // `missingColumns` empty is CALIBRE_SYNC_READS on; HELD is the command's payload with it off.
  // Each run records what Calibre showed and what the Ledger held (`calibre_sync_reads`); the
  // next run compares both sides with it. Piranesi: a text read and a listen; Jonathan Strange:
  // a text read alone.
  const HELD: SyncPayload["missingColumns"] = ["#read", "#date_read", "#listened_date"];
  const heard: CalibreRecord = { calibreId: 50, title: "Piranesi", authors: ["Susanna Clarke"], read: true, ledgerStatus: "read" };
  const seen: CalibreRecord = { calibreId: 51, title: "Jonathan Strange", authors: ["Susanna Clarke"], read: true, ledgerStatus: "read" };
  const records = [heard, seen];
  const day = (finishedOn: string | null, precision = finishedOn ? "exact" : "none") => ({ finishedOn, precision });
  const outFor = (r: SyncResult, calibreId: number, column: string) =>
    r.report.out.filter((o) => o.calibreId === calibreId && o.column === column).map((o) => [o.from, o.to]);
  const changesFor = (r: SyncResult, calibreId: number) => r.report.in.filter((c) => c.calibreId === calibreId).flatMap((c) => c.changes);
  const readsOf = (bookId: string) =>
    sql`SELECT finished_on::text, finished_on_precision, format, year_rank FROM read_events WHERE book_id = ${bookId} ORDER BY finished_on NULLS FIRST, id`;
  const finishOf = async (bookId: string) =>
    (await sql`SELECT status, finished_on::text FROM book_status WHERE book_id = ${bookId}`)[0];
  /** Calibre's records after the command wrote a run's answer, with `edit` applied to one book. */
  const after = (r: SyncResult, calibreId: number, edit: Partial<CalibreRecord>, from = records) =>
    written(from, r).map((rec) => (rec.calibreId === calibreId ? { ...rec, ...edit } : rec));

  async function finished(bookId: string, on: string | null, format: "text" | "audio", rank: number | null = null) {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format, year_rank)
      VALUES (${USER}, ${bookId}, ${on}, ${on ? "exact" : "none"}, ${format}, ${rank})`;
  }

  beforeEach(async () => {
    await author("susanna-clarke", "Susanna Clarke");
    await book({ id: "piranesi", title: "Piranesi", authorId: "susanna-clarke", calibreId: 50 });
    await book({ id: "jonathan-strange", title: "Jonathan Strange", authorId: "susanna-clarke", calibreId: 51 });
  });

  describe("on books the Ledger has read", () => {
    beforeEach(async () => {
      await finished("piranesi", "2026-03-01", "text");
      await finished("piranesi", "2026-05-02", "audio");
      await status("piranesi", "read", "2026-05-02");
      await finished("jonathan-strange", "2026-03-01", "text");
      await status("jonathan-strange", "read", "2026-03-01");
    });

    it("the Check: #listened_date changed in Calibre only re-dates the listen, listed under in, nothing out for the column (AC-1)", async () => {
      const first = await sync(payloadOf(records));
      const changed = after(first, 50, { dateListened: "2026-05-09", listenedPrecision: "exact" });
      const second = await sync(payloadOf(changed));

      expect(await readsOf("piranesi")).toEqual([
        { finished_on: "2026-03-01", finished_on_precision: "exact", format: "text", year_rank: null },
        { finished_on: "2026-05-09", finished_on_precision: "exact", format: "audio", year_rank: null },
      ]);
      // The latest read moved, and book_status with it (D-133).
      expect(await finishOf("piranesi")).toEqual({ status: "read", finished_on: "2026-05-09" });
      expect(changesFor(second, 50)).toEqual([{ field: "date listened", from: day("2026-05-02"), to: day("2026-05-09") }]);
      expect(outFor(second, 50, "#listened_date")).toEqual([]);
      expect(second.report.notes).toEqual([]);
      // The stored log says it too: the page reads it from there.
      const [log] = await sql<{ report: SyncResult["report"] }[]>`SELECT report FROM calibre_syncs WHERE id = ${second.id}`;
      expect(log.report.in).toEqual(second.report.in);

      // The command writes the answer (#date_read follows the latest read); the next run is quiet.
      const third = await sync(payloadOf(written(changed, second)));
      expect(third.report.in).toEqual([]);
      expect(third.report.out).toEqual([]);
    });

    it("the Check: changed on both sides, the Ledger's is written and the run lists the conflict (AC-1)", async () => {
      const first = await sync(payloadOf(records));
      const [listen] = await sql<{ id: number }[]>`SELECT id FROM read_events WHERE book_id = 'piranesi' AND format = 'audio'`;
      await writes.redateBookRead(USER, { bookId: "piranesi", readId: listen.id, finish: { on: "2026-05-12", precision: "exact" } });

      const second = await sync(payloadOf(after(first, 50, { dateListened: "2026-05-09", listenedPrecision: "exact" })));

      expect((await readsOf("piranesi")).map((r) => [r.format, r.finished_on])).toEqual([["text", "2026-03-01"], ["audio", "2026-05-12"]]);
      expect(outFor(second, 50, "#listened_date")).toEqual([["2026-05-09", "2026-05-12"]]);
      expect(changesFor(second, 50)).toEqual([]);
      expect(second.report.notes).toEqual([
        "Piranesi: Date listened changed on both sides (Calibre 2026-05-09, the Ledger 2026-05-12); the Ledger's written",
      ]);
    });

    it("both changed to the same day is no conflict: the sides agree", async () => {
      const first = await sync(payloadOf(records));
      const [listen] = await sql<{ id: number }[]>`SELECT id FROM read_events WHERE book_id = 'piranesi' AND format = 'audio'`;
      await writes.redateBookRead(USER, { bookId: "piranesi", readId: listen.id, finish: { on: "2026-05-09", precision: "exact" } });
      const second = await sync(payloadOf(after(first, 50, { dateListened: "2026-05-09", listenedPrecision: "exact" })));
      expect(second.report.notes).toEqual([]);
      expect(outFor(second, 50, "#listened_date")).toEqual([]);
      expect(changesFor(second, 50)).toEqual([]);
    });

    it("#date_read changed in Calibre only re-dates the latest read", async () => {
      const first = await sync(payloadOf(records));
      const second = await sync(payloadOf(after(first, 51, { dateRead: "2026-03-04", precision: "exact" })));
      expect(await readsOf("jonathan-strange")).toEqual([
        { finished_on: "2026-03-04", finished_on_precision: "exact", format: "text", year_rank: null },
      ]);
      expect(changesFor(second, 51)).toEqual([{ field: "date read", from: day("2026-03-01"), to: day("2026-03-04") }]);
      expect(outFor(second, 51, "#date_read")).toEqual([]);
    });

    it("of two reads, Calibre's date re-dates the latest finish, not the row logged last", async () => {
      // Logged after the 2026 read, so it has the higher id and the earlier finish.
      await finished("jonathan-strange", "2025-01-10", "text");
      const first = await sync(payloadOf(records));
      await sync(payloadOf(after(first, 51, { dateRead: "2026-03-04", precision: "exact" })));
      expect((await readsOf("jonathan-strange")).map((r) => r.finished_on)).toEqual(["2025-01-10", "2026-03-04"]);
    });

    it("a Calibre date before the read's start is noted, and the sync still runs", async () => {
      await sql`UPDATE read_events SET started_on = '2026-02-20', started_on_precision = 'exact' WHERE book_id = 'jonathan-strange'`;
      const first = await sync(payloadOf(records));
      const second = await sync(payloadOf(after(first, 51, { dateRead: "2026-01-15", precision: "exact" })));
      expect(second.report.notes).toEqual(["Jonathan Strange: Calibre's Date read 2026-01-15 is before the read's start; the Ledger's written"]);
      expect((await readsOf("jonathan-strange")).map((r) => r.finished_on)).toEqual(["2026-03-01"]);
      expect(changesFor(second, 51)).toEqual([]);
      expect(outFor(second, 51, "#date_read")).toEqual([["2026-01-15", "2026-03-01"]]);
    });

    it("a Calibre year alone re-dates to its July 1st, approximate, as extract reads one; a year in step changes nothing", async () => {
      const first = await sync(payloadOf(records));
      const inStep = await sync(payloadOf(after(first, 51, { dateRead: "2026", precision: "approximate" })));
      expect(changesFor(inStep, 51)).toEqual([]);
      const moved = await sync(payloadOf(after(first, 51, { dateRead: "2024", precision: "approximate" })));
      expect(changesFor(moved, 51)).toEqual([{ field: "date read", from: day("2026-03-01"), to: day("2024-07-01", "approximate") }]);
      expect(await readsOf("jonathan-strange")).toEqual([
        { finished_on: "2024-07-01", finished_on_precision: "approximate", format: "text", year_rank: null },
      ]);
    });

    it("the Check's switch: with CALIBRE_SYNC_READS off, a changed Calibre date writes nothing to read_events (AC-1)", async () => {
      const first = await sync(payloadOf(records));
      const before = await readsOf("piranesi");
      const changed = after(first, 50, { dateRead: "2026-05-07", precision: "exact", dateListened: "2026-05-09", listenedPrecision: "exact" });
      const held = await sync(payloadOf(changed, { missingColumns: HELD }));
      expect(await readsOf("piranesi")).toEqual(before);
      expect(held.report.in).toEqual([]);
      expect(held.report.notes).toEqual([]);
    });

    it("a ranked read moved to another year by Calibre leaves its old year's ranking in the same run (AC-2, D-169)", async () => {
      await sql`UPDATE read_events SET year_rank = 1 WHERE book_id = 'jonathan-strange'`;
      await sql`UPDATE read_events SET year_rank = 2 WHERE book_id = 'piranesi' AND format = 'audio'`;
      const first = await sync(payloadOf(records));
      const second = await sync(payloadOf(after(first, 51, { dateRead: "2025-11-20", precision: "exact" })));
      expect(await readsOf("jonathan-strange")).toEqual([
        { finished_on: "2025-11-20", finished_on_precision: "exact", format: "text", year_rank: null },
      ]);
      // 2026 closes up: Piranesi's listen is first now.
      expect(await sql`SELECT book_id, year_rank FROM read_events WHERE year_rank IS NOT NULL`)
        .toEqual([{ book_id: "piranesi", year_rank: 1 }]);
      expect(changesFor(second, 51)).toEqual([{ field: "date read", from: day("2026-03-01"), to: day("2025-11-20") }]);
    });

    it("a date cleared in Calibre never unreads the book: its date stays, the conflict is listed, the Ledger's goes back (AC-3)", async () => {
      // In step first: the command wrote the first run's answer, and the second run found Calibre
      // showing it. (Straight after a write, Calibre's old value back reads as a failed write, and
      // the Ledger's is written again: the record keeps what Calibre showed before the write.)
      const first = await sync(payloadOf(records));
      const inStep = written(records, first);
      const quiet = await sync(payloadOf(inStep));
      expect(quiet.report.out).toEqual([]);
      const second = await sync(payloadOf(after(quiet, 51, { dateRead: null, precision: null }, inStep)));
      expect(await finishOf("jonathan-strange")).toEqual({ status: "read", finished_on: "2026-03-01" });
      expect((await readsOf("jonathan-strange")).map((r) => r.finished_on)).toEqual(["2026-03-01"]);
      expect(second.holdings.find((h) => h.calibreId === 51)).toMatchObject({ read: true, finishedOn: "2026-03-01" });
      expect(second.report.notes).toEqual(["Jonathan Strange: Date read cleared in Calibre; the Ledger's 2026-03-01 written back"]);
      expect(outFor(second, 51, "#date_read")).toEqual([[null, "2026-03-01"]]);
      expect(changesFor(second, 51)).toEqual([]);
    });

    it("the first run after this change has nothing to compare with: nothing comes in, the Ledger's dates go out (AC-4)", async () => {
      expect(await sql`SELECT * FROM calibre_sync_reads`).toEqual([]);
      const changed = [{ ...heard, dateRead: "2026-05-07", precision: "exact" as const, dateListened: "2026-05-09", listenedPrecision: "exact" as const }, seen];
      const first = await sync(payloadOf(changed));
      expect(first.report.in).toEqual([]);
      expect(first.report.notes).toEqual([]);
      expect((await readsOf("piranesi")).map((r) => r.finished_on)).toEqual(["2026-03-01", "2026-05-02"]);
      expect(outFor(first, 50, "#date_read")).toEqual([["2026-05-07", "2026-05-02"]]);
      expect(outFor(first, 50, "#listened_date")).toEqual([["2026-05-09", "2026-05-02"]]);
      // And it leaves the record the next run compares with.
      expect(await sql`SELECT calibre_id, calibre_date_read, calibre_listened, ledger_read, ledger_date_read::text, ledger_listened::text
        FROM calibre_sync_reads ORDER BY calibre_id`).toEqual([
        { calibre_id: 50, calibre_date_read: "2026-05-07", calibre_listened: "2026-05-09", ledger_read: true, ledger_date_read: "2026-05-02", ledger_listened: "2026-05-02" },
        { calibre_id: 51, calibre_date_read: null, calibre_listened: null, ledger_read: true, ledger_date_read: "2026-03-01", ledger_listened: null },
      ]);
    });

    it("a calibredb write that failed is not a change in Calibre: the Ledger's goes out again", async () => {
      const changed = [{ ...seen, dateRead: "2026-02-14", precision: "exact" as const }];
      await sync(payloadOf(changed));
      // The command's write failed: Calibre still shows its own day on the next run.
      const second = await sync(payloadOf(changed));
      expect(changesFor(second, 51)).toEqual([]);
      expect((await readsOf("jonathan-strange")).map((r) => r.finished_on)).toEqual(["2026-03-01"]);
      expect(outFor(second, 51, "#date_read")).toEqual([["2026-02-14", "2026-03-01"]]);
    });

    it("both columns re-dating one read to different days: a conflict, the Ledger's kept", async () => {
      await sql`DELETE FROM read_events WHERE book_id = 'piranesi' AND format = 'text'`;
      const first = await sync(payloadOf(records));
      const second = await sync(payloadOf(after(first, 50, {
        dateRead: "2026-05-07", precision: "exact", dateListened: "2026-05-09", listenedPrecision: "exact",
      })));
      expect((await readsOf("piranesi")).map((r) => r.finished_on)).toEqual(["2026-05-02"]);
      expect(changesFor(second, 50)).toEqual([]);
      expect(second.report.notes).toEqual([
        "Piranesi: Date read and Date listened would re-date one read to different days (2026-05-07, 2026-05-09); the Ledger's written",
      ]);
    });
  });

  describe("Calibre's read before the day you started the book here (the code audit, BKD-1)", () => {
    const records: CalibreRecord[] = ["Piranesi", "The Ladies of Grace Adieu"].map((title, i) =>
      ({ calibreId: 60 + i, title, authors: ["Susanna Clarke"], read: false, ledgerStatus: "to_read" }));

    beforeEach(async () => {
      await author("susanna-clarke", "Susanna Clarke");
      await book({ id: "started", title: "Piranesi", authorId: "susanna-clarke", calibreId: 60 });
      await book({ id: "ladies", title: "The Ladies of Grace Adieu", authorId: "susanna-clarke", calibreId: 61 });
      await status("started", "to_read");
      await status("ladies", "to_read");
    });

    it.each([
      ["an exact day", { dateRead: "2026-01-08", precision: "exact" as const }],
      ["a year alone", { dateRead: "2025", precision: "approximate" as const }],
    ])("%s is left out with a note, every run, and the other books still sync", async (_, date) => {
      const first = await sync(payloadOf(records));
      await writes.saveBookStatus(USER, { bookId: "started", status: "reading", start: { on: "2026-01-10", precision: "exact" } });
      const next = written(records, first).map((r) => (r.calibreId === 60 ? { ...r, read: true, ...date } : { ...r, words: 12345 }));
      for (let night = 0; night < 2; night++) {
        const result = await sync(payloadOf(next));
        expect(result.report.notes.join("\n")).toMatch(/Piranesi: Calibre's Date read .* before the day you started it here; neither side changed/);
        // Neither side changed: no read here, and Calibre's own is not cleared.
        expect(await sql`SELECT 1 FROM read_events`).toHaveLength(0);
        expect(result.report.out.filter((o) => o.calibreId === 60 && ["#read", "#date_read"].includes(o.column))).toEqual([]);
      }
      const [other] = await sql`SELECT word_count FROM books WHERE id = 'ladies'`;
      expect(other.word_count).toBe(12345);
      const [mine] = await sql`SELECT status, started_on::text AS started FROM book_status WHERE book_id = 'started'`;
      expect(mine).toMatchObject({ status: "reading", started: "2026-01-10" });
    });
  });

  describe("a book the Ledger has no read of (TASK-160's question; owner at TASK-158's plan gate)", () => {
    // A wanted book: no status row, Coming out lists it. Calibre marks it read.
    const got: CalibreRecord = { calibreId: 52, title: "The Strength of the Few", authors: ["James Islington"], read: true, dateRead: "2026-11-20", precision: "exact" };

    beforeEach(async () => {
      await author("james-islington", "James Islington");
      await book({ id: "strength-of-the-few", title: "The Strength of the Few", authorId: "james-islington", calibreId: 52 });
    });

    it("Calibre's read comes in as the book's first read, once a record says the Ledger had none", async () => {
      // Before the cutover the read columns are held; the run still records both sides.
      const held = await sync(payloadOf([got], { missingColumns: HELD }));
      expect(held.report.in).toEqual([]);
      expect(await sql`SELECT * FROM read_events WHERE book_id = 'strength-of-the-few'`).toEqual([]);

      const on = await sync(payloadOf([got]));
      expect(await readsOf("strength-of-the-few")).toEqual([
        { finished_on: "2026-11-20", finished_on_precision: "exact", format: "text", year_rank: null },
      ]);
      expect(await finishOf("strength-of-the-few")).toEqual({ status: "read", finished_on: "2026-11-20" });
      expect(changesFor(on, 52)).toEqual([
        { field: "status", from: null, to: "read" }, { field: "read", from: null, to: day("2026-11-20") },
      ]);
      // Nothing goes back over Calibre's read.
      expect(on.report.out.filter((o) => o.calibreId === 52).map((o) => o.column)).toEqual(["#ledger_status"]);
    });

    it("not on the first run, with no record (AC-4): the Ledger's goes out as before", async () => {
      const first = await sync(payloadOf([got]));
      expect(await sql`SELECT * FROM read_events WHERE book_id = 'strength-of-the-few'`).toEqual([]);
      expect(first.report.in.flatMap((c) => c.changes).some((c) => c.field === "read")).toBe(false);
    });

    it("not when the Ledger had a read at the last run: a read undone in the Ledger goes out cleared", async () => {
      await finished("strength-of-the-few", "2026-11-20", "text");
      await status("strength-of-the-few", "read", "2026-11-20");
      const first = await sync(payloadOf([got]));
      await sql`DELETE FROM read_events WHERE book_id = 'strength-of-the-few'`;
      await sql`UPDATE book_status SET status = 'to_read', finished_on = NULL, finished_on_precision = 'none' WHERE book_id = 'strength-of-the-few'`;
      const second = await sync(payloadOf(written([got], first)));
      expect(await sql`SELECT * FROM read_events WHERE book_id = 'strength-of-the-few'`).toEqual([]);
      expect(outFor(second, 52, "#read")).toEqual([[true, false]]);
      expect(outFor(second, 52, "#date_read")).toEqual([["2026-11-20", null]]);
    });
  });

  describe("a listen only Calibre dates (TASK-157's note; owner at TASK-158's plan gate)", () => {
    // Extract loads every Calibre read as text: the Ledger has Jonathan Strange's read, no listen.
    beforeEach(async () => {
      await finished("jonathan-strange", "2026-05-02", "text");
      await status("jonathan-strange", "read", "2026-05-02");
    });
    const listened = (on: string): CalibreRecord =>
      ({ ...seen, dateRead: "2026-05-02", precision: "exact", dateListened: on, listenedPrecision: "exact" });

    it("on the day a read finished, that read becomes the listen; nothing clears Calibre's", async () => {
      await sync(payloadOf([listened("2026-05-02")], { missingColumns: HELD }));
      const on = await sync(payloadOf([listened("2026-05-02")]));
      expect(await readsOf("jonathan-strange")).toEqual([
        { finished_on: "2026-05-02", finished_on_precision: "exact", format: "audio", year_rank: null },
      ]);
      expect(changesFor(on, 51)).toEqual([{ field: "listen", from: null, to: day("2026-05-02") }]);
      expect(on.report.out).toEqual([]);
    });

    it("on another day, a listen is logged beside the read, unranked", async () => {
      await sql`UPDATE read_events SET year_rank = 1 WHERE book_id = 'jonathan-strange'`;
      await sync(payloadOf([listened("2025-08-10")], { missingColumns: HELD }));
      const on = await sync(payloadOf([listened("2025-08-10")]));
      expect(await readsOf("jonathan-strange")).toEqual([
        { finished_on: "2025-08-10", finished_on_precision: "exact", format: "audio", year_rank: null },
        { finished_on: "2026-05-02", finished_on_precision: "exact", format: "text", year_rank: 1 },
      ]);
      expect(changesFor(on, 51)).toEqual([{ field: "listen", from: null, to: day("2025-08-10") }]);
      expect(on.report.out).toEqual([]);
      expect(await finishOf("jonathan-strange")).toEqual({ status: "read", finished_on: "2026-05-02" });
    });

    it("on a book with no read in the Ledger it isn't taken in, and the run says so", async () => {
      await sql`DELETE FROM read_events WHERE book_id = 'jonathan-strange'`;
      await sql`UPDATE book_status SET status = 'to_read', finished_on = NULL, finished_on_precision = 'none' WHERE book_id = 'jonathan-strange'`;
      const rec = { ...listened("2026-05-02"), read: false, dateRead: null, precision: null };
      await sync(payloadOf([rec], { missingColumns: HELD }));
      const on = await sync(payloadOf([rec]));
      expect(await sql`SELECT * FROM read_events WHERE book_id = 'jonathan-strange'`).toEqual([]);
      expect(on.report.notes).toEqual([
        "Jonathan Strange: Calibre's Date listened 2026-05-02 has no read in the Ledger to go with; the Ledger's written",
      ]);
    });
  });
});

describe("a book removed from Coming out turns up in Calibre (task 5.7c)", () => {
  const TODAY = "2026-11-29";
  const rec: CalibreRecord = { calibreId: 30, title: "The Strength of the Few", authors: ["James Islington"], read: false };
  const rows = () => sql`SELECT id, calibre_id, deleted_at IS NOT NULL AS removed FROM books ORDER BY id`;
  const statuses = () => sql`SELECT book_id, status FROM book_status ORDER BY book_id`;
  const BACK = [{ id: "strength-of-the-few", calibre_id: 30, removed: false }];
  const UNLISTED = [{ book_id: "strength-of-the-few", status: "unlisted" }];

  beforeEach(async () => {
    await author("james-islington", "James Islington");
    await book({ id: "strength-of-the-few", title: "The Strength of the Few", authorId: "james-islington" });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('strength-of-the-few', '2026-11-11')`;
    expect(await writes.removeWanted(USER, "strength-of-the-few")).toBe("done");
  });

  it("AC-1: the sync restores the row, never a second one, writes it unlisted and lists it under in", async () => {
    const result = await sync(payloadOf([rec]));
    expect(await rows()).toEqual(BACK);
    expect(await statuses()).toEqual(UNLISTED);
    expect(result.report.in).toEqual([expect.objectContaining({ kind: "updated", bookId: "strength-of-the-few", calibreId: 30 })]);
    expect(result.report.in[0].changes).toContainEqual({ field: "status", from: null, to: "unlisted" });
    expect(result.report.skipped).toEqual([]);
    expect(result.holdings.map((h) => h.bookId)).toEqual(["strength-of-the-few"]);
    expect((await queries.wantedReleases(USER, TODAY)).map((r) => r.id)).toEqual([]);
  });

  it("compares names as the sync does: punctuation and case apart, it is still that book", async () => {
    await sync(payloadOf([{ ...rec, title: "the strength of the few!", authors: ["James  Islington"] }]));
    expect(await rows()).toEqual(BACK);
  });

  it("finds it by a Calibre id it had when it was removed", async () => {
    await sql`UPDATE books SET calibre_id = 30`;
    const result = await sync(payloadOf([{ ...rec, title: "The Strength of the Few (Hierarchy 2)" }]));
    expect(await rows()).toEqual(BACK);
    expect(result.report.skipped).toEqual([]);
  });

  it("a book Calibre marks read is restored and listed, with no unlisted row, as a matched read is (D-185)", async () => {
    await sql`UPDATE books SET calibre_id = 30`;
    const result = await sync(payloadOf([{ ...rec, read: true, dateRead: "2026-11-20", precision: "exact" }]));
    expect(await rows()).toEqual(BACK);
    expect(await statuses()).toEqual([]);
    expect(result.report.in.map((c) => c.bookId)).toEqual(["strength-of-the-few"]);
  });

  it("of two removed books with one name, restores the one an add would", async () => {
    await book({ id: "strength-of-the-few-x", title: "The Strength of the Few", authorId: "james-islington" });
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('strength-of-the-few-x', NULL)`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'strength-of-the-few-x'`;
    await sync(payloadOf([rec]));
    expect((await rows()).filter((r) => !r.removed).map((r) => r.id)).toEqual(["strength-of-the-few"]);
  });

  it("a live book matched while the removed one holds the Calibre id: skipped as removed, neither changed", async () => {
    await sql`UPDATE books SET calibre_id = 30`;
    await book({ id: "strength-of-the-few-x", title: "The Strength of the Few", authorId: "james-islington" });
    const result = await sync(payloadOf([rec]));
    expect(result.report.skipped.map((s) => s.reason)).toEqual(["removed in the Ledger"]);
    expect(await rows()).toEqual([
      { id: "strength-of-the-few", calibre_id: 30, removed: true },
      { id: "strength-of-the-few-x", calibre_id: null, removed: false },
    ]);
  });

  it("a live book of the same name wins: the removed one stays removed", async () => {
    await book({ id: "strength-of-the-few-x", title: "The Strength of the Few", authorId: "james-islington" });
    await sync(payloadOf([rec]));
    expect(await rows()).toEqual([
      { id: "strength-of-the-few", calibre_id: null, removed: true },
      { id: "strength-of-the-few-x", calibre_id: 30, removed: false },
    ]);
  });
});
