// Task 5.33, part 1 of 2 (TASK-207, D-210 amending D-37), CLAUDE.md "migrations that drop or retype a
// column ship a down file": 0040 changes no column, but it changes reading_plan_ordinal_check and numbers
// the books already On deck, so it ships one and runs up → down → up asserting the rows (AC-2). Going up,
// On deck is numbered 1…N per user by series name (no series last), series position (none last), title,
// then id, the order Status → Up next listed it (owner, the plan gate); every other row keeps its values.
// After it an on_deck or quarter row with no ordinal, and a bare-year row with one, are refused. Going
// down, On deck's ordinals are cleared and the old CHECK (an ordinal only on a quarter) is back. The test
// database is already at 0040 (test:db:reset), so this runs the down file, then 0040, then both again,
// inside one transaction rolled back at the end.
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import type { TransactionSql } from "postgres";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const USER = "test-user";
const OTHER = "other-user";
const CHECK = "23514";
const UP = readFileSync("drizzle/0040_on_deck_rank.sql", "utf8");
const DOWN = readFileSync("drizzle/down/0040_on_deck_rank.sql", "utf8");

afterAll(async () => {
  await sql.end();
});

class Rollback extends Error {}

async function up(tx: TransactionSql) {
  for (const statement of UP.split("--> statement-breakpoint")) await tx.unsafe(statement);
}

/** The CHECK as Postgres holds it. */
async function definition(tx: TransactionSql) {
  const [r] = await tx`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'reading_plan_ordinal_check'`;
  return r.def as string;
}

/** Every plan row, as `user:period:book@ordinal`, in a stable order. */
async function rows(tx: TransactionSql) {
  return (await tx<{ r: string }[]>`
    SELECT user_id || ':' || period || ':' || book_id || '@' || COALESCE(ordinal::text, '-') AS r
    FROM reading_plan ORDER BY user_id, period, ordinal NULLS LAST, book_id`).map((x) => x.r);
}

/** The Postgres error code a statement fails with, inside a savepoint so the transaction goes on. */
async function code(tx: TransactionSql, statement: (sp: TransactionSql) => Promise<unknown>) {
  try {
    await tx.savepoint((sp) => statement(sp));
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "ok";
}

/** What each CHECK should refuse and allow. */
async function refusals(tx: TransactionSql) {
  const insert = (period: string, ordinal: number | null) => (sp: TransactionSql) =>
    sp`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'spare', ${period}, ${ordinal})`;
  return {
    deckNull: await code(tx, insert("on_deck", null)),
    deckOrdinal: await code(tx, insert("on_deck", 9)),
    quarterNull: await code(tx, insert("2027-Q2", null)),
    yearOrdinal: await code(tx, insert("2027", 1)),
  };
}

// As the old code left them: On deck with no ordinals (series A #2, series A #1, a book with no series, a
// book in series B, one soft-deleted), a quarter at 1-2 and a bare year; another user's On deck numbers alone.
const BEFORE = [
  `${OTHER}:on_deck:o-solo@-`,
  `${USER}:2027:yr@-`,
  `${USER}:2027-Q1:q1@1`, `${USER}:2027-Q1:q2@2`,
  `${USER}:on_deck:a1@-`, `${USER}:on_deck:a2@-`, `${USER}:on_deck:b1@-`, `${USER}:on_deck:gone@-`, `${USER}:on_deck:none@-`,
];
// series A #1, series A #2, series B (the soft-deleted book is in B at 2), then the book with no series.
const AFTER = [
  `${OTHER}:on_deck:o-solo@1`,
  `${USER}:2027:yr@-`,
  `${USER}:2027-Q1:q1@1`, `${USER}:2027-Q1:q2@2`,
  `${USER}:on_deck:a1@1`, `${USER}:on_deck:a2@2`, `${USER}:on_deck:b1@3`, `${USER}:on_deck:gone@4`, `${USER}:on_deck:none@5`,
];
const NEW_CHECK = "CHECK (((ordinal IS NULL) = (period ~ '^[0-9]{4}$'::text)))";
const OLD_CHECK = "CHECK (((ordinal IS NULL) = (period !~ '-Q'::text)))";

describe("migration 0040 (On deck is ranked)", () => {
  it("numbers On deck in the starting order, refuses an unranked On deck, and goes down and up again (AC-2, AC-1)", async () => {
    await truncateAll(sql);
    await expect(
      sql.begin(async (tx) => {
        await tx`INSERT INTO users (id, name) VALUES (${USER}, 'Test'), (${OTHER}, 'Other')`;
        await tx`INSERT INTO book_series (id, name) VALUES ('sa', 'Series A'), ('sb', 'Series B')`;
        // Titles run against the order wanted, so title alone would put them otherwise.
        await tx`INSERT INTO books (id, title, series_id, series_position, deleted_at) VALUES
                 ('a2', 'Aardvark', 'sa', 2, NULL), ('a1', 'Zebra', 'sa', 1, NULL),
                 ('none', 'Abacus', NULL, NULL, NULL), ('b1', 'Yak', 'sb', 1, NULL), ('gone', 'Ant', 'sb', 2, now()),
                 ('q1', 'Q one', NULL, NULL, NULL), ('q2', 'Q two', NULL, NULL, NULL), ('yr', 'Year', NULL, NULL, NULL),
                 ('o-solo', 'Other one', NULL, NULL, NULL), ('spare', 'Spare', NULL, NULL, NULL)`;

        expect(await definition(tx)).toBe(NEW_CHECK);

        // down: the old CHECK, which takes On deck with no ordinal.
        await tx.unsafe(DOWN).simple();
        expect(await definition(tx)).toBe(OLD_CHECK);
        await tx`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
                 (${USER}, 'a2', 'on_deck', NULL), (${USER}, 'a1', 'on_deck', NULL), (${USER}, 'none', 'on_deck', NULL),
                 (${USER}, 'b1', 'on_deck', NULL), (${USER}, 'gone', 'on_deck', NULL),
                 (${USER}, 'q1', '2027-Q1', 1), (${USER}, 'q2', '2027-Q1', 2), (${USER}, 'yr', '2027', NULL),
                 (${OTHER}, 'o-solo', 'on_deck', NULL)`;
        expect(await rows(tx)).toEqual(BEFORE);
        expect(await refusals(tx)).toEqual({ deckNull: "ok", deckOrdinal: CHECK, quarterNull: CHECK, yearOrdinal: CHECK });
        await tx`DELETE FROM reading_plan WHERE book_id = 'spare'`;

        // up: On deck numbered in the starting order; the quarter and the year untouched.
        await up(tx);
        expect(await definition(tx)).toBe(NEW_CHECK);
        expect(await rows(tx)).toEqual(AFTER);
        expect(await refusals(tx)).toEqual({ deckNull: CHECK, deckOrdinal: "ok", quarterNull: CHECK, yearOrdinal: CHECK });
        await tx`DELETE FROM reading_plan WHERE book_id = 'spare'`;

        // A reorder the new code makes, which the down can't keep.
        await tx`UPDATE reading_plan SET ordinal = 6 - ordinal WHERE user_id = ${USER} AND period = 'on_deck'`;
        // It passed through duplicates, which the deferred UNIQUE rechecks at commit: run those checks now,
        // as a commit would, since ALTER TABLE refuses while they are pending. (The up's own numbering
        // turns NULLs into distinct numbers, so it queues none.)
        await tx`SET CONSTRAINTS reading_plan_quarter_order IMMEDIATE`;

        // down again: On deck's ordinals cleared, every other row as it was.
        await tx.unsafe(DOWN).simple();
        expect(await definition(tx)).toBe(OLD_CHECK);
        expect(await rows(tx)).toEqual(BEFORE);

        // up again: 1…N in the starting order, whatever order was set before the down.
        await up(tx);
        expect(await rows(tx)).toEqual(AFTER);

        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
