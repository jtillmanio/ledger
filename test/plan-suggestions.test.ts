// Task 2.10b, part 1 (TASK-071; F-65, D-104, D-108): what the planning sheet suggests for a year or a
// quarter, read against the TEST database. planSuggestions(userId, target, today) calls the SQL
// function plan_suggestions (etl/views.sql), derived on every call and never stored: nine groups (eight before task 5.38) in
// the entry's order, a book in the first that lists it only, groups 1–3 read from what you follow as
// Reading (follow_next), Unlisted books there flagged, and *Fits the room left* within the room the
// target has left at your settings. books.added_at (approved at the plan gate) feeds *Recently added*.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** The Check's target, and the Eastern day the sheet is opened on. */
const Q2 = "2027-Q2";
const TODAY = "2026-11-10";
/** The groups in the order the sheet shows them: 2.10b's nine, and task 5.59's four (TASK-297). */
const REASONS = [
  "catch_up", "next_in_series", "next_on_shelf", "from_author", "from_read_author", "on_deck",
  "owned_unread", "waiting_longest", "like_favourites",
  "coming_out", "recently_added", "fits_room", "genre_change",
] as const;
/** The nine groups before task 5.59, in their order. */
const OLD_REASONS = REASONS.filter((r) => !["catch_up", "owned_unread", "waiting_longest", "like_favourites"].includes(r));
/** The groups read from what you follow as Reading (D-108). */
const FOLLOWED = ["next_in_series", "next_on_shelf", "from_author"];

const sql = testSql();
let q: typeof import("../src/db/queries");
let w: typeof import("../src/db/writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/queries");
  w = await import("../src/db/writes");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  // truncateAll leaves the universes and subseries, as follow-next.test.ts does.
  await sql`TRUNCATE book_universes, book_subseries CASCADE`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author'), ('af', 'Followed Author'), ('ar', 'Read Author')`;
});

/**
 * Gives read books author `ar`, which has nothing unread, so `au`'s To read books stay out of *From authors you've
 * read* (task 5.38) and in the group a test is about. Fixture only: the books, statuses and reads are as before.
 */
async function byReadAuthor(...ids: string[]) {
  await sql`UPDATE books SET author_id = 'ar' WHERE id IN ${sql(ids)}`;
}

type Extra = { author?: string; words?: number; genre?: string; series?: string; position?: number };

/** A book; `genre` is one Calibre genre, a book's only kind since 4.5 (TASK-089, D-98). */
async function book(id: string, x: Extra = {}) {
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, word_count, word_count_source)
    VALUES (${id}, ${"Title " + id}, ${x.author ?? "au"}, ${x.series ?? null}, ${x.position ?? null},
            ${x.words ?? null}, ${x.words == null ? null : "stated"})`;
  if (x.genre) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${x.genre})`;
}

async function status(id: string, s: string) {
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, ${id}, ${s})
    ON CONFLICT (user_id, book_id) DO UPDATE SET status = EXCLUDED.status`;
}

/** A finished read on `on`, a day. */
async function read(id: string, on = "2026-03-01") {
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${USER}, ${id}, 'read', ${on}, 'exact')
    ON CONFLICT (user_id, book_id) DO UPDATE SET status = 'read', finished_on = EXCLUDED.finished_on,
      finished_on_precision = 'exact'`;
}

/** A series of `n` books `<id>-1…n`, followed as `state` (or not at all with null). */
async function series(id: string, n: number, state: "reading" | "tracking" | null) {
  await sql`INSERT INTO book_series (id, name) VALUES (${id}, ${"Series " + id})`;
  for (let i = 1; i <= n; i++) await book(`${id}-${i}`, { series: id, position: i });
  if (state) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, ${id}, ${state})`;
}

/** A plan row; On deck with no ordinal given joins its end (ranked since task 5.33). */
async function plan(id: string, period: string, ordinal: number | null = null) {
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period},
    COALESCE(${ordinal}::int, CASE WHEN ${period} = 'on_deck' THEN
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${USER} AND period = 'on_deck') END))`;
}

/**
 * The Check's fixture: a `reading` series with books 1–2 read and 3–4 to read; a shelf followed
 * `reading` whose first book is read; an author followed `reading` with one unread book; an On deck
 * book; an Unlisted book 3 of another `reading` series whose books 1–2 are read; an unfollowed series
 * with books 1–2 read and 3 to read; and a DNF book. The DNF book is made to tempt every later group:
 * a release in Q2, words that fit, a genre unread this year.
 */
async function checkFixture() {
  await series("s", 4, "reading");
  await read("s-1"); await read("s-2"); await status("s-3", "to_read"); await status("s-4", "to_read");

  await book("sh-1"); await book("sh-2");
  await read("sh-1"); await status("sh-2", "to_read");
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('sh', 'Shelf sh', ${USER}, 'books')`;
  await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('sh', 'sh-1', 1), ('sh', 'sh-2', 2)`;
  await sql`INSERT INTO shelf_follows (shelf_id, state) VALUES ('sh', 'reading')`;

  await book("af-1", { author: "af" });
  await status("af-1", "to_read");
  await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, 'af', 'reading')`;

  await book("od"); await status("od", "to_read"); await plan("od", "on_deck");

  await series("u", 3, "reading");
  await read("u-1"); await read("u-2"); await status("u-3", "unlisted");

  await series("n", 3, null);
  await read("n-1"); await read("n-2"); await status("n-3", "to_read");

  await book("dnf", { words: 50_000, genre: "Horror" });
  await status("dnf", "dnf");
  await sql`INSERT INTO releases (book_id, release_date) VALUES ('dnf', '2027-05-04')`;

  await byReadAuthor("s-1", "s-2", "sh-1", "u-1", "u-2", "n-1", "n-2");
}

const groupOf = (rows: { id: string; reason: string }[], id: string) => rows.filter((r) => r.id === id).map((r) => r.reason);
const idsIn = (rows: { id: string; reason: string }[], reason: string) => rows.filter((r) => r.reason === reason).map((r) => r.id);

describe("the Check's fixture, for 2027 Q2 (AC-1)", () => {
  it("lists each book under its group, the unfollowed and DNF books under none of the first three, and no book twice", async () => {
    await checkFixture();
    const rows = await q.planSuggestions(USER, Q2, TODAY);

    expect(idsIn(rows, "next_in_series")).toContain("s-3");
    expect(groupOf(rows, "s-4")).not.toContain("next_in_series");
    expect(idsIn(rows, "next_on_shelf")).toEqual(["sh-2"]);
    expect(idsIn(rows, "from_author")).toEqual(["af-1"]);
    expect(idsIn(rows, "on_deck")).toEqual(["od"]);
    // The Unlisted book 3 of the other reading series, flagged for the sheet's *Unlisted* tag.
    expect(rows.find((r) => r.id === "u-3")).toMatchObject({ reason: "next_in_series", unlisted: true, status: "unlisted" });
    expect(rows.find((r) => r.id === "s-3")).toMatchObject({ unlisted: false, status: "to_read" });

    // The unfollowed series' book 3 is in none of the first three groups (D-108).
    expect(groupOf(rows, "n-3").filter((g) => FOLLOWED.includes(g))).toEqual([]);
    // The DNF book never, whatever else it would fit; nor any read book.
    expect(rows.map((r) => r.id)).not.toContain("dnf");
    for (const id of ["s-1", "s-2", "sh-1", "u-1", "u-2", "n-1", "n-2"]) expect(rows.map((r) => r.id)).not.toContain(id);
    // No book twice.
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  it("lists none of an unfollowed or tracking series' next book under the first three groups", async () => {
    await series("t", 2, "tracking");
    await read("t-1"); await status("t-2", "to_read");
    await series("n", 2, null);
    await read("n-1"); await status("n-2", "to_read");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(rows.filter((r) => FOLLOWED.includes(r.reason))).toEqual([]);
  });

  it("with 100k of room left, Fits the room left lists no book over 100k, largest first (AC-1, AC-4)", async () => {
    // A quarter of 40 min × 200 wpm × 365 days is 730,000 words; 630,000 planned leaves 100,000.
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 40, 200)`;
    await book("planned", { words: 630_000 }); await status("planned", "to_read"); await plan("planned", Q2, 1);
    for (const [id, words] of [["fit-30", 30_000], ["fit-100", 100_000], ["over", 100_001], ["fit-60", 60_000]] as const) {
      await book(id, { words }); await status(id, "to_read");
    }
    // An estimated count counts as plan_book_words counts it: 300 pages × 200 words a page is 60,000.
    await sql`UPDATE reading_settings SET words_per_page = 200 WHERE user_id = ${USER}`;
    await sql`INSERT INTO books (id, title, author_id, page_count) VALUES ('est', 'Estimated', 'au', 300)`;
    await status("est", "to_read");
    // No word count at all is unknown: never said to fit.
    await book("unknown"); await status("unknown", "to_read");

    const rows = await q.planSuggestions(USER, Q2, TODAY);
    const fits = rows.filter((r) => r.reason === "fits_room");
    expect(fits.map((r) => r.id)).toEqual(["fit-100", "est", "fit-60", "fit-30"]);
    expect(fits.every((r) => r.words !== null && r.words <= 100_000)).toBe(true);
    expect(fits.find((r) => r.id === "est")).toMatchObject({ words: 60_000, estimated: true });
    expect(fits.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(fits[0].detail).toBe("100k words · fits the 100k left");
    // The book already in Q2 is not suggested for Q2.
    expect(rows.map((r) => r.id)).not.toContain("planned");
  });
});

describe("reasons, details and the groups' order (AC-2)", () => {
  it("gives every row one of the reasons and a detail, the groups in the entry's order", async () => {
    await checkFixture();
    // Something for groups 5–8 too: a release in Q2, a book added last week, one that fits, one in an unread genre.
    await book("rel"); await status("rel", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('rel', '2027-05-04')`;
    await book("new"); await status("new", "to_read");
    await sql`UPDATE books SET added_at = '2026-11-03T15:00:00Z' WHERE id = 'new'`;
    await book("fit", { words: 80_000 }); await status("fit", "to_read");
    await book("gen", { genre: "Romance" }); await status("gen", "to_read");
    // And for group 4 (task 5.38): a book by the author of the fixture's reads.
    await book("ar-n", { author: "ar" }); await status("ar-n", "to_read");

    const rows = await q.planSuggestions(USER, Q2, TODAY);
    // Every one of the nine, and n-3, which none of them lists, Waiting longest's (task 5.59).
    expect(new Set(rows.map((r) => r.reason))).toEqual(new Set([...OLD_REASONS, "waiting_longest"]));
    for (const r of rows) {
      expect(REASONS).toContain(r.reason);
      expect(r.detail.length).toBeGreaterThan(0);
    }
    const order = rows.map((r) => REASONS.indexOf(r.reason));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const reason of REASONS) {
      expect(rows.filter((r) => r.reason === reason).map((r) => r.rank))
        .toEqual(rows.filter((r) => r.reason === reason).map((_, i) => i + 1));
    }

    const detail = (id: string) => rows.find((r) => r.id === id)?.detail;
    expect(detail("s-3")).toBe("Next in Series s · you've read 2 of 4");
    expect(detail("sh-2")).toBe("Next on Shelf sh · you've read 1 of 2");
    expect(detail("af-1")).toBe("More from Followed Author · you've read 0 of 1");
    expect(detail("ar-n")).toBe("You've read 7 by Read Author · last in 2026");
    expect(detail("od")).toBe("On deck");
    expect(detail("rel")).toBe("Out May 4, 2027");
    expect(detail("new")).toBe("Added Nov 3, 2026");
    expect(detail("gen")).toBe("Romance · none read in 2026");
  });

  it("names the narrowest thing a book is next in when it is next in several, and lists it once", async () => {
    await sql`INSERT INTO book_universes (id, name) VALUES ('v', 'Verse')`;
    await series("s", 2, "reading");
    await sql`UPDATE books SET universe_id = 'v', universe_position = series_position WHERE series_id = 's'`;
    await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, 'v', 'reading')`;
    await read("s-1"); await status("s-2", "to_read");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(rows.filter((r) => r.id === "s-2")).toEqual([expect.objectContaining({ reason: "next_in_series", detail: "Next in Series s · you've read 1 of 2" })]);
  });
});

describe("planned and in-hand books (AC-3)", () => {
  it("returns a book planned in 2027 Q3 for 2027 Q2 with its period, and never one reading or listening", async () => {
    await series("s", 4, "reading");
    await read("s-1"); await status("s-2", "reading");
    for (const id of ["s-3", "s-4"]) await status(id, "to_read");
    await byReadAuthor("s-1");
    await book("q3", { words: 40_000 }); await status("q3", "to_read"); await plan("q3", "2027-Q3", 1);
    for (const [id, s] of [["rd", "reading"], ["ls", "listening"]] as const) {
      await book(id, { words: 40_000, genre: "Horror" }); await status(id, s);
      await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, '2027-05-04')`;
      await sql`UPDATE books SET added_at = '2026-11-01T12:00:00Z' WHERE id = ${id}`;
      await plan(id, "on_deck");
    }

    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(rows.find((r) => r.id === "q3")).toMatchObject({ reason: "fits_room", period: "2027-Q3" });
    expect(rows.map((r) => r.id)).not.toContain("rd");
    expect(rows.map((r) => r.id)).not.toContain("ls");
    // s-2 is in hand, so the series has no next book: follow_next lists none (2.2d).
    expect(rows.map((r) => r.id)).not.toContain("s-2");
    // For the year 2027, the book already planned in it is left out.
    expect((await q.planSuggestions(USER, "2027", TODAY)).map((r) => r.id)).not.toContain("q3");
  });
});

describe("coming out, a change of genre (AC-4)", () => {
  it("lists a release in 2027 Q2 under Coming out for Q2 and not for Q3", async () => {
    await book("rel"); await status("rel", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('rel', '2027-05-04')`;
    // The quarter's edges: its last day in, the next quarter's first day out.
    await book("last-day"); await status("last-day", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('last-day', '2027-06-30')`;
    await book("next-q"); await status("next-q", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('next-q', '2027-07-01')`;

    expect(idsIn(await q.planSuggestions(USER, Q2, TODAY), "coming_out")).toEqual(["rel", "last-day"]);
    expect(idsIn(await q.planSuggestions(USER, "2027-Q3", TODAY), "coming_out")).toEqual(["next-q"]);
    expect(idsIn(await q.planSuggestions(USER, "2027", TODAY), "coming_out")).toEqual(["rel", "last-day", "next-q"]);
  });

  it("an impossible or malformed release date fails nothing: it is read as text, never cast", async () => {
    await book("feb30"); await status("feb30", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('feb30', '2027-02-30')`;
    await book("bad"); await status("bad", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('bad', '2027-13-01')`;
    const rows = await q.planSuggestions(USER, "2027-Q1", TODAY);
    expect(rows.filter((r) => r.reason === "coming_out").map((r) => [r.id, r.detail])).toEqual([["feb30", "Out Feb 30, 2027"]]);
  });

  it("lists a to-read book whose top-level genres have no read this year, and not one whose genre has", async () => {
    // Read this year (2026): a Fantasy subgenre, which cascades to Fantasy (D-98), and a Mystery.
    await book("r-fan"); await read("r-fan", "2026-02-01");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('r-fan', 'Fantasy.Epic Fantasy')`;
    await book("r-mys", { genre: "Mystery" }); await read("r-mys", "2026-04-01");
    // Read last year only: Horror is a change this year.
    await book("r-hor"); await read("r-hor", "2025-06-01");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('r-hor', 'Horror')`;
    await byReadAuthor("r-fan", "r-mys", "r-hor");

    await book("fan"); await status("fan", "to_read");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('fan', 'Fantasy.Urban Fantasy')`;
    await book("hor"); await status("hor", "to_read");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('hor', 'Horror.Gothic')`;
    await book("both"); await status("both", "to_read");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('both', 'Fantasy'), ('both', 'Horror')`;
    await book("mys", { genre: "Mystery" }); await status("mys", "to_read");
    // A book with no Calibre genre has no genre at all (TASK-089, D-98), so it is no change of genre.
    await book("none"); await status("none", "to_read");
    await book("rom", { genre: "Romance" }); await status("rom", "to_read");

    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(idsIn(rows, "genre_change").sort()).toEqual(["hor", "rom"]);
    expect(rows.find((r) => r.id === "hor")?.detail).toBe("Horror · none read in 2026");
    // The year is today's, not the target's: in 2027 nothing is read yet, but the sheet is opened in 2026.
    expect(idsIn(await q.planSuggestions(USER, "2027", TODAY), "genre_change").sort()).toEqual(["hor", "rom"]);
    // One genre in two spellings is named once.
    await book("twice"); await status("twice", "to_read");
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('twice', 'Horror'), ('twice', 'horror.Cosmic')`;
    expect((await q.planSuggestions(USER, Q2, TODAY)).find((r) => r.id === "twice")?.detail).toBe("Horror · none read in 2026");
  });
});

describe("stored nothing, and books.added_at (AC-5)", () => {
  it("adds no table and stores no suggestion: plan_suggestions is a read-only function", async () => {
    const tables = await sql`SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name ILIKE '%suggest%'`;
    expect(tables).toEqual([]);
    // A STABLE SQL function cannot write: Postgres refuses INSERT, UPDATE or DELETE in one.
    const [fn] = await sql`SELECT p.provolatile, l.lanname FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
      WHERE p.proname = 'plan_suggestions'`;
    expect(fn).toEqual({ provolatile: "s", lanname: "sql" });
  });

  it("books.added_at is nullable with no default, and the load scripts never write it", async () => {
    const [col] = await sql`SELECT data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'books' AND column_name = 'added_at'`;
    expect(col).toEqual({ data_type: "timestamp with time zone", is_nullable: "YES", column_default: null });
    // \copy books(...) names its columns, so a loaded row takes the column's default: NULL.
    for (const file of ["etl/load.ps1", "etl/load.sh"]) {
      const copy = /\\+copy books\(([^)]*)\)/.exec(readFileSync(file, "utf8"))![1];
      expect(copy.split(",")).not.toContain("added_at");
    }
  });

  it("every add path stamps the books it creates and leaves a reused one as it was", async () => {
    await book("old"); await status("old", "to_read");
    const before = Date.now();
    const many = await w.addBooks(USER, [
      { title: "Fresh One", author: "Someone New", series: null, position: null },
      { title: "Title old", author: "Author", series: null, position: null },
    ]);
    expect(many.ok).toBe(true);
    const one = await w.addBook(USER, { hand: { title: "Fresh Two", author: "Author", series: null, position: null, pages: null, words: null } },
      { kind: "someday" });
    expect(one.ok).toBe(true);
    const rows = await sql`SELECT title, added_at FROM books ORDER BY title`;
    const at = Object.fromEntries(rows.map((r) => [r.title as string, r.added_at as Date | null]));
    expect(at["Title old"]).toBeNull();
    for (const t of ["Fresh One", "Fresh Two"]) {
      expect(at[t]).not.toBeNull();
      expect(at[t]!.getTime()).toBeGreaterThanOrEqual(before - 5_000);
      expect(at[t]!.getTime()).toBeLessThanOrEqual(Date.now() + 5_000);
    }
  });

  it("Recently added lists exactly the books added in the last 90 days, newest first", async () => {
    for (const [id, at] of [
      // Today and the 89 days before it: day 89 (Aug 13) is in, day 90 (Aug 12) is out.
      ["d10", "2026-10-31T12:00:00Z"], ["d89", "2026-08-13T12:00:00Z"], ["d90", "2026-08-12T12:00:00Z"],
      ["d100", "2026-08-02T12:00:00Z"], ["d1", "2026-11-09T12:00:00Z"],
    ] as const) {
      await book(id); await status(id, "to_read");
      await sql`UPDATE books SET added_at = ${at} WHERE id = ${id}`;
    }
    // A loaded book has no date added, so it is in no window.
    await book("loaded"); await status("loaded", "to_read");
    expect(idsIn(await q.planSuggestions(USER, Q2, TODAY), "recently_added")).toEqual(["d1", "d10", "d89"]);
  });
});

describe("the row's place line (TASK-072, D-134)", () => {
  it("answers each book's universe, series and position, null where it has none", async () => {
    await checkFixture();
    await sql`INSERT INTO book_universes (id, name) VALUES ('v', 'Verse')`;
    await sql`UPDATE books SET universe_id = 'v' WHERE series_id = 's'`;
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(rows.find((r) => r.id === "s-3")).toMatchObject({ universe: "Verse", series: "Series s" });
    expect(Number(rows.find((r) => r.id === "s-3")!.seriesPosition)).toBe(3);
    expect(rows.find((r) => r.id === "af-1")).toMatchObject({ universe: null, series: null, seriesPosition: null });
  });
});

// Task 2.10c, part 1 (TASK-154, F-65): no group but On deck suggests a book whose series or subseries has an
// earlier live book still unread (no status, To read, Unlisted or Parked); Reading, Listening, read and DNF count
// as started. On deck is the owner's own pick (D-37) and lists as it is.
describe("series order in every group but On deck (TASK-154, 2.10c)", () => {
  /** 530k planned in Q2 at 40 min × 200 wpm leaves 200k of room, as 630k leaves 100k in the room test above. */
  async function room200k() {
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 40, 200)`;
    await book("planned", { words: 530_000 }); await status("planned", "to_read"); await plan("planned", Q2, 1);
  }

  /**
   * The Check's series: books c-1…c-4, none followed, all To read, 50k words each. Books 2–4 also tempt every
   * group before *Fits the room left* that a To-read book can reach (a release in Q2, added last week) and the one
   * after it (a genre unread this year), so "never in any group" is tested in each.
   */
  async function checkSeries() {
    await room200k();
    await sql`INSERT INTO book_series (id, name) VALUES ('c', 'Series c')`;
    await book("c-1", { series: "c", position: 1, words: 50_000 }); await status("c-1", "to_read");
    for (const i of [2, 3, 4]) {
      const id = `c-${i}`;
      await book(id, { series: "c", position: i, words: 50_000, genre: "Horror" }); await status(id, "to_read");
      await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, '2027-05-04')`;
      await sql`UPDATE books SET added_at = '2026-11-03T15:00:00Z' WHERE id = ${id}`;
    }
  }

  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

  it("suggests book 1 under Fits the room left and never books 2–4 in any group (AC-1)", async () => {
    await checkSeries();
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(groupOf(rows, "c-1")).toEqual(["fits_room"]);
    for (const id of ["c-2", "c-3", "c-4"]) expect(ids(rows), id).not.toContain(id);
  });

  it("with book 1 read suggests book 2 and not 3–4 (AC-1)", async () => {
    await checkSeries();
    await read("c-1");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(ids(rows)).toContain("c-2");
    for (const id of ["c-1", "c-3", "c-4"]) expect(ids(rows), id).not.toContain(id);
  });

  it("with book 1 Reading suggests book 2 and not 3–4 (AC-1)", async () => {
    await checkSeries();
    await status("c-1", "reading");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(ids(rows)).toContain("c-2");
    for (const id of ["c-1", "c-3", "c-4"]) expect(ids(rows), id).not.toContain(id);
  });

  it("lists book 3 put On deck under On deck, and still neither book 2 nor book 4 (AC-1)", async () => {
    await checkSeries();
    await plan("c-3", "on_deck");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(groupOf(rows, "c-3")).toEqual(["on_deck"]);
    expect(groupOf(rows, "c-1")).toEqual(["fits_room"]);
    for (const id of ["c-2", "c-4"]) expect(ids(rows), id).not.toContain(id);
  });

  it("an author followed Reading lists only the first unread book of each of the author's series under More from (AC-1)", async () => {
    await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, 'af', 'reading')`;
    await sql`INSERT INTO book_series (id, name) VALUES ('a', 'Series a'), ('b', 'Series b')`;
    for (const s of ["a", "b"]) {
      for (const i of [1, 2, 3]) { await book(`${s}-${i}`, { author: "af", series: s, position: i }); await status(`${s}-${i}`, "to_read"); }
    }
    await read("b-1");
    // A book in no series is held by nothing.
    await book("solo", { author: "af" }); await status("solo", "to_read");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(idsIn(rows, "from_author").sort()).toEqual(["a-1", "b-2", "solo"]);
    for (const id of ["a-2", "a-3", "b-3"]) expect(ids(rows), id).not.toContain(id);
  });

  it.each([
    ["no status", null, true],
    ["Unlisted", "unlisted", true],
    ["Parked", "parked", true],
    ["Listening", "listening", false],
    ["DNF", "dnf", false],
  ] as const)("an earlier book at %s holds the next one back: %s", async (_, first, holds) => {
    await room200k();
    await sql`INSERT INTO book_series (id, name) VALUES ('h', 'Series h')`;
    await book("h-1", { series: "h", position: 1 });
    await book("h-2", { series: "h", position: 2, words: 50_000 }); await status("h-2", "to_read");
    if (first === "parked") {
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'h-1', 'parked', '2026-11-01')`;
    } else if (first) {
      await status("h-1", first);
    }
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    if (holds) expect(ids(rows)).not.toContain("h-2");
    else expect(groupOf(rows, "h-2")).toEqual(["fits_room"]);
  });

  it("a soft-deleted earlier book holds nothing back", async () => {
    await room200k();
    await sql`INSERT INTO book_series (id, name) VALUES ('d', 'Series d')`;
    await book("d-1", { series: "d", position: 1 }); await status("d-1", "to_read");
    await book("d-2", { series: "d", position: 2, words: 50_000 }); await status("d-2", "to_read");
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'd-1'`;
    expect(groupOf(await q.planSuggestions(USER, Q2, TODAY), "d-2")).toEqual(["fits_room"]);
  });

  /**
   * AC-2's fixture: series p with books 1–2 read; subseries ps under it, its two books without a series position
   * (so only the subseries' own order can hold book 2 back), book 2 To read and 50k words.
   */
  async function subseries(first: "to_read" | "parked" | "read") {
    await room200k();
    await sql`INSERT INTO book_series (id, name) VALUES ('p', 'Series p')`;
    await book("p-1", { series: "p", position: 1 }); await book("p-2", { series: "p", position: 2 });
    await read("p-1"); await read("p-2");
    await byReadAuthor("p-1", "p-2");
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('ps', 'Subseries ps', 'p')`;
    for (const i of [1, 2]) {
      await sql`INSERT INTO books (id, title, author_id, series_id, subseries_id, subseries_position, word_count, word_count_source)
        VALUES (${`ps-${i}`}, ${`Title ps-${i}`}, 'au', 'p', 'ps', ${i}, 50000, 'stated')`;
    }
    await status("ps-2", "to_read");
    if (first === "parked") {
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'ps-1', 'parked', '2026-11-01')`;
    } else if (first === "read") {
      await read("ps-1");
    } else {
      await status("ps-1", "to_read");
    }
  }

  it("never suggests a subseries' book 2 while its book 1 is unread, inside a series whose earlier books are read (AC-2)", async () => {
    await subseries("to_read");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(ids(rows)).not.toContain("ps-2");
    expect(groupOf(rows, "ps-1")).toEqual(["fits_room"]);
  });

  it("nor with book 1 parked, even with the subseries followed Reading (AC-2)", async () => {
    await subseries("parked");
    await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('ps', 'reading')`;
    // A parked book isn't open, so follow_next offers book 2: the series order is what holds it back.
    expect((await sql`SELECT book_id FROM follow_next WHERE user_id = ${USER} AND kind = 'subseries'`).map((r) => r.book_id))
      .toEqual(["ps-2"]);
    expect(ids(await q.planSuggestions(USER, Q2, TODAY))).not.toContain("ps-2");
  });

  it("suggests the subseries' book 2 once book 1 is read (AC-2)", async () => {
    await subseries("read");
    await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('ps', 'reading')`;
    expect(groupOf(await q.planSuggestions(USER, Q2, TODAY), "ps-2")).toEqual(["next_in_series"]);
  });

  it("a book with no series position in a series is never held back and never holds another back (AC-3)", async () => {
    await room200k();
    await sql`INSERT INTO book_series (id, name) VALUES ('x', 'Series x'), ('y', 'Series y')`;
    // x: book 1 unread holds book 2, but not the book with no position.
    await book("x-1", { series: "x", position: 1, words: 50_000 }); await status("x-1", "to_read");
    await book("x-2", { series: "x", position: 2, words: 50_000 }); await status("x-2", "to_read");
    await book("x-n", { series: "x", words: 50_000 }); await status("x-n", "to_read");
    // y: the unread book with no position holds nothing; book 1 is read, so book 2 is next.
    await book("y-n", { series: "y", words: 50_000 }); await status("y-n", "to_read");
    await book("y-1", { series: "y", position: 1 }); await read("y-1"); await byReadAuthor("y-1");
    await book("y-2", { series: "y", position: 2, words: 50_000 }); await status("y-2", "to_read");
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    for (const id of ["x-1", "x-n", "y-n", "y-2"]) expect(groupOf(rows, id), id).toEqual(["fits_room"]);
    expect(ids(rows)).not.toContain("x-2");
  });
});

// Task 5.38, part 1 (TASK-219; F-65, D-220, amending D-218's (3)): *From authors you've read*, straight after *From
// authors you're reading*. Its authors are those not followed Reading with a read finished in the past X years
// (reading_settings.suggest_author_years, 3 by default), counting back from the Eastern day the sheet is opened on;
// their unread books (To read, Unlisted or no status, never Parked) under 2.10c's series order, a book On deck staying
// under *On deck*.
describe("From authors you've read (task 5.38, TASK-219)", () => {
  /** The roadmap Check's day. */
  const DAY = "2026-12-08";

  async function author(id: string, name = id.toUpperCase()) {
    await sql`INSERT INTO authors (id, name) VALUES (${id}, ${name})`;
  }

  /** A read logged on `on` (NULL: undated), `format` text or audio, the status Read at the latest finish. */
  async function logRead(id: string, on: string | null, format: "text" | "audio" = "text") {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
      VALUES (${USER}, ${id}, ${on}, ${on ? "exact" : "none"}, ${format})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      SELECT ${USER}, ${id}, 'read', finished_on, finished_on_precision FROM read_events
      WHERE user_id = ${USER} AND book_id = ${id} ORDER BY finished_on DESC NULLS LAST, id DESC LIMIT 1
      ON CONFLICT (user_id, book_id) DO UPDATE SET status = 'read', finished_on = EXCLUDED.finished_on,
        finished_on_precision = EXCLUDED.finished_on_precision`;
  }

  async function years(n: number) {
    await sql`INSERT INTO reading_settings (user_id, suggest_author_years) VALUES (${USER}, ${n})
      ON CONFLICT (user_id) DO UPDATE SET suggest_author_years = EXCLUDED.suggest_author_years`;
  }

  /**
   * The roadmap Check's fixture: A read book 1 of series S on 2025-03-01, books 2 and 3 of S To read, and an
   * Unlisted, a Parked and an On deck book; B last read 2022-06-01, one book To read; W followed Reading, one read
   * this year and one To read.
   */
  async function checkFixture538() {
    for (const id of ["a", "b", "w"]) await author(id);
    await sql`INSERT INTO book_series (id, name) VALUES ('sa', 'Series S')`;
    for (const i of [1, 2, 3]) await book(`sa-${i}`, { author: "a", series: "sa", position: i });
    await logRead("sa-1", "2025-03-01");
    await status("sa-2", "to_read"); await status("sa-3", "to_read");
    await book("a-unl", { author: "a" }); await status("a-unl", "unlisted");
    await book("a-park", { author: "a" });
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'a-park', 'parked', '2026-11-01')`;
    await book("a-deck", { author: "a" }); await status("a-deck", "to_read"); await plan("a-deck", "on_deck");

    await book("b-1", { author: "b" }); await logRead("b-1", "2022-06-01");
    await book("b-2", { author: "b" }); await status("b-2", "to_read");

    await book("w-1", { author: "w" }); await logRead("w-1", "2026-01-01");
    await book("w-2", { author: "w" }); await status("w-2", "to_read");
    await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, 'w', 'reading')`;
  }

  it("lists A's next book of S with its reason, not B (X 3) until X is 5, W only under its follow (AC-1)", async () => {
    await checkFixture538();
    const rows = await q.planSuggestions(USER, Q2, DAY);
    const group = idsIn(rows, "from_read_author");

    expect(group).toContain("sa-2");
    expect(rows.map((r) => r.id)).not.toContain("sa-3");
    expect(rows.find((r) => r.id === "sa-2")).toMatchObject({ reason: "from_read_author", detail: "You've read 1 by A · last in 2025" });
    // B's last read is more than three years back: B's book is in none of the groups before task 5.59, so it waits.
    expect(groupOf(rows, "b-2")).toEqual(["waiting_longest"]);
    // W is followed Reading: group 3 only.
    expect(groupOf(rows, "w-2")).toEqual(["from_author"]);
    // A's Unlisted book is tagged; the Parked one never listed; the On deck one stays under On deck.
    expect(rows.find((r) => r.id === "a-unl")).toMatchObject({ reason: "from_read_author", unlisted: true, status: "unlisted" });
    expect(rows.map((r) => r.id)).not.toContain("a-park");
    expect(groupOf(rows, "a-deck")).toEqual(["on_deck"]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);

    await years(5);
    const wider = await q.planSuggestions(USER, Q2, DAY);
    expect(groupOf(wider, "b-2")).toEqual(["from_read_author"]);
    expect(wider.find((r) => r.id === "b-2")?.detail).toBe("You've read 1 by B · last in 2022");
    expect(new Set(wider.map((r) => r.id)).size).toBe(wider.length);
  });

  it("counts back exactly X years from today; an undated read counts in no window; a listen counts (AC-2)", async () => {
    for (const id of ["e1", "e2", "e3", "e4"]) {
      await author(id);
      await book(`${id}-r`, { author: id });
      await book(`${id}-n`, { author: id }); await status(`${id}-n`, "to_read");
    }
    await logRead("e1-r", "2023-12-08");
    await logRead("e2-r", "2023-12-07");
    await logRead("e3-r", null);
    await logRead("e4-r", "2026-06-01", "audio");
    const group = idsIn(await q.planSuggestions(USER, Q2, DAY), "from_read_author");
    expect(group.sort()).toEqual(["e1-n", "e4-n"]);
  });

  it("puts the author read most recently first, a standalone earliest published first; a reread counts once (AC-3)", async () => {
    for (const id of ["a", "c", "r", "t"]) await author(id);
    await book("a-r", { author: "a" }); await logRead("a-r", "2026-05-01");
    await book("a-2015", { author: "a" }); await status("a-2015", "to_read");
    await book("a-2010", { author: "a" }); await status("a-2010", "to_read");
    await sql`UPDATE books SET published_year = 2015 WHERE id = 'a-2015'`;
    await sql`UPDATE books SET published_year = 2010 WHERE id = 'a-2010'`;
    await book("c-r", { author: "c" }); await logRead("c-r", "2025-01-01");
    await book("c-n", { author: "c" }); await status("c-n", "to_read");
    // R read one book twice; T read one book and listened to another.
    await book("r-r", { author: "r" }); await logRead("r-r", "2024-02-01"); await logRead("r-r", "2025-06-01");
    await book("r-n", { author: "r" }); await status("r-n", "to_read");
    await book("t-1", { author: "t" }); await logRead("t-1", "2024-01-01");
    await book("t-2", { author: "t" }); await logRead("t-2", "2024-03-01", "audio");
    await book("t-n", { author: "t" }); await status("t-n", "to_read");

    const rows = await q.planSuggestions(USER, Q2, DAY);
    expect(idsIn(rows, "from_read_author")).toEqual(["a-2010", "a-2015", "r-n", "c-n", "t-n"]);
    expect(rows.filter((r) => r.reason === "from_read_author").map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(rows.find((r) => r.id === "a-2010")?.detail).toBe("You've read 1 by A · last in 2026");
    expect(rows.find((r) => r.id === "r-n")?.detail).toBe("You've read 1 by R · last in 2025");
    expect(rows.find((r) => r.id === "t-n")?.detail).toBe("You've read 2 by T · last in 2024");
  });

  it("tags an Unlisted book, lists a book with no status, and leaves S's book 2 to the series once S is followed (AC-4)", async () => {
    await checkFixture538();
    await book("a-none", { author: "a" });
    let rows = await q.planSuggestions(USER, Q2, DAY);
    expect(rows.find((r) => r.id === "a-unl")).toMatchObject({ reason: "from_read_author", unlisted: true });
    expect(rows.find((r) => r.id === "a-none")).toMatchObject({ reason: "from_read_author", status: null, unlisted: false });

    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 'sa', 'reading')`;
    rows = await q.planSuggestions(USER, Q2, DAY);
    expect(groupOf(rows, "sa-2")).toEqual(["next_in_series"]);
    expect(rows.map((r) => r.id)).not.toContain("sa-3");
  });

  it("keeps On deck exempt from the series order after the renumbering (AC-6)", async () => {
    await checkFixture538();
    // Book 3 of S is held by book 2, yet put On deck it is listed there.
    await plan("sa-3", "on_deck");
    const rows = await q.planSuggestions(USER, Q2, DAY);
    expect(groupOf(rows, "sa-3")).toEqual(["on_deck"]);
    expect(groupOf(rows, "sa-2")).toEqual(["from_read_author"]);
  });
});

// Task 5.51 (TASK-262, D-227 (5)): for 2.10c's series order a planned book is placed: planned in the target, in an
// earlier quarter or year (a bare year after its own quarters), or On deck. *Next in series* names each follow's first
// open book not placed for the target, so book 2 is offered once book 1 is planned; follow_next, which *Or keep going*
// reads, still names book 1. A reread pass (5.50) offers the pass's next book as a reread.
describe("5.51: a planned book is placed, so the follow's next is offered", () => {
  const Q1 = "2027-Q1";

  /** The Check's fixture: series S followed reading, books 1 to 3 To read, none planned. */
  async function fixture() {
    await series("s", 3, "reading");
    for (const i of [1, 2, 3]) await status(`s-${i}`, "to_read");
  }
  const nextIn = async (target: string) => idsIn(await q.planSuggestions(USER, target, TODAY), "next_in_series");
  const followNext = async () => (await sql<{ book_id: string }[]>`
    SELECT book_id FROM follow_next WHERE user_id = ${USER} AND kind = 'series' AND entity_id = 's'`).map((r) => r.book_id);

  it("5.51 Check: book 1 alone unplanned; book 2 once book 1 is in the target, On deck, or a bare year before; not while book 1 is later; follow_next names book 1 throughout", async () => {
    await fixture();
    expect(await nextIn(Q1)).toEqual(["s-1"]);
    expect(await followNext()).toEqual(["s-1"]);

    await plan("s-1", Q1, 1);
    expect(await nextIn(Q1)).toEqual(["s-2"]);
    expect(await followNext()).toEqual(["s-1"]);

    await sql`DELETE FROM reading_plan WHERE book_id = 's-1'`;
    await plan("s-1", "2027-Q2", 1);
    const later = await q.planSuggestions(USER, Q1, TODAY);
    expect(idsIn(later, "next_in_series")).toEqual(["s-1"]);
    expect(later.find((r) => r.id === "s-1")?.period).toBe("2027-Q2");
    expect(later.map((r) => r.id)).not.toContain("s-2");
    expect(await followNext()).toEqual(["s-1"]);

    await sql`DELETE FROM reading_plan WHERE book_id = 's-1'`;
    await plan("s-1", "on_deck");
    expect(await nextIn(Q1)).toEqual(["s-2"]);
    expect(await followNext()).toEqual(["s-1"]);

    await sql`DELETE FROM reading_plan WHERE book_id = 's-1'`;
    await plan("s-1", "2027");
    expect(await nextIn("2028-Q1")).toEqual(["s-2"]);
    expect(await nextIn("2027-Q2")).toEqual(["s-1"]);
    expect((await q.planSuggestions(USER, "2027-Q2", TODAY)).map((r) => r.id)).not.toContain("s-2");
    expect(await followNext()).toEqual(["s-1"]);
  });

  it("5.51: an earlier quarter and an earlier year are placed too, and the next row names its follow", async () => {
    await fixture();
    await plan("s-1", "2026-Q4", 1);
    await plan("s-2", "2027-Q1", 1);
    const rows = await q.planSuggestions(USER, "2027-Q2", TODAY);
    expect(idsIn(rows, "next_in_series")).toEqual(["s-3"]);
    expect(rows.find((r) => r.id === "s-3")).toMatchObject({ follows: ["series:s"], detail: "Next in Series s · you've read 0 of 3" });
    // For the year 2027 itself, book 2 is planned in it, so it is left out, and book 3 is next.
    expect(await nextIn("2027")).toEqual(["s-3"]);
  });

  it("5.51: planNext answers the asked follow's next for the target, and nothing for a follow with none", async () => {
    await fixture();
    await plan("s-1", Q1, 1);
    expect((await q.planNext(USER, Q1, TODAY, ["series:s"])).map((r) => [r.id, r.reason])).toEqual([["s-2", "next_in_series"]]);
    expect(await q.planNext(USER, Q1, TODAY, ["series:nope"])).toEqual([]);
    await plan("s-2", Q1, 2); await plan("s-3", Q1, 3);
    expect(await q.planNext(USER, Q1, TODAY, ["series:s"])).toEqual([]);
  });

  it("5.51 Check: in a reread pass with every book Read and none reread, book 1 is offered as a reread, and follow_next names it; its reread placed, book 2 is next", async () => {
    await series("s", 3, "reading");
    for (const i of [1, 2, 3]) await read(`s-${i}`, "2026-03-01");
    await sql`UPDATE series_follows SET reread_from = '2026-06-01' WHERE series_id = 's'`;

    let rows = await q.planSuggestions(USER, Q1, TODAY);
    expect(idsIn(rows, "next_in_series")).toEqual(["s-1"]);
    expect(rows.find((r) => r.id === "s-1")).toMatchObject({ status: "read", reread: true, detail: "Next in Series s · you've reread 0 of 3" });
    expect(await followNext()).toEqual(["s-1"]);

    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${USER}, 's-1', ${Q1}, 1, true)`;
    rows = await q.planSuggestions(USER, Q1, TODAY);
    expect(idsIn(rows, "next_in_series")).toEqual(["s-2"]);
    expect(await followNext()).toEqual(["s-1"]);
  });
});
// Task 5.51, from the schema review: a pass passes over a Parked book (on no suggestion, D-105) and a Read book its
// target can't list (a done row there), and a book in hand that is planned counts as placed.
describe("5.51: what a follow's next passes over", () => {
  const Q1 = "2027-Q1";
  const nextIn = async (target: string) => idsIn(await q.planSuggestions(USER, target, TODAY), "next_in_series");
  const followNext = async () => (await sql<{ book_id: string }[]>`
    SELECT book_id FROM follow_next WHERE user_id = ${USER} AND kind = 'series' AND entity_id = 's'`).map((r) => r.book_id);

  it("5.51: in a reread pass a Parked book is passed over: follow_next names the next, which the parked book holds (2.10c)", async () => {
    await series("s", 3, "reading");
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 's-1', 'parked', '2026-05-01')`;
    await read("s-2", "2026-03-01"); await read("s-3", "2026-03-01");
    await sql`UPDATE series_follows SET reread_from = '2026-06-01' WHERE series_id = 's'`;
    // A Parked book still holds the books after it (2.10c), in a pass as off one, so the sheet
    // offers nothing; it never offers the Parked book itself.
    expect(await nextIn(Q1)).toEqual([]);
    expect(await followNext()).toEqual(["s-2"]);
    expect((await q.planSuggestions(USER, Q1, TODAY)).map((r) => r.id)).not.toContain("s-1");
  });

  it("5.51: in a reread pass a Read book with a done row in the target is passed over, so the next is offered", async () => {
    await series("s", 3, "reading");
    for (const i of [1, 2, 3]) await read(`s-${i}`, "2026-03-01");
    // Book 1 was read where it was planned: its done row sits in Q1.
    await plan("s-1", Q1, 1);
    await sql`UPDATE series_follows SET reread_from = '2026-06-01' WHERE series_id = 's'`;
    expect(await nextIn(Q1)).toEqual(["s-2"]);
    // Elsewhere the done row places nothing: Q2 still offers book 1's reread.
    expect(await nextIn("2027-Q2")).toEqual(["s-1"]);
  });

  it("5.51: a book in hand holds the follow unless it is planned at or before the target, which places it", async () => {
    await series("s", 3, "reading");
    await status("s-1", "reading");
    await status("s-2", "to_read"); await status("s-3", "to_read");
    expect(await nextIn(Q1)).toEqual([]);
    await plan("s-1", Q1, 1);
    expect(await nextIn(Q1)).toEqual(["s-2"]);
    expect(await nextIn("2026-Q4")).toEqual([]);
    expect(await followNext()).toEqual([]);
  });
});

/*
 * Task 5.59 (TASK-297; F-65, D-253): four groups more. *Catch up before the next one* (a series with a book coming out
 * up to six months after the target ends, earlier books unread), *Owned and unread* (an own copy on paper or audio),
 * *Waiting longest* (To read books no other group lists, by date added, the oldest ten) and *Like your favourites*
 * (sharing an author or a direct genre with a read ranked in a year's top ten, the best ten).
 */
describe("5.59: better reasons", () => {
  const T = "2027-Q1";
  /** After 2026-12-05 by more than Recently added's 90 days, so the dated book is no recent one. */
  const DAY = "2027-03-10";
  const NEW = ["catch_up", "owned_unread", "waiting_longest", "like_favourites"];

  async function copy(id: string, format: "physical" | "audio", state: "own" | "want" = "own") {
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${id}, ${format}, ${state})`;
  }
  async function release(id: string, on: string | null) {
    await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, ${on})
      ON CONFLICT (book_id) DO UPDATE SET release_date = EXCLUDED.release_date`;
  }
  /** A read of `id` finished on `on`, ranked `rank` in its year (D-101); the book Read. */
  async function ranked(id: string, on: string, rank: number) {
    await read(id, on);
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank)
      VALUES (${USER}, ${id}, ${on}, 'exact', ${rank})`;
  }
  async function parked(id: string) {
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, ${id}, 'parked', '2026-12-01')`;
  }
  const views = (filters: Parameters<typeof q.planSuggestionViews>[3] = null) => q.planSuggestionViews(USER, T, DAY, filters);

  /**
   * The Check's fixture: series S, book 1 read, 2 and 3 To read, book 4 (no status) on Coming out for 2027-05-04; a
   * To read book owned on paper, one only in Calibre, one with a wanted copy; To read books with no added date and
   * added 2026-12-05; a Horror book read in 2025 and ranked `rank`, and an unread Horror book. Every read is author
   * `ar`'s, who has nothing unread, so *From authors you've read* takes nothing. And books that must never show: a
   * Read and a Parked book owned on paper, a DNF Horror book, a Parked book added long ago.
   */
  async function check({ rank = 2, dated = true } = {}) {
    await series("s", 4, null);
    await read("s-1"); await status("s-2", "to_read"); await status("s-3", "to_read");
    await release("s-4", dated ? "2027-05-04" : null);
    await book("own-p"); await status("own-p", "to_read"); await copy("own-p", "physical");
    await book("cal"); await status("cal", "to_read");
    await sql`UPDATE books SET calibre_id = 41 WHERE id = 'cal'`;
    await book("want"); await status("want", "to_read"); await copy("want", "physical", "want");
    await book("w-old"); await status("w-old", "to_read");
    await book("w-new"); await status("w-new", "to_read");
    await sql`UPDATE books SET added_at = '2026-12-05T17:00:00Z' WHERE id = 'w-new'`;
    await book("fav", { genre: "Horror" }); await ranked("fav", "2025-06-01", rank);
    await book("hor", { genre: "Horror" }); await status("hor", "to_read");
    await book("own-read"); await read("own-read"); await copy("own-read", "physical");
    await book("own-park"); await parked("own-park"); await copy("own-park", "physical");
    await book("dnf-h", { genre: "Horror" }); await status("dnf-h", "dnf");
    await book("w-park"); await parked("w-park");
    await byReadAuthor("s-1", "fav", "own-read");
  }

  it("5.59 Check (npm test): Catch up, Owned and unread, Waiting longest and Like your favourites, each book once", async () => {
    await check();
    let rows = await q.planSuggestions(USER, T, DAY);
    expect(idsIn(rows, "catch_up")).toEqual(["s-2"]);
    expect(rows.find((r) => r.id === "s-2")?.detail).toBe("Catch up: book 4 is out 4 May · 2 to go");
    expect(rows.map((r) => r.id)).not.toContain("s-3");
    expect(idsIn(rows, "owned_unread")).toEqual(["own-p"]);
    expect(rows.find((r) => r.id === "own-p")?.detail).toBe("On your shelf in paper");
    // Only in Calibre, or a copy you want: not owned; both wait, the undated first, among the oldest.
    expect(groupOf(rows, "cal")).not.toContain("owned_unread");
    expect(groupOf(rows, "want")).not.toContain("owned_unread");
    const waiting = idsIn(rows, "waiting_longest");
    expect(waiting.indexOf("w-old")).toBeGreaterThanOrEqual(0);
    expect(waiting.indexOf("w-old")).toBeLessThan(waiting.indexOf("w-new"));
    expect(rows.find((r) => r.id === "w-old")?.detail).toBe("On your list since before the app");
    expect(rows.find((r) => r.id === "w-new")?.detail).toBe("On your list since Dec 5, 2026");
    expect(idsIn(rows, "like_favourites")).toEqual(["hor"]);
    expect(rows.find((r) => r.id === "hor")?.detail).toBe("Like Title fav, #2 in 2025");
    // No book twice; none of the four lists a Read, DNF or Parked book.
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    for (const id of ["s-1", "fav", "own-read", "own-park", "dnf-h", "w-park"]) expect(rows.map((r) => r.id)).not.toContain(id);
    expect(rows.filter((r) => NEW.includes(r.reason)).every((r) => r.status === "to_read" || r.status === "unlisted"))
      .toBe(true);

    // Book 4 undated: S is in no Catch up.
    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
    await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author'), ('ar', 'Read Author')`;
    await check({ dated: false });
    rows = await q.planSuggestions(USER, T, DAY);
    expect(idsIn(rows, "catch_up")).toEqual([]);
    expect(groupOf(rows, "s-2")).not.toContain("catch_up");
  });

  it("5.59 Check: with the Horror book ranked 11th, the unread Horror book isn't under Like your favourites", async () => {
    await check({ rank: 11 });
    const rows = await q.planSuggestions(USER, T, DAY);
    expect(idsIn(rows, "like_favourites")).toEqual([]);
    expect(groupOf(rows, "hor")).not.toContain("like_favourites");
  });

  it("5.59: ranked 10th, the last of a year's top ten, the Horror book still counts", async () => {
    await check({ rank: 10 });
    const rows = await q.planSuggestions(USER, T, DAY);
    expect(rows.find((r) => r.id === "hor")).toMatchObject({ reason: "like_favourites", detail: "Like Title fav, #10 in 2025" });
  });

  it("AC-2: a new book out already, or seven months after the target ends, is no catch-up; of two, the one out sooner first", async () => {
    // The target ends 2027-04-01: six months after is up to 2027-09-30. Today is 2027-03-10.
    for (const [key, on] of [["a", "2027-09-30"], ["b", "2027-04-15"], ["c", "2027-03-01"], ["d", "2027-11-01"], ["e", "2027-10-01"]]) {
      await series(key, 3, null);
      await read(`${key}-1`); await status(`${key}-2`, "to_read");
      await release(`${key}-3`, on);
      await byReadAuthor(`${key}-1`);
    }
    const rows = await q.planSuggestions(USER, T, DAY);
    expect(idsIn(rows, "catch_up")).toEqual(["b-2", "a-2"]);
    expect(rows.find((r) => r.id === "b-2")?.detail).toBe("Catch up: book 3 is out 15 Apr · 1 to go");
    for (const id of ["c-2", "d-2", "e-2"]) expect(groupOf(rows, id)).not.toContain("catch_up");
  });

  it("AC-2: a release in the next year says its year; a book you have already (a status) is no new book", async () => {
    await series("z", 3, null);
    await read("z-1"); await status("z-2", "to_read"); await byReadAuthor("z-1");
    await release("z-3", "2027-06-01"); await status("z-3", "to_read");
    // The year's sheet ends 2028-01-01: its window runs to 2028-06-30.
    await series("x", 2, null);
    await status("x-1", "to_read"); await release("x-2", "2028-02-09");
    const year = await q.planSuggestions(USER, "2027", DAY);
    expect(year.find((r) => r.id === "x-1")).toMatchObject({ reason: "catch_up", detail: "Catch up: book 2 is out 9 Feb 2028 · 1 to go" });
    expect(groupOf(year, "z-2")).not.toContain("catch_up");
  });

  it("R3: an earlier book that isn't out yet is no catch-up for the one after it", async () => {
    // y-1 and y-2 read; y-3 (no status) comes out 1 May, y-4 on 1 Aug: y-3 can't be read yet.
    await series("y", 4, null);
    await read("y-1"); await read("y-2"); await byReadAuthor("y-1", "y-2");
    await release("y-3", "2027-05-01"); await release("y-4", "2027-08-01");
    // v-2 came out last month and you haven't got it: it is out, so it is v-3's catch-up.
    await series("v", 3, null);
    await read("v-1"); await byReadAuthor("v-1"); await release("v-2", "2027-02-01"); await release("v-3", "2027-08-01");
    const rows = await q.planSuggestions(USER, T, DAY);
    expect(groupOf(rows, "y-3")).not.toContain("catch_up");
    expect(rows.find((r) => r.id === "v-2")).toMatchObject({ reason: "catch_up", detail: "Catch up: book 3 is out 1 Aug · 1 to go" });
  });

  it("AC-3: a book that qualifies for Owned and unread and Waiting longest is listed once, under Owned and unread", async () => {
    await book("both"); await status("both", "to_read"); await copy("both", "audio");
    await book("un"); await status("un", "unlisted"); await copy("un", "physical"); await copy("un", "audio");
    const rows = await q.planSuggestions(USER, T, DAY);
    expect(rows.filter((r) => r.id === "both").map((r) => [r.reason, r.detail])).toEqual([["owned_unread", "Yours as an audiobook"]]);
    expect(rows.find((r) => r.id === "un")).toMatchObject({
      reason: "owned_unread", unlisted: true, detail: "On your shelf in paper, and as an audiobook",
    });
    expect(idsIn(rows, "waiting_longest")).not.toContain("both");
  });

  it("Waiting longest: the oldest ten, undated first by published year, the rest left for Everything that matches", async () => {
    for (let i = 1; i <= 12; i++) {
      const id = `w${String(i).padStart(2, "0")}`;
      await book(id); await status(id, "to_read");
      await sql`UPDATE books SET published_year = ${i <= 2 ? 2000 - i : null},
        added_at = ${i > 6 ? `2026-0${i - 6}-01T12:00:00Z` : null}::timestamptz WHERE id = ${id}`;
    }
    const rows = await q.planSuggestions(USER, T, DAY);
    // w02 (1998) and w01 (1999), then the undated with no year by title, then the dated oldest first.
    expect(idsIn(rows, "waiting_longest")).toEqual(["w02", "w01", "w03", "w04", "w05", "w06", "w07", "w08", "w09", "w10"]);
    const { byReason } = await q.planSuggestionViews(USER, T, DAY, { ...NO_FILTERS, series: "standalone" });
    expect(idsIn(byReason, "waiting_longest")).toHaveLength(10);
    const rest = await q.planEverything(USER, T, DAY, { ...NO_FILTERS, series: "standalone" }, null);
    expect(rest.books.map((b) => b.id).sort()).toEqual(["w11", "w12"]);
  });

  it("Like your favourites: an author shared counts too; the best ten, the best favourite named", async () => {
    // fx's read is over 3 years before DAY, so From authors you've read doesn't take fx's book first.
    await sql`INSERT INTO authors (id, name) VALUES ('fx', 'Favoured')`;
    await book("fa", { author: "fx" }); await ranked("fa", "2024-02-01", 1);
    await book("fb", { author: "ar", genre: "Fantasy.Epic Fantasy" }); await ranked("fb", "2026-02-01", 3);
    await book("by-fx", { author: "fx", genre: "fantasy.epic fantasy" }); await status("by-fx", "to_read");
    for (let i = 1; i <= 11; i++) {
      const id = `ep${String(i).padStart(2, "0")}`;
      await book(id, { genre: "Fantasy.Epic Fantasy" }); await status(id, "to_read");
    }
    // A wider genre alone is no match: the direct paths compare.
    await book("wide", { genre: "Fantasy" }); await status("wide", "to_read");
    const rows = await q.planSuggestions(USER, T, DAY);
    const like = rows.filter((r) => r.reason === "like_favourites");
    expect(like).toHaveLength(10);
    // by-fx matches both: the better favourite, #1 in 2024, is named, and leads.
    expect(like[0]).toMatchObject({ id: "by-fx", detail: "Like Title fa, #1 in 2024" });
    expect(like[1].detail).toBe("Like Title fb, #3 in 2026");
    expect(groupOf(rows, "wide")).not.toContain("like_favourites");
    // The eleventh match isn't lost: it falls to a group below.
    expect(rows.filter((r) => r.id.startsWith("ep")).length).toBe(11);
  });

  /*
   * Task 5.59b (TASK-326): the ten are spread. Each favourite in turn (best rank, then latest year) takes two of the
   * books like it, by title, that none before it took; then the best favourite's order fills what is left of the ten.
   */
  describe("5.59b: Like your favourites, spread", () => {
    /** A favourite by `ar`, who has nothing unread, in genre `genre`, ranked `rank` in `year`. */
    async function favourite(id: string, genre: string, year: number, rank: number) {
      await book(id, { author: "ar", genre }); await ranked(id, `${year}-02-01`, rank);
    }
    /** To read books `<prefix>01…n`, each in every one of `genres`. */
    async function toRead(prefix: string, n: number, ...genres: string[]) {
      for (let i = 1; i <= n; i++) await one(`${prefix}${String(i).padStart(2, "0")}`, ...genres);
    }
    async function one(id: string, ...genres: string[]) {
      await book(id); await status(id, "to_read");
      for (const genre of genres) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id}, ${genre})`;
    }
    const like = (rows: Awaited<ReturnType<typeof q.planSuggestions>>) =>
      rows.filter((r) => r.reason === "like_favourites").map((r) => [r.id, r.detail]);

    it("AC-1, 5.59b Check: two naming A, two naming B, then the rest naming A, ten in all; one past the ten is in a later group", async () => {
      await favourite("fa", "Fantasy", 2026, 1);
      await favourite("fb", "Horror", 2025, 3);
      await toRead("a", 12, "Fantasy");
      await toRead("b", 3, "Horror");
      const rows = await q.planSuggestions(USER, T, DAY);
      const [A, B] = ["Like Title fa, #1 in 2026", "Like Title fb, #3 in 2025"];
      expect(like(rows)).toEqual([
        ["a01", A], ["a02", A], ["b01", B], ["b02", B],
        ["a03", A], ["a04", A], ["a05", A], ["a06", A], ["a07", A], ["a08", A],
      ]);
      expect(rows.filter((r) => r.reason === "like_favourites").map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      // The five past the ten are each listed once, in a group below.
      for (const id of ["a09", "a10", "a11", "a12", "b03"]) {
        expect(groupOf(rows, id), id).toHaveLength(1);
        expect(["coming_out", "recently_added", "fits_room", "genre_change", "waiting_longest"], id).toContain(groupOf(rows, id)[0]);
      }
    });

    it("AC-2: of six favourites with three matches each, the best five are named, two books each", async () => {
      // Best rank, then latest year: f3 before f2 (both #2), f6 last.
      const FAVS = [["f1", 2024, 1], ["f3", 2026, 2], ["f2", 2025, 2], ["f4", 2026, 4], ["f5", 2023, 5], ["f6", 2026, 9]] as const;
      for (const [id, year, rank] of FAVS) {
        await favourite(id, `Genre ${id}`, year, rank);
        await toRead(`${id}-`, 3, `Genre ${id}`);
      }
      expect(like(await q.planSuggestions(USER, T, DAY))).toEqual(FAVS.slice(0, 5).flatMap(([id, year, rank]) =>
        ["01", "02"].map((n) => [`${id}-${n}`, `Like Title ${id}, #${rank} in ${year}`])));
    });

    it("AC-2: with nine taken, the next favourite's turn of two is cut at the tenth, and its other book falls below", async () => {
      for (let i = 1; i <= 6; i++) {
        await favourite(`f${i}`, `Genre f${i}`, 2026, i);
        await toRead(`f${i}-`, i === 1 ? 1 : 2, `Genre f${i}`);
      }
      const rows = await q.planSuggestions(USER, T, DAY);
      expect(like(rows).map(([id]) => id)).toEqual(
        ["f1-01", "f2-01", "f2-02", "f3-01", "f3-02", "f4-01", "f4-02", "f5-01", "f5-02", "f6-01"]);
      expect(groupOf(rows, "f6-02")).toHaveLength(1);
      expect(groupOf(rows, "f6-02")).not.toContain("like_favourites");
    });

    it("AC-3: a book like both A and B is listed once, and B still gets two rows", async () => {
      await favourite("fa", "Fantasy", 2026, 1);
      await favourite("fb", "Horror", 2025, 3);
      // By title the shared book is A's last and B's first, so A's turn leaves it and B's takes it.
      await one("aa", "Fantasy", "Horror");
      await toRead("a", 3, "Fantasy");
      await toRead("b", 2, "Horror");
      const rows = await q.planSuggestions(USER, T, DAY);
      const [A, B] = ["Like Title fa, #1 in 2026", "Like Title fb, #3 in 2025"];
      expect(like(rows)).toEqual([["a01", A], ["a02", A], ["aa", B], ["b01", B], ["a03", A], ["b02", B]]);
      expect(rows.filter((r) => r.id === "aa")).toHaveLength(1);

      // Titled to lead both lists, it is taken in A's turn, and B's goes on to its next two.
      await sql`UPDATE books SET title = 'A first' WHERE id = 'aa'`;
      expect(like(await q.planSuggestions(USER, T, DAY)))
        .toEqual([["aa", A], ["a01", A], ["b01", B], ["b02", B], ["a02", A], ["a03", A]]);
    });

    it("AC-3: every match of B's also like A: B's turn takes the two A's left", async () => {
      await favourite("fa", "Fantasy", 2026, 1);
      await favourite("fb", "Horror", 2025, 3);
      await toRead("s", 5, "Fantasy", "Horror");
      const [A, B] = ["Like Title fa, #1 in 2026", "Like Title fb, #3 in 2025"];
      expect(like(await q.planSuggestions(USER, T, DAY)))
        .toEqual([["s01", A], ["s02", A], ["s03", B], ["s04", B], ["s05", A]]);
    });

    it("AC-4: one favourite with twelve matches fills all ten rows", async () => {
      await favourite("fa", "Fantasy", 2026, 1);
      await toRead("a", 12, "Fantasy");
      const rows = like(await q.planSuggestions(USER, T, DAY));
      expect(rows.map(([id]) => id)).toEqual(["a01", "a02", "a03", "a04", "a05", "a06", "a07", "a08", "a09", "a10"]);
      expect(new Set(rows.map(([, detail]) => detail))).toEqual(new Set(["Like Title fa, #1 in 2026"]));
    });

    it("AC-5: two favourites of one rank, year and title take their turns by id, the same on every call", async () => {
      await favourite("fz", "Fantasy", 2026, 1);
      await favourite("fy", "Horror", 2026, 1);
      await sql`UPDATE books SET title = 'Twin' WHERE id IN ('fy', 'fz')`;
      await toRead("a", 3, "Fantasy");
      await toRead("b", 3, "Horror");
      const first = like(await q.planSuggestions(USER, T, DAY)).map(([id]) => id);
      expect(first).toEqual(["b01", "b02", "a01", "a02", "a03", "b03"]);
      // Rewriting the rows moves them in the table: the order isn't the heap's.
      await sql`UPDATE read_events SET year_rank = year_rank WHERE book_id = 'fy'`;
      await sql`UPDATE books SET title = title WHERE id IN ('fy', 'b01', 'a01')`;
      for (let i = 0; i < 3; i++) {
        expect(like(await q.planSuggestions(USER, T, DAY)).map(([id]) => id)).toEqual(first);
      }
    });

    it("AC-6: a match by the author and one by the genre both count, and a book matching both ways takes one row", async () => {
      // The read is over 3 years before DAY, so From authors you've read doesn't take fx's books first.
      await sql`INSERT INTO authors (id, name) VALUES ('fx', 'Favoured')`;
      await book("fa", { author: "fx", genre: "Fantasy" }); await ranked("fa", "2024-02-01", 1);
      await favourite("fb", "Horror", 2025, 3);
      await book("a-author", { author: "fx" }); await status("a-author", "to_read");
      await one("a-genre", "Fantasy");
      await book("a-both", { author: "fx", genre: "Fantasy" }); await status("a-both", "to_read");
      await toRead("b", 1, "Horror");
      const A = "Like Title fa, #1 in 2024";
      expect(like(await q.planSuggestions(USER, T, DAY)))
        .toEqual([["a-author", A], ["a-both", A], ["b01", "Like Title fb, #3 in 2025"], ["a-genre", A]]);
    });

    it("a favourite ranked in two years takes one turn, naming its best", async () => {
      await favourite("fa", "Fantasy", 2024, 1);
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank)
        VALUES (${USER}, 'fa', '2026-02-01', 'exact', 2)`;
      await favourite("fb", "Horror", 2025, 3);
      await toRead("a", 4, "Fantasy");
      await toRead("b", 2, "Horror");
      const [A, B] = ["Like Title fa, #1 in 2024", "Like Title fb, #3 in 2025"];
      expect(like(await q.planSuggestions(USER, T, DAY)))
        .toEqual([["a01", A], ["a02", A], ["b01", B], ["b02", B], ["a03", A], ["a04", A]]);
    });

    it("only books no earlier group took and no series holds take a turn", async () => {
      await favourite("fa", "Fantasy", 2026, 1);
      await favourite("fb", "Horror", 2025, 3);
      await toRead("a", 4, "Fantasy");
      await copy("a01", "physical");
      await series("h", 2, null);
      await status("h-1", "to_read"); await status("h-2", "to_read");
      await sql`INSERT INTO book_genres (book_id, genre) VALUES ('h-2', 'Horror')`;
      await toRead("i", 2, "Horror");
      const rows = await q.planSuggestions(USER, T, DAY);
      expect(groupOf(rows, "a01")).toEqual(["owned_unread"]);
      expect(rows.map((r) => r.id)).not.toContain("h-2");
      expect(like(rows).map(([id]) => id)).toEqual(["a02", "a03", "i01", "i02", "a04"]);
    });
  });

  it("AC-4: with 5.58's Short filter, each new group holds only short books", async () => {
    await check();
    // A quarter with almost no room, so Fits the room left takes none of them first.
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute) VALUES (${USER}, 1, 1)`;
    // A long and a short book in each of the four groups.
    await sql`UPDATE books SET word_count = 60000, word_count_source = 'stated' WHERE id IN ('s-2', 'own-p', 'w-old', 'hor')`;
    await series("l", 3, null);
    await read("l-1"); await byReadAuthor("l-1");
    await status("l-2", "to_read"); await release("l-3", "2027-06-01");
    await book("own-l", { words: 200_000 }); await status("own-l", "to_read"); await copy("own-l", "audio");
    await book("hor-l", { genre: "Horror", words: 200_000 }); await status("hor-l", "to_read");
    await sql`UPDATE books SET word_count = 200000, word_count_source = 'stated' WHERE id IN ('l-2', 'w-new')`;
    const all = (await views()).byReason;
    for (const reason of NEW) expect(all.filter((r) => r.reason === reason).length, reason).toBeGreaterThan(1);
    const { byReason } = await views({ ...NO_FILTERS, length: "short" });
    for (const reason of NEW) {
      const group = byReason.filter((r) => r.reason === reason);
      expect(group.length, reason).toBeGreaterThan(0);
      expect(group.every((r) => r.words !== null && r.words < 80_000), reason).toBe(true);
    }
  });

  it("AC-5: the nine groups' rows and order are unchanged for a fixture with nothing in the four new ones", async () => {
    await checkFixture();
    await book("rel"); await status("rel", "to_read");
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('rel', '2027-05-04')`;
    await book("new"); await status("new", "to_read");
    await sql`UPDATE books SET added_at = '2026-11-03T15:00:00Z' WHERE id = 'new'`;
    await book("fit", { words: 80_000 }); await status("fit", "to_read");
    await book("gen", { genre: "Romance" }); await status("gen", "to_read");
    await book("ar-n", { author: "ar" }); await status("ar-n", "to_read");
    // n-3 fits the room too, so every To read book is in one of the nine.
    await sql`UPDATE books SET word_count = 90000, word_count_source = 'stated' WHERE id = 'n-3'`;
    const rows = await q.planSuggestions(USER, Q2, TODAY);
    expect(rows.filter((r) => !OLD_REASONS.includes(r.reason as never))).toEqual([]);
    expect(rows.map((r) => [r.reason, r.id, r.rank, r.detail, r.unlisted, r.period])).toMatchInlineSnapshot(`
      [
        [
          "next_in_series",
          "s-3",
          1,
          "Next in Series s · you've read 2 of 4",
          false,
          null,
        ],
        [
          "next_in_series",
          "u-3",
          2,
          "Next in Series u · you've read 2 of 3",
          true,
          null,
        ],
        [
          "next_on_shelf",
          "sh-2",
          1,
          "Next on Shelf sh · you've read 1 of 2",
          false,
          null,
        ],
        [
          "from_author",
          "af-1",
          1,
          "More from Followed Author · you've read 0 of 1",
          false,
          null,
        ],
        [
          "from_read_author",
          "ar-n",
          1,
          "You've read 7 by Read Author · last in 2026",
          false,
          null,
        ],
        [
          "on_deck",
          "od",
          1,
          "On deck",
          false,
          "on_deck",
        ],
        [
          "coming_out",
          "rel",
          1,
          "Out May 4, 2027",
          false,
          null,
        ],
        [
          "recently_added",
          "new",
          1,
          "Added Nov 3, 2026",
          false,
          null,
        ],
        [
          "fits_room",
          "n-3",
          1,
          "90k words · fits the 759k left",
          false,
          null,
        ],
        [
          "fits_room",
          "fit",
          2,
          "80k words · fits the 759k left",
          false,
          null,
        ],
        [
          "genre_change",
          "gen",
          1,
          "Romance · none read in 2026",
          false,
          null,
        ],
      ]
    `);
  });
});

const NO_FILTERS = { genre: null, tag: null, length: null, own: null, series: null, slot: null } as const;
