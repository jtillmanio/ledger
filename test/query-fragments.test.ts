// Task 6.48 (TASK-333; docs/review/tech-debt.md TD-01, TD-02, TD-06): each books query rule is written once in
// src/db, as a fragment the queries share, so changing a rule changes it on every screen. The first half reads the
// source, every module of it (6.79); the second asks the TEST database that the words and the estimate say the same everywhere.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { DB, code, written } from "./db-source";

const USER = "test-user";

const sql = testSql();
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/plan-queries")
  & typeof import("../src/db/shared-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/plan-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

describe("each rule is written once in src/db (AC-1)", () => {
  it("the latest read: one join picks the last finished of a Read book's reads", () => {
    // holdingsFor, in the Calibre sync, writes it again: found when this test first read every module (TASK-374).
    expect(written(/FROM read_events \w+ WHERE [^`]{0,120}?ORDER BY \w+\.finished_on DESC NULLS LAST, \w+\.id DESC LIMIT 1 \) lr/g))
      .toEqual(["holdingsFor", "latestRead"]);
  });

  it("the words: one place multiplies pages by your words per page", () => {
    expect(written(/page_count \* COALESCE\(\w+\.words_per_page/g)).toEqual(["bookWords"]);
  });

  it("the estimate: one place says where the words came from", () => {
    expect(written(/WHEN \w+\.word_count IS NOT NULL THEN/g)).toEqual(["wordSource"]);
  });

  it("the owned formats: one list, and the Library's own, which its filter shares", () => {
    const list = /array_remove\(ARRAY\[(.*?)\], NULL\) AS owned/g;
    expect(written(list)).toEqual(["listBooks"]);
    expect(Object.values(DB).flatMap((text) => [...code(text).matchAll(list)].map((m) => m[1])).join()).toContain("CASE WHEN own.physical THEN 'physical' END");
    expect(written(/book_copies \w+ WHERE \w+\.book_id = b\.id AND \w+\.format = 'physical' AND \w+\.state = 'own'/g)).toEqual([]);
  });
});

describe("the words and the estimate, wherever a book's are read (AC-2, AC-3)", () => {
  beforeEach(async () => {
    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
    await sql`INSERT INTO reading_settings (user_id, words_per_page) VALUES (${USER}, 300)`;
    await sql`INSERT INTO books (id, title, page_count) VALUES ('p49', 'Forty-nine', 49), ('p50', 'Fifty', 50), ('none', 'No pages', NULL)`;
    await sql`INSERT INTO books (id, title, page_count, word_count, word_count_source) VALUES
      ('stated', 'Stated', 400, 90000, 'stated'), ('stored', 'Stored', 10, 70000, 'estimated')`;
  });

  const want = [
    { id: "none", words: null, estimated: false },
    { id: "p49", words: null, estimated: false },
    { id: "p50", words: 15_000, estimated: true },
    { id: "stated", words: 90_000, estimated: false },
    { id: "stored", words: 70_000, estimated: true },
  ];

  it("parkedBooks and planBook: 49 pages have no words, 50 have 50 times your words per page, and estimated is never null", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) SELECT ${USER}, id, 'parked', '2027-01-01' FROM books`;
    const parked = (await q.parkedBooks(USER)).map(({ id, words, estimated }) => ({ id, words, estimated }));
    expect(parked.sort((a, b) => a.id.localeCompare(b.id))).toEqual(want);
    for (const w of want) expect(await q.planBook(USER, w.id)).toMatchObject(w);
  });

  it("booksInHand: the same words", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status) SELECT ${USER}, id, 'reading' FROM books`;
    const inHand = Object.fromEntries((await q.booksInHand(USER)).map((b) => [b.id, b.words]));
    expect(inHand).toEqual(Object.fromEntries(want.map((w) => [w.id, w.words])));
  });
});
