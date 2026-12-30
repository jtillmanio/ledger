// Task 5.53, part 2 of 4 (TASK-279, D-249, D-255), CLAUDE.md "migrations that drop or retype a column ship a down
// file": 0057 replaces owned_copies with book_copies, so it runs up → down → up asserting the rows (AC-1, AC-2).
// Going up, every owned format becomes an unnamed `own` copy. Going down, a book keeps each format it has an `own`
// copy of, once; the second copy, the names, the wanted copies and the reads' links have no home there and go, and
// the reads stay. The Library's four Owned filters list the same books throughout: listBooks runs inside the
// transaction here (src/db's `sql` is pointed at it), and the state before the migration is read as the old code
// did. The test database is already at 0057 (test:db:reset), so this runs the down file, then 0057, then both
// again, inside one transaction rolled back at the end.
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { TransactionSql } from "postgres";
import { testSql, truncateAll } from "./db";

const at = vi.hoisted(() => ({ tx: null as unknown }));
vi.mock("../src/db/index", () => ({
  // The tagged template and its helpers (`sql.unsafe`), on whatever transaction the test holds.
  sql: new Proxy(function () {}, {
    apply: (_t, _self, args) => (at.tx as (...a: unknown[]) => unknown)(...args),
    get: (_t, key) => (at.tx as Record<PropertyKey, unknown>)[key],
  }),
}));

const { listBooks } = await import("../src/db/library-queries");

const sql = testSql();
const USER = "test-user";
const UP = readFileSync("drizzle/0057_book_copies.sql", "utf8");
const DOWN = readFileSync("drizzle/down/0057_book_copies.sql", "utf8");

afterAll(async () => {
  await sql.end();
});

class Rollback extends Error {}

async function up(tx: TransactionSql) {
  for (const statement of UP.split("--> statement-breakpoint")) await tx.unsafe(statement);
}

async function tables(tx: TransactionSql) {
  const [r] = await tx`SELECT to_regclass('owned_copies')::text AS old, to_regclass('book_copies')::text AS new,
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name = 'read_events' AND column_name = 'copy_id') AS link`;
  return r;
}
const OLD = { old: "owned_copies", new: null, link: 0 };
const NEW = { old: null, new: "book_copies", link: 1 };

const oldRows = async (tx: TransactionSql) =>
  (await tx`SELECT book_id || ':' || format AS r FROM owned_copies ORDER BY 1`).map((x) => x.r);
const newRows = async (tx: TransactionSql) =>
  (await tx`SELECT book_id || ':' || format || ':' || COALESCE(name, '-') || ':' || state AS r FROM book_copies ORDER BY 1`).map((x) => x.r);
const readRows = async (tx: TransactionSql) =>
  [...await tx`SELECT id, book_id, finished_on::text, finished_on_precision, format FROM read_events ORDER BY id`];

/** The four Owned filters' books at 0056, as listBooks read them from owned_copies. */
async function oldFilters(tx: TransactionSql) {
  const ids = async (where: string) => (await tx.unsafe(`SELECT b.id FROM books b WHERE ${where} ORDER BY b.title, b.id`)).map((r) => r.id);
  const has = (f: string) => `EXISTS (SELECT 1 FROM owned_copies oc WHERE oc.book_id = b.id AND oc.format = '${f}')`;
  return {
    physical: await ids(has("physical")), audio: await ids(has("audio")), ebook: await ids("b.calibre_id IS NOT NULL"),
    none: await ids(`NOT ${has("physical")} AND NOT ${has("audio")} AND b.calibre_id IS NULL`),
  };
}

async function newFilters() {
  const ids = async (owned: "physical" | "audio" | "ebook" | "none") =>
    (await listBooks(USER, { owned, sort: "title", dir: "asc" })).map((b) => b.id);
  return { physical: await ids("physical"), audio: await ids("audio"), ebook: await ids("ebook"), none: await ids("none") };
}

const FORMATS = ["both:audio", "both:physical", "ear:audio", "paper:physical"];
const UNNAMED = FORMATS.map((r) => `${r}:-:own`);
const FILTERS = { physical: ["both", "paper"], audio: ["both", "ear"], ebook: ["calibre"], none: ["bare"] };

describe("migration 0057 (your copies have names)", () => {
  it("keeps every format a book had, up → down → up, and the Owned filters with them (AC-1, AC-2)", async () => {
    await truncateAll(sql);
    await expect(
      sql.begin(async (tx) => {
        at.tx = tx;
        await tx`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
        await tx`INSERT INTO books (id, title, calibre_id) VALUES ('paper', 'D', NULL), ('ear', 'C', NULL), ('both', 'A', NULL),
                 ('bare', 'B', NULL), ('calibre', 'E', 5)`;
        await tx`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format) VALUES
                 (${USER}, 'ear', '2026-11-02', 'exact', 'audio'), (${USER}, 'ear', NULL, 'none', 'audio')`;
        const reads = await readRows(tx);

        // Down to the table as it was, and what it held before the migration.
        expect(await tables(tx)).toEqual(NEW);
        await tx.unsafe(DOWN).simple();
        expect(await tables(tx)).toEqual(OLD);
        await tx`INSERT INTO owned_copies (book_id, format) VALUES
                 ('paper', 'physical'), ('ear', 'audio'), ('both', 'physical'), ('both', 'audio')`;
        expect(await oldFilters(tx)).toEqual(FILTERS);

        // up: each format an unnamed copy you own; the reads untouched and naming none.
        await up(tx);
        expect(await tables(tx)).toEqual(NEW);
        expect(await newRows(tx)).toEqual(UNNAMED);
        expect(await newFilters()).toEqual(FILTERS);
        expect(await readRows(tx)).toEqual(reads);

        // What only the new table can hold: a second copy, a name on the only one, a wanted copy, a listen's copy.
        await tx`INSERT INTO book_copies (book_id, format, name, state) VALUES
                 ('ear', 'audio', 'Full cast', 'own'), ('both', 'physical', 'Folio Society', 'own'),
                 ('bare', 'physical', NULL, 'want'), ('paper', 'audio', 'Full cast', 'want')`;
        await tx`UPDATE book_copies SET name = 'Jim Dale' WHERE book_id = 'both' AND format = 'audio'`;
        await tx`UPDATE read_events SET copy_id = (SELECT id FROM book_copies WHERE book_id = 'ear' AND name = 'Full cast')`;
        expect(await newFilters()).toEqual(FILTERS);

        // down: the formats owned, once each; a wanted copy is not one; the reads stay.
        await tx.unsafe(DOWN).simple();
        expect(await tables(tx)).toEqual(OLD);
        expect(await oldRows(tx)).toEqual(FORMATS);
        expect(await oldFilters(tx)).toEqual(FILTERS);
        expect(await readRows(tx)).toEqual(reads);

        // up again: the same formats, unnamed.
        await up(tx);
        expect(await newRows(tx)).toEqual(UNNAMED);
        expect(await newFilters()).toEqual(FILTERS);
        expect(await readRows(tx)).toEqual(reads);

        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });

  it("holds the table to its rules: one name a format whatever its case, no empty name, two formats, two states", async () => {
    await truncateAll(sql);
    await sql`INSERT INTO books (id, title) VALUES ('dune', 'Dune')`;
    await sql`INSERT INTO book_copies (book_id, format, name) VALUES ('dune', 'audio', 'Full cast'), ('dune', 'audio', NULL)`;
    const code = (values: [string, string | null, string]) =>
      sql`INSERT INTO book_copies (book_id, format, name, state) VALUES ('dune', ${values[0]}, ${values[1]}, ${values[2]})`
        .then(() => "ok", (e: { code?: string }) => e.code);
    expect(await code(["audio", "FULL CAST", "own"])).toBe("23505");
    expect(await code(["audio", "full cast", "want"])).toBe("23505");
    expect(await code(["audio", null, "own"])).toBe("23505");
    expect(await code(["audio", "", "own"])).toBe("23514");
    expect(await code(["ebook", "Kindle", "own"])).toBe("23514");
    expect(await code(["audio", "Jim Dale", "lent"])).toBe("23514");
    expect(await code(["physical", "Full cast", "want"])).toBe("ok");
  });
});
