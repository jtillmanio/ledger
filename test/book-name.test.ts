// Task 5.56, 2 of 3 (TASK-289, D-251): the book sheet's name writes, POST and
// DELETE /api/books/name, against the TEST database: a title or author typed,
// a source's taken back, each refusal in the words its field shows, and the
// undo's token, checked before anything is written. Then what the sheet reads
// (`bookDetail`'s `names`), and the name a renamed Hardcover book keeps so a
// later sync still finds it. The rules themselves are test/own-title.test.ts's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let route: typeof import("../src/app/api/books/name/route");
let queries: typeof import("../src/db/queries");
let calibre: typeof import("../src/db/calibre-sync");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/books/name/route");
  queries = await import("../src/db/queries");
  calibre = await import("../src/db/calibre-sync");
  appSql = (await import("../src/db")).sql;
});

const PHILOSOPHER = "Harry Potter and the Philosopher's Stone";
const SORCERER = "Harry Potter and the Sorcerer's Stone";
const ROWLING = "J.K. Rowling";

beforeEach(async () => {
  delete process.env.HARDCOVER_API_TOKEN;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("the test reached the network"); }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('j-k-rowling', ${ROWLING})`;
  await sql`INSERT INTO books (id, title, author_id, hardcover_id) VALUES ('hp1', ${PHILOSOPHER}, 'j-k-rowling', 4242)`;
  await sql`INSERT INTO books (id, title, author_id) VALUES ('hp2', 'Chamber of Secrets', 'j-k-rowling')`;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await appSql.end();
  await sql.end();
});

async function call(method: "POST" | "DELETE", body: unknown) {
  const res = await route[method](new Request("http://test/api/books/name", {
    method, body: JSON.stringify(body), headers: { "content-type": "application/json" },
  }));
  return { status: res.status, body: await res.json() };
}
const name = async (id = "hp1") => {
  const [b] = await sql`SELECT b.title, a.name AS author, b.title_by_hand, b.author_by_hand
    FROM books b LEFT JOIN authors a ON a.id = b.author_id WHERE b.id = ${id}`;
  return b;
};
const THEIRS = { title: PHILOSOPHER, author: ROWLING, title_by_hand: false, author_by_hand: false };

describe("a name typed on the sheet", () => {
  it("one write changes both fields, and its undo puts both back", async () => {
    const done = await call("POST", { bookId: "hp1", title: SORCERER, author: "Joanne Rowling" });
    expect(done.status).toBe(200);
    expect(await name()).toEqual({ title: SORCERER, author: "Joanne Rowling", title_by_hand: true, author_by_hand: true });
    expect(await call("DELETE", { change: done.body.change })).toEqual({ status: 200, body: { ok: true } });
    expect(await name()).toEqual(THEIRS);
  });

  it("the same name changes nothing and answers no change", async () => {
    expect(await call("POST", { bookId: "hp1", title: `  ${PHILOSOPHER} ` })).toEqual({ status: 200, body: { ok: true, change: null } });
    expect(await name()).toEqual(THEIRS);
  });

  it("an empty title or author is refused with its field; another book's name is refused, naming it (AC-3)", async () => {
    expect(await call("POST", { bookId: "hp1", title: "  " })).toEqual({ status: 400, body: { error: "Title is required", field: "title" } });
    expect(await call("POST", { bookId: "hp1", author: "" })).toEqual({ status: 400, body: { error: "Author is required", field: "author" } });
    expect(await call("POST", { bookId: "hp1", title: "chamber of secrets" })).toEqual({ status: 409,
      body: { reason: "taken", error: "You already have Chamber of Secrets by this author", bookId: "hp2" } });
    expect(await name()).toEqual(THEIRS);
  });

  it("a malformed request is a 400 and an unknown or removed book a 404", async () => {
    for (const bad of [null, {}, { bookId: "hp1" }, { bookId: "hp1", title: 4 }, { bookId: "", title: "T" }, { bookId: "hp1", title: "x".repeat(301) },
      { bookId: "hp1", use: "goodreads", field: "title" }, { bookId: "hp1", use: "calibre", field: "pages" }]) {
      expect((await call("POST", bad)).status, JSON.stringify(bad)?.slice(0, 60)).toBe(400);
    }
    expect((await call("POST", { bookId: "nope", title: "T" })).status).toBe(404);
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'hp1'`;
    expect((await call("POST", { bookId: "hp1", title: "T" })).status).toBe(404);
  });

  it("an undo is refused once the name has changed since, and a token that isn't one is a 400, both writing nothing", async () => {
    const { change } = (await call("POST", { bookId: "hp1", title: SORCERER })).body;
    await call("POST", { bookId: "hp1", title: "Third" });
    expect((await call("DELETE", { change })).status).toBe(409);
    for (const bad of [null, {}, { ...change, bookId: 3 }, { ...change, prior: null }, { ...change, prior: { ...change.prior, title: "" } },
      { ...change, now: { ...change.now, titleByHand: "yes" } }, { ...change, prior: { ...change.prior, authorId: 7 } }]) {
      expect((await call("DELETE", { change: bad })).status, JSON.stringify(bad)?.slice(0, 60)).toBe(400);
    }
    expect((await name()).title).toBe("Third");
  });
});

describe("Use Hardcover's and Use Calibre's", () => {
  it("the sheet lists a source's name only for a field that is yours and differs, one kept with Keep mine too", async () => {
    const names = async () => (await queries.bookDetail(USER, "hp1"))!.names;
    expect(await names()).toEqual([]);
    await call("POST", { bookId: "hp1", title: SORCERER });
    const listed = [{ source: "hardcover", field: "title", theirs: PHILOSOPHER }];
    expect(await names()).toEqual(listed);
    await sql`UPDATE book_source_names SET hidden = true`;
    expect(await queries.bookNameDifferences("hp1")).toEqual([]);
    expect(await names()).toEqual(listed);
    await call("POST", { bookId: "hp1", title: PHILOSOPHER });
    expect(await names()).toEqual([]);
  });

  it("takes the source's title, no longer yours; its undo puts yours back; with nothing to take it is a 409", async () => {
    expect((await call("POST", { bookId: "hp1", use: "hardcover", field: "title" })).status).toBe(409);
    await call("POST", { bookId: "hp1", title: SORCERER });
    const took = await call("POST", { bookId: "hp1", use: "hardcover", field: "title" });
    expect(await name()).toEqual(THEIRS);
    await call("DELETE", { change: took.body.change });
    expect(await name()).toMatchObject({ title: SORCERER, title_by_hand: true });
  });
});

describe("a renamed Hardcover book Calibre doesn't have yet", () => {
  const sync = () => calibre.syncCalibre(USER, {
    records: [{ calibreId: 7, title: PHILOSOPHER, authors: [ROWLING] }], calibreIds: [7], missingColumns: [],
  });

  it("keeps the name it had, so the sync finds it: its Calibre id is linked, no second book, your title stays (AC-1)", async () => {
    await call("POST", { bookId: "hp1", title: SORCERER });
    await sync();
    expect([...await sql`SELECT id, title, calibre_id FROM books WHERE deleted_at IS NULL ORDER BY id`]).toEqual([
      { id: "hp1", title: SORCERER, calibre_id: 7 }, { id: "hp2", title: "Chamber of Secrets", calibre_id: null }]);
  });

  it("never replaces the name the add recorded, and a book with no Hardcover id records none", async () => {
    await sql`INSERT INTO book_source_names (book_id, source, title, author) VALUES ('hp1', 'hardcover', 'From the add', ${ROWLING})`;
    await call("POST", { bookId: "hp1", title: SORCERER });
    await call("POST", { bookId: "hp2", title: "Mine" });
    expect([...await sql`SELECT book_id, title FROM book_source_names`]).toEqual([{ book_id: "hp1", title: "From the add" }]);
  });
});
