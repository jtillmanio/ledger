// Task 0.3's check: every column the migration adds exists with its type, and
// the value CHECKs refuse what a typo would otherwise store (D-27). Run against
// a database built by `drizzle-kit migrate` (test:db:reset), so this also proves
// the hand-edited migration 0005 applies.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const USER = "test-user";

/** Postgres SQLSTATE of whatever `run` throws, or "ok". */
async function sqlstate(run: () => Promise<unknown>) {
  try {
    await run();
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
}
const CHECK = "23514";
const FK = "23503";
const UNIQUE = "23505";
const NOT_NULL = "23502";

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  await sql.end();
});

describe("columns", () => {
  const expected: [string, string, string, "YES" | "NO"][] = [
    ["runs", "deleted_at", "timestamp with time zone", "YES"],
    ["issues", "deleted_at", "timestamp with time zone", "YES"],
    ["run_issues", "deleted_at", "timestamp with time zone", "YES"],
    ["run_issues", "era_id", "integer", "YES"],
    ["books", "deleted_at", "timestamp with time zone", "YES"],
    ["books", "word_count_source", "text", "YES"],
    ["books", "page_count", "integer", "YES"],
    ["books", "cover_url", "text", "YES"],
    ["books", "hardcover_id", "integer", "YES"],
    ["book_status", "notes", "text", "YES"],
    ["reading_settings", "user_id", "text", "NO"],
    ["reading_settings", "minutes_per_day", "integer", "NO"],
    ["reading_settings", "words_per_minute", "integer", "NO"],
    ["reading_settings", "words_per_page", "integer", "NO"],
    ["reading_settings", "theme", "text", "NO"],
    ["reading_settings", "show_covers", "boolean", "NO"],
    ["eras", "id", "integer", "NO"],
    ["eras", "run_id", "text", "NO"],
    ["eras", "ordinal", "integer", "NO"],
    ["eras", "name", "text", "NO"],
    ["volume_rules", "id", "integer", "NO"],
    ["volume_rules", "series", "text", "NO"],
    ["volume_rules", "run_id", "text", "YES"],
    ["volume_rules", "issue_from", "integer", "YES"],
    ["volume_rules", "issue_to", "integer", "YES"],
    ["volume_rules", "year", "integer", "NO"],
    ["shelves", "id", "text", "NO"],
    ["shelves", "name", "text", "NO"],
    ["shelves", "user_id", "text", "NO"],
    ["shelves", "kind", "text", "NO"],
    ["shelf_books", "shelf_id", "text", "NO"],
    ["shelf_books", "book_id", "text", "NO"],
    ["shelf_books", "ordinal", "integer", "NO"],
    // Task 1.18b (D-90, D-91): Calibre's groupings, page count and id.
    ["books", "calibre_id", "integer", "YES"],
    ["books", "universe_position", "real", "YES"],
    ["books", "subseries_id", "text", "YES"],
    ["books", "subseries_position", "real", "YES"],
    ["book_subseries", "id", "text", "NO"],
    ["book_subseries", "name", "text", "NO"],
    ["book_subseries", "series_id", "text", "NO"],
    // Task 1.18c (D-90, D-91): Calibre's genres.
    ["book_genres", "book_id", "text", "NO"],
    ["book_genres", "genre", "text", "NO"],
    // Task 3.5, part 1 (TASK-078): the detail sheets' facts, as the owner approved them.
    ["books", "summary", "text", "YES"],
    ["books", "subjects", "ARRAY", "YES"],
    ["issues", "story_arc", "text", "YES"],
    ["issues", "story_arc_source", "text", "YES"],
    ["issues", "store_date", "date", "YES"],
    ["issues", "store_date_source", "text", "YES"],
    // Task 5.1, part 1 (TASK-095): a shelf's context, as the owner approved it (2026-11-16).
    ["shelves", "description", "text", "YES"],
    ["shelf_books", "note", "text", "YES"],
  ];

  it("adds every column with its type and nullability", async () => {
    const rows = await sql<{ table_name: string; column_name: string; data_type: string; is_nullable: string }[]>`
      SELECT table_name, column_name, data_type, is_nullable
      FROM information_schema.columns WHERE table_schema = 'public'`;
    const actual = new Map(rows.map((r) => [`${r.table_name}.${r.column_name}`, [r.data_type, r.is_nullable]]));
    for (const [table, column, type, nullable] of expected) {
      expect(actual.get(`${table}.${column}`), `${table}.${column}`).toEqual([type, nullable]);
    }
  });

  // R3-04: no polymorphic shelf_items, ever (data model 2.5e). shelf_titles waited for titles, which
  // task 8.1 (TASK-182) added: it holds a real foreign key to each side, as shelf_books does.
  it("has no shelf_items, and shelf_titles only with titles to point at (R3-04, task 8.1)", async () => {
    const tables = await sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('shelf_titles', 'shelf_items')`;
    expect(tables.map((r) => r.table_name)).toEqual(["shelf_titles"]);
    const refs = await sql`
      SELECT confrelid::regclass::text AS target FROM pg_constraint
      WHERE contype = 'f' AND conrelid = 'shelf_titles'::regclass ORDER BY 1`;
    expect(refs.map((r) => r.target)).toEqual(["shelves", "titles"]);
  });
});

describe("value CHECKs (D-27)", () => {
  beforeEach(async () => {
    await sql`INSERT INTO runs (id, title) VALUES ('a', 'A'), ('b', 'B')`;
  });

  it("refuses a prereq of type Hard", async () => {
    expect(await sqlstate(() => sql`INSERT INTO prereqs VALUES ('b', 'a', 'Hard')`)).toBe(CHECK);
    expect(await sqlstate(() => sql`INSERT INTO prereqs VALUES ('b', 'a', 'hard')`)).toBe("ok");
  });

  it("refuses a run of tier 7", async () => {
    expect(await sqlstate(() => sql`INSERT INTO runs (id, title, tier) VALUES ('t7', 'T', 7)`)).toBe(CHECK);
    expect(await sqlstate(() => sql`INSERT INTO runs (id, title, tier) VALUES ('t5', 'T', 5)`)).toBe("ok");
  });

  it("refuses an event verdict of skip", async () => {
    expect(await sqlstate(() => sql`INSERT INTO events (id, name, verdict) VALUES ('e1', 'E', 'skip')`)).toBe(CHECK);
    expect(await sqlstate(() => sql`INSERT INTO events (id, name, verdict) VALUES ('e2', 'E', 'read-it')`)).toBe("ok");
    expect(await sqlstate(() => sql`INSERT INTO events (id, name) VALUES ('e3', 'E')`)).toBe("ok");
  });
});

describe("books.word_count_source", () => {
  it("is null exactly when the count is", async () => {
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, word_count_source) VALUES ('x', 'X', 'stated')`)).toBe(CHECK);
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, word_count) VALUES ('y', 'Y', 1000)`)).toBe(CHECK);
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, word_count, word_count_source) VALUES ('z', 'Z', 1000, 'guessed')`)).toBe(CHECK);
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, word_count, word_count_source) VALUES ('ok', 'OK', 1000, 'estimated')`)).toBe("ok");
    expect(await sqlstate(() => sql`INSERT INTO books (id, title) VALUES ('bare', 'Bare')`)).toBe("ok");
  });
});

describe("task 1.18b: Calibre's id and groupings (D-90)", () => {
  it("adds four books columns and one table, and no user_id (D-91)", async () => {
    const rows = await sql<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('books', 'book_subseries')`;
    const subseries = rows.filter((r) => r.table_name === "book_subseries").map((r) => r.column_name);
    expect(subseries.sort()).toEqual(["id", "name", "series_id"]);
    const books = rows.filter((r) => r.table_name === "books").map((r) => r.column_name);
    expect(books).not.toContain("user_id");
  });

  it("gives one calibre_id to one book, and any number of books none", async () => {
    await sql`INSERT INTO books (id, title, calibre_id) VALUES ('wok', 'The Way of Kings', 42)`;
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, calibre_id) VALUES ('wok2', 'The Way of Kings', 42)`)).toBe(UNIQUE);
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title) VALUES ('a', 'A'), ('b', 'B')`)).toBe("ok");
  });

  it("keeps a subseries inside a real series", async () => {
    await sql`INSERT INTO book_series (id, name) VALUES ('discworld', 'Discworld')`;
    expect(await sqlstate(() => sql`
      INSERT INTO book_subseries (id, name) VALUES ('city-watch', 'City Watch')`)).toBe(NOT_NULL);
    expect(await sqlstate(() => sql`
      INSERT INTO book_subseries (id, name, series_id) VALUES ('city-watch', 'City Watch', 'nope')`)).toBe(FK);
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('city-watch', 'City Watch', 'discworld')`;
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, series_id, subseries_id, subseries_position)
      VALUES ('gg', 'Guards! Guards!', 'discworld', 'city-watch', 1)`)).toBe("ok");
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, subseries_id) VALUES ('x', 'X', 'nope')`)).toBe(FK);
  });
});

describe("task 1.18c: Calibre's genres (D-90)", () => {
  it("is book_id and genre, and no user_id (D-91)", async () => {
    const rows = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'book_genres'`;
    expect(rows.map((r) => r.column_name).sort()).toEqual(["book_id", "genre"]);
  });

  it("holds a genre once per book, for a real book", async () => {
    await sql`INSERT INTO books (id, title) VALUES ('wok', 'The Way of Kings'), ('mb', 'Mistborn')`;
    await sql`INSERT INTO book_genres (book_id, genre) VALUES ('wok', 'Fantasy.Epic Fantasy'), ('wok', 'Classics')`;
    expect(await sqlstate(() => sql`
      INSERT INTO book_genres (book_id, genre) VALUES ('wok', 'Fantasy.Epic Fantasy')`)).toBe(UNIQUE);
    expect(await sqlstate(() => sql`
      INSERT INTO book_genres (book_id, genre) VALUES ('mb', 'Fantasy.Epic Fantasy')`)).toBe("ok");
    expect(await sqlstate(() => sql`
      INSERT INTO book_genres (book_id, genre) VALUES ('nope', 'Fantasy')`)).toBe(FK);
  });
});

describe("task 3.5: a book's summary and subjects, an issue's story arc and store date (TASK-078)", () => {
  it("keeps subjects as a list of text, with no source column for the books pair", async () => {
    const [col] = await sql<{ udt_name: string }[]>`
      SELECT udt_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'books' AND column_name = 'subjects'`;
    expect(col.udt_name).toBe("_text");
    const sources = await sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'books' AND column_name IN ('summary_source', 'subjects_source')`;
    expect(sources).toHaveLength(0);
    expect(await sqlstate(() => sql`
      INSERT INTO books (id, title, summary, subjects)
      VALUES ('wok', 'The Way of Kings', 'Roshar.', ${["Epic", "Fantasy"]})`)).toBe("ok");
    expect(await sql`SELECT summary, subjects FROM books WHERE id = 'wok'`)
      .toEqual([{ summary: "Roshar.", subjects: ["Epic", "Fantasy"] }]);
  });

  for (const [value, source, literal] of [
    ["story_arc", "story_arc_source", "'Secret Wars'"],
    ["store_date", "store_date_source", "'2008-12-17'"],
  ] as const) {
    it(`pairs ${value} with its provenance, metron or hand`, async () => {
      const ins = (cols: string, vals: string) =>
        sqlstate(() => sql.unsafe(`INSERT INTO issues (id, label, ${cols}) VALUES ('i', 'I #1', ${vals})`));
      expect(await ins(value, literal), "a value with no source").toBe(CHECK);
      expect(await ins(source, "'metron'"), "a source with no value").toBe(CHECK);
      expect(await ins(`${value}, ${source}`, `${literal}, 'guessed'`), "an unknown source").toBe(CHECK);
      expect(await ins(`${value}, ${source}`, `${literal}, 'hand'`)).toBe("ok");
      await sql`DELETE FROM issues`;
      expect(await ins(`${value}, ${source}`, `${literal}, 'metron'`)).toBe("ok");
      await sql`DELETE FROM issues`;
      expect(await ins("cover_date", "NULL"), "neither").toBe("ok");
    });
  }
});

describe("eras", () => {
  beforeEach(async () => {
    await sql`INSERT INTO runs (id, title) VALUES ('a', 'A'), ('b', 'B')`;
    await sql`INSERT INTO issues (id, label) VALUES ('i1', 'I #1'), ('i2', 'I #2')`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('a', 1, 'i1'), ('b', 1, 'i2')`;
  });

  it("numbers each run's eras once", async () => {
    await sql`INSERT INTO eras (run_id, ordinal, name) VALUES ('a', 1, 'One')`;
    expect(await sqlstate(() => sql`INSERT INTO eras (run_id, ordinal, name) VALUES ('a', 1, 'Again')`)).toBe(UNIQUE);
    expect(await sqlstate(() => sql`INSERT INTO eras (run_id, ordinal, name) VALUES ('b', 1, 'Other run')`)).toBe("ok");
    expect(await sqlstate(() => sql`INSERT INTO eras (run_id, ordinal) VALUES ('a', 2)`)).toBe(NOT_NULL);
  });

  it("keeps a placement out of another run's era", async () => {
    const [eraA] = await sql<{ id: number }[]>`
      INSERT INTO eras (run_id, ordinal, name) VALUES ('a', 1, 'One') RETURNING id`;
    expect(await sqlstate(() => sql`
      UPDATE run_issues SET era_id = ${eraA.id} WHERE run_id = 'b'`)).toBe(FK);
    expect(await sqlstate(() => sql`
      UPDATE run_issues SET era_id = ${eraA.id} WHERE run_id = 'a'`)).toBe("ok");
  });

  it("deleting an era clears era_id and keeps the placement", async () => {
    const [era] = await sql<{ id: number }[]>`
      INSERT INTO eras (run_id, ordinal, name) VALUES ('a', 1, 'One') RETURNING id`;
    await sql`UPDATE run_issues SET era_id = ${era.id} WHERE run_id = 'a'`;
    await sql`DELETE FROM eras WHERE id = ${era.id}`;
    const rows = await sql`SELECT run_id, issue_id, era_id FROM run_issues WHERE issue_id = 'i1'`;
    expect(rows).toEqual([{ run_id: "a", issue_id: "i1", era_id: null }]);
  });
});

describe("shelves", () => {
  it("is books or titles and nothing else", async () => {
    expect(await sqlstate(() => sql`
      INSERT INTO shelves (id, name, user_id, kind) VALUES ('c', 'C', ${USER}, 'comics')`)).toBe(CHECK);
    expect(await sqlstate(() => sql`
      INSERT INTO shelves (id, name, kind) VALUES ('n', 'N', 'books')`)).toBe(NOT_NULL);
    expect(await sqlstate(() => sql`
      INSERT INTO shelves (id, name, user_id, kind) VALUES ('cosmere', 'Cosmere', ${USER}, 'books')`)).toBe("ok");
  });

  it("holds books by real foreign key, in order", async () => {
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('cosmere', 'Cosmere', ${USER}, 'books')`;
    await sql`INSERT INTO books (id, title) VALUES ('wok', 'The Way of Kings')`;
    expect(await sqlstate(() => sql`
      INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('cosmere', 'nope', 1)`)).toBe(FK);
    expect(await sqlstate(() => sql`
      INSERT INTO shelf_books (shelf_id, book_id) VALUES ('cosmere', 'wok')`)).toBe(NOT_NULL);
    expect(await sqlstate(() => sql`
      INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('cosmere', 'wok', 1)`)).toBe("ok");
  });
});

describe("reading_settings", () => {
  it("defaults every input and refuses an unknown theme; plan_granularity is gone (task 1.7)", async () => {
    await sql`INSERT INTO reading_settings (user_id) VALUES (${USER})`;
    const [row] = await sql`SELECT * FROM reading_settings WHERE user_id = ${USER}`;
    expect(row).toEqual({
      user_id: USER, minutes_per_day: 45, words_per_minute: 185, words_per_page: 275,
      theme: "system", show_covers: true,
      // Task 5.15 (TASK-110, D-105): the parked review comes due quarterly until you choose, and has not happened yet.
      parked_review: "quarterly", parked_reviewed_on: null,
      // Task 5.34 (TASK-209, D-210): the next quarter opens two weeks before it starts.
      plan_opens_weeks: 2,
      // Task 5.38 (TASK-219, D-220): *From authors you've read* looks three years back.
      suggest_author_years: 3,
      // Task 5.38c (TASK-225, D-220): the planning sheet opens on Recommended.
      plan_view: "recommended",
    });
    expect(await sqlstate(() => sql`
      UPDATE reading_settings SET theme = 'sepia' WHERE user_id = ${USER}`)).toBe(CHECK);
  });

  it("goes with its user", async () => {
    await sql`INSERT INTO reading_settings (user_id) VALUES (${USER})`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('s', 'S', ${USER}, 'books')`;
    await sql`DELETE FROM users WHERE id = ${USER}`;
    expect(await sql`SELECT 1 FROM reading_settings`).toHaveLength(0);
    expect(await sql`SELECT 1 FROM shelves`).toHaveLength(0);
  });
});
