// Task 5.56, 1 of 3 (TASK-288, F-15, D-251, amending D-87) against the TEST
// database: a title or author you typed is yours. An add from Hardcover can save
// your name with Hardcover's id and details; the Calibre sync matches the book on
// what Hardcover and Calibre call it (book_source_names), so it never makes a
// second one, and never replaces your name; *Use Calibre's* takes a source's name
// back, with its Undo; whether a name differs is derived (bookNameDifferences).
// *Keep mine* hides a difference until the source's name changes (TASK-290). The
// fields are TASK-289's (test/book-name.test.ts), the Inbox row and the Calibre
// page's list test/calibre-page.test.tsx's.
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { CalibreRecord, SyncResult } from "../src/db/calibre-sync";
import type { HardcoverItem } from "../src/db/book-add-writes";
import type { NameChange } from "../src/db/book-name-writes";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const sql = testSql();
let writes: typeof import("../src/db/book-add-writes")
  & typeof import("../src/db/book-name-writes")
  & typeof import("../src/db/plan-writes");
let queries: typeof import("../src/db/collection-queries");
let calibre: typeof import("../src/db/calibre-sync");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  writes = {
    ...(await import("../src/db/book-add-writes")),
    ...(await import("../src/db/book-name-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  queries = await import("../src/db/collection-queries");
  calibre = await import("../src/db/calibre-sync");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  delete process.env.HARDCOVER_API_TOKEN;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("the test reached the network"); }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await appSql.end();
  await sql.end();
});

const PHILOSOPHER = "Harry Potter and the Philosopher's Stone";
const SORCERER = "Harry Potter and the Sorcerer's Stone";
const ROWLING = "J.K. Rowling";

/** Hardcover's result for the first book, added under your own title. */
const typed: HardcoverItem = {
  hardcoverId: 4242, title: SORCERER, authors: [ROWLING], year: 1997, pages: 309, coverUrl: "https://hc.test/hp1.jpg",
  hardcoverTitle: PHILOSOPHER,
};

async function addTyped(item: HardcoverItem = typed): Promise<string> {
  const res = await writes.addBook(USER, { hardcover: item }, writes.SOMEDAY);
  if (!res.ok) throw new Error(`the add was refused: ${JSON.stringify(res)}`);
  return res.bookId;
}

const record = (calibreId: number, title: string, author = ROWLING): CalibreRecord => ({ calibreId, title, authors: [author] });

/** One sync run over these records, the library being exactly them. */
async function sync(...records: CalibreRecord[]): Promise<SyncResult> {
  return calibre.syncCalibre(USER, { records, calibreIds: records.map((r) => r.calibreId), missingColumns: [] });
}

async function bookRow(id: string) {
  const [b] = await sql`SELECT b.id, b.title, a.name AS author, b.title_by_hand, b.author_by_hand, b.hardcover_id,
    b.cover_url, b.page_count, b.calibre_id, b.deleted_at
    FROM books b LEFT JOIN authors a ON a.id = b.author_id WHERE b.id = ${id}`;
  return b;
}

async function sources(bookId: string) {
  return [...await sql`SELECT source, title, author, hidden FROM book_source_names WHERE book_id = ${bookId} ORDER BY source`];
}

/** What is listed, without the book's own title and `hidden`, which the last test reads. */
const differences = async (bookId?: string) => (await queries.bookNameDifferences(bookId))
  .map(({ bookId: id, source, field, yours, theirs }) => ({ bookId: id, source, field, yours, theirs }));

/** *Keep mine* on a source's title, as its line showed it. */
async function keepMine(bookId: string, source: "calibre" | "hardcover", title = PHILOSOPHER) {
  expect(await writes.keepBookName(bookId, source, { title })).toBe(true);
}

/** Runs `work` in a transaction on a second connection to the TEST database, then commits it, as test/parked.test.ts does. */
async function whileHolding(work: (t: postgres.TransactionSql, blocked: () => Promise<void>) => Promise<void>) {
  const other = postgres(requireTestUrl({ TEST_DATABASE_URL: process.env.TEST_DATABASE_URL }), { max: 1, prepare: false, onnotice: () => {} });
  const blocked = async () => {
    for (let i = 0; i < 200; i++) {
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      if (n > 0) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("the write under test never blocked");
  };
  try {
    await other.begin((t) => work(t, blocked));
  } finally {
    await other.end();
  }
}

function changeOf(r: Awaited<ReturnType<typeof writes.useSourceName>>): NameChange {
  if (!r || !("now" in r)) throw new Error(`expected a name change, got ${JSON.stringify(r)}`);
  return r;
}

describe("AC-1: your own title on a Hardcover book, through every sync", () => {
  it("adding Hardcover's book under your title saves yours with Hardcover's id, cover and pages, and Hardcover's name beside it", async () => {
    const id = await addTyped();
    expect(await bookRow(id)).toMatchObject({
      title: SORCERER, author: ROWLING, title_by_hand: true, author_by_hand: false,
      hardcover_id: 4242, cover_url: "https://hc.test/hp1.jpg", page_count: 309, calibre_id: null,
    });
    expect(await sources(id)).toEqual([{ source: "hardcover", title: PHILOSOPHER, author: ROWLING, hidden: false }]);
    expect(await differences()).toEqual([{ bookId: id, source: "hardcover", field: "title", yours: SORCERER, theirs: PHILOSOPHER }]);
  });

  it("an add under Hardcover's own name marks nothing and keeps no source row (only a typed name has one)", async () => {
    const id = await addTyped({ ...typed, title: PHILOSOPHER });
    expect(await bookRow(id)).toMatchObject({ title: PHILOSOPHER, title_by_hand: false, author_by_hand: false });
    expect(await sources(id)).toEqual([]);
  });

  it("a sync carrying the book under Hardcover's title links its Calibre id to that book, creates none and leaves your title", async () => {
    const id = await addTyped();
    const run = await sync(record(7, PHILOSOPHER));
    expect(run.report.in).toEqual([
      { kind: "updated", calibreId: 7, bookId: id, title: PHILOSOPHER, changes: [{ field: "calibre id", from: null, to: 7 }] },
    ]);
    expect(run.report.waiting).toEqual([]);
    expect((await sql`SELECT count(*)::int AS n FROM books`)[0].n).toBe(1);
    expect(await bookRow(id)).toMatchObject({ title: SORCERER, title_by_hand: true, calibre_id: 7 });
    expect(await sources(id)).toEqual([
      { source: "calibre", title: PHILOSOPHER, author: ROWLING, hidden: false },
      { source: "hardcover", title: PHILOSOPHER, author: ROWLING, hidden: false },
    ]);
    // A later run finds it by its Calibre id, and still leaves your title.
    await sync(record(7, PHILOSOPHER));
    expect(await bookRow(id)).toMatchObject({ title: SORCERER, calibre_id: 7 });
  });

  it("the difference is listed until Keep mine, not after the next sync with the same name, and again when Calibre's title changes", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    expect((await differences(id)).filter((d) => d.source === "calibre")).toEqual([
      { bookId: id, source: "calibre", field: "title", yours: SORCERER, theirs: PHILOSOPHER },
    ]);

    await keepMine(id, "calibre");
    expect((await differences(id)).filter((d) => d.source === "calibre")).toEqual([]);
    await sync(record(7, PHILOSOPHER));
    expect((await differences(id)).filter((d) => d.source === "calibre")).toEqual([]);
    expect((await sources(id)).find((s) => s.source === "calibre")!.hidden).toBe(true);

    const renamed = `${PHILOSOPHER} (Illustrated Edition)`;
    await sync(record(7, renamed));
    expect(await bookRow(id)).toMatchObject({ title: SORCERER });
    expect((await differences(id)).filter((d) => d.source === "calibre")).toEqual([
      { bookId: id, source: "calibre", field: "title", yours: SORCERER, theirs: renamed },
    ]);
  });

  it("Use Calibre's takes Calibre's title and its Undo puts yours back; once taken, later syncs update it as they do today", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));

    const used = changeOf(await writes.useSourceName(id, "calibre", "title"));
    expect(await bookRow(id)).toMatchObject({ title: PHILOSOPHER, title_by_hand: false });
    expect(await differences(id)).toEqual([]);

    expect(await writes.undoBookName(used)).toBe(true);
    expect(await bookRow(id)).toMatchObject({ title: SORCERER, title_by_hand: true });
    expect(await differences(id)).toHaveLength(2);

    changeOf(await writes.useSourceName(id, "calibre", "title"));
    const renamed = `${PHILOSOPHER} (Illustrated Edition)`;
    const run = await sync(record(7, renamed));
    expect(await bookRow(id)).toMatchObject({ title: renamed, title_by_hand: false });
    expect(run.report.in[0].changes).toContainEqual({ field: "title", from: PHILOSOPHER, to: renamed });
  });

  it("a book whose name you never typed follows Calibre as now", async () => {
    await sql`INSERT INTO authors (id, name) VALUES ('j-k-rowling', ${ROWLING})`;
    await sql`INSERT INTO books (id, title, author_id, calibre_id) VALUES ('hp2', 'Chamber of Secrets', 'j-k-rowling', 8)`;
    const run = await sync(record(8, "Harry Potter and the Chamber of Secrets", "Joanne Rowling"));
    expect(await bookRow("hp2")).toMatchObject({
      title: "Harry Potter and the Chamber of Secrets", author: "Joanne Rowling", title_by_hand: false, author_by_hand: false,
    });
    expect(run.report.in[0].changes.map((c) => c.field).filter((f) => f === "title" || f === "author")).toEqual(["title", "author"]);
    expect(await sources("hp2")).toEqual([]);
  });

  it("an undo refuses, changing nothing, once the name has changed since", async () => {
    const id = await addTyped();
    const first = await writes.setBookName(id, { title: "The Sorcerer's Stone" });
    if (!first || !("now" in first)) throw new Error("expected a change");
    await writes.setBookName(id, { title: "Sorcerer's Stone" });
    expect(await writes.undoBookName(first)).toBe(false);
    expect(await bookRow(id)).toMatchObject({ title: "Sorcerer's Stone" });
  });
});

describe("Keep mine and its undo (TASK-290)", () => {
  it("hides that source alone, leaving your name; Undo lists it again", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    const before = await bookRow(id);
    await keepMine(id, "calibre");
    expect((await differences()).map((d) => d.source)).toEqual(["hardcover"]);
    expect(await bookRow(id)).toEqual(before);
    // The sheet still has it, marked, so its form can offer *Use Calibre's*.
    expect((await queries.bookNameDifferences(id, { hidden: true })).map((d) => [d.source, d.title, d.hidden]))
      .toEqual([["calibre", SORCERER, true], ["hardcover", SORCERER, false]]);
    expect(await writes.unkeepBookName(id, "calibre")).toBe(true);
    expect((await differences()).map((d) => d.source)).toEqual(["calibre", "hardcover"]);
  });

  it("is refused, hiding nothing, for a name the source no longer uses, title or author, and for a source with none", async () => {
    const id = await addTyped();
    expect(await writes.keepBookName(id, "calibre", { title: PHILOSOPHER })).toBe(false);
    expect(await writes.unkeepBookName(id, "calibre")).toBe(false);
    await sync(record(7, PHILOSOPHER));
    await sync(record(7, "Philosopher's Stone", "Jo Rowling"));
    expect(await writes.keepBookName(id, "calibre", { title: PHILOSOPHER })).toBe(false);
    expect(await writes.keepBookName(id, "calibre", { title: "Philosopher's Stone", author: ROWLING })).toBe(false);
    expect((await sources(id)).map((s) => s.hidden)).toEqual([false, false]);
    expect(await writes.keepBookName(id, "calibre", { title: "Philosopher's Stone", author: "Jo Rowling" })).toBe(true);
  });

  it("is refused when the source now differs in a field the line didn't show, until that one is shown too", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    // Your author is yours but Calibre's too, so the line shows the title alone; then Calibre's author changes.
    await sql`UPDATE books SET author_by_hand = true WHERE id = ${id}`;
    expect((await differences()).filter((d) => d.source === "calibre").map((d) => d.field)).toEqual(["title"]);
    await sync(record(7, PHILOSOPHER, "Jo Rowling"));
    expect(await writes.keepBookName(id, "calibre", { title: PHILOSOPHER })).toBe(false);
    expect((await differences()).filter((d) => d.source === "calibre").map((d) => d.field)).toEqual(["title", "author"]);
    expect(await writes.keepBookName(id, "calibre", { title: PHILOSOPHER, author: "Jo Rowling" })).toBe(true);
  });

  it("waits for a sync that is running before it touches the book, then sees the name it left: refused, no deadlock", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    let keeping!: Promise<boolean | null>;
    // The sync's order: the add lock, the source's row, then the book's.
    await whileHolding(async (t, blocked) => {
      await t`SELECT pg_advisory_xact_lock(hashtext('ledger:add-books'))`;
      await t`UPDATE book_source_names SET title = 'Renamed' WHERE book_id = ${id} AND source = 'calibre'`;
      keeping = writes.keepBookName(id, "calibre", { title: PHILOSOPHER });
      await blocked();
      await t`UPDATE books SET page_count = 310 WHERE id = ${id}`;
    });
    expect(await keeping).toBe(false);
    expect((await sources(id)).find((r) => r.source === "calibre")).toMatchObject({ title: "Renamed", hidden: false });
  }, 20000);

  it("a soft-deleted book is null for both, and nothing changes", async () => {
    const id = await addTyped();
    await sql`UPDATE books SET deleted_at = now() WHERE id = ${id}`;
    expect(await writes.keepBookName(id, "hardcover", { title: PHILOSOPHER })).toBeNull();
    expect(await writes.unkeepBookName(id, "hardcover")).toBeNull();
    expect((await sources(id)).map((s) => s.hidden)).toEqual([false]);
  });
});

describe("Use Calibre's when its title and author both differ (TASK-290)", () => {
  it("takes both in one write, neither yours any more, and one Undo puts both back", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    // The author is still Calibre's, so there are not two of yours to take.
    expect(await writes.useSourceName(id, "calibre", "both")).toBeNull();
    await writes.setBookName(id, { author: "Jo Rowling" });
    const mine = await bookRow(id);
    const used = changeOf(await writes.useSourceName(id, "calibre", "both"));
    expect(await bookRow(id)).toMatchObject({ title: PHILOSOPHER, author: ROWLING, title_by_hand: false, author_by_hand: false });
    expect(await differences()).toEqual([]);
    expect(await writes.undoBookName(used)).toBe(true);
    expect(await bookRow(id)).toEqual(mine);
  });
});

describe("AC-2: a title typed and an author not", () => {
  it("the sync keeps the title and updates the author as it does today", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    const run = await sync(record(7, PHILOSOPHER, "Joanne Rowling"));
    expect(await bookRow(id)).toMatchObject({ title: SORCERER, author: "Joanne Rowling", title_by_hand: true, author_by_hand: false });
    expect(run.report.in[0].changes).toEqual([{ field: "author", from: ROWLING, to: "Joanne Rowling" }]);
  });

  it("and an author typed is kept as a title is, Calibre's beside it", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    const set = await writes.setBookName(id, { author: "Jo Rowling" });
    expect(set).toMatchObject({ now: { authorByHand: true, titleByHand: true } });
    await sync(record(7, PHILOSOPHER, "Joanne Rowling"));
    expect(await bookRow(id)).toMatchObject({ title: SORCERER, author: "Jo Rowling" });
    expect((await sources(id)).find((s) => s.source === "calibre")).toMatchObject({ author: "Joanne Rowling" });
  });
});

describe("a source with no author", () => {
  it("keeps none: it is never a difference, and Use Calibre's on the author changes nothing", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    await writes.setBookName(id, { author: "Jo Rowling" });
    await calibre.syncCalibre(USER, { records: [{ calibreId: 7, title: PHILOSOPHER, authors: [] }], calibreIds: [7], missingColumns: [] });
    expect((await sources(id)).find((s) => s.source === "calibre")).toMatchObject({ author: "" });
    expect((await differences(id)).filter((d) => d.source === "calibre" && d.field === "author")).toEqual([]);
    expect(await writes.useSourceName(id, "calibre", "author")).toBeNull();
    expect(await bookRow(id)).toMatchObject({ author: "Jo Rowling", author_by_hand: true });
  });
});

describe("AC-3: your name equal to the source's, case aside", () => {
  it("lists no difference, and a different one is listed", async () => {
    await sync(record(9, "The Hobbit", "J.R.R. Tolkien"));
    const [{ id }] = await sql`SELECT id FROM books`;
    expect(await writes.setBookName(id, { title: "THE HOBBIT" })).toMatchObject({ now: { title: "THE HOBBIT", titleByHand: true } });
    // The name before yours was Calibre's: it is kept as the calibre row at once.
    expect(await sources(id)).toEqual([{ source: "calibre", title: "The Hobbit", author: "J.R.R. Tolkien", hidden: false }]);
    expect(await differences()).toEqual([]);

    await writes.setBookName(id, { title: "There and Back Again" });
    expect(await differences()).toEqual([{ bookId: id, source: "calibre", field: "title", yours: "There and Back Again", theirs: "The Hobbit" }]);
  });

  it("a soft-deleted book lists nothing", async () => {
    const id = await addTyped();
    await sql`UPDATE books SET deleted_at = now() WHERE id = ${id}`;
    expect(await differences()).toEqual([]);
  });
});

describe("AC-4: a source's name on one book, an exact title and author on another", () => {
  it("the exact title and author wins and the run's report names the other", async () => {
    const yours = await addTyped();
    await sql`INSERT INTO books (id, title, author_id) SELECT 'exact', ${PHILOSOPHER}, author_id FROM books WHERE id = ${yours}`;
    const run = await sync(record(7, PHILOSOPHER));
    expect(await bookRow("exact")).toMatchObject({ calibre_id: 7 });
    expect(await bookRow(yours)).toMatchObject({ calibre_id: null, title: SORCERER });
    expect(run.report.notes.some((n) => n.includes(PHILOSOPHER) && n.includes(SORCERER))).toBe(true);
    expect((await sql`SELECT count(*)::int AS n FROM books`)[0].n).toBe(2);
  });
});

describe("AC-5: Use Calibre's onto a name another live book has", () => {
  it("is refused with that book's title and changes nothing", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    await sql`INSERT INTO books (id, title, author_id) SELECT 'other', ${PHILOSOPHER.toUpperCase()}, author_id FROM books WHERE id = ${id}`;
    const before = await bookRow(id);
    expect(await writes.useSourceName(id, "calibre", "title")).toEqual({ taken: { bookId: "other", title: PHILOSOPHER.toUpperCase() } });
    expect(await bookRow(id)).toEqual(before);
  });

  it("so is typing that name, and an empty title", async () => {
    const id = await addTyped();
    await sql`INSERT INTO books (id, title, author_id) SELECT 'other', 'Quidditch Through the Ages', author_id FROM books WHERE id = ${id}`;
    expect(await writes.setBookName(id, { title: "quidditch through the ages" }))
      .toEqual({ taken: { bookId: "other", title: "Quidditch Through the Ages" } });
    expect(await writes.setBookName(id, { title: "   " })).toEqual({ empty: "title" });
    expect(await bookRow(id)).toMatchObject({ title: SORCERER });
  });

  it("a removed book's name is no refusal", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    await sql`INSERT INTO books (id, title, author_id, deleted_at) SELECT 'gone', ${PHILOSOPHER}, author_id, now() FROM books WHERE id = ${id}`;
    expect(await writes.useSourceName(id, "calibre", "title")).toMatchObject({ now: { title: PHILOSOPHER } });
  });
});

describe("AC-6: a sync over an unchanged library", () => {
  it("writes nothing for a book with a typed name and lists nothing under in", async () => {
    const id = await addTyped();
    await sync(record(7, PHILOSOPHER));
    const xmin = async () => ({
      book: (await sql`SELECT xmin::text AS x FROM books WHERE id = ${id}`)[0].x,
      names: [...await sql`SELECT source, xmin::text AS x FROM book_source_names WHERE book_id = ${id} ORDER BY source`],
    });
    const before = await xmin();
    const run = await sync(record(7, PHILOSOPHER));
    expect(run.report.in).toEqual([]);
    expect(await xmin()).toEqual(before);
  });
});
