// Task 5.54, part 1 of 3 (TASK-282, F-73, D-249) against the TEST database: a copy you want is a `want` row in
// book_copies, written, got, removed and undone through /api/books/owned, and the Collection page's two reads
// (`collection`, *Want* and *Own*) list them by series. Wanting a copy changes no status and no plan; *Got it*
// changes one thing more than the copy, a book with no status becomes Unlisted (D-152). What you own everywhere
// else counting `own` copies alone is test/book-copies.test.ts; the Add books destinations are TASK-283's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { SyncResult } from "../src/db/calibre-sync";
import type { CopyChange } from "../src/db/book-copy-writes";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const TODAY = "2026-12-20";
const session = { user: USER as string | null };

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => session.user,
}));

const sql = testSql();
let q: typeof import("../src/db/collection-queries")
  & typeof import("../src/db/library-queries")
  & typeof import("../src/db/shared-queries");
let route: typeof import("../src/app/api/books/owned/route");
let calibre: typeof import("../src/app/api/calibre/sync/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/collection-queries")),
    ...(await import("../src/db/library-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  route = await import("../src/app/api/books/owned/route");
  calibre = await import("../src/app/api/calibre/sync/route");
  appSql = (await import("../src/db")).sql;
});

// Saga: five live books, 1 to 3 owned on paper, and one removed. `solo` is in no series and has no status.
beforeEach(async () => {
  session.user = USER;
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('abe', 'Abe Author'), ('zed', 'Zed Writer')`;
  await sql`INSERT INTO book_series (id, name) VALUES ('saga', 'Saga'), ('bare', 'Bare')`;
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, calibre_id) VALUES
    ('s1', 'Saga One', 'abe', 'saga', 1, NULL), ('s2', 'Saga Two', 'abe', 'saga', 2, NULL),
    ('s3', 'Saga Three', 'abe', 'saga', 3, NULL), ('s4', 'Saga Four', 'abe', 'saga', 4, 4),
    ('s5', 'Saga Five', 'abe', 'saga', 5, NULL),
    ('b1', 'Bare One', 'zed', 'bare', 1, NULL),
    ('solo', 'Solo', 'zed', NULL, NULL, NULL)`;
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, deleted_at)
    VALUES ('s6', 'Saga Six', 'abe', 'saga', 6, now())`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 's4', 'to_read')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 's4', '2027-Q1', 1)`;
  await sql`INSERT INTO book_copies (book_id, format) VALUES ('s1', 'physical'), ('s2', 'physical'), ('s3', 'physical')`;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

type Answer = { status: number; body: { ok?: boolean; prior?: boolean; change?: CopyChange; error?: string; name?: string | null } };

async function call(method: "POST" | "PATCH", body: unknown): Promise<Answer> {
  const res = await route[method](new Request("http://ledger.test/api/books/owned", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json() };
}
const want = (bookId: string, format = "physical", name: unknown = null) => call("POST", { bookId, format, name, state: "want" });
const add = (bookId: string, format: string, name: unknown) => call("POST", { bookId, format, name });
const toggle = (bookId: string, format: string, owned = true) => call("POST", { bookId, format, owned });
const got = (copyId: number) => call("PATCH", { copyId, got: true });
const remove = (copyId: number) => call("PATCH", { copyId, remove: true });
const rename = (copyId: number, name: unknown) => call("PATCH", { copyId, name });
const undo = (change: unknown) => call("PATCH", { undo: change });

/** A copy wanted, and its id. */
async function wanted(bookId: string, format = "physical", name: string | null = null): Promise<number> {
  const { status, body } = await want(bookId, format, name);
  expect(status).toBe(200);
  if (body.change?.kind !== "add") throw new Error("a want answers its change");
  return body.change.copy.id;
}

const copies = async () => [...await sql`SELECT * FROM book_copies ORDER BY id`];
const copiesOf = async (bookId: string) =>
  (await sql`SELECT format, name, state FROM book_copies WHERE book_id = ${bookId} ORDER BY id`)
    .map((r) => `${r.state}:${r.format}:${r.name ?? "-"}`);
const statuses = async () => [...await sql`SELECT * FROM book_status ORDER BY book_id`];
const statusOf = async (bookId: string) => (await sql`SELECT status FROM book_status WHERE book_id = ${bookId}`).map((r) => r.status);
/** Everything a copy's write could touch, whole, so a refusal or an undo can be shown to have left it alone. */
const all = async () => ({
  copies: await copies(), statuses: await statuses(), plan: [...await sql`SELECT * FROM reading_plan ORDER BY book_id`],
  reads: [...await sql`SELECT * FROM read_events ORDER BY id`],
});
const listen = (bookId: string, copyId: number) => sql`
  INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format, copy_id)
  VALUES (${USER}, ${bookId}, '2026-11-02', 'exact', 'audio', ${copyId})`;

type Format = "physical" | "audio" | "both";
const own = (format: Format = "physical", page?: number) => q.collection("own", { format, today: TODAY, page });
const wants = (format: Format = "physical", page?: number) => q.collection("want", { format, today: TODAY, page });

describe("a series of five, three owned and one wanted (AC-1)", () => {
  it("Own says 3 of 5 with 4 and 5 as gaps, 4 wanted; Want lists book 4 alone", async () => {
    const id = await wanted("s4");
    const o = await own();
    expect(o.series.map((s) => [s.id, s.name, s.owned, s.total])).toEqual([["saga", "Saga", 3, 5]]);
    expect(o.series[0].books.map((b) => [b.id, b.position, b.state])).toEqual([
      ["s1", 1, "own"], ["s2", 2, "own"], ["s3", 3, "own"], ["s4", 4, "want"], ["s5", 5, null]]);
    expect(o.loose).toEqual([]);
    expect([o.wanted, o.owned]).toEqual([1, 3]);

    const w = await wants();
    expect(w.series.map((s) => [s.id, s.books.map((b) => b.id)])).toEqual([["saga", ["s4"]]]);
    expect(w.series[0].books[0]).toMatchObject({
      title: "Saga Four", author: "Abe Author", author_id: "abe", state: "want",
      copies: [{ id, format: "physical", name: null, state: "want" }],
    });
    expect([w.wanted, w.owned]).toEqual([1, 3]);
  });

  it("Got it makes it 4 of 5 and empties Want, and Undo restores both", async () => {
    const id = await wanted("s4");
    const before = { all: await all(), own: await own(), want: await wants() };
    const res = await got(id);
    expect(res.status).toBe(200);
    expect((await own()).series[0]).toMatchObject({ owned: 4, total: 5 });
    expect(await wants()).toMatchObject({ series: [], loose: [], wanted: 0, owned: 4 });

    expect((await undo(res.body.change)).status).toBe(200);
    expect({ all: await all(), own: await own(), want: await wants() }).toEqual(before);
  });

  it("a wanted copy is in neither the Library's Physical filter nor the sync's #owned", async () => {
    await wanted("s4");
    expect((await q.listBooks(USER, { owned: "physical" })).map((b) => b.id).sort()).toEqual(["s1", "s2", "s3"]);
    const res = await calibre.POST(new Request("http://ledger.test/api/calibre/sync", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        records: [{ calibreId: 4, title: "Saga Four", authors: ["Abe Author"], owned: null }], calibreIds: [4], missingColumns: [],
      }),
    }));
    expect(res.status).toBe(200);
    expect((await res.json() as SyncResult).holdings.find((h) => h.calibreId === 4)!.owned).toEqual([]);
  });
});

describe("wanting isn't reading (AC-2)", () => {
  it("a To read, planned book keeps its status and plan rows through want, Got it, Remove and each Undo", async () => {
    const { statuses: status, plan } = await all();
    const same = async () => expect(await all()).toMatchObject({ statuses: status, plan });
    const first = (await want("s4")).body.change;
    await same();
    await undo(first);
    expect(await copiesOf("s4")).toEqual([]);
    await same();

    const id = await wanted("s4");
    const gotIt = (await got(id)).body.change;
    await same();
    await undo(gotIt);
    expect(await copiesOf("s4")).toEqual(["want:physical:-"]);
    await same();

    const removed = (await remove(id)).body.change;
    expect(await copiesOf("s4")).toEqual([]);
    await same();
    await undo(removed);
    expect(await copies()).toContainEqual({ id, book_id: "s4", format: "physical", name: null, state: "want" });
    await same();
  });

  it("wanting a copy of a book with no status writes none", async () => {
    await wanted("solo");
    expect(await copiesOf("solo")).toEqual(["want:physical:-"]);
    expect(await statusOf("solo")).toEqual([]);
  });
});

describe("Got it on a book with no status (AC-3)", () => {
  it("leaves it owned and Unlisted, off Coming out, and its Undo wanted with no status and back on it", async () => {
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('solo', '2027-03-02')`;
    const comingOut = async () => (await q.wantedReleases(USER, TODAY)).map((r) => r.id);
    const id = await wanted("solo");
    expect(await comingOut()).toEqual(["solo"]);

    const { change } = (await got(id)).body;
    expect(await copiesOf("solo")).toEqual(["own:physical:-"]);
    expect(await statusOf("solo")).toEqual(["unlisted"]);
    expect(await comingOut()).toEqual([]);

    expect((await undo(change)).status).toBe(200);
    expect(await copiesOf("solo")).toEqual(["want:physical:-"]);
    expect(await statusOf("solo")).toEqual([]);
    expect(await comingOut()).toEqual(["solo"]);
  });

  it.each([
    ["you put it on your list", () => sql`UPDATE book_status SET status = 'to_read' WHERE book_id = 'solo'`],
    ["you wrote a note on it", () => sql`UPDATE book_status SET notes = 'signed' WHERE book_id = 'solo'`],
    ["you rated it", () => sql`UPDATE book_status SET rating = 4 WHERE book_id = 'solo'`],
    // Parked mid-read, then *Unlisted*: the start and the place stay on the row.
    ["it has a start", () => sql`UPDATE book_status SET started_on = '2026-12-20', started_on_precision = 'exact' WHERE book_id = 'solo'`],
    ["it has a finish date", () => sql`UPDATE book_status SET finished_on = '2026-12-21', finished_on_precision = 'exact' WHERE book_id = 'solo'`],
    ["it has a place you are at", () => sql`UPDATE book_status SET position_percent = 40 WHERE book_id = 'solo'`],
    ["it has a read with no date", () => sql`
      INSERT INTO read_events (user_id, book_id, finished_on_precision, format) VALUES (${USER}, 'solo', 'none', 'text')`],
  ] as const)("its Undo refuses, changing nothing, once %s", async (_why, since) => {
    const { change } = (await got(await wanted("solo"))).body;
    await since();
    const before = await all();
    expect((await undo(change)).status).toBe(409);
    expect(await all()).toEqual(before);
  });

  it("a book already Unlisted keeps its status through the Undo", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'solo', 'unlisted')`;
    const { change } = (await got(await wanted("solo"))).body;
    expect((await undo(change)).status).toBe(200);
    expect(await statusOf("solo")).toEqual(["unlisted"]);
  });
});

describe("a nicer edition of a book you own (AC-4)", () => {
  it("a named wanted copy sits beside the unnamed owned one, and the series counts the book once", async () => {
    await wanted("s1", "physical", "Folio Society");
    expect(await copiesOf("s1")).toEqual(["own:physical:-", "want:physical:Folio Society"]);
    const [saga] = (await own()).series;
    expect([saga.owned, saga.total]).toEqual([3, 5]);
    expect(saga.books[0]).toMatchObject({ id: "s1", state: "own", copies: [{ name: null, state: "own" }, { name: "Folio Society", state: "want" }] });
    expect((await wants()).series[0].books.map((b) => [b.id, b.copies.map((c) => c.name)])).toEqual([["s1", ["Folio Society"]]]);
  });

  it("an unnamed one is refused, saying to name it, when you own the format unnamed or under a name", async () => {
    await add("s4", "audio", "Full cast");
    const before = await all();
    const paper = await want("s1");
    expect(paper).toEqual({ status: 409, body: { error: "You already own it on paper. Name the copy you want." } });
    const audio = await want("s4", "audio");
    expect(audio).toEqual({ status: 409, body: { error: "You already own the audiobook. Name the copy you want." } });
    expect(await all()).toEqual(before);
  });

  it("a name in use is refused in the words of the copy that has it: one you own, or one you want", async () => {
    await add("s4", "audio", "Jim Dale");
    await wanted("s4", "audio", "Full cast");
    const before = await all();
    expect((await want("s4", "audio", "jim dale")).body).toEqual({ error: "You already have an audiobook called Jim Dale.", name: "Jim Dale" });
    const twice = { error: "You already want an audiobook called Full cast.", name: "Full cast" };
    expect((await want("s4", "audio", "full  cast")).body).toEqual(twice);
    expect(await add("s4", "audio", "Full Cast")).toEqual({ status: 409, body: twice });
    expect(await all()).toEqual(before);
    await wanted("s5");
    expect((await want("s5")).body).toEqual({ error: "You already want a paper copy.", name: null });
  });
});

describe("a removed book (AC-5)", () => {
  it("is in neither tab and in no total, with a copy owned and one wanted", async () => {
    await sql`INSERT INTO books (id, title, author_id, deleted_at) VALUES ('gone', 'Gone', 'zed', now())`;
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES
      ('s6', 'physical', NULL, 'own'), ('s6', 'physical', 'Folio', 'want'), ('gone', 'physical', NULL, 'own'), ('gone', 'audio', NULL, 'want')`;
    const o = await own("both");
    expect(o.series.map((s) => [s.id, s.owned, s.total, s.books.map((b) => b.id)])).toEqual([["saga", 3, 5, ["s1", "s2", "s3", "s4", "s5"]]]);
    expect([o.loose, o.wanted, o.owned]).toEqual([[], 0, 3]);
    expect(await wants("both")).toMatchObject({ series: [], loose: [] });
  });

  it("takes no write: wanting it, getting a copy of it and removing one are 404s", async () => {
    const [c] = await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('s6', 'physical', 'want') RETURNING id`;
    const before = await all();
    expect((await want("s6", "audio")).status).toBe(404);
    expect((await want("nobody")).status).toBe(404);
    expect((await got(c.id)).status).toBe(404);
    expect((await remove(c.id)).status).toBe(404);
    expect(await all()).toEqual(before);
  });
});

describe("the release date (AC-6)", () => {
  it("is answered only while it is after today", async () => {
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('s4', '2027-03-02'), ('s5', ${TODAY}), ('b1', '2025-01-01'), ('solo', NULL)`;
    for (const b of ["s4", "s5", "b1", "solo", "s1"]) await wanted(b, "audio");
    const w = await wants("audio");
    const dates = Object.fromEntries([...w.series.flatMap((s) => s.books), ...w.loose].map((b) => [b.id, b.release_date]));
    expect(dates).toEqual({ s4: "2027-03-02", s5: null, b1: null, solo: null, s1: null });
  });
});

describe("which books are listed, and in what order", () => {
  it("lists only series with a copy or a wanted one in the format, by name, then books in no series by author", async () => {
    await sql`INSERT INTO books (id, title, author_id) VALUES ('able', 'Zebra', 'abe'), ('zeta', 'Alpha', 'zed')`;
    await wanted("b1", "audio");
    for (const b of ["solo", "zeta", "able"]) await add(b, "physical", null);
    const both = await own("both");
    expect(both.series.map((s) => [s.id, s.owned, s.total])).toEqual([["bare", 0, 1], ["saga", 3, 5]]);
    expect(both.loose.map((b) => b.id)).toEqual(["able", "zeta", "solo"]);
    expect((await own("physical")).series.map((s) => s.id)).toEqual(["saga"]);
    expect((await own("audio")).series.map((s) => s.id)).toEqual(["bare"]);
    expect(await own("audio")).toMatchObject({ loose: [], wanted: 1, owned: 0 });
  });

  it("Both counts a book owned in either format once; a wanted book in no series is on Want, not Own", async () => {
    await add("s1", "audio", "Jim Dale");
    await add("s4", "audio", null);
    await wanted("solo", "audio");
    const both = await own("both");
    expect([both.series[0].owned, both.owned, both.loose]).toEqual([4, 4, []]);
    expect(both.series[0].books[0].copies.map((c) => [c.format, c.name])).toEqual([["physical", null], ["audio", "Jim Dale"]]);
    expect((await own("audio")).series[0]).toMatchObject({ owned: 2, total: 5 });
    expect((await wants("both")).loose.map((b) => [b.id, b.author])).toEqual([["solo", "Zed Writer"]]);
  });

  it("answers 50 series or loose books a page, the counts whole on each, and says when there are more", async () => {
    await sql`INSERT INTO books (id, title, author_id) SELECT 'x' || lpad(n::text, 2, '0'), 'X ' || lpad(n::text, 2, '0'), 'zed' FROM generate_series(1, 55) n`;
    await sql`INSERT INTO book_copies (book_id, format) SELECT id, 'physical' FROM books WHERE id LIKE 'x%'`;
    const first = await own();
    expect([first.series.length, first.loose.length, first.more, first.owned]).toEqual([1, 49, true, 58]);
    const second = await own("physical", 2);
    expect([second.series.length, second.loose.map((b) => b.id), second.more, second.owned])
      .toEqual([0, ["x50", "x51", "x52", "x53", "x54", "x55"], false, 58]);
  });

  it("answers empty lists with nothing owned or wanted", async () => {
    await sql`DELETE FROM book_copies`;
    const empty = { wanted: 0, owned: 0, series: [], loose: [], more: false };
    expect(await own("both")).toEqual(empty);
    expect(await wants("both")).toEqual(empty);
  });
});

describe("owning the format uses up an unnamed wanted copy", () => {
  it("the toggle turns the wanted copy into the owned one, as Got it does, and its Undo puts it back", async () => {
    const id = await wanted("solo", "audio");
    const before = await all();
    const res = await toggle("solo", "audio");
    expect(res.body).toMatchObject({ ok: true, prior: false, change: { copy: { id, name: null, state: "own" } } });
    expect(await copiesOf("solo")).toEqual(["own:audio:-"]);
    expect(await statusOf("solo")).toEqual(["unlisted"]);
    expect((await undo(res.body.change)).status).toBe(200);
    expect(await all()).toEqual(before);
  });

  it.each(["Jim Dale", null])("so does Add a copy (named %s), and its Undo leaves the copy wanted with no name", async (name) => {
    const id = await wanted("s4", "audio");
    const before = await all();
    const res = await add("s4", "audio", name);
    expect(res.body.change).toMatchObject({ kind: "add", copy: { id, name, state: "own" } });
    expect(await copiesOf("s4")).toEqual([`own:audio:${name ?? "-"}`]);
    expect((await undo(res.body.change)).status).toBe(200);
    expect(await all()).toEqual(before);
  });

  it("so does Got it on a named one, and the Undo puts both back, the unnamed one with its id", async () => {
    await wanted("s4", "audio");
    const folio = await wanted("s4", "audio", "Full cast");
    const before = await all();
    const { change } = (await got(folio)).body;
    expect(await copiesOf("s4")).toEqual(["own:audio:Full cast"]);
    const owned = await all();
    // Nothing is left that would hold up a removal's Undo.
    expect((await undo((await remove(folio)).body.change)).status).toBe(200);
    expect(await all()).toEqual(owned);
    expect((await undo(change)).status).toBe(200);
    expect(await all()).toEqual(before);
  });

  it("that Undo refuses once you own another copy, or for an id no copy ever had", async () => {
    await wanted("s4", "audio");
    const folio = await wanted("s4", "audio", "Full cast");
    const { change } = (await got(folio)).body;
    if (change?.kind !== "add" || !change.was) throw new Error("Got it answers what the copy was");
    const before = await all();
    expect((await undo({ ...change, was: { ...change.was, any: folio + 100 } })).status).toBe(409);
    expect(await all()).toEqual(before);
    await add("s4", "audio", "Jim Dale");
    const since = await all();
    expect((await undo(change)).status).toBe(409);
    expect(await all()).toEqual(since);
  });

  it("leaves a named wanted copy, and the other format's, wanted", async () => {
    await wanted("s4", "audio", "Full cast");
    await wanted("s4", "physical");
    await toggle("s4", "audio");
    expect(await copiesOf("s4")).toEqual(["want:audio:Full cast", "want:physical:-", "own:audio:-"]);
  });
});

describe("the undos refuse, changing nothing, when something moved on", () => {
  async function refused(change: unknown) {
    const before = await all();
    expect((await undo(change)).status).toBe(409);
    expect(await all()).toEqual(before);
  }

  it("Got it's, once a listen names the copy", async () => {
    const id = await wanted("s4", "audio");
    const { change } = (await got(id)).body;
    await listen("s4", id);
    await refused(change);
  });

  it("Got it's, once the copy is renamed or gone, or sent twice", async () => {
    const id = await wanted("s4", "audio", "Full cast");
    const { change } = (await got(id)).body;
    await rename(id, "Jim Dale");
    await refused(change);
    await rename(id, "Full cast");
    expect((await undo(change)).status).toBe(200);
    await refused(change);
    await remove(id);
    await refused(change);
  });

  it("Got it's, when you own another copy since and the wanted one has no name", async () => {
    const { change } = (await got(await wanted("s4", "audio"))).body;
    await add("s4", "audio", "Jim Dale");
    await refused(change);
  });

  it("a want's, once you got it", async () => {
    const { change } = (await want("s4")).body;
    if (change?.kind !== "add") throw new Error("a want answers its change");
    await got(change.copy.id);
    await refused(change);
  });

  it("a removed want's, once you own the format, and a removed copy's, once you want it unnamed", async () => {
    const unwanted = (await remove(await wanted("s4", "audio"))).body.change;
    const mine = (await add("s4", "audio", "Jim Dale")).body.change;
    await refused(unwanted);
    if (mine?.kind !== "add") throw new Error("an add answers its change");
    const disowned = (await remove(mine.copy.id)).body.change;
    await wanted("s4", "audio");
    await refused(disowned);
  });
});

describe("refusals", () => {
  it("Got it is for a copy you want, and a wanted copy can't be renamed", async () => {
    const [mine] = await sql`SELECT id FROM book_copies WHERE book_id = 's1'`;
    const id = await wanted("s4");
    const before = await all();
    expect((await got(mine.id)).status).toBe(404);
    expect((await got(id + 50)).status).toBe(404);
    expect((await rename(id, "Folio")).status).toBe(404);
    expect(await all()).toEqual(before);
  });

  it("answers 400 for a malformed body and writes nothing", async () => {
    const id = await wanted("s4");
    const { change } = (await got(await wanted("s5"))).body;
    const before = await all();
    const bodies: ["POST" | "PATCH", unknown][] = [
      ["POST", { bookId: "s4", format: "audio", name: null, state: "lent" }],
      ["POST", { bookId: "s4", format: "audio", state: "want" }],
      ["POST", { bookId: "s4", format: "audio", owned: true, state: "want" }],
      ["PATCH", { copyId: id, got: false }],
      ["PATCH", { copyId: id, got: true, remove: true }],
      ["PATCH", { copyId: id, got: true, name: "Folio" }],
      ["PATCH", { undo: change, got: true }],
      ["PATCH", { undo: { ...change, was: { name: null } } }],
      ["PATCH", { undo: { ...change, copy: { ...(change as { copy: object }).copy, state: "lent" } } }],
    ];
    for (const [method, body] of bodies) expect([body, (await call(method, body)).status]).toEqual([body, 400]);
    expect(await all()).toEqual(before);
  });

  it("answers 401 without a session and writes nothing", async () => {
    const id = await wanted("s4");
    const before = await all();
    session.user = null;
    expect((await want("s5")).status).toBe(401);
    expect((await got(id)).status).toBe(401);
    expect(await all()).toEqual(before);
  });
});
