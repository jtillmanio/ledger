// Task 5.38b (TASK-224, D-220 amending D-117's *past reads are not backfilled*): migration 0047 follows, once,
// every series, subseries and universe with a live book read (a read_events row, a listen included, or a `read`
// status with no log row: what book_reads counts) and a live book neither read nor DNF (followFinish's test at a
// finish, src/db/follow-writes.ts), and no follow row, as `reading`. A stored `off` or `tracking` stays, and nothing but
// follow rows is written. The test database is already at 0047 (test:db:reset), so each case runs the migration's
// statements again over its own fixtures inside one transaction, rolled back at the end.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import type { TransactionSql } from "postgres";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const USER = "test-user";
const OTHER = "other-user";
const TAG = "0047_follow_started_series";
const UP = readFileSync(`drizzle/${TAG}.sql`, "utf8");

afterAll(async () => {
  await sql.end();
});

class Rollback extends Error {}

/** Run the migration's statements, answering how many rows they inserted. */
async function backfill(tx: TransactionSql) {
  let inserted = 0;
  for (const statement of UP.split("--> statement-breakpoint")) inserted += (await tx.unsafe(statement)).count;
  return inserted;
}

/** Every follow row the backfill can write, as `kind:user:id=state`, in a stable order. */
async function follows(tx: TransactionSql) {
  return (await tx<{ r: string }[]>`
    SELECT r FROM (
      SELECT 'series:' || user_id || ':' || series_id || '=' || state AS r FROM series_follows
      UNION ALL SELECT 'subseries:-:' || subseries_id || '=' || state FROM subseries_follows
      UNION ALL SELECT 'universe:' || user_id || ':' || universe_id || '=' || state FROM universe_follows
    ) x ORDER BY r`).map((x) => x.r);
}

/** Each table the backfill must not touch, as a row count and a hash of every row. */
async function untouched(tx: TransactionSql) {
  const [r] = await tx`
    SELECT (SELECT count(*)::int FROM book_status) AS status_n,
           (SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) FROM book_status t) AS status_md5,
           (SELECT count(*)::int FROM read_events) AS reads_n,
           (SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) FROM read_events t) AS reads_md5,
           (SELECT count(*)::int FROM reading_plan) AS plan_n,
           (SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) FROM reading_plan t) AS plan_md5,
           (SELECT count(*)::int FROM author_follows) AS authors_n,
           (SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) FROM author_follows t) AS authors_md5,
           (SELECT count(*)::int FROM books) AS books_n`;
  return r;
}

type Book = { series?: string; subseries?: string; universe?: string; position?: number; deleted?: boolean };

/** A book, by id, in what it names. */
async function book(tx: TransactionSql, id: string, b: Book = {}) {
  await tx`INSERT INTO books (id, title, series_id, series_position, subseries_id, subseries_position, universe_id,
                              universe_position, deleted_at)
           VALUES (${id}, ${`Book ${id}`}, ${b.series ?? null}, ${b.series ? b.position ?? null : null},
                   ${b.subseries ?? null}, ${b.subseries ? b.position ?? null : null},
                   ${b.universe ?? null}, ${b.universe ? b.position ?? null : null}, ${b.deleted ? new Date() : null})`;
}

async function status(tx: TransactionSql, user: string, id: string, s: string) {
  await tx`INSERT INTO book_status (user_id, book_id, status) VALUES (${user}, ${id}, ${s})`;
}

/** A finished read in the log: `read` status and its read_events row, as a finish in the app leaves them. */
async function read(tx: TransactionSql, user: string, id: string) {
  await status(tx, user, id, "read");
  await tx`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
           VALUES (${user}, ${id}, '2025-06-01', 'exact')`;
}

async function users(tx: TransactionSql) {
  await tx`INSERT INTO users (id, name) VALUES (${USER}, 'Test'), (${OTHER}, 'Other')`;
}

async function series(tx: TransactionSql, ...ids: string[]) {
  for (const id of ids) await tx`INSERT INTO book_series (id, name) VALUES (${id}, ${`Series ${id}`})`;
}

/** Run `body` in a transaction that is always rolled back. */
async function inRollback(body: (tx: TransactionSql) => Promise<void>) {
  await truncateAll(sql);
  try {
    await sql.begin(async (tx) => {
      await body(tx);
      throw new Rollback();
    });
  } catch (e) {
    if (e instanceof Rollback) return;
    throw e;
  }
  throw new Error("the transaction committed");
}

describe("migration 0047 (the series you've started follow themselves, once)", () => {
  it("follows A, S1 and U and nothing else; B stays off, C tracking; a second run writes nothing; A's book 2 is next in its series (AC-1)", async () => {
    await inRollback(async (tx) => {
      await users(tx);
      await series(tx, "sa", "sb", "sc", "sd", "se");
      // S1 sits in C, which is followed `tracking`, so its series writes nothing of its own.
      await tx`INSERT INTO book_subseries (id, name, series_id) VALUES ('s1', 'Subseries S1', 'sc')`;
      await tx`INSERT INTO book_universes (id, name) VALUES ('u', 'Universe U')`;
      await tx`INSERT INTO series_follows (user_id, series_id, state) VALUES (${USER}, 'sb', 'off'), (${USER}, 'sc', 'tracking')`;

      await book(tx, "a1", { series: "sa", position: 1 }); await book(tx, "a2", { series: "sa", position: 2 });
      await read(tx, USER, "a1"); await status(tx, USER, "a2", "to_read");
      await book(tx, "b1", { series: "sb", position: 1 }); await book(tx, "b2", { series: "sb", position: 2 });
      await read(tx, USER, "b1"); await status(tx, USER, "b2", "to_read");
      await book(tx, "c1", { series: "sc", subseries: "s1", position: 1 }); await book(tx, "c2", { series: "sc", subseries: "s1", position: 2 });
      await read(tx, USER, "c1"); await status(tx, USER, "c2", "to_read");
      await book(tx, "d1", { series: "sd", position: 1 }); await book(tx, "d2", { series: "sd", position: 2 });
      await read(tx, USER, "d1"); await read(tx, USER, "d2");
      await book(tx, "e1", { series: "se", position: 1 }); await book(tx, "e2", { series: "se", position: 2 });
      await status(tx, USER, "e1", "to_read"); await status(tx, USER, "e2", "to_read");
      await book(tx, "u1", { universe: "u", position: 1 }); await book(tx, "u2", { universe: "u", position: 2 });
      await read(tx, USER, "u1"); await status(tx, USER, "u2", "to_read");
      // A plan row, so the plan's untouched rows are more than none.
      await tx`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, 'e1', '2027', NULL)`;

      const before = await untouched(tx);
      expect(await follows(tx)).toEqual([`series:${USER}:sb=off`, `series:${USER}:sc=tracking`]);

      expect(await backfill(tx)).toBe(3);
      const after = await follows(tx);
      expect(after).toEqual([
        `series:${USER}:sa=reading`, `series:${USER}:sb=off`, `series:${USER}:sc=tracking`,
        "subseries:-:s1=reading", `universe:${USER}:u=reading`,
      ]);

      // Again: nothing inserted and every row as it was.
      expect(await backfill(tx)).toBe(0);
      expect(await follows(tx)).toEqual(after);
      expect(await untouched(tx)).toEqual(before);

      const suggested = await tx<{ book_id: string; reason: string }[]>`
        SELECT book_id, reason FROM plan_suggestions(${USER}, '2027', 100000000, '2026-12-09')
        WHERE reason = 'next_in_series' ORDER BY book_id`;
      expect(suggested).toContainEqual({ book_id: "a2", reason: "next_in_series" });
      // B is off, so its book 2 isn't next in anything you follow.
      expect(suggested.map((s) => s.book_id)).not.toContain("b2");
    });
  });

  it("skips a soft-deleted read or unread book and a DNF remainder; follows a listen and a Reading remainder (AC-2)", async () => {
    await inRollback(async (tx) => {
      await users(tx);
      await series(tx, "sg", "sh", "si", "sj", "sk");
      // G: the only read book is soft-deleted.
      await book(tx, "g1", { series: "sg", position: 1, deleted: true }); await book(tx, "g2", { series: "sg", position: 2 });
      await read(tx, USER, "g1"); await status(tx, USER, "g2", "to_read");
      // H: the only unread book is soft-deleted.
      await book(tx, "h1", { series: "sh", position: 1 }); await book(tx, "h2", { series: "sh", position: 2, deleted: true });
      await read(tx, USER, "h1"); await status(tx, USER, "h2", "to_read");
      // I: a listen, its book Listening again, so only the read_events row says it was read.
      await book(tx, "i1", { series: "si", position: 1 }); await book(tx, "i2", { series: "si", position: 2 });
      await status(tx, USER, "i1", "listening");
      await tx`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
               VALUES (${USER}, 'i1', '2025-03-01', 'exact', 'audio')`;
      await status(tx, USER, "i2", "to_read");
      // J: what's left is DNF.
      await book(tx, "j1", { series: "sj", position: 1 }); await book(tx, "j2", { series: "sj", position: 2 });
      await read(tx, USER, "j1"); await status(tx, USER, "j2", "dnf");
      // K: what's left is in hand.
      await book(tx, "k1", { series: "sk", position: 1 }); await book(tx, "k2", { series: "sk", position: 2 });
      await read(tx, USER, "k1"); await status(tx, USER, "k2", "reading");

      await backfill(tx);
      expect(await follows(tx)).toEqual([`series:${USER}:si=reading`, `series:${USER}:sk=reading`]);
    });
  });

  it("follows a series read only through a `read` status with no read_events row (AC-3)", async () => {
    await inRollback(async (tx) => {
      await users(tx);
      await series(tx, "sl");
      await book(tx, "l1", { series: "sl", position: 1 }); await book(tx, "l2", { series: "sl", position: 2 });
      await status(tx, USER, "l1", "read"); await status(tx, USER, "l2", "to_read");
      expect((await tx`SELECT count(*)::int AS n FROM read_events`)[0].n).toBe(0);

      await backfill(tx);
      expect(await follows(tx)).toEqual([`series:${USER}:sl=reading`]);
    });
  });

  it("changes no status, read, plan or author follow row, and keeps every follow row's state; each user gets their own (AC-4)", async () => {
    await inRollback(async (tx) => {
      await users(tx);
      await series(tx, "sa", "sb", "sf", "sr");
      await tx`INSERT INTO authors (id, name) VALUES ('au', 'An Author')`;
      await tx`INSERT INTO author_follows (user_id, author_id, state) VALUES (${USER}, 'au', 'tracking')`;
      await tx`INSERT INTO book_subseries (id, name, series_id) VALUES ('s2', 'Subseries S2', 'sb')`;
      await tx`INSERT INTO book_universes (id, name) VALUES ('u2', 'Universe U2'), ('u3', 'Universe U3')`;
      // Every state there is, on each kind: each stays as it was.
      await tx`INSERT INTO series_follows (user_id, series_id, state) VALUES
               (${USER}, 'sb', 'off'), (${USER}, 'sr', 'reading')`;
      await tx`INSERT INTO subseries_follows (subseries_id, state) VALUES ('s2', 'off')`;
      await tx`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${USER}, 'u2', 'tracking'), (${USER}, 'u3', 'off')`;

      await book(tx, "a1", { series: "sa", position: 1 }); await book(tx, "a2", { series: "sa", position: 2 });
      await read(tx, USER, "a1"); await status(tx, USER, "a2", "to_read");
      await book(tx, "b1", { series: "sb", subseries: "s2", position: 1 }); await book(tx, "b2", { series: "sb", subseries: "s2", position: 2 });
      await read(tx, USER, "b1");
      await book(tx, "r1", { series: "sr", position: 1, universe: "u2" }); await book(tx, "r2", { series: "sr", position: 2, universe: "u2" });
      await read(tx, USER, "r1"); await status(tx, USER, "r2", "to_read");
      await book(tx, "v1", { universe: "u3", position: 1 }); await book(tx, "v2", { universe: "u3", position: 2 });
      await read(tx, USER, "v1");
      // F: only the other user has read in it; they get their own row, and you none.
      await book(tx, "f1", { series: "sf", position: 1 }); await book(tx, "f2", { series: "sf", position: 2 });
      await read(tx, OTHER, "f1");
      await tx`INSERT INTO author_follows (user_id, author_id, state) VALUES (${OTHER}, 'au', 'reading')`;
      await tx`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
               (${USER}, 'a2', 'on_deck', 1), (${USER}, 'r2', '2027-Q1', 1)`;

      const before = await untouched(tx);
      expect(before).toMatchObject({ status_n: 7, reads_n: 5, plan_n: 2, authors_n: 2 });
      const existing = await follows(tx);

      await backfill(tx);
      const after = await follows(tx);
      expect(await untouched(tx)).toEqual(before);
      for (const row of existing) expect(after).toContain(row);
      expect(after).toEqual([
        `series:${OTHER}:sf=reading`, `series:${USER}:sa=reading`, `series:${USER}:sb=off`, `series:${USER}:sr=reading`,
        "subseries:-:s2=off",
        `universe:${USER}:u2=tracking`, `universe:${USER}:u3=off`,
      ]);
    });
  });

  it("writes nothing on an empty database, is recorded as applied, and a second migrate applies nothing (AC-5)", { timeout: 60_000 }, async () => {
    await inRollback(async (tx) => {
      expect(await backfill(tx)).toBe(0);
      expect(await follows(tx)).toEqual([]);
    });

    // test:db:reset applied it through drizzle-kit migrate: its row carries the file's hash and the journal's time.
    const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")).entries as { tag: string; when: number }[];
    const entry = journal.find((e) => e.tag === TAG);
    expect(entry).toBeDefined();
    const hash = createHash("sha256").update(UP).digest("hex");
    const applied = await sql<{ created_at: string }[]>`SELECT created_at FROM drizzle.__drizzle_migrations WHERE hash = ${hash}`;
    expect(applied.map((r) => Number(r.created_at))).toEqual([entry!.when]);

    // A second migrate on the TEST database adds no row and writes no follow.
    const count = async () => (await sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`)[0].n as number;
    const rows = await count();
    const r = spawnSync(process.execPath, ["node_modules/drizzle-kit/bin.cjs", "migrate"], {
      env: { ...process.env, DATABASE_URL: requireTestUrl() }, encoding: "utf8",
    });
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(await count()).toBe(rows);
    expect(await sql.begin((tx) => follows(tx))).toEqual([]);
  });
});
