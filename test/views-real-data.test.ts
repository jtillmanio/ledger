// etl/test_views.sql on a database that already holds a real ledger. CI runs it on an empty one;
// the nightly backup (backup.yml, D-30) runs it on a restored dump of production, and uploads
// nothing when it fails. From 2026-12-10 it did, every night: subseries_follows has no user_id
// (D-91), so two real Discworld follows were rows of its fixture reader zz-fn. Everything a real
// ledger may hold and a fixture reader can see goes in `realLedger`, above all a row in each book
// table with no user_id; the second half proves the file still fails when a view is wrong.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testSql, truncateAll } from "./db";

const sql = testSql();
const OWNER = "real-reader";

// As scripts/sql.mjs runs it: psql's own commands (\echo) dropped.
const viewTests = readFileSync("etl/test_views.sql", "utf8")
  .split(/\r?\n/).filter((l) => !l.startsWith("\\")).join("\n");

/** Run the file; null when every assertion passed, else the first failure. Always rolled back. */
async function run(text = viewTests): Promise<string | null> {
  try {
    await sql.unsafe(text).simple();
    return null;
  } catch (e) {
    return (e as Error).message;
  } finally {
    await sql.unsafe("ROLLBACK");
  }
}

/** The last line of follow_next's fixture: complete, and nothing has read it yet. */
const FIXTURE_DONE = "INSERT INTO shelf_follows (shelf_id, state) VALUES ('zz-fn-sh', 'reading');\n";

/** The file with `change` run once follow_next's fixture is in. */
function afterFixture(change: string) {
  const parts = viewTests.split(FIXTURE_DONE);
  if (parts.length !== 2) throw new Error("follow_next's fixture no longer ends as FIXTURE_DONE says");
  return parts[0] + FIXTURE_DONE + change + "\n" + parts[1];
}

async function realLedger() {
  await sql`INSERT INTO users (id, name) VALUES (${OWNER}, 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('terry-pratchett', 'Terry Pratchett'), ('real-author', 'Real Author')`;
  await sql`INSERT INTO book_universes (id, name) VALUES ('real-verse', 'Real Verse')`;
  await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES
    ('discworld', 'Discworld', 'terry-pratchett', 41), ('real-series', 'Real Series', 'real-author', 3)`;
  // The two follows production held when the backup first failed.
  await sql`INSERT INTO book_subseries (id, name, series_id) VALUES
    ('discworld-rincewind', 'Rincewind', 'discworld'),
    ('discworld-the-witches-of-lancre', 'The Witches of Lancre', 'discworld')`;
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, subseries_id, subseries_position,
                               published_year, word_count, word_count_source) VALUES
    ('the-color-of-magic', 'The Color of Magic', 'terry-pratchett', 'discworld', 1, 'discworld-rincewind', 1, 1983, 65000, 'stated'),
    ('the-light-fantastic', 'The Light Fantastic', 'terry-pratchett', 'discworld', 2, 'discworld-rincewind', 2, 1986, 64000, 'stated'),
    ('equal-rites', 'Equal Rites', 'terry-pratchett', 'discworld', 3, 'discworld-the-witches-of-lancre', 1, 1987, 69000, 'stated'),
    ('wyrd-sisters', 'Wyrd Sisters', 'terry-pratchett', 'discworld', 6, 'discworld-the-witches-of-lancre', 2, 1988, 86000, 'stated')`;
  await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES
    ('discworld-rincewind', 'reading'), ('discworld-the-witches-of-lancre', 'reading')`;
  // A series with its next book on Coming out, inside plan_sheet's catch-up window for the file's
  // 2027-Q2: releases has no user_id either, so its unread books catch up for every reader.
  await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position) VALUES
    ('real-one', 'Real One', 'real-author', 'real-series', 1, 'real-verse', 1),
    ('real-two', 'Real Two', 'real-author', 'real-series', 2, 'real-verse', 2),
    ('real-three', 'Real Three', 'real-author', 'real-series', 3, 'real-verse', 3)`;
  await sql`INSERT INTO books (id, title, author_id) VALUES ('real-alone', 'Real Alone', 'real-author')`;
  await sql`INSERT INTO releases (book_id, release_date, source) VALUES ('real-three', '2027-05-04', 'hardcover')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES
    (${OWNER}, 'the-color-of-magic', 'read', '2026-12-09', 'exact')`;
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank) VALUES
    (${OWNER}, 'the-color-of-magic', '2026-12-09', 'exact', 1)`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
    (${OWNER}, 'the-light-fantastic', 'to_read'), (${OWNER}, 'equal-rites', 'to_read'), (${OWNER}, 'real-one', 'to_read'),
    (${OWNER}, 'real-alone', 'to_read')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
    (${OWNER}, 'the-light-fantastic', '2027-Q2', 1), (${OWNER}, 'equal-rites', 'on_deck', 1)`;
  await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES
    (${OWNER}, 'discworld', 'reading'), (${OWNER}, 'real-series', 'reading')`;
  await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${OWNER}, 'terry-pratchett', 'reading')`;
  await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${OWNER}, 'real-verse', 'reading')`;
  await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('real-shelf', 'Real Shelf', ${OWNER}, 'books')`;
  await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES ('real-shelf', 'real-one', 1)`;
  await sql`INSERT INTO shelf_follows (shelf_id, state) VALUES ('real-shelf', 'reading')`;
  await sql`INSERT INTO book_copies (book_id, format, state) VALUES ('real-one', 'physical', 'own')`;
  await sql`INSERT INTO listen_queue (book_id, position) VALUES ('real-two', 1)`;
  await sql`INSERT INTO series_reviewed (series_id, decision, reviewed_on) VALUES ('discworld', 'skip', '2026-12-01')`;
  await sql`INSERT INTO book_genres (book_id, genre) VALUES ('real-one', 'Fantasy.Epic Fantasy')`;
}

async function clear() {
  await truncateAll(sql);
  // truncateAll names neither of these, and nothing it names references them.
  await sql`TRUNCATE book_universes, book_subseries CASCADE`;
}

beforeAll(async () => {
  await clear();
  await realLedger();
});

afterAll(async () => {
  await clear();
  await sql.end();
});

// Each of these runs the whole file. CI has taken 4.9 s over one, and past vitest's 5 s the statement goes on running
// and fails the tests after it (main's run for #561).
const WHOLE_FILE = { timeout: 30_000 };

describe("etl/test_views.sql on a ledger with real rows in it", WHOLE_FILE, () => {
  it("the real rows reach the fixture reader, as a restored dump's do", async () => {
    // Without this the test below could pass on data no fixture reader sees.
    await sql.unsafe("BEGIN");
    try {
      await sql`INSERT INTO users (id, name) VALUES ('zz-probe', 'Zz Probe')`;
      const next = await sql`SELECT entity_id FROM follow_next WHERE user_id = 'zz-probe' ORDER BY entity_id`;
      expect(next.map((r) => r.entity_id)).toEqual(["discworld-rincewind", "discworld-the-witches-of-lancre"]);
      const sheet = await sql`SELECT reason, book_id FROM plan_suggestions('zz-probe', '2027-Q2', 0, '2026-11-10')
        ORDER BY reason, book_id`;
      // real-two waits on real-one, and equal-rites on the first Discworld book.
      expect(sheet.map((r) => `${r.reason}:${r.book_id}`))
        .toEqual(["catch_up:real-one", "next_in_series:the-color-of-magic"]);
    } finally {
      await sql.unsafe("ROLLBACK");
    }
  });

  it("passes", async () => {
    expect(await run()).toBeNull();
  });

  it("leaves nothing behind", async () => {
    expect((await sql`SELECT id FROM users`).map((r) => r.id)).toEqual([OWNER]);
    expect((await sql`SELECT count(*)::int AS n FROM subseries_follows`)[0].n).toBe(2);
  });
});

describe("it still fails, real rows or not, when", WHOLE_FILE, () => {
  it.each([
    ["a fixture follow's next book is wrong",
      "UPDATE book_status SET status = 'read' WHERE book_id = 'zz-fn-s3';", "follow_next wrong"],
    ["a fixture subseries drops out",
      "UPDATE subseries_follows SET state = 'tracking' WHERE subseries_id = 'zz-fn-ss';", "follow_next wrong"],
    ["an earlier fixture's subseries, set off, comes back",
      "UPDATE subseries_follows SET state = 'reading' WHERE subseries_id = 'zz-ss-era';", "follow_next wrong"],
    // These follows have a user: another reader's row under zz-fn is a broken join, not real data.
    ["a real series shows as the fixture reader's own follow",
      "INSERT INTO series_follows (user_id, series_id, state) VALUES ('zz-fn', 'real-series', 'reading');", "follow_next wrong"],
    ["a real book is on the fixture reader's list",
      "INSERT INTO book_status (user_id, book_id, status) VALUES ('zz-fn', 'real-alone', 'to_read');", "plan_suggestions wrong"],
  ])("%s", async (_what, change, message) => {
    expect(await run(afterFixture(change))).toContain(message);
  });
});
