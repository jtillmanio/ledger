// Runs once before the browser projects: empties the TEST database and seeds
// the one user and one run the specs load. testSql() is on TEST_DATABASE_URL
// only and refuses otherwise (R3-02); this never imports src/db.
import { loadDotEnv } from "../../scripts/lib/testdb.mjs";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { quarterAfter, quarterOf } from "../../src/lib/plan-open";
import { markRead, testSql, truncateAll } from "../db";
import {
  E2E_BOOK_COUNT, E2E_INBOX_COUNT, E2E_ISSUE_COUNT, E2E_LONG_LABEL, E2E_LONG_RUN_ID, E2E_READ_COUNT, E2E_RUN_ID, E2E_RUN_TITLE,
  E2E_RELEASE_MONTH_ID, E2E_RELEASE_OUT_ID, E2E_UNLISTED_ID, E2E_UNLISTED_TITLE,
} from "./helpers";

export default async function globalSetup() {
  loadDotEnv();
  const sql = testSql();
  try {
    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES (${E2E_USER}, 'E2E')`;
    await sql`INSERT INTO runs (id, title) VALUES (${E2E_RUN_ID}, ${E2E_RUN_TITLE})`;
    await sql`INSERT INTO issues (id, label)
              SELECT 'e2e-comic-' || n, 'E2E Comic (2000) #' || n FROM generate_series(1, ${E2E_ISSUE_COUNT}::int) n`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id)
              SELECT ${E2E_RUN_ID}, n, 'e2e-comic-' || n FROM generate_series(1, ${E2E_ISSUE_COUNT}::int) n`;
    await sql`INSERT INTO runs (id, title) VALUES (${E2E_LONG_RUN_ID}, 'E2E Long Run')`;
    // An unnumbered second label makes the run multi-series, so Resume names the whole first label (M-10).
    await sql`INSERT INTO issues (id, label) VALUES ('e2e-long-1', ${E2E_LONG_LABEL}), ('e2e-long-2', 'Dark Reign: The Cabal')`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${E2E_LONG_RUN_ID}, 1, 'e2e-long-1'), (${E2E_LONG_RUN_ID}, 2, 'e2e-long-2')`;
    await sql`INSERT INTO inbox (user_id, raw_text)
              SELECT ${E2E_USER}, 'E2E note ' || n FROM generate_series(1, ${E2E_INBOX_COUNT}::int) n`;
    await sql`INSERT INTO books (id, title)
              SELECT 'e2e-book-' || n, 'E2E Book ' || n FROM generate_series(1, ${E2E_BOOK_COUNT}::int) n`;
    await sql`INSERT INTO books (id, title) VALUES (${E2E_UNLISTED_ID}, ${E2E_UNLISTED_TITLE})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${E2E_UNLISTED_ID}, 'unlisted')`;
    // Coming out (task 5.7): releases on books the Library already counts, so no row is added there. Book 1 came
    // out yesterday (Eastern) and book 2 is due the 15th of next month: both wanted, with no status row. The
    // Unlisted book has a release too, and never shows (a book with any status row isn't wanted).
    await sql`INSERT INTO releases (book_id, release_date) VALUES
      (${E2E_RELEASE_OUT_ID}, ((now() AT TIME ZONE 'America/New_York')::date - 1)::text),
      (${E2E_RELEASE_MONTH_ID}, ((date_trunc('month', now() AT TIME ZONE 'America/New_York') + interval '1 month 14 days')::date)::text),
      (${E2E_UNLISTED_ID}, ((now() AT TIME ZONE 'America/New_York')::date - 1)::text)`;
    for (let n = 1; n <= E2E_READ_COUNT; n++) await markRead(sql, E2E_USER, E2E_RUN_ID, `e2e-comic-${n}`);
    // Plan the next quarter (task 5.34, TASK-212, D-210): the quarter you're in and the next are recorded as planned, so
    // no *Plan Q1 2027* line or Inbox row shows on whatever day the suite runs. truncateAll leaves quarter_planned alone,
    // and a run's own state (or a migration's) may be in it: start it as this. test/e2e/plan-reminder.spec.ts clears it
    // for its own tests and puts it back.
    await sql`TRUNCATE quarter_planned`;
    const now = quarterOf(today());
    await sql`INSERT INTO quarter_planned (period) VALUES (${now}), (${quarterAfter(now)})`;
  } finally {
    await sql.end();
  }
}
