// Task 5.60, part 1 of 2 (TASK-298, F-65, D-253) against the TEST database: the quarter recipe, the mix you want in
// a quarter (*1 long, 2 short, 1 new author*), kept in plan_recipe, and which planned book fills which slot, derived
// by `recipeFill` on every read. The roadmap Check's `npm test` half is the first describe; TASK-299 draws the screen.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { fillRecipe, parseRecipe, type RecipeBook, type RecipeSlot, slotFilters, slotWord } from "../src/lib/plan-recipe";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

// A finish is refused after today: each test reads on a day inside 2027-Q1.
const clock = vi.hoisted(() => ({ day: "2027-03-01" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let q: typeof import("../src/db/plan-recipe-queries");
let w: typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let route: typeof import("../src/app/api/plan/recipe/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-recipe-queries");
  w = {
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  route = await import("../src/app/api/plan/recipe/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2027-03-01";
  await truncateAll(sql);
  await sql`TRUNCATE plan_recipe`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('known', 'Known Author'), ('fresh', 'Fresh Author'),
                                                  ('other', 'Other Fresh'), ('lastyear', 'Read Last Year')`;
  // Something by `known` was read years ago, and something by `lastyear` last year.
  await book("old-known", 90_000, { author: "known" });
  await read("old-known", "2019-05-01");
  await book("old-lastyear", 90_000, { author: "lastyear" });
  await read("old-lastyear", "2026-06-01");
});

type BookOpts = { author?: string | null; period?: string; ordinal?: number; genres?: string[]; reread?: boolean };

/** A To read book of `words` by `author`, planned at `ordinal` in `period` when given. */
async function book(id: string, words: number | null, o: BookOpts = {}) {
  await sql`INSERT INTO books (id, title, word_count, word_count_source, author_id)
    VALUES (${id}, ${"Title " + id}, ${words}, ${words === null ? null : "stated"}, ${o.author ?? null})`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, 'to_read')`;
  for (const g of o.genres ?? []) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${g})`;
  if (o.period) {
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread)
      VALUES (${USER}, ${id}, ${o.period}, ${o.ordinal ?? 1}, ${o.reread ?? false})`;
  }
}

/** A finished read in the log, and the book's status Read. */
async function read(id: string, on: string | null) {
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
    VALUES (${USER}, ${id}, ${on}, ${on === null ? "none" : "exact"}, 'text')`;
  await sql`UPDATE book_status SET status = 'read', finished_on = ${on}, finished_on_precision = ${on === null ? "none" : "exact"}
    WHERE user_id = ${USER} AND book_id = ${id}`;
}

const slot = (kind: RecipeSlot["kind"], count: number, value: string | null = null): RecipeSlot => ({ kind, value, count });
const CHECK_RECIPE = [slot("length", 1, "long"), slot("length", 2, "short"), slot("new_author", 1)];

const request = (method: string, body?: unknown, query = "") => new Request(`http://x/api/plan/recipe${query}`, {
  method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
});
const put = async (body: unknown) => {
  const res = await route.PUT(request("PUT", body));
  return { status: res.status, json: await res.json() };
};
const get = async (period: string) => {
  const res = await route.GET(request("GET", undefined, `?period=${period}`));
  return { status: res.status, json: await res.json() };
};

/** Each slot of `period` as `kind/value: ids filling it, open places`. */
async function filled(period: string) {
  return (await q.recipeFill(USER, period)).map((s) => ({
    slot: `${s.kind}${s.value ? `/${s.value}` : ""}`, books: s.books.map((b) => b.id), open: s.open,
  }));
}

/** The Check's 2027-Q1: a 200k and a 50k book by an author you've read, then a 60k book by one you haven't. */
async function checkQuarter() {
  await book("long-known", 200_000, { author: "known", period: "2027-Q1", ordinal: 1 });
  await book("short-known", 50_000, { author: "known", period: "2027-Q1", ordinal: 2 });
  await book("short-fresh", 60_000, { author: "fresh", period: "2027-Q1", ordinal: 3 });
  expect(await put({ slots: CHECK_RECIPE })).toMatchObject({ status: 200, json: { ok: true } });
}

describe("the roadmap Check, npm test half (AC-1)", () => {
  it("1 long, 2 short, 1 new author: the long and both short slots fill, new author is open", async () => {
    await checkQuarter();
    expect(await filled("2027-Q1")).toEqual([
      { slot: "length/long", books: ["long-known"], open: 0 },
      { slot: "length/short", books: ["short-known", "short-fresh"], open: 0 },
      // The 60k book is by an unread author, but it already fills a short slot: one book, one slot.
      { slot: "new_author", books: [], open: 1 },
    ]);
  });

  it("a second book by an unread author fills new author", async () => {
    await checkQuarter();
    await book("medium-other", 100_000, { author: "other", period: "2027-Q1", ordinal: 4 });
    expect((await filled("2027-Q1"))[2]).toEqual({ slot: "new_author", books: ["medium-other"], open: 0 });
  });

  it("a 60k book fills one slot, never two, when it is the only book", async () => {
    await book("short-fresh", 60_000, { author: "fresh", period: "2027-Q1", ordinal: 1 });
    await w.saveRecipe(CHECK_RECIPE);
    const slots = await filled("2027-Q1");
    expect(slots.flatMap((s) => s.books)).toEqual(["short-fresh"]);
    expect(slots).toEqual([
      { slot: "length/long", books: [], open: 1 },
      { slot: "length/short", books: ["short-fresh"], open: 1 },
      { slot: "new_author", books: [], open: 1 },
    ]);
  });

  it("taking the 200k book out of the quarter reopens the long slot", async () => {
    await checkQuarter();
    expect(await w.takeOutOfPlan(USER, "long-known", "2027-Q1")).toBe(true);
    expect((await filled("2027-Q1"))[0]).toEqual({ slot: "length/long", books: [], open: 1 });
  });

  it("the recipe is the same for 2027-Q2, filled by that quarter's books", async () => {
    await checkQuarter();
    await book("q2-long", 300_000, { author: "fresh", period: "2027-Q2", ordinal: 1 });
    const q2 = await get("2027-Q2");
    expect(q2.status).toBe(200);
    expect(q2.json.slots).toEqual(CHECK_RECIPE);
    expect(q2.json.fill.map((s: { kind: string; value: string | null; count: number }) =>
      ({ kind: s.kind, value: s.value, count: s.count }))).toEqual(CHECK_RECIPE);
    expect(q2.json.fill.map((s: { books: { id: string }[] }) => s.books.map((b) => b.id))).toEqual([["q2-long"], [], []]);
  });

  it("with no recipe saved there are no slots", async () => {
    await book("long-known", 200_000, { author: "known", period: "2027-Q1", ordinal: 1 });
    expect(await q.recipeFill(USER, "2027-Q1")).toEqual([]);
    expect((await get("2027-Q1")).json).toEqual({ slots: [], fill: [], names: {} });
  });
});

describe("a book finished inside the quarter (AC-2)", () => {
  it("keeps the slot it filled", async () => {
    await checkQuarter();
    const before = await filled("2027-Q1");
    await w.saveBookStatus(USER, { bookId: "long-known", status: "read", finish: { on: "2027-02-10", precision: "exact" } });
    await w.saveBookStatus(USER, { bookId: "short-fresh", status: "read", finish: { on: "2027-02-20", precision: "exact" } });
    expect(await filled("2027-Q1")).toEqual(before);
  });
});

describe("a new author (AC-3)", () => {
  it("one first read last year doesn't fill it; one never read does, and still does once that book is read", async () => {
    await w.saveRecipe([slot("new_author", 1)]);
    await book("by-lastyear", 100_000, { author: "lastyear", period: "2027-Q1", ordinal: 1 });
    expect(await filled("2027-Q1")).toEqual([{ slot: "new_author", books: [], open: 1 }]);

    await book("by-fresh", 100_000, { author: "fresh", period: "2027-Q1", ordinal: 2 });
    expect(await filled("2027-Q1")).toEqual([{ slot: "new_author", books: ["by-fresh"], open: 0 }]);

    await w.saveBookStatus(USER, { bookId: "by-fresh", status: "read", finish: { on: "2027-02-01", precision: "exact" } });
    expect(await filled("2027-Q1")).toEqual([{ slot: "new_author", books: ["by-fresh"], open: 0 }]);
  });

  it("the book's own finish with no date doesn't empty its slot", async () => {
    await w.saveRecipe([slot("new_author", 1)]);
    await book("by-fresh", 100_000, { author: "fresh", period: "2027-Q1", ordinal: 1 });
    await w.saveBookStatus(USER, { bookId: "by-fresh", status: "read", finish: { on: null, precision: "none" } });
    expect(await filled("2027-Q1")).toEqual([{ slot: "new_author", books: ["by-fresh"], open: 0 }]);
  });

  it("an undated read counts as before the quarter, and a book with no author is never new", async () => {
    await w.saveRecipe([slot("new_author", 2)]);
    await book("old-undated", 90_000, { author: "other" });
    await read("old-undated", null);
    await book("by-other", 100_000, { author: "other", period: "2027-Q1", ordinal: 1 });
    await book("no-author", 100_000, { author: null, period: "2027-Q1", ordinal: 2 });
    expect(await filled("2027-Q1")).toEqual([{ slot: "new_author", books: [], open: 2 }]);
  });
});

describe("the other kinds", () => {
  it("a genre fills at any level, a reread row fills A reread, and an owned copy fills its format, never a wanted one", async () => {
    await book("epic", 100_000, { genres: ["Fantasy.Epic Fantasy"], period: "2027-Q1", ordinal: 1 });
    await w.saveRecipe([slot("genre", 1, "fantasy"), slot("reread", 1), slot("owned_paper", 1), slot("owned_audio", 1)]);
    await book("again", 100_000, { period: "2027-Q1", ordinal: 2 });
    await read("again", "2025-01-01");
    await sql`UPDATE reading_plan SET reread = true WHERE book_id = 'again'`;
    await book("wanted-paper", 100_000, { period: "2027-Q1", ordinal: 3 });
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('wanted-paper', 'physical', 'want')`;
    await book("paper", 100_000, { period: "2027-Q1", ordinal: 4 });
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('paper', 'physical', 'own')`;
    await book("listen", 100_000, { period: "2027-Q1", ordinal: 5 });
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('listen', 'audio', 'own')`;
    await sql`UPDATE book_status SET status = 'listening' WHERE book_id = 'listen'`;
    expect(await filled("2027-Q1")).toEqual([
      // Saved in Calibre's spelling.
      { slot: "genre/Fantasy", books: ["epic"], open: 0 },
      { slot: "reread", books: ["again"], open: 0 },
      { slot: "owned_paper", books: ["paper"], open: 0 },
      { slot: "owned_audio", books: ["listen"], open: 0 },
    ]);
  });

  it("a book of unknown length fills no length, and a DNF or Unlisted book in the quarter fills nothing", async () => {
    await book("unknown", null, { genres: ["Horror"], period: "2027-Q1", ordinal: 1 });
    await book("dnf", 50_000, { genres: ["Horror"], period: "2027-Q1", ordinal: 2 });
    await sql`UPDATE book_status SET status = 'dnf' WHERE book_id = 'dnf'`;
    await book("unlisted", 50_000, { genres: ["Horror"], period: "2027-Q1", ordinal: 3 });
    await sql`UPDATE book_status SET status = 'unlisted' WHERE book_id = 'unlisted'`;
    await w.saveRecipe([slot("length", 1, "short"), slot("genre", 2, "Horror")]);
    expect(await filled("2027-Q1")).toEqual([
      { slot: "length/short", books: [], open: 1 },
      { slot: "genre/Horror", books: ["unknown"], open: 1 },
    ]);
  });
});

describe("saving and Undo (AC-4)", () => {
  it("a recipe saved over another: Undo puts the old one back exactly", async () => {
    await book("g", 100_000, { genres: ["Science Fiction.Space Opera"] });
    const first = [slot("genre", 2, "Science Fiction"), slot("reread", 1), slot("length", 1, "medium")];
    expect((await put({ slots: first })).status).toBe(200);
    const stored = async () => sql`SELECT position, kind, value, count FROM plan_recipe ORDER BY position`;
    const was = await stored();

    const second = await put({ slots: [slot("new_author", 3)] });
    expect(second).toMatchObject({ status: 200, json: { before: first, after: [slot("new_author", 3)] } });
    expect(await q.planRecipe()).toEqual([slot("new_author", 3)]);

    const undo = await put({ slots: second.json.before, expect: second.json.after });
    expect(undo.status).toBe(200);
    expect(await stored()).toEqual(was);
  });

  it("an empty recipe removes it, and its Undo brings it back", async () => {
    await w.saveRecipe(CHECK_RECIPE);
    const cleared = await put({ slots: [] });
    expect(cleared).toMatchObject({ status: 200, json: { before: CHECK_RECIPE, after: [] } });
    expect(await sql`SELECT * FROM plan_recipe`).toHaveLength(0);
    expect(await q.planRecipe()).toEqual([]);

    expect((await put({ slots: cleared.json.before, expect: [] })).status).toBe(200);
    expect(await q.planRecipe()).toEqual(CHECK_RECIPE);
  });

  it("an Undo over a later change is a 409 and changes nothing", async () => {
    await w.saveRecipe(CHECK_RECIPE);
    const { before, after } = await w.saveRecipe([slot("reread", 1)]);
    await w.saveRecipe([slot("reread", 2)]);
    { const no = await put({ slots: before, expect: after }); expect([no.status, no.json]).toEqual([409, { error: "The recipe has changed since." }]); }
    expect(await q.planRecipe()).toEqual([slot("reread", 2)]);
  });
});

describe("a bad write is a 400 that changes nothing (AC-5)", () => {
  beforeEach(async () => {
    await book("h", 100_000, { genres: ["Horror"] });
    await w.saveRecipe(CHECK_RECIPE);
  });

  it.each([
    ["a count of 0", [slot("length", 0, "long")]],
    ["an unknown kind", [{ kind: "mood", value: null, count: 1 }]],
    ["a genre not in Calibre's", [slot("genre", 1, "Westerns")]],
    ["more than 12 books", [slot("length", 7, "long"), slot("length", 6, "short")]],
    ["a slot twice", [slot("genre", 1, "Horror"), slot("genre", 1, "horror")]],
    ["a length that isn't a band", [slot("length", 1, "huge")]],
    ["a value on a kind with none", [slot("reread", 1, "yes")]],
    ["slots that aren't a list", "1 long"],
  ])("%s", async (_name, slots) => {
    const res = await put({ slots });
    expect(res.status).toBe(400);
    expect(res.json.error).toEqual(expect.any(String));
    expect(await q.planRecipe()).toEqual(CHECK_RECIPE);
  });

  it("a period that isn't a quarter is a 400", async () => {
    expect((await get("2027")).status).toBe(400);
    expect((await get("2027-Q5")).status).toBe(400);
  });
});

describe("the fill, without a database", () => {
  const b = (id: string, x: Partial<RecipeBook> = {}): RecipeBook => ({
    id, words: null, genres: [], reread: false, newAuthor: false, ownedPaper: false, ownedAudio: false, ...x,
  });

  it("takes books in the quarter's order, slots in the recipe's, and leaves the rest open", () => {
    const fill = fillRecipe([slot("length", 1, "short"), slot("owned_audio", 2)], [
      b("a", { words: 200_000, ownedAudio: true }), b("b", { words: 10_000, ownedAudio: true }), b("c", { words: 20_000 }),
    ]);
    expect(fill.map((s) => ({ position: s.position, ids: s.books.map((x) => x.id), open: s.open }))).toEqual([
      { position: 1, ids: ["b"], open: 0 },
      { position: 2, ids: ["a"], open: 1 },
    ]);
  });

  it("parseRecipe keeps the order and trims a genre; a length's bands are 5.58's", () => {
    expect(parseRecipe([{ kind: "genre", value: " Horror ", count: 2 }, { kind: "length", value: "long", count: 1 }]))
      .toEqual({ slots: [slot("genre", 2, "Horror"), slot("length", 1, "long")] });
    expect(fillRecipe([slot("length", 1, "short")], [b("edge", { words: 80_000 })])[0].open).toBe(1);
    expect(fillRecipe([slot("length", 1, "short")], [b("edge", { words: 79_999 })])[0].open).toBe(0);
  });
});

// Task 5.60 (TASK-299): what the screen needs of the data: each slot's filter and word, and a genre slot's name.
describe("what an open slot says and lists", () => {
  it("maps each kind to a filter, the two with none to `slot`", () => {
    expect([
      slot("length", 1, "short"), slot("genre", 1, "Fantasy.Epic Fantasy"), slot("owned_paper", 1),
      slot("owned_audio", 1), slot("reread", 1), slot("new_author", 1),
    ].map(slotFilters)).toEqual([
      { length: "short" }, { genre: "Fantasy.Epic Fantasy" }, { own: "physical" }, { own: "audio" },
      { slot: "reread" }, { slot: "new_author" },
    ]);
    expect(slotWord(slot("length", 1, "long"))).toBe("Long");
    expect(slotWord(slot("genre", 1, "Fantasy.Epic Fantasy"), { "Fantasy.Epic Fantasy": "Epic Fantasy" })).toBe("Epic Fantasy");
    expect(slotWord(slot("owned_audio", 1))).toBe("An audiobook");
    expect(slotWord(slot("new_author", 1))).toBe("A new author");
  });

  it("names each genre slot by its path's last segment, split in SQL", async () => {
    await book("epic", 90_000, { genres: ["Fantasy.Epic Fantasy"] });
    await put({ slots: [slot("genre", 1, "Fantasy.Epic Fantasy"), slot("genre", 1, "fantasy"), slot("length", 1, "long")] });
    expect((await get("2027-Q1")).json.names).toEqual({ "Fantasy.Epic Fantasy": "Epic Fantasy", Fantasy: "Fantasy" });
  });
});
