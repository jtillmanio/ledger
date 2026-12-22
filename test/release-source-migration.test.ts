// Task 5.57, part 1 of 3 (TASK-291, D-252), AC-2: 0061 gives releases its source and its last move. Every date stays
// as it was and is marked typed; an undated release has no source. The test database is already at 0061
// (test:db:reset), so this takes the three columns off, then runs 0061, inside one transaction rolled back at the
// end, with every view of etl/views.sql in place. And the loads, which write releases from a two-column CSV.
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TransactionSql } from "postgres";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const UP = readFileSync("drizzle/0061_release_source.sql", "utf8");

class Rollback extends Error {}

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO books (id, title, deleted_at) VALUES ('dated', 'A', NULL), ('undated', 'B', NULL), ('removed', 'C', now())`;
});
afterAll(async () => {
  await sql.end();
});

/** Runs `work` in a transaction that is always rolled back. */
const inside = async (work: (tx: TransactionSql) => Promise<void>) => {
  await expect(sql.begin(async (tx) => { await work(tx); throw new Rollback(); })).rejects.toBeInstanceOf(Rollback);
};

describe("migration 0061 (where a release date came from)", () => {
  it("keeps every date and marks it typed, a removed book's too; an undated one has no source (AC-2)", async () => {
    await inside(async (tx) => {
      await tx`ALTER TABLE releases DROP COLUMN source, DROP COLUMN was_date, DROP COLUMN moved_on`;
      await tx`INSERT INTO releases VALUES ('dated', '2027-05-04'), ('undated', NULL), ('removed', '2026-01-01')`;
      for (const statement of UP.split("--> statement-breakpoint")) await tx.unsafe(statement);
      expect((await tx`SELECT * FROM releases ORDER BY book_id`).map((r) => ({ ...r }))).toEqual([
        { book_id: "dated", release_date: "2027-05-04", source: "hand", was_date: null, moved_on: null },
        { book_id: "removed", release_date: "2026-01-01", source: "hand", was_date: null, moved_on: null },
        { book_id: "undated", release_date: null, source: null, was_date: null, moved_on: null },
      ]);
    });
  });

  it("refuses an unknown source, a source with no date and half a move; the last release's two-column write still works", async () => {
    for (const [values, constraint] of [
      ["'dated', '2027-05-04', 'calibre', NULL, NULL", "releases_source_check"],
      ["'dated', NULL, 'hand', NULL, NULL", "releases_source_check"],
      ["'dated', '2027-05-04', 'hardcover', '2027-03-04', NULL", "releases_moved_check"],
      ["'dated', '2027-05-04', 'hardcover', NULL, '2026-12-22'", "releases_moved_check"],
    ]) {
      await expect(sql.unsafe(`INSERT INTO releases VALUES (${values})`), values).rejects.toMatchObject({ constraint_name: constraint });
    }
    await inside(async (tx) => {
      await tx`INSERT INTO releases (book_id, release_date) VALUES ('dated', '2027-05-04')`;
      await tx`INSERT INTO releases VALUES ('undated', '2027-06-01', 'hardcover', '2027-05-04', '2026-12-22')`;
    });
  });

  it("both loads name the CSV's two columns, then mark its dates typed", () => {
    for (const file of ["etl/load.ps1", "etl/load.sh"]) {
      expect(readFileSync(file, "utf8").replace(/\r/g, ""), file).toMatch(
        /copy releases\(book_id,release_date\) FROM '[^']+releases\.csv' CSV HEADER\nUPDATE releases SET source = 'hand' WHERE release_date IS NOT NULL;\n/);
    }
  });
});
