// Task 5.19 (TASK-308; F-38, D-61): an add finds a book's series by the series' name, never by the slug of it, and a
// gap row's link names the series it came from. Against the TEST database, through the routes the screens call. The
// link's shape is test/book-add-hand.test.ts's, the form's half test/add-book-sheet.test.tsx's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { handHref, handParam } from "../src/lib/book-add";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let books: typeof import("../src/app/api/books/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let q: typeof import("../src/db/grouping-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  books = await import("../src/app/api/books/route");
  bulk = await import("../src/app/api/books/bulk/route");
  q = await import("../src/db/grouping-queries");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('ann-one', 'Ann One'), ('bob-two', 'Bob Two')`;
});

/** A series of a stated 4 with books at 1, 2 and 4: a gap at #3. */
async function series(id: string, name: string, author: string) {
  await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES (${id}, ${name}, ${author}, 4)`;
  for (const n of [1, 2, 4]) {
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
      VALUES (${`${id}-${n}`}, ${`${id} book ${n}`}, ${author}, ${id}, ${n})`;
  }
}

const req = (body: unknown) =>
  new Request("http://test/api", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function add(item: unknown) {
  const res = await books.POST(req({ item }));
  return { status: res.status, body: await res.json() };
}
const hand = (h: Record<string, unknown>) =>
  add({ hand: { title: "New One", author: "Ann One", series: null, position: null, pages: null, words: null, ...h } });

/** What By hand holds when it is opened from a series page's gap row: the page's gap, the link, then the reader. */
async function fromGap(seriesId: string) {
  const page = (await q.seriesPage(USER, seriesId))!;
  expect(page.gaps).toEqual([3]);
  const url = new URL(handHref(page, page.gaps[0]), "http://x").searchParams;
  const start = handParam(url.get("series")!, url.get("n")!, url.get("id")!)!;
  return { series: start.series, seriesId: start.seriesId, position: Number(start.position) };
}

/** Where a title landed: its series and its place. */
const landed = (title = "New One") => sql<{ series_id: string | null; pos: number | null }[]>`
  SELECT series_id, series_position::float AS pos FROM books WHERE title = ${title} AND deleted_at IS NULL`.then((r) => [...r]);
const seriesRows = () => sql<{ id: string; name: string }[]>`SELECT id, name FROM book_series ORDER BY id`.then((r) => [...r]);
const counts = async () => (await sql`SELECT (SELECT count(*) FROM books)::int AS books, (SELECT count(*) FROM book_series)::int AS series,
  (SELECT count(*) FROM authors)::int AS authors, (SELECT count(*) FROM book_status)::int AS status`)[0];

describe("two series whose names share a slug: Foo (foo) and Foo. (foo-x) (AC-1)", () => {
  beforeEach(async () => {
    await series("foo", "Foo", "ann-one");
    await series("foo-x", "Foo.", "ann-one");
  });

  it.each([["foo-x"], ["foo"]])("By hand opened from %s's gap row lands the book there at #3, and none in the other", async (id) => {
    expect((await hand(await fromGap(id))).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: id, pos: 3 }]);
    expect((await q.seriesPage(USER, id))!.gaps).toEqual([]);
    expect((await q.seriesPage(USER, id === "foo" ? "foo-x" : "foo"))!.gaps).toEqual([3]);
    expect(await seriesRows()).toHaveLength(2);
  });

  it("typing Foo. with no id lands in foo-x, typing Foo in foo, and neither makes a third series", async () => {
    expect((await hand({ series: "Foo.", position: 3 })).status).toBe(200);
    expect((await hand({ title: "New Two", series: "Foo", position: 3 })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 3 }]);
    expect(await landed("New Two")).toEqual([{ series_id: "foo", pos: 3 }]);
    expect(await seriesRows()).toHaveLength(2);
  });

  it("an id no series has is no error: the name decides (AC-2)", async () => {
    const start = handParam("Foo.", "3", "no-such-series")!;
    expect(start).toEqual({ series: "Foo.", position: "3", seriesId: "no-such-series" });
    expect((await hand({ series: start.series, seriesId: start.seriesId, position: 3 })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 3 }]);
  });

  it.each([["foo", "Foo.", "foo-x"], ["foo-x", "Foo", "foo"]])("opened from %s's gap row, Series changed to %s: the book lands in %s (AC-3)", async (from, typed, to) => {
    expect((await hand({ ...(await fromGap(from)), series: typed })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: to, pos: 3 }]);
    expect(await seriesRows()).toHaveLength(2);
  });

  it("an id that isn't one is a 400, writing nothing", async () => {
    const before = await counts();
    for (const seriesId of [7, {}, "", "x".repeat(301)]) expect((await hand({ series: "Foo", seriesId })).status).toBe(400);
    expect(await counts()).toEqual(before);
  });

  it("a paste and a Hardcover result go by the name too", async () => {
    const pasted = await bulk.POST(req({ items: [{ title: "New One", author: "Ann One", series: "Foo.", position: 3 }] }));
    expect(pasted.status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 3 }]);
    const item = { hardcoverId: 7, title: "New Two", authors: ["Ann One"], year: null, pages: null, coverUrl: null, series: "Foo.", position: 5 };
    expect((await add({ hardcover: item })).status).toBe(200);
    expect(await landed("New Two")).toEqual([{ series_id: "foo-x", pos: 5 }]);
  });
});

describe("a series' name is found case and spacing aside (AC-4)", () => {
  it.each([["the dark tower"], ["  The   Dark  Tower "], ["THE DARK TOWER"]])("%j lands in The Dark Tower and makes none", async (typed) => {
    await series("dt", "The Dark Tower", "ann-one");
    expect((await hand({ series: typed, position: 3 })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "dt", pos: 3 }]);
    expect(await seriesRows()).toEqual([{ id: "dt", name: "The Dark Tower" }]);
  });
});

describe("a new series whose slug is taken (AC-5)", () => {
  it("is made under its own id, and both keep their own books", async () => {
    await series("foo", "Foo", "ann-one");
    expect((await hand({ series: "Foo!", position: 1 })).status).toBe(200);
    expect(await seriesRows()).toEqual([{ id: "foo", name: "Foo" }, { id: "foo-x", name: "Foo!" }]);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 1 }]);
    // A third name on the same slug takes the next id.
    expect((await hand({ title: "New Two", series: "Foo?", position: 1 })).status).toBe(200);
    expect(await landed("New Two")).toEqual([{ series_id: "foo-x-x", pos: 1 }]);
    expect((await q.seriesPage(USER, "foo"))!.books.map((b) => b.id)).toEqual(["foo-1", "foo-2", "foo-4"]);
  });

  it("two made by one paste are two series, and one name on two lines is one", async () => {
    const line = (title: string, series: string) => ({ title, author: "Ann One", series, position: 1 });
    expect((await bulk.POST(req({ items: [line("A", "Bar"), line("B", "Bar."), line("C", "bar")] }))).status).toBe(200);
    expect(await seriesRows()).toEqual([{ id: "bar", name: "Bar" }, { id: "bar-x", name: "Bar." }]);
    expect((await sql`SELECT title, series_id FROM books ORDER BY title`).map((r) => [r.title, r.series_id]))
      .toEqual([["A", "bar"], ["B", "bar-x"], ["C", "bar"]]);
  });
});

describe("two series with one name and no id (AC-1, the owner's branch)", () => {
  beforeEach(async () => {
    await series("foo", "Foo", "ann-one");
    await series("foo-x", "Foo", "bob-two");
  });

  it("land in the one whose author matches", async () => {
    expect((await hand({ author: "Bob Two", series: "Foo", position: 3 })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 3 }]);
  });

  it("are refused with a reason when neither author matches, writing nothing", async () => {
    const before = await counts();
    const { status, body } = await hand({ author: "Cy Three", series: "Foo", position: 3 });
    expect(status).toBe(409);
    expect(body).toEqual({ reason: "series",
      error: "You have 2 series called Foo, and the author doesn't say which. Add it from a gap on that series' own page, or by hand with Series empty." });
    expect(await counts()).toEqual(before);
  });

  it("are refused when both are the author's", async () => {
    await sql`UPDATE book_series SET author_id = 'ann-one'`;
    expect(await hand({ series: "Foo", position: 3 })).toMatchObject({ status: 409, body: { reason: "series" } });
    expect(await landed()).toEqual([]);
  });

  it("the gap row's id still says which", async () => {
    expect((await hand({ ...(await fromGap("foo-x")), author: "Cy Three" })).status).toBe(200);
    expect(await landed()).toEqual([{ series_id: "foo-x", pos: 3 }]);
  });

  it("refuse a whole paste and a whole checked list, writing nothing", async () => {
    const before = await counts();
    const items = [{ title: "Fine", author: "Cy Three", series: null, position: null }, { title: "Not", author: "Cy Three", series: "Foo", position: 3 }];
    const pasted = await bulk.POST(req({ items }));
    expect(pasted.status).toBe(409);
    expect(await pasted.json()).toMatchObject({ reason: "series", error: expect.stringContaining("2 series called Foo") });
    const hardcover = { hardcoverId: 7, title: "Not", authors: ["Cy Three"], year: null, pages: null, coverUrl: null, series: "Foo", position: 3 };
    const picked = await bulk.POST(req({ picked: [{ use: "foo-1" }, { hardcover }] }));
    expect(picked.status).toBe(409);
    expect(await picked.json()).toMatchObject({ reason: "series" });
    expect(await counts()).toEqual(before);
  });
});
