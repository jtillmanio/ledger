// Task 8.6, part 1 of 2 (TASK-201, F-34; D-91, D-159) against the TEST database: a shelf of kind `titles` holds
// films and shows in your own order with a note each (shelf_titles), a book can't go on a title shelf nor a
// title on a book shelf (the write answers 400), and what a filtered list shows goes on a shelf in one write
// with one undo (*Add these to a shelf…*). The shelf pages and the list action on screen are TASK-202's.
// The writes go through the routes, as the screen will send them.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film, show } from "./watch-fixtures";

const USER = "test-user";
const OTHER = "someone-else";
// The signed-in user; null is a request with no valid session.
const session = { user: USER as string | null };

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => session.user,
}));

const sql = testSql();
let w: typeof import("../src/db/writes");
let tw: typeof import("../src/db/title-shelf-writes");
let q: typeof import("../src/db/watch-queries");
let bq: typeof import("../src/db/queries");
let list: typeof import("../src/app/api/watch/shelves/route");
let one: typeof import("../src/app/api/watch/shelves/[id]/route");
let books: typeof import("../src/app/api/books/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/writes");
  tw = await import("../src/db/title-shelf-writes");
  q = await import("../src/db/watch-queries");
  bq = await import("../src/db/queries");
  list = await import("../src/app/api/watch/shelves/route");
  one = await import("../src/app/api/watch/shelves/[id]/route");
  books = await import("../src/app/api/books/route");
  bulk = await import("../src/app/api/books/bulk/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

// Three thrillers (Zodiac a film, Alien a film, Mindhunter a show), added to the catalog in that order, which is
// not the list's order (by name); Fargo and Heat are crime films. Three shelves of yours: Noir (a
// titles shelf), Fiction (a books shelf) and Crime nights (a titles shelf); a book shelf and a titles shelf
// belong to someone else; and a book, dt1.
beforeEach(async () => {
  session.user = USER;
  await truncateAll(sql);
  await sql`TRUNCATE shelves CASCADE`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test'), (${OTHER}, 'Other')`;
  await sql`INSERT INTO authors (id, name) VALUES ('king', 'Stephen King')`;
  await sql`INSERT INTO books (id, title, author_id) VALUES ('dt1', 'The Gunslinger', 'king'), ('dt2', 'The Drawing of the Three', 'king')`;
  await film(sql, "movie-1", { name: "Zodiac", genres: ["Thriller"], year: 2007 });
  await film(sql, "movie-2", { name: "Alien", genres: ["Thriller"], year: 1979 });
  await show(sql, "tv-3", 2, { name: "Mindhunter", genres: ["Thriller"], year: 2017 });
  await film(sql, "movie-4", { name: "Fargo", genres: ["Crime"], year: 1996 });
  await film(sql, "movie-5", { name: "Heat", genres: ["Crime"], year: 1995 });
  await sql`
    INSERT INTO shelves (id, name, user_id, kind) VALUES
      ('noir', 'Noir', ${USER}, 'titles'), ('fiction', 'Fiction', ${USER}, 'books'),
      ('crime-nights', 'Crime nights', ${USER}, 'titles'),
      ('theirs', 'Theirs', ${OTHER}, 'books'), ('their-films', 'Their films', ${OTHER}, 'titles')`;
});

function json(body: unknown, method: string) {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
function post(body: unknown) {
  return list.POST(new Request("http://ledger.test/api/watch/shelves", json(body, "POST")));
}
function undoAdd(change: unknown) {
  return list.PATCH(new Request("http://ledger.test/api/watch/shelves", json({ undo: change }, "PATCH")));
}
function patch(id: string, body: unknown) {
  return one.PATCH(new Request(`http://ledger.test/api/watch/shelves/${id}`, json(body, "PATCH")),
    { params: Promise.resolve({ id }) });
}
function del(id: string) {
  return one.DELETE(new Request(`http://ledger.test/api/watch/shelves/${id}`, { method: "DELETE" }),
    { params: Promise.resolve({ id }) });
}
function pasteTo(destination: unknown) {
  return bulk.POST(new Request("http://ledger.test/api/books/bulk", json({ items: [{ use: "dt1" }, { use: "dt2" }], destination }, "POST")));
}
function addBookTo(destination: unknown) {
  return books.POST(new Request("http://ledger.test/api/books", json({ item: { use: "dt1" }, destination }, "POST")));
}

/** Every shelf_titles row as `shelf:title:ordinal`, in shelf order. */
async function rows(shelf?: string) {
  const r = await sql<{ shelf_id: string; title_id: string; ordinal: number }[]>`
    SELECT shelf_id, title_id, ordinal FROM shelf_titles
    WHERE ${shelf ?? null}::text IS NULL OR shelf_id = ${shelf ?? null} ORDER BY shelf_id, ordinal, title_id`;
  return r.map((x) => `${x.shelf_id}:${x.title_id}:${x.ordinal}`);
}

/** The titles on a shelf in shelf order, as the ids alone. */
async function on(shelf: string) {
  return (await sql<{ title_id: string }[]>`SELECT title_id FROM shelf_titles WHERE shelf_id = ${shelf} ORDER BY ordinal`)
    .map((r) => r.title_id);
}

/** Everything a refusal must leave as it was. */
async function snapshot() {
  return {
    shelves: await sql`SELECT id, name, user_id, kind, description, deleted_at FROM shelves ORDER BY id`,
    shelfTitles: await sql`SELECT shelf_id, title_id, ordinal, note FROM shelf_titles ORDER BY shelf_id, title_id`,
    shelfBooks: await sql`SELECT shelf_id, book_id, ordinal, note FROM shelf_books ORDER BY shelf_id, book_id`,
  };
}

/** What the list shows for the Thriller filter: three titles, in the list's order (by name). */
async function thrillers() {
  return (await q.watchList({ genres: ["Thriller"] })).map((r) => r.id);
}

describe("the kind guard (AC-1)", () => {
  it("a pasted list can't go on a title shelf either: 400, and nothing is written", async () => {
    const before = await snapshot();
    const res = await pasteTo({ kind: "shelf", shelfId: "noir" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ reason: "wrong-kind" });
    expect(await w.addBooks(USER, [{ use: "dt1" }, { use: "dt2" }], { kind: "shelf", shelfId: "noir" })).toEqual({ ok: false, reason: "wrong-kind" });
    expect((await pasteTo({ kind: "shelf", shelfId: "nowhere" })).status).toBe(409);
    expect(await snapshot()).toEqual(before);
  });

  it("a book can't be added to a title shelf: 400, and nothing is written", async () => {
    const before = await snapshot();
    const res = await addBookTo({ kind: "shelf", shelfId: "noir" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ reason: "wrong-kind" });
    expect(await w.addBook(USER, { use: "dt1" }, { kind: "shelf", shelfId: "noir" })).toEqual({ ok: false, reason: "wrong-kind" });
    expect(await snapshot()).toEqual(before);
  });

  it("a shelf that is missing, another reader's or deleted is still the add's 409, not the kind guard", async () => {
    await sql`UPDATE shelves SET deleted_at = now() WHERE id = 'crime-nights'`;
    for (const shelfId of ["nowhere", "theirs", "their-films", "crime-nights"]) {
      expect((await addBookTo({ kind: "shelf", shelfId })).status).toBe(409);
    }
  });

  it("a title can't be added to a book shelf: 400, and nothing is written", async () => {
    const before = await snapshot();
    const res = await post({ titleIds: ["movie-1"], shelfId: "fiction" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ reason: "wrong-kind" });
    expect(await tw.addTitlesToShelf(USER, { shelfId: "fiction" }, ["movie-1"])).toEqual({ ok: false, reason: "wrong-kind" });
    expect(await snapshot()).toEqual(before);
  });

  it("a title can't be added to a shelf that is missing, another reader's or deleted: 404", async () => {
    await sql`UPDATE shelves SET deleted_at = now() WHERE id = 'crime-nights'`;
    const before = await snapshot();
    for (const shelfId of ["nowhere", "their-films", "crime-nights"]) {
      expect((await post({ titleIds: ["movie-1"], shelfId })).status).toBe(404);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("the shelf's own kind is what holds the row: a shelf_titles row for a books shelf is refused by no index, so the write is the guard", async () => {
    // Nothing but the write keeps a title off a books shelf (2.5e: two narrow tables, no polymorphic key).
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1"]);
    expect(await sql`SELECT 1 FROM shelf_titles st JOIN shelves s ON s.id = st.shelf_id WHERE s.kind <> 'titles'`).toEqual([]);
  });
});

describe("a shelf of films and shows (AC-1)", () => {
  it("a shelf holding a film and a show reads both, in shelf order, each with its note", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["tv-3", "movie-1"]);
    expect((await patch("noir", { titleId: "tv-3", note: "  Fincher again  " })).status).toBe(200);
    expect((await patch("noir", { titleId: "movie-1", note: "The long one" })).status).toBe(200);
    const shelf = await q.titleShelfDetail(USER, "noir");
    expect(shelf).toMatchObject({ id: "noir", name: "Noir", description: null });
    expect(shelf!.rows.map((r) => [r.kind, r.id, r.name, r.note])).toEqual([
      ["tv", "tv-3", "Mindhunter", "Fincher again"],
      ["movie", "movie-1", "Zodiac", "The long one"],
    ]);
  });

  it("an empty note clears it; the same title on two shelves keeps two notes", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1"]);
    await tw.addTitlesToShelf(USER, { shelfId: "crime-nights" }, ["movie-1"]);
    await patch("noir", { titleId: "movie-1", note: "a" });
    await patch("crime-nights", { titleId: "movie-1", note: "b" });
    expect((await q.titleShelfDetail(USER, "noir"))!.rows[0].note).toBe("a");
    expect((await q.titleShelfDetail(USER, "crime-nights"))!.rows[0].note).toBe("b");
    await patch("noir", { titleId: "movie-1", note: "   " });
    expect((await q.titleShelfDetail(USER, "noir"))!.rows[0].note).toBeNull();
    expect((await q.titleShelfDetail(USER, "crime-nights"))!.rows[0].note).toBe("b");
  });

  it("a note's undo puts the note before back, unless it has changed since", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1"]);
    const first = await (await patch("noir", { titleId: "movie-1", note: "one" })).json();
    const second = await (await patch("noir", { titleId: "movie-1", note: "two" })).json();
    expect((await patch("noir", { undo: first.change })).status).toBe(409);
    expect((await patch("noir", { undo: second.change })).status).toBe(200);
    expect((await q.titleShelfDetail(USER, "noir"))!.rows[0].note).toBe("one");
  });

  it("a description is the shelf's, trimmed; its undo restores it", async () => {
    const res = await (await patch("noir", { description: "  Rain on glass  " })).json();
    expect((await q.titleShelfDetail(USER, "noir"))!.description).toBe("Rain on glass");
    expect((await patch("noir", { undo: res.change })).status).toBe(200);
    expect((await q.titleShelfDetail(USER, "noir"))!.description).toBeNull();
  });

  it("a new shelf is made empty, and its undo removes it while it is bare", async () => {
    const res = await post({ name: "  Fall   films " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, shelf: { id: "fall-films", name: "Fall films" } });
    expect(await sql`SELECT kind, user_id FROM shelves WHERE id = 'fall-films'`).toEqual([{ kind: "titles", user_id: USER }]);
    await tw.addTitlesToShelf(USER, { shelfId: "fall-films" }, ["movie-1"]);
    expect((await del("fall-films")).status).toBe(409);
    await sql`DELETE FROM shelf_titles WHERE shelf_id = 'fall-films'`;
    expect((await del("fall-films")).status).toBe(200);
    expect(await sql`SELECT id FROM shelves WHERE id = 'fall-films'`).toEqual([]);
  });

  it("a name in use is refused within title shelves, case and spacing aside, and is free against a book shelf", async () => {
    const before = await snapshot();
    const res = await post({ name: "  CRIME   nights " });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("You already have a shelf called Crime nights.");
    expect((await post({ titleIds: ["movie-1"], newShelf: "noir" })).status).toBe(409);
    expect(await snapshot()).toEqual(before);
    // Another reader's title shelf and your own book shelf leave a name free; the id still never reuses one.
    expect((await post({ name: "Fiction" })).status).toBe(200);
    expect((await post({ name: "Their films" })).status).toBe(200);
    expect(await sql`SELECT id FROM shelves WHERE name = 'Fiction' ORDER BY id`).toEqual([{ id: "fiction" }, { id: "fiction-2" }]);
  });
});

describe("Add these to a shelf… (AC-1, AC-2)", () => {
  it("a list filtered to titles adds a row each, in the list's order; Undo removes them; a later title doesn't join", async () => {
    const shown = await thrillers();
    expect(shown).toEqual(["movie-2", "tv-3", "movie-1"]); // Alien, Mindhunter, Zodiac: by name, not as added
    const three = shown;
    const res = await post({ titleIds: three, shelfId: "noir" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, change: { shelfId: "noir", created: false, added: three } });
    expect(await rows()).toEqual(["noir:movie-2:1", "noir:tv-3:2", "noir:movie-1:3"]);

    // A title added to the catalog afterwards, matching the filter, is not on the shelf: it doesn't follow.
    await film(sql, "movie-6", { name: "Brazil", genres: ["Thriller"], year: 1985 });
    expect(await thrillers()).toContain("movie-6");
    expect(await on("noir")).toEqual(three);
    expect(await rows()).toHaveLength(3);

    expect((await undoAdd(body.change)).status).toBe(200);
    expect(await rows()).toEqual([]);
    expect(await sql`SELECT id FROM shelves WHERE id = 'noir'`).toEqual([{ id: "noir" }]); // an existing shelf stays
  });

  it("adds to a new shelf in the same write, and its undo removes the shelf too", async () => {
    const three = await thrillers();
    expect(three).toHaveLength(3);
    const res = await post({ titleIds: three, newShelf: "  Rainy  nights " });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, change: { shelfId: "rainy-nights", name: "Rainy nights", created: true, added: three } });
    expect(await rows("rainy-nights")).toEqual(three.map((id, i) => `rainy-nights:${id}:${i + 1}`));
    expect((await undoAdd(body.change)).status).toBe(200);
    expect(await rows()).toEqual([]);
    expect(await sql`SELECT id FROM shelves WHERE id = 'rainy-nights'`).toEqual([]);
  });

  it("a title already on the shelf records no second row; the bulk add skips it and keeps the others in list order (AC-2)", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-5"]); // Heat, on the shelf already
    const res = await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-2", "movie-5", "tv-3", "movie-2"]);
    expect(res).toMatchObject({ ok: true, added: ["movie-2", "tv-3"], already: ["movie-5"], gone: [] });
    expect(await rows()).toEqual(["noir:movie-5:1", "noir:movie-2:2", "noir:tv-3:3"]);
    // One by one: the same title again changes nothing.
    expect(await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["tv-3"])).toMatchObject({ ok: true, added: [], already: ["tv-3"] });
    expect(await rows("noir")).toHaveLength(3);
  });

  it("an add that records nothing has nothing to undo, and a skipped title is not removed by another add's undo", async () => {
    const first = await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-2"]);
    const second = await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-2", "tv-3"]);
    if (!first.ok || !second.ok) throw new Error("adds refused");
    expect(second.added).toEqual(["tv-3"]);
    expect(await tw.undoAddTitles(USER, second)).toBe(true);
    expect(await on("noir")).toEqual(["movie-2"]);
  });

  it("an unknown or soft-deleted title is skipped and counted, never an error", async () => {
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'movie-4'`;
    const res = await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-2", "movie-4", "nobody"]);
    expect(res).toMatchObject({ ok: true, added: ["movie-2"], gone: ["movie-4", "nobody"] });
    expect(await rows()).toEqual(["noir:movie-2:1"]);
  });

  it("a new shelf whose titles are all gone is still made, and nothing joins it", async () => {
    const res = await tw.addTitlesToShelf(USER, { newShelf: "Empty" }, ["nobody"]);
    expect(res).toMatchObject({ ok: true, created: true, added: [], gone: ["nobody"] });
    expect(await rows()).toEqual([]);
  });

  it("the undo is refused, changing nothing, once a row it added has gone, changed or the shelf gained a description", async () => {
    const add = await tw.addTitlesToShelf(USER, { newShelf: "Rainy" }, ["movie-2", "tv-3"]);
    if (!add.ok) throw new Error("add refused");
    await patch("rainy", { titleId: "tv-3", note: "x" });
    let before = await snapshot();
    expect(await tw.undoAddTitles(USER, add)).toBe(false);
    expect(await snapshot()).toEqual(before);
    await patch("rainy", { titleId: "tv-3", note: "" });
    await patch("rainy", { description: "d" });
    before = await snapshot();
    expect(await tw.undoAddTitles(USER, add)).toBe(false); // a shelf it made, no longer bare
    expect(await snapshot()).toEqual(before);
    await patch("rainy", { description: "" });
    await patch("rainy", { titleId: "movie-2", remove: true });
    expect(await tw.undoAddTitles(USER, add)).toBe(false);
    expect(await on("rainy")).toEqual(["tv-3"]);
  });

  it("another reader's undo, or a shelf that is not a title shelf, answers 404", async () => {
    const add = await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-2"]);
    if (!add.ok) throw new Error("add refused");
    expect(await tw.undoAddTitles(OTHER, add)).toBeNull();
    expect((await undoAdd({ shelfId: "fiction", name: "Fiction", created: false, added: add.added })).status).toBe(404);
    expect(await rows()).toEqual(["noir:movie-2:1"]);
  });

  it.each([
    ["no titles key", {}],
    ["titleIds that isn't a list", { titleIds: "movie-1", shelfId: "noir" }],
    ["titleIds with an empty id", { titleIds: [""], shelfId: "noir" }],
    ["an empty list", { titleIds: [], shelfId: "noir" }],
    ["both a shelf and a new shelf", { titleIds: ["movie-1"], shelfId: "noir", newShelf: "X" }],
    ["neither a shelf nor a new shelf", { titleIds: ["movie-1"] }],
    ["an empty new shelf name", { titleIds: ["movie-1"], newShelf: "  " }],
    ["an extra key", { titleIds: ["movie-1"], shelfId: "noir", more: 1 }],
  ])("a body with %s is a 400 that writes nothing", async (_name, body) => {
    const before = await snapshot();
    expect((await post(body)).status).toBe(400);
    expect(await snapshot()).toEqual(before);
  });

  it("a request with no session is a 401", async () => {
    session.user = null;
    expect((await post({ titleIds: ["movie-1"], shelfId: "noir" })).status).toBe(401);
    expect((await patch("noir", { titleId: "movie-1", to: 1 })).status).toBe(401);
    expect((await del("noir")).status).toBe(401);
  });
});

describe("the order of a shelf (AC-3)", () => {
  beforeEach(async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1", "tv-3", "movie-2"]);
  });

  it("moving a title on a three-title shelf keeps ordinals 1–3, and its undo puts the order back", async () => {
    const res = await patch("noir", { titleId: "movie-2", to: 1 });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change).toMatchObject({ before: ["movie-1", "tv-3", "movie-2"], after: ["movie-2", "movie-1", "tv-3"] });
    expect(await rows()).toEqual(["noir:movie-2:1", "noir:movie-1:2", "noir:tv-3:3"]);
    expect((await patch("noir", { titleId: "movie-2", to: 99 })).status).toBe(200); // clamped to the end
    expect(await rows()).toEqual(["noir:movie-1:1", "noir:tv-3:2", "noir:movie-2:3"]);
    expect((await patch("noir", { undo: change })).status).toBe(409); // the order has moved on since
    const back = await (await patch("noir", { titleId: "tv-3", to: 3 })).json();
    expect((await patch("noir", { undo: back.change })).status).toBe(200);
    expect(await rows()).toEqual(["noir:movie-1:1", "noir:tv-3:2", "noir:movie-2:3"]);
  });

  it("taking the second off closes the gap; its undo puts the row back with its note at its place", async () => {
    await patch("noir", { titleId: "tv-3", note: "keep me" });
    const res = await patch("noir", { titleId: "tv-3", remove: true });
    expect(res.status).toBe(200);
    const { change } = await res.json();
    expect(change).toMatchObject({ note: "keep me", before: ["movie-1", "tv-3", "movie-2"], after: ["movie-1", "movie-2"] });
    expect(await rows()).toEqual(["noir:movie-1:1", "noir:movie-2:2"]);
    expect(await sql`SELECT 1 FROM titles WHERE id = 'tv-3' AND deleted_at IS NULL`).toHaveLength(1); // the title stays
    expect((await patch("noir", { undo: change })).status).toBe(200);
    expect(await rows()).toEqual(["noir:movie-1:1", "noir:tv-3:2", "noir:movie-2:3"]);
    expect((await q.titleShelfDetail(USER, "noir"))!.rows[1].note).toBe("keep me");
  });

  it("a removal's undo is refused once the shelf has changed since", async () => {
    const { change } = await (await patch("noir", { titleId: "tv-3", remove: true })).json();
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-4"]);
    const before = await snapshot();
    expect((await patch("noir", { undo: change })).status).toBe(409);
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ["a title not on the shelf", "noir", { titleId: "movie-5", to: 1 }],
    ["a title that doesn't exist", "noir", { titleId: "nobody", note: "x" }],
    ["a missing shelf", "nowhere", { titleId: "movie-1", to: 1 }],
    ["another reader's shelf", "their-films", { titleId: "movie-1", remove: true }],
    ["a books shelf", "fiction", { titleId: "movie-1", note: "x" }],
  ])("a move, note or removal on %s is a 404 that writes nothing", async (_name, id, body) => {
    const before = await snapshot();
    expect((await patch(id, body)).status).toBe(404);
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ["no key", {}],
    ["a position under 1", { titleId: "movie-1", to: 0 }],
    ["a position that isn't an integer", { titleId: "movie-1", to: 1.5 }],
    ["remove: false", { titleId: "movie-1", remove: false }],
    ["a note and a position", { titleId: "movie-1", note: "x", to: 1 }],
    ["a note that isn't text", { titleId: "movie-1", note: 4 }],
  ])("a body with %s is a 400 that writes nothing", async (_name, body) => {
    const before = await snapshot();
    expect((await patch("noir", body)).status).toBe(400);
    expect(await snapshot()).toEqual(before);
  });
});

describe("a title that is gone (AC-4)", () => {
  beforeEach(async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1", "tv-3", "movie-2"]);
  });

  it("a title soft-deleted after it was shelved is on no shelf's read, and its row keeps its place", async () => {
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'tv-3'`;
    expect((await q.titleShelfDetail(USER, "noir"))!.rows.map((r) => r.id)).toEqual(["movie-1", "movie-2"]);
    expect((await q.titleShelves(USER)).find((s) => s.id === "noir")).toMatchObject({ titles: 2 });
    expect(await rows()).toEqual(["noir:movie-1:1", "noir:tv-3:2", "noir:movie-2:3"]); // the row stays, for a restore
    await sql`UPDATE titles SET deleted_at = NULL WHERE id = 'tv-3'`;
    expect((await q.titleShelfDetail(USER, "noir"))!.rows.map((r) => r.id)).toEqual(["movie-1", "tv-3", "movie-2"]);
  });

  it("a move among the live titles closes up behind it and leaves the gone one where it was among its neighbours", async () => {
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'tv-3'`;
    expect((await patch("noir", { titleId: "movie-2", to: 1 })).status).toBe(200);
    expect(await rows()).toEqual(["noir:movie-2:1", "noir:movie-1:2", "noir:tv-3:3"]);
    expect((await q.titleShelfDetail(USER, "noir"))!.rows.map((r) => r.id)).toEqual(["movie-2", "movie-1"]);
  });

  it("a note, a move or a removal of the gone title is refused, and a shelf's reads leave it out", async () => {
    await sql`UPDATE titles SET deleted_at = now() WHERE id = 'tv-3'`;
    const before = await snapshot();
    for (const body of [{ titleId: "tv-3", note: "x" }, { titleId: "tv-3", to: 1 }, { titleId: "tv-3", remove: true }]) {
      expect((await patch("noir", body)).status).toBe(404);
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe("what a read answers", () => {
  it("lists your title shelves by name with a live count, never another reader's or a book shelf", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1", "tv-3"]);
    await sql`UPDATE shelves SET deleted_at = now() WHERE id = 'crime-nights'`;
    expect(await q.titleShelves(USER)).toEqual([{ id: "noir", name: "Noir", titles: 2 }]);
    expect(await q.titleShelfDetail(USER, "fiction")).toBeNull();
    expect(await q.titleShelfDetail(USER, "their-films")).toBeNull();
    expect(await q.titleShelfDetail(USER, "crime-nights")).toBeNull();
    const res = await list.GET();
    expect(await res.json()).toEqual({ shelves: [{ id: "noir", name: "Noir", titles: 2 }] });
  });

  it("no title shelf reaches the book shelves' reads", async () => {
    await tw.addTitlesToShelf(USER, { shelfId: "noir" }, ["movie-1"]);
    expect((await bq.bookShelves(USER)).map((s) => s.id)).toEqual(["fiction"]);
  });
});
