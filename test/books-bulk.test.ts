// Task 1.4: Add books, *Paste a list*, against the TEST database. A pasted line
// with a library book's title and author reuses it; only the genuinely new
// ones are created, once; a title one letter off a library book is flagged
// with it and never merged unless you say *Use that*; the confirm is one
// transaction; a new book lands at Someday and a known one keeps its status.
// The grammar is test/book-parse.test.ts, the review's choices
// test/book-review.test.ts, the screen test/paste-books.test.tsx.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { bookKey, parseBooks } from "../src/lib/book-parse";
import { buildBookReview, type BookAnswer, type BookAnswers, type Choices } from "../src/lib/book-review";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let route: typeof import("../src/app/api/books/bulk/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/books/bulk/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

/** The nine library books: [id, title, author id, status or null]. */
const LIBRARY: [string, string, string, string | null][] = [
  ["the-name-of-the-wind-patrick-rothfuss", "The Name of the Wind", "patrick-rothfuss", "to_read"],
  ["the-wise-man-s-fear-patrick-rothfuss", "The Wise Man's Fear", "patrick-rothfuss", "to_read"],
  ["the-blade-itself-joe-abercrombie", "The Blade Itself", "joe-abercrombie", "read"],
  ["before-they-are-hanged-joe-abercrombie", "Before They Are Hanged", "joe-abercrombie", "to_read"],
  ["dune-frank-herbert", "Dune", "frank-herbert", "reading"],
  ["hyperion-dan-simmons", "Hyperion", "dan-simmons", "to_read"],
  ["piranesi-susanna-clarke", "Piranesi", "susanna-clarke", "dnf"],
  ["the-way-of-kings-brandon-sanderson", "The Way of Kings", "brandon-sanderson", "to_read"],
  ["red-rising-pierce-brown", "Red Rising", "pierce-brown", null],
];
const AUTHORS: [string, string][] = [
  ["patrick-rothfuss", "Patrick Rothfuss"], ["joe-abercrombie", "Joe Abercrombie"], ["frank-herbert", "Frank Herbert"],
  ["dan-simmons", "Dan Simmons"], ["susanna-clarke", "Susanna Clarke"], ["brandon-sanderson", "Brandon Sanderson"],
  ["pierce-brown", "Pierce Brown"],
];

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  for (const [id, name] of AUTHORS) await sql`INSERT INTO authors (id, name) VALUES (${id}, ${name})`;
  await sql`INSERT INTO book_series (id, name, author_id) VALUES ('stormlight-archive', 'Stormlight Archive', 'brandon-sanderson')`;
  for (const [id, title, author, status] of LIBRARY) {
    await sql`INSERT INTO books (id, title, author_id) VALUES (${id}, ${title}, ${author})`;
    if (status) await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, ${status})`;
  }
  await sql`UPDATE books SET series_id = 'stormlight-archive', series_position = 1 WHERE id = 'the-way-of-kings-brandon-sanderson'`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
            VALUES (${USER}, 'hyperion-dan-simmons', '2027-Q1', 1)`;
});

const req = (body: unknown) =>
  new Request("http://test/api/books/bulk", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("a paste to a new shelf (task 5.1, TASK-097)", () => {
  const shelfRows = () => sql`SELECT id, name FROM shelves WHERE user_id = ${USER} ORDER BY id`;
  const shelved = () => sql`SELECT shelf_id, book_id, ordinal FROM shelf_books ORDER BY shelf_id, ordinal`;
  const LINES = [{ title: "The Gunslinger", author: "Stephen King", series: null, position: null },
    { use: "dune-frank-herbert" }];

  it("makes the shelf once for all its lines, in paste order, and one undo removes the places and the shelf", async () => {
    const res = await route.POST(req({ items: LINES, destination: { kind: "new_shelf", name: "Dark Tower" } }));
    expect(res.status).toBe(200);
    const done = await res.json();
    expect(done).toMatchObject({ destination: { kind: "shelf", shelfId: "dark-tower" }, newShelf: true });
    expect(await shelfRows()).toEqual([{ id: "dark-tower", name: "Dark Tower" }]);
    expect((await shelved()).map((s) => [s.shelf_id, s.book_id, s.ordinal])).toEqual([
      ["dark-tower", "the-gunslinger-stephen-king", 1], ["dark-tower", "dune-frank-herbert", 2]]);

    // Its undo is DELETE /api/books, as every paste's is.
    const books = await import("../src/app/api/books/route");
    const undone = await books.DELETE(new Request("http://test/api/books", {
      method: "DELETE", body: JSON.stringify(done), headers: { "content-type": "application/json" } }));
    expect(undone.status).toBe(200);
    expect(await shelfRows()).toEqual([]);
    expect(await shelved()).toEqual([]);
  });

  it("a name in use is a 409 that says why, writing nothing; an empty name is a 400", async () => {
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('dark-tower', 'Dark Tower', ${USER}, 'books')`;
    const taken = await route.POST(req({ items: LINES, destination: { kind: "new_shelf", name: "dark tower" } }));
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ reason: "taken", error: "You already have a shelf called Dark Tower." });
    expect((await route.POST(req({ items: LINES, destination: { kind: "new_shelf", name: " " } }))).status).toBe(400);
    expect(await shelfRows()).toEqual([{ id: "dark-tower", name: "Dark Tower" }]);
    expect(await shelved()).toEqual([]);
    expect((await sql`SELECT id FROM books WHERE id = 'the-gunslinger-stephen-king'`).length).toBe(0);
  });
});

async function post(body: unknown) {
  const res = await route.POST(req(body));
  return { status: res.status, body: await res.json() };
}

/** What the screen does: parse, ask the library about every line, build the review (for `owned`'s format, task 5.17). */
async function review(
  text: string, choices: Choices = {}, owned: "physical" | "audio" | null = null, want: "physical" | "audio" | null = null,
) {
  const lines = parseBooks(text);
  const first = buildBookReview(lines, { answers: new Map(), choices, owned, want });
  const answers: BookAnswers = new Map();
  if (first.unchecked.length) {
    const { status, body } = await post({ lines: first.unchecked, dryRun: true });
    expect(status).toBe(200);
    first.unchecked.forEach((l, i) => answers.set(bookKey(l.title, l.author), (body.answers as BookAnswer[])[i]));
  }
  return { answers, ...buildBookReview(lines, { answers, choices, owned, want }) };
}

/** The confirm, with exactly what the screen sends: the review's writes. */
async function confirm(writes: unknown[]) {
  return post({ items: writes });
}

async function counts() {
  const [r] = await sql<{ books: number; authors: number; series: number; status: number; plan: number }[]>`
    SELECT (SELECT count(*) FROM books)::int AS books, (SELECT count(*) FROM authors)::int AS authors,
           (SELECT count(*) FROM book_series)::int AS series, (SELECT count(*) FROM book_status)::int AS status,
           (SELECT count(*) FROM reading_plan)::int AS plan`;
  return r;
}

// Nine library books, typed as a person types them (case varies), and six new ones.
const FIFTEEN = [
  "The Name of the Wind - Patrick Rothfuss",
  "the wise man's fear — patrick rothfuss",
  "The Blade Itself – Joe Abercrombie",
  "Before They Are Hanged - Joe Abercrombie",
  "• Dune - Frank Herbert",
  "Hyperion - Dan Simmons",
  "Piranesi - Susanna Clarke",
  "The Way of Kings (Stormlight Archive #1) - Brandon Sanderson",
  "3. Red Rising - Pierce Brown",
  "Words of Radiance (Stormlight Archive #2) - Brandon Sanderson",
  "Golden Son (Red Rising #2) - Pierce Brown",
  "Jonathan Strange & Mr Norrell - Susanna Clarke",
  "A Memory Called Empire - Arkady Martine",
  "Gideon the Ninth (The Locked Tomb #1) - Tamsyn Muir",
  "The Fifth Season - N. K. Jemisin",
].join("\n");

describe("a pasted list (AC-1)", () => {
  it("matches the 9 the library has and creates only the 6 it doesn't, once", async () => {
    const before = await counts();
    const r = await review(FIFTEEN);
    expect(r.rows.map((x) => x.check)).toEqual([...Array(9).fill("in library"), ...Array(6).fill("new")]);
    expect(r.unresolved).toBe(0);
    // The six new books, and Red Rising, which you have but with no status: seven join Someday.
    expect(r.count).toBe(7);

    const { status, body } = await confirm(r.writes);
    expect(status).toBe(200);
    expect(body.created).toHaveLength(6);
    expect(body.created).toContain("the-fifth-season-n-k-jemisin");
    expect((await counts()).books).toBe(before.books + 6);

    // All fifteen sent as lines: 9 matches, 6 matches of what was just made, 0 inserts.
    const all = parseBooks(FIFTEEN).map((l) => ({ title: l.title, author: l.author, series: l.series, position: l.position }));
    const again = await post({ items: all });
    expect(again.body.created).toEqual([]);
    expect(again.body.matched).toHaveLength(15);
    // And the review now finds all fifteen.
    expect((await review(FIFTEEN)).rows.every((x) => x.check === "in library")).toBe(true);

    expect((await counts()).books).toBe(before.books + 6);
    expect(await sql`SELECT lower(title), author_id FROM books GROUP BY 1, 2 HAVING count(*) > 1`).toEqual([]);
  });

  it("flags a title one letter off a library book with that book, and doesn't merge them", async () => {
    const r = await review("The Name of the Wint - Patrick Rothfuss");
    const answer = [...r.answers.values()][0];
    expect(answer.match).toBeNull();
    expect(answer.near).toMatchObject({ bookId: "the-name-of-the-wind-patrick-rothfuss", title: "The Name of the Wind" });
    expect(answer.near!.similarity).toBeGreaterThanOrEqual(0.4);
    const [row] = r.rows;
    expect(row.kind).toBe("choice");
    expect(row.check).toBe(`similar ${answer.near!.similarity.toFixed(2)}`);
    expect(row.why).toContain("The Name of the Wind - Patrick Rothfuss");
    expect(row.groups[0].choice).toBe("create");

    const before = await counts();
    const { body } = await confirm(r.writes);
    expect(body.created).toEqual(["the-name-of-the-wint-patrick-rothfuss"]);
    expect((await counts()).books).toBe(before.books + 1);
    expect(await sql`SELECT title FROM books WHERE id = 'the-name-of-the-wind-patrick-rothfuss'`)
      .toEqual([{ title: "The Name of the Wind" }]);
  });

  it("matches a title and author only together: the same title by another author is new", async () => {
    const r = await review("The Blade Itself - Marcus Sakey");
    expect(r.rows[0].check).toBe("similar 1.00");
    const { body } = await confirm(r.writes);
    expect(body.created).toEqual(["the-blade-itself-marcus-sakey"]);
    expect(await sql`SELECT id, name FROM authors WHERE id = 'marcus-sakey'`).toEqual([{ id: "marcus-sakey", name: "Marcus Sakey" }]);
  });
});

describe("series lines (AC-2)", () => {
  it("creates a new series and sets the position, and reuses one the library has", async () => {
    const r = await review([
      "Mistborn: The Final Empire (Mistborn #1) - Brandon Sanderson",
      "Words of Radiance (Stormlight Archive #2) - Brandon Sanderson",
      "Edgedancer (Stormlight Archive #2.5) - Brandon Sanderson",
    ].join("\n"));
    await confirm(r.writes);
    expect(await sql`SELECT id, name, author_id FROM book_series ORDER BY id`).toEqual([
      { id: "mistborn", name: "Mistborn", author_id: "brandon-sanderson" },
      { id: "stormlight-archive", name: "Stormlight Archive", author_id: "brandon-sanderson" },
    ]);
    expect(await sql`SELECT title, series_id, series_position FROM books WHERE series_id IS NOT NULL ORDER BY series_id, series_position`)
      .toEqual([
        { title: "Mistborn: The Final Empire", series_id: "mistborn", series_position: 1 },
        { title: "The Way of Kings", series_id: "stormlight-archive", series_position: 1 },
        { title: "Words of Radiance", series_id: "stormlight-archive", series_position: 2 },
        { title: "Edgedancer", series_id: "stormlight-archive", series_position: 2.5 },
      ]);
  });

  it("refuses to create a line with no author", async () => {
    expect((await post({ items: [{ title: "Dune Messiah", author: null }] })).status).toBe(400);
    expect((await post({ items: [{ title: "Dune Messiah" }] })).status).toBe(400);
    // A position past any series (and past a real's range) is a 400, not a failed insert.
    expect((await post({ items: [{ title: "Dune Messiah", author: "Frank Herbert", series: "Dune", position: 1e40 }] })).status)
      .toBe(400);
    const r = await review("Dune Messiah");
    expect(r.writes).toEqual([]);
    expect(r.unresolved).toBe(1);
  });
});

describe("decisions and the one transaction (AC-3)", () => {
  it("Use that creates nothing and points the line at the library book", async () => {
    const text = "Red Risen - Pierce Brown";
    const first = await review(text);
    expect(first.rows[0].groups[0].options.map((o) => o.id)).toEqual(["create", "use", "drop"]);
    const r = await review(text, { [first.rows[0].key]: "use" });
    expect(r.writes).toEqual([{ line: 1, use: "red-rising-pierce-brown" }]);
    const before = await counts();
    const { body } = await confirm(r.writes);
    expect(body).toMatchObject({ created: [], added: ["red-rising-pierce-brown"] });
    expect((await counts()).books).toBe(before.books);
  });

  it("the check writes nothing", async () => {
    const before = await counts();
    await review(FIFTEEN);
    await review("Totally New Book - Someone New");
    expect(await counts()).toEqual(before);
  });

  it("a failure on one line leaves books, authors and book_series as they were", async () => {
    await sql.unsafe(`
      CREATE OR REPLACE FUNCTION test_refuse_boom() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.title = 'Boom' THEN RAISE EXCEPTION 'forced failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER test_refuse_boom BEFORE INSERT ON books FOR EACH ROW EXECUTE FUNCTION test_refuse_boom();`);
    try {
      const r = await review([
        "Gideon the Ninth (The Locked Tomb #1) - Tamsyn Muir",
        "Boom - Somebody Explosive",
        "A Memory Called Empire - Arkady Martine",
        "Red Rising - Pierce Brown",
      ].join("\n"));
      const before = await counts();
      await expect(confirm(r.writes)).rejects.toMatchObject({ cause: { message: "forced failure" } });
      expect(await counts()).toEqual(before);
      expect(await sql`SELECT 1 FROM book_status WHERE book_id = 'red-rising-pierce-brown'`).toEqual([]);
    } finally {
      await sql.unsafe("DROP TRIGGER IF EXISTS test_refuse_boom ON books; DROP FUNCTION IF EXISTS test_refuse_boom();");
    }
  });

  it("refuses, writing nothing, when a book a line points at is gone", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'red-rising-pierce-brown'`;
    const before = await counts();
    const res = await post({ items: [{ title: "Totally New - Someone", author: "Someone" }, { use: "red-rising-pierce-brown" }] });
    expect(res.status).toBe(409);
    expect(await counts()).toEqual(before);
  });

  it("never revives or matches a removed book: the same title and author is created beside it with -x", async () => {
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'dune-frank-herbert'`;
    const r = await review("Dune - Frank Herbert");
    expect(r.rows[0].check).toBe("new");
    const { body } = await confirm(r.writes);
    expect(body.created).toEqual(["dune-frank-herbert-x"]);
  });
});

describe("where the books land (AC-4)", () => {
  it("a created book is to_read with no plan row; a known book keeps its status and its plan", async () => {
    const r = await review(FIFTEEN);
    const { body } = await confirm(r.writes);
    const created = body.created as string[];
    expect(await sql`SELECT DISTINCT status FROM book_status WHERE book_id = ANY(${created}::text[])`)
      .toEqual([{ status: "to_read" }]);
    expect((await sql`SELECT 1 FROM book_status WHERE book_id = ANY(${created}::text[])`).length).toBe(6);
    expect(await sql`SELECT 1 FROM reading_plan WHERE book_id = ANY(${created}::text[])`).toEqual([]);

    const statuses = Object.fromEntries((await sql<{ book_id: string; status: string }[]>`
      SELECT book_id, status FROM book_status WHERE book_id = ANY(${LIBRARY.map((b) => b[0])}::text[])`)
      .map((s) => [s.book_id, s.status]));
    for (const [id, , , status] of LIBRARY) expect(statuses[id]).toBe(status ?? "to_read");
    expect(await sql`SELECT period, ordinal FROM reading_plan WHERE book_id = 'hyperion-dan-simmons'`)
      .toEqual([{ period: "2027-Q1", ordinal: 1 }]);
  });
});

// Task 5.17 (3 of 3, D-132, D-152): *Physical copy* and *Audiobook*. A matched
// book gets its book_copies row, a new one is created at Unlisted with its
// row; neither touches a plan or a status the book had; one Undo takes back
// exactly the rows this paste wrote and the books it created.
describe("Physical copy and Audiobook (task 5.17)", () => {
  const PHYSICAL = { kind: "owned", format: "physical" };
  const AUDIO = { kind: "owned", format: "audio" };
  let one: typeof import("../src/app/api/books/route");
  beforeAll(async () => {
    one = await import("../src/app/api/books/route");
  });

  const owned = async () => (await sql<{ book_id: string; format: string }[]>`
    SELECT book_id, format FROM book_copies ORDER BY book_id, format`).map((r) => [r.book_id, r.format]);
  const statusOf = async (id: string) =>
    (await sql<{ status: string }[]>`SELECT status FROM book_status WHERE book_id = ${id}`)[0]?.status ?? null;
  /** The paste's undo, exactly what the screen sends back (src/lib/book-add.ts undoAdd). */
  async function undo(body: Record<string, unknown>) {
    const { destination, created, added, statused, promoted } = body;
    const res = await one.DELETE(new Request("http://test/api/books", {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ destination, created, added, statused, ...((promoted as string[] | undefined)?.length ? { promoted } : {}) }),
    }));
    return res.status;
  }

  it("three lines to Physical copy, two matched and one new, write three rows and one unlisted book; Undo removes all of it (AC-1)", async () => {
    const r = await review(["Dune - Frank Herbert", "Red Rising - Pierce Brown", "The Fifth Season - N. K. Jemisin"].join("\n"), {}, "physical");
    const before = await counts();
    const { status, body } = await post({ items: r.writes, destination: PHYSICAL });
    expect(status).toBe(200);
    expect(body.destination).toEqual(PHYSICAL);
    expect(body.created).toHaveLength(1);
    const [fresh] = body.created as string[];
    expect(await sql`SELECT title FROM books WHERE id = ${fresh}`).toEqual([{ title: "The Fifth Season" }]);
    expect(await owned()).toEqual([
      ["dune-frank-herbert", "physical"], ["red-rising-pierce-brown", "physical"], [fresh, "physical"],
    ].sort());
    expect(await statusOf(fresh)).toBe("unlisted");
    // The matched books keep what they had: Dune is still Reading, Red Rising still has no status.
    expect(await statusOf("dune-frank-herbert")).toBe("reading");
    expect(await statusOf("red-rising-pierce-brown")).toBeNull();
    expect((await counts()).plan).toBe(before.plan);
    expect(await sql`SELECT 1 FROM reading_plan WHERE book_id = ${fresh}`).toEqual([]);

    expect(await undo(body)).toBe(200);
    expect(await owned()).toEqual([]);
    expect(await sql`SELECT 1 FROM books WHERE id = ${fresh} AND deleted_at IS NOT NULL`).toHaveLength(1);
    expect(await statusOf(fresh)).toBeNull();
    expect(await statusOf("dune-frank-herbert")).toBe("reading");
    expect((await counts()).status).toBe(before.status);
  });

  it("a row the book already had stays: the paste writes one for the other book, and Undo removes only that one (AC-2)", async () => {
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune-frank-herbert', 'physical')`;
    const r = await review("Dune - Frank Herbert\nHyperion - Dan Simmons", {}, "physical");
    const { status, body } = await post({ items: r.writes, destination: PHYSICAL });
    expect(status).toBe(200);
    expect(body).toMatchObject({ created: [], added: ["hyperion-dan-simmons"] });
    expect(await owned()).toEqual([["dune-frank-herbert", "physical"], ["hyperion-dan-simmons", "physical"]]);
    expect(await undo(body)).toBe(200);
    expect(await owned()).toEqual([["dune-frank-herbert", "physical"]]);
  });

  it("two lines to Audiobook write two audio rows and no read, status or plan change; Undo removes both (AC-3)", async () => {
    const r = await review("Hyperion - Dan Simmons\nThe Blade Itself - Joe Abercrombie", {}, "audio");
    const before = await counts();
    const { status, body } = await post({ items: r.writes, destination: AUDIO });
    expect(status).toBe(200);
    expect(await owned()).toEqual([["hyperion-dan-simmons", "audio"], ["the-blade-itself-joe-abercrombie", "audio"]]);
    expect(await sql`SELECT 1 FROM read_events`).toEqual([]);
    expect(await statusOf("hyperion-dan-simmons")).toBe("to_read");
    expect(await statusOf("the-blade-itself-joe-abercrombie")).toBe("read");
    expect(await sql`SELECT book_id, period, ordinal FROM reading_plan`)
      .toEqual([{ book_id: "hyperion-dan-simmons", period: "2027-Q1", ordinal: 1 }]);
    expect(await counts()).toEqual(before);
    expect(await undo(body)).toBe(200);
    expect(await owned()).toEqual([]);
    expect(await counts()).toEqual(before);
  });

  it("refuses an unknown destination kind or format with a 400, writing nothing (AC-4)", async () => {
    const before = await counts();
    const items = [{ use: "dune-frank-herbert" }, { title: "Brand New", author: "Someone New", series: null, position: null }];
    for (const destination of [{ kind: "library" }, { kind: "owned" }, { kind: "owned", format: "ebook" }, { kind: "owned", format: 1 }]) {
      const res = await post({ items, destination });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain("{ kind: 'owned', format: 'physical' or 'audio' }");
    }
    expect(await counts()).toEqual(before);
    expect(await owned()).toEqual([]);
  });

  it("is a single add's too (task 5.17b): one add to an owned format writes its row and no status", async () => {
    const before = await counts();
    const res = await one.POST(new Request("http://test/api/books", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ item: { use: "dune-frank-herbert" }, destination: PHYSICAL }),
    }));
    expect(res.status).toBe(200);
    expect(await counts()).toEqual(before);
    expect(await owned()).toEqual([["dune-frank-herbert", "physical"]]);
  });

  it("the check answers each match's owned formats, physical then audio, and an ebook is not one (task 5.17b, AC-4)", async () => {
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune-frank-herbert', 'audio'), ('dune-frank-herbert', 'physical'),
              ('hyperion-dan-simmons', 'audio')`;
    await sql`UPDATE books SET calibre_id = 77 WHERE id = 'dune-frank-herbert'`;
    await sql`UPDATE books SET calibre_id = 78 WHERE id = 'red-rising-pierce-brown'`;
    const { status, body } = await post({ dryRun: true, lines: [
      { title: "Dune", author: "Frank Herbert" }, { title: "Hyperion", author: "Dan Simmons" },
      { title: "Red Rising", author: "Pierce Brown" }, { title: "Hyperionn", author: "Somebody" },
    ] });
    expect(status).toBe(200);
    const answers = body.answers as BookAnswer[];
    expect(answers.map((a) => a.match?.owned ?? null)).toEqual([["physical", "audio"], ["audio"], [], null]);
    // A near match carries them too: *Use that* points the line at it.
    expect(answers[3].near).toMatchObject({ bookId: "hyperion-dan-simmons", owned: ["audio"] });
  });

  it("a paste whose matched book already has the row counts it as already owned, and writes what it counted (task 5.17b, AC-4)", async () => {
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune-frank-herbert', 'physical')`;
    const r = await review("Dune - Frank Herbert\nRed Rising - Pierce Brown\nThe Fifth Season - N. K. Jemisin", {}, "physical");
    expect(r.rows[0].why).toBe("Already owned on paper.");
    expect(r.rows[0].groups[0].choice).toBe("skip");
    expect(r.count).toBe(2);
    const before = await owned();
    const { status, body } = await post({ items: r.writes, destination: PHYSICAL });
    expect(status).toBe(200);
    expect(body.added).toHaveLength(r.count);
    const [fresh] = body.created as string[];
    expect(await statusOf(fresh)).toBe("unlisted");
    expect((await owned()).length - before.length).toBe(2);
    expect(await owned()).toEqual([["dune-frank-herbert", "physical"], ["red-rising-pierce-brown", "physical"], [fresh, "physical"]].sort());
  });

  it("refuses the undo, changing nothing, once a book it created has been put on your list or owned another way", async () => {
    const r = await review("The Fifth Season - N. K. Jemisin\nDune - Frank Herbert", {}, "physical");
    const { body } = await post({ items: r.writes, destination: PHYSICAL });
    const [fresh] = body.created as string[];

    await sql`UPDATE book_status SET status = 'to_read' WHERE book_id = ${fresh}`;
    expect(await undo(body)).toBe(409);
    expect(await owned()).toEqual([["dune-frank-herbert", "physical"], [fresh, "physical"]].sort());
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = ${fresh}`;

    await sql`INSERT INTO book_copies (book_id, format) VALUES (${fresh}, 'audio')`;
    expect(await undo(body)).toBe(409);
    expect(await statusOf(fresh)).toBe("unlisted");
    await sql`DELETE FROM book_copies WHERE book_id = ${fresh} AND format = 'audio'`;

    // A book it created that has gained a shelf, a plan row or a read since, or that Calibre has linked
    // since (4.4's sync takes it by title and author, and would skip a removed book for good).
    await sql`INSERT INTO shelves (id, user_id, name, kind) VALUES ('keep', ${USER}, 'Keep', 'books')`;
    const later = [
      [sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('keep', ${fresh}, 1)`, sql`DELETE FROM shelf_books`],
      [sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${USER}, ${fresh}, '2028')`,
        sql`DELETE FROM reading_plan WHERE book_id = ${fresh}`],
      [sql`INSERT INTO read_events (user_id, book_id, finished_on_precision) VALUES (${USER}, ${fresh}, 'none')`,
        sql`DELETE FROM read_events`],
      [sql`UPDATE books SET calibre_id = 4242 WHERE id = ${fresh}`, sql`UPDATE books SET calibre_id = NULL WHERE id = ${fresh}`],
    ] as const;
    for (const [add, takeBack] of later) {
      await add;
      expect(await undo(body)).toBe(409);
      expect(await owned()).toEqual([["dune-frank-herbert", "physical"], [fresh, "physical"]].sort());
      await takeBack;
    }

    // A row this paste wrote, removed since by the Library's toggle: nothing to take back as written.
    await sql`DELETE FROM book_copies WHERE book_id = 'dune-frank-herbert'`;
    expect(await undo(body)).toBe(409);
    expect(await sql`SELECT 1 FROM books WHERE id = ${fresh} AND deleted_at IS NULL`).toHaveLength(1);
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune-frank-herbert', 'physical')`;

    // Put back as the paste left it, the same undo goes through.
    expect(await undo(body)).toBe(200);
    expect(await owned()).toEqual([]);
  });
});

// Task 5.54 (2 of 3, TASK-283, AC-2, AC-3): a paste to *Want on paper* or *Want the audiobook*.
describe("Want on paper and Want the audiobook (task 5.54)", () => {
  const WANT_AUDIO = { kind: "want", format: "audio" };
  let one: typeof import("../src/app/api/books/route");
  beforeAll(async () => {
    one = await import("../src/app/api/books/route");
  });

  const copies = async () => (await sql<{ book_id: string; format: string; name: string | null; state: string }[]>`
    SELECT book_id, format, name, state FROM book_copies ORDER BY book_id, format, name NULLS FIRST`)
    .map((r) => [r.book_id, r.format, r.name, r.state]);
  const statuses = () => sql`SELECT book_id, status FROM book_status ORDER BY book_id`;
  /** The paste's undo, exactly what the screen sends back (src/lib/book-add.ts undoAdd). */
  async function undo(body: Record<string, unknown>) {
    const { destination, created, added, statused, promoted, got } = body;
    const res = await one.DELETE(new Request("http://test/api/books", {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ destination, created, added, statused, ...((promoted as string[] | undefined)?.length ? { promoted } : {}),
        ...((got as unknown[] | undefined)?.length ? { got } : {}) }),
    }));
    return res.status;
  }

  it("three lines to Want the audiobook, one wanted, one owned, one new: the review counts one, and the add writes one book and one copy (AC-2)", async () => {
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('dune-frank-herbert', 'audio', 'want')`;
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('hyperion-dan-simmons', 'audio')`;
    const r = await review("Dune - Frank Herbert\nHyperion - Dan Simmons\nThe Fifth Season - N. K. Jemisin", {}, null, "audio");
    expect(r.rows.map((row) => row.why)).toEqual([
      "Already want the audiobook.", "Already own the audiobook.", "New: creates the book, with no status."]);
    expect(r.rows.map((row) => row.groups[0].choice)).toEqual(["skip", "skip", "add"]);
    expect(r.count).toBe(1);
    const books = (await sql`SELECT count(*)::int AS n FROM books`)[0].n;
    const before = await statuses();

    const { status, body } = await post({ items: r.writes, destination: WANT_AUDIO });
    expect(status).toBe(200);
    expect(body.created).toHaveLength(1);
    expect(body.added).toEqual(body.created);
    expect(body.statused).toEqual([]);
    expect((await sql`SELECT count(*)::int AS n FROM books`)[0].n).toBe(books + 1);
    const [fresh] = body.created as string[];
    expect(await copies()).toEqual([
      ["dune-frank-herbert", "audio", null, "want"], ["hyperion-dan-simmons", "audio", null, "own"], [fresh, "audio", null, "want"]]);
    // No status for the new book, none changed for the others.
    expect(await statuses()).toEqual(before);

    expect(await undo(body)).toBe(200);
    expect(await copies()).toEqual([["dune-frank-herbert", "audio", null, "want"], ["hyperion-dan-simmons", "audio", null, "own"]]);
    expect((await sql`SELECT deleted_at IS NOT NULL AS removed FROM books WHERE id = ${fresh}`)[0].removed).toBe(true);
  });

  it("a book you have gets the copy whatever its status, and keeps its status and plan row (AC-3)", async () => {
    const r = await review("Hyperion - Dan Simmons\nDune - Frank Herbert", {}, null, "physical");
    expect(r.rows.map((row) => row.why)).toEqual([
      "In your library: adds its paper copy to Want.", "In your library: adds its paper copy to Want."]);
    expect(r.count).toBe(2);
    const before = [await statuses(), await sql`SELECT * FROM reading_plan`];
    const { body } = await post({ items: r.writes, destination: { kind: "want", format: "physical" } });
    expect(body.created).toEqual([]);
    expect(await copies()).toEqual([["dune-frank-herbert", "physical", null, "want"], ["hyperion-dan-simmons", "physical", null, "want"]]);
    expect([await statuses(), await sql`SELECT * FROM reading_plan`]).toEqual(before);
    expect(await undo(body)).toBe(200);
    expect(await copies()).toEqual([]);
    expect([await statuses(), await sql`SELECT * FROM reading_plan`]).toEqual(before);
  });

  it("the check answers each match's wanted formats beside its owned ones, any name, and a near match carries them", async () => {
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('dune-frank-herbert', 'audio', 'Full cast', 'want')`;
    await sql`INSERT INTO book_copies (book_id, format) VALUES ('dune-frank-herbert', 'physical')`;
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('hyperion-dan-simmons', 'physical', 'want')`;
    const { status, body } = await post({ dryRun: true, lines: [
      { title: "Dune", author: "Frank Herbert" }, { title: "Hyperion", author: "Dan Simmons" },
      { title: "Red Rising", author: "Pierce Brown" }, { title: "Hyperon", author: "Dan Simmons" }] });
    expect(status).toBe(200);
    const answers = body.answers as BookAnswer[];
    expect(answers.map((a) => [a.match?.owned ?? null, a.match?.wanted ?? null])).toEqual([
      [["physical"], ["audio"]], [[], ["physical"]], [[], []], [null, null]]);
    expect(answers[3].near).toMatchObject({ bookId: "hyperion-dan-simmons", wanted: ["physical"] });
  });

  it("an owned paste uses a wanted copy up: the paste counts it, got names the book, and Undo wants it again", async () => {
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('red-rising-pierce-brown', 'audio', 'want')`;
    const r = await review("Red Rising - Pierce Brown\nThe Fifth Season - N. K. Jemisin", {}, "audio");
    expect(r.count).toBe(2);
    const { body } = await post({ items: r.writes, destination: { kind: "owned", format: "audio" } });
    const [fresh] = body.created as string[];
    expect(body.got).toEqual([{ bookId: "red-rising-pierce-brown", unlisted: true }]);
    expect((body.added as string[]).sort()).toEqual(["red-rising-pierce-brown", fresh].sort());
    expect(await copies()).toEqual([[fresh, "audio", null, "own"], ["red-rising-pierce-brown", "audio", null, "own"]].sort());
    expect(await statuses()).toContainEqual({ book_id: "red-rising-pierce-brown", status: "unlisted" });

    expect(await undo(body)).toBe(200);
    expect(await copies()).toEqual([["red-rising-pierce-brown", "audio", null, "want"]]);
    expect((await statuses()).map((x) => x.book_id)).not.toContain("red-rising-pierce-brown");
    expect((await sql`SELECT deleted_at IS NOT NULL AS removed FROM books WHERE id = ${fresh}`)[0].removed).toBe(true);
  });

  it("refuses an unknown want format with a 400 naming the shape, writing nothing", async () => {
    for (const destination of [{ kind: "want" }, { kind: "want", format: "ebook" }]) {
      const res = await post({ items: [{ use: "dune-frank-herbert" }], destination });
      expect(res.status).toBe(400);
      expect(res.body.error).toContain("{ kind: 'want', format: 'physical' or 'audio' }");
    }
    expect(await copies()).toEqual([]);
  });
});
