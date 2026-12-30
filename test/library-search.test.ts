// Task 5.40 (D-218): the Library's search finds a series and a universe. `listBooks`' `q`
// matches the title and author as before, and now the series', subseries' and universe's
// name too, every status (5.24) and in the Library's sort (D-110): a series' books come in
// position order under the default.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const USER = "test-user";
type Queries = typeof import("../src/db/library-queries");
let q: Queries;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/library-queries");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

type Fixture = {
  id: string; title: string; author?: string; series?: string; pos?: number;
  universe?: string; subseries?: string; status?: string; deleted?: boolean;
};

/** Series, universes and subseries are keyed by name here: the id and the name are the same text. */
async function add(books: Fixture[]) {
  for (const b of books) {
    if (b.author) await sql`INSERT INTO authors (id, name) VALUES (${b.author}, ${b.author}) ON CONFLICT DO NOTHING`;
    if (b.series) await sql`INSERT INTO book_series (id, name) VALUES (${b.series}, ${b.series}) ON CONFLICT DO NOTHING`;
    if (b.universe) await sql`INSERT INTO book_universes (id, name) VALUES (${b.universe}, ${b.universe}) ON CONFLICT DO NOTHING`;
    if (b.subseries && b.series) {
      await sql`INSERT INTO book_subseries (id, name, series_id) VALUES (${b.subseries}, ${b.subseries}, ${b.series})
                ON CONFLICT DO NOTHING`;
    }
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, subseries_id, deleted_at)
              VALUES (${b.id}, ${b.title}, ${b.author ?? null}, ${b.series ?? null}, ${b.pos ?? null},
                      ${b.universe ?? null}, ${b.subseries ?? null}, ${b.deleted ? new Date() : null})`;
    if (b.status) {
      // book_status_parked_on_check: a Parked row has a parked_on day, any other has none.
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on)
                VALUES (${USER}, ${b.id}, ${b.status}, ${b.status === "parked" ? "2026-01-01" : null})`;
    }
  }
}

const ids = async (opts: Parameters<Queries["listBooks"]>[1]) => (await q.listBooks(USER, opts)).map((r) => r.id);

/** The Stormlight fixture: titles that do not contain the series' name, listed out of position order. */
const stormlight = (): Fixture[] => [
  { id: "sl3", title: "Oathbringer", series: "The Stormlight Archive", pos: 3, universe: "Cosmere", author: "Brandon Sanderson" },
  { id: "sl1", title: "The Way of Kings", series: "The Stormlight Archive", pos: 1, universe: "Cosmere", author: "Brandon Sanderson" },
  { id: "sl2", title: "Words of Radiance", series: "The Stormlight Archive", pos: 2, universe: "Cosmere", author: "Brandon Sanderson", status: "read" },
  { id: "sl4", title: "Rhythm of War", series: "The Stormlight Archive", pos: 4, universe: "Cosmere", author: "Brandon Sanderson", deleted: true },
  { id: "other", title: "Dune", series: "Dune Chronicles", pos: 1, author: "Frank Herbert" },
];

describe("A series' name (AC-2)", () => {
  beforeEach(() => add(stormlight()));

  it("lists every live book of the series in position order, a Read one included, in any case", async () => {
    expect(await ids({ q: "stormlight" })).toEqual(["sl1", "sl2", "sl3"]);
    expect(await ids({ q: "STORMLIGHT" })).toEqual(["sl1", "sl2", "sl3"]);
    expect(await ids({ q: "  The Stormlight Archive " })).toEqual(["sl1", "sl2", "sl3"]);
  });

  it("does not list the soft-deleted book", async () => {
    // An exact list, so an empty result cannot pass for "not listed".
    expect(await ids({ q: "stormlight" })).toEqual(["sl1", "sl2", "sl3"]);
  });
});

describe("With a chip or another sort (AC-3)", () => {
  beforeEach(() => add(stormlight()));

  it("the Read chip keeps only the series' read books", async () => {
    expect(await ids({ q: "stormlight", status: "read" })).toEqual(["sl2"]);
  });

  it("the To read chip keeps the others, still in position order", async () => {
    expect(await ids({ q: "stormlight", status: "to_read" })).toEqual(["sl1", "sl3"]);
  });

  it("sort=title orders the same three by title", async () => {
    expect(await ids({ q: "stormlight", sort: "title" })).toEqual(["sl3", "sl1", "sl2"]);
  });
});

describe("A universe's name (AC-1)", () => {
  it("lists the books of every series in the universe, in the Library's order", async () => {
    await add([
      ...stormlight(),
      { id: "mb1", title: "The Final Empire", series: "Mistborn", pos: 1, universe: "Cosmere" },
      { id: "mb2", title: "The Well of Ascension", series: "Mistborn", pos: 2, universe: "Cosmere" },
      { id: "wb", title: "Warbreaker", universe: "Cosmere" },
    ]);
    // Series order: s.name, then position. A book with no series comes last.
    expect(await ids({ q: "cosmere" })).toEqual(["mb1", "mb2", "sl1", "sl2", "sl3", "wb"]);
  });
});

describe("A subseries' name (AC-1)", () => {
  it("lists its books, and not the rest of the series", async () => {
    await add([
      { id: "w1", title: "Guards! Guards!", series: "Discworld", pos: 8, subseries: "The City Watch" },
      { id: "w2", title: "Men at Arms", series: "Discworld", pos: 15, subseries: "The City Watch" },
      { id: "w3", title: "Mort", series: "Discworld", pos: 4, subseries: "Death" },
    ]);
    expect(await ids({ q: "city watch" })).toEqual(["w1", "w2"]);
  });
});

describe("The title and the author still match (AC-1, AC-4)", () => {
  beforeEach(() => add(stormlight()));

  it("a title matches as before", async () => {
    expect(await ids({ q: "oathbringer" })).toEqual(["sl3"]);
  });

  it("an author matches as before", async () => {
    expect(await ids({ q: "herbert" })).toEqual(["other"]);
  });

  it("lists both a book matching by title and one matching by series", async () => {
    await add([{ id: "t", title: "Stormlight Reader's Guide" }]);
    expect(await ids({ q: "stormlight" })).toEqual(["sl1", "sl2", "sl3", "t"]);
  });

  it("lists a book once when its title and its series both match", async () => {
    await add([{ id: "both", title: "Stormlight Origins", series: "The Stormlight Archive", pos: 0, universe: "Stormlight Lore" }]);
    const rows = await q.listBooks(USER, { q: "stormlight" });
    expect(rows.map((r) => r.id)).toEqual(["both", "sl1", "sl2", "sl3"]);
    expect(rows[0].total).toBe(4);
  });

  it("a name nobody has finds nothing", async () => {
    expect(await ids({ q: "zzz-no-such-name" })).toEqual([]);
  });
});

describe("A search lists every status (5.24)", () => {
  it("lists an Unlisted and a Parked book of the series", async () => {
    await add([
      { id: "a", title: "Alpha", series: "Kestrel", pos: 1, status: "unlisted" },
      { id: "b", title: "Beta", series: "Kestrel", pos: 2, status: "parked" },
      { id: "c", title: "Gamma", series: "Kestrel", pos: 3 },
    ]);
    expect(await ids({ q: "kestrel" })).toEqual(["a", "b", "c"]);
    expect(await ids({})).toEqual(["c"]);
  });
});
